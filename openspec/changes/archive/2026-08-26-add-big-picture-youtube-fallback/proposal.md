## Why

Steam Big Picture displays a non-playing "Watch YouTube Video" fallback for Community video cards in both
Gamescope and a KDE desktop session, while the desktop Steam Community Hub plays the same videos normally.
The current plugin bypasses this only for mapped shortcuts, so other Steam titles classified as games remain
affected.

## What Changes

- Add a persisted, default-off setting named **Use fallback YouTube player in Big Picture**.
- When enabled in Big Picture, use the existing `youtube-nocookie.com` modal player for eligible native
  Community video cards from all Steam titles classified as games and from mapped shortcuts.
- Preserve Steam's native Community video behavior in Desktop Steam, when the setting is disabled, when a
  video ID is unavailable, and after the plugin or relevant Community views unmount.
- Keep the fallback limited to native Community video activation; it does not replace arbitrary YouTube links
  or unrelated Steam video surfaces.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `video-youtube-link`: Make Community YouTube fallback playback an opt-in Big Picture capability for every
  Steam title classified as a game as well as mapped shortcuts.
- `community-tab-content`: Replace the current shortcut-only Community video override boundary with the
  configured Big Picture fallback boundary while preserving native Community behavior outside it.

## Impact

- Frontend setting persistence and the QAM settings UI.
- `src/tabs/community-tab/video-patch.tsx` and its App Details lifecycle integration.
- The existing durable-state API gains one optional boolean setting; no new endpoint, dependency, desktop Steam
  Community feed behavior, or non-Community YouTube surface is changed.
