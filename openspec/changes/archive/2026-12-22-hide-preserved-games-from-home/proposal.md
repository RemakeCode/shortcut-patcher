# Proposal

## Why

Preserved Steam entries appear installed and can occupy Home's Recent Games ahead of games the user actually plays. Keep preserved entries available in the library while excluding them from this Home presentation by default.

## What Changes

- Exclude the mapped Steam AppID of every mapping with `saveToSteam === true` from Home's Recent Games and its associated background games input.
- Use one Home wrapper with a shared filtering policy applied to both inputs, retaining Steam's native carousel and background components.
- Apply the policy by default, without a setting or ownership check. Users remain responsible for removing preservation and related plugin configuration when they acquire a game through Steam.
- React to mapping changes and restore native behavior on plugin unload; pass through safely if Steam's render structure is unsupported.
- Preserve library availability, manifests, app details, and other plugin integrations. Accept fewer cards after filtering Steam's capped list.

## Capabilities

### New Capabilities

- `preserved-home-visibility`: Home-only filtering of explicitly preserved entries, including live updates, native component behavior, compatibility fallback, and cleanup.

### Modified Capabilities

None. Existing preservation and App Details requirements retain their scope.

## Impact

Frontend Home route integration, backend-state subscriptions, and plugin lifecycle registration/cleanup. No backend API, manifest format, dependency, ownership policy, or settings schema changes. Validation requires the production integration running in Steam CEF, including focus and running-game cases.
