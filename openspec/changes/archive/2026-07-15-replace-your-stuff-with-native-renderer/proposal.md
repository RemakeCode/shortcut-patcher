## Why

Mapped shortcut App Details pages expose Steam's native **Your Stuff** tab, but the tab currently reflects only the shortcut. Steam's native component can present achievements, cards, DLC, Workshop, screenshots, reviews, and notes when it receives mapped game data. For mapped non-owned games, Steam does not always hydrate achievement definitions, even after its native component mounts.

Steam's unauthenticated `IPlayerService/GetGameAchievements/v1` endpoint supplies the public achievement catalog needed to fill that gap: localized names and descriptions, normal and grayscale icon hashes, hidden state, global completion percentage, progress bounds, groups, and total count. It explicitly permits the Steam CEF `https://steamloopback.host` origin.

## What Changes

- Register `YourStuff` as a shortcut-only replacement that reuses the exact native outer wrapper and child selected by Steam's current App Details view.
- Load the mapped Steam app's native details and build a derived overview without mutating Steam's global app store.
- Provide mapped native sections to the native renderer, preserving Steam-owned cards, DLC, Workshop, screenshots, reviews, and notes behavior wherever data is available.
- Steam's native `AchievementsSection` was verified empty for mapped non-owned shortcuts after its normal request lifecycle.
- Adapt public mapped achievement metadata into the native achievement data shape, showing all entries locked and using global completion data when no optional state provider is enabled.
- Add a persisted, default-off `Show Unlocked Achievements from Sentinel` option that merges Sentinel's local unlock and progress state into the native achievement model.
- Keep the existing shortcut Your Stuff content as the fallback for absent mappings, invalid native element shapes, and request failures. Ordinary Steam game tabs remain unchanged.

## Capabilities

### New Capabilities

- `your-stuff-tab-content`: Render mapped shortcut Your Stuff content through Steam's native renderer and provide public achievement metadata when Steam does not.

### Modified Capabilities

- `shortcut-tab-injection`: Register the `YourStuff` tab replacement and pass it the original Steam tab content through the existing replacement contract.

## Impact

- `src/tabs/tab-registry.ts`: register the shortcut-only Your Stuff replacement.
- `src/tabs/your-stuff-tab/`: add the native wrapper, mapped-data lifecycle, and native public/Sentinel achievement adapter.
- `src/shared/`: use the existing shared `Fetcher` for typed public catalog and optional Sentinel retrieval, session caching, and persisted Sentinel settings.
- `src/qam/shortcut-mapping-panel.tsx`: expose the global Sentinel opt-in.
- `src/tabs/tabs-content-patch.tsx`: no new control flow is expected; it already passes original content to registered replacements.
- No backend, credentials, or new dependencies.
