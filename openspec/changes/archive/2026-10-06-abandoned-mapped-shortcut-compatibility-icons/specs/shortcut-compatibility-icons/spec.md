# Spec Delta

## Purpose

Show Steam's native controller and reviewed hardware compatibility information on mapped shortcut homepage tiles while preserving shortcut behavior.

## ADDED Requirements

### Requirement: Persist a separate compatibility icons setting

The system SHALL expose “Show compatibility icons on mapped shortcuts” independently of shortcut playtime. It SHALL default to enabled for new installs, preserve explicit false values across restarts, and reject invalid setting types.

#### Scenario: Start a new installation

- **WHEN** the plugin starts without a persisted state file
- **THEN** compatibility icons SHALL default to enabled

#### Scenario: Disable and restart

- **WHEN** the user disables compatibility icons and restarts the plugin
- **THEN** the setting SHALL remain disabled

### Requirement: Render native mapped shortcut homepage badges

When enabled, the system SHALL show Steam's native controller support and hardware compatibility badges on mapped shortcut homepage tiles using the mapped game's Steam metadata. Hardware display and controller selection SHALL follow the native Steam UI context. Unknown review status SHALL remain unknown; a selected Proton version SHALL NOT be treated as a reviewed rating.

#### Scenario: Hover a mapped shortcut

- **WHEN** the user hovers or focuses a mapped shortcut on the homepage and Steam metadata is available
- **THEN** the native overlay SHALL display the mapped game's appropriate controller/keyboard icon and SteamOS or Deck compatibility badge

#### Scenario: Metadata or native renderer is unavailable

- **WHEN** required metadata or native components cannot be loaded
- **THEN** the shortcut tile SHALL retain ordinary Steam behavior without a fabricated rating or duplicate overlay

### Requirement: Preserve shortcut behavior and react to lifecycle changes

The system SHALL preserve the shortcut's AppID, launch and navigation handlers, artwork, and playtime. It SHALL NOT mutate Steam's global overview to impersonate the mapped game. Setting changes, remapping, mapping removal, and plugin unload SHALL remove or refresh badges without stale results. Unmapped shortcuts and owned games SHALL retain native behavior.

#### Scenario: Select a decorated tile

- **WHEN** the user selects a mapped shortcut tile with badges
- **THEN** Steam SHALL open the shortcut's original app page and retain its original launch behavior

#### Scenario: Disable or remove a mapping while metadata is loading

- **WHEN** the setting is disabled or the mapping is removed or changed before a request finishes
- **THEN** obsolete metadata SHALL NOT display on the tile

#### Scenario: Unload the plugin

- **WHEN** the plugin unloads
- **THEN** badges and patch subscriptions SHALL be removed and Steam's original renderer SHALL be restored
