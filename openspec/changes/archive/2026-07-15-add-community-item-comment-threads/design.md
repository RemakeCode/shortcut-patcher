## Context

The earlier implementation proved that Steam's native `CommunityStore.ThreadStore.FindOrLoadThreadByPublishedFileID` path and native comment component correctly render comments, names, avatars, Steam formatting, and pagination. The full native Community feed uses this same path when a card opens published-file details.

Because the plugin now renders Steam's entire Community section, retaining a custom card activation path and details modal would be an unused duplicate.

## Goals / Non-Goals

**Goals:**

- Ensure mapped Community items use Steam's native published-file modal.
- Preserve CommunityStore-backed comments, personas, formatting, pagination, and permissions.
- Keep the plugin free of parallel comment/profile data paths.

**Non-Goals:**

- Resolve or render individual comments in plugin code.
- Override Steam's published-file modal or permitted actions.
- Maintain the removed custom details modal as a fallback.

## Decision

**Delegate item details and comments to the native Community feed.** Steam's Community card handler resolves published-file details, constructs the owner SteamID, calls CommunityStore for the published-file thread, and opens the native modal with the native comment component. The plugin only supplies the mapped app ID to the native Community section.

## Risks / Trade-offs

- The behavior depends on unsupported SteamUI internals, but it removes a second unsupported component lookup and custom modal integration from plugin code.
- Native Steam controls can change or expose actions according to Steam permissions; this is intentional.

## Validation Strategy

- Confirm no plugin-owned details modal or comment/persona service remains.
- Manually open native artwork, screenshot, and guide items.
- Confirm names, avatars, formatting, older-comment pagination, and permitted actions render correctly.
