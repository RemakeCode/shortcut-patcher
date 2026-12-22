# preserved-home-visibility Specification

## Purpose

Keep explicitly preserved games available in the Steam library while excluding their preserved Steam entries from Home's Recent Games presentation.

## Requirements

### Requirement: Exclude explicitly preserved Steam entries by default

The system SHALL exclude a Steam AppID from Home's Recent Games if any mapping for it has `saveToSteam === true`. Exclusion SHALL require no extra setting and SHALL apply regardless of Steam ownership, subscription, installation status, or source shortcut presence. Users SHALL remain responsible for preservation and related plugin settings when acquiring the game through Steam. The system SHALL NOT clear those settings automatically.

#### Scenario: Preserved game appears in Steam's Home candidates

- **WHEN** Home includes a Steam AppID with an explicitly preserved mapping
- **THEN** that Steam entry SHALL be excluded from the displayed Recent Games

#### Scenario: User owns a preserved game through Steam

- **WHEN** the account owns or gains access to the preserved Steam AppID while `saveToSteam` remains true
- **THEN** the same exclusion SHALL continue until the user removes preservation
- **AND** ownership SHALL NOT trigger configuration cleanup or an exception to the filter

#### Scenario: Source shortcut returns

- **WHEN** a preserved mapping's original shortcut is present again
- **THEN** the preserved Steam AppID SHALL remain excluded
- **AND** the source shortcut SHALL NOT be excluded merely because it maps to that Steam AppID

#### Scenario: Ordinary games and active mappings

- **WHEN** a Home candidate has no mapping explicitly preserving its AppID
- **THEN** this feature SHALL retain that candidate, including ordinary Steam games and active shortcuts

### Requirement: Keep Home foreground and background consistent

The system SHALL apply the same exclusion policy to Recent Games cards and the associated background games input. It SHALL retain native rendering and navigation for the remaining games, preserve their relative order, and SHALL NOT refill the list after exclusion.

#### Scenario: Preserved entries are removed from a capped list

- **WHEN** Steam supplies its capped Home list containing preserved entries
- **THEN** the cards and background games input SHALL exclude those AppIDs
- **AND** the remaining games SHALL retain their original relative order
- **AND** the result SHALL be allowed to contain fewer than Steam's normal maximum number of cards

#### Scenario: Every candidate is preserved

- **WHEN** filtering removes every Recent Games candidate
- **THEN** Home SHALL remain usable with no preserved Recent Games cards or associated game background selection
- **AND** library navigation SHALL remain accessible

#### Scenario: Focused or running game is preserved

- **WHEN** an entry is excluded while focused or running
- **THEN** Home navigation SHALL remain usable without a stale selection of the excluded card
- **AND** this feature SHALL NOT interrupt the game or alter launch and resume behavior outside this row

### Requirement: Limit exclusion to the Home presentation

The system SHALL NOT mutate global app overviews, collections, timestamps, manifests, or Steam hidden/private flags to implement this exclusion. Library visibility, App Details access, and existing mapped or preserved integrations SHALL retain their existing behavior. Exclusion from Recent Games SHALL NOT suppress playtime data on other native library surfaces.

#### Scenario: Preserved entry is opened from the library

- **WHEN** a preserved game has been excluded from Home
- **THEN** its existing library entry SHALL remain available under the user's normal library visibility rules
- **AND** opening its App Details SHALL retain existing playtime and achievement behavior

#### Scenario: Home filtering runs repeatedly

- **WHEN** Home renders or its candidate list updates
- **THEN** filtering SHALL leave source arrays, overview timestamps, global collections, and managed manifests unchanged

### Requirement: Respond to preservation changes

The system SHALL update Home exclusion when the mapping state changes without requiring a Steam restart. An AppID SHALL stop being excluded once no mapping for it remains explicitly preserved; Steam's own candidate selection SHALL still determine whether it appears.

#### Scenario: Preservation is enabled while Home is open

- **WHEN** a mapping becomes explicitly preserved
- **THEN** its Steam AppID SHALL be removed from both Home inputs on the resulting update

#### Scenario: Preservation is removed

- **WHEN** the last preserved mapping for an AppID is unpreserved or deleted
- **THEN** the AppID SHALL cease to be excluded from both Home inputs
- **AND** it SHALL appear only if Steam supplies it as a candidate

#### Scenario: Duplicate mappings share an AppID

- **WHEN** one preserved mapping is removed but another preserved mapping still targets the same AppID
- **THEN** that AppID SHALL remain excluded

### Requirement: Restore native behavior and tolerate unsupported Steam structure

The system SHALL remove its Home patch and subscriptions on unload and avoid duplicate filtering after reload. If it cannot safely identify the required Home inputs, it SHALL pass through Steam's original presentation and emit a bounded diagnostic instead of partially filtering or breaking Home.

#### Scenario: Plugin unloads and reloads

- **WHEN** the plugin unloads
- **THEN** its Home filtering and subscriptions SHALL be removed and native Home presentation restored
- **WHEN** the plugin subsequently loads
- **THEN** Home filtering SHALL be installed once

#### Scenario: Steam changes the expected Home structure

- **WHEN** the expected Recent Games and associated background input structure cannot be validated
- **THEN** the original Home output SHALL pass through unchanged
- **AND** the plugin SHALL report the unsupported structure without logging on every render
