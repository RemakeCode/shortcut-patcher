## 1. Establish the shortcut-first baseline

- [x] 1.1 Preserve the current `native-tabs-spike` working tree for reference, start implementation from a clean branch based on `main`, and verify the new branch has no active-shortcut ACF or managed-visibility changes before implementation begins
- [x] 1.2 Compare main's mapped details, overview, Store metadata, achievement, Activity, playtime, artwork, and video integrations with the spike's route/body bridge, and record the exact reusable boundaries in the implementation diff before removing either path

## 2. Replace per-tab traversal with the body bridge

- [x] 2.1 Port the route render wrapper and validated App Details body detection into the main implementation without DOM selectors or React fiber access, and verify unmapped shortcuts and ordinary Steam apps return Steam's original render tree unchanged
- [x] 2.2 Build bridge state from the mapped details request, Store metadata, source shortcut overview, and shortcut playtime, and verify a non-owned mapped title can produce a local game-like overview while `appStore.GetAppOverviewByAppID(mappedAppId)` remains absent
- [x] 2.3 Render Steam's original App Details body with the mapped overview/details while leaving the banner and action row on shortcut props, and verify Play, controller, and Manage continue to target the shortcut before and after changing tabs
- [x] 2.4 Feed the derived overview/details through Steam's original section resolver instead of a copied section-ID list, and verify Activity, Community, Game Info, and Your Stuff appear for the mapped non-owned shortcut without an ACF
- [x] 2.5 Add loading, failure, mapping-change, and unmount guards around shared mapped body data, and verify stale requests cannot replace a newer mapping and failed requests restore the original shortcut body

## 3. Preserve mapped tab integrations

- [x] 3.1 Connect the body bridge to the existing achievement route/store adaptation and verify Your Stuff shows the locked or Sentinel-enriched catalog without duplicating native sections
- [x] 3.2 Retain the existing Activity registration, UserNews overlay, and post-game summary behavior, and verify mapped announcements plus eligible shortcut achievements and media render without a managed ACF
- [x] 3.3 Retain shortcut playtime, official mapped Community/Activity assets, shortcut Your Stuff artwork, Game Info Store categories, and the setting-gated video fallback, and verify each behavior on its corresponding tab
- [x] 3.4 Remove the spike's broad mapped-route history rewrite while retaining main's state-qualified partner-event base-route rewrite, and verify partner-event modals return to the shortcut while achievement destinations remain mapped Steam AppID routes
- [x] 3.5 Open the full achievement page from both the Your Stuff summary and an Activity achievement event, and verify both routes display the adapted achievement payload and return without changing the shortcut's Play behavior

## 4. Remove rejected ACF and visibility coupling

- [x] 4.1 Remove active-mapping manifest creation and any frontend localStorage or hidden-collection tracking introduced by the spike, and verify creating or remapping an active shortcut neither writes an ACF nor calls `SetAppsAsHidden`
- [x] 4.2 Keep the explicit `saveToSteam` posterity operation and ownership-checked manifest removal intact, and verify a missing shortcut can still create a visible preserved entry while deleting its mapping removes only a verified GSP-owned ACF
- [x] 4.3 Remove obsolete per-tab tree traversal, native-overview requirements, hard-coded section lists, debug state, and superseded wrappers after the body bridge passes integration checks, and verify no unused imports or patch registrations remain
- [x] 4.4 Pair every route, component, method, cache, timer, and integration registration with plugin teardown, and verify a Decky plugin reload restores Steam's original behavior without duplicate wrappers

## 5. Validate the completed integration

- [x] 5.1 Run `npx prettier --check .`, `npx tsc --noEmit`, `npm run build`, and `git diff --check`, and verify all commands pass
- [x] 5.2 With the test mapping and no `appmanifest_2680010.acf`, restart Steam and verify all mapped tabs and sections render while the library contains only the shortcut entry
- [x] 5.3 Navigate repeatedly across Activity, Community, Game Info, and Your Stuff and verify there are no empty remounts, Purchase-button transitions, native Manage targets, or App Details flashes
- [x] 5.4 Validate an unmapped shortcut, an ordinary Steam game, and an explicitly preserved missing shortcut, and verify each follows its original, native, or posterity behavior respectively
- [x] 5.5 Unload and reload the plugin after visiting every mapped tab and full achievement route, and verify patches, achievement caches, Activity registrations, video controls, and navigation hooks clean up and reinstall exactly once
