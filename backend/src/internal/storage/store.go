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
)

type Settings struct {
	ShowManagedGameNews          bool `json:"showManagedGameNews"`
	ShowUnlockedAchievements     bool `json:"showUnlockedAchievements"`
	ShowShortcutPlaytime         bool `json:"showShortcutPlaytime"`
	UseBigPictureYouTubeFallback bool `json:"useBigPictureYouTubeFallback"`
}

type SettingsUpdate struct {
	ShowManagedGameNews          *bool
	ShowUnlockedAchievements     *bool
	ShowShortcutPlaytime         *bool
	UseBigPictureYouTubeFallback *bool
}

type Document struct {
	Mappings []mappings.Mapping `json:"mappings"`
	Settings Settings           `json:"settings"`
}

type Store struct {
	mu      sync.RWMutex
	path    string
	current Document
}

var (
	ErrMappingNotFound = errors.New("mapping was not found")
	ErrMappingExists   = errors.New("mapping already exists")
)

func Open(path string) (*Store, error) {
	current, err := load(path)
	if err != nil {
		return nil, err
	}
	return &Store{path: path, current: current}, nil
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
		Mappings []mappings.Mapping `json:"mappings"`
		Settings *Settings          `json:"settings"`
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
	value := Document{Mappings: persisted.Mappings, Settings: *persisted.Settings}
	if value.Mappings == nil {
		value.Mappings = []mappings.Mapping{}
	}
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

func (store *Store) CreateMapping(shortcutAppID, steamAppID, name string) (Document, error) {
	if err := mappings.ValidateAppID(shortcutAppID); err != nil {
		return Document{}, fmt.Errorf("shortcutAppId: %w", err)
	}
	if err := mappings.ValidateAppID(steamAppID); err != nil {
		return Document{}, fmt.Errorf("steamAppId: %w", err)
	}
	if err := mappings.ValidateName(name); err != nil {
		return Document{}, err
	}
	store.mu.Lock()
	defer store.mu.Unlock()
	next := clone(store.current)
	for _, mapping := range next.Mappings {
		if mapping.ShortcutAppID == shortcutAppID {
			return Document{}, ErrMappingExists
		}
	}
	next.Mappings = append(next.Mappings, mappings.Mapping{ShortcutAppID: shortcutAppID, SteamAppID: steamAppID, Name: name})
	if err := store.persist(next); err != nil {
		return Document{}, err
	}
	store.current = next
	return clone(next), nil
}

func (store *Store) PatchMapping(shortcutAppID string, steamAppID *string, name *string, saveToSteam *bool, playtime *int) (Document, error) {
	if err := mappings.ValidateAppID(shortcutAppID); err != nil {
		return Document{}, fmt.Errorf("shortcutAppId: %w", err)
	}
	if steamAppID != nil {
		if err := mappings.ValidateAppID(*steamAppID); err != nil {
			return Document{}, fmt.Errorf("steamAppId: %w", err)
		}
		if name == nil {
			return Document{}, fmt.Errorf("name is required when steamAppId changes")
		}
	}
	if name != nil {
		if err := mappings.ValidateName(*name); err != nil {
			return Document{}, err
		}
	}
	if playtime != nil && *playtime < 0 {
		return Document{}, fmt.Errorf("playtime must be nonnegative")
	}
	store.mu.Lock()
	defer store.mu.Unlock()
	next := clone(store.current)
	for index := range next.Mappings {
		mapping := &next.Mappings[index]
		if mapping.ShortcutAppID != shortcutAppID {
			continue
		}
		if steamAppID != nil && mapping.SteamAppID != *steamAppID {
			mapping.SteamAppID = *steamAppID
			mapping.Name = *name
			mapping.SaveToSteam = false
			mapping.Playtime = 0
		}
		if saveToSteam != nil {
			mapping.SaveToSteam = *saveToSteam
		}
		if playtime != nil && *playtime > mapping.Playtime {
			mapping.Playtime = *playtime
		}
		if err := store.persist(next); err != nil {
			return Document{}, err
		}
		store.current = next
		return clone(next), nil
	}
	return Document{}, ErrMappingNotFound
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

func (store *Store) UpdateSettings(update SettingsUpdate) (Document, error) {
	return store.mutate(func(next *Document) {
		if update.ShowManagedGameNews != nil {
			next.Settings.ShowManagedGameNews = *update.ShowManagedGameNews
		}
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
	if err := os.Rename(temporaryPath, store.path); err != nil {
		return fmt.Errorf("replace state: %w", err)
	}
	if directoryHandle, err := os.Open(directory); err == nil {
		defer directoryHandle.Close()
		_ = directoryHandle.Sync()
	}
	return nil
}

func defaultDocument() Document {
	return Document{Mappings: []mappings.Mapping{}, Settings: Settings{ShowManagedGameNews: true}}
}
func clone(value Document) Document {
	value.Mappings = append([]mappings.Mapping{}, value.Mappings...)
	return value
}

func validate(value Document) error {
	if value.Mappings == nil {
		return fmt.Errorf("mappings must be an array")
	}
	return mappings.Validate(value.Mappings)
}
