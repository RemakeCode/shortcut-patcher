## Why

Non-Steam games (shortcuts) added to Steam show empty tab content in the library app details page — tab navigation works and is visible, but the Community tab has no content because Steam has no community data for shortcuts. This wastes screen space and misses an opportunity to surface useful per-game metadata and launcher info.

Additionally, users have no way to associate a shortcut with its real Steam game counterpart to pull live community content (screenshots, guides, artwork) into the Community tab.

## What Changes

- When viewing a shortcut's app details page, detect which tab is active and inject custom content into the empty tab content area via React portal.
- For the Community tab on shortcuts, render a native-looking section with game metadata, launcher links, and custom info using Steam's own CSS classes and `@decky/ui` components.
- Add a mapping UI in the plugin's Quick Access Menu (QAM) panel where users can associate a shortcut with a real Steam app ID. Mappings are saved to `localStorage`.
- When a mapping exists, the Community tab fetches community feed data from Steam's API (`steamcommunity.com/library/appcommunityfeed/{appid}`) and renders hub items grouped by type (screenshots, artwork, guides).
- When no mapping exists or the API fails, fall back to displaying local shortcut metadata (name, executable, launch options).
- Fix the portal injection selector from `gamepadTabbedPageClasses.TabContents` to `gamepadTabbedPageClasses.TabContentsScroll` based on DOM analysis.
- Leave Steam games unchanged (only target `BIsShortcut` apps).
- Leave tab navigation/headers untouched — only the content area inside the existing tab is modified.
- No new dependencies — only `@decky/ui` and `@decky/api` (already in the project).

## Capabilities

### New Capabilities

- `shortcut-tab-injection`: Detect active tab on shortcut app details pages and inject custom React content into the empty `TabContentsScroll` DOM container via portal, scoped to the specific app.
- `community-tab-content`: Build native-styled Community tab content for shortcuts — locally-sourced metadata (name, executable, launch options), and when a mapping to a real Steam app ID is configured, fetch and render community feed content (hub items grouped by type) from the Steam Community API.
- `shortcut-mapping-ui`: Plugin QAM panel with a dropdown listing all shortcuts and a text field for entering the corresponding Steam app ID. Mappings persisted to `localStorage`.

### Modified Capabilities

- _(none — no existing specs are being changed)_

## Impact

- **`src/index.tsx`**: Add tab detection, portal injection, and shortcut identification logic inside the existing route patch wrapper. Fix selector to use `TabContentsScroll`. Follows frontend conventions: `import type` for type-only deps, `LOG_PREFIX` for logging, paired cleanup in `onDismount`.
- **`src/types.d.ts`** (modified): Extend `Window.appStore` with `allApps` getter. Add `ShortcutApp` interface for shortcut overview entries.
- **`src/tabs/community-tab-content.tsx`** (modified): Add fetch logic for Steam Community API using mapped app ID. Render hub items grouped by type. Fall back to local metadata display.
- **`src/qam/shortcut-mapping-panel.tsx`** (new): QAM panel UI with dropdown (`@decky/ui` `Dropdown`) + text field (`@decky/ui` `TextField`) for shortcut-to-Steam-app mapping.
- **`src/hooks/useShortcuts.ts`** (new): Hook that reads `window.appStore.allApps` on mount and filters for `EAppType.Shortcut`.
- **`src/hooks/useShortcutMappings.ts`** (new): Hook wrapping `localStorage` for CRUD on shortcut-to-Steam-app-ID mappings.
- **`src/main.tsx`** (modified): Replace placeholder content with `<ShortcutMappingPanel />`.
- Uses only existing `@decky/ui` exports: `gamepadTabbedPageClasses`, `PanelSection`, `PanelSectionRow`, `Field`, `Dropdown`, `TextField`, `useParams`.

## Out of Scope (future)

- Live cache-busting on shortcut install/uninstall via `SteamClient.Apps.RegisterForAppOverviewChanges` — deferred; current design reads `allApps` once on mount.
- Rich media rendering (inline images) for API content — deferred; current design shows text-only metadata from API items (title, creator, score).
- Backend proxy for API requests — frontend `fetch` works in the Steam webview context.
