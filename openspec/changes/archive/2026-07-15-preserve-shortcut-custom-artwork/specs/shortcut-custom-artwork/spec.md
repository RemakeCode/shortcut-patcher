## ADDED Requirements

### Requirement: Preserve shortcut custom artwork in mapped native views

The system SHALL use a mapped shortcut's custom Steam artwork for native mapped views while retaining the mapped Steam app as the content identity.

An explicitly official-artwork-marked mapped overview SHALL bypass the custom-artwork mapping
fallback and use the mapped game's normal Steam assets.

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
