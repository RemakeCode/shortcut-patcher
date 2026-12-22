## ADDED Requirements

### Requirement: Render native-styled Community tab content for shortcuts

The system SHALL render custom Community tab content for shortcut apps using Decky UI components and styles that fit Steam's app details page.

#### Scenario: Community tab renders Decky UI sections

- **WHEN** Steam displays the Community tab for an eligible shortcut app
- **THEN** the content area SHALL render sections using `PanelSection` and `PanelSectionRow` from `@decky/ui`

#### Scenario: Fallback metadata uses Field component

- **WHEN** fallback shortcut metadata is displayed
- **THEN** the app display name SHALL be rendered with the `Field` component from `@decky/ui`

### Requirement: Display fallback game information for shortcuts

The system SHALL display basic shortcut information when no mapped Steam app ID exists or community feed content cannot be loaded.

#### Scenario: No mapping configured

- **WHEN** no mapping exists for the current shortcut app ID
- **THEN** the Community tab content SHALL display a "Game Info" section containing the shortcut display name

#### Scenario: API has no usable content

- **WHEN** a mapped Steam app ID exists but the API returns no hub items
- **THEN** the Community tab content SHALL display the fallback "Game Info" section

#### Scenario: API request fails

- **WHEN** the community feed request fails
- **THEN** the Community tab content SHALL display the fallback "Game Info" section

### Requirement: Shortcut-to-Steam-app-ID mapping

The system SHALL allow users to associate a shortcut with a real Steam app ID via the plugin's QAM panel.

#### Scenario: Mapping panel with shortcut dropdown

- **WHEN** the user opens the plugin's QAM panel
- **THEN** a `Dropdown` component SHALL list shortcuts using their display names

#### Scenario: Mapping panel with Steam app ID input

- **WHEN** a shortcut is selected
- **THEN** a numeric `TextField` SHALL accept the Steam app ID to associate with that shortcut

#### Scenario: Mapping persisted to localStorage

- **WHEN** the user enters a Steam app ID for a shortcut
- **THEN** the mapping SHALL be saved to `localStorage` under key `game-shortcut-patcher.mappings`

#### Scenario: Existing mappings displayed with remove option

- **WHEN** mappings exist
- **THEN** they SHALL be listed in the panel with a mechanism to remove each mapping

### Requirement: Fetch community feed API when mapping exists

When a shortcut has a mapped Steam app ID, the Community tab SHALL fetch community feed data from Steam Community for the mapped app.

#### Scenario: API call uses mapped app ID

- **WHEN** the Community tab renders for a shortcut with a mapped Steam app ID
- **THEN** the system SHALL `fetch` from `https://steamcommunity.com/library/appcommunityfeed/{mappedAppId}` with Steam Community feed query parameters

#### Scenario: Request is reset when mapping changes

- **WHEN** the mapped app ID changes or the Community tab content unmounts
- **THEN** any in-flight community feed request SHALL be aborted or ignored before updating component state

### Requirement: Render community feed items with per-card type variants

When the Steam Community feed returns hub items, the system SHALL render each card with a variant class based on its item type, without grouping by type.

#### Scenario: Card variant class reflects item type

- **WHEN** the API returns a `hub` array with items
- **THEN** each item SHALL be rendered with a card variant class based on its `type` field:
  - Type `3` (artwork): `gsp-community-card-cell--tall` when image is tall, `gsp-community-card-cell--standard` otherwise
  - Type `4` (guide): `gsp-community-card-cell--guide`
  - Type `2` (video): `gsp-community-card-cell--standard` with additional `gsp-community-card-cell--wide` for 2-column span
  - Other types: `gsp-community-card-cell--standard`

#### Scenario: Each item card shows image and metadata

- **WHEN** hub items are rendered
- **THEN** each item card SHALL display preview image when available, title, creator avatar/name when available, star rating, and vote count when available

### Requirement: Extensible replacement tab registry

The system SHALL keep tab replacement registrations separate from the Steam Tabs patch implementation.

#### Scenario: Community tab registered for replacement

- **WHEN** the Steam Tabs patch receives a tab with `id === "Community"`
- **THEN** `tabContentRegistry` SHALL provide `CommunityTabContent` for that tab id

#### Scenario: Additional replacement tabs can be added later

- **WHEN** another tab replacement is implemented
- **THEN** it SHALL be added to `REPLACEABLE_TAB_IDS` and `tabContentRegistry` without changing the Steam Tabs patch control flow

### Requirement: Community feed uses CSS Grid pseudo-masonry layout

The system SHALL render community feed items inside a single CSS Grid container that wraps items naturally across columns, avoiding chunked per-row containers.

#### Scenario: Single grid row container

- **WHEN** the community feed renders items
- **THEN** all items SHALL be direct children of a single `<div role="row">` element, with no extra row wrappers
- **AND** CSS Grid `grid-template-columns: repeat(5, 1fr)` SHALL handle wrapping across implicit grid rows

#### Scenario: Wide items span two columns

- **WHEN** a hub item is a video (`data-width="2"`)
- **THEN** its card cell SHALL have `grid-column: span 2` via the `gsp-community-card-cell--wide` CSS class

#### Scenario: Item index is global across the feed

- **WHEN** a card's `Index${n}` class, `key`, or `index` prop is computed
- **THEN** `n` SHALL be the item's position in the full hub array

### Requirement: Card cells carry per-item sizing hints

The system SHALL emit `data-size` and `data-width` attributes on each card cell based on the feed item's type and image dimensions, so Steam's layout can size cards correctly.

#### Scenario: data-size reflects card shape

- **WHEN** a hub item is rendered as a card cell
- **THEN** `data-size` SHALL be `"36"` for standard screenshots/artwork, `"65"` for guides, `"130"` for tall artwork, and `"8"` for videos

#### Scenario: data-width reflects card column span

- **WHEN** a hub item is rendered as a card cell
- **THEN** `data-width` SHALL be `"0"` for tall artwork (multi-column span), `"2"` for videos, and `"1"` otherwise

### Requirement: Local CSS classes drive card layout

The system SHALL use local `gsp-*` CSS classes for all card and grid styling instead of resolving native Steam classes at runtime.

#### Scenario: Layout driven by gsp-* classes

- **WHEN** the community feed is rendered
- **THEN** all grid, row, card, media, and typography styles SHALL be defined in local CSS rules within the `communityTabStyles` string
- **AND** native Steam classes SHALL NOT be relied upon for layout

#### Scenario: Native class resolution not required

- **WHEN** the plugin loads
- **THEN** no diagnostic class resolution (via `findClassByName` or `unminifyClass`) SHALL be performed for community feed layout classes
- **AND** the `ADDITIONAL_STEAM_COMMUNITY_CLASS_HASHES` diagnostic table SHALL NOT be present in the codebase

### Requirement: Dead Steam class resolution machinery removed

The system SHALL NOT ship unused native Steam class resolution code or diagnostic infrastructure.

#### Scenario: STEAM_COMMUNITY_CLASS_NAMES removed

- **WHEN** the community tab content is built
- **THEN** the `STEAM_COMMUNITY_CLASS_NAMES` object, `getSteamCommunityClassName` function, and `logSteamCommunityClassResolution` function SHALL NOT exist in the source

#### Scenario: getNativeOrLocalClassName inlined

- **WHEN** a className prop is computed on a community feed element
- **THEN** `getNativeOrLocalClassName` SHALL NOT be called; the className SHALL be either a plain string literal or the result of `joinOptionalClassNames`

#### Scenario: Steam diagnostic classes removed from patch

- **WHEN** the Steam Tabs content patch is installed
- **THEN** it SHALL NOT reference `ADDITIONAL_STEAM_COMMUNITY_CLASS_HASHES`, `logAdditionalSteamCommunityClasses`, `isCommunityTabRoute`, `unminifyClass`, or `findClassByName`
