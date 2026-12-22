## Why

The spike proved that one App Details body bridge can preserve Steam's tab shell and expose the full
section set with substantially less tab-by-tab adaptation. Using a managed ACF to supply that data,
however, adds duplicate entries, restart timing, hidden-collection state, and native ownership side
effects to active shortcuts.

## What Changes

- Replace the main branch's per-tab mapped-prop traversal with one shortcut-scoped App Details body
  bridge.
- Keep the shortcut as the active route, banner, action row, launch identity, and artwork source.
- Supply the body bridge with main's synthetic mapped overview, mapped details request, Store metadata,
  shortcut playtime, and existing achievement and Activity integrations.
- Keep managed ACF creation limited to the explicit preserve-in-Steam flow after the shortcut is gone;
  active shortcut mappings do not create or require an ACF.
- Remove the spike's managed-entry visibility tracking, native-overview requirement, and broad route
  history rewriting.
- Preserve main's narrow partner-event navigation handling and mapped achievement-page routing from
  both Activity and Your Stuff.
- Supersede the in-progress `adopt-acf-hybrid-app-details` direction, whose mapping-bound ACF premise is
  no longer accepted.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `shortcut-tab-injection`: Move mapped data injection from individual tab trees to a single
  shortcut-scoped App Details body bridge without requiring native ACF-backed stores.
- `game-info-tab-content`: Source mapped Game Info from synthetic overview/details and Store metadata
  while retaining Steam's native renderer.
- `your-stuff-tab-content`: Supply mapped Your Stuff through the shared body bridge while preserving
  adapted achievement data and full achievement-route navigation.

## Impact

- Primarily affects `src/tabs/app-details-patch.tsx`, the spike's
  `src/tabs/native-tabs-data-patch.tsx`, mapped overview/details utilities, and plugin lifecycle setup in
  `src/index.tsx`.
- Reuses the existing achievement route/store, Activity, shortcut playtime, and Community video
  integrations instead of replacing them.
- Removes active-shortcut dependence on backend manifest creation and frontend hidden-collection
  management. The existing posterity `saveToSteam` flow remains responsible for preserved ACFs.
- Requires manual Steam CEF validation for all tabs, Play and Manage behavior, tab navigation,
  achievement-page navigation, artwork, and plugin reload cleanup.
