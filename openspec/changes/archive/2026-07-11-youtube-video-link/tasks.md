## 1. Native shortcut video patch

- [x] 1.1 Reuse the Community video component found by `PlayVideo` and `PauseVideo`
- [x] 1.2 Show an inline `youtube-nocookie.com` player modal for a valid `strVideoID`
- [x] 1.3 Preserve Steam's original method for missing video IDs
- [x] 1.4 Scope installation to mounted shortcut Community content and restore on cleanup
- [x] 1.5 Blank and remove the player iframe on modal unmount; use a modal-managed responsive 16:9 frame

## 2. Validation

- [x] 2.1 Run formatting, TypeScript, and build validation
- [x] 2.2 Manually verify shortcut inline playback and confirm ordinary Steam apps remain unchanged
