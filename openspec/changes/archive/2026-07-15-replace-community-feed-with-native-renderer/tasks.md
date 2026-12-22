## 1. Native Community component discovery

- [x] 1.1 Add focused TypeScript contracts for the native Community section props and inspected module exports
- [x] 1.2 Add a resolver using Decky's module-details lookup API
- [x] 1.3 Identify the sibling native video component through `PlayVideo` and `PauseVideo` prototype methods
- [x] 1.4 Select the Community root from the same module without hardcoding module IDs or minified export keys
- [x] 1.5 Reject missing or ambiguous module shapes without invoking candidate React components
- [x] 1.6 Cache successful discovery and limit resolution failures to one prefixed warning

## 2. Thin Community tab wrapper

- [x] 2.1 Retain shortcut mapping lookup and validate the mapped Steam app ID as a positive supported integer
- [x] 2.2 Render the native Community section with the mapped Steam app ID
- [x] 2.3 Reset native component identity when the mapped app ID changes so stale loader state is not retained
- [x] 2.4 Preserve Steam's original shortcut Community content for absent or invalid mappings
- [x] 2.5 Preserve the original content when native component discovery is unavailable
- [x] 2.6 Do not retain a plugin-managed Community API fallback

## 3. Remove superseded replica implementation

- [x] 3.1 Remove direct `appcommunityfeed` fetching and custom feed request lifecycle state
- [x] 3.2 Remove custom Community feed response types used only by the replica
- [x] 3.3 Remove custom feed card components and item-variant rendering
- [x] 3.4 Remove row packing, local pseudo-masonry layout, sizing hints, and replica-specific CSS
- [x] 3.5 Remove the custom published-file details modal and its component-only utilities
- [x] 3.6 Remove shared helpers or fetcher code only after confirming no remaining callers
- [x] 3.7 Preserve the QAM mapping UI, mapping persistence, tab registry, and shortcut-only Steam Tabs patch

## 4. Reconcile specifications

- [x] 4.1 Update the main `community-tab-content` specification after implementation validation
- [x] 4.2 Reconcile `add-community-item-comment-threads` so it records that the native feed owns the published-file modal and comments
- [x] 4.3 Confirm no active specification still requires the removed custom feed or details renderer
- [x] 4.4 Reconcile the unimplemented `youtube-video-link` proposal so native video behavior remains authoritative

## 5. Validation

- [x] 5.1 Run targeted Prettier checks for affected TypeScript, TSX, and OpenSpec files
- [x] 5.2 Run `npx tsc --noEmit`
- [x] 5.3 Run `npm run build`
- [x] 5.4 Confirm static searches find no direct runtime `appcommunityfeed` request, custom row packer, custom feed cards, or custom details modal
- [ ] 5.5 Manually verify no mapping and invalid mapping preserve Steam's original Community empty state
- [ ] 5.6 Manually verify a valid mapping renders Steam's native Community section and loads additional content
- [ ] 5.7 Manually verify width changes, focus navigation, guides, artwork, and screenshots behave natively
- [ ] 5.8 Manually verify voting, reporting, awards, content preferences, and native navigation follow Steam permissions
- [ ] 5.9 Manually verify the native published-file modal renders comments, names, avatars, and older-comment pagination
- [ ] 5.10 Manually verify changing or removing a mapping does not retain stale native content
- [ ] 5.11 Manually verify simulated resolver failure remains contained to the replacement Community tab

## 6. Shortcut-scoped YouTube fallback

- [x] 6.1 Reuse the discovered native Community video component instead of adding another module lookup
- [x] 6.2 Override `PlayVideo` to show the encoded `strVideoID` in an inline `youtube-nocookie.com` modal player
- [x] 6.3 Call Steam's original method when no usable video ID is present
- [x] 6.4 Reference-count shortcut installations and restore the original property descriptor on final cleanup
- [x] 6.5 Guard each patched invocation with the shortcut Community wrapper marker so concurrent normal Steam instances delegate to the original method
- [ ] 6.6 Manually verify shortcut videos play inline while ordinary Steam-game videos retain original behavior
