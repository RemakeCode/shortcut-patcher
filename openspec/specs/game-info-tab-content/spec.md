# game-info-tab-content Specification

## Purpose

Define mapped Steam Game Info rendering for shortcut App Details tabs using Steam's native renderer.

## Requirements

### Requirement: Render mapped native Game Info for shortcuts

The system SHALL render mapped Game Info through Steam's native App Details body using mapped details
and a derived game-like overview.

#### Scenario: Mapped data is available

- **WHEN** a shortcut has a valid mapped Steam app ID
- **AND** mapped details and Store categories load successfully
- **THEN** the shared App Details body SHALL receive the mapped details and derived overview
- **AND** Steam's native Game Info renderer SHALL render from that shared data

#### Scenario: Mapped app is not owned

- **WHEN** Steam's global app store has no overview for the mapped app
- **AND** the mapped details request succeeds
- **THEN** the system SHALL use a prototype-preserving clone of the shortcut overview
- **AND** it SHALL present that clone as a game only within the mapped App Details body
- **AND** it SHALL NOT insert the clone into Steam's global app store
- **AND** Game Info SHALL render without requiring a managed ACF or a Steam restart

#### Scenario: Mapped app has native store data

- **WHEN** Steam already provides authoritative overview or details data for the mapped app
- **THEN** the system SHALL preserve authoritative fields where they are available
- **AND** active shortcut rendering SHALL remain independent of a plugin-created ACF

### Requirement: Present mapped hardware compatibility from reviewed data

The system SHALL present the mapped app's reviewed hardware compatibility in Game Info instead of the
shortcut's absent compatibility state.

#### Scenario: Deck compatibility was reviewed

- **WHEN** Steam's Deck compatibility report returns a reviewed category for the mapped app
- **THEN** Game Info SHALL present that reviewed Deck category for the mapped content
- **AND** the SteamOS, Steam Machine, and Steam Frame variants SHALL reflect their reviewed categories where reported

#### Scenario: Compatibility report is unavailable

- **WHEN** the compatibility report cannot be loaded for the mapped app
- **THEN** Game Info SHALL fall back to Steam's native Unknown presentation
- **AND** the system SHALL NOT fabricate a reviewed category

#### Scenario: Shortcut has no compatibility state to inherit

- **WHEN** Game Info renders for a mapped shortcut
- **THEN** the compatibility presentation SHALL NOT reflect the shortcut's own absent compatibility state

### Requirement: Preserve native Game Info behavior

The system SHALL delegate Game Info presentation and interaction to Steam's native renderer.#### Scenario: Native mapped Game Info renders

- **WHEN** the mapped native child is visible
- **THEN** Steam SHALL own the description, artwork, developer/publisher/franchise metadata, compatibility results, quick links, and collections

#### Scenario: Store feature categories load

- **WHEN** the mapped Store response contains numeric category IDs
- **THEN** the overview clone's writable `m_setStoreCategories` backing set SHALL contain those IDs
- **AND** the system SHALL NOT assign getter-only `store_category` or controller-support properties
- **AND** Steam SHALL derive the native feature and controller icons

### Requirement: Contain mapped Game Info failures

The system SHALL distinguish mapped body loading from absent mappings and actual data failures.

#### Scenario: Valid mapped data is loading

- **WHEN** a valid mapped Steam app ID is available
- **AND** mapped details or Store metadata are still loading
- **THEN** Steam's original tab shell SHALL remain visible
- **AND** the mapped body SHALL show the shared neutral loading state without flashing stale shortcut sections

#### Scenario: Mapping is absent or invalid

- **WHEN** no valid mapped Steam app ID exists
- **THEN** the original shortcut App Details content SHALL render unchanged

#### Scenario: Data request fails

- **WHEN** mapped details cannot be loaded
- **THEN** the original shortcut App Details content SHALL remain available

#### Scenario: Native element shape changes

- **WHEN** the shared body boundary or source shortcut overview cannot be validated
- **THEN** the original shortcut App Details content SHALL render unchanged

#### Scenario: Mapping changes while loading

- **WHEN** an earlier mapped request resolves after the mapping changes or the bridge unmounts
- **THEN** the stale result SHALL NOT replace current content
