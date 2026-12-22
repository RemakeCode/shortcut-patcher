## MODIFIED Requirements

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
