## Context

Steam's existing `YourStuff` tab has ID `YourStuff` and an outer App Details content wrapper. Its observed native child accepts:

- `setSections`
- `details`
- `overview`

Unlike Activity (`WhatsNew`), it has no `parentComponent` dependency. The native child conditionally renders sections for `achievements`, `cards`, `dlc`, `workshop`, `screenshots`, `review`, and `notes` based on `setSections`.

For a mapped non-owned app, `appDetailsStore.RequestAppDetails(appid)` returns mapped details, while `appStore.GetAppOverviewByAppID(appid)` can remain null. Mounting Steam's native achievement section and calling `RequestAchievements` did not populate `details.achievements` for the tested non-owned mapping. The public unauthenticated endpoint below did return a complete catalog and allows `https://steamloopback.host` through CORS:

```text
https://api.steampowered.com/IPlayerService/GetGameAchievements/v1/?appid=<appid>&language=<language>
```

Its data is public game metadata and global completion percentage, not the shortcut player's personal unlock state.

## Goals / Non-Goals

**Goals:**

- Prefer Steam's current native Your Stuff layout and interactions.
- Display mapped app sections for shortcut apps without altering ordinary Steam games.
- Expose mapped public achievement definitions even when Steam leaves mapped achievement details empty.
- Avoid an API key, backend service, or player-progress claim.
- Preserve original shortcut content for contained failure cases.

**Non-Goals:**

- Infer or import personal achievement progress from a non-Steam launcher.
- Mutate `appStore` or the source shortcut overview.
- Recreate all of Steam's Your Stuff UI.
- Implement Activity in this change.

## Decisions

### 1. Reuse the original native elements

The replacement SHALL validate the original Your Stuff outer element and native child from `originalContent`. It SHALL clone the child with mapped props and clone the original outer wrapper around it. This lets the current Steam build keep ownership of native presentation and context.

Invalid element shape SHALL return `originalContent` unchanged.

### 2. Reuse the Game Info mapped-data pattern

The replacement SHALL use the existing mapped app-ID parsing and `appDetailsStore.RequestAppDetails(mappedAppId)` lifecycle. It SHALL build a prototype-preserving derived overview from the shortcut overview and SHALL NOT insert it into or mutate `appStore`.

It SHALL ignore asynchronous results that arrive after unmount or a mapping change.

### 3. Supply the complete native Your Stuff gate set

The replacement SHALL replace the shortcut's `setSections`—which normally contains only `nonsteam`, `notes`, and `screenshots`—with every supported native Your Stuff section except `achievements`:

- `cards`
- `dlc`
- `workshop`
- `screenshots`
- `review`
- `notes`

The native Steam sections SHALL decide whether their mapped data is usable. Steam-provided data remains authoritative for cards, DLC, Workshop, screenshots, reviews, and notes; this change does not synthesize those datasets.

The native achievement section SHALL be resolved and mounted directly before the native Your Stuff child. This places Achievements above Trading Cards, Media, and Notes while bypassing the shortcut tab's unreliable achievement gate and preserving Steam's native renderer and interactions.

### 4. Use a contained public fallback after native emptiness was confirmed

Native Your Stuff was verified with the complete supported section set. Steam successfully renders mapped Trading Cards, but the native `AchievementsSection` remains empty after its normal lifecycle for the mapped non-owned shortcut (`nTotal: 0`, with all vectors empty). This authorizes a public achievement fallback only for that empty-native state.

The adapter SHALL request `IPlayerService/GetGameAchievements/v1` through the shared `Fetcher`, using the mapped app ID and English localization. Successful catalogs SHALL be cached by mapped app ID for the plugin session.

The public fields SHALL be represented distinctly from player progress:

- `localized_name`, `localized_desc`
- normal and grayscale icon hashes
- `hidden`
- `player_percent_unlocked` as global rarity
- optional progress bounds
- group metadata and counts

The adapter SHALL NOT mark achievements as personally achieved or show a personal completion percentage. Its default state MUST be locked/unearned.

### 5. Native achievements first; adapt public data only when empty

If mapped `details.achievements` has a positive total or achievement entries, Steam's native achievement renderer remains authoritative and no public request SHALL be made.

If it is empty, the adapter SHALL install a synthetic native collection into the mapped app's `appDetailsStore` achievement cache for the plugin session. Steam's current `AchievementsSection` reads `appDetailsStore.GetAchievements(unAppID)` rather than the `details.achievements` prop, so a local details clone cannot supply the native component.

The plugin SHALL record the original achievement value before the first override and restore every overridden achievement value when the plugin unloads. Because Steam models `achievements` as a MobX observable property, both installation and restoration SHALL use its existing setter. The plugin SHALL NOT replace, delete, or restore the JavaScript property descriptor because doing so corrupts MobX's internal observable-property registration across Decky plugin reloads. The native child and all its mapped sections remain unchanged. The plugin SHALL not mutate `appStore` or the shortcut overview.

The adapter SHALL track which app IDs contain plugin-owned achievement overrides. On later tab visits, those overrides SHALL continue through the public catalog lifecycle and SHALL NOT be mistaken for genuine Steam-native achievement data. Achievement updates SHALL remount only the directly rendered native achievement section; the surrounding Your Stuff child SHALL retain a stable key to avoid duplicate Media, Notes, and Trading Cards transitions.

Each synthetic achievement collection SHALL carry a non-enumerable `Symbol.for` marker containing the original native achievement value. The marker SHALL survive Decky bundle replacement in the same CEF realm, allowing a newly loaded plugin instance to recognize an existing plugin-owned override even when the prior instance's module-local registry is gone or its unload callback was skipped.

The marker SHALL also retain the complete adapted route achievement payload. This lets Steam's full achievement-route interception continue responding after Decky replaces the plugin bundle and clears its module-local route registry.

Steam can render the Your Stuff and full achievement-route views in separate CEF contexts, which do not share module-local
registries or `appDetailsStore` values. The adapter SHALL additionally serialize the route payload in a plugin-owned
localStorage entry keyed by the mapped app ID. The route interceptor SHALL use that entry only when the app is still present
in the shortcut mapping list and its native details do not indicate ownership. This preserves ordinary owned Steam app
requests while making mapped non-owned route data available across CEF contexts. The entry SHALL be removed during plugin
teardown.

### 6. Gate optional Sentinel state behind a local setting

`Show Unlocked Achievements from Sentinel` SHALL be a global, localStorage-backed setting with a default value of `false`. When disabled, Game Shortcut Patcher SHALL not request Sentinel.

When enabled, the adapter SHALL query Sentinel's local `/decky-backend/games` endpoint once per plugin session, locate the game whose `AppID` matches the mapped Steam app ID, and merge only `CurrentAch` state into the public catalog. The match key is Sentinel's `Achievement.List[].Name` and Steam's public `internal_name`.

Sentinel's `earned`, `earned_time`, `progress`, and `max_progress` fields SHALL determine the adapted native achievement's unlocked state, unlock time, and progress. Names, descriptions, hidden state, icons, and global rarity remain sourced from Steam's public catalog. If Sentinel is disabled, unavailable, or lacks a matching game, all public achievements remain locked.

When Sentinel is enabled, the adapter SHALL wait for its request to settle before installing adapted data or mounting Steam's
native achievement section. The native section initializes Steam's private full-page achievement cache when it first mounts;
mounting it with the public locked fallback and updating it after Sentinel resolves would leave the full page permanently
cached at zero earned achievements.

Steam's achievement module exports its live `AchievementStore` singleton. After producing the final adapted collection, the
adapter SHALL write Steam's own `{ achieved, unachieved, hidden }` and global-rarity shapes into that store's observable maps
for the mapped app ID. This makes an already initialized native page react to Sentinel changes and prevents an earlier locked
fallback from remaining authoritative. Original cache presence and values SHALL be restored during plugin teardown.

Because Steam loads the achievement-store module as part of rendering the native section, the adapter SHALL retry this cache
synchronization in a post-render effect after the native component has been resolved. An earlier best-effort synchronization
may run before the singleton is discoverable.

Steam converts the store's native maps into MobX `ObservableMap` instances, so discovery SHALL use map capabilities rather
than `instanceof Map`. If Decky's startup module cache does not contain the lazily loaded achievement module, discovery SHALL
inspect Steam's live webpack runtime for the factory containing the achievement-store source markers and resolve its exported
singleton without relying on the current minified module or export ID.

Locked hidden achievements SHALL remain part of the total and full-route response, but SHALL be omitted from the visible
locked-achievement preview collection. This matches Steam's owned-game presentation and avoids exposing hidden entries as
question-mark tiles in the Your Stuff summary. The public `hidden` flag describes pre-unlock visibility; when Sentinel
reports an achievement as earned, the adapted native entry SHALL set `bHidden` to `false` so Steam displays it among the
unlocked achievements.

### 7. Failure and loading behavior

A valid mapping with a validated element shape SHALL use the shared neutral spinner while mapped native details are loading, avoiding a flash of old shortcut content.

No mapping, invalid mapping, or mapped detail request failure SHALL preserve `originalContent`.

### 8. Feed adapted achievements into Steam's full achievement route

Steam's full achievement route does not read `appDetailsStore`. It requests personal data through
`SteamClient.Apps.GetMyAchievementsForApp`, which fails for a mapped non-owned app. The plugin SHALL intercept that method
only when the requested app ID has a plugin-owned synthetic achievement collection. It SHALL return the adapted collection
in Steam's native `rgAchievements` response shape so the native achievement route can populate its own store and views.

The individual achievement view also reads the mapped app's `display_name` from `appStore`. Because a non-owned mapped app
can be absent there, the same integration SHALL return the prototype-preserving derived mapped overview for registered
achievement route app IDs.

All other achievement and overview requests SHALL call Steam's original methods unchanged. The patches SHALL preserve the
original methods across Decky bundle replacement and restore them during plugin teardown.

## Data Flow

```text
Steam YourStuff original content
       |
       v
YourStuffTab(shortcut app ID, original content)
       |\
       | \-- mapped app ID --> RequestAppDetails --> mapped details
       |                                      \
       |                                       +--> derived overview + mapped native child
       |
       +---- native AchievementsSection lifecycle
                              |
                              +--> native details populated: native achievements
                              |
                              +--> still empty --> public catalog --> session details-store achievement override
                                                             |
                                                             +--> optional Sentinel state merge
```

## Risks / Trade-offs

- Steam may change the tab's element shape or component props. Mitigation: validate and fall back to original content.
- Achievements for a non-Steam shortcut may remain empty in Steam. Mitigation: adapt public data only after confirming native data is empty.
- Sentinel may be uninstalled, stopped, or lack a matching game. Mitigation: default its use off and keep its failure non-fatal.
- Public catalog availability can fail independently of native sections. Mitigation: retain all native content and omit only adapted achievements on failure.
