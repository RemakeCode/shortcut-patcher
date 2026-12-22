# shortcut-mapping-search Specification

## Purpose

Define how users discover a Steam application and create, update, or remove a shortcut mapping
through the plugin's QAM panel.

## Requirements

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
- **AND** it SHALL present the transient controls in a consistent card separated from the shortcut
  dropdown

### Requirement: Search Steam's application catalog

The system SHALL search Steam's public application catalog by name without requiring the user to
discover an AppID separately.

#### Scenario: Automatic search is pending

- **WHEN** a selected shortcut produces an eligible search query
- **THEN** the panel SHALL debounce the request
- **AND** it SHALL expose a bounded loading state

#### Scenario: Search returns applications

- **WHEN** Steam returns valid matching applications
- **THEN** the panel SHALL display no more than ten focusable results
- **AND** every result SHALL show its application name and AppID
- **AND** it SHALL show the Steam icon or a compact fallback

#### Scenario: Automatic results are not suitable

- **WHEN** the user activates **Search another name**
- **THEN** the panel SHALL reveal a text field for an alternate application-name query
- **AND** edits to that field SHALL drive the same debounced search flow

#### Scenario: Search returns no valid applications

- **WHEN** no valid results remain after response validation
- **THEN** the panel SHALL expose an empty state
- **AND** it SHALL reveal the alternate-name search field

#### Scenario: Search fails

- **WHEN** the Steam search request fails
- **THEN** the panel SHALL expose a retryable error state
- **AND** it SHALL leave the current and proposed mappings unchanged

#### Scenario: Search query changes before completion

- **WHEN** a newer eligible query replaces an in-flight query
- **THEN** the superseded request SHALL be cancelled or ignored
- **AND** its response SHALL NOT replace results for the newer query

### Requirement: Validate external search results

The system SHALL treat Steam application search responses as untrusted external data.

#### Scenario: Search result is valid

- **WHEN** a result contains a positive unsigned 32-bit decimal AppID and a non-empty name
- **THEN** the result SHALL be eligible for selection

#### Scenario: Search result is malformed

- **WHEN** a result has an invalid AppID, an empty name, or an unsupported shape
- **THEN** the system SHALL omit it from the selectable results
- **AND** it SHALL NOT write any part of that result to the mapping store

#### Scenario: Search response contains duplicate applications

- **WHEN** multiple valid results contain the same AppID
- **THEN** the panel SHALL expose that AppID only once

### Requirement: Review and save a selected Steam application

The system SHALL require selection of a Steam search result and explicit confirmation before
changing a shortcut mapping.

#### Scenario: Search result is selected

- **WHEN** the user selects a valid Steam application result
- **THEN** the panel SHALL display a read-only summary containing the Steam application name and
  AppID
- **AND** it SHALL keep the Steam application name on one marquee-enabled line
- **AND** it SHALL enable the save action when the proposed mapping differs from the current mapping

#### Scenario: Proposed mapping is saved

- **WHEN** the user activates the enabled save action
- **THEN** the system SHALL pass the selected shortcut AppID and Steam result AppID to the mapping
  store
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

### Requirement: Exclude raw AppID entry from the normal flow

The system SHALL derive new mapped AppIDs from selected Steam search results.

#### Scenario: Mapping form is shown

- **WHEN** the user enters the mapping flow
- **THEN** the panel SHALL NOT require or display the existing raw numeric AppID field
- **AND** it SHALL provide alternate-name search when automatic matching is insufficient
