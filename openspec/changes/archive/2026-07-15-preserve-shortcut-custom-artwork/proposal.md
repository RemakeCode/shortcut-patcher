## Why

Mapped shortcut pages correctly use the mapped Steam app for native content, but Steam's custom artwork is stored under the shortcut app ID. Native Game Info and achievement views consequently fall back to official mapped-app art instead of the user's SteamGrid artwork.

## What Changes

- Preserve a shortcut's custom vertical, landscape, hero, and logo artwork while native mapped content renders.
- Redirect only Steam's custom-art URL resolution for mapped non-owned apps to the source shortcut overview.
- Keep mapped app IDs for content, navigation, achievements, and ordinary official-art fallbacks.
- Restore all patched Steam helper methods on plugin teardown.

## Impact

- Add a shared shortcut-artwork marker and scoped asset-helper patch.
- Mark derived overviews produced by Game Info and Your Stuff.
- Install the helper patch with the existing plugin lifecycle.
