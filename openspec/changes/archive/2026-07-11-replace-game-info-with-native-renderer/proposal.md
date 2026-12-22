## Why

Shortcut App Details pages already contain Steam's native Game Info tab, but it describes only the shortcut. A shortcut-to-Steam-app mapping should allow that tab to display the mapped game's native description, metadata, compatibility results, quick links, and feature icons without recreating Steam's UI.

Console investigation confirmed that Steam's native Game Info child accepts `details`, `overview`, and `bSuppressTransition`; `appDetailsStore` can load details for mapped non-owned apps; and public Store category IDs restore the native feature panel when applied to a cloned overview.

## What Changes

- Register the `GameInfo` tab as a shortcut-only replacement alongside `Community`.
- Pass each registered replacement its original Steam tab content so Game Info can reuse the exact native renderer supplied by the current Steam build.
- Load mapped app details through `appDetailsStore.RequestAppDetails`.
- Load mapped public Store categories and apply them to a prototype-preserving overview clone without mutating `appStore`.
- Render a neutral Steam spinner inside the original outer wrapper while mapped data loads; preserve original shortcut content for absent mappings and actual failures.
- Leave ordinary Steam-game tabs unchanged.

## Capabilities

### New Capabilities

- `game-info-tab-content`: Render mapped Steam game information through Steam's native Game Info renderer for shortcut apps.

### Modified Capabilities

- `shortcut-tab-injection`: Supply original tab content to registered replacement components and register `GameInfo`.

## Impact

- `src/tabs/tabs-content-patch.tsx`: pass original content through the registry boundary.
- `src/tabs/tab-registry.ts`: add the Game Info registration and shared replacement props.
- `src/tabs/game-info-tab/`: add the native mapped Game Info wrapper and data loader.
- `src/tabs/community-tab/community-tab.tsx`: reuse shared Steam app ID parsing.
- No backend or dependency changes.
