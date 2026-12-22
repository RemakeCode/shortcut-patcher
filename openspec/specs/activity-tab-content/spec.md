# activity-tab-content Specification

## Purpose

Define how the plugin renders a mapped shortcut's per-game Activity tab through the native Activity renderer supplied by the shortcut's original Steam tab content, including Sentinel achievement integration and post-game summary.

## Requirements

### Requirement: Render mapped native Activity content for shortcuts

The system SHALL render a mapped shortcut's per-game Activity tab through the native Activity renderer supplied by the shortcut's original Steam tab content.

#### Scenario: Mapped Activity data is available

- **WHEN** a shortcut has a valid mapped Steam app ID
- **AND** mapped details load successfully
- **AND** the original Activity outer and child elements have the expected shape
- **THEN** the system SHALL preserve the native outer wrapper
- **AND** it SHALL render the native child with mapped details, a derived mapped overview, the original parent component, and the `activity` and `postgamesummary` gates

#### Scenario: Mapped announcements are available

- **WHEN** Steam returns announcements for the mapped app
- **THEN** the native Activity feed SHALL render those announcements
- **AND** Steam SHALL remain responsible for announcement cards, links, scrolling, focus, and controller navigation

#### Scenario: Mapped announcement is selected

- **WHEN** a native mapped announcement is selected from an active shortcut Activity route
- **THEN** Steam SHALL resolve the native modal from the mapped app and partner-event ID
- **AND** the surrounding App Details route SHALL remain on the shortcut app ID
- **AND** closing the modal SHALL return to shortcut Activity
- **AND** subsequent Play actions SHALL continue to launch the shortcut

#### Scenario: Sentinel is disabled on the first Activity visit

- **WHEN** a valid mapped shortcut Activity route is opened with Sentinel disabled
- **THEN** the mapped overview SHALL still be registered for native partner-event navigation
- **AND** selecting an announcement SHALL not depend on previously visiting another tab or enabling Sentinel

#### Scenario: Shortcut has custom SteamGrid artwork

- **WHEN** a mapped shortcut has custom vertical, landscape, hero, or logo artwork
- **THEN** native Activity announcements SHALL use the mapped game's official Steam event assets
- **AND** Activity-provided achievement-route navigation SHALL retain the shortcut artwork source

### Requirement: Overlay Sentinel unlocks as persistent native Activity events

The system SHALL overlay final Sentinel-achieved records onto eligible mapped shortcut UserNews responses using Steam's native achievement event and display-data shapes.

#### Scenario: Sentinel achievement falls within the requested feed range

- **WHEN** Sentinel use is enabled for an active mapped shortcut Activity route
- **AND** an achieved record's unlock timestamp is inside the UserNews request time range
- **THEN** the response SHALL contain a native event type `2` for the mapped app and achievement ID
- **AND** it SHALL contain matching achievement display data sourced from the adapted Steam catalog
- **AND** the event SHALL render chronologically among native announcements

#### Scenario: Achievement event is selected

- **WHEN** the user activates an injected achievement event
- **THEN** Steam's native navigation SHALL open the mapped achievement destination

#### Scenario: Response already contains the achievement

- **WHEN** a UserNews response already contains an event or display record for the mapped app and achievement ID
- **THEN** the overlay SHALL not add a duplicate

#### Scenario: Paginated Activity request

- **WHEN** Steam requests a bounded Activity time range and count
- **THEN** only synthetic events within that time range SHALL be considered
- **AND** the merged response SHALL remain newest-first and respect the requested count

### Requirement: Show recent shortcut activity in the native post-game summary

The system SHALL provide recent Sentinel unlocks and local shortcut screenshots and clips to Steam's native post-game summary without mutating the mapped Steam app's real post-game session.

#### Scenario: Achievement is inside the recent-session window

- **WHEN** a Sentinel achievement was unlocked within the last three days
- **THEN** the native post-game summary SHALL receive that achievement through a shortcut-scoped synthetic session

#### Scenario: Achievement ages out of the recent-session window

- **WHEN** a Sentinel achievement is older than three days
- **THEN** the native post-game summary SHALL omit that achievement
- **AND** its persistent dated Activity event MAY remain available through Steam's normal feed history

#### Scenario: Shortcut has a recent local screenshot

- **WHEN** a local screenshot is stored under the lower 24-bit screenshot identity derived from the shortcut AppID
- **AND** it falls inside the recent-session window
- **THEN** the shortcut-scoped session SHALL receive it through Steam's native screenshot event shape
- **AND** a relative screenshot URL SHALL resolve through Steam's loopback origin

#### Scenario: Shortcut has a recent local clip

- **WHEN** a clip is stored under the 64-bit shortcut GameID derived from the full shortcut AppID
- **AND** it falls inside the recent-session window
- **THEN** the shortcut-scoped session SHALL receive it through Steam's native clip event shape

#### Scenario: One shortcut media source fails

- **WHEN** screenshot or clip discovery fails for an active shortcut registration
- **THEN** achievements and the other successful media source SHALL remain available
- **AND** the synthetic string namespace SHALL not be passed to native numeric-AppID media loaders

#### Scenario: Real mapped app has a post-game session

- **WHEN** the mapped Steam app has native session events of its own
- **THEN** the shortcut integration SHALL not append to, clear, or replace that real session

### Requirement: Gate personal Activity data behind the Sentinel setting

The system SHALL inject personal achievement activity only when `Show Unlocked Achievements from Sentinel` is enabled.

#### Scenario: Sentinel setting is disabled

- **WHEN** the Sentinel setting is absent or disabled
- **THEN** the system SHALL not request Sentinel or inject achievement activity
- **AND** mapped native announcements SHALL remain available
- **AND** a previously ready Sentinel result SHALL not be used during the disabled setting's asynchronous React-state transition

#### Scenario: Sentinel is disabled after an enabled Activity visit

- **WHEN** Sentinel achievement events were previously merged into Steam's live or persisted mapped Activity model
- **AND** the active registration is replaced, removed, or re-created with Sentinel disabled
- **THEN** the system SHALL discard the affected Activity model and only its Activity cache records
- **AND** it SHALL request a native restore so genuine announcements and events remain available
- **AND** the prior synthetic achievements SHALL not remain after revisiting Activity

#### Scenario: Native announcements are older than Steam's cache persistence window

- **WHEN** a Sentinel registration refreshes an Activity model containing older native announcements
- **THEN** the system SHALL preserve those native announcement protobufs in the restored UserNews cache
- **AND** it SHALL remove only plugin-owned achievement events and display-map entries
- **AND** it SHALL leave GameActivity and unrelated app-details cache records unchanged

#### Scenario: Sentinel is enabled but unavailable

- **WHEN** Sentinel cannot be reached or has no matching mapped game
- **THEN** the system SHALL render mapped native announcements without synthetic achievement events
- **AND** recent local shortcut screenshots and clips MAY still produce a synthetic post-game summary

#### Scenario: Public achievement catalog is unavailable

- **WHEN** the public achievement catalog request fails, is malformed, or returns no achievements
- **THEN** the mapped native tabs and announcements SHALL remain available
- **AND** the system SHALL omit only the achievement-specific fallback integration

#### Scenario: Activity opens before Your Stuff

- **WHEN** the user opens Activity before visiting Your Stuff
- **THEN** Activity SHALL obtain final adapted achievement data through the shared provider
- **AND** it SHALL not depend on an existing Your Stuff component instance or live details-store override

#### Scenario: Back restores focus to the selected Activity achievement

- **WHEN** the user opens the achievement page from an Activity achievement event and navigates back
- **THEN** cached Activity and post-game summary data SHALL be prepared before Steam builds the returning focus tree
- **AND** native focus history SHALL restore the selected event without moving focus to the composer or another achievement section
- **AND** the returning page SHALL own cleanup of the prepared Activity registration
- **AND** navigation away before the page mounts SHALL release that registration

#### Scenario: Sentinel achievement data changes while App Details remains mounted

- **WHEN** a revalidated Sentinel snapshot differs from the active mapped Activity registration
- **THEN** the system SHALL replace the scoped registration and invalidate the prior Activity model
- **AND** it SHALL remount only the Activity content so the updated achievements appear without a Your Stuff visit or complete tabs remount

### Requirement: Contain Activity replacement and native integration failures

The system SHALL preserve shortcut and ordinary Steam behavior outside a validated active mapped shortcut Activity route.

#### Scenario: Mapping is absent or invalid

- **WHEN** no valid mapped Steam app ID exists or mapped details cannot be resolved
- **THEN** the original shortcut Activity content SHALL render unchanged

#### Scenario: Native Activity contract changes

- **WHEN** the original outer element, native child, source overview, or required child props cannot be validated
- **THEN** the original shortcut Activity content SHALL render unchanged

#### Scenario: Eligible mapped data is loading

- **WHEN** a valid mapping and native Activity element shape are available
- **AND** required mapped data is still loading
- **THEN** the system SHALL retain Steam's original complete Tabs shell until mapped details are ready

#### Scenario: Mapped app already has native achievement data

- **WHEN** Steam has already populated the mapped app's native achievement collection
- **THEN** the system SHALL preserve that authoritative collection and native achievement route cache
- **AND** it SHALL not install the public-catalog achievement fallback for that app

#### Scenario: Ordinary Steam game or inactive shortcut route

- **WHEN** UserNews or post-game store methods run outside the active mapped shortcut Activity route
- **THEN** the system SHALL invoke Steam's original behavior unchanged

#### Scenario: Plugin teardown

- **WHEN** the plugin unloads or reloads after installing Activity integrations
- **THEN** it SHALL unregister active shortcut Activity state and restore Steam's original wrapped methods
- **AND** it SHALL discard live or persisted synthetic Activity state created by those registrations
- **AND** it SHALL restore every focused-window history method wrapped for partner-event navigation

#### Scenario: Activity registration finishes after effect setup

- **WHEN** a mapped shortcut's achievement load installs an Activity registration asynchronously
- **AND** the shortcut body subsequently unmounts or replaces that integration
- **THEN** the body SHALL release the registration even if it did not yet exist when the effect was first set up
- **AND** a load completing after unmount SHALL NOT create a new registration

#### Scenario: Activity cache is loaded after plugin startup

- **WHEN** Steam loads its Activity or app-details cache singleton after the plugin initialized
- **AND** a registration must remove a prior Sentinel overlay
- **THEN** the system SHALL resolve the loaded singleton through Steam's live appActivityStore and appDetailsCache globals
- **AND** it SHALL invalidate the matching Activity model and cache records
- **AND** it SHALL recognize Steam's observable map collections by map capabilities rather than their JavaScript constructor

#### Scenario: App Details unmounts while Activity is being refreshed

- **WHEN** Play navigation, route teardown, or registration replacement starts overlapping refreshes for the same mapped app
- **THEN** only one refresh SHALL perform the destructive cache rebuild
- **AND** later cleanup SHALL not cancel the native restore after the live model was deleted
- **AND** a failed restore SHALL release Steam's loading and fetch-request guards for a later retry

### Requirement: Present Sentinel achievement events for an eligible preserved entry

The system SHALL provide eligible Sentinel achievement unlocks as Steam-native events in the preserved entry's Activity feed when `Show Unlocked Achievements from Sentinel` is enabled. It SHALL retain Steam's native announcements and use the mapped Steam AppID for event identity and achievement navigation.

#### Scenario: Preserved achievement falls within the requested feed range
- **WHEN** an eligible preserved entry is open in Activity
- **AND** Sentinel reports a matching achieved record with an unlock timestamp inside the requested feed range
- **AND** `Show Unlocked Achievements from Sentinel` is enabled
- **THEN** the Activity response SHALL include a Steam-native achievement event and matching display data for the mapped app
- **AND** the event SHALL appear in chronological order among Steam's native announcements

#### Scenario: Native Activity response already contains the achievement
- **WHEN** Steam's Activity response already contains the matching achievement event or display record
- **THEN** the system SHALL NOT add a duplicate

#### Scenario: Sentinel is disabled or unavailable
- **WHEN** the Sentinel setting is disabled, or Sentinel has no matching game or cannot be reached
- **THEN** Steam's native announcements SHALL remain available
- **AND** the system SHALL omit only synthetic achievement events

#### Scenario: Preserved Activity integration is removed
- **WHEN** the preserved entry becomes ineligible or the plugin unloads
- **THEN** the system SHALL remove only plugin-owned Activity events and cache entries
- **AND** it SHALL restore Steam's original Activity behavior and preserve native announcements

#### Scenario: Steam has native achievement state
- **WHEN** Steam has populated authoritative achievement state for the mapped app
- **THEN** the system SHALL preserve that state and SHALL NOT inject conflicting Sentinel achievement records
