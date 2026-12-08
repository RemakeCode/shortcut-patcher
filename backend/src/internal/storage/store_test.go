package storage

import (
	"path/filepath"
	"testing"
)

func TestOpenDefaultsAndCreatesMapping(t *testing.T) {
	store, err := Open(filepath.Join(t.TempDir(), "state.json"))
	if err != nil {
		t.Fatal(err)
	}
	state, err := store.CreateMapping("2900811662", "3489700", "The Witcher 3: Wild Hunt")
	if err != nil {
		t.Fatal(err)
	}
	if len(state.Mappings) != 1 || state.Mappings[0].Name != "The Witcher 3: Wild Hunt" || state.Mappings[0].SaveToSteam || state.Mappings[0].Playtime != 0 {
		t.Fatalf("unexpected state: %#v", state)
	}
	loaded, err := Open(filepath.Join(t.TempDir(), "missing.json"))
	if err != nil || len(loaded.Snapshot().Mappings) != 0 {
		t.Fatalf("unexpected default: %v", err)
	}
}

func TestPatchMappingUpdatesPlaytimeAndPreservationSeparately(t *testing.T) {
	store, err := Open(filepath.Join(t.TempDir(), "state.json"))
	if err != nil {
		t.Fatal(err)
	}
	if _, err := store.CreateMapping("2900811662", "3489700", "The Witcher 3: Wild Hunt"); err != nil {
		t.Fatal(err)
	}
	playtime := 120
	state, err := store.PatchMapping("2900811662", nil, nil, nil, &playtime)
	if err != nil {
		t.Fatal(err)
	}
	if state.Mappings[0].Playtime != 120 || state.Mappings[0].SaveToSteam {
		t.Fatalf("session save changed preservation intent: %#v", state.Mappings[0])
	}
	saveToSteam := true
	state, err = store.PatchMapping("2900811662", nil, nil, &saveToSteam, nil)
	if err != nil {
		t.Fatal(err)
	}
	if !state.Mappings[0].SaveToSteam {
		t.Fatalf("posterity save did not enable Steam preservation: %#v", state.Mappings[0])
	}
}

func TestManagedGameNewsDefaultsAndPersistsOptOut(t *testing.T) {
	path := filepath.Join(t.TempDir(), "state.json")
	check := func(want bool) *Store {
		t.Helper()
		store, err := Open(path)
		if err != nil {
			t.Fatal(err)
		}
		if got := store.Snapshot().Settings.ShowManagedGameNews; got != want {
			t.Fatalf("showManagedGameNews = %v, want %v", got, want)
		}
		return store
	}

	store := check(true)
	disabled := false
	if _, err := store.UpdateSettings(SettingsUpdate{ShowManagedGameNews: &disabled}); err != nil {
		t.Fatal(err)
	}
	check(false)
}
