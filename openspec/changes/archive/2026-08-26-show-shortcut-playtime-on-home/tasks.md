## 1. Validate Native Presentation Contracts

- [x] 1.1 Run a reversible SharedJSContext probe on one shortcut with nonzero `GetPlaytime(shortcutAppId)` values, temporarily project the two minute fields, confirm the Home card rerenders, and restore the original values.
- [x] 1.2 Confirm observable assignment alone does not rerender mounted Home and that reinserting the same overview through the native app map is the smallest proven notification.
- [x] 1.3 Confirm from native Achievements examples that total and last-two-weeks metrics render independently: both positive values display both metrics, while positive lifetime with zero recent displays only total playtime.

## 2. Extend Durable Settings

- [x] 2.1 Add `showShortcutPlaytime` to the Go settings model with a default of `false`, preserving valid existing state files that omit the field or explicitly documenting and implementing a schema-version migration.
- [x] 2.2 Refactor the settings store mutation and PATCH request model to accept independent partial updates for Sentinel and shortcut playtime while rejecting empty bodies, unknown fields, and non-boolean values.
- [x] 2.3 Add or update Go storage and router tests for defaults, legacy-state loading, each independent toggle, combined updates, invalid requests, atomic persistence, and complete-state responses; run `gofmt` on changed Go files.

## 3. Add the Frontend Opt-in

- [x] 3.1 Extend the frontend settings type, default snapshot, hydrated response validation, and settings hook with `showShortcutPlaytime` and its mutation helper.
- [x] 3.2 Add a default-off `Show Shortcut Playtime` Decky `ToggleField` beside the Sentinel setting, with failed mutations leaving the last successful snapshot active.
- [x] 3.3 Hide and restore both unrelated settings as a unit while the shortcut search or mapping review flow is active.

## 4. Implement Shared Shortcut Playtime Snapshots

- [x] 4.1 Create a focused shortcut-playtime coordinator that enumerates every live `BIsShortcut()` overview and requests `SteamClient.Apps.GetPlaytime(shortcutAppId)` without consulting the mapping registry.
- [x] 4.2 Validate both minute fields, deduplicate requests per shortcut per reconciliation generation, and reject missing, negative, non-finite, zero-lifetime, or stale results before retaining a snapshot or mutating Steam state.
- [x] 4.3 Expose the current validated snapshot through a narrow lookup used by live-overview projection and mapped-overview construction.
- [x] 4.4 Project only lifetime and last-two-weeks minutes onto eligible zero-playtime live shortcut overviews, retaining object identity plus original and injected values for ownership-safe cleanup.
- [x] 4.5 Add guarded reconciliation at the narrow app-store set/delete boundary proven by the runtime probe so new, replaced, updated, and removed shortcuts are handled without polling or recursive updates.
- [x] 4.6 Restore only exact plugin-owned live values when the setting is disabled, hydration becomes unavailable, a shortcut is removed, or the feature is torn down; clear snapshots and relinquish ownership when Steam or another plugin changed a value.
- [x] 4.7 Install the integration only after settings hydration and pair every subscription or Steam wrapper with cleanup in plugin dismount order.
- [x] 4.8 After an external app-store update, queue one cancellable snapshot-only repair for plugin-owned shortcut projections that Steam cleared in place, without polling or refetching unrelated shortcuts.
- [x] 4.9 Subscribe to shortcut App Lifetime stop notifications, refresh only the reported live shortcut AppID, and unregister the listener on teardown.

## 5. Apply Snapshots to Existing Mapped Overview Paths

- [x] 5.1 Extend the central mapped-overview construction path to accept optional shortcut playtime and atomically select both playtime fields from that snapshot when enabled.
- [x] 5.2 Supply the same snapshot to the synthetic mapped overview used by App Details `Your Stuff` without adding a separate component or route patch.
- [x] 5.3 Supply the same snapshot to the synthetic overview registered for the full Achievements route, preventing mapped-game lifetime and shortcut recent values from being mixed.
- [x] 5.4 Preserve current mapped-overview playtime behavior when the setting is disabled or no valid snapshot is available.

## 6. Verify Behavior and Compatibility

- [x] 6.1 Verify in Steam Home that positive recent shortcut playtime uses Steam's native recent label, lifetime-only playtime uses the native total label, and no relative last-played text is introduced.
- [x] 6.2 Verify in mapped App Details `Your Stuff` and the full Achievements route that both-positive snapshots display both native metrics and lifetime-only snapshots display total while omitting `LAST 2 WEEKS`.
- [x] 6.3 Verify Home, `Your Stuff`, and the full Achievements route use identical shortcut-owned values and never display mapped-game lifetime combined with shortcut recent playtime.
- [x] 6.4 Verify mapped and unmapped shortcuts use the same source and that mapping creation, replacement, and removal do not change shortcut-owned playtime.
- [x] 6.5 Verify carousel membership, ordering, artwork, focus, launch behavior, unrelated App Details content, Steam games, and zero-playtime shortcuts remain unchanged with the setting disabled and enabled.
- [x] 6.6 Verify enable, disable, backend failure, shortcut addition/removal, Steam overview replacement, post-session refresh, plugin reload, and plugin dismount leave no stale snapshot, projection, or installed wrapper.
- [x] 6.7 Verify a shortcut with pre-existing positive live overview playtime from Steam or a PlayTime-style plugin is neither overwritten nor restored by this feature.
- [x] 6.8 Run targeted Go tests, `npx tsc --noEmit`, `npm run build`, `npx prettier --check .`, and `openspec validate show-shortcut-playtime-on-home`.
- [x] 6.9 In Big Picture, confirm that exiting a shortcut refreshes its Home playtime while a Steam-owned app lifetime notification does not trigger a shortcut refresh.
