package storage

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"sync"

	"gsp/backend/internal/mappings"
	"gsp/backend/internal/settings"
)

const CurrentVersion = 1

type Document struct {
	Version  int                `json:"version"`
	Mappings []mappings.Mapping `json:"mappings"`
	Settings settings.Settings  `json:"settings"`
}

type Store struct {
	mu      sync.RWMutex
	path    string
	current Document
	rename  func(string, string) error
}

func Open(path string) (*Store, error) {
	current, err := load(path)
	if err != nil {
		return nil, err
	}
	return &Store{
		path:    path,
		current: current,
		rename:  os.Rename,
	}, nil
}

func load(path string) (Document, error) {
	data, err := os.ReadFile(path)
	if errors.Is(err, os.ErrNotExist) {
		return defaultDocument(), nil
	}
	if err != nil {
		return Document{}, fmt.Errorf("read state: %w", err)
	}

	var persisted struct {
		Version  int                `json:"version"`
		Mappings []mappings.Mapping `json:"mappings"`
		Settings *settings.Settings `json:"settings"`
	}
	decoder := json.NewDecoder(bytes.NewReader(data))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&persisted); err != nil {
		return Document{}, fmt.Errorf("decode state: %w", err)
	}
	if err := decoder.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		return Document{}, fmt.Errorf("decode state: file must contain one JSON value")
	}
	if persisted.Settings == nil {
		return Document{}, fmt.Errorf("validate state: settings are required")
	}
	value := Document{Version: persisted.Version, Mappings: persisted.Mappings, Settings: *persisted.Settings}
	if err := validate(value); err != nil {
		return Document{}, fmt.Errorf("validate state: %w", err)
	}
	return value, nil
}

func (store *Store) Snapshot() Document {
	store.mu.RLock()
	defer store.mu.RUnlock()
	return clone(store.current)
}

func (store *Store) UpsertMapping(shortcutAppID, steamAppID string) (Document, error) {
	if err := mappings.ValidateAppID(shortcutAppID); err != nil {
		return Document{}, fmt.Errorf("shortcutAppId: %w", err)
	}
	if err := mappings.ValidateAppID(steamAppID); err != nil {
		return Document{}, fmt.Errorf("steamAppId: %w", err)
	}

	return store.mutate(func(next *Document) {
		for index := range next.Mappings {
			if next.Mappings[index].ShortcutAppID == shortcutAppID {
				next.Mappings[index].SteamAppID = steamAppID
				return
			}
		}
		next.Mappings = append(next.Mappings, mappings.Mapping{
			ShortcutAppID: shortcutAppID,
			SteamAppID:    steamAppID,
		})
	})
}

func (store *Store) RemoveMapping(shortcutAppID string) (Document, error) {
	if err := mappings.ValidateAppID(shortcutAppID); err != nil {
		return Document{}, fmt.Errorf("shortcutAppId: %w", err)
	}

	return store.mutate(func(next *Document) {
		filtered := next.Mappings[:0]
		for _, mapping := range next.Mappings {
			if mapping.ShortcutAppID != shortcutAppID {
				filtered = append(filtered, mapping)
			}
		}
		next.Mappings = filtered
	})
}

func (store *Store) UpdateSettings(update settings.Update) (Document, error) {
	return store.mutate(func(next *Document) {
		if update.ShowUnlockedAchievements != nil {
			next.Settings.ShowUnlockedAchievements = *update.ShowUnlockedAchievements
		}
		if update.ShowShortcutPlaytime != nil {
			next.Settings.ShowShortcutPlaytime = *update.ShowShortcutPlaytime
		}
		if update.UseBigPictureYouTubeFallback != nil {
			next.Settings.UseBigPictureYouTubeFallback = *update.UseBigPictureYouTubeFallback
		}
	})
}

func (store *Store) mutate(change func(*Document)) (Document, error) {
	store.mu.Lock()
	defer store.mu.Unlock()

	next := clone(store.current)
	change(&next)
	if err := store.persist(next); err != nil {
		return Document{}, err
	}
	store.current = next
	return clone(next), nil
}

func (store *Store) persist(value Document) error {
	if err := validate(value); err != nil {
		return err
	}
	data, err := json.MarshalIndent(value, "", "  ")
	if err != nil {
		return fmt.Errorf("encode state: %w", err)
	}
	data = append(data, '\n')

	directory := filepath.Dir(store.path)
	if err := os.MkdirAll(directory, 0o700); err != nil {
		return fmt.Errorf("create state directory: %w", err)
	}
	temporary, err := os.CreateTemp(directory, ".state-*.tmp")
	if err != nil {
		return fmt.Errorf("create temporary state: %w", err)
	}
	temporaryPath := temporary.Name()
	defer os.Remove(temporaryPath)

	if err := temporary.Chmod(0o600); err != nil {
		temporary.Close()
		return fmt.Errorf("set temporary state permissions: %w", err)
	}
	if _, err := temporary.Write(data); err != nil {
		temporary.Close()
		return fmt.Errorf("write temporary state: %w", err)
	}
	if err := temporary.Sync(); err != nil {
		temporary.Close()
		return fmt.Errorf("flush temporary state: %w", err)
	}
	if err := temporary.Close(); err != nil {
		return fmt.Errorf("close temporary state: %w", err)
	}
	if err := store.rename(temporaryPath, store.path); err != nil {
		return fmt.Errorf("replace state: %w", err)
	}

	directoryHandle, err := os.Open(directory)
	if err == nil {
		defer directoryHandle.Close()
		_ = directoryHandle.Sync()
	}
	return nil
}

func defaultDocument() Document {
	return Document{
		Version:  CurrentVersion,
		Mappings: []mappings.Mapping{},
		Settings: settings.Default(),
	}
}

func clone(value Document) Document {
	clonedMappings := make([]mappings.Mapping, len(value.Mappings))
	copy(clonedMappings, value.Mappings)
	value.Mappings = clonedMappings
	return value
}

func validate(value Document) error {
	if value.Version != CurrentVersion {
		return fmt.Errorf("unsupported state version %d", value.Version)
	}
	return mappings.Validate(value.Mappings)
}
