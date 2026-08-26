package storage

import (
	"errors"
	"os"
	"path/filepath"
	"strconv"
	"sync"
	"testing"

	"gsp/backend/internal/mappings"
	"gsp/backend/internal/settings"
)

func TestOpenMissingFileReturnsDefaults(t *testing.T) {
	store, err := Open(filepath.Join(t.TempDir(), "state.json"))
	if err != nil {
		t.Fatal(err)
	}
	if got := store.Snapshot(); got.Version != CurrentVersion || len(got.Mappings) != 0 ||
		got.Settings.ShowUnlockedAchievements || got.Settings.ShowShortcutPlaytime || got.Settings.UseBigPictureYouTubeFallback {
		t.Fatalf("unexpected defaults: %#v", got)
	}
}

func TestOpenLegacyStateDefaultsNewSettingsToFalse(t *testing.T) {
	path := filepath.Join(t.TempDir(), "state.json")
	legacy := `{"version":1,"mappings":[],"settings":{"showUnlockedAchievements":true}}`
	if err := os.WriteFile(path, []byte(legacy), 0o600); err != nil {
		t.Fatal(err)
	}

	store, err := Open(path)
	if err != nil {
		t.Fatal(err)
	}
	got := store.Snapshot()
	if !got.Settings.ShowUnlockedAchievements || got.Settings.ShowShortcutPlaytime || got.Settings.UseBigPictureYouTubeFallback {
		t.Fatalf("unexpected migrated settings: %#v", got.Settings)
	}
}

func TestOpenRejectsMalformedState(t *testing.T) {
	path := filepath.Join(t.TempDir(), "state.json")
	if err := os.WriteFile(path, []byte(`{"version":1,"mappings":"invalid"}`), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := Open(path); err == nil {
		t.Fatal("expected malformed state to fail")
	}
}

func TestMutationsPersistAndReload(t *testing.T) {
	path := filepath.Join(t.TempDir(), "state.json")
	store, err := Open(path)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := store.UpsertMapping("2900811662", "3489700"); err != nil {
		t.Fatal(err)
	}
	showUnlockedAchievements := true
	showShortcutPlaytime := true
	useBigPictureYouTubeFallback := true
	if _, err := store.UpdateSettings(settings.Update{
		ShowUnlockedAchievements:     &showUnlockedAchievements,
		ShowShortcutPlaytime:         &showShortcutPlaytime,
		UseBigPictureYouTubeFallback: &useBigPictureYouTubeFallback,
	}); err != nil {
		t.Fatal(err)
	}

	reloaded, err := Open(path)
	if err != nil {
		t.Fatal(err)
	}
	got := reloaded.Snapshot()
	if len(got.Mappings) != 1 || got.Mappings[0].SteamAppID != "3489700" ||
		!got.Settings.ShowUnlockedAchievements || !got.Settings.ShowShortcutPlaytime || !got.Settings.UseBigPictureYouTubeFallback {
		t.Fatalf("unexpected reloaded state: %#v", got)
	}
}

func TestUpdateSettingsAppliesIndependentPartialUpdates(t *testing.T) {
	store, err := Open(filepath.Join(t.TempDir(), "state.json"))
	if err != nil {
		t.Fatal(err)
	}

	showUnlockedAchievements := true
	if _, err := store.UpdateSettings(settings.Update{ShowUnlockedAchievements: &showUnlockedAchievements}); err != nil {
		t.Fatal(err)
	}
	showShortcutPlaytime := true
	if _, err := store.UpdateSettings(settings.Update{ShowShortcutPlaytime: &showShortcutPlaytime}); err != nil {
		t.Fatal(err)
	}
	useBigPictureYouTubeFallback := true
	if _, err := store.UpdateSettings(settings.Update{UseBigPictureYouTubeFallback: &useBigPictureYouTubeFallback}); err != nil {
		t.Fatal(err)
	}

	got := store.Snapshot()
	if !got.Settings.ShowUnlockedAchievements || !got.Settings.ShowShortcutPlaytime || !got.Settings.UseBigPictureYouTubeFallback {
		t.Fatalf("partial updates did not preserve settings: %#v", got.Settings)
	}
}

func TestPersistenceFailureDoesNotMutateMemory(t *testing.T) {
	store, err := Open(filepath.Join(t.TempDir(), "state.json"))
	if err != nil {
		t.Fatal(err)
	}
	store.rename = func(string, string) error { return errors.New("rename failed") }
	if _, err := store.UpsertMapping("2900811662", "3489700"); err == nil {
		t.Fatal("expected persistence failure")
	}
	if got := store.Snapshot(); len(got.Mappings) != 0 {
		t.Fatalf("failed mutation changed memory: %#v", got)
	}
}

func TestSettingsPersistenceFailureDoesNotMutateMemory(t *testing.T) {
	store, err := Open(filepath.Join(t.TempDir(), "state.json"))
	if err != nil {
		t.Fatal(err)
	}
	store.rename = func(string, string) error { return errors.New("rename failed") }
	showShortcutPlaytime := true
	if _, err := store.UpdateSettings(settings.Update{ShowShortcutPlaytime: &showShortcutPlaytime}); err == nil {
		t.Fatal("expected persistence failure")
	}
	if got := store.Snapshot(); got.Settings.ShowShortcutPlaytime {
		t.Fatalf("failed settings mutation changed memory: %#v", got.Settings)
	}
}

func TestConcurrentMutationsRemainValid(t *testing.T) {
	store, err := Open(filepath.Join(t.TempDir(), "state.json"))
	if err != nil {
		t.Fatal(err)
	}

	var waitGroup sync.WaitGroup
	for index := 1; index <= 20; index++ {
		index := index
		waitGroup.Add(1)
		go func() {
			defer waitGroup.Done()
			_, _ = store.UpsertMapping(strconv.Itoa(2_900_000_000+index), strconv.Itoa(3_400_000+index))
		}()
	}
	waitGroup.Wait()

	got := store.Snapshot()
	if len(got.Mappings) != 20 {
		t.Fatalf("expected 20 mappings, got %d", len(got.Mappings))
	}
	if err := mappings.Validate(got.Mappings); err != nil {
		t.Fatal(err)
	}
}
