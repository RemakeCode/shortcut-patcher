## ADDED Requirements

### Requirement: Shortcut native videos use an inline YouTube fallback

The system SHALL override native Community video activation only while shortcut replacement content is mounted.

#### Scenario: Shortcut video is activated

- **WHEN** the native video component provides a `strVideoID`
- **THEN** the shortcut Community wrapper SHALL show an in-Steam modal containing the corresponding `youtube-nocookie.com` embedded player

#### Scenario: Shortcut wrapper unmounts

- **WHEN** the final shortcut Community wrapper unmounts
- **THEN** Steam's original video method SHALL be restored

#### Scenario: Normal Steam app is viewed

- **WHEN** a video activation occurs outside the marked shortcut Community wrapper
- **THEN** the plugin SHALL NOT alter ordinary Steam Community video behavior
