## Context

See `proposal.md` for motivation. The main branch has a working shortcut-first data path that requests
mapped details, derives mapped overviews, loads Store metadata, and supports native achievement and
Activity integrations without requiring an ACF. Its App Details patch adapts each tab tree separately.

The spike replaces that traversal with a route-level wrapper around Steam's App Details render output
and a single validated body bridge. The bridge and native section behavior work, but the spike currently
depends on a native overview populated by a managed ACF and includes broad navigation rewriting and
duplicate-entry visibility management.

## Goals / Non-Goals

**Goals:**

- Retain the spike's single body-level integration point and Steam-owned tab shell.
- Reuse main's non-ACF mapped details, synthetic overview, Store metadata, playtime, achievements,
  Activity, and Community video behavior.
- Keep the shortcut's route and launch controls isolated from mapped content data.
- Preserve mapped achievement navigation and partner-event navigation without broad route rewriting.
- Keep patch registration and cleanup symmetric across plugin reloads.

**Non-Goals:**

- Creating a managed ACF for an active shortcut.
- Hiding duplicate native entries or maintaining a visibility list.
- Replacing Steam's tab UI, action row, banner, or native content renderers.
- Reworking the explicit preserve-in-Steam lifecycle used after a shortcut disappears.
- Using DOM selectors, React fiber traversal, or inserting synthetic overviews into Steam's global app
  store.

## Decisions

### 1. Start from main and port the body bridge as a focused replacement

Implementation SHALL begin from the main-branch shortcut-first behavior. The spike is a source for the
route render wrapper, validated body-element detection, and section integration only. Experimental ACF
lifecycle and visibility code is not carried over.

This avoids trying to subtract intertwined ACF assumptions from the spike while preserving the code
paths already known to load data for non-owned mapped titles.

- Alternative considered: continue evolving the spike and remove ACF dependencies in place. Rejected
  because the working tree contains backend manifest, visibility, route, and native-store experiments
  that are outside the accepted architecture.

### 2. Wrap the App Details route and replace one validated body boundary

The patch SHALL wrap Steam's `/library/app/:appid` render function. For a mapped shortcut, it SHALL leave
the provider, root layout, banner, action row, and tab shell intact, then replace only the validated App
Details body element with a bridge component.

The bridge SHALL receive the shortcut overview/details as source identity and the mapped Steam AppID as
content identity. Ordinary Steam apps and unmapped shortcuts pass through unchanged. Detection uses
component source/prop contracts available through Decky's webpack helpers; it does not inspect live
React fibers.

- Alternative considered: continue wrapping the Tabs export and recursively cloning every tab's
  content. Rejected because each Steam tab shape becomes a separate maintenance boundary.
- Alternative considered: replace the complete App Details root. Rejected because it risks changing
  Play, Manage, controller, banner, and route behavior.

### 3. Build mapped body data from main's synthetic data path

The bridge SHALL request mapped details through the bounded app-details request and Store metadata
through Steam's Store item cache. It SHALL derive a prototype-preserving overview from the shortcut
overview, setting only the mapped content identity and presentation fields needed by Steam's native
renderers. Shortcut playtime is overlaid when enabled.

The derived overview remains component-local. It is never added to `appStore`; the source shortcut is
never mutated. Existing targeted integrations continue to provide data where Steam performs global
lookups by mapped AppID:

- achievement route/store adaptation for Your Stuff and the full achievement page;
- Activity registration and UserNews/post-game adaptation;
- Community video fallback activation;
- shortcut playtime presentation.

- Alternative considered: depend on `appStore.GetAppOverviewByAppID(mappedAppId)`. Rejected because a
  non-owned title has no overview unless Steam registers an ACF, recreating the duplicate and restart
  problems.

### 4. Let Steam derive sections from mapped game-like data

The section boundary SHALL call Steam's original section resolver with the derived mapped overview and
mapped details, scoped to the active mapped shortcut. The implementation SHALL not maintain a copied
hard-coded section list when Steam's resolver is available. Until mapped data is ready, the original tab
shell remains mounted and the body displays a neutral loading state.

The mapped data lifecycle must trigger the body/section boundary to render again when details become
ready. Stale requests are ignored after mapping changes or unmount.

- Alternative considered: retain the spike's ACF-backed native overview. Rejected because it makes
  section availability depend on Steam restart and manifest discovery.
- Alternative considered: keep a fixed list of Steam section IDs. Rejected because Steam can add,
  remove, or gate sections across client releases.

### 5. Keep navigation rewrites narrowly tied to their native interaction

The generic spike history patch is removed. Achievement links from Your Stuff and Activity SHALL retain
the mapped Steam AppID so the existing achievement route adapter can serve the synthetic payload.

The main branch's partner-event history patch remains narrowly limited to a base mapped app route with
valid partner-event navigation state. It may return that modal flow to the shortcut route, but it SHALL
not rewrite achievement, tab, Store, or other mapped destinations.

- Alternative considered: rewrite every mapped `/library/app/:appid` destination to the shortcut.
  Rejected because it prevents the full achievement route from opening and couples unrelated native
  navigation to the shortcut route.

### 6. Keep preserved ACF entries as a separate lifecycle

An active mapping does not create a manifest. The existing explicit `saveToSteam` operation may create a
verified GSP-owned ACF only after the shortcut is absent and the user chooses preservation. Because the
shortcut is absent in that state, the preserved native entry is intended to remain visible and requires
no hidden-collection coordination.

Deleting a preserved mapping continues to remove only a verified GSP-owned ACF. This change introduces
no new backend state or migration.

## Risks / Trade-offs

- [Risk] A Steam child section may ignore body props and perform a global lookup by mapped AppID → Keep
  the existing targeted achievement, Activity, and Community adapters; validate every exposed section
  against a non-owned mapped title with no ACF.
- [Risk] The body component signature changes in a Steam client update → Validate both prop shape and
  source markers; fall back to the untouched shortcut body when the contract does not match.
- [Risk] Calling Steam's section resolver with derived data could expose a section whose downstream data
  is unavailable → Validate Activity, Community, Game Info, and Your Stuff independently and preserve
  native empty states rather than fabricating data.
- [Risk] Async mapped data causes empty-content flashes or stale replacement → Keep the original tab
  shell mounted, use one neutral body loading state, and cancel stale state updates.
- [Risk] Body-level mapped identity leaks into launch controls → Keep the bridge below the header/action
  row boundary and manually verify Play, controller, and Manage on every tab.
- [Risk] Removing the broad history patch regresses partner-event modals → Retain and test main's
  state-qualified base-route rewrite while verifying achievement destinations remain untouched.

## Migration Plan

1. Preserve the current spike separately for reference; implement on a clean branch based on main.
2. Port the route render wrapper, body detection, and section-boundary concepts without ACF or visibility
   code.
3. Connect the bridge to main's mapped details, derived overview, Store metadata, playtime, achievement,
   Activity, and video integrations.
4. Remove the per-tab App Details traversal after body-level behavior passes the same manual scenarios.
5. Remove spike-only active ACF creation, managed visibility storage, and broad history rewriting.
6. Validate with a mapped non-owned shortcut whose managed ACF is absent, then validate an explicitly
   preserved shortcut separately.

Rollback restores main's existing per-tab `installAppDetailsPatch` implementation. No persisted data
migration is required because the rejected active-ACF and local visibility behavior has not shipped.

## Open Questions

None that change the selected architecture. Exact Steam module/source markers remain implementation
details to confirm against the current client during the first task.
