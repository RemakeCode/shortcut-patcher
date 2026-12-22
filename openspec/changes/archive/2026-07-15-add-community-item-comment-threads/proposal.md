## Why

Community items need Steam's complete published-file details and comment experience, including correct threads, author names, avatars, formatting, permissions, and pagination. Runtime validation confirmed Steam's native published-file modal obtains these threads through CommunityStore and renders them with its native comment component.

The plugin now delegates the complete Community feed to Steam's native App Details Community section. That section already opens the native published-file modal, so a plugin-owned details modal or comment integration is no longer needed.

## What Changes

- Preserve the requirement that mapped Community items open Steam-native published-file details and comments.
- Let Steam's native Community renderer own published-file selection, modal creation, CommunityStore thread lookup, author personas, formatting, and pagination.
- Remove the parallel plugin-owned details modal and direct native-comment wrapper.
- Avoid plugin-managed comment, profile, or persona requests.

## Capabilities

### New Capabilities

- `community-item-comment-threads`: Community items opened from the native feed use Steam's native published-file modal and CommunityStore-backed comments.

### Modified Capabilities

- `community-tab-content`: Steam's native Community renderer owns item activation and details.

## Impact

- No dedicated plugin comment service, persona service, details modal, response types, or pagination state remains.
- The native Community renderer supplies the behavior transitively.
- No new dependencies, backend behavior, API keys, or lifecycle patches.

## Out of Scope

- Making Steam's native comments read-only.
- Reimplementing Steam's modal, comments, personas, emoticons, or permissions.
- Providing a custom details fallback if Steam's native renderer is unavailable.
