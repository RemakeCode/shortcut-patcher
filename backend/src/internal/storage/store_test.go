package storage

import (
	"errors"
	"os"
	"path/filepath"
	"strconv"
	"sync"
	"testing"

	"gsp/backend/internal/mappings"
)

func TestOpenMissingFileReturnsDefaults(t *testing.T) {
	store, err := Open(filepath.Join(t.TempDir(), "state.json"))
	if err != nil {
		t.Fatal(err)
	}
	if got := store.Snapshot(); got.Version != CurrentVersion || len(got.Mappings) != 0 {
		t.Fatalf("unexpected defaults: %#v", got)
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
	if _, err := store.UpdateSettings(true); err != nil {
		t.Fatal(err)
	}

	reloaded, err := Open(path)
	if err != nil {
		t.Fatal(err)
	}
	got := reloaded.Snapshot()
	if len(got.Mappings) != 1 || got.Mappings[0].SteamAppID != "3489700" || !got.Settings.ShowUnlockedAchievements {
		t.Fatalf("unexpected reloaded state: %#v", got)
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
