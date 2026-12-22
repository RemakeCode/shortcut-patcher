# preserved-entry-presentation Specification

## Purpose

Defines when Steam library entries preserved after their source shortcuts disappear may receive plugin playtime and achievement presentation, while retaining data Steam has already populated natively.

## Requirements

### Requirement: Scope mapped presentation to an active shortcut or an explicitly preserved entry

The system SHALL allow the existing mapped shortcut integrations to continue for an active, valid mapped shortcut. It SHALL also allow preserved-entry playtime and achievement integrations for a mapping explicitly marked `saveToSteam`. A source shortcut returning later, Steam ownership, and Steam subscription SHALL NOT disable this explicit preservation opt-in.

#### Scenario: Active mapped shortcut remains eligible
- **WHEN** a valid source shortcut overview is present and has a valid mapping
- **THEN** the existing mapped shortcut integrations SHALL retain their current eligibility and behavior

#### Scenario: Mapping is explicitly preserved
- **WHEN** a valid mapping for the Steam AppID has `saveToSteam` set to true
- **THEN** the preserved entry SHALL be eligible for plugin playtime and achievement presentation

#### Scenario: Preserved mapping also belongs to the Steam account
- **WHEN** an explicitly preserved mapping belongs to an app the current account owns or can access
- **THEN** the preserved entry SHALL remain eligible for fallback presentation where Steam has no native value
- **AND** populated native values SHALL remain authoritative

#### Scenario: Ordinary Steam app has no preserved mapping
- **WHEN** a Steam app has no mapping marked `saveToSteam`
- **THEN** the preserved-entry branch SHALL NOT inject plugin presentation data

#### Scenario: Original shortcut returns after preservation
- **WHEN** `saveToSteam` remains true and the original shortcut overview returns
- **THEN** the preserved-entry branch SHALL remain eligible until the user unpreserves the mapping

#### Scenario: Preservation is disabled
- **WHEN** `saveToSteam` is false
- **THEN** the preserved-entry branch SHALL be inactive

#### Scenario: Mapped app details are unresolved
- **WHEN** an integration requires mapped app details and they have not loaded for the selected AppID
- **THEN** that integration SHALL wait for matching details before injecting presentation data

#### Scenario: Steam has authoritative native data
- **WHEN** Steam supplies positive playtime or populated personal achievement data for the mapped app
- **THEN** the system SHALL preserve Steam's native values and state
- **AND** it SHALL NOT replace them with preserved mapping data

#### Scenario: Eligibility changes after data loads
- **WHEN** preservation is disabled or the plugin unloads while preserved data is installed
- **THEN** the system SHALL remove only the plugin-owned presentation state
- **AND** it SHALL retain newer values supplied by Steam
