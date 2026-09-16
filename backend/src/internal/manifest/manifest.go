package manifest

import (
	"bufio"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"unicode"

	"gsp/backend/internal/mappings"
)

const (
	MaxManifestBytes      = 2 << 20
	SavedInstallDirPrefix = "__gsp_saved_"
)

var (
	ErrConflict = errors.New("manifest destination is already in use")
	ErrNotFound = errors.New("saved manifest was not found")
	ErrNotOwned = errors.New("manifest ownership could not be verified")
)

type Library struct {
	Root      string
	SteamApps string
}

type Location struct {
	LibraryRoot  string
	ManifestPath string
	InstallDir   string
}

type Invariants struct {
	AppID           string
	StateFlags      int
	SizeOnDisk      int64
	InstalledDepots []string
	InstallDir      string
}

type Resolver func() ([]Library, error)

type Manager struct {
	resolve Resolver
}

type token struct {
	value string
	kind  tokenKind
}

type tokenKind uint8

const (
	tokenString tokenKind = iota
	tokenOpen
	tokenClose
)

func NewManager(resolve Resolver) *Manager {
	return &Manager{resolve: resolve}
}

func NewDefaultManager() *Manager {
	return NewManager(discoverLibraries)
}

func (manager *Manager) Libraries() ([]Library, error) {
	return manager.resolve()
}

func (manager *Manager) Prepare(appID string) (Location, error) {
	if err := mappings.ValidateAppID(appID); err != nil {
		return Location{}, err
	}
	libraries, err := manager.resolve()
	if err != nil {
		return Location{}, err
	}
	if len(libraries) == 0 {
		return Location{}, fmt.Errorf("no Steam library locations were discovered")
	}
	for _, library := range libraries {
		path := filepath.Join(library.SteamApps, "appmanifest_"+appID+".acf")
		if _, err := os.Stat(path); err == nil {
			return Location{}, fmt.Errorf("%w: %s", ErrConflict, path)
		} else if !errors.Is(err, os.ErrNotExist) {
			return Location{}, fmt.Errorf("inspect manifest %s: %w", path, err)
		}
	}
	primary := libraries[0]
	return Location{
		LibraryRoot:  primary.Root,
		ManifestPath: filepath.Join(primary.SteamApps, "appmanifest_"+appID+".acf"),
		InstallDir:   SavedInstallDirPrefix + appID,
	}, nil
}

func (manager *Manager) ValidateLocation(location Location, appID string) error {
	if err := mappings.ValidateAppID(appID); err != nil {
		return err
	}
	libraries, err := manager.resolve()
	if err != nil {
		return err
	}
	for _, library := range libraries {
		if filepath.Clean(library.Root) != filepath.Clean(location.LibraryRoot) {
			continue
		}
		expected := filepath.Join(library.SteamApps, "appmanifest_"+appID+".acf")
		if filepath.Clean(expected) != filepath.Clean(location.ManifestPath) {
			return ErrNotOwned
		}
		if location.InstallDir != SavedInstallDirPrefix+appID {
			return ErrNotOwned
		}
		return nil
	}
	return ErrNotOwned
}

func (manager *Manager) Create(location Location, appID string) (Invariants, error) {
	if err := manager.ValidateLocation(location, appID); err != nil {
		return Invariants{}, err
	}
	if err := os.MkdirAll(filepath.Dir(location.ManifestPath), 0o700); err != nil {
		return Invariants{}, fmt.Errorf("create Steam library directory: %w", err)
	}
	file, err := os.OpenFile(location.ManifestPath, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o600)
	if err != nil {
		if errors.Is(err, os.ErrExist) {
			return Invariants{}, fmt.Errorf("%w: %s", ErrConflict, location.ManifestPath)
		}
		return Invariants{}, fmt.Errorf("create saved manifest: %w", err)
	}
	defer file.Close()

	content := renderManifest(appID, location.InstallDir)
	if _, err := file.WriteString(content); err != nil {
		return Invariants{}, fmt.Errorf("write saved manifest: %w", err)
	}
	if err := file.Sync(); err != nil {
		return Invariants{}, fmt.Errorf("flush saved manifest: %w", err)
	}

	invariants, err := manager.Verify(location, appID)
	if err != nil {
		return Invariants{}, err
	}
	return invariants, nil
}

func (manager *Manager) Verify(location Location, appID string) (Invariants, error) {
	if err := manager.ValidateLocation(location, appID); err != nil {
		return Invariants{}, err
	}
	data, err := os.ReadFile(location.ManifestPath)
	if errors.Is(err, os.ErrNotExist) {
		return Invariants{}, ErrNotFound
	}
	if err != nil {
		return Invariants{}, fmt.Errorf("read saved manifest: %w", err)
	}
	if len(data) > MaxManifestBytes {
		return Invariants{}, fmt.Errorf("saved manifest exceeds size limit")
	}
	root, err := parse(data)
	if err != nil {
		return Invariants{}, fmt.Errorf("parse saved manifest: %w", err)
	}
	appState, ok := root["AppState"].(map[string]any)
	if !ok {
		return Invariants{}, ErrNotOwned
	}
	if appState["appid"] != appID {
		return Invariants{}, ErrNotOwned
	}
	stateFlags, err := integerValue(appState["StateFlags"])
	if err != nil || stateFlags != 4 {
		return Invariants{}, ErrNotOwned
	}
	sizeOnDisk, err := integerValue(appState["SizeOnDisk"])
	if err != nil || sizeOnDisk != 0 {
		return Invariants{}, ErrNotOwned
	}
	installDir, ok := appState["installdir"].(string)
	if !ok || installDir != location.InstallDir {
		return Invariants{}, ErrNotOwned
	}
	installedDepots, ok := appState["InstalledDepots"].(map[string]any)
	if !ok || len(installedDepots) != 0 {
		return Invariants{}, ErrNotOwned
	}
	return Invariants{
		AppID:           appID,
		StateFlags:      stateFlags,
		SizeOnDisk:      int64(sizeOnDisk),
		InstalledDepots: []string{},
		InstallDir:      installDir,
	}, nil
}

func (manager *Manager) Remove(location Location, appID string) error {
	if _, err := manager.Verify(location, appID); err != nil {
		if errors.Is(err, ErrNotFound) {
			return nil
		}
		return err
	}
	if err := os.Remove(location.ManifestPath); err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil
		}
		return fmt.Errorf("remove saved manifest: %w", err)
	}
	return nil
}

func renderManifest(appID, installDir string) string {
	return fmt.Sprintf(`"AppState"
{
	"appid" "%s"
	"universe" "1"
	"name" "Game Shortcut Patcher saved record"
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
`, appID, installDir)
}

func parse(data []byte) (map[string]any, error) {
	if len(data) > MaxManifestBytes {
		return nil, fmt.Errorf("input exceeds size limit")
	}
	tokens, err := tokenize(data)
	if err != nil {
		return nil, err
	}
	if len(tokens) < 2 || tokens[0].kind != tokenString || tokens[1].kind != tokenOpen {
		return nil, fmt.Errorf("root object is missing")
	}
	root, next, err := parseObject(tokens, 2)
	if err != nil {
		return nil, err
	}
	if next != len(tokens) {
		return nil, fmt.Errorf("trailing manifest data")
	}
	return map[string]any{tokens[0].value: root}, nil
}

func parseObject(tokens []token, index int) (map[string]any, int, error) {
	result := make(map[string]any)
	for index < len(tokens) && tokens[index].kind != tokenClose {
		if tokens[index].kind != tokenString || index+1 >= len(tokens) {
			return nil, index, fmt.Errorf("invalid key-value pair")
		}
		key := tokens[index].value
		index++
		if _, exists := result[key]; exists {
			return nil, index, fmt.Errorf("duplicate key %q", key)
		}
		if tokens[index].kind == tokenOpen {
			value, next, err := parseObject(tokens, index+1)
			if err != nil {
				return nil, next, err
			}
			result[key] = value
			index = next
			continue
		}
		if tokens[index].kind != tokenString {
			return nil, index, fmt.Errorf("invalid value for %q", key)
		}
		result[key] = tokens[index].value
		index++
	}
	if index >= len(tokens) || tokens[index].kind != tokenClose {
		return nil, index, fmt.Errorf("unterminated object")
	}
	return result, index + 1, nil
}

func tokenize(data []byte) ([]token, error) {
	reader := bufio.NewReader(strings.NewReader(string(data)))
	var tokens []token
	for {
		r, _, err := reader.ReadRune()
		if errors.Is(err, io.EOF) {
			return tokens, nil
		}
		if err != nil {
			return nil, err
		}
		if unicode.IsSpace(r) {
			continue
		}
		if r == '/' {
			next, _, readErr := reader.ReadRune()
			if readErr == nil && next == '/' {
				for {
					lineRune, _, lineErr := reader.ReadRune()
					if lineErr != nil || lineRune == '\n' {
						break
					}
				}
				continue
			}
			if readErr == nil {
				_ = reader.UnreadRune()
			}
			return nil, fmt.Errorf("unexpected character %q", r)
		}
		if r == '{' {
			tokens = append(tokens, token{kind: tokenOpen})
			continue
		}
		if r == '}' {
			tokens = append(tokens, token{kind: tokenClose})
			continue
		}
		if r != '"' {
			return nil, fmt.Errorf("expected quoted string, got %q", r)
		}
		var value strings.Builder
		for {
			valueRune, _, valueErr := reader.ReadRune()
			if valueErr != nil {
				return nil, fmt.Errorf("unterminated quoted string")
			}
			if valueRune == '"' {
				break
			}
			if valueRune == '\\' {
				escaped, _, escapeErr := reader.ReadRune()
				if escapeErr != nil {
					return nil, fmt.Errorf("unterminated escape")
				}
				value.WriteRune(escaped)
				continue
			}
			value.WriteRune(valueRune)
		}
		tokens = append(tokens, token{value: value.String(), kind: tokenString})
	}
}

func integerValue(value any) (int, error) {
	textValue, ok := value.(string)
	if !ok {
		return 0, fmt.Errorf("integer value is not a string")
	}
	parsed, err := strconv.ParseInt(textValue, 10, 64)
	if err != nil || parsed < 0 || parsed > int64(^uint(0)>>1) {
		return 0, fmt.Errorf("invalid integer value")
	}
	return int(parsed), nil
}

func discoverLibraries() ([]Library, error) {
	candidates := make([]string, 0, 4)
	for _, key := range []string{"GSP_STEAM_ROOT", "STEAM_ROOT"} {
		if value := strings.TrimSpace(os.Getenv(key)); value != "" {
			candidates = append(candidates, value)
		}
	}
	if home := os.Getenv("HOME"); home != "" {
		candidates = append(candidates,
			filepath.Join(home, ".local", "share", "Steam"),
			filepath.Join(home, ".steam", "steam"),
		)
	}
	if dataHome := os.Getenv("XDG_DATA_HOME"); dataHome != "" {
		candidates = append(candidates, filepath.Join(dataHome, "Steam"))
	}

	seen := make(map[string]struct{})
	libraries := make([]Library, 0, 4)
	for _, candidate := range candidates {
		root, err := filepath.Abs(filepath.Clean(candidate))
		if err != nil {
			continue
		}
		if _, exists := seen[root]; exists {
			continue
		}
		steamApps := filepath.Join(root, "steamapps")
		if info, statErr := os.Stat(steamApps); statErr != nil || !info.IsDir() {
			continue
		}
		seen[root] = struct{}{}
		libraries = append(libraries, Library{Root: root, SteamApps: steamApps})
		break
	}
	if len(libraries) == 0 {
		return nil, fmt.Errorf("Steam root could not be discovered")
	}

	primary := libraries[0]
	data, err := os.ReadFile(filepath.Join(primary.SteamApps, "libraryfolders.vdf"))
	if err == nil && len(data) <= MaxManifestBytes {
		if configured, parseErr := parseLibraryFolders(data); parseErr == nil {
			for _, root := range configured {
				absolute, absErr := filepath.Abs(filepath.Clean(root))
				if absErr != nil || absolute == primary.Root {
					continue
				}
				steamApps := filepath.Join(absolute, "steamapps")
				if info, statErr := os.Stat(steamApps); statErr != nil || !info.IsDir() {
					continue
				}
				if _, exists := seen[absolute]; exists {
					continue
				}
				seen[absolute] = struct{}{}
				libraries = append(libraries, Library{Root: absolute, SteamApps: steamApps})
			}
		}
	}
	return libraries, nil
}

func parseLibraryFolders(data []byte) ([]string, error) {
	tokens, err := tokenize(data)
	if err != nil {
		return nil, err
	}
	var roots []string
	for index := 0; index+1 < len(tokens); index++ {
		if tokens[index].kind == tokenString && tokens[index].value == "path" && tokens[index+1].kind == tokenString {
			roots = append(roots, tokens[index+1].value)
		}
	}
	return roots, nil
}
