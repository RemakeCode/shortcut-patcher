## MODIFIED Requirements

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

### Requirement: Support Steam's full native achievement route for adapted data

The system SHALL provide plugin-owned adapted achievements to Steam's full native achievement route
for mapped non-owned apps.

#### Scenario: User opens the mapped achievement route from Your Stuff

- **WHEN** the user activates the achievement summary on a mapped shortcut's Your Stuff tab
- **THEN** Steam SHALL open the full achievement route for the mapped Steam app ID
- **AND** the shortcut page's route handling SHALL NOT rewrite that destination to the shortcut app ID

#### Scenario: User opens the mapped achievement route from Activity

- **WHEN** the user activates an achievement event on a mapped shortcut's Activity tab
- **THEN** Steam SHALL open the same mapped achievement destination
- **AND** the adapted achievement payload SHALL remain available to that route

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
