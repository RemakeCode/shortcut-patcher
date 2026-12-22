## MODIFIED Requirements

### Requirement: Replace registered Steam tab content

The system SHALL replace only registered tab `content` props in Steam's App Details Tabs component for shortcut apps and SHALL provide each replacement with the original Steam content.

#### Scenario: Game Info tab content is replaced for shortcut

- **WHEN** Steam renders App Details tabs for a shortcut app
- **AND** the tab array contains a tab with `id === "GameInfo"`
- **THEN** the system SHALL render the registered Game Info replacement
- **AND** it SHALL provide the shortcut app ID and original `tab.content`

#### Scenario: Community replacement remains registered

- **WHEN** the tab array contains a tab with `id === "Community"`
- **THEN** the system SHALL continue to render the registered Community replacement

#### Scenario: Ordinary Steam app renders

- **WHEN** the App Details route belongs to an ordinary Steam app
- **THEN** all original tab objects and content SHALL pass through unchanged
