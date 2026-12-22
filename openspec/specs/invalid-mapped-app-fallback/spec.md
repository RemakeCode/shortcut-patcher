# Invalid mapped app fallback

## Purpose

Ensure shortcut tabs return safely to their original content when a configured Steam app mapping
cannot be resolved.

## Requirements

### Requirement: Invalid mapped app IDs fall back safely

The system SHALL render a shortcut tab's original content when its mapped Steam AppID cannot be
resolved to matching Steam app details within a bounded request time.

#### Scenario: Non-numeric mapping

- **WHEN** a mapping is not a valid positive numeric Steam AppID
- **THEN** Community, Your Stuff, and Game Info SHALL render their original shortcut content

#### Scenario: Numeric nonexistent mapping

- **WHEN** a syntactically valid mapped AppID does not resolve to matching Steam app details
- **THEN** Community, Your Stuff, and Game Info SHALL render their original shortcut content
- **AND** Your Stuff SHALL not remain in a loading state indefinitely

#### Scenario: Valid mapped app

- **WHEN** mapped app details resolve with the requested AppID
- **THEN** each tab SHALL continue with its native mapped rendering behavior
