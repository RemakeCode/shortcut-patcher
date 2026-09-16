package manifest

import (
	"errors"
	"os"
	"path/filepath"
	"testing"
)

func testSteamApps(t *testing.T) string {
	t.Helper()

	home := t.TempDir()
	t.Setenv("HOME", home)
	steamApps := filepath.Join(home, ".local", "share", "Steam", "steamapps")
	if err := os.MkdirAll(steamApps, 0o700); err != nil {
		t.Fatal(err)
	}
	return steamApps
}

func TestOwnershipMarkerIgnoresOtherManifestFields(t *testing.T) {
	steamApps := testSteamApps(t)
	path := filepath.Join(steamApps, "appmanifest_292030.acf")
	if err := os.WriteFile(path, []byte(`"AppState" { "appid" "changed" "StateFlags" "999" "installdir" "__gsp_saved_292030" }`), 0o600); err != nil {
		t.Fatal(err)
	}

	owned, err := hasOwnershipMarker(path)
	if err != nil || !owned {
		t.Fatalf("expected ownership marker, got owned=%t err=%v", owned, err)
	}
}

func TestAddAndRemove(t *testing.T) {
	steamApps := testSteamApps(t)
	created, err := Add("292030")
	if err != nil || !created {
		t.Fatalf("expected manifest creation, got created=%t err=%v", created, err)
	}

	if created, err = Add("292030"); err != nil || created {
		t.Fatalf("expected owned manifest reuse, got created=%t err=%v", created, err)
	}

	if err := Remove("292030"); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(filepath.Join(steamApps, "appmanifest_292030.acf")); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("expected manifest removal, got %v", err)
	}
}

func TestAddAndRemoveRejectManifestWithoutMarker(t *testing.T) {
	steamApps := testSteamApps(t)
	path := filepath.Join(steamApps, "appmanifest_3489700.acf")
	if err := os.WriteFile(path, []byte("ordinary manifest"), 0o600); err != nil {
		t.Fatal(err)
	}

	if _, err := Add("3489700"); !errors.Is(err, ErrConflict) {
		t.Fatalf("expected conflict, got %v", err)
	}
	if err := Remove("3489700"); !errors.Is(err, ErrNotOwned) {
		t.Fatalf("expected missing ownership marker, got %v", err)
	}
}

func TestDiscoverSteamAppsPathSupportsFlatpak(t *testing.T) {
	home := t.TempDir()
	t.Setenv("HOME", home)
	flatpakPath := filepath.Join(home, ".var", "app", "com.valvesoftware.Steam", "data", "Steam", "steamapps")
	if err := os.MkdirAll(flatpakPath, 0o700); err != nil {
		t.Fatal(err)
	}

	path, err := discoverSteamAppsPath()
	if err != nil || path != flatpakPath {
		t.Fatalf("expected Flatpak steamapps path, got path=%q err=%v", path, err)
	}
}
