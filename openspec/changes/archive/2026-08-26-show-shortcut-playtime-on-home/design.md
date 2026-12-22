## Context

Steam exposes two playtime views of the same non-Steam shortcut. A SharedJSContext probe against shortcut AppID `3001130451` returned `nPlaytimeForever: 3`, `nPlaytimeLastTwoWeeks: 3`, and a valid `rtLastTimePlayed` from `SteamClient.Apps.GetPlaytime(shortcutAppId)`, while the shortcut's `AppOverview` returned zero for both minute fields.

The same probe established the Home reactivity contract: assigning the two observable fields alone did not update the mounted card, while reinserting that same overview through `appStore.m_mapApps.set(shortcutAppId, overview)` caused Steam's native hover to show `Last 2 weeks · 3 mins`.

Steam's current Achievements header also reads `minutes_playtime_forever` and `minutes_playtime_last_two_weeks` from its supplied overview. Two observed Steam games established that these metrics are conditional and independent: a game with positive lifetime and recent values displayed both `PLAY TIME` and `LAST 2 WEEKS`, while a game with positive lifetime and no recent playtime displayed only `PLAY TIME`.

The plugin has three relevant overview identities:

1. Home reads the live shortcut overview stored under the shortcut AppID.
2. App Details `Your Stuff` receives a synthetic mapped overview created from the shortcut and mapped Steam details.
3. The full Achievements route receives a separate synthetic overview registered under the mapped AppID.

The mapped-overview factory currently writes mapped-game lifetime playtime and can inherit shortcut recent playtime. Projecting only the live shortcut overview would therefore risk a mixed-source Achievements header. The feature needs one shortcut-owned snapshot and deliberate projection into each overview identity, but it does not need three API calls or three UI patches.

The current settings service hydrates durable Go state before Steam integrations are installed. Every global Steam wrapper, listener, timer, and retained value must have deterministic cleanup.

## Goals / Non-Goals

**Goals:**

- Add a persisted, default-off QAM setting comparable to the Sentinel opt-in.
- Read lifetime and last-two-weeks values from `GetPlaytime(shortcutAppId)` once per shortcut per reconciliation generation.
- Reuse the same snapshot across Home, mapped App Details `Your Stuff`, and the mapped full Achievements route.
- Let each native Steam surface perform its own conditional rendering and localization.
- Preserve shortcut identity, artwork, launch behavior, mapping state, and recently-played ordering.
- Refresh after Steam creates or updates shortcut overviews and clean up only state owned by this plugin.
- Degrade to unchanged Steam behavior when shortcut discovery, playtime, or backend state is unavailable.

**Non-Goals:**

- Require a Game Shortcut Patcher mapping to fix shared shortcut overview surfaces.
- Read playtime from the mapped Steam application.
- Track sessions or create an independent playtime database.
- Project `rtLastTimePlayed` or show relative text such as "played yesterday."
- Change which games appear in Home or how Steam orders the carousel.
- Replace, patch, or restyle Steam's native playtime UI components.
- Persist projected playtime into Steam configuration.

## Decisions

### 1. Persist one presentation-wide default-off setting

The durable settings object SHALL gain `showShortcutPlaytime: boolean`, defaulting to `false`. The QAM SHALL expose a `Show Shortcut Playtime` `ToggleField` beside the Sentinel setting when no mapping flow is active. The frontend SHALL update its in-memory snapshot only from a successful settings response.

The Go settings PATCH handler currently models only the Sentinel boolean. It SHALL accept either supported boolean as an independent partial update, reject an empty or unknown-field request, and atomically persist the complete resulting settings object. This keeps both toggles independent.

Alternative considered: retain the name `Show Shortcut Playtime on Home`. Rejected because the same data must also keep the two patched achievement presentations consistent.

### 2. Discover every shortcut through Steam's live app store

When the setting becomes enabled, a focused coordinator SHALL enumerate `window.appStore.allApps`, retain only overviews for which `BIsShortcut()` is true, and reconcile each shortcut by its own AppID. It SHALL not consult the mapping registry, `shortcuts.vdf`, or the Go backend for shortcut discovery.

This ensures mapped and unmapped shortcuts use the same source. Mapping data is consulted only when the existing mapped App Details and Achievements integrations construct their synthetic overviews.

### 3. Fetch and retain one shortcut-owned snapshot

For each discovered shortcut, the coordinator SHALL call `SteamClient.Apps.GetPlaytime(shortcutAppId)`. It SHALL validate `nPlaytimeForever` and `nPlaytimeLastTwoWeeks` as finite, non-negative minute counts and retain them together as the current shortcut snapshot. `rtLastTimePlayed` SHALL not be projected.

Requests SHALL be deduplicated per shortcut AppID within a reconciliation generation. The snapshot SHALL be the single source supplied to every relevant overview. Missing, rejected, or invalid responses SHALL leave Steam unchanged. A zero lifetime value SHALL not create a projection because Steam has no total playtime to present.

Alternative considered: request playtime for the mapped Steam AppID. Rejected by runtime evidence: the correct values are returned for the shortcut AppID, and mapped-game values would describe a different playtime record.

### 4. Project both fields into each relevant overview identity

For an eligible live shortcut overview whose playtime is absent or zero, the coordinator SHALL project:

```text
shortcut.minutes_playtime_forever        <- snapshot.nPlaytimeForever
shortcut.minutes_playtime_last_two_weeks <- snapshot.nPlaytimeLastTwoWeeks
```

When the existing mapping integration constructs the App Details `Your Stuff` overview and the full Achievements route overview, both synthetic overviews SHALL receive those same two snapshot values while the setting is enabled. Neither synthetic overview may combine mapped-game lifetime playtime with shortcut recent playtime. When the setting is disabled or no valid shortcut snapshot is available, their existing mapped-overview behavior SHALL remain unchanged.

The shared projection logic SHALL own value selection; Home, `Your Stuff`, and the Achievements route SHALL continue to use their existing native renderers. This is one data integration with multiple overview targets, not separate UI injections.

### 5. Defer conditional presentation to Steam

The feature SHALL always pass both validated minute values without synthesizing labels. Steam's native components may independently display:

- total playtime when `minutes_playtime_forever` is positive;
- last-two-weeks playtime when `minutes_playtime_last_two_weeks` is positive; and
- both metrics when both values are positive.

A zero recent value SHALL remain zero so native Achievements can omit `LAST 2 WEEKS`, as observed. The feature SHALL not choose recent instead of total, inject relative time, or duplicate Steam's localization.

### 6. Keep live projection ownership explicit and reversible

Each applied live projection SHALL retain the shortcut AppID, overview object identity, original two field values, and injected two field values. The coordinator SHALL restore originals only when the same overview still contains the injected values. If Steam or another plugin changes either value, this plugin SHALL relinquish ownership instead of clobbering newer state.

An existing live overview with positive playtime SHALL not be overwritten. This gives Steam or PlayTime-style plugins precedence on shared state. Synthetic mapped overviews are plugin-created ephemeral objects, so they SHALL receive the selected snapshot during construction and require no restoration.

Cleanup SHALL run when the toggle is disabled, Steam removes or replaces a shortcut, backend hydration ceases to be ready, or the plugin dismounts. Cleanup and Steam interception SHALL be paired in the installer returned to `src/index.tsx`.

### 7. Notify Home and reconcile live shortcut changes

After projecting playtime into a live overview, the coordinator SHALL reinsert that same overview through `appStore.m_mapApps.set(shortcutAppId, overview)` so Steam rerenders mounted consumers such as Home. Steam may create or replace an `AppOverview` when shortcuts are added, changed, or finish a session. The coordinator SHALL use guarded reversible app-store boundaries to notice those shortcut changes after delegating to Steam. An eligible shortcut set SHALL trigger a fresh request rather than blindly reuse a stale snapshot; removal SHALL discard snapshot and ownership state for the removed shortcut.

Steam can also clear fields in place on shortcuts whose app-map key was not updated. After any external app-map set, the coordinator SHALL queue one zero-delay, coalesced repair of existing snapshots. The repair SHALL not fetch playtime: it reuses each retained snapshot and the same ownership checks used by ordinary projection. A cleared zero value is re-projected, while a positive value supplied by Steam or another plugin remains untouched. The queued repair is cancelled on disable and teardown; it is event-driven rather than polling.

The coordinator SHALL also register `SteamClient.GameSessions.RegisterForAppLifetimeNotifications`. A runtime probe confirmed that a shortcut emits its real shortcut AppID on both start and stop notifications. On a stop notification (`bRunning: false`), the coordinator SHALL re-request only that live shortcut's playtime; Steam-owned app notifications and starts remain untouched. The registration SHALL be removed during teardown.

The wrappers SHALL delegate every call, guard against recursive work, retain the exact original methods, and restore them on teardown only if their own wrappers remain installed. Async results SHALL resolve the current overview at commit time and use a generation token or equivalent guard so disable, removal, or teardown makes prior responses inert.

No permanent Home or Achievements route patch beyond the plugin's existing achievement integration, DOM observer, non-unregisterable Steam callback, or background polling interval is required.

On a cold Steam start, Home can construct its initial cards before the asynchronous shortcut snapshots resolve. Runtime testing established that reinserting the correct live overview later does not update those initial cards, while native Home navigation reconstructs them from the updated overview. The feature deliberately leaves this initial-card timing behavior to Steam: it does not force navigation, add startup polling, or persist cached shortcut playtime solely to win the race.

## Risks / Trade-offs

- **Shared overview fields may affect other Library surfaces** → Limit live changes to the two playtime counters and accept consistent native rendering wherever Steam consumes them.
- **Synthetic overview construction can mix data sources** → Select both counters atomically from the same shortcut snapshot whenever the setting is enabled.
- **Steam changes its internal app-store shape** → Guard installation and leave Steam unchanged when the narrow boundary cannot be resolved.
- **Another plugin owns live shortcut playtime** → Never overwrite positive existing values and restore only exact plugin-injected values.
- **Steam replaces an overview while a request is pending** → Resolve the current shortcut object at commit time and ignore stale generations.
- **Many shortcuts are present** → Reconcile once on enable, deduplicate per AppID, refresh shortcuts observed at the app-store boundary, and perform at most one snapshot-only repair per external update turn rather than polling.
- **A playtime request fails** → Preserve native state and existing mapped-overview behavior, then retry only on a later bounded reconciliation trigger.

## Migration Plan

Existing state files that omit `showShortcutPlaytime` SHALL load it as `false` while retaining mappings and Sentinel configuration. The next successful settings mutation SHALL persist the complete current settings shape. Implementation validation SHALL determine whether the durable document version must increase to preserve the backend's strict-state guarantees.

Disabling the toggle before downgrade removes all live projections. Plugin teardown also restores owned live values, and projected playtime is never written to Steam configuration.
