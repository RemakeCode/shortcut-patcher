package manifest

import (
	"bytes"
	"errors"
	"fmt"
	"os"
	"path/filepath"

	"gsp/backend/internal/mappings"
)

const installDirPrefix = "__gsp_saved_"

var (
	ErrConflict = errors.New("manifest destination is already in use")
	ErrNotOwned = errors.New("manifest does not have Game Shortcut Patcher's ownership marker")
)

func Add(appID string) (bool, error) {
	path, err := manifestPath(appID)
	if err != nil {
		return false, err
	}

	owned, err := hasOwnershipMarker(path)
	if err == nil && owned {
		return false, nil
	}
	if err == nil {
		return false, fmt.Errorf("%w: %s", ErrConflict, path)
	}
	if !errors.Is(err, os.ErrNotExist) {
		return false, fmt.Errorf("read manifest %s: %w", path, err)
	}

	if err := createManifest(path, appID); err != nil {
		return false, err
	}
	return true, nil
}

func Remove(appID string) error {
	path, err := manifestPath(appID)
	if err != nil {
		return err
	}

	owned, err := hasOwnershipMarker(path)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("read manifest %s: %w", path, err)
	}
	if !owned {
		return ErrNotOwned
	}

	if err := os.Remove(path); err != nil && !errors.Is(err, os.ErrNotExist) {
		return fmt.Errorf("remove saved manifest: %w", err)
	}
	return nil
}

func manifestPath(appID string) (string, error) {
	if err := mappings.ValidateAppID(appID); err != nil {
		return "", err
	}

	steamAppsPath, err := discoverSteamAppsPath()
	if err != nil {
		return "", err
	}
	return filepath.Join(steamAppsPath, "appmanifest_"+appID+".acf"), nil
}

func createManifest(path, appID string) error {
	file, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o600)
	if err != nil {
		if errors.Is(err, os.ErrExist) {
			return fmt.Errorf("%w: %s", ErrConflict, path)
		}
		return fmt.Errorf("create saved manifest: %w", err)
	}

	if _, err := file.WriteString(renderManifest(appID)); err != nil {
		_ = file.Close()
		return fmt.Errorf("write saved manifest: %w", err)
	}
	if err := file.Sync(); err != nil {
		_ = file.Close()
		return fmt.Errorf("flush saved manifest: %w", err)
	}
	if err := file.Close(); err != nil {
		return fmt.Errorf("close saved manifest: %w", err)
	}
	return nil
}

func hasOwnershipMarker(path string) (bool, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return false, err
	}
	return bytes.Contains(data, []byte(installDirPrefix)), nil
}

func renderManifest(appID string) string {
	return fmt.Sprintf(`"AppState"
{
	"appid" "%s"
	"universe" "1"
	"name" "Game Shortcut Patcher mapped game"
	"StateFlags" "4"
	"installdir" "%s"
	"LastUpdated" "0"
	"LastPlayed" "0"
	"SizeOnDisk" "0"
	"StagingSize" "0"
	"buildid" "0"
	"UpdateResult" "0"
	"BytesToDownload" "0"
	"BytesDownloaded" "0"
	"BytesToStage" "0"
	"BytesStaged" "0"
	"TargetBuildID" "0"
	"AutoUpdateBehavior" "0"
	"AllowOtherDownloadsWhileRunning" "0"
	"ScheduledAutoUpdate" "0"
	"InstalledDepots"
	{
	}
}
`, appID, installDirPrefix+appID)
}

func discoverSteamAppsPath() (string, error) {
	home, err := os.UserHomeDir()
	if err != nil {
		return "", fmt.Errorf("find home directory: %w", err)
	}

	for _, steamAppsPath := range []string{
		filepath.Join(home, ".local", "share", "Steam", "steamapps"),
		filepath.Join(home, ".var", "app", "com.valvesoftware.Steam", "data", "Steam", "steamapps"),
	} {
		if info, statErr := os.Stat(steamAppsPath); statErr == nil && info.IsDir() {
			return steamAppsPath, nil
		}
	}
	return "", fmt.Errorf("steam steamapps directory could not be discovered")
}
