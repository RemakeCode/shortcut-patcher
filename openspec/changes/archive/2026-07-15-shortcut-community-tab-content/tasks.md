## 1. Steam Tabs content patch

- [x] 1.1 Investigate Steam App Details Tabs props and confirm tabs expose `{ id, title, content }`
- [x] 1.2 Create `src/steam/steam-tabs-content-patch.tsx`
- [x] 1.3 Locate Steam's internal Tabs module with `findModuleByExport`
- [x] 1.4 Wrap Steam Tabs component `type` values and preserve originals for cleanup
- [x] 1.5 Read the current App Details pathname from Steam Router context
- [x] 1.6 Extract `appid` from `/library/app/:appid` route state
- [x] 1.7 Synchronously guard replacement behavior to shortcut apps using `BIsShortcut()`
- [x] 1.8 Replace registered tab `content` props while preserving Steam tab chrome and unregistered tabs
- [x] 1.9 Restore original Steam Tabs component types during plugin dismount

## 2. Replaceable tab registry

- [x] 2.1 Create `src/tabs/tab-registry.ts`
- [x] 2.2 Define `REPLACEABLE_TAB_IDS` for tab ids this plugin replaces
- [x] 2.3 Define `tabContentRegistry` mapping `Community` to `CommunityTabContent`
- [x] 2.4 Keep the Steam Tabs patch generic so future tab replacements can be registered without changing patch control flow

## 3. Community tab content component

- [x] 3.1 Create `src/tabs/community-tab-content.tsx`
- [x] 3.2 Render fallback shortcut display name in a `PanelSection`/`PanelSectionRow` using `Field`
- [x] 3.3 Read shortcut-to-Steam-app-ID mappings via `useShortcutMappings`
- [x] 3.4 Fetch Steam Community feed data when a mapping exists
- [x] 3.5 Abort or ignore in-flight API requests when content unmounts or mapping changes
- [x] 3.6 Render hub items with per-card type variant classes (not grouped by type)
- [x] 3.7 Render item cards with preview image, title, creator, rating, and votes when available
- [x] 3.8 Fall back to Game Info when no mapping exists, API fails, or no hub content is available

## 4. Shortcut mapping panel

- [x] 4.1 Create `src/hooks/useShortcuts.ts` — reads `window.appStore.allApps` on mount and filters `EAppType.Shortcut`
- [x] 4.2 Create `src/hooks/useShortcutMappings.ts` — wraps localStorage key `game-shortcut-patcher.mappings`
- [x] 4.3 Create `src/qam/shortcut-mapping-panel.tsx` — QAM mapping UI with shortcut dropdown, numeric Steam app ID input, and existing mappings list
- [x] 4.4 Update `src/main.tsx` to render `<ShortcutMappingPanel />`

## 5. Plugin lifecycle integration

- [x] 5.1 Update `src/index.tsx` to install the Steam Tabs content patch on plugin load
- [x] 5.2 Update `src/index.tsx` to call the returned uninstall function in `onDismount`
- [x] 5.3 Document why this implementation patches Steam Tabs instead of using `routerHook.addPatch`

## 6. Cleanup and refactors

- [x] 6.1 Remove obsolete route patch / overlay implementation
- [x] 6.2 Remove obsolete `useIsShortcut` hook after replacing it with synchronous patch-local shortcut detection
- [x] 6.3 Remove obsolete current-tab tracking / DOM portal assumptions from implementation and specs
- [x] 6.4 Add targeted comments for Steam internals, Router context usage, patch behavior, and cleanup

## 7. Validation

- [x] 7.1 Run `npx tsc --noEmit`
- [x] 7.2 Run targeted Prettier checks for edited files
- [x] 7.3 Run `npm run build`

## 8. Native community feed class resolution (ABANDONED)

- [x] 8.1 Add guide-specific stable names (`GuideTitle`, `Body`, `TopSection`, `TopSectionInner`, `Header`, `BottomSection`, `Description`) to `STEAM_COMMUNITY_CLASS_NAMES`
- [x] 8.2 Capture guide-specific hashed names from `_community_excerpt_stellar.html` into `ADDITIONAL_STEAM_COMMUNITY_CLASS_HASHES`
- [x] 8.3 Use `unminifyClass` to confirm each hashed name resolves to a stable name on the current Steam client
- [x] 8.4 Add the unmapped wide row variant hashed name (`_3Q3kETm6PND6WIiN-yjbj`) to `ADDITIONAL_STEAM_COMMUNITY_CLASS_HASHES` for the next diagnostic run
- [-] 8.5 Fill in `rowVariantWide` stable name in `STEAM_COMMUNITY_CLASS_NAMES` once `logAdditionalSteamCommunityClasses` resolves the wide variant — **ABANDONED**: 13+ stable names collide, making `findClassByName` unreliable for all native Steam community classes

## 9. Native card DOM restructure

- [x] 9.1 Wrap each card's button + creator + menu + stats in a single `mediaCardRoot` (`ChildItem`) div
- [x] 9.2 Use `<img role="button" tabIndex={0} onClick onKeyDown>` as the media card button (matches Steam DOM)
- [x] 9.3 Keep the Decky `<Focusable>` React component as the guide card button wrapper with `guideButton` class
- [x] 9.4 Restructure guide inner DOM to match Steam: `guideLabel`, `guideContentContainer`, `guideInner`, `guideLayout`, `mediaCardContent`, `guideTitleInner`, `guideTitleContainer`, `guideDescriptionContainer`, `guideDescription`
- [x] 9.5 Add `menuButton` and `statsRow` placeholder siblings outside the card button
- [x] 9.6 Populate `statsRow` with `statItem`/`statsNumber`/`statsIconWrapper` for votes and comments when available

## 10. Native grid layout — pseudo-masonry (converted from chunked rows)

- [x] 10.1 Add `ROW_CHUNK_SIZE` constant (5) and `chunkItems` helper (removed in 13.1)
- [x] 10.2 Replace single-row rendering with multi-row chunked rendering, incrementing `aria-rowindex` per row (replaced by single CSS Grid row in 13.2)
- [x] 10.3 Use the global item index (not row-local) for `Index${n}` class, `key`, and `CommunityCard`'s `index` prop
- [x] 10.4 Split `steamClassNames.row` from the row variant; add `rowVariantSingles` and `rowVariantWide` entries (removed in 13.3)
- [x] 10.5 Apply `rowVariantSingles` for non-video rows and `rowVariantWide` for rows containing video items (removed in 13.3)
- [x] 10.6 Add `getCardSizeHint` and `getCardWidthHint` helpers
- [x] 10.7 Emit per-item `data-size` (`36`/`65`/`130`/`8`) and `data-width` (`1`/`0`/`2`) on each gridcell

## 11. Update specs for layout work

- [x] 11.1 Add "Community feed grid matches Steam's native row layout" requirement to spec (replaced by 13.5)
- [x] 11.2 Add "Card cells carry per-item sizing hints" requirement to spec
- [x] 11.3 Add "Row variant class follows row content" requirement to spec (replaced by 13.5)
- [x] 11.4 Document native layout decisions (#8 through #15) in `design.md` (updated in 13.6)

## 12. Validation

- [x] 12.1 Run `npx tsc --noEmit`
- [x] 12.2 Run `npx prettier --check` on edited files
- [x] 12.3 Run `npm run build`
- [ ] 12.4 Manual test on Steam deck: confirm cards render, masonry rows align, focus navigation still works

## 13. Pseudo-masonry conversion (abandon chunked rows, use single CSS Grid)

- [x] 13.1 Remove `ROW_CHUNK_SIZE` constant and `chunkItems` function
- [x] 13.2 Restructure grid DOM: single `<div role="row">` containing all items, CSS Grid handles wrapping
- [x] 13.3 Remove per-row-type CSS classes and row variant class logic; replace with single `gsp-community-grid-row`
- [x] 13.4 Add `gsp-community-card-cell--wide` CSS class with `grid-column: span 2` for video items
- [x] 13.5 Update spec requirements: replace chunked-row requirement with CSS Grid pseudo-masonry requirement; remove row variant requirement; add local CSS requirement
- [x] 13.6 Update design.md decisions #8-#15 to reflect abandoned native resolution, single CSS Grid row, and local CSS approach

## 14. Housekeeping — remove dead Steam class resolution machinery

- [x] 14.1 Remove `USE_NATIVE_STEAM_COMMUNITY_CLASSES_ONLY` constant and style guard
- [x] 14.2 Remove `STEAM_COMMUNITY_CLASS_NAMES` object, `type SteamCommunityClassName`, `getSteamCommunityClassName`, `logSteamCommunityClassResolution`
- [x] 14.3 Remove `getNativeOrLocalClassName` function; inline all 31 call sites
- [x] 14.4 Collapse `steamClassNames` from 48 entries to 5 live entries
- [x] 14.5 Remove `ADDITIONAL_STEAM_COMMUNITY_CLASS_HASHES`, `didLogAdditionalSteamCommunityClasses`, `isCommunityTabRoute`, `logAdditionalSteamCommunityClasses`, and related `findClassByName`/`unminifyClass` imports from `steam-tabs-content-patch.tsx`
- [x] 14.6 Run validation: `tsc --noEmit`, `npm run build`, `npx prettier --check`

## 15. Update specs for housekeeping and native resolution abandonment

- [x] 15.1 Update base spec (`openspec/specs/community-tab-content/spec.md`) to reflect per-card type variants, CSS Grid layout, local CSS, and removed native resolution
- [x] 15.2 Update change artifact delta spec to match current implementation
- [x] 15.3 Update `openspec/changes/shortcut-community-tab-content/design.md` decisions to match
- [x] 15.4 Update `openspec/changes/shortcut-community-tab-content/tasks.md` with completed work
