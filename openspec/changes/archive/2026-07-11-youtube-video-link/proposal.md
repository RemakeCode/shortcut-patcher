## Status

Re-scoped and implemented through `replace-community-feed-with-native-renderer`.

## Why

Steam's native Community video card attempts to use its embedded YouTube player, but the Steam CEF `youtube` feature gate is disabled in the observed context. Clicking a video does not insert `https://www.youtube.com/iframe_api`, and `window.YT` remains undefined. Direct iframe testing inside Steam's `https://steamloopback.host` document successfully plays YouTube videos.

## What Changes

- Reuse the already-discovered native Community video component.
- While shortcut Community replacement content is mounted, show a Decky modal containing a `youtube-nocookie.com` iframe for `strVideoID` instead of invoking the unavailable native embedded player.
- Restore Steam's original `PlayVideo` descriptor when shortcut Community content unmounts.
- Leave ordinary Steam-game Community behavior unchanged.

## Capabilities

### New Capabilities

- `video-youtube-link`: Shortcut Community videos play inside a Steam modal when native embedded playback is unavailable.

### Modified Capabilities

- `community-tab-content`: Native video activation is overridden only within the shortcut replacement lifecycle.

## Impact

- No custom card or feed renderer is reintroduced.
- The patch uses the existing native module resolver and has paired cleanup.
