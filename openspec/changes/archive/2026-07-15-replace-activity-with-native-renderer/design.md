## Context

This change concerns only the per-game Activity tab whose internal ID is `WhatsNew`. Steam's
Library Home What's New feed is unrelated.

The original Activity content has a native outer wrapper and a child accepting:

- `setSections`
- `details`
- `overview`
- `parentComponent`

The native child recognizes `friends`, `postgamesummary`, `playtestinvites`, `spotlightdemo`,
`spotlightreview`, `activity`, and `timedtrialbanner`. Shortcuts normally supply `nonsteam`,
`notes`, and `screenshots`, so none of the Activity gates render.

CEF probes established the following native data paths:

```text
activity
  -> UserNews.GetUserNews#1
       -> eventtype 1002: announcements
       -> eventtype 2: dated achievement events
       -> achievement_display_data: names, descriptions, icons, rarity

postgamesummary
  -> PostGameSummaryStore.GetPostGameSummary(appid)
       -> session achievement notifications
       -> session screenshot and clip entries
       -> visible while unlocks remain inside Steam's native recent-session window
```

Mapped announcements, controller navigation, announcement links, a simulated post-game
achievement, a synthetic dated achievement event, shortcut screenshots and clips, and
achievement/media navigation were all verified in CEF.

## Goals / Non-Goals

**Goals:**

- Render mapped announcements through Steam's current native Activity UI.
- Reuse Sentinel-backed adapted achievements for native dated events and recent summary content.
- Restore recent local shortcut screenshots and clips that Steam's numeric AppID loader misses.
- Preserve Steam's pagination, sorting, focus, navigation, and recent-summary behavior.
- Keep all interception strictly scoped to the active shortcut Activity route.
- Leave Activity useful when Sentinel is disabled or unavailable.

**Non-Goals:**

- Modify Library Home What's New.
- Publish synthetic events to Steam's servers.
- Show public catalog achievements as personally unlocked without Sentinel state.
- Replace friends, reviews, playtest invitations, or other Activity gates in this change.
- Redesign all tab integrations around a blanket mapped App Details replacement; that remains a
  separate recorded investigation.

## Decisions

### 1. Reuse the original native Activity elements

The replacement SHALL validate the original outer element and native child from `originalContent`.
It SHALL clone the native child with mapped details, a prototype-preserving mapped overview, the
original `parentComponent`, and the supported section gates `activity` and `postgamesummary`.

The replacement SHALL keep Steam's outer wrapper, tab chrome, and route shell. It SHALL not replace
the shortcut's page-level overview or launch identity.

### 2. Reuse bounded mapped data while keeping Activity assets native

Mapped details SHALL load through the shared bounded `requestMappedAppDetails` path. The derived
overview used by the Activity child SHALL retain the mapped game's official Steam assets. Activity
announcement layouts can consume a vertical capsule, where a shortcut's portrait SteamGrid artwork
is visually inappropriate. The achievement-route overview registered from Activity SHALL retain
the shortcut-artwork source marker so the native achievement destination continues to use custom
shortcut artwork. The Activity overview SHALL carry an explicit official-artwork marker, which
also suppresses the shared localStorage mapping fallback and clears the inherited shortcut custom
image timestamp before Steam resolves its asset URLs. The bounded Activity overview SHALL not
replace the app-store overview consumed by expanded event routes. The separate achievement-route
overview remains registered only for the full native achievement destination.

No mapping, invalid mapping, an unexpected native element shape, or a mapped-detail failure SHALL
return `originalContent`.

### 3. Keep announcements fully Steam-native

The native `activity` component SHALL request announcements for the mapped Steam app ID. The plugin
SHALL not parse, recreate, or locally cache announcement cards.

Normal announcement links, focus, scrolling, controller navigation, and media interactions remain
Steam-owned. If the same CEF YouTube failure already handled by Community occurs in Activity, the
existing workaround MAY be reused with Activity-route scoping rather than introducing a second
player implementation.

Steam opens partner events by navigating to the event app with an `event_to_show` Router-state
payload. For an unowned mapped app, that changes the active App Details and Play identity. The
integration SHALL register the mapped overview independently of Sentinel so Steam accepts the
first native activation. It SHALL then rewrite only the eligible mapped partner-event history path
to the active shortcut path while preserving the mapped `event_to_show.appid` and event ID. This
keeps the native modal resolver mapped while Back and Play remain shortcut-owned.

### 4. Share final adapted achievement data with Your Stuff

Activity SHALL consume the same final mapped achievement records used by Your Stuff. The data
provider SHALL be reusable and session-cached, and Activity SHALL not require the user to visit Your
Stuff first.

When `Show Unlocked Achievements from Sentinel` is disabled, Activity SHALL not request Sentinel or
inject personal achievement events. The mapped native tabs and Activity registration SHALL not wait
for the public catalog or Sentinel request: they SHALL first mount without personal achievement
data, then refresh only the scoped Activity content when a final snapshot becomes available. A
catalog failure, malformed catalog, or no-achievement response remains non-fatal and announcements,
Community, and Game Info SHALL continue to render.

When Steam has already populated the mapped app's native achievement collection, that authoritative
collection SHALL take precedence over the public fallback. The integration SHALL not overwrite the
details-store collection, full achievement route cache, or persisted fallback route payload in that
case.

Each final achievement snapshot SHALL record whether it was produced with Sentinel enabled. The
Activity registration SHALL be derived from that settled snapshot rather than from a newer setting
value whose asynchronous refresh is still in progress. While the replacement snapshot loads, the
currently registered native tree SHALL remain mounted. Once the replacement settles, the plugin
SHALL replace the registration once and remount the native Activity child so it cannot retain the
previous feed model. This avoids replacing the complete tab layer with a loading state while still
ensuring a disabled snapshot cannot merge previously ready Sentinel results into its restored feed.
While Sentinel is enabled on a mounted mapped App Details page, the shared provider SHALL periodically
revalidate the local Sentinel snapshot. An unchanged content key SHALL preserve the current registration;
a changed key SHALL hand off the registration and remount only the Activity content.

### 5. Overlay persistent achievement events in UserNews responses

The integration SHALL wrap the live `UserNews.GetUserNews` service method and always call Steam's
original method first. A response is eligible only when all of the following are true:

- a shortcut Activity replacement is currently active in the same CEF context;
- its mapped app ID matches the request `filterappid`;
- the shortcut-to-mapped relationship is still configured;
- Sentinel use is enabled and final adapted achievements are available.

For each Sentinel-achieved record falling inside the request's `starttime`/`endtime` range, the
integration SHALL merge a native `CUserNews_Event` with:

- `eventtype: 2`
- Sentinel unlock timestamp as `eventtime`
- current user Steam ID as `steamid_actor`
- `steamid_target: "0"`
- mapped app ID as `gameid`
- the internal achievement ID in `achievement_names`

It SHALL also merge the matching `achievement_display_data` entry using the mapped app ID, Steam
catalog name/description, icon filename, and global unlock percentage. Events and display records
SHALL be deduplicated by mapped app and achievement ID. The merged feed SHALL remain newest-first
and respect the request count after combining native and synthetic events.

The overlay is response-local only. It SHALL not write to Steam's server or alter ordinary owned
game responses.

Steam merges returned UserNews records into its live Activity model and per-app cache. When an
active registration is replaced or removed, the integration SHALL preserve serialized native
UserNews records, remove only that registration's synthetic achievement events and display-map
entries, discard the live model, and request a native restore.
This prevents previously overlaid Sentinel events from surviving a setting change, revisit, or
plugin unload while retaining unrelated cached app-details data and refetching genuine native
announcements and events. The native Activity child SHALL remount for a registration change so it
does not retain the removed model's enriched day-level entries.
Activity and app-details cache singletons may be lazily loaded after plugin startup. Their
resolution SHALL therefore retry through Steam's live webpack factories when invalidation is
needed, using stable source markers rather than startup-only module snapshots. Steam may expose
the relevant collections as MobX observable maps, so discovery SHALL check map capabilities
(`get`, `set`, `has`, and `delete`) rather than `instanceof Map`.
Steam's cache getter omits events older than its current persistence window even when those events
remain useful in the live model. The integration SHALL therefore serialize retained native event
protobufs directly instead of rebuilding `usernews` through the age-limited getter. It SHALL identify
the Activity records by Steam's semantic `usernews` and `achievementmap` cache keys and leave
`gameactivity` and unrelated app-details records unchanged.
Activity refreshes for one mapped app SHALL be single-flight. Once a refresh deletes the live model,
later registration cleanup SHALL reuse that in-flight refresh rather than cancelling it. The refresh
SHALL complete its native restore even if App Details unmounts or the plugin integration tears down;
if restoration fails, it SHALL clear Steam's loading and fetch-request guards so a later native request
can retry instead of leaving Activity permanently empty.

### 6. Use a shortcut-scoped synthetic post-game session

Recent achievement spotlight data SHALL not be stored under the mapped Steam app ID because that
would leak into the real app's Activity page. The integration SHALL maintain a plugin-owned
post-game session namespace associated with the shortcut and map native getter calls to that
namespace only while the shortcut Activity route is active.

The synthetic session SHALL contain Sentinel-achieved records and local shortcut screenshots and
clips newer than Steam's effective summary start time:

```text
current time - 3 days
```

Steam records shortcut screenshots under the lower 24 bits of the shortcut AppID, while shortcut
clips use a 64-bit GameID composed from the full shortcut AppID and Steam's shortcut type bits. The
integration SHALL derive both identities, enumerate local screenshots once per registration, request
only clips for the derived shortcut GameID, normalize relative screenshot URLs to Steam's loopback
origin, and merge successful results through Steam's native screenshot and clip session methods.
It SHALL mark the synthetic string-keyed app data as already loaded and SHALL not pass that key to
native APIs that require a numeric AppID.

Achievements SHALL appear immediately while media resolves. Once the bounded local requests settle,
the integration SHALL rebuild the isolated session chronologically from all successful recent sources.
A screenshot or clip lookup failure SHALL leave achievements and the other successful media source
available. Media loading SHALL remain independent of the Sentinel setting.

The integration SHALL use Steam's native session event shapes and native post-game summary component.
The observed renderer has no dismissal control and does not invoke
`StopShowingGamePlaySpotlight` when navigating, leaving App Details, or activating a summary entry.
The plugin SHALL therefore let session entries age out through Steam's native three-day boundary. It
SHALL not clear, replace, or append to a real mapped app's session.

### 7. Scope patches through an active Activity registration

The Activity component SHALL register its shortcut ID, mapped ID, final achievement records, and a
route-generation token when it mounts. It SHALL unregister on unmount or mapping change.

Service responses resolving after unmount or registration replacement SHALL pass through without
synthetic data. The service and store wrappers SHALL preserve reload-stable references to Steam's
original methods, avoid wrapper stacking, and restore originals during plugin teardown.

Ordinary Steam games, unmapped apps, other CEF contexts, and mapped app pages without an active
shortcut registration SHALL call Steam's original methods unchanged.

### 8. Loading and navigation behavior

While mapped details are loading, the coordinator SHALL retain Steam's original complete Tabs shell.
It SHALL not replace the tab strip or route shell with a page-level loading indicator. Once mapped
details are available, it MAY remount only the mapped Activity content when its scoped registration
changes.

The production replacement uses one mapped App Details Tabs wrapper rather than stacked per-tab or
console probe wrappers. Controller Back behavior SHALL nevertheless be explicitly validated because
it was inconsistent during the stacked-wrapper probe.

### 9. Coordinate all mapped native tabs through one wrapper

The validated complete native Tabs wrapper SHALL be the sole App Details tab patch. It SHALL load
the mapped details, Store metadata, and final achievement snapshot once, then recursively adapt
Steam's native `WhatsNew`, `YourStuff`, `Community`, and `GameInfo` content. Tab-specific mapped
overviews SHALL preserve shortcut artwork for Your Stuff, official mapped artwork for Activity and
Community, and Store categories for Game Info. The former per-tab registry and replacement
components SHALL not remain as a dormant alternate implementation.

## Data Flow

```text
Shortcut App Details Tabs
       |
       v
MappedAppDetailsTabs(shortcut ID, native tabs)
       |
       +--> mapped ID --> bounded mapped details --> derived mapped overview
       |
       +--> native Activity gates: activity + postgamesummary
       |        |
       |        +--> Steam UserNews response --> scoped Sentinel event overlay
       |        |
       |        +--> scoped synthetic post-game session
       |                 +--> recent Sentinel achievements
       |                 +--> local shortcut screenshots and clips
       |
       +--> original Tabs component on contained failure
```

## Risks / Trade-offs

- Steam's Activity, protobuf, service, or post-game store internals may change. Mitigation: discover
  by stable source/class markers, validate capabilities, and fail open to native announcements or
  original content.
- Feed requests are paginated. Mitigation: filter synthetic events by each request's time range,
  deduplicate, sort, and respect the requested count.
- Global native stores can leak data into owned pages. Mitigation: use a shortcut-scoped synthetic
  namespace and active-route wrappers rather than mutating the mapped app's post-game session.
- Shortcut media uses identities different from its public AppID. Mitigation: derive Steam's observed
  screenshot and clip identities and validate timestamps before inserting native session entries.
- Sentinel may resolve after Steam initializes the feed. Mitigation: delay the mapped native child
  only when Sentinel is enabled, then mount once final data has settled.
- A changed Sentinel setting may require a cold refresh. Mitigation: retain the last settled native
  registration during that refresh and hand off once to the newly tagged achievement snapshot.
- Extra console and per-tab wrappers caused inconsistent Back behavior during exploration.
  Mitigation: use one mapped App Details Tabs wrapper and include controller Back in acceptance testing.
- Partner-event routing normally changes the active app ID. Mitigation: wrap only focused-window
  history pushes whose mapped app, event payload, current shortcut route, active registration, and
  persisted mapping all agree; restore the original history method during teardown.
