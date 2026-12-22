## Why

Sentinel unlock timestamps are passed into the synthetic native achievement collection, but the visible unlocked Your Stuff summary retains the public catalog order. Steam therefore presents injected achievements in definition order instead of its expected most-recent-first order.

## What Changes

- Order the visible unlocked Your Stuff summary by descending valid Sentinel unlock timestamp.
- Keep missing, zero, and equal timestamps stable in their original public-catalog order.
- Leave the full achievement route, locked previews, hidden-achievement collection, and native Steam-owned collections unchanged.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `your-stuff-tab-content`: Present Sentinel-backed visible unlocked achievement highlights in most-recent-first order.

## Impact

- `src/shared/utils/mapped-achievements.ts`: sort only the synthetic `vecHighlight` collection after Sentinel state has been merged.
- Native Your Stuff summary presentation for mapped, non-owned games with Sentinel enabled.
