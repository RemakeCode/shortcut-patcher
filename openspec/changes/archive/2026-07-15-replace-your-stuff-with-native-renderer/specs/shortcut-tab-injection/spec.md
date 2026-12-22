## MODIFIED Requirements

### Requirement: Replace registered tab content only for shortcuts

The system SHALL replace only explicitly registered App Details tab content, and only for shortcut app IDs while the Tabs component is being rendered.

#### Scenario: Registered tab for a shortcut

- **WHEN** a rendered App Details tab has an ID registered by the plugin
- **AND** the current app ID is a shortcut
- **THEN** the plugin SHALL replace that tab's content with the registered component
- **AND** it SHALL pass the shortcut app ID and the original Steam tab content to that component

#### Scenario: Registered Community, Game Info, or Your Stuff tab

- **WHEN** a shortcut App Details page renders `Community`, `GameInfo`, or `YourStuff`
- **THEN** the corresponding registered replacement MAY render mapped Steam content
- **AND** the replacement SHALL preserve the original content as its contained fallback

#### Scenario: Unregistered tab

- **WHEN** a rendered tab is not registered by the plugin
- **THEN** the plugin SHALL preserve that tab's original content

#### Scenario: Ordinary Steam game

- **WHEN** the current App Details page is for a normal Steam app
- **THEN** the plugin SHALL preserve all Steam-provided tab content unchanged
