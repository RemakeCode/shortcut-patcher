## Why

The shortcut Community tab currently recreates Steam's Community feed with plugin-managed requests, card variants, row packing, local CSS, focus behavior, and a custom details modal. Although the result closely resembles Steam, it remains a partial copy and requires repeated HTML and CSS investigation whenever Steam changes its layout.

The installed Steam client already exposes the actual App Details Community section as a React component. That component accepts an app ID and owns the same feed loading, responsive layout, content filtering, focus behavior, voting, reporting, awards, media presentation, and published-file modal used by Steam games. Reusing it removes the largest source of visual drift and duplicated behavior in the plugin.

## What Changes

- Discover Steam's native App Details Community section through guarded webpack-module inspection based on component behavior rather than module IDs or minified export names.
- Render the native Community section with the mapped real Steam app ID when a shortcut mapping exists.
- Let the native component own Community feed requests, vote-state requests, pagination, responsive row construction, cards, content preferences, interactions, and published-file details.
- Preserve the existing shortcut-to-Steam-app mapping UI and Steam Tabs content patch.
- Preserve Steam's original shortcut Community content when no mapping exists or the native component cannot be resolved.
- Remove the plugin-managed Community feed fetcher, custom feed types and state, card components, row-packing logic, local replica styling, and custom published-file modal that become redundant.
- Reconcile the active custom comment-thread change because the native Community renderer already opens Steam's CommunityStore-backed published-file modal.
- Patch the native Community video action only while shortcut Community content is mounted so YouTube videos play in an in-Steam iframe modal when Steam's disabled iframe loader cannot play them.

## Capabilities

### New Capabilities

- _(none)_

### Modified Capabilities

- `community-tab-content`: Replace the plugin-recreated Community feed with Steam's native App Details Community renderer while retaining shortcut mapping and fallback behavior.

## Impact

- **`src/tabs/community-tab/community-tab.tsx`**: Reduce to a thin mapping, native-component resolution, and fallback wrapper.
- **`src/tabs/community-tab/community-section-native.ts`**: Resolve the native module and install a reference-counted, shortcut-scoped video action override with cleanup.
- **`src/tabs/community-tab/components/`**: Remove custom feed-card components that are no longer rendered.
- **`src/tabs/community-tab/community-details-modal.tsx`**: Remove the custom modal because the native feed opens Steam's own published-file modal and native comment thread.
- **`src/shared/types.ts`**, **`src/shared/utils/row-packer.ts`**, and related helpers: Remove types and layout helpers used only by the custom feed.
- **`src/shared/fetcher.ts`**: Remove or simplify only if no remaining caller requires it.
- **`openspec/changes/add-community-item-comment-threads/`**: Reconcile or supersede the custom modal integration without losing the requirement that comments remain Steam-native.
- **`openspec/changes/youtube-video-link/`**: Supersede the unimplemented custom click-handler proposal because the native component owns video behavior.
- No new dependencies, backend behavior, API keys, route patches, or global lifecycle listeners.

## Out of Scope

- Copying or stabilizing Steam's internal Community component API.
- Making the native feed read-only or suppressing actions Steam permits for the current user.
- Reimplementing a second feed when Steam's component cannot be found.
- Replacing the shortcut mapping UI or persistence mechanism.
- Changing Community content for ordinary Steam games.
