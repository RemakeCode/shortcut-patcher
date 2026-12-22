## Why

The shortcut mapping panel currently requires users to find and type a numeric Steam AppID
manually. Steam already exposes a public application search endpoint, so the panel can guide users
from a shortcut name to a validated Steam application instead of making AppID discovery an
external prerequisite.

## What Changes

- Automatically search Steam's public application catalog using the selected shortcut's display
  name.
- Present focusable results with the Steam application icon, name, and AppID.
- Let users select a result, review the proposed shortcut-to-Steam-app mapping, and save it
  explicitly.
- Keep the normal flow free of a raw AppID field; expose an alternate-name search when automatic
  results are empty or incorrect.
- Debounce searches, cancel superseded requests, validate external response data, and provide
  bounded loading, empty, error, and retry states.
- Keep existing mapping persistence and removal behavior behind the current mapping store API.
- Re-home the QAM mapping interaction contract from the Community capability into a focused
  shortcut-mapping capability.

## Capabilities

### New Capabilities

- `shortcut-mapping-search`: Search Steam's application catalog and create or update a shortcut
  mapping through a result-selection workflow in the QAM panel.

### Modified Capabilities

- `community-tab-content`: Remove ownership of the general shortcut-mapping panel requirements;
  Community continues consuming saved mappings without defining their QAM interaction.

## Impact

- `src/qam/shortcut-mapping-panel.tsx`: replaces raw AppID entry with the staged search, selection,
  review, and save flow.
- `src/qam/steam-app-search/steam-app-search-form.tsx`: contains the focused search transport,
  validation, and presentation behavior.
- `src/shared/hooks/useSteamAppSearch.ts`: contains the debounced request lifecycle and explicit
  search states.
- No Go backend, new frontend dependency, Steam route patch, or mapping schema change is required.
