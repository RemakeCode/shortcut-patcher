# Spec Delta

## ADDED Requirements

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
