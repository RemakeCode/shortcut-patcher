package api

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"log"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"sync"
	"testing"

	"gsp/backend/internal/storage"
)

func testRouter(t *testing.T) http.Handler {
	t.Helper()
	store, err := storage.Open(filepath.Join(t.TempDir(), "state.json"))
	if err != nil {
		t.Fatal(err)
	}
	return NewRouter(store, log.New(io.Discard, "", 0))
}

func request(t *testing.T, router http.Handler, method, path, body string) *httptest.ResponseRecorder {
	t.Helper()
	recorder := httptest.NewRecorder()
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	router.ServeHTTP(recorder, req)
	return recorder
}

func TestStateAndMutationResponseShapes(t *testing.T) {
	router := testRouter(t)
	recorder := request(t, router, http.MethodPut, "/api/v1/mappings/2900811662", `{"steamAppId":"3489700"}`)
	if recorder.Code != http.StatusOK {
		t.Fatalf("unexpected status %d: %s", recorder.Code, recorder.Body)
	}
	var response storage.Document
	if err := json.Unmarshal(recorder.Body.Bytes(), &response); err != nil {
		t.Fatal(err)
	}
	if len(response.Mappings) != 1 {
		t.Fatalf("unexpected response: %#v", response)
	}

	recorder = request(t, router, http.MethodPatch, "/api/v1/settings", `{"showUnlockedAchievements":true}`)
	if recorder.Code != http.StatusOK {
		t.Fatalf("unexpected status %d: %s", recorder.Code, recorder.Body)
	}
	if err := json.Unmarshal(recorder.Body.Bytes(), &response); err != nil {
		t.Fatal(err)
	}
	if !response.Settings.ShowUnlockedAchievements || response.Settings.ShowShortcutPlaytime || response.Settings.UseBigPictureYouTubeFallback {
		t.Fatalf("unexpected settings response: %#v", response.Settings)
	}

	recorder = request(t, router, http.MethodPatch, "/api/v1/settings", `{"showShortcutPlaytime":true}`)
	if recorder.Code != http.StatusOK {
		t.Fatalf("unexpected status %d: %s", recorder.Code, recorder.Body)
	}
	if err := json.Unmarshal(recorder.Body.Bytes(), &response); err != nil {
		t.Fatal(err)
	}
	if !response.Settings.ShowUnlockedAchievements || !response.Settings.ShowShortcutPlaytime || response.Settings.UseBigPictureYouTubeFallback {
		t.Fatalf("independent update did not preserve settings: %#v", response.Settings)
	}

	recorder = request(
		t,
		router,
		http.MethodPatch,
		"/api/v1/settings",
		`{"showUnlockedAchievements":false,"showShortcutPlaytime":false,"useBigPictureYouTubeFallback":true}`,
	)
	if recorder.Code != http.StatusOK {
		t.Fatalf("unexpected status %d: %s", recorder.Code, recorder.Body)
	}
	if err := json.Unmarshal(recorder.Body.Bytes(), &response); err != nil {
		t.Fatal(err)
	}
	if response.Settings.ShowUnlockedAchievements || response.Settings.ShowShortcutPlaytime || !response.Settings.UseBigPictureYouTubeFallback {
		t.Fatalf("combined update was not applied: %#v", response.Settings)
	}
}

func TestInvalidSettingsRequestsDoNotMutateState(t *testing.T) {
	router := testRouter(t)
	for _, body := range []string{
		`{}`,
		`{"unknown":true}`,
		`{"showShortcutPlaytime":"yes"}`,
		`{"showUnlockedAchievements":true,"unknown":false}`,
		`{broken`,
	} {
		recorder := request(t, router, http.MethodPatch, "/api/v1/settings", body)
		if recorder.Code != http.StatusBadRequest {
			t.Fatalf("expected 400 for %s, got %d: %s", body, recorder.Code, recorder.Body)
		}
	}

	recorder := request(t, router, http.MethodGet, "/api/v1/state", "")
	var response storage.Document
	if err := json.Unmarshal(recorder.Body.Bytes(), &response); err != nil {
		t.Fatal(err)
	}
	if response.Settings.ShowUnlockedAchievements || response.Settings.ShowShortcutPlaytime || response.Settings.UseBigPictureYouTubeFallback {
		t.Fatalf("invalid settings request mutated state: %#v", response.Settings)
	}
}

func TestInvalidRequestsDoNotMutateState(t *testing.T) {
	router := testRouter(t)
	for _, test := range []struct {
		path string
		body string
	}{
		{"/api/v1/mappings/0", `{"steamAppId":"3489700"}`},
		{"/api/v1/mappings/2900811662", `{"steamAppId":"0"}`},
		{"/api/v1/mappings/2900811662", `{"steamAppId":"3489700","unknown":true}`},
		{"/api/v1/mappings/2900811662", `{broken`},
	} {
		recorder := request(t, router, http.MethodPut, test.path, test.body)
		if recorder.Code != http.StatusBadRequest {
			t.Fatalf("expected 400 for %s, got %d", test.body, recorder.Code)
		}
	}
	recorder := request(t, router, http.MethodGet, "/api/v1/state", "")
	var response storage.Document
	if err := json.Unmarshal(recorder.Body.Bytes(), &response); err != nil {
		t.Fatal(err)
	}
	if len(response.Mappings) != 0 {
		t.Fatalf("invalid request mutated state: %#v", response)
	}
}

func TestOversizedRequestIsRejected(t *testing.T) {
	router := testRouter(t)
	body := `{"steamAppId":"3489700","padding":"` + strings.Repeat("x", maxRequestBodyBytes) + `"}`
	recorder := request(t, router, http.MethodPut, "/api/v1/mappings/2900811662", body)
	if recorder.Code != http.StatusBadRequest {
		t.Fatalf("expected oversized request to fail, got %d", recorder.Code)
	}
}

func TestConcurrentHTTPMutations(t *testing.T) {
	router := testRouter(t)
	var waitGroup sync.WaitGroup
	for index := 0; index < 10; index++ {
		waitGroup.Add(1)
		go func() {
			defer waitGroup.Done()
			recorder := request(t, router, http.MethodPatch, "/api/v1/settings", `{"showUnlockedAchievements":true}`)
			if recorder.Code != http.StatusOK {
				t.Errorf("unexpected status %d", recorder.Code)
			}
		}()
	}
	waitGroup.Wait()
}

func TestCORSRejectsUnknownPreflightOrigin(t *testing.T) {
	router := testRouter(t)
	recorder := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodOptions, "/api/v1/state", nil)
	req.Header.Set("Origin", "https://example.com")
	router.ServeHTTP(recorder, req)
	if recorder.Code != http.StatusForbidden {
		t.Fatalf("expected forbidden origin, got %d", recorder.Code)
	}
}

func TestWrapHidesAndLogsInternalErrors(t *testing.T) {
	var logs bytes.Buffer
	handler := Wrap(log.New(&logs, "", 0), func(http.ResponseWriter, *http.Request) error {
		return errors.New("private persistence path")
	})
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, "/api/v1/state", nil))

	if recorder.Code != http.StatusInternalServerError {
		t.Fatalf("expected internal server error, got %d", recorder.Code)
	}
	if strings.Contains(recorder.Body.String(), "private persistence path") {
		t.Fatal("internal error details leaked to the response")
	}
	if !strings.Contains(logs.String(), "private persistence path") {
		t.Fatal("internal error was not logged")
	}
}
