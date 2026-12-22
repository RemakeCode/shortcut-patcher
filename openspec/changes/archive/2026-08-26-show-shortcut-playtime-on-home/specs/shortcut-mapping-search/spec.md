## MODIFIED Requirements

### Requirement: Select a shortcut to map

The system SHALL begin the mapping flow from a shortcut selected in the plugin's QAM panel.

#### Scenario: Mapping panel lists shortcuts

- **WHEN** the user opens the plugin's QAM panel
- **THEN** a `Dropdown` SHALL list Steam's current shortcuts using their display names

#### Scenario: Shortcut is selected

- **WHEN** the user selects a shortcut
- **THEN** the panel SHALL retain that shortcut as the source of the proposed mapping
- **AND** it SHALL start a Steam application search using the shortcut's display name

#### Scenario: Mapping flow is active

- **WHEN** the user is searching or reviewing a proposed mapping
- **THEN** the panel SHALL hide the unrelated Sentinel and shortcut playtime settings
- **AND** it SHALL keep existing mappings and their removal controls available
- **AND** it SHALL present the transient controls in a consistent card separated from the shortcut dropdown

### Requirement: Review and save a selected Steam application

The system SHALL require selection of a Steam search result and explicit confirmation before changing a shortcut mapping.

#### Scenario: Search result is selected

- **WHEN** the user selects a valid Steam application result
- **THEN** the panel SHALL display a read-only summary containing the Steam application name and AppID
- **AND** it SHALL keep the Steam application name on one marquee-enabled line
- **AND** it SHALL enable the save action when the proposed mapping differs from the current mapping

#### Scenario: Proposed mapping is saved

- **WHEN** the user activates the enabled save action
- **THEN** the system SHALL pass the selected shortcut AppID and Steam result AppID to the mapping store
- **AND** it SHALL NOT persist the result name, icon, or search query

#### Scenario: User leaves without saving

- **WHEN** the user changes the shortcut, backs out, or closes the panel before saving
- **THEN** the existing mapping SHALL remain unchanged
- **AND** the transient search and review state SHALL be discarded before the next panel opening

#### Scenario: User cancels the mapping flow

- **WHEN** the user activates **Cancel mapping**
- **THEN** the panel SHALL discard the proposed mapping
- **AND** it SHALL leave the existing mapping unchanged
- **AND** it SHALL restore the Sentinel and shortcut playtime settings

#### Scenario: Existing mapping is removed

- **WHEN** the user activates the removal action for an existing mapping
- **THEN** the mapping store SHALL remove that shortcut mapping
- **AND** the removal action SHALL be reachable and activatable with gamepad focus navigation
