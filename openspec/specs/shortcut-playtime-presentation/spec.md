# shortcut-playtime-presentation Specification

## Purpose

TBD

## Requirements

### Requirement: Gate shortcut playtime presentation behind a persisted opt-in

The system SHALL project shortcut-owned Steam playtime only when the global `Show Shortcut Playtime` setting is enabled. The setting SHALL be persisted with plugin settings and SHALL default to disabled when absent.

#### Scenario: Setting is disabled

- **WHEN** `Show Shortcut Playtime` is absent or disabled
- **THEN** the system SHALL NOT request shortcut playtime for presentation
- **AND** it SHALL NOT alter any live shortcut overview playtime field
- **AND** existing mapped-overview behavior SHALL remain unchanged

#### Scenario: Setting is enabled

- **WHEN** the user enables `Show Shortcut Playtime`
- **THEN** the system SHALL persist the enabled value through the existing settings service
- **AND** it SHALL reconcile every shortcut currently exposed by Steam's live app store

#### Scenario: Setting update fails

- **WHEN** the backend rejects or cannot persist a setting update
- **THEN** the frontend SHALL retain the last successfully hydrated setting value
- **AND** projection behavior SHALL continue to follow that retained value

### Requirement: Source one playtime snapshot from each shortcut

The system SHALL request Steam's native playtime with the shortcut AppID and SHALL not require or use a mapped Steam AppID as the playtime source.

#### Scenario: Unmapped shortcut has playtime

- **WHEN** an unmapped shortcut reports valid positive lifetime playtime from `SteamClient.Apps.GetPlaytime(shortcutAppId)`
- **THEN** the shortcut SHALL be eligible for projection on native surfaces that consume its live overview

#### Scenario: Mapped shortcut has playtime

- **WHEN** a shortcut also has a Shortcut Patcher mapping
- **THEN** the system SHALL still request playtime with the shortcut AppID
- **AND** the mapping SHALL not change the source or values of the shortcut snapshot

#### Scenario: Several surfaces need the same shortcut playtime

- **WHEN** Home, mapped App Details `Your Stuff`, and the mapped full Achievements route consume overview data for the same shortcut during one reconciliation generation
- **THEN** the system SHALL source all of them from the same validated shortcut snapshot
- **AND** it SHALL NOT issue a separate playtime request for each presentation surface

#### Scenario: Shortcut playtime is unavailable

- **WHEN** the playtime request fails or returns missing, negative, or non-finite minute values
- **THEN** the live shortcut overview SHALL remain unchanged
- **AND** mapped synthetic overviews SHALL retain their existing behavior

#### Scenario: Shortcut has never been played

- **WHEN** the shortcut reports zero lifetime playtime
- **THEN** the system SHALL leave its native overview unchanged
- **AND** it SHALL not create a shortcut playtime presentation snapshot

### Requirement: Supply consistent shortcut playtime to every relevant overview

The system SHALL supply both validated shortcut-owned minute values to the live shortcut overview and to each plugin-created mapped overview that presents the shortcut while the setting is enabled.

#### Scenario: Home consumes the live shortcut overview

- **WHEN** a shortcut has a valid presentation snapshot and its live overview has no positive playtime
- **THEN** the overview SHALL expose the snapshot's lifetime and last-two-weeks values
- **AND** Steam Home SHALL use its existing native presentation

#### Scenario: App Details renders mapped Your Stuff

- **WHEN** the plugin constructs a mapped overview for the shortcut's App Details `Your Stuff` tab
- **THEN** that overview SHALL expose both values from the shortcut snapshot
- **AND** it SHALL NOT expose mapped-game playtime as shortcut playtime

#### Scenario: Full Achievements route renders the mapped shortcut

- **WHEN** the plugin constructs the mapped overview registered for the full Achievements route
- **THEN** that overview SHALL expose both values from the same shortcut snapshot
- **AND** it SHALL NOT combine mapped-game lifetime playtime with shortcut recent playtime

#### Scenario: No valid shortcut snapshot is available

- **WHEN** a mapped synthetic overview is constructed without a valid shortcut snapshot
- **THEN** its playtime fields SHALL retain the plugin's existing mapped-overview behavior

#### Scenario: Home is already mounted

- **WHEN** the system projects shortcut playtime onto a live overview used by a mounted Home card
- **THEN** it SHALL notify Steam by reinserting that same overview through the native app map

#### Scenario: Shortcut playtime arrives after Home mounts

- **WHEN** Steam constructed a Home card before the shortcut playtime snapshot became available
- **THEN** the system SHALL project the snapshot onto the live overview before notifying playtime subscribers
- **AND** the Home Recent Games section SHALL subscribe to shortcut playtime revisions and render the updated native presentation without requiring selection changes or App Details navigation
- **AND** this refresh SHALL work when no preserved mappings exist or their excluded AppID set remains unchanged
- **AND** it SHALL NOT force Home navigation, poll, or persist a shortcut playtime cache

### Requirement: Defer independent playtime display to Steam

The system SHALL pass both shortcut-owned minute values unchanged and SHALL rely on each native Steam component to determine which metrics to display.

#### Scenario: Shortcut has total and recent playtime

- **WHEN** lifetime and last-two-weeks playtime are both positive
- **THEN** each native surface SHALL be allowed to display every metric it normally supports

#### Scenario: Shortcut has only lifetime playtime

- **WHEN** lifetime playtime is positive and last-two-weeks playtime is zero
- **THEN** the system SHALL preserve the zero recent value
- **AND** native Achievements SHALL be allowed to display `PLAY TIME` while omitting `LAST 2 WEEKS`

#### Scenario: Steam formats playtime

- **WHEN** Steam displays projected shortcut playtime
- **THEN** the system SHALL use Steam's native localized labels and duration formatter
- **AND** it SHALL NOT add relative last-played text or a custom playtime label

### Requirement: Preserve shortcut identity and recent ordering

The system SHALL limit a live playtime projection to `minutes_playtime_forever` and `minutes_playtime_last_two_weeks` on the same shortcut overview.

#### Scenario: Playtime is projected

- **WHEN** shortcut-owned playtime is applied to an overview
- **THEN** the shortcut AppID, game ID, app type, name, artwork, install data, mapping, and launch behavior SHALL remain unchanged

#### Scenario: Home orders recently played games

- **WHEN** Steam computes Home carousel membership or order for a projected shortcut
- **THEN** the system SHALL leave the shortcut's last-played, local-last-played, recent-activity, purchase, and client timestamps unchanged

### Requirement: Reconcile and remove only plugin-owned live projections

The system SHALL track original and injected values for each projected live shortcut overview and SHALL avoid overwriting playtime already supplied by Steam or another plugin.

#### Scenario: Live shortcut overview already has playtime

- **WHEN** a shortcut overview exposes positive lifetime playtime before reconciliation
- **THEN** the system SHALL NOT replace its lifetime or recent playtime values

#### Scenario: Steam stores a shortcut overview

- **WHEN** Steam creates or replaces a shortcut overview while the setting remains enabled
- **THEN** the system SHALL request fresh playtime using that shortcut AppID

#### Scenario: Steam updates a shortcut overview after a game session

- **WHEN** Steam stores an updated shortcut overview after a game session
- **THEN** the existing app-store hook SHALL request fresh playtime using that shortcut AppID
- **AND** it SHALL apply the refreshed projection before notifying playtime subscribers
- **AND** it SHALL NOT register a separate game-session lifetime listener for playtime refresh

#### Scenario: Steam updates an unrelated app after clearing a projection in place

- **WHEN** an external app-store update occurs while Steam has cleared one or more plugin-owned shortcut playtime fields in place
- **THEN** the system SHALL queue one coalesced repair using its existing validated snapshots
- **AND** it SHALL restore only projections whose fields are now absent or zero
- **AND** it SHALL NOT issue additional playtime requests solely for that unrelated update
- **AND** it SHALL leave a positive value supplied by Steam or another plugin unchanged

#### Scenario: Steam removes a shortcut overview

- **WHEN** Steam removes a projected shortcut from its live app store
- **THEN** the system SHALL discard retained snapshot and ownership state for the removed overview
- **AND** it SHALL not affect any remaining application

#### Scenario: Projection is no longer eligible

- **WHEN** the setting is disabled, backend state is no longer ready, or the plugin dismounts
- **THEN** the system SHALL restore original live playtime fields when the same overview still contains its injected values
- **AND** it SHALL remove every listener, wrapper, snapshot, and retained projection owned by the feature

#### Scenario: Projected value changes externally

- **WHEN** Steam or another plugin changes a projected live playtime field after this system injects it
- **THEN** this system SHALL NOT overwrite that newer value during cleanup
- **AND** it SHALL relinquish ownership of the affected projection

#### Scenario: Eligibility changes during an asynchronous request

- **WHEN** a playtime response settles after its shortcut was removed, the setting was disabled, or the feature was torn down
- **THEN** the stale response SHALL NOT mutate or supply any overview

### Requirement: Present saved playtime for an eligible preserved entry

When `Show Shortcut Playtime` is enabled and a mapping is eligible for preserved-entry presentation, the system SHALL use the mapping's saved lifetime playtime for Steam's native library surfaces. It SHALL supply lifetime minutes to the preserved AppID overview used by Steam Home and to the mapped app details used by the preserved library page. The system SHALL NOT treat ACF `LastPlayed` or `StateFlags` as a playtime value.

#### Scenario: Preserved entry has saved lifetime playtime
- **WHEN** an eligible preserved mapping has positive saved playtime and the setting is enabled
- **THEN** the Steam Home overview and preserved library page details SHALL expose the saved lifetime minutes
- **AND** Steam's native components SHALL format and display the value on surfaces that show the entry
- **AND** an entry excluded by the Home visibility policy SHALL remain absent from Recent Games

#### Scenario: Playtime setting is disabled
- **WHEN** an eligible preserved mapping exists and `Show Shortcut Playtime` is absent or disabled
- **THEN** the system SHALL NOT project saved playtime onto the preserved overview or app details

#### Scenario: Preserved mapping has no saved lifetime playtime
- **WHEN** an eligible preserved mapping has zero or invalid saved playtime
- **THEN** the system SHALL leave Steam's existing overview and app details playtime unchanged

#### Scenario: Steam provides native playtime
- **WHEN** Steam already provides positive playtime for the mapped app
- **THEN** the system SHALL preserve Steam's native playtime and SHALL NOT replace or combine it with saved shortcut playtime
