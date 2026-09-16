package mappings

import (
	"fmt"
	"strconv"
)

type Mapping struct {
	ShortcutAppID string `json:"shortcutAppId"`
	SteamAppID    string `json:"steamAppId"`
	Name          string `json:"name"`
	SaveToSteam   bool   `json:"saveToSteam,omitempty"`
	Playtime      int    `json:"playtime,omitempty"`
}

func ValidateAppID(value string) error {
	if value == "" {
		return fmt.Errorf("AppID is required")
	}
	if value[0] == '0' {
		return fmt.Errorf("AppID must be a canonical positive decimal value")
	}

	parsed, err := strconv.ParseUint(value, 10, 32)
	if err != nil || parsed == 0 {
		return fmt.Errorf("AppID must be a positive unsigned 32-bit decimal value")
	}
	if strconv.FormatUint(parsed, 10) != value {
		return fmt.Errorf("AppID must be a canonical positive decimal value")
	}
	return nil
}

func ValidateName(value string) error {
	if value == "" {
		return fmt.Errorf("name is required")
	}
	return nil
}

func Validate(values []Mapping) error {
	if values == nil {
		return fmt.Errorf("mappings must be an array")
	}

	seen := make(map[string]struct{}, len(values))
	for index, mapping := range values {
		if err := ValidateAppID(mapping.ShortcutAppID); err != nil {
			return fmt.Errorf("mapping %d shortcutAppId: %w", index, err)
		}
		if err := ValidateAppID(mapping.SteamAppID); err != nil {
			return fmt.Errorf("mapping %d steamAppId: %w", index, err)
		}
		if err := ValidateName(mapping.Name); err != nil {
			return fmt.Errorf("mapping %d name: %w", index, err)
		}
		if _, exists := seen[mapping.ShortcutAppID]; exists {
			return fmt.Errorf("duplicate shortcutAppId %q", mapping.ShortcutAppID)
		}
		seen[mapping.ShortcutAppID] = struct{}{}
	}
	return nil
}
