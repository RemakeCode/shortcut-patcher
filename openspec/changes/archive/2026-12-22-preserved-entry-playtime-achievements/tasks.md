# Tasks

## 1. Preserved-entry eligibility

- [x] 1.1 Use `getPreservedMappingSnapshot` as the `saveToSteam` opt-in, regardless of Steam ownership or a later source-shortcut return; keep ordinary apps without a saved mapping on their existing path.
- [x] 1.2 Add the preserved branch alongside the active mapped-shortcut branch and recheck the saved mapping after asynchronous loads; verify integrations wait for matching app details where required.
- [x] 1.3 Add lifecycle cleanup for unpreserving and plugin unload; verify only plugin-owned values are removed.

## 2. Preserved playtime

- [x] 2.1 Project saved lifetime minutes onto eligible preserved overview and details fields behind `Show Shortcut Playtime`; verify Home and the native library header show the value when enabled.
- [x] 2.2 Preserve native positive playtime and track original/injected values for exact cleanup; verify zero/invalid saved values and Steam-owned values remain unchanged.

## 3. Preserved Your Stuff achievements

- [x] 3.1 Load adapted public achievement definitions for an eligible preserved entry before Steam checks the Your Stuff summary gate; verify the native achievement section renders without visiting the full Achievements route first.
- [x] 3.2 Apply Sentinel unlock state only when enabled and preserve populated Steam-native personal data; verify unlocked highlights and full-route data agree with Sentinel while disabled Sentinel data remains unapplied.
- [x] 3.3 Restore plugin-owned achievement, route, and cache state on eligibility loss and plugin unload; verify ordinary Steam achievements remain intact.

## 4. Preserved Activity achievements

- [x] 4.1 Register the eligible preserved Activity route with the shared achievement snapshot and emit Sentinel events under the mapped AppID; verify native announcements remain ordered and duplicate achievement events are omitted.
- [x] 4.2 Remove only plugin-owned Activity registrations, events, and caches on eligibility loss; verify native announcements and real Steam post-game sessions remain unchanged.

## 5. Cross-surface validation

- [ ] 5.1 Validate an ordinary game without a preserved mapping, an active mapped shortcut, and explicitly preserved owned and unowned games through CEF; verify only opted-in preserved entries receive fallback data and populated Steam-native data remains authoritative.
- [ ] 5.2 Validate settings toggles, unpreserving, a source shortcut returning while still preserved, native data arrival, route revisits, asynchronous completion after eligibility loss, and plugin teardown; verify Home, the library header, Your Stuff, Activity, and the full achievement route clean up without stale or duplicated data.

## 6. Achievement-set beta compatibility

- [x] 6.1 Retain public numeric achievement IDs, group membership, and schema hash; derive the new personal-query payload from the shared merged snapshot without additional Sentinel requests or separate completion rules.
- [x] 6.2 Add a capability-gated query adapter for eligible shortcuts and preserved entries, scoped to the signed-in user; preserve native state and restore owned values on lifecycle changes.
- [x] 6.3 Keep legacy achievement adapters for current clients and beta Activity cards, with TODOs explaining their eventual removal after rollout and consumer migration.
- [x] 6.4 Verify query lifecycle, native/friend isolation, settings changes, and missing-contract compatibility; type-check, build, check formatting, and inspect both beta achievement views through CEF.

### Beta verification evidence

- Nine automated tests cover public/Sentinel ID matching, group eligibility, active and preserved mappings, friends and ordinary apps, newer native responses, settings changes, mapping removal, late results, teardown, and absent/unknown query contracts.
- TypeScript, Rollup build, full Prettier check, diff whitespace check, and OpenSpec validation passed.
- With the built bundle loaded in CEF memory, the active test shortcut showed 6/46 in Your Stuff and on the full achievement page. The preserved test entry showed 49/57 on both surfaces.
- A temporary in-memory Sentinel setting change yielded zero injected unlocks and was restored; saved backend settings were not modified.
- Unloading restored the preserved test entry's original empty personal query. Reloading restored 49 unlocks. The query for the owned test game retained its 44 unlocks and exact native data reference throughout.
- Actual stable-client runtime verification remains unavailable in this beta CEF session; absent-contract and legacy-format preservation are covered by automated checks. Earlier cross-surface tasks in section 5 remain independent and are not marked complete by this beta check.
