package api

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"

	"github.com/go-chi/chi/v5"
	"gsp/backend/internal/mappings"
	"gsp/backend/internal/settings"
)

type mappingRequest struct {
	SteamAppID string `json:"steamAppId"`
}

type settingsRequest struct {
	ShowUnlockedAchievements     *bool `json:"showUnlockedAchievements"`
	ShowShortcutPlaytime         *bool `json:"showShortcutPlaytime"`
	UseBigPictureYouTubeFallback *bool `json:"useBigPictureYouTubeFallback"`
}

type errorResponse struct {
	Message string `json:"message"`
}

type HandlerFunc func(http.ResponseWriter, *http.Request) error

type AppError struct {
	Status  int
	Message string
}

func (err AppError) Error() string {
	return err.Message
}

func Wrap(logger *log.Logger, handler HandlerFunc) http.HandlerFunc {
	return func(response http.ResponseWriter, request *http.Request) {
		if err := handler(response, request); err != nil {
			handleError(logger, response, request, err)
		}
	}
}

func handleError(logger *log.Logger, response http.ResponseWriter, request *http.Request, err error) {
	status := http.StatusInternalServerError
	message := "an internal server error occurred"

	var appError AppError
	if errors.As(err, &appError) {
		status = appError.Status
		message = appError.Message
	}

	if status >= http.StatusInternalServerError {
		logger.Printf("%s %s: %v", request.Method, request.URL.Path, err)
	}
	_ = writeJSON(response, status, errorResponse{Message: message})
}

func (server *Server) getState(response http.ResponseWriter, _ *http.Request) error {
	return writeJSON(response, http.StatusOK, server.store.Snapshot())
}

func (server *Server) putMapping(response http.ResponseWriter, request *http.Request) error {
	shortcutAppID := chi.URLParam(request, "shortcutAppId")
	if err := mappings.ValidateAppID(shortcutAppID); err != nil {
		return AppError{Status: http.StatusBadRequest, Message: err.Error()}
	}

	var body mappingRequest
	if err := decodeJSON(response, request, &body); err != nil {
		return AppError{Status: http.StatusBadRequest, Message: err.Error()}
	}
	if err := mappings.ValidateAppID(body.SteamAppID); err != nil {
		return AppError{Status: http.StatusBadRequest, Message: err.Error()}
	}
	next, err := server.store.UpsertMapping(shortcutAppID, body.SteamAppID)
	if err != nil {
		return fmt.Errorf("save mapping: %w", err)
	}
	return writeJSON(response, http.StatusOK, next)
}

func (server *Server) deleteMapping(response http.ResponseWriter, request *http.Request) error {
	shortcutAppID := chi.URLParam(request, "shortcutAppId")
	if err := mappings.ValidateAppID(shortcutAppID); err != nil {
		return AppError{Status: http.StatusBadRequest, Message: err.Error()}
	}
	next, err := server.store.RemoveMapping(shortcutAppID)
	if err != nil {
		return fmt.Errorf("remove mapping: %w", err)
	}
	return writeJSON(response, http.StatusOK, next)
}

func (server *Server) patchSettings(response http.ResponseWriter, request *http.Request) error {
	var body settingsRequest
	if err := decodeJSON(response, request, &body); err != nil {
		return AppError{Status: http.StatusBadRequest, Message: err.Error()}
	}
	if body.ShowUnlockedAchievements == nil && body.ShowShortcutPlaytime == nil && body.UseBigPictureYouTubeFallback == nil {
		return AppError{Status: http.StatusBadRequest, Message: "at least one setting is required"}
	}
	next, err := server.store.UpdateSettings(settings.Update{
		ShowUnlockedAchievements:     body.ShowUnlockedAchievements,
		ShowShortcutPlaytime:         body.ShowShortcutPlaytime,
		UseBigPictureYouTubeFallback: body.UseBigPictureYouTubeFallback,
	})
	if err != nil {
		return fmt.Errorf("update settings: %w", err)
	}
	return writeJSON(response, http.StatusOK, next)
}

func decodeJSON(response http.ResponseWriter, request *http.Request, target any) error {
	request.Body = http.MaxBytesReader(response, request.Body, maxRequestBodyBytes)
	decoder := json.NewDecoder(request.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(target); err != nil {
		return errors.New("invalid JSON request: " + err.Error())
	}
	if err := decoder.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		return errors.New("request body must contain one JSON value")
	}
	return nil
}

func writeJSON(response http.ResponseWriter, status int, value any) error {
	response.Header().Set("Content-Type", "application/json")
	response.WriteHeader(status)
	return json.NewEncoder(response).Encode(value)
}
