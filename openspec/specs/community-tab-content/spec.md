# community-tab-content Specification

## Purpose

Define the shortcut Community tab replacement, including guarded discovery of Steam's native App Details Community renderer, native feed ownership, and contained fallback behavior.

## Requirements

### Requirement: Render Steam's native Community section for mapped shortcuts

The system SHALL render Steam's native App Details Community section when a shortcut has a valid mapped Steam app ID and the native component can be resolved safely.

#### Scenario: Valid mapping renders native content

- **WHEN** Steam displays the Community tab for a shortcut with a valid mapped Steam app ID
- **AND** the native Community section is available
- **THEN** the system SHALL render the native section with the mapped Steam app ID as its `appid` prop
- **AND** it SHALL NOT pass the shortcut app ID as the Community app ID

#### Scenario: Mapping changes

- **WHEN** the mapped Steam app ID changes while the replacement content remains mounted
- **THEN** the native section SHALL be rendered for the new mapped app ID
- **AND** stale loader state for the previous app SHALL NOT remain visible

### Requirement: Resolve the native Community section without volatile identifiers

The system SHALL discover Steam's native Community section through guarded behavioral module inspection without hardcoding a webpack module ID or minified export key.

#### Scenario: Expected native module is available

- **WHEN** an exported Steam component has callable `PlayVideo` and `PauseVideo` prototype methods
- **AND** its module contains one unambiguous sibling component export
- **THEN** the system SHALL use that sibling as the native Community section

#### Scenario: Component candidates are inspected

- **WHEN** the system evaluates Steam module exports
- **THEN** it SHALL NOT invoke candidate React components during discovery

#### Scenario: Resolution is missing or ambiguous

- **WHEN** the expected module cannot be found or has an ambiguous sibling shape
- **THEN** the native section SHALL be considered unavailable
- **AND** the system SHALL emit at most one prefixed warning for that resolution failure

### Requirement: Steam owns Community feed behavior

The system SHALL delegate Community feed loading, vote state, responsive layout, pagination, content filtering, focus behavior, item interactions, and published-file details to Steam's native component.

#### Scenario: Native section is rendered

- **WHEN** the native Community section is visible
- **THEN** Steam SHALL control loading placeholders, responsive rows, lazy pagination, cards, and empty/error presentation
- **AND** the plugin SHALL NOT issue a parallel `library/appcommunityfeed` request

#### Scenario: Native controls are available

- **WHEN** Steam presents voting, reporting, awards, content preferences, navigation, download, or media controls
- **THEN** the plugin SHALL neither duplicate nor suppress those controls except for the shortcut-scoped YouTube playback fallback

#### Scenario: Published-file details are opened

- **WHEN** a user activates a native artwork, screenshot, guide, or other published-file card
- **THEN** Steam's native modal SHALL own published-file details
- **AND** its CommunityStore-backed comment thread SHALL own comments, pagination, author names, and avatars

### Requirement: Preserve original shortcut Community fallback

The system SHALL preserve Steam's original shortcut Community content when no valid mapping exists or the mapped native Community section cannot be resolved.

#### Scenario: No mapping configured

- **WHEN** no mapping exists for the current shortcut app ID
- **THEN** the Community tab SHALL render Steam's original shortcut Community content unchanged

#### Scenario: Mapping is invalid

- **WHEN** the stored mapping is empty, non-numeric, non-positive, or outside the supported Steam app ID range
- **THEN** the Community tab SHALL render Steam's original shortcut Community content unchanged

#### Scenario: Native component is unavailable

- **WHEN** a valid mapping exists but native component resolution fails
- **THEN** the Community tab SHALL render Steam's original shortcut Community content unchanged
- **AND** it SHALL NOT start a custom Community feed request

#### Scenario: Native component owns a failed or empty request

- **WHEN** native rendering has started and Steam encounters an empty or failed feed request
- **THEN** Steam's own empty or failure presentation SHALL remain authoritative
- **AND** the plugin SHALL NOT replace the native section with the original shortcut content after native rendering starts

### Requirement: Shortcut Community videos play YouTube inline

The system SHALL replace the native embedded-player action for mapped shortcut Community content. It SHALL
also replace that action for Community content belonging to a Steam title classified as a game only when the
user has enabled the Big Picture YouTube fallback and the client is in Big Picture mode.

#### Scenario: Shortcut video is activated

- **WHEN** a native Community video has a non-empty `strVideoID`
- **AND** it is activated while mapped shortcut Community content is mounted
- **THEN** the system SHALL show an in-Steam modal containing `https://www.youtube-nocookie.com/embed/{strVideoID}` with an origin referrer policy

#### Scenario: Enabled Big Picture Steam game video is activated

- **WHEN** the user has enabled the Big Picture YouTube fallback
- **AND** a native Community video has a non-empty `strVideoID`
- **AND** it is activated from Community content for a Steam title classified as a game in Big Picture mode
- **THEN** the system SHALL show the in-Steam modal with an origin referrer policy

#### Scenario: Player modal closes

- **WHEN** a fallback video player modal closes
- **THEN** the embedded player SHALL be blanked and removed from the document
- **AND** it SHALL fill the modal-managed width while retaining a responsive 16:9 layout

#### Scenario: Video lacks an ID

- **WHEN** the video component has no usable `strVideoID`
- **THEN** Steam's original `PlayVideo` method SHALL run

#### Scenario: Patch is no longer used

- **WHEN** the final Community view using the fallback unmounts
- **THEN** Steam's original `PlayVideo` descriptor SHALL be restored

#### Scenario: Normal Steam app video is activated

- **WHEN** a Community video for a Steam title classified as a game is activated while the setting is disabled
  or the client is not in Big Picture mode
- **THEN** ordinary Steam-game Community videos SHALL retain Steam's original behavior

### Requirement: Extensible replacement tab registry

The system SHALL keep tab replacement registrations separate from the Steam Tabs patch implementation.

#### Scenario: Community tab is registered

- **WHEN** the Steam Tabs patch receives a tab with `id === "Community"`
- **THEN** `tabContentRegistry` SHALL provide the Community replacement wrapper

#### Scenario: Additional replacement tabs are added

- **WHEN** another tab replacement is implemented
- **THEN** it SHALL be registered without changing the Steam Tabs patch control flow
