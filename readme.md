# Shortcut Patcher

Give your non-Steam shortcuts the artwork, game details, news, and community content of their matching Steam games. Shortcut Patcher is a Decky Loader plugin that puts this content right in your Steam library.

![Steam Home showing game artwork and playtime for a mapped shortcut](.github/assets/home-artwork-playtime.png)

## Before and after

| Before mapping                                                                                    | After mapping                                                                                 |
| ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| ![Game Info for a non-Steam shortcut before mapping](.github/assets/before-mapping-game-info.png) | ![Game Info with artwork and game details after mapping](.github/assets/mapped-game-info.png) |

## What you can do

- **See game news on Home.** Turn on **Show managed game news on Home** to bring announcements from mapped games into Steam’s What’s New feed.
- **Play YouTube in fullscreen.** Open Community videos in the popup player on mapped shortcuts. For owned Steam games, turn on **Use fallback YouTube player in Big Picture**.
- **Show missing shortcut playtime.** Turn on **Show Shortcut Playtime** for total and recent playtime on Steam Home, even without a mapping. Mapped shortcuts can also show it in Your Stuff and Achievements.
- **See achievement unlocks in Steam.** Use [Sentinel Achievement Watcher](https://github.com/RemakeCode/sentinel) to show your unlocks and progress in Your Stuff and on the full Achievements page.
- **Keep a game page after removing its shortcut.** Choose **Manage mappings → Preserve** to keep the page in your library, retain its saved lifetime playtime, and keep it linked to your Sentinel Achievement Watcher unlocks. Preserved pages stay out of Home’s Recent Games.

### More before-and-after views

| Steam tab  | Before mapping                                                                      | After mapping                                                                                         |
| ---------- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Activity   | ![Shortcut Activity before mapping](.github/assets/before-mapping-activity.png)     | ![Activity with game announcements after mapping](.github/assets/mapped-activity-news.png)            |
| Your Stuff | ![Shortcut Your Stuff before mapping](.github/assets/before-mapping-your-stuff.png) | ![Your Stuff with game achievements after mapping](.github/assets/mapped-your-stuff-achievements.png) |

### More screenshots

| Community feed                                                                    | Community video player                                                               |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| ![Steam Community feed on a mapped shortcut](.github/assets/mapped-community.png) | ![A community video playing inside Steam](.github/assets/community-video-player.png) |

| Full achievement page                                                                      | Sentinel unlocks in Your Stuff                                                                                 |
| ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| ![Steam's full achievement page for a mapped game](.github/assets/achievement-details.png) | ![Your Stuff showing unlocks supplied by Sentinel](.github/assets/mapped-your-stuff-unlocked-achievements.png) |

| Post-game summary                                                                           | Decky settings                                                                                 |
| ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| ![Steam's post-game summary after a shortcut session](.github/assets/post-game-summary.png) | ![Shortcut Patcher mapping controls and settings in Decky](.github/assets/plugin-settings.png) |

## Map your first shortcut

1. Add your game to Steam as a non-Steam shortcut.
2. Open **Shortcut Patcher** in the [Decky panel](.github/assets/plugin-settings.png).
3. Select the shortcut, search for the matching Steam game, and save the mapping.
4. Open the shortcut in your Steam library to see its updated page.

Requires Decky Loader 4.0.0-pre1 or later. Shortcut playtime and achievement unlocks are displayed locally.
