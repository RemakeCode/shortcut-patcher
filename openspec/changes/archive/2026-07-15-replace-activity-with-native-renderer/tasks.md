## 1. Confirmed native contracts

- [x] 1.1 Capture the per-game `WhatsNew` outer/child contract and supported section gates.
- [x] 1.2 Verify mapped `activity` renders announcements with working links, scrolling, and controller navigation.
- [x] 1.3 Identify `UserNews.GetUserNews` event type `2` and `achievement_display_data` as the persistent achievement feed model.
- [x] 1.4 Verify a synthetic Sentinel achievement renders and navigates correctly as a native dated Activity event.
- [x] 1.5 Verify Steam's post-game summary store accepts adapted mapped achievements and renders them natively.

## 2. Shared mapped achievement provider

- [x] 2.1 Extract or expose the public-catalog/Sentinel adapter so Your Stuff and Activity share one final achievement-data provider.
- [x] 2.2 Preserve session caching, hidden-achievement handling, route payload persistence, and the default-off Sentinel setting.
- [x] 2.3 Ensure Activity can load final achievement data without visiting Your Stuff first.

## 3. Native Activity replacement

- [x] 3.1 Register `WhatsNew` in the shortcut-only tab registry.
- [x] 3.2 Validate and clone the original Activity outer element and native child.
- [x] 3.3 Load mapped details through the shared bounded request and build the mapped artwork-aware overview.
- [x] 3.4 Render the native child with mapped props and `activity` plus `postgamesummary` section gates.
- [x] 3.5 Preserve original content for missing mappings, invalid native contracts, and mapped-detail failures.
- [x] 3.6 Guard asynchronous state against unmounts and mapping changes.
- [x] 3.7 Keep native Activity announcement artwork separate from custom shortcut artwork used by the achievement route, including the small announcement game icon.
- [x] 3.8 Preserve the shortcut route for mapped partner-event modals and register their mapped overview independently of Sentinel.
- [x] 3.9 Retain the mounted native tab tree while a changed Sentinel setting refreshes its achievement snapshot, and replace the scoped registration only after that snapshot settles.
- [x] 3.10 Promote the validated complete native Tabs wrapper to production and remove the superseded per-tab registry and replacement components.
- [x] 3.11 Name retained feature-gap modules as scoped patches while keeping them under their corresponding tab folders.
- [x] 3.12 Group shared mapped-data and mapped-overview helpers under `src/shared/utils`.
- [x] 3.13 Consolidate generic Steam app-ID, numeric normalization, and function-source helpers in `src/shared/utils/utils.ts`.
- [x] 3.14 Replace runtime `EAppType` imports with typed, inlineable app-type constants.

## 4. Persistent achievement event overlay

- [x] 4.1 Resolve the live UserNews service and protobuf constructors through stable class/source markers rather than fixed minified IDs.
- [x] 4.2 Wrap `GetUserNews`, call Steam first, and overlay events only for an active matching shortcut Activity registration.
- [x] 4.3 Convert Sentinel unlocks to event type `2` and matching native achievement display data.
- [x] 4.4 Filter by request time range, deduplicate, sort newest-first, and respect the requested count.
- [x] 4.5 Preserve original responses for ordinary Steam games, inactive routes, disabled Sentinel, and unavailable achievement data.
- [x] 4.6 Make wrapper installation reload-safe and restore the original service method during teardown.
- [x] 4.7 Invalidate Steam's live and persisted Activity model when a scoped Sentinel overlay is removed.
- [x] 4.8 Invalidate and rebuild the live Activity achievement model when Sentinel achievement data changes without a tab remount.
- [x] 4.9 Preserve age-filtered native announcements while surgically removing Sentinel-owned Activity cache records.
- [x] 4.10 Serialize overlapping mapped Activity refreshes and release native loading guards after restore failure.

## 5. Native recent post-game summary

- [x] 5.1 Resolve Steam's post-game summary store through method capabilities and stable source markers.
- [x] 5.2 Create a shortcut-scoped synthetic session namespace that cannot mutate the mapped app's real session.
- [x] 5.3 Add only Sentinel unlocks newer than the native three-day boundary and deduplicate session events.
- [x] 5.4 Scope native summary getter behavior to the active shortcut Activity registration.
- [x] 5.5 Clear only plugin-owned synthetic session data during registration replacement and teardown.
- [x] 5.6 Restore wrapped post-game methods and remove transient registrations during teardown.
- [x] 5.7 Derive Steam's shortcut screenshot and clip identities and load only media inside the native recent-session boundary.
- [x] 5.8 Merge recent achievements, screenshots, and clips chronologically into the isolated native session without invoking numeric-AppID loaders on its string key.

## 6. Validation

- [x] 6.1 Run Prettier, TypeScript, build, and diff validation.
- [x] 6.2 Verify mapped announcements render and announcement links/media behave normally.
- [x] 6.3 Verify persistent Sentinel achievements render chronologically and open the mapped native achievement route.
- [x] 6.4 Verify recent Sentinel achievements render in the native post-game summary and achievements older than three days are omitted.
- [x] 6.5 Verify Sentinel disabled/unavailable states still show announcements without personal achievement activity, including after an enabled-to-disabled cache rebuild containing age-filtered announcements.
- [x] 6.6 Verify Activity works when opened before Your Stuff.
- [x] 6.7 Verify invalid and nonexistent mappings fall back without an indefinite spinner.
- [x] 6.8 Verify ordinary Steam games and their real post-game sessions remain unchanged.
- [x] 6.9 Verify controller focus, scrolling, and Back behavior without the extra console probe wrapper.
- [x] 6.10 Verify plugin reload/unload does not stack wrappers or leave synthetic Activity state behind.
- [x] 6.11 Verify changed Sentinel unlock/progress data appears in Activity without first visiting Your Stuff.
- [x] 6.12 Verify the first Sentinel on/off toggle does not replace the complete native tab layer with a loading state.
- [x] 6.13 Verify Play followed by returning to shortcut Activity restores announcements instead of leaving the model loading indefinitely.
- [x] 6.14 Verify recent shortcut screenshots and clips render, open, return with Back, coexist with Sentinel achievements, and leave Play shortcut-owned.

## 7. Naming cleanup

- [x] 7.1 Name the native tabs coordinator `app-details-patch.tsx` and align its installer and lifecycle names.

## 8. Review hardening

- [x] 8.1 Preserve populated native mapped-app achievement state and remove any stale fallback route cache.
- [x] 8.2 Keep mapped native tabs available when the public achievement catalog is unavailable.
- [x] 8.3 Retain Steam's original Tabs shell while mapped details load.
- [x] 8.4 Remove and ignore captured local Steam diagnostic artifacts.
