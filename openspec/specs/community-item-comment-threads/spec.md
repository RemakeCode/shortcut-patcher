# community-item-comment-threads Specification

## Purpose

Define how the plugin delegates published-file details and comments from mapped Community content to Steam's native Community renderer and comment thread.

## Requirements

### Requirement: Native Community items use Steam published-file comments

The system SHALL delegate published-file details and comments opened from mapped Community content to Steam's native Community renderer.

#### Scenario: Published-file card is activated

- **WHEN** the user activates a native Community artwork, screenshot, guide, or other published-file card
- **THEN** Steam's native published-file modal SHALL display the item details
- **AND** Steam's CommunityStore-backed comment thread SHALL display the item's comments

#### Scenario: Comment authors are rendered

- **WHEN** the native comment thread contains comments
- **THEN** Steam's native persona integration SHALL own author names and avatars
- **AND** the plugin SHALL NOT make parallel profile or FriendStore warm-up requests

#### Scenario: More comments are available

- **WHEN** the native thread has additional comment history
- **THEN** Steam's native comment component SHALL own older-comment pagination

#### Scenario: Native actions are permitted

- **WHEN** Steam permits comment posting, voting, awards, deletion, reporting, or subscription actions
- **THEN** the plugin SHALL neither add to nor suppress those native actions

### Requirement: Avoid a parallel plugin details path

The system SHALL NOT maintain a separate plugin-owned published-file details or comments implementation alongside the native Community renderer.

#### Scenario: Native Community section is rendered

- **WHEN** mapped Community content is delegated to Steam's native section
- **THEN** the plugin SHALL NOT open a custom published-file modal
- **AND** it SHALL NOT issue direct comment or profile requests
