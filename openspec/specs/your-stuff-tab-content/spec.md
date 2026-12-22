# your-stuff-tab-content Specification

## Purpose

Define how the plugin renders a mapped shortcut's Your Stuff tab through the native Your Stuff renderer, including achievement adaptation and Sentinel integration.

## Requirements

### Requirement: Render mapped native Your Stuff content for shortcuts

The system SHALL render a mapped shortcut's Your Stuff content through Steam's native App Details body
using shared mapped details, overview, and section data.

#### Scenario: Mapped native data is available

- **WHEN** a shortcut has a valid mapped Steam app ID
- **AND** mapped details load successfully
- **THEN** the shared App Details body SHALL receive mapped details and a derived mapped overview
- **AND** Steam's native Your Stuff renderer SHALL retain its original layout and interactions
- **AND** the system SHALL NOT duplicate native sections when adapted achievement data arrives

#### Scenario: Mapped app is not owned

- **WHEN** Steam's global app store has no overview for the mapped app
- **AND** the mapped details request succeeds
- **THEN** the system SHALL use a prototype-preserving clone of the shortcut overview
- **AND** it SHALL NOT insert the clone into Steam's global app store

### Requirement: Prefer Steam-native achievement data

The system SHALL allow Steam's native achievement lifecycle to provide mapped achievement data before adding a public fallback.

#### Scenario: Native achievements are populated

- **WHEN** mapped native details contain a positive achievement total or achievement entries after the lifecycle completes
- **THEN** the system SHALL use Steam's native achievement renderer as the authoritative presentation
- **AND** it SHALL NOT replace personal achievement state with public catalog data

### Requirement: Adapt public achievement metadata for the native renderer when native data is empty

The system SHALL adapt the unauthenticated public Steam achievement catalog to the native achievement data shape when mapped native achievement data remains empty.

#### Scenario: Native achievements remain empty

- **WHEN** the mapped native achievement lifecycle has completed
- **AND** mapped native details contain no achievement entries and a zero total
- **AND** `IPlayerService/GetGameAchievements/v1` returns a non-empty public catalog for the mapped app
- **THEN** the system SHALL install a synthetic native achievement collection into the mapped app's details-store achievement cache
- **AND** it SHALL provide localized names, descriptions, icon metadata, hidden state, optional progress bounds, and group data
- **AND** it SHALL render Steam's native achievement section directly before the native Your Stuff child

#### Scenario: Plugin unloads after installing adapted achievements

- **WHEN** the plugin unloads or reloads after overriding mapped achievement data
- **THEN** the system SHALL restore the original achievement value through Steam's existing observable setter for every affected mapped app
- **AND** it SHALL NOT replace or restore the observable property's JavaScript descriptor

#### Scenario: Revisit after adapted achievements were installed

- **WHEN** the user navigates away from and back to Your Stuff during the same plugin session
- **THEN** the system SHALL recognize the mapped achievement collection as plugin-owned
- **AND** it SHALL render the native achievement section without remounting or duplicating the other native Your Stuff sections

#### Scenario: Decky replaces the plugin bundle without clearing the override

- **WHEN** a newly loaded plugin instance encounters a synthetic achievement collection left by the prior instance
- **THEN** it SHALL recognize the collection through its reload-stable marker
- **AND** it SHALL retain access to the original native achievement value for later cleanup
- **AND** it SHALL retain the complete adapted achievement payload required by Steam's full achievement route

#### Scenario: Fallback achievement state

- **WHEN** public achievement metadata is adapted for a shortcut
- **THEN** each fallback achievement SHALL be represented as locked or unearned
- **AND** `player_percent_unlocked` SHALL be displayed only as global rarity
- **AND** the system SHALL NOT claim a personal unlock state or personal completion percentage

#### Scenario: Public catalog contains locked hidden achievements

- **WHEN** an adapted achievement is locked and marked hidden
- **THEN** it SHALL remain included in the total achievement count and full native route data
- **AND** it SHALL NOT appear in the visible locked-achievement preview collection

#### Scenario: Sentinel reports a catalog-hidden achievement as earned

- **WHEN** an adapted achievement is marked hidden by Steam's public catalog
- **AND** Sentinel reports that achievement as earned
- **THEN** the adapted native entry SHALL be marked achieved and not hidden
- **AND** it SHALL appear among visible unlocked achievements

### Requirement: Gate Sentinel achievement state behind a persisted opt-in

The system SHALL use Sentinel achievement state only when the user has enabled the global `Show Unlocked Achievements from Sentinel` setting.

#### Scenario: Sentinel setting is disabled

- **WHEN** the setting is absent or disabled
- **THEN** the system SHALL NOT request Sentinel's local backend
- **AND** public achievement definitions SHALL render as locked

#### Scenario: Sentinel setting is enabled and a mapped game matches

- **WHEN** the setting is enabled
- **AND** Sentinel returns a game whose `AppID` matches the mapped Steam app ID
- **THEN** the system SHALL merge only Sentinel's unlocked state, unlock timestamp, and progress into matching public achievements by achievement internal name
- **AND** it SHALL continue using public Steam catalog data for achievement definitions and global rarity
- **AND** it SHALL not mount Steam's native achievement section until the Sentinel request has settled

#### Scenario: Sentinel is unavailable or has no mapped game

- **WHEN** the setting is enabled
- **AND** Sentinel cannot be reached or has no game matching the mapped Steam app ID
- **THEN** the system SHALL render the locked public achievement catalog through the native achievement section
- **AND** it SHALL not prevent other native Your Stuff sections from rendering

#### Scenario: Public catalog request fails

- **WHEN** the public achievement catalog request fails or returns malformed data
- **THEN** the system SHALL retain mapped native Your Stuff content
- **AND** it SHALL NOT fabricate achievement data

### Requirement: Support Steam's full native achievement route for adapted data

The system SHALL provide plugin-owned adapted achievements to Steam's full native achievement route for mapped non-owned apps.

#### Scenario: User opens the mapped achievement route from Your Stuff

- **WHEN** the user activates the achievement summary on a mapped shortcut's Your Stuff tab
- **THEN** Steam SHALL open the full achievement route for the mapped Steam app ID
- **AND** the shortcut page's route handling SHALL NOT rewrite that destination to the shortcut app ID

#### Scenario: User opens the mapped achievement route from Activity

- **WHEN** the user activates an achievement event on a mapped shortcut's Activity tab
- **THEN** Steam SHALL open the same mapped achievement destination
- **AND** the adapted achievement payload SHALL remain available to that route

#### Scenario: User returns to a shortcut after viewing achievements

- **WHEN** the user opens the mapped achievement route from Your Stuff or Activity and navigates back
- **AND** Steam has cleared or replaced the mapped app's plugin-owned achievement collection
- **THEN** the shortcut bridge SHALL reinstall the adapted collection even if its cached achievement snapshot is unchanged
- **AND** the native Your Stuff summary SHALL remain available on the shortcut
- **AND** populated Steam-native achievement data SHALL remain authoritative

#### Scenario: An unchanged achievement collection survives navigation

- **WHEN** the shortcut bridge remounts with the same achievement snapshot and source shortcut
- **AND** the previously installed plugin-owned collection is still present in Steam's details store
- **THEN** the bridge SHALL reuse that collection without unnecessary store writes

#### Scenario: Back restores focus to the selected achievement card

- **WHEN** the user opens an achievement card from a mapped shortcut's Your Stuff tab and navigates back
- **AND** the cached adapted snapshot still matches the current mapping and achievement setting
- **THEN** the system SHALL restore any cleared plugin-owned achievement collection before Steam renders the returning tab
- **AND** Steam's native focus history SHALL be able to restore focus to the selected achievement card without falling through to a later section
- **AND** a background achievement refresh SHALL NOT be required before restoring that focus
- **AND** the navigation listener SHALL be removed when the plugin unloads

#### Scenario: Achievement data remains visible while Your Stuff transitions out

- **WHEN** the user opens the full achievement page from a mapped shortcut's Your Stuff tab
- **AND** Steam replaces the mapped app details with an empty achievement collection during the outgoing transition
- **THEN** the mounted shortcut bridge SHALL restore its current cached adapted collection before the native summary redraws
- **AND** the achievement summary and selected card SHALL remain visible until the outgoing tab unmounts
- **AND** populated Steam-native achievement data SHALL remain authoritative
- **AND** the bridge SHALL release its mapped app-details subscription when it unmounts

#### Scenario: User opens the mapped achievement route

- **WHEN** a mapped shortcut has a plugin-owned synthetic achievement collection
- **AND** Steam requests personal achievements for that mapped app ID
- **THEN** the system SHALL return the adapted collection in Steam's native achievement response shape
- **AND** it SHALL provide the derived mapped app overview required by the native route
- **AND** Steam's native route SHALL remain responsible for its achievement views and interactions

#### Scenario: Native views use separate CEF contexts

- **WHEN** Your Stuff stores adapted route data in one Steam CEF context
- **AND** the full achievement route opens in a separate CEF context
- **THEN** the route SHALL retrieve the serialized adapted payload for the mapped non-owned app
- **AND** it SHALL not use serialized adapted data for an owned Steam app

#### Scenario: Steam's native achievement page cache was initialized earlier

- **WHEN** final adapted achievement data becomes available for a mapped app
- **THEN** the system SHALL update Steam's native personal-achievement and global-rarity cache entries for that app
- **AND** the native achievement page SHALL observe the final earned, hidden, unlock-time, and progress state

#### Scenario: Plugin unloads after updating the native page cache

- **WHEN** the plugin unloads after replacing mapped native achievement-page cache entries
- **THEN** it SHALL restore the original presence and values of those entries

#### Scenario: Steam requests an achievement app not owned by the adapter

- **WHEN** Steam requests personal achievements for an ordinary Steam app, an unmapped app, or an app without a plugin-owned collection
- **THEN** the system SHALL invoke Steam's original achievement and app-overview requests unchanged

#### Scenario: Plugin teardown

- **WHEN** the plugin unloads after installing the native achievement route integration
- **THEN** the system SHALL restore Steam's original achievement and app-overview request methods

### Requirement: Contain replacement failures

The system SHALL preserve original shortcut content when shared mapped body data is invalid or unavailable.

#### Scenario: Valid mapped data is loading

- **WHEN** a valid mapped Steam app ID is available
- **AND** mapped details are still loading
- **THEN** Steam's original tab shell SHALL remain visible
- **AND** the mapped body SHALL show the shared neutral loading state without flashing stale shortcut sections

#### Scenario: Mapping is absent or invalid

- **WHEN** no valid mapped Steam app ID exists
- **THEN** the original shortcut App Details content SHALL render unchanged

#### Scenario: Native element shape changes or mapped details fail

- **WHEN** the shared body boundary, source overview, or mapped details request cannot be validated or completed
- **THEN** the original shortcut App Details content SHALL render unchanged

#### Scenario: Mapping changes while loading

- **WHEN** an earlier mapped request resolves after the mapping changes or the bridge unmounts
- **THEN** the stale result SHALL NOT replace current content

#### Scenario: A pending request completes after its cached snapshot is invalidated

- **WHEN** a mapping is removed or remapped, the Sentinel setting invalidates its data, or the plugin unloads
- **AND** an earlier achievement request completes afterward
- **THEN** that request SHALL NOT repopulate the invalidated shared snapshot cache
- **AND** a newer request SHALL retain ownership of its snapshot

#### Scenario: Steam replaces its mapped app-details object

- **WHEN** a mapped details request completed previously
- **AND** Steam replaces or evicts that app's details entry
- **THEN** later consumers SHALL read Steam's current details or issue a new bounded request
- **AND** only in-flight details requests SHALL be shared between callers

### Requirement: Order Sentinel-backed visible unlocked highlights by unlock time

The system SHALL present visible unlocked achievements supplied by Sentinel to the native Your Stuff summary in descending valid unlock-time order.

#### Scenario: Several visible achievements have valid unlock times

- **WHEN** Sentinel supplies two or more visible unlocked achievements with positive unlock timestamps
- **THEN** the native Your Stuff highlight collection SHALL list the later unlock before the earlier unlock

#### Scenario: Unlock timestamps are missing, zero, or equal

- **WHEN** visible unlocked achievements have missing, zero, or equal unlock timestamps
- **THEN** their relative order SHALL remain the public catalog order
- **AND** they SHALL follow achievements with a valid positive unlock timestamp

#### Scenario: Non-summary achievement collections are built

- **WHEN** the system builds the full achievement route or locked and hidden preview collections
- **THEN** it SHALL preserve their existing order

### Requirement: Load achievements for an eligible preserved entry before rendering the Your Stuff summary

The system SHALL make adapted public achievement definitions and permitted Sentinel state available to Steam's native Your Stuff achievement summary for eligible preserved entries. It SHALL load this data before Steam evaluates whether the summary has achievements to render.

#### Scenario: Preserved entry has a public achievement catalog
- **WHEN** an eligible preserved entry's native achievement collection is empty
- **AND** Steam's public achievement catalog returns definitions for the mapped app
- **THEN** the system SHALL adapt those definitions to Steam's native achievement shape before the Your Stuff summary checks the collection
- **AND** Steam's native achievement section and interactions SHALL render

#### Scenario: Sentinel unlock data is enabled
- **WHEN** an eligible preserved entry has matching Sentinel records
- **AND** `Show Unlocked Achievements from Sentinel` is enabled
- **THEN** the system SHALL apply matching earned state, progress, and unlock timestamps by achievement internal name
- **AND** visible unlocked highlights SHALL retain the existing descending unlock-time order

#### Scenario: Sentinel unlock data is disabled
- **WHEN** `Show Unlocked Achievements from Sentinel` is absent or disabled
- **THEN** adapted public achievements SHALL remain locked
- **AND** the system SHALL NOT request or apply Sentinel personal state

#### Scenario: Steam has populated native personal achievement data
- **WHEN** Steam has populated personal achievement data for the mapped app
- **THEN** the system SHALL preserve Steam's native achievement collection and state
- **AND** it SHALL NOT replace them with preserved-entry fallback data

#### Scenario: Public catalog is unavailable
- **WHEN** Steam's public achievement catalog fails or returns no valid achievements
- **THEN** the preserved page's other native Your Stuff content SHALL remain available
- **AND** the system SHALL omit only the achievement summary integration

#### Scenario: Preserved achievement integration is removed
- **WHEN** the preserved entry becomes ineligible or the plugin unloads
- **THEN** the system SHALL restore the original native achievement collection and route cache entries it replaced

### Requirement: Adapt the shared achievement snapshot to supported Steam client formats

The system SHALL use one public-catalog/Sentinel snapshot for the legacy achievement adapter and the achievement-set query adapter. It SHALL enable the query adapter only when the new contract and cache shape are verified at runtime, and SHALL keep legacy support for current clients and beta Activity cards.

#### Scenario: New query-based achievement views are available
- **WHEN** an active mapped shortcut or explicitly preserved entry opens Your Stuff or the full achievement page on a client with the verified query contract
- **THEN** the system SHALL map Sentinel internal names onto public numeric achievement IDs and group membership
- **AND** it SHALL supply the signed-in user's permitted unlock state, timestamps, progress, and public schema hash in Steam's query format
- **AND** it SHALL expose the full catalog with group eligibility explicitly true, leaving completion, grouping, and archive visibility to Steam

#### Scenario: Current client lacks the new contract
- **WHEN** the new query contract is absent or incompatible
- **THEN** the system SHALL leave that query cache untouched and retain existing legacy achievement behavior

#### Scenario: Friend comparison or populated native personal data
- **WHEN** a personal query belongs to another user or contains populated Steam-native achievement/group state
- **THEN** the system SHALL NOT replace it with plugin data
- **AND** newer populated native responses SHALL take precedence over an installed fallback

#### Scenario: Snapshot, settings, or mapping changes
- **WHEN** a shared achievement snapshot changes, the Sentinel setting changes, a mapping becomes ineligible, or the plugin unloads
- **THEN** the query adapter SHALL update or restore only values it still owns
- **AND** asynchronous results SHALL NOT reinstall data after eligibility loss or teardown
