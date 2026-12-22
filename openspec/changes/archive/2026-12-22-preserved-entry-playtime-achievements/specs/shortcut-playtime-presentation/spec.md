# Spec Delta

## ADDED Requirements

### Requirement: Present saved playtime for an eligible preserved entry

When `Show Shortcut Playtime` is enabled and a mapping is eligible for preserved-entry presentation, the system SHALL use the mapping's saved lifetime playtime for Steam's native library surfaces. It SHALL supply lifetime minutes to the preserved AppID overview used by Steam Home and to the mapped app details used by the preserved library page. The system SHALL NOT treat ACF `LastPlayed` or `StateFlags` as a playtime value.

#### Scenario: Preserved entry has saved lifetime playtime
- **WHEN** an eligible preserved mapping has positive saved playtime and the setting is enabled
- **THEN** the Steam Home overview and preserved library page details SHALL expose the saved lifetime minutes
- **AND** Steam's native components SHALL format and display the value

#### Scenario: Playtime setting is disabled
- **WHEN** an eligible preserved mapping exists and `Show Shortcut Playtime` is absent or disabled
- **THEN** the system SHALL NOT project saved playtime onto the preserved overview or app details

#### Scenario: Preserved mapping has no saved lifetime playtime
- **WHEN** an eligible preserved mapping has zero or invalid saved playtime
- **THEN** the system SHALL leave Steam's existing overview and app details playtime unchanged

#### Scenario: Steam provides native playtime
- **WHEN** Steam already provides positive playtime for the mapped app
- **THEN** the system SHALL preserve Steam's native playtime and SHALL NOT replace or combine it with saved shortcut playtime
