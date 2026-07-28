package settings

type Settings struct {
	ShowUnlockedAchievements bool `json:"showUnlockedAchievements"`
}

func Default() Settings {
	return Settings{}
}
