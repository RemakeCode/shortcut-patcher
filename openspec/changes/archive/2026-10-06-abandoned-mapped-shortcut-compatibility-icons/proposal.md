# Proposal

## Why

Steam hides its native controller and hardware compatibility overlay for shortcuts. Mapped shortcuts can use the mapped game's reviewed Steam metadata to show the same homepage badges as owned games.

## What Changes

- Add an enabled-by-default setting, “Show compatibility icons on mapped shortcuts”.
- Render Steam's native controller and SteamOS/Deck compatibility badges in mapped shortcut homepage tiles.
- Preserve shortcut identity, artwork, playtime, navigation, and launch behavior.
- Clean up the patch on unload and react to settings and mapping changes.

## Capabilities

### New Capabilities

- `shortcut-compatibility-icons`: Setting-controlled native compatibility overlays for mapped shortcut homepage tiles.

### Modified Capabilities

None. The new setting follows the existing backend state service contract.

## Impact

Frontend tile patch, plugin lifecycle, QAM settings, and Go settings persistence/API. Reuses existing Steam metadata loaders and Decky module discovery; adds no dependencies.
