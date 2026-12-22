## ADDED Requirements

### Requirement: Identify shortcut apps

The system SHALL identify whether the current app on the app details page is a non-Steam game shortcut before replacing any tab content.

#### Scenario: App is a shortcut

- **WHEN** `window.appStore.GetAppOverviewByAppID(appid)?.BIsShortcut?.()` returns true
- **THEN** the system SHALL consider the app eligible for tab content replacement

#### Scenario: App is a Steam game

- **WHEN** `window.appStore.GetAppOverviewByAppID(appid)?.BIsShortcut?.()` returns false or undefined
- **THEN** the system SHALL render Steam's original tabs unchanged

### Requirement: Replace registered Steam tab content

The system SHALL replace only registered tab `content` props in Steam's App Details Tabs component for shortcut apps.

#### Scenario: Community tab content is replaced for shortcut

- **WHEN** Steam renders App Details tabs for a shortcut app
- **AND** the tab array contains a tab with `id === "Community"`
- **THEN** the system SHALL replace that tab's `content` prop with `CommunityTabContent`

#### Scenario: Tab chrome remains Steam-owned

- **WHEN** Community tab content is replaced
- **THEN** Steam's original tab bar, tab navigation, focus behavior, and non-replaced tab entries SHALL remain intact

#### Scenario: Registered tabs are data-driven

- **WHEN** a tab id is present in `tabContentRegistry`
- **THEN** the system SHALL replace that tab's content with the registered React component

#### Scenario: Unregistered tabs pass through unchanged

- **WHEN** a tab id is not present in `tabContentRegistry`
- **THEN** the system SHALL preserve the original tab object and content

### Requirement: Use Steam Router context for app route state

The system SHALL use Steam's React Router context as the primary source for the current App Details pathname.

#### Scenario: App id extracted from Router context

- **WHEN** Steam renders the Tabs component within `/library/app/:appid`
- **THEN** the system SHALL extract `appid` from the Router context pathname

#### Scenario: Window location is not authoritative

- **WHEN** `window.location.pathname` is stale or includes Steam's `/routes` prefix
- **THEN** the system SHALL prefer Router context over `window.location` for route-derived app state

### Requirement: Avoid DOM injection for tab content replacement

The system SHALL NOT rely on DOM query selectors, `MutationObserver`, or React portals to target the Community tab content area.

#### Scenario: No DOM portal target required

- **WHEN** replacing shortcut tab content
- **THEN** the system SHALL alter the Steam Tabs component's `tabs` prop instead of querying for a tab panel DOM node

#### Scenario: CEF document mismatch avoided

- **WHEN** Steam has multiple CEF instances
- **THEN** the system SHALL avoid using global `document.querySelector` for tab panel targeting

### Requirement: Clean up Steam Tabs component patch

The system SHALL restore Steam's original Tabs component types when the plugin unloads or reloads.

#### Scenario: Cleanup on plugin unmount

- **WHEN** the plugin `onDismount` lifecycle runs
- **THEN** the uninstall function returned by `installSteamTabsContentPatch` SHALL restore all wrapped Steam Tabs component `type` values

#### Scenario: Other Steam Tabs usages remain unaffected

- **WHEN** Steam renders Tabs outside shortcut App Details pages
- **THEN** the wrapper SHALL pass props through to Steam's original Tabs renderer unchanged
