package manifest

import (
	"errors"
	"os"
	"path/filepath"
	"testing"
)

func testManager(t *testing.T) (*Manager, string, string) {
	t.Helper()
	root := t.TempDir()
	if err := os.Mkdir(filepath.Join(root, "steamapps"), 0o700); err != nil {
		t.Fatal(err)
	}
	manager := NewManager(func() ([]Library, error) {
		return []Library{{Root: root, SteamApps: filepath.Join(root, "steamapps")}}, nil
	})
	return manager, root, filepath.Join(root, "steamapps")
}

func TestCreateAndVerifyAcceptsSteamSharedDepots(t *testing.T) {
	manager, root, steamApps := testManager(t)
	location, err := manager.Prepare("292030")
	if err != nil {
		t.Fatal(err)
	}
	if location.LibraryRoot != root || location.ManifestPath != filepath.Join(steamApps, "appmanifest_292030.acf") {
		t.Fatalf("unexpected location: %#v", location)
	}
	if _, err := manager.Create(location, "292030"); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(location.ManifestPath, []byte(`"AppState" { "appid" "292030" "StateFlags" "4" "SizeOnDisk" "0" "installdir" "__gsp_saved_292030" "InstalledDepots" {} "SharedDepots" { "228980" "228980" } }`), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := manager.Verify(location, "292030"); err != nil {
		t.Fatal(err)
	}
}

func TestPrepareChecksEveryLibraryBeforeSelectingPrimary(t *testing.T) {
	root := t.TempDir()
	other := t.TempDir()
	for _, library := range []string{root, other} {
		if err := os.Mkdir(filepath.Join(library, "steamapps"), 0o700); err != nil {
			t.Fatal(err)
		}
	}
	path := filepath.Join(other, "steamapps", "appmanifest_3489700.acf")
	if err := os.WriteFile(path, []byte("ordinary manifest"), 0o600); err != nil {
		t.Fatal(err)
	}
	manager := NewManager(func() ([]Library, error) {
		return []Library{{Root: root, SteamApps: filepath.Join(root, "steamapps")}, {Root: other, SteamApps: filepath.Join(other, "steamapps")}}, nil
	})
	if _, err := manager.Prepare("3489700"); !errors.Is(err, ErrConflict) {
		t.Fatalf("expected cross-library conflict, got %v", err)
	}
	if _, err := os.Stat(filepath.Join(root, "steamapps", "appmanifest_3489700.acf")); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("primary manifest was unexpectedly created: %v", err)
	}
}

func TestVerifyRejectsChangedOwnershipInvariants(t *testing.T) {
	manager, _, _ := testManager(t)
	location, err := manager.Prepare("3489700")
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(location.ManifestPath, []byte(`"AppState" { "appid" "3489700" "StateFlags" "4" "SizeOnDisk" "1" "installdir" "__gsp_saved_3489700" "InstalledDepots" {} }`), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := manager.Verify(location, "3489700"); !errors.Is(err, ErrNotOwned) {
		t.Fatalf("expected ownership failure, got %v", err)
	}
}
