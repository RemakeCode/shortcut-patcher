## Context

Shortcut app details pages expose the same Steam App Details tab bar as Steam games, but the Community tab has no useful content for non-Steam shortcuts. The implemented solution replaces the `content` field for Steam's existing Community tab entry when the current app is a shortcut.

The initial route-patch/portal direction was rejected because it targeted too broad a surface:

- `renderFunc` replaced too much of the App Details route and could hide the tab chrome.
- Absolute overlays covered the whole route instead of only the tab panel.
- DOM portals depended on querying the correct CEF document, which is unreliable when Steam has multiple CEF instances.

Runtime investigation confirmed that Steam's App Details page uses an internal Tabs component whose props include:

```ts
{
  tabs: [
    { id: 'WhatsNew', content: ... },
    { id: 'YourStuff', content: ... },
    { id: 'Community', content: ... },
    { id: 'GameInfo', content: ... }
  ]
}
```

That gives the plugin a precise React-level target: replace only `tabs[n].content` for registered tab ids.

## Goals / Non-Goals

**Goals:**

- Replace the Community tab content for shortcut apps only.
- Preserve Steam's original tab bar, navigation, focus behavior, and non-replaced tab content.
- Avoid global DOM querying and portal injection for App Details tab panels.
- Provide a QAM mapping panel to associate shortcuts with real Steam app IDs.
- Fetch and render Steam Community feed content when a mapping exists.
- Fall back to basic shortcut info when no mapping exists or the API has no usable content.
- Keep tab replacements extensible through a registry.

**Non-Goals:**

- Adding new tabs to Steam's tab navigation.
- Modifying Steam games behavior.
- Recreating Steam's full Community tab feature set.
- Moving mapping persistence to the backend.
- Live-refreshing the shortcut list while the QAM panel is open.

## Decisions

1. **Steam Tabs component patch over route patch / DOM portal**
   - **Chosen:** Locate Steam's internal Tabs component with `findModuleByExport`, wrap its component `type`, and replace registered tab `content` props.
   - **Rationale:** The Tabs props expose the exact content field we need. This avoids replacing the whole App Details route and avoids CEF/document mismatch from DOM queries.

2. **Router context over `window.location` for app route state**
   - **Chosen:** Read the current pathname from Steam's React Router context discovered through `ReactRouter`.
   - **Rationale:** Runtime logs showed `window.location.pathname` can lag behind the rendered route or include Steam's `/routes` prefix, while Router context reflects the App Details route Steam is rendering.

3. **Synchronous shortcut guard inside the Tabs wrapper**
   - **Chosen:** Check `window.appStore.GetAppOverviewByAppID(appid)?.BIsShortcut?.()` directly during Tabs render.
   - **Rationale:** The wrapper needs to decide synchronously whether to alter props. The old `useIsShortcut` hook was removed because it is no longer referenced.

4. **Replaceable tab registry**
   - **Chosen:** `src/tabs/tab-registry.ts` exports `REPLACEABLE_TAB_IDS`, `ReplaceableTabId`, and `tabContentRegistry`.
   - **Rationale:** The Steam Tabs patch remains generic. Adding future tab replacements requires registry changes instead of patch control-flow changes.

5. **Decky UI primitives for replacement content**
   - **Chosen:** Use `PanelSection`, `PanelSectionRow`, and `Field` from `@decky/ui`.
   - **Rationale:** These components match Decky/Steam UI conventions and avoid custom global styling.

6. **localStorage over backend for mapping persistence**
   - **Chosen:** Store shortcut-to-Steam-app-ID mappings in `localStorage` under key `game-shortcut-patcher.mappings`.
   - **Rationale:** This keeps the feature frontend-only and is sufficient for current mapping needs.

7. **Frontend `fetch` over backend proxy for API calls**
   - **Chosen:** Call `steamcommunity.com/library/appcommunityfeed/{appid}` directly from `CommunityTabContent`.
   - **Rationale:** The Steam webview can make this request, and no backend behavior is currently implemented for this plugin.

8. **Local `gsp-*` CSS classes over native Steam class resolution**
   - **Chosen:** Drive all card and grid layout with local `gsp-*` CSS classes defined in a `<style>` element. Native Steam classes are not relied upon for layout.
   - **Rationale:** A diagnostic confirmed that 13+ stable names collide — multiple hashed classes share the same unminified name (e.g. `Preview`, `Reset`, `InnerContainer`, `BottomSection`, `Label`, `Body`, `TopSection`, `Header`, `GuideTitle`, `Description`, `MenuButton`, `Controls`). `findClassByName` returns the wrong class for all of these, making native class resolution via `findClassByName` fundamentally unrecoverable with Decky's API. Local CSS avoids this entirely.

9. **No diagnostic or capture-then-resolve machinery**
   - **Chosen:** The `ADDITIONAL_STEAM_COMMUNITY_CLASS_HASHES` diagnostic table, `logAdditionalSteamCommunityClasses` function, `isCommunityTabRoute` function, and related code have been removed from the codebase.
   - **Rationale:** Since native class resolution via `findClassByName` is abandoned (decision 8), the diagnostic infrastructure that was used to probe for stable names serves no purpose and is dead code.

10. **Single CSS Grid row with wrapping over chunked per-row containers**
    - **Chosen:** Render all feed items as direct children of a single `<div role="row">` element. CSS Grid `grid-template-columns: repeat(5, 1fr)` handles wrapping across implicit grid rows. Wide items (videos) get `grid-column: span 2` via `gsp-community-card-cell--wide`.
    - **Rationale:** Steam's native community feed uses one grid row container containing many items, not chunked groups of 5. The previous chunked-row approach (`ROW_CHUNK_SIZE` + `chunkItems`) was a misreading of Steam's DOM. Replacing it with a single CSS Grid container matches Steam's actual layout and eliminates unnecessary row wrappers and `aria-rowindex` computation. The `data-size` and `data-width` per-cell hints are still emitted since Steam's layout code may reference them.

11. **`mediaCardRoot` outer wrapper around all card elements**
    - **Chosen:** Wrap each card's interactive button, creator row, menu button, and stats row inside a single `mediaCardRoot` (`ChildItem`) div, matching Steam's native DOM.
    - **Rationale:** Steam scopes many card-level CSS rules to `.ChildItem` (e.g. focus ring positioning, hover states). Emitting button/creator/menu/stats as siblings of the Focusable (without the wrapper) caused layout to collapse.

12. **`<img role="button">` as the media card button, no `<Focusable>` wrapper**
    - **Chosen:** For media (screenshot, artwork, video) cards, put `role="button"`, `tabIndex={0}`, and click/keydown handlers directly on the `<img>` element, matching Steam's native DOM. The `Focusable` CSS class is also applied to the img via `findClassByName('Focusable')` for Steam's image-styling focus rules.
    - **Rationale:** Steam scopes `img.Focusable` styling and `:focus` rules to the img itself; wrapping it in a Decky `<Focusable>` div breaks those rules. Gamepad activation is handled by the existing click handler on the img.

13. **`<Focusable>` retained for guide cards**
    - **Chosen:** For guide cards, keep the Decky `<Focusable>` React component as the button wrapper with the `guideButton` class, since Steam doesn't put `Focusable` CSS class on its guide button div and gamepad navigation is still required.
    - **Rationale:** Guide cards in Steam's reference use a non-`Focusable` div with `role="button"` and `tabindex="0"`. Decky's `<Focusable>` provides the gamepad activation behavior without conflicting with Steam's guide button CSS.

14. **`data-size` and `data-width` computed from card shape**
    - **Chosen:** Emit `data-size` (`"36"`/`"65"`/`"130"`/`"8"`) and `data-width` (`"1"`/`"0"`/`"2"`) per card based on the item's type and whether the image is tall.
    - **Rationale:** Steam uses `data-size` to compute card spacing in its virtualized masonry layout. Matching the observed values per card shape (screenshot, guide, tall artwork, video) keeps row heights aligned with Steam's expectations.

## Implementation Details

### Module structure

```txt
src/
  index.tsx
    └── installSteamTabsContentPatch() on plugin load
        └── uninstallSteamTabsContentPatch() on plugin dismount

  steam/
    steam-tabs-content-patch.tsx
      ├── findRouterCtx()                  — discover Steam Router context
      ├── looksLikeSteamTabsExport()       — find Steam Tabs webpack module
      ├── installSteamTabsContentPatch()   — wrap/restore Steam Tabs component type
      └── getPatchedTabs()                 — replace registered tab content props

  tab-registry.ts
    ├── REPLACEABLE_TAB_IDS
    ├── ReplaceableTabId
    └── tabContentRegistry                 — Community -> CommunityTabContent

  main.tsx
    └── ShortcutMappingPanel

  hooks/
    ├── useShortcuts.ts                    — read shortcut list from appStore
    └── useShortcutMappings.ts             — localStorage-backed mapping store

  tabs/
    └── community-tab-content.tsx          — rendered inside replaced Community content
```

### Tabs patch flow

```txt
Plugin load
  └── installSteamTabsContentPatch()
      ├── find Steam Router context
      ├── find Steam Tabs module via findModuleByExport
      ├── wrap candidate component type(s)
      └── return uninstall function

Steam renders Tabs
  └── PatchedSteamTabs(props)
      ├── read Router context pathname
      ├── extract /library/app/:appid
      ├── verify app is shortcut
      ├── map props.tabs
      │   ├── registered tab id -> replace content with registry component
      │   └── unregistered tab id -> preserve original tab object
      └── render original Steam Tabs type with patched tabs

Plugin unload
  └── uninstallSteamTabsContentPatch()
      └── restore original Steam component type(s)
```

### Data flow

```txt
QAM Panel
  ├── useShortcuts() -> window.appStore.allApps -> filter shortcuts
  └── useShortcutMappings() -> localStorage["game-shortcut-patcher.mappings"]

App Details Community tab
  ├── Steam Tabs patch extracts shortcut appid from Router context
  ├── CommunityTabContent reads mappings from localStorage
  ├── mapped shortcut -> fetch Steam Community feed for mapped app id
  ├── successful hub response -> render feed cards in single CSS Grid container
  └── no mapping / API failure / empty hub -> render fallback Game Info section
```

### Lifecycle and cleanup

- `index.tsx` installs the Steam Tabs content patch during plugin initialization.
- `index.tsx` calls the returned uninstall function in `onDismount`.
- The uninstall function restores each wrapped Steam Tabs component `type` to its original value.
- `CommunityTabContent` aborts/ignores in-flight feed requests when the mapped app id changes or the component unmounts.

### API details

**Endpoint:** `GET https://steamcommunity.com/library/appcommunityfeed/{appid}`

**Query parameters:**

- `origin=https://steamloopback.host`
- `p=1`
- `rgSections[]=2&rgSections[]=4&rgSections[]=3&rgSections[]=9`
- `filterLanguage=english`
- `languageTag=english`
- `nMaxInappropriateScore=1`

**Relevant response shape:**

```json
{
  "cached": true,
  "hub": [
    {
      "published_file_id": "...",
      "type": 3,
      "title": "...",
      "preview_image_url": "...",
      "rating_stars": 4,
      "votes_for": 111,
      "creator": { "name": "...", "steamid": "...", "avatar": "..." }
    }
  ]
}
```

## Risks / Trade-offs

- [Steam internals] The Tabs module matcher depends on Steam's internal webpack output containing `.TabRowTabs` and `activeTab:`. Mitigation: fail closed with warnings and leave Steam UI unchanged if the module cannot be found or wrapped.
- [Other Tabs usages] Steam uses Tabs in multiple places. Mitigation: wrapper only changes props when it can extract an App Details app id and verify the app is a shortcut.
- [Router context discovery] The Router context is discovered from Decky's `ReactRouter` module instead of a named export. Mitigation: fall back to `window.location.pathname` only if context is unavailable, and fail closed when no app id can be extracted.
- [localStorage scope] Mapping storage is frontend-local. Mitigation: key is namespaced as `game-shortcut-patcher.mappings`; backend persistence can be added later if needed.
- [API failures or empty results] Community feed requests can fail or return no hub items. Mitigation: render fallback Game Info content.
- [Shortcut list stale while QAM panel is open] Shortcut enumeration is a snapshot. Mitigation: user can reopen the panel to refresh shortcut list.
- [Local CSS divergence] Local `gsp-*` CSS classes may drift from Steam's actual styling after client updates. Mitigation: keep CSS minimal and focused on structural layout (grid, gaps, card heights) rather than pixel-perfect colors or typography.
