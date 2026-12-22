# Spec Delta

## ADDED Requirements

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
