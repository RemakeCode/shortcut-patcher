## ADDED Requirements

### Requirement: Render mapped native Game Info for shortcuts

The system SHALL render the mapped Steam game's information through the native Game Info renderer supplied by the shortcut's original Steam tab content.

#### Scenario: Mapped data is available

- **WHEN** a shortcut has a valid mapped Steam app ID
- **AND** mapped native details and Store categories load successfully
- **AND** the original Game Info outer and child elements have the expected shape
- **THEN** the system SHALL render the native child with mapped `details` and a mapped overview clone
- **AND** it SHALL preserve the original Steam outer content wrapper

#### Scenario: Mapped app is not owned

- **WHEN** `appStore` has no overview for the mapped app
- **AND** `appDetailsStore.RequestAppDetails` returns mapped native details
- **THEN** the system SHALL use a prototype-preserving clone of the shortcut overview
- **AND** it SHALL NOT insert the clone into Steam's global `appStore`

### Requirement: Preserve native Game Info behavior

The system SHALL delegate Game Info presentation and interaction to Steam's native renderer.

#### Scenario: Native mapped Game Info renders

- **WHEN** the mapped native child is visible
- **THEN** Steam SHALL own the description, artwork, developer/publisher/franchise metadata, compatibility results, quick links, and collections

#### Scenario: Store feature categories load

- **WHEN** the mapped Store response contains numeric category IDs
- **THEN** the overview clone's writable `m_setStoreCategories` backing set SHALL contain those IDs
- **AND** the system SHALL NOT assign getter-only `store_category` or controller-support properties
- **AND** Steam SHALL derive the native feature and controller icons

### Requirement: Contain mapped Game Info failures

The system SHALL distinguish a valid mapped loading state from absent mappings and actual failures.

#### Scenario: Valid mapped data is loading

- **WHEN** a valid mapped Steam app ID and native Game Info element shape are available
- **AND** mapped details or Store categories are still loading
- **THEN** the system SHALL render a neutral Steam spinner inside the original outer Game Info wrapper
- **AND** it SHALL NOT render the shortcut's old Game Info child

#### Scenario: Mapping is absent or invalid

- **WHEN** no valid mapped Steam app ID exists
- **THEN** the original shortcut Game Info content SHALL render unchanged

#### Scenario: Data request fails

- **WHEN** native details or Store categories cannot be loaded
- **THEN** the original shortcut Game Info content SHALL remain visible

#### Scenario: Native element shape changes

- **WHEN** the original outer element, native child, or source overview cannot be validated
- **THEN** the original shortcut Game Info content SHALL render unchanged

#### Scenario: Mapping changes while loading

- **WHEN** an earlier mapped data request resolves after the mapping changes or the component unmounts
- **THEN** the stale result SHALL NOT replace current content
