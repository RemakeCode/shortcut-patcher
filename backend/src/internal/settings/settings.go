package settings

type Settings struct {
	ShowUnlockedAchievements bool `json:"showUnlockedAchievements"`
	ShowShortcutPlaytime     bool `json:"showShortcutPlaytime"`
}

type Update struct {
	ShowUnlockedAchievements *bool
	ShowShortcutPlaytime     *bool
}

func Default() Settings {
	return Settings{}
}
