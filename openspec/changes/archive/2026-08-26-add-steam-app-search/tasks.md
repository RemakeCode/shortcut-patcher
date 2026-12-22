## 1. Steam application search foundation

- [x] 1.1 Route Steam search through Decky's `getExternalResourceURL` and the existing shared fetcher without changing fetcher behavior.
- [x] 1.2 Add compact Steam search result mapping inside the QAM form module that URL-encodes queries, validates AppIDs and names, passes through an optional icon, removes duplicates, and caps results at ten.
- [x] 1.3 Keep the search service frontend-only and verify it does not add a Go backend route, dependency, or persisted search metadata.

## 2. Search state hook

- [x] 2.1 Add a focused shared `useSteamAppSearch` hook with idle, loading, ready, empty, and error states.
- [x] 2.2 Debounce eligible queries, cancel superseded requests, ignore stale responses, and clean up timers and requests on unmount.
- [x] 2.3 Expose an explicit retry path and verify queries shorter than two trimmed characters remain idle.

## 3. QAM mapping flow

- [x] 3.1 Refactor the mapping form into focused QAM components with a consistent card below the shortcut dropdown while preserving the Sentinel setting, existing mapping list, and removal controls; hide only the Sentinel setting while a mapping flow is active.
- [x] 3.2 Start an automatic search from the selected shortcut's display name and render bounded loading with the shared spinner, result, empty, and error states.
- [x] 3.3 Render gamepad-focusable result controls with the Steam icon or fallback, application name, and AppID.
- [x] 3.4 Add **Search another name**, reveal it automatically for empty results, and drive it through the same debounced search hook.
- [x] 3.5 Add the read-only Steam-app review state with a marquee title, AppID, change and explicit save actions, plus an explicit cancel action for the mapping flow.
- [x] 3.6 Remove the normal raw AppID field and ensure only a selected, validated search result can be saved.
- [x] 3.7 Ensure changing shortcuts, closing the panel, cancelled searches, and failed searches never mutate the existing mapping, and discard transient search state after leaving the panel.

## 4. Validation

- [x] 4.1 Run TypeScript validation, Prettier, the plugin build, and OpenSpec strict validation.
- [x] 4.2 Verify automatic matching, alternate-name search, result focus/navigation, review, save, update, and removal in the Decky QAM.
- [x] 4.3 Verify malformed responses, missing images, empty results, request failure, retry, rapid query changes, and panel unmount cleanup.
- [x] 4.4 Confirm existing mapped Activity, Your Stuff, Community, Game Info, artwork, Back, and Play behavior is unchanged after a mapping is saved.
