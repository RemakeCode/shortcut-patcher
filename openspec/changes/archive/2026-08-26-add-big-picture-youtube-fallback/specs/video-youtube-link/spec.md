## MODIFIED Requirements

### Requirement: Shortcut Community video plays in an inline modal

The system SHALL show a Steam modal containing `https://www.youtube-nocookie.com/embed/{strVideoID}` when a
native video card is activated from mapped shortcut Community content. The system SHALL additionally show that
modal for Community content belonging to a Steam title classified as a game when the user has enabled the Big
Picture YouTube fallback and the client is in Big Picture mode.

#### Scenario: Video ID is present

- **WHEN** an eligible native Community video has a non-empty `strVideoID`
- **THEN** the system SHALL use an embedded player with an origin referrer policy

#### Scenario: Enabled Big Picture fallback handles a Steam game video

- **WHEN** the user has enabled the Big Picture YouTube fallback
- **AND** a native Community video with a non-empty `strVideoID` is activated for a Steam title classified as
  a game in Big Picture mode
- **THEN** the system SHALL use the embedded player with an origin referrer policy

#### Scenario: Player modal closes

- **WHEN** the user closes the player modal
- **THEN** the system SHALL blank and remove the embedded player
- **AND** the player frame SHALL fill the modal-managed width while retaining a responsive 16:9 layout

#### Scenario: Video ID is absent

- **WHEN** `strVideoID` is unavailable or empty
- **THEN** Steam's original `PlayVideo` behavior SHALL run

#### Scenario: Fallback is disabled or outside Big Picture

- **WHEN** a Community video for a Steam title classified as a game is activated while the Big Picture YouTube
  fallback is disabled or the client is not in Big Picture mode
- **THEN** Steam's original video behavior SHALL run

### Requirement: Persist and expose the Big Picture YouTube fallback setting

The system SHALL persist a `Use fallback YouTube player in Big Picture` setting, defaulting to disabled, and
SHALL expose it in the plugin's settings panel with a description that identifies it as a Community-video
fallback.

#### Scenario: New or legacy state is loaded

- **WHEN** settings are loaded without a stored Big Picture YouTube fallback value
- **THEN** the setting SHALL be treated as disabled

#### Scenario: User changes the setting

- **WHEN** the user enables or disables the setting in the plugin's settings panel
- **THEN** the changed value SHALL be persisted
- **AND** the current client session SHALL apply the changed behavior without requiring a plugin restart
