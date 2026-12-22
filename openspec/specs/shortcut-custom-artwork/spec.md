# shortcut-custom-artwork Specification

## Purpose

Define how the plugin preserves a mapped shortcut's custom Steam artwork when rendering native mapped views while retaining the mapped Steam app as the content identity.

## Requirements

### Requirement: Resolve official artwork for mapped shortcuts

The system SHALL resolve mapped official artwork in library cards and App Details using the mapped Steam app's current asset metadata. Artwork resolution SHALL NOT change the shortcut's launch or navigation identity or write custom artwork files.

#### Scenario: Mapped game uses hashed artwork filenames

- **WHEN** the mapped game's Store assets use hashed paths rather than legacy library filenames
- **THEN** the library portrait SHALL use the current Store-provided filename and timestamp
- **AND** App Details landscape, hero, and logo resolution SHALL use the mapped app's native library assets

#### Scenario: Mixed custom and official artwork

- **WHEN** the source shortcut has custom artwork for only some image types
- **THEN** custom artwork SHALL take priority independently for each image type
- **AND** other image types SHALL retain the mapped game's official artwork

#### Scenario: Mapping and plugin lifecycle

- **WHEN** mappings hydrate or change
- **THEN** mapped Store assets and native details SHALL be requested without requiring an App Details visit
- **WHEN** a mapping is removed or the plugin unloads
- **THEN** affected artwork resolution SHALL return to Steam's normal behavior
- **AND** unmapped games SHALL retain Steam's normal artwork resolution

### Requirement: Preserve shortcut custom artwork in mapped native views

The system SHALL use a mapped shortcut's custom Steam artwork for native mapped views while retaining the mapped Steam app as the content identity.

An explicitly official-artwork-marked mapped overview SHALL bypass the custom-artwork mapping fallback and use the mapped game's normal Steam assets.

#### Scenario: Mapped shortcut has custom artwork

- **WHEN** a mapped non-owned shortcut has a custom artwork timestamp and Steam resolves a custom vertical, landscape, hero, or logo URL
- **THEN** the system SHALL resolve that custom URL from the source shortcut overview
- **AND** native mapped content and navigation SHALL continue using the mapped Steam app ID

#### Scenario: Mapped shortcut has no custom artwork

- **WHEN** the source shortcut has no custom artwork
- **THEN** the system SHALL use Steam's original asset resolution unchanged

#### Scenario: Normal Steam app or unmapped app

- **WHEN** Steam resolves custom artwork for an owned Steam app or an unmapped app
- **THEN** the system SHALL invoke Steam's original custom-image helper unchanged

#### Scenario: Plugin teardown

- **WHEN** the plugin unloads after installing custom-image helper wrappers
- **THEN** it SHALL restore each original Steam helper
