## MODIFIED Requirements

### Requirement: Adapt the complete native tabs tree only for mapped shortcuts

The system SHALL recursively supply mapped details, overview, app ID, and section gates to Steam's
native App Details tabs tree only while a mapped shortcut page is being rendered.

#### Scenario: Native Activity, Community, Game Info, and Your Stuff tabs

- **WHEN** a mapped shortcut App Details page renders `WhatsNew`, `Community`, `GameInfo`, or `YourStuff`
- **THEN** the plugin SHALL retain Steam's native tab objects and content components
- **AND** it SHALL supply the mapped props appropriate to each tab

#### Scenario: Shortcut route and launch identity

- **WHEN** mapped native tab content is rendered
- **THEN** the App Details route and Play action SHALL continue to use the shortcut app ID

#### Scenario: Unmapped shortcut

- **WHEN** the shortcut has no usable mapped Steam app
- **THEN** the plugin SHALL preserve the complete original Tabs component unchanged

#### Scenario: Ordinary Steam game

- **WHEN** the current App Details page is for a normal Steam app
- **THEN** the plugin SHALL preserve all Steam-provided tab content unchanged
