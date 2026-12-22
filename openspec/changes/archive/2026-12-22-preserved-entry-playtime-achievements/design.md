# Design

## Context

See `proposal.md` for motivation and `specs/` for the behavior contract. The preserved AppID has a real Steam app overview and details entry, but the source shortcut overview is absent. CEF confirmed that the current preserved entry reports zero playtime and an empty achievement collection. Steam's App Details header reads playtime from app details, the Your Stuff achievement summary is omitted when its achievement total is zero, and Activity injection currently requires a live shortcut registration. The plugin already retains mapping lifetime minutes and can retrieve the mapped public achievement catalog and Sentinel state.

## Goals / Non-Goals

**Goals:**

- Reuse the active shortcut integrations for preserved entries behind one shared eligibility decision.
- Keep the preserved Steam AppID as the identity used by Steam's native library pages, Home overview, achievement routes, and Activity events.
- Apply only plugin-owned fallback values and restore them safely when eligibility changes.
- Keep the existing opt-in settings for playtime and Sentinel unlock state.

**Non-Goals:**

- Changing ACF `StateFlags` or using ACF timestamps as playtime data.
- Changing active shortcut presentation or inventing playtime that is not already stored.
- Replacing Steam's Your Stuff or Activity renderers.
- Changing ownership, entitlement, or achievement data in Steam services.

## Decisions

### 1. Add a shared eligibility branch for preserved entries

Use an OR between the current valid active-shortcut path and a preserved-entry path. The latter requires a valid mapping with `saveToSteam === true`; `getPreservedMappingSnapshot` is the single lookup for that opt-in. The UI offers Preserve only while the source shortcut is absent, but a later return does not clear the saved choice. Treat `saveToSteam` as the user's explicit opt-in even if they also own the mapped Steam game; the user can unpreserve it to stop fallback presentation.

Use the mapped AppID for preserved integrations. Do not infer preserved eligibility from `StateFlags`, `installed`, `app_type`, Steam subscription, or ownership flags. Ordinary Steam games without an explicitly preserved mapping remain untouched. Integrations that need app details still wait for details matching the mapped AppID.

Native positive playtime and populated personal achievements remain authoritative regardless of Steam ownership. If those fields are empty, an explicitly preserved mapping may supply fallback values. Recheck the mapping after asynchronous loads so unpreserving stops the fallback. Verify that asynchronously loaded app details match the mapped AppID before applying them.

### 2. Project stored lifetime playtime onto the preserved AppID

For the preserved branch, read `mapping.playtime`, subject to the existing `Show Shortcut Playtime` setting. Present it as lifetime minutes in the preserved app overview used by Home and in the app details field used by Steam's library header. There is no retained two-week value, so leave recent playtime at its native value or zero only where the plugin owns the empty field. Never derive playtime from `LastPlayed`.

Track original and injected values independently for the overview and details store. Preserve positive native values, and restore only fields that still equal the plugin's last injected values. This follows the existing ownership-safe live overview projection and prevents cleanup from overwriting Steam updates.

### 3. Load achievement data before Steam's Your Stuff render gate

Reuse the shared mapped achievement provider for both active shortcuts and preserved entries. For a preserved entry, start the load from the mapped Your Stuff page lifecycle rather than waiting for Steam's full Achievements route request. Steam's native Your Stuff summary checks for a positive achievement count before it renders, so the adapted collection must be installed before that decision.

Continue to use the public catalog for definitions and the persisted Sentinel setting for personal unlock state. Treat populated native personal achievements as authoritative. Keep plugin-owned markers and route cache data so the full Steam achievement route can use the final payload and cleanup can restore original values.

### 4. Register Activity for the preserved route while eligible

Reuse the native Activity registration and merge path with the mapped AppID as its key. Build achievement events from the same adapted catalog and Sentinel snapshot used by Your Stuff, gated by `Show Unlocked Achievements from Sentinel`. Keep native announcements, time-range filtering, duplicate detection, and native achievement navigation. Do not attach synthetic data to an unrelated active app session.

Make registration cleanup follow preserved eligibility and Activity route lifecycle. On eligibility loss, remove only plugin-owned event/cache data and restore Steam's original response and cache state.

### 5. Keep ownership explicit for every patched store

Maintain separate ownership records for overview playtime, details playtime, achievement collections, route data, and Activity cache entries. Each update checks eligibility after asynchronous work settles. Steam-native populated values take precedence; teardown restores only the exact values still owned by the plugin.

### 6. Bridge the achievement-set beta without duplicating source data

CEF confirmed that the beta's Your Stuff summary and full page consume `achievements/<appid>/user_achievements/<steamid>` queries, while native Activity cards for an owned game still consume the legacy MobX store. Retain both output adapters over the same shared public-catalog/Sentinel snapshot. Preserve the public schema hash, numeric `internal_key` IDs, and group IDs; match Sentinel by internal name before converting to numeric keys. Steam continues to load its schema and calculate grouping, completion, and archive visibility.

Detect the new query contract and query-client methods at runtime rather than testing the client branch, release date, or a minified module ID. Require the expected personal-response shape and restrict overrides to the signed-in user's exact query key. Current clients without that contract retain the existing adapter. TODOs on legacy code document retirement after the beta rollout and migration of remaining Steam Activity consumers.

The fallback exposes the entire public catalog, consistent with existing Sentinel presentation. Explicitly set `is_achievable: true` on supplied groups: CEF verified that missing or unknown eligibility yields zero achievable achievements and hides the summary even when unlocks exist. Do not add DLC detection, persist set trophies, or implement separate completion/archive rules. Those are outside this compatibility fix.

Subscribe to shared snapshot publication, backend eligibility/settings changes, and query-cache events. Recheck eligibility after asynchronous loads; preserve any populated Steam personal response and any newer native update. Restore only exact plugin-owned query values and their original data/status/timestamp fields on eligibility loss or unload. A monotonically advancing update timestamp lets Steam recompute its derived summaries. No personal state is written to Steam services.

## Risks / Trade-offs

- [Risk] A user may preserve a game they also own or restore its source shortcut later → Treat preservation as an explicit opt-in, leave populated native fields authoritative, and let the user unpreserve the mapping to stop fallback presentation.
- [Risk] Steam loads details or achievement state after the preserved page mounts → Subscribe to the relevant MobX/backend state and re-evaluate eligibility and data availability without polling.
- [Risk] Home cards or details render before playtime projection completes → Reinsert the same updated overview through Steam's app map and notify the app details store through its supported observable path.
- [Risk] Activity caches contain genuine Steam events mixed with synthetic entries → Reuse the existing targeted merge and restore logic, retaining all native protobufs and removing only marked plugin entries.
- [Risk] The native Steam contract changes → Validate current component and cache shapes through CEF and retain the existing passthrough behavior when the contract cannot be verified.

## Migration Plan

No persisted data migration is needed. Existing mapping playtime, `saveToSteam`, public achievement catalogs, and Sentinel snapshots remain the inputs. Implementation can be rolled back by removing the preserved eligibility branch and restoring the original Steam overview, details, achievement, route, and Activity state through the ownership records.

## Open Questions

None.
