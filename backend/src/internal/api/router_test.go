package api

import (
	"bytes"
	"encoding/json"
	"io"
	"log"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"gsp/backend/internal/storage"
)

func TestCORSAdvertisesMappingMethods(t *testing.T) {
	store, err := storage.Open(filepath.Join(t.TempDir(), "state.json"))
	if err != nil {
		t.Fatal(err)
	}
	router := NewRouter(store, log.New(io.Discard, "", 0))
	req := httptest.NewRequest(http.MethodOptions, "/api/v1/mappings/1", nil)
	req.Header.Set("Origin", "https://steamloopback.host")
	response := httptest.NewRecorder()
	router.ServeHTTP(response, req)
	methods := response.Header().Get("Access-Control-Allow-Methods")
	if response.Code != http.StatusNoContent || !strings.Contains(methods, "POST") || !strings.Contains(methods, "PATCH") {
		t.Fatalf("unexpected CORS response: %d %s", response.Code, response.Header().Get("Access-Control-Allow-Methods"))
	}
}

func TestMappingPostCreatesAndPatchUpdates(t *testing.T) {
	store, err := storage.Open(filepath.Join(t.TempDir(), "state.json"))
	if err != nil {
		t.Fatal(err)
	}
	testHome := t.TempDir()
	t.Setenv("HOME", testHome)
	steamApps := filepath.Join(testHome, ".local", "share", "Steam", "steamapps")
	if err := os.MkdirAll(steamApps, 0o700); err != nil {
		t.Fatal(err)
	}
	router := NewRouter(store, log.New(io.Discard, "", 0))
	requestMapping := func(method, body string) (int, storage.Document) {
		req := httptest.NewRequest(method, "/api/v1/mappings/2900811662", bytes.NewBufferString(body))
		req.Header.Set("Content-Type", "application/json")
		response := httptest.NewRecorder()
		router.ServeHTTP(response, req)
		if response.Code < http.StatusOK || response.Code >= http.StatusMultipleChoices {
			t.Fatalf("mapping request failed: %d %s", response.Code, response.Body.String())
		}
		var state storage.Document
		if err := json.NewDecoder(response.Body).Decode(&state); err != nil {
			t.Fatal(err)
		}
		return response.Code, state
	}
	status, state := requestMapping(http.MethodPost, `{"steamAppId":"3489700","name":"The Witcher 3: Wild Hunt"}`)
	if status != http.StatusCreated || len(state.Mappings) != 1 || state.Mappings[0].Name != "The Witcher 3: Wild Hunt" || state.Mappings[0].SaveToSteam || state.Mappings[0].Playtime != 0 {
		t.Fatalf("unexpected created mapping: %d %#v", status, state)
	}
	_, state = requestMapping(http.MethodPatch, `{"playtime":45}`)
	if state.Mappings[0].Playtime != 45 || state.Mappings[0].SaveToSteam {
		t.Fatalf("session update changed posterity intent: %#v", state.Mappings[0])
	}
	_, state = requestMapping(http.MethodPatch, `{"saveToSteam":true}`)
	if !state.Mappings[0].SaveToSteam || state.Mappings[0].Playtime != 45 {
		t.Fatalf("posterity update changed unexpected fields: %#v", state.Mappings[0])
	}
	manifestPath := filepath.Join(steamApps, "appmanifest_3489700.acf")
	if _, err := os.Stat(manifestPath); err != nil {
		t.Fatalf("posterity update did not create manifest: %v", err)
	}
	_, state = requestMapping(http.MethodPatch, `{"saveToSteam":false}`)
	if state.Mappings[0].SaveToSteam || state.Mappings[0].Playtime != 45 {
		t.Fatalf("removing preservation changed unexpected fields: %#v", state.Mappings[0])
	}
	if _, err := os.Stat(manifestPath); !os.IsNotExist(err) {
		t.Fatalf("removing preservation did not remove manifest: %v", err)
	}

}
