## ADDED Requirements

### Requirement: Render mapped native Your Stuff content for shortcuts

The system SHALL render a mapped shortcut's Your Stuff tab through the native Your Stuff renderer supplied by the shortcut's original Steam tab content.

#### Scenario: Mapped native data is available

- **WHEN** a shortcut has a valid mapped Steam app ID
- **AND** mapped native details load successfully
- **AND** the original Your Stuff outer and child elements have the expected shape
- **THEN** the system SHALL render the native child with mapped details, a derived mapped overview, and mapped section gates
- **AND** it SHALL preserve the original Steam outer wrapper

#### Scenario: Mapped app is not owned

- **WHEN** `appStore` has no overview for the mapped app
- **AND** `appDetailsStore.RequestAppDetails` returns mapped native details
- **THEN** the system SHALL use a prototype-preserving clone of the shortcut overview
- **AND** it SHALL NOT insert the clone into Steam's global `appStore`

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

The system SHALL preserve original shortcut content for invalid or unavailable mapped replacement data.

#### Scenario: Valid mapped data is loading

- **WHEN** a valid mapped Steam app ID and native Your Stuff element shape are available
- **AND** mapped details are still loading
- **THEN** the system SHALL render the shared neutral spinner inside the original outer wrapper
- **AND** it SHALL NOT flash the shortcut's old Your Stuff child

#### Scenario: Mapping is absent or invalid

- **WHEN** no valid mapped Steam app ID exists
- **THEN** the original shortcut Your Stuff content SHALL render unchanged

#### Scenario: Native element shape changes or mapped details fail

- **WHEN** the original outer element, native child, source overview, or mapped details request cannot be validated or completed
- **THEN** the original shortcut Your Stuff content SHALL render unchanged

#### Scenario: Mapping changes while loading

- **WHEN** an earlier mapped request resolves after the mapping changes or the replacement unmounts
- **THEN** the stale result SHALL NOT replace current content
