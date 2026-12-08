package api

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"

	"github.com/go-chi/chi/v5"
	"gsp/backend/internal/manifest"
	"gsp/backend/internal/mappings"
	"gsp/backend/internal/storage"
)

type createMappingRequest struct {
	SteamAppID string `json:"steamAppId"`
	Name       string `json:"name"`
}
type patchMappingRequest struct {
	SteamAppID  *string `json:"steamAppId"`
	Name        *string `json:"name"`
	SaveToSteam *bool   `json:"saveToSteam"`
	Playtime    *int    `json:"playtime"`
}
type settingsRequest struct {
	ShowManagedGameNews          *bool `json:"showManagedGameNews"`
	ShowUnlockedAchievements     *bool `json:"showUnlockedAchievements"`
	ShowShortcutPlaytime         *bool `json:"showShortcutPlaytime"`
	UseBigPictureYouTubeFallback *bool `json:"useBigPictureYouTubeFallback"`
}
type errorResponse struct {
	Message   string `json:"message"`
	Code      string `json:"code,omitempty"`
	Retryable bool   `json:"retryable,omitempty"`
}
type HandlerFunc func(http.ResponseWriter, *http.Request) error
type AppError struct {
	Status    int
	Message   string
	Code      string
	Retryable bool
}

func (err AppError) Error() string { return err.Message }
func Wrap(logger *log.Logger, handler HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if err := handler(w, r); err != nil {
			handleError(logger, w, r, err)
		}
	}
}
func handleError(logger *log.Logger, w http.ResponseWriter, r *http.Request, err error) {
	status, message := http.StatusInternalServerError, "an internal server error occurred"
	var appError AppError
	if errors.As(err, &appError) {
		status, message = appError.Status, appError.Message
	}
	if errors.Is(err, manifest.ErrConflict) {
		status, message = http.StatusConflict, "the Steam AppID is already used by another manifest"
	}
	if errors.Is(err, manifest.ErrNotOwned) {
		status, message = http.StatusConflict, "the Steam manifest does not have Game Shortcut Patcher's ownership marker"
	}
	if errors.Is(err, storage.ErrMappingNotFound) {
		status, message = http.StatusNotFound, "the mapping was not found"
	}
	if errors.Is(err, storage.ErrMappingExists) {
		status, message = http.StatusConflict, "the mapping already exists"
	}
	if status >= 500 {
		logger.Printf("%s %s: %v", r.Method, r.URL.Path, err)
	}
	_ = writeJSON(w, status, errorResponse{Message: message, Code: appError.Code, Retryable: appError.Retryable})
}

func (server *Server) getState(w http.ResponseWriter, _ *http.Request) error {
	return writeJSON(w, http.StatusOK, server.store.Snapshot())
}

func (server *Server) postMapping(w http.ResponseWriter, r *http.Request) error {
	shortcut := chi.URLParam(r, "shortcutAppId")
	if err := mappings.ValidateAppID(shortcut); err != nil {
		return AppError{http.StatusBadRequest, err.Error(), "", false}
	}
	var body createMappingRequest
	if err := decodeJSON(w, r, &body); err != nil {
		return AppError{http.StatusBadRequest, err.Error(), "", false}
	}
	if err := mappings.ValidateAppID(body.SteamAppID); err != nil {
		return AppError{http.StatusBadRequest, err.Error(), "", false}
	}
	if err := mappings.ValidateName(body.Name); err != nil {
		return AppError{http.StatusBadRequest, err.Error(), "", false}
	}
	server.mu.Lock()
	defer server.mu.Unlock()
	next, err := server.store.CreateMapping(shortcut, body.SteamAppID, body.Name)
	if err != nil {
		return err
	}
	return writeJSON(w, http.StatusCreated, next)
}

func (server *Server) patchMapping(w http.ResponseWriter, r *http.Request) error {
	shortcut := chi.URLParam(r, "shortcutAppId")
	if err := mappings.ValidateAppID(shortcut); err != nil {
		return AppError{http.StatusBadRequest, err.Error(), "", false}
	}
	var body patchMappingRequest
	if err := decodeJSON(w, r, &body); err != nil {
		return AppError{http.StatusBadRequest, err.Error(), "", false}
	}
	if body.SteamAppID == nil && body.Name == nil && body.SaveToSteam == nil && body.Playtime == nil {
		return AppError{http.StatusBadRequest, "at least one mapping field is required", "", false}
	}
	if body.SteamAppID != nil {
		if err := mappings.ValidateAppID(*body.SteamAppID); err != nil {
			return AppError{http.StatusBadRequest, err.Error(), "", false}
		}
	}
	if body.SteamAppID != nil && body.Name == nil {
		return AppError{http.StatusBadRequest, "name is required when steamAppId changes", "", false}
	}
	if body.Name != nil {
		if err := mappings.ValidateName(*body.Name); err != nil {
			return AppError{http.StatusBadRequest, err.Error(), "", false}
		}
	}
	if body.Playtime != nil && *body.Playtime < 0 {
		return AppError{http.StatusBadRequest, "playtime must be nonnegative", "", false}
	}
	server.mu.Lock()
	defer server.mu.Unlock()
	var current *mappings.Mapping
	for _, mapping := range server.store.Snapshot().Mappings {
		if mapping.ShortcutAppID == shortcut {
			mappingCopy := mapping
			current = &mappingCopy
			break
		}
	}
	if current == nil {
		return storage.ErrMappingNotFound
	}
	targetSteamAppID := current.SteamAppID
	if body.SteamAppID != nil {
		targetSteamAppID = *body.SteamAppID
	}
	if current.SaveToSteam && (targetSteamAppID != current.SteamAppID || (body.SaveToSteam != nil && !*body.SaveToSteam)) {
		if err := manifest.Remove(current.SteamAppID); err != nil {
			return err
		}
	}
	createdManifest := false
	if body.SaveToSteam != nil && *body.SaveToSteam {
		created, err := manifest.Add(targetSteamAppID)
		if err != nil {
			return err
		}
		createdManifest = created
	}
	next, err := server.store.PatchMapping(shortcut, body.SteamAppID, body.Name, body.SaveToSteam, body.Playtime)
	if err != nil {
		if createdManifest {
			_ = manifest.Remove(targetSteamAppID)
		}
		return err
	}
	return writeJSON(w, http.StatusOK, next)
}

func (server *Server) deleteMapping(w http.ResponseWriter, r *http.Request) error {
	shortcut := chi.URLParam(r, "shortcutAppId")
	if err := mappings.ValidateAppID(shortcut); err != nil {
		return AppError{http.StatusBadRequest, err.Error(), "", false}
	}
	server.mu.Lock()
	defer server.mu.Unlock()
	for _, mapping := range server.store.Snapshot().Mappings {
		if mapping.ShortcutAppID == shortcut && mapping.SaveToSteam {
			if err := manifest.Remove(mapping.SteamAppID); err != nil {
				return err
			}
		}
	}
	next, err := server.store.RemoveMapping(shortcut)
	if err != nil {
		return fmt.Errorf("remove mapping: %w", err)
	}
	return writeJSON(w, http.StatusOK, next)
}

func (server *Server) patchSettings(w http.ResponseWriter, r *http.Request) error {
	var body settingsRequest
	if err := decodeJSON(w, r, &body); err != nil {
		return AppError{http.StatusBadRequest, err.Error(), "", false}
	}
	if body.ShowManagedGameNews == nil && body.ShowUnlockedAchievements == nil && body.ShowShortcutPlaytime == nil && body.UseBigPictureYouTubeFallback == nil {
		return AppError{http.StatusBadRequest, "at least one setting is required", "", false}
	}
	next, err := server.store.UpdateSettings(storage.SettingsUpdate{
		ShowManagedGameNews:          body.ShowManagedGameNews,
		ShowUnlockedAchievements:     body.ShowUnlockedAchievements,
		ShowShortcutPlaytime:         body.ShowShortcutPlaytime,
		UseBigPictureYouTubeFallback: body.UseBigPictureYouTubeFallback,
	})
	if err != nil {
		return fmt.Errorf("update settings: %w", err)
	}
	return writeJSON(w, http.StatusOK, next)
}
func decodeJSON(w http.ResponseWriter, r *http.Request, target any) error {
	r.Body = http.MaxBytesReader(w, r.Body, maxRequestBodyBytes)
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(target); err != nil {
		return err
	}
	if err := decoder.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		return fmt.Errorf("request must contain one JSON value")
	}
	return nil
}
func writeJSON(w http.ResponseWriter, status int, value any) error {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	return json.NewEncoder(w).Encode(value)
}
