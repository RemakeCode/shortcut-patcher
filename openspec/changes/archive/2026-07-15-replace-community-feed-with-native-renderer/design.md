## Context

The plugin patches Steam's App Details Tabs component only for shortcuts and replaces the existing `Community` tab content with a registered plugin component. That boundary is already precise and remains appropriate.

Inside that replacement, however, the plugin currently duplicates Steam's Community implementation: it calls `library/appcommunityfeed`, normalizes the response, builds responsive card rows, renders media and guide variants, and opens a custom published-file modal. This has required substantial DOM and CSS reverse engineering.

Investigation of the installed SteamUI bundle confirmed that Steam's native App Details Community module:

- Exports a Community section root that accepts `appid`.
- Fetches `library/appcommunityfeed/{appid}` internally.
- Fetches the current user's vote/report state for returned published-file IDs.
- Uses a loader object to manage initial placeholders, pagination, cancellation, responsive row templates, and deduplication.
- Uses `ResizeObserver` and `IntersectionObserver` for layout and lazy loading.
- Renders Steam's guide, artwork, screenshot, and video cards with native focus and content-preference behavior.
- Opens Steam's published-file modal and obtains its comment thread from the native Community store.

The current bundle places this implementation in webpack module `77163`, with a minified Community export and a sibling video component. These identifiers are observations only and SHALL NOT become runtime contracts.

## Goals / Non-Goals

**Goals:**

- Render exactly the Community section Steam uses for normal App Details pages.
- Pass the mapped real Steam app ID as the native component's `appid` prop.
- Discover the component without hardcoding the current module ID or minified export key.
- Fail locally when the unsupported component cannot be resolved.
- Delete plugin code whose behavior becomes fully native-owned.
- Keep the existing shortcut-only Tabs patch and mapping persistence unchanged.

**Non-Goals:**

- Reimplement or wrap individual native cards.
- Intercept the native component's feed data or internal loader.
- Override native pagination, layout, content filtering, focus, modal, voting, reporting, or award behavior.
- Add a direct API fallback that recreates the current custom feed.
- Modify the native Community tab for real Steam applications.

## Data Flow

```text
Shortcut App Details route
  |
  +-- Steam Tabs patch confirms BIsShortcut()
  |
  +-- tabContentRegistry selects Community wrapper
         |
         +-- useShortcutMappings()
         |      |
         |      +-- no mapped app ID --> original shortcut Community content
         |
         +-- resolve native Community module
                |
                +-- unresolved/ambiguous --> contained fallback
                |
                +-- resolved --> <NativeCommunitySection appid={mappedAppId} />
                                      |
                                      +-- Steam owns feed and vote requests
                                      +-- Steam owns responsive rows and cards
                                      +-- Steam owns published-file modal
                                      +-- Steam owns CommunityStore comments
```

## Decisions

1. **Reuse the complete native section rather than individual card components**
   - **Chosen:** Render Steam's exported Community section root with the mapped app ID.
   - **Rationale:** The root owns coupled behavior beyond visual cards: loaders, pagination, placeholders, observers, content preferences, vote state, reporting, awards, navigation, and modal creation. Reusing only card components would retain most of the duplicated implementation.

2. **Use behavioral module discovery rather than current minified identifiers**
   - **Chosen:** Find the module through its exported video component, identified by the `PlayVideo` and `PauseVideo` prototype methods, then select the sibling Community root export after validating the module shape.
   - **Rationale:** The Community root is a small functional wrapper without a useful source signature, while its sibling video class exposes a distinctive behavioral signature. The current module number (`77163`) and export key (`wb`) are unstable and must remain diagnostic facts only.

3. **Resolve the component when the Community wrapper is used**
   - **Chosen:** Perform guarded discovery at feature use time and cache the result locally after successful resolution.
   - **Rationale:** SteamUI chunks may not all be registered when the plugin bundle first initializes. Resolving when the tab content is rendered is more tolerant of chunk timing than a one-time top-level lookup.

4. **Pass the mapped Steam app ID as a validated number**
   - **Chosen:** Parse the stored mapped ID, require a positive safe integer, and pass it as `appid`.
   - **Rationale:** Steam's component and related app stores treat application IDs as numbers, while the mapping storage currently uses string values.

5. **Let Steam own all feed and item interactions**
   - **Chosen:** Do not intercept or duplicate the native component's requests, pagination, focus, cards, content filtering, voting, reporting, awards, navigation, video playback, or published-file modal.
   - **Rationale:** Delegating the entire feature is what eliminates drift. Native actions are permission-aware and match the behavior users already receive on Steam game pages.

6. **Fail closed without a replica feed fallback**
   - **Chosen:** If discovery is missing or ambiguous, preserve Steam's original shortcut Community content and log one prefixed warning. Do not issue the plugin-managed Community request.
   - **Rationale:** Retaining the custom feed as a fallback would preserve nearly all of its maintenance cost and produce two implementations with divergent behavior.

7. **Retain the shortcut mapping and Tabs replacement boundaries**
   - **Chosen:** Keep `useShortcutMappings`, the QAM mapping panel, `tabContentRegistry`, and the shortcut-only Tabs patch.
   - **Rationale:** The native Community component needs a real Steam app ID, while the tab patch remains the correct place to substitute content only for shortcuts.

8. **Remove the custom details/comment integration with the replica**
   - **Chosen:** Remove the custom details modal and its native-comment wrapper when the replica cards are removed.
   - **Rationale:** Steam's native feed already opens its own published-file modal and calls `CommunityStore.ThreadStore.FindOrLoadThreadByPublishedFileID`, so retaining the plugin modal would create an unused parallel path.

9. **Override broken YouTube playback only for shortcut Community content**
   - **Chosen:** While a shortcut's native Community section is mounted, replace the discovered video component's `PlayVideo` method with a Decky modal containing a `youtube-nocookie.com` iframe for the video's ID.
   - **Rationale:** Steam's YouTube feature gate is disabled in the observed CEF context, so the iframe API is never inserted and `window.YT` remains unavailable. Direct iframe testing in the `steamloopback.host` document succeeds when it sends the origin referrer. Decky's modal helper uses `findSP()` to select Steam's active render target. The native video class already exposes `strVideoID`. A scoped method override preserves the rest of the native feed without restoring custom cards.
   - **Lifecycle:** A dedicated modal class allows Steam's modal layout to determine the responsive player width; the player itself retains a 16:9 frame. On player-modal unmount, blank and remove its iframe. Preserve the complete original property descriptor, reference-count active shortcut users, and restore the descriptor when the final shortcut Community wrapper unmounts. A missing video ID calls Steam's original method.
   - **Scope:** The shortcut section is wrapped in a plugin-owned data marker. The patched method verifies its event target or container belongs to that wrapper before navigating; other instances call Steam's original method even if another Steam window has shortcut Community content mounted.

## Discovery Contract

The resolver SHALL:

1. Use Decky's webpack inspection helper that returns both a matched export and its containing module.
2. Match an exported class with callable `PlayVideo` and `PauseVideo` prototype methods.
3. Inspect sibling exports from the same module without relying on their property names.
4. Accept the Community root only when the module shape produces one unambiguous sibling React component candidate.
5. Return unavailable and warn once when discovery is missing or ambiguous.
6. Never invoke candidate React components during discovery because doing so could violate React hook rules.

## Lifecycle and Ownership

- The plugin owns no feed `AbortController`, resize observer, intersection observer, pagination state, or modal state after this change.
- The native component owns and cleans up its internal request cancellation, timers, resize observer, and intersection observer when unmounted.
- The existing Steam Tabs patch still restores wrapped component types during plugin dismount.
- Mapping changes remount or rerender the wrapper with the new validated mapped app ID; native component identity SHALL be keyed by that mapped ID if needed to prevent stale internal loader state.
- The shortcut Community wrapper installs the video override in a React effect and restores it through the paired effect cleanup.

## Risks / Trade-offs

- **Unsupported module contract:** Valve can move, rename, or restructure the Community module. Mitigation: behavioral discovery, module-shape validation, use-time resolution, one-warning behavior, and a contained fallback.
- **Sibling signature changes:** The video component's method names could change. Mitigation: isolate discovery in a focused helper so signatures can be updated without touching tab or mapping logic.
- **Native interactions:** Steam may show voting, reporting, awards, content preference links, download actions, or other controls. This is intentional; the plugin delegates the full native experience.
- **Video override overlap:** The native video prototype is shared by Steam pages. Mitigation: install only from the shortcut-gated wrapper, reference-count installations, and restore the original descriptor on unmount.
- **Native behavior changes:** Layout and UI can change with Steam releases. This is the principal benefit—those changes arrive automatically—but it also means the plugin does not control exact presentation.
- **Active comment-thread change overlap:** The custom comment modal becomes unused. Mitigation: reconcile its OpenSpec artifacts during implementation so documentation describes the native feed as the owner of published-file comments.

## Validation Strategy

- Type-check with `npx tsc --noEmit`.
- Run targeted Prettier checks.
- Build with `npm run build`.
- Confirm static searches show no direct `appcommunityfeed` request, custom row-packer, custom feed cards, or custom details modal remains in the runtime path.
- Manually verify on Steam CEF:
  - no mapping preserves Steam's original shortcut Community empty state;
  - a valid mapping renders Steam's native Community section;
  - scrolling loads additional content;
  - width changes rebuild the native layout;
  - guide, artwork, screenshot, and video cards behave natively;
  - native published-file modal displays comments, names, and avatars;
  - changing or removing a mapping does not retain stale content;
  - simulated resolver failure remains contained to the replacement tab.
