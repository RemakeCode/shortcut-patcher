# shortcut-tab-injection Specification

## Purpose

Define how the plugin targets Steam App Details tabs for mapped shortcut apps and supplies mapped data to Steam's complete native tabs tree without replacing the shortcut route or relying on DOM injection.

## Requirements

### Requirement: Identify shortcut apps

The system SHALL identify whether the current app on the app details page is a non-Steam game shortcut before replacing any tab content.

#### Scenario: App is a shortcut

- **WHEN** `window.appStore.GetAppOverviewByAppID(appid)?.BIsShortcut?.()` returns true
- **THEN** the system SHALL consider the app eligible for tab content replacement

#### Scenario: App is a Steam game

- **WHEN** `window.appStore.GetAppOverviewByAppID(appid)?.BIsShortcut?.()` returns false or undefined
- **THEN** the system SHALL render Steam's original tabs unchanged

### Requirement: Active shortcut tabs do not require a managed manifest

The system SHALL render mapped data for an active shortcut without creating or requiring a managed
Steam ACF for the mapped app ID. Active mappings SHALL NOT write an ACF, call `SetAppsAsHidden`,
maintain hidden-collection or visibility tracking, or depend on a Steam restart for data to appear.

#### Scenario: Active shortcut maps to a non-owned title

- **WHEN** an active shortcut has a valid mapped Steam app ID that Steam does not track in its native app store
- **THEN** the mapped App Details tabs SHALL remain eligible for mapped data
- **AND** the system SHALL NOT require a second native library entry

#### Scenario: Active shortcut is created or remapped

- **WHEN** the user creates a mapping or changes the mapped Steam app ID for an active shortcut
- **THEN** the system SHALL NOT write an ACF for the mapped app ID
- **AND** it SHALL NOT call `SetAppsAsHidden` or update managed-visibility storage

#### Scenario: Steam restarts with no managed ACF

- **WHEN** Steam restarts and no `appmanifest_<mappedAppId>.acf` exists for the mapped title
- **AND** the shortcut mapping remains valid
- **THEN** the mapped App Details tabs SHALL render mapped data without a restart-dependent registration step
- **AND** the library SHALL contain only the shortcut entry, with no duplicate native entry

#### Scenario: Shortcut is explicitly preserved after removal

- **WHEN** the shortcut is gone and the user explicitly adds its retained mapping to Steam
- **THEN** the existing preserve-in-Steam flow MAY create its managed ACF
- **AND** that preserved-entry lifecycle SHALL remain independent of active shortcut tab rendering

### Requirement: Adapt the complete native tabs tree only for mapped shortcuts

The system SHALL supply mapped details and a derived mapped overview at one shared App Details body
boundary only while a mapped shortcut page is being rendered.

#### Scenario: Native Activity, Community, Game Info, and Your Stuff tabs

- **WHEN** a mapped shortcut App Details page renders `WhatsNew`, `Community`, `GameInfo`, or `YourStuff`
- **THEN** the plugin SHALL retain Steam's native tab objects and content components
- **AND** the native App Details body SHALL receive the mapped data shared by those sections

#### Scenario: Tab chrome remains Steam-owned

- **WHEN** mapped App Details tabs are rendered
- **THEN** Steam's original tab bar, navigation, focus behavior, and tab ordering SHALL remain intact

#### Scenario: Shortcut route and launch identity

- **WHEN** mapped native tab content is rendered
- **THEN** the App Details route, banner, action row, Play action, controller action, and Manage action SHALL continue to use the shortcut app ID

#### Scenario: Tab with an existing mapped integration

- **WHEN** a rendered App Details tab is covered by an existing mapped integration such as achievements, Activity, or video fallback
- **AND** the current app ID is a mapped shortcut
- **THEN** the shared body data SHALL remain available to that native tab
- **AND** the integration SHALL retain the shortcut app ID where shortcut identity is required
- **AND** the system SHALL NOT swap the native tab component or maintain a per-tab replacement registry

#### Scenario: Unregistered tab

- **WHEN** a rendered tab has no mapped integration
- **THEN** the system SHALL preserve that tab's original component and behavior

#### Scenario: Shortcut tab changes

- **WHEN** the user moves between mapped shortcut tabs
- **THEN** the shared mapped body data SHALL remain available after each tab mount
- **AND** the shortcut Play action SHALL NOT change into a native Purchase action
- **AND** mapped sections SHALL appear without requiring a scroll gesture to reveal them
- **AND** tab changes SHALL NOT produce empty remounts or App Details flashes

#### Scenario: Unmapped shortcut

- **WHEN** the shortcut has no usable mapped Steam app
- **THEN** the system SHALL preserve the complete original App Details body unchanged

#### Scenario: Ordinary Steam game

- **WHEN** the current App Details page is for a normal Steam app
- **THEN** the system SHALL preserve all Steam-provided App Details content unchanged

### Requirement: Apply tab-specific mapped overview policies

The system SHALL derive mapped data without mutating Steam's global shortcut overview and SHALL retain
the established presentation policy for each native section.

#### Scenario: Activity and Community use official mapped artwork

- **WHEN** rendering `WhatsNew` or `Community`
- **THEN** the mapped content SHALL prefer the mapped Steam app's official artwork and community icon

#### Scenario: Your Stuff preserves shortcut artwork

- **WHEN** rendering `YourStuff`
- **THEN** the mapped content SHALL retain the shortcut's configured custom artwork source

#### Scenario: Game Info receives Store categories

- **WHEN** rendering `GameInfo`
- **THEN** the mapped overview SHALL include Store category IDs loaded through Steam's native Store item cache
- **AND** Steam SHALL derive its native feature and controller presentation from those categories

#### Scenario: Derived data remains local to the mapped page

- **WHEN** the system derives a game-like overview for an active shortcut
- **THEN** it SHALL NOT insert that overview into Steam's global app store
- **AND** ordinary Steam pages and unrelated shortcuts SHALL remain unchanged

#### Scenario: Steam upgrades a shortcut overview to an observable object

- **WHEN** a mapped page derives an overview from a Steam observable shortcut overview
- **THEN** the derived overview SHALL retain native prototype behavior with independent field values
- **AND** writes to the derived overview SHALL NOT update the source overview through shared observable accessors or state
- **AND** opening the mapped page SHALL leave the source shortcut's timestamps and Home recent-game ordering unchanged

### Requirement: Keep native navigation narrowly scoped

The system SHALL keep tab navigation on the shortcut route while leaving achievement, Store, and
partner-event destinations untouched. Because Steam derives tab destinations from the body
overview's app ID, mapped `/tab/` destinations are returned to the shortcut route; only the
state-qualified partner-event base-route rewrite MAY return that modal flow to the shortcut route.

#### Scenario: Mapped tab destination stays on the shortcut route

- **WHEN** a tab link points at a mapped Steam AppID `/tab/` destination while the current page is its mapped shortcut
- **THEN** the system SHALL rewrite that destination to the shortcut app ID
- **AND** Steam SHALL NOT navigate off the shortcut page or rebuild its banner for the mapped app

#### Scenario: Achievement and Store destinations are untouched

- **WHEN** mapped native tab content links to a mapped achievement, Store, or other non-tab destination
- **THEN** the system SHALL NOT rewrite that destination to the shortcut app ID

#### Scenario: Partner-event modal returns to the shortcut

- **WHEN** a partner event opens from a mapped shortcut with valid partner-event navigation state on the base mapped app route
- **THEN** the modal flow MAY return to the shortcut route
- **AND** achievement destinations SHALL remain untouched mapped Steam AppID routes

### Requirement: Avoid DOM injection for mapped tabs

The system SHALL NOT rely on DOM query selectors, `MutationObserver`, React portals, or React fiber
inspection to target mapped App Details content.

#### Scenario: No DOM portal target required

- **WHEN** adapting a mapped shortcut page
- **THEN** the system SHALL wrap Steam's App Details render tree and replace the validated body boundary
- **AND** it SHALL leave Steam's tab components responsible for rendering their own content

#### Scenario: CEF document mismatch avoided

- **WHEN** Steam has multiple CEF instances
- **THEN** the system SHALL avoid using global document or fiber traversal to locate a tab panel

### Requirement: Clean up Steam Tabs component patch

The system SHALL restore Steam's original App Details route and component behavior when the plugin
unloads or reloads.

#### Scenario: Cleanup on plugin unmount

- **WHEN** the plugin `onDismount` lifecycle runs
- **THEN** the system SHALL remove its App Details route `renderFunc` wrapper
- **AND** it SHALL restore the `GetSections` prototype method, clear shared section data, and restore every achievement cache, Activity registration, video method descriptor, tab-route history method, and timer changed for body or section adaptation

#### Scenario: Other Steam Tabs usages remain unaffected

- **WHEN** Steam renders tabs outside a mapped shortcut App Details page
- **THEN** the wrapper SHALL pass the original render output through unchanged
