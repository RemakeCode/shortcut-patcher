## 1. Native replacement contract

- [x] 1.1 Register `YourStuff` in the existing shortcut-only tab registry.
- [x] 1.2 Validate and clone the original Your Stuff outer element and native child using `originalContent`.
- [x] 1.3 Reuse mapped Steam app-ID parsing and load mapped details through `appDetailsStore.RequestAppDetails`.
- [x] 1.4 Build a prototype-preserving derived overview without mutating Steam's app store or the shortcut overview.

## 2. Native sections and lifecycle

- [x] 2.1 Determine and document the complete mapped `setSections` supported by the current native renderer.
- [x] 2.2 Render mapped native Your Stuff content with a shared spinner while required mapped data loads.
- [x] 2.3 Preserve original shortcut content for absent mappings, invalid element shapes, and mapped detail failures.
- [x] 2.4 Guard asynchronous updates against unmount and mapping changes.

## 3. Native achievement adapter and Sentinel state

- [x] 3.1 Verify that mapped native achievements remain empty after their normal lifecycle.
- [x] 3.2 Detect populated native achievement data and request a public catalog only when it is empty.
- [x] 3.3 Add typed `IPlayerService/GetGameAchievements/v1` catalog retrieval through the shared `Fetcher` and cache successful results by mapped app ID.
- [x] 3.4 Adapt public catalog entries to the mapped app's session-scoped native details-store achievement cache.
- [x] 3.5 Add a global persisted `Show Unlocked Achievements from Sentinel` opt-in, defaulting to disabled.
- [x] 3.6 When opted in, fetch and cache Sentinel game data and merge only matching unlock/progress state by achievement internal name.
- [x] 3.7 Keep Sentinel and public catalog failures non-fatal when mapped native sections render.
- [x] 3.8 Restore every overridden native achievement object when the plugin unloads.
- [x] 3.9 Preserve Steam's MobX achievement descriptor by installing and restoring values only through the observable setter.
- [x] 3.10 Mark synthetic achievement collections so plugin ownership and original data survive Decky bundle reloads.
- [x] 3.11 Supply plugin-owned adapted achievements to Steam's full native achievement route and restore the original client method on teardown.
- [x] 3.12 Supply the derived mapped app overview required by the native individual achievement view.
- [x] 3.13 Exclude locked hidden achievements from the Your Stuff preview while retaining them for totals and the full route.
- [x] 3.14 Reveal catalog-hidden achievements when Sentinel reports them as earned.
- [x] 3.15 Preserve the full adapted achievement-route payload across Decky bundle replacement.
- [x] 3.16 Make the adapted achievement-route payload available across Steam CEF contexts without affecting owned apps.
- [x] 3.17 Delay native achievement-store initialization until the enabled Sentinel request has settled.
- [x] 3.18 Synchronize final adapted data into Steam's observable full-page achievement cache and restore it on teardown.
- [x] 3.19 Retry native page-cache synchronization after Steam's achievement-store module has loaded.
- [x] 3.20 Resolve Steam's MobX achievement store through map capabilities and a live-runtime source fallback.

## 4. Validation

- [x] 4.1 Run Prettier, TypeScript, build, and diff validation.
- [ ] 4.2 Manually verify a mapped non-owned shortcut shows mapped native sections and the contained achievement fallback.
- [ ] 4.3 Manually verify an app with populated native Steam achievements keeps Steam's native achievement presentation.
- [ ] 4.4 Manually verify missing mappings, malformed native content, and mapped-detail request failures preserve or degrade to usable original content.
- [ ] 4.5 Manually verify ordinary Steam games remain unchanged.
- [ ] 4.6 Manually verify clicking a mapped achievement opens Steam's full achievement route without an ownership-related load failure.
