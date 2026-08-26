package settings

type Settings struct {
	ShowUnlockedAchievements     bool `json:"showUnlockedAchievements"`
	ShowShortcutPlaytime         bool `json:"showShortcutPlaytime"`
	UseBigPictureYouTubeFallback bool `json:"useBigPictureYouTubeFallback"`
}

type Update struct {
	ShowUnlockedAchievements     *bool
	ShowShortcutPlaytime         *bool
	UseBigPictureYouTubeFallback *bool
}

func Default() Settings {
	return Settings{}
}
