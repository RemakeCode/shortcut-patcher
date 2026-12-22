## ADDED Requirements

### Requirement: Resolve Steam's native Community section safely

The system SHALL discover Steam's App Details Community section through guarded runtime module inspection without hardcoding the current webpack module ID or minified export key.

#### Scenario: Native Community module is available

- **WHEN** the Community wrapper resolves a Steam module containing an exported component with `PlayVideo` and `PauseVideo` prototype methods
- **AND** that module has one unambiguous sibling React component candidate
- **THEN** the system SHALL select the sibling candidate as the native Community section
- **AND** it SHALL NOT rely on the current numeric module ID or minified export property names

#### Scenario: Discovery would require executing a candidate

- **WHEN** module exports are inspected
- **THEN** the system SHALL NOT invoke candidate React components to identify them
- **AND** discovery SHALL use structural or source metadata that does not violate React hook rules

#### Scenario: Native Community module is missing or ambiguous

- **WHEN** the expected behavioral signature is absent or sibling selection is ambiguous
- **THEN** the system SHALL treat the native Community section as unavailable
- **AND** it SHALL emit at most one prefixed diagnostic warning for that failure condition

### Requirement: Delegate mapped Community content to Steam's native renderer

When a shortcut has a valid mapped Steam app ID and the native Community section is available, the system SHALL render that native section as the shortcut's Community tab content.

#### Scenario: Valid mapping renders native Community content

- **WHEN** a shortcut mapping contains a positive valid Steam app ID
- **AND** the native Community section has been resolved
- **THEN** the system SHALL render the native Community section with the mapped Steam app ID as its `appid` prop
- **AND** the shortcut app ID SHALL NOT be passed as the Community app ID

#### Scenario: Mapping changes

- **WHEN** the mapped Steam app ID changes while the Community wrapper remains mounted
- **THEN** the system SHALL render the native section for the new mapped app ID
- **AND** stale native loader state from the previous mapped app SHALL NOT remain visible

### Requirement: Steam owns Community feed behavior

The system SHALL allow the native Community section to own feed loading, vote state, responsive layout, pagination, content filtering, focus behavior, item interactions, and published-file details.

#### Scenario: Native section is visible

- **WHEN** the native Community section is rendered
- **THEN** Steam's component SHALL control its loading placeholders, responsive rows, lazy pagination, cards, and empty/error presentation
- **AND** the plugin SHALL NOT issue a parallel `library/appcommunityfeed` request

#### Scenario: User activates native Community controls

- **WHEN** Steam exposes voting, reporting, awards, content preferences, navigation, downloads, or media controls for an item
- **THEN** the plugin SHALL neither duplicate nor suppress those native controls except for the shortcut-scoped YouTube playback fallback defined by this capability

#### Scenario: User opens a published-file item

- **WHEN** a native Community card opens its published-file details
- **THEN** Steam's native modal and CommunityStore-backed comment thread SHALL own the details and comments experience
- **AND** the plugin SHALL NOT open a parallel custom details modal

### Requirement: Preserve original shortcut Community fallback

The system SHALL preserve Steam's original shortcut Community content when no valid mapping or native Community component is available.

#### Scenario: No mapping is configured

- **WHEN** no Steam app ID mapping exists for the shortcut
- **THEN** the Community tab SHALL render Steam's original shortcut Community content unchanged

#### Scenario: Mapping is invalid

- **WHEN** the stored mapped app ID is empty, non-numeric, non-positive, or outside the supported integer range
- **THEN** the system SHALL NOT render the native Community section
- **AND** it SHALL render Steam's original shortcut Community content unchanged

#### Scenario: Native component is unavailable

- **WHEN** a valid mapping exists but native component discovery fails
- **THEN** the system SHALL render Steam's original shortcut Community content unchanged
- **AND** it SHALL NOT fall back to the plugin-managed Community feed implementation

### Requirement: Shortcut Community videos bypass unavailable embedded playback

The system SHALL show a native Community video's YouTube player in a Steam modal when the video is activated from shortcut replacement content.

#### Scenario: Shortcut video has a YouTube ID

- **WHEN** a user activates a native Community video while shortcut Community content is mounted
- **AND** the native video component provides a non-empty `strVideoID`
- **THEN** the system SHALL show a `https://www.youtube-nocookie.com/embed/{strVideoID}` iframe modal with an origin referrer policy
- **AND** it SHALL NOT invoke Steam's native embedded YouTube player for that activation

#### Scenario: Player modal closes

- **WHEN** the shortcut video player modal closes
- **THEN** its iframe SHALL be blanked and removed
- **AND** its player frame SHALL fill the modal-managed width while retaining a responsive 16:9 layout

#### Scenario: Video ID is unavailable

- **WHEN** the patched native video component has no usable `strVideoID`
- **THEN** the system SHALL call Steam's original `PlayVideo` method

#### Scenario: Shortcut Community content unmounts

- **WHEN** the final shortcut Community wrapper using the patch unmounts
- **THEN** the system SHALL restore Steam's original `PlayVideo` property descriptor

#### Scenario: Ordinary Steam app uses Community video

- **WHEN** a Community video outside the marked shortcut Community wrapper is activated for an ordinary Steam app
- **THEN** Steam's original video behavior SHALL remain unchanged

## MODIFIED Requirements

### Requirement: Render native-styled Community tab content for shortcuts

The system SHALL render Steam's native App Details Community section for shortcut apps with a valid mapping and SHALL preserve original Steam content as the contained fallback.

#### Scenario: Valid mapping uses Steam's native section

- **WHEN** Steam displays the Community tab for an eligible shortcut with a valid mapped Steam app ID
- **AND** the native Community section is available
- **THEN** the content area SHALL render Steam's native Community section
- **AND** the plugin SHALL NOT wrap the native section in a duplicate `PanelSection`

#### Scenario: Original fallback remains Steam-owned

- **WHEN** mapped native Community content is unavailable
- **THEN** the original Steam shortcut Community content SHALL render unchanged

### Requirement: Preserve original shortcut Community content

The system SHALL return the original Steam Community tab content when no valid mapped Steam app ID exists or the native Community section cannot be resolved.

#### Scenario: No mapping configured

- **WHEN** no mapping exists for the current shortcut app ID
- **THEN** the Community tab content SHALL render Steam's original shortcut Community content unchanged

#### Scenario: Mapping is invalid

- **WHEN** the configured mapping is not a supported positive Steam app ID
- **THEN** the Community tab content SHALL render Steam's original shortcut Community content unchanged

#### Scenario: Native renderer is unavailable

- **WHEN** a valid mapping exists but the native Community section cannot be resolved safely
- **THEN** the Community tab content SHALL render Steam's original shortcut Community content unchanged
- **AND** it SHALL NOT start a custom feed request

#### Scenario: Native renderer reports empty or failed content

- **WHEN** the native Community section handles an empty or failed feed request internally
- **THEN** Steam's native empty or failure presentation SHALL remain authoritative
- **AND** the plugin SHALL NOT replace it with original shortcut content after native rendering has started

## REMOVED Requirements

### Requirement: Fetch community feed API when mapping exists

**Reason:** Steam's native Community section owns the feed request and its lifecycle.

**Migration:** Pass the validated mapped Steam app ID to the native section instead of calling `library/appcommunityfeed` from plugin code.

### Requirement: Render community feed items with per-card type variants

**Reason:** Steam's native section owns card selection and rendering for each returned item type.

**Migration:** Remove custom item variants and allow the native component to render its own guide, artwork, screenshot, and video cards.

### Requirement: Community feed uses CSS Grid pseudo-masonry layout

**Reason:** Steam's native loader and row components own responsive row templates and card placement.

**Migration:** Remove the plugin's CSS Grid replica and row layout code.

### Requirement: Card cells carry per-item sizing hints

**Reason:** Native card and row components calculate and apply their own sizing metadata.

**Migration:** Remove plugin-generated `data-size` and `data-width` values.

### Requirement: Local CSS classes drive card layout

**Reason:** The plugin no longer renders the Community feed layout.

**Migration:** Remove replica-specific `gsp-*` feed CSS; the native component uses its own Steam CSS module.
