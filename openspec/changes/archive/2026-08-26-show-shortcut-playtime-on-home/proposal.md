## Why

Steam records non-Steam shortcut playtime and exposes it through `SteamClient.Apps.GetPlaytime(shortcutAppId)`, but a shortcut's `AppOverview` can report zero lifetime and recent playtime. Steam Home, the mapped App Details `Your Stuff` tab, and the full Achievements route all render playtime from overview fields, so those native surfaces can omit or mix playtime even though Steam has the shortcut-owned values.

## What Changes

- Add an opt-in `Show Shortcut Playtime` setting, persisted with the plugin's existing settings and disabled by default.
- Fetch each Steam shortcut's own lifetime and last-two-weeks playtime once per reconciliation generation using the shortcut AppID; do not use the mapped Steam AppID as the playtime source.
- Project the same shortcut-owned playtime snapshot into every overview used to present that shortcut: the live shortcut overview consumed by Home, the synthetic mapped overview used by App Details `Your Stuff`, and the synthetic overview used by the full Achievements route.
- Let Steam's native components independently render total and recent playtime according to which values are positive; do not add a custom label, formatter, or relative last-played text.
- Apply the behavior to every shortcut on shared-overview surfaces, whether mapped by Game Shortcut Patcher or not, while applying mapped synthetic-overview behavior only where a mapping already exists.
- Preserve shortcut identity, artwork, launch behavior, mapping state, and native recently-played ordering.
- Restore plugin-owned overview changes when the setting is disabled, a shortcut disappears, hydration fails, or the plugin dismounts; avoid overwriting overview playtime owned by Steam or another plugin.
- Refresh a shortcut's snapshot when its native Steam game-session lifetime notification reports that it has stopped, so Home receives the latest post-session playtime without polling.

## Capabilities

### New Capabilities

- `shortcut-playtime-presentation`: Opt-in projection of one shortcut-owned Steam playtime snapshot into Steam's native Home, App Details `Your Stuff`, and full Achievements presentations.

### Modified Capabilities

- `shortcut-mapping-search`: Hide and restore the new unrelated setting together with the existing Sentinel setting while a mapping flow is active.

## Impact

- `src/shared/backend-state/state-service.ts` and `src/shared/hooks/useSettings.ts`: extend the hydrated settings snapshot and mutation helper.
- `src/qam/shortcut-mapping-panel.tsx`: expose the persisted toggle outside active mapping flows.
- `src/index.tsx` and a focused shortcut-playtime coordinator: fetch, cache, refresh, project, and completely clean up shortcut-owned playtime after settings hydration.
- `src/shared/utils/mapped-app-overview.ts`, the App Details patch, and achievement-route overview registration: ensure mapped synthetic overviews use the same shortcut playtime snapshot rather than mapped-game playtime while the feature is enabled.
- Go settings model, validation, defaults, persistence, and API tests: accept the new boolean without changing mapping behavior.
- Steam runtime integration: enumerate shortcuts from Steam's live app store, call `SteamClient.Apps.GetPlaytime` with each shortcut AppID, update only the two observable playtime fields, and notify the live app map where required; no new dependency or custom Steam renderer is required.
