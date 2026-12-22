## ADDED Requirements

### Requirement: Shortcut Community video plays in an inline modal

The system SHALL show a Steam modal containing `https://www.youtube-nocookie.com/embed/{strVideoID}` when a native video card is activated from shortcut Community content.

#### Scenario: Video ID is present

- **WHEN** the native Community video has a non-empty `strVideoID`
- **THEN** the system SHALL use an embedded player with an origin referrer policy

#### Scenario: Player modal closes

- **WHEN** the user closes the player modal
- **THEN** the system SHALL blank and remove the embedded player
- **AND** the player frame SHALL fill the modal-managed width while retaining a responsive 16:9 layout

#### Scenario: Video ID is absent

- **WHEN** `strVideoID` is unavailable or empty
- **THEN** Steam's original `PlayVideo` behavior SHALL run
