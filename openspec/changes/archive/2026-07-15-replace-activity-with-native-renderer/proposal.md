## Why

The per-game Activity tab (`WhatsNew`) on a shortcut receives only shortcut section gates that its
native child does not consume. Steam's native Activity child was verified to render mapped-game
announcements correctly when supplied mapped details, a mapped overview, and the `activity` gate.

Steam also has two native achievement presentations in Activity. `UserNews.GetUserNews` supplies
persistent dated achievement events, while the post-game summary store supplies a time-bounded
recent-session spotlight. Both native paths were successfully populated in CEF with the adapted
Sentinel achievement data already used by Your Stuff. CEF validation also established Steam's
shortcut-specific screenshot and clip identities and confirmed their native post-game event shapes.

## What Changes

- Register `WhatsNew` as a shortcut-only replacement that reuses Steam's original Activity outer
  wrapper and child.
- Render mapped announcements through Steam's native `activity` section.
- When the existing Sentinel setting is enabled, overlay mapped Sentinel unlocks onto
  `UserNews.GetUserNews` as native persistent achievement events with matching display metadata.
- Feed recently unlocked Sentinel achievements into Steam's native post-game summary presentation.
- Feed recent local shortcut screenshots and clips into the same isolated native summary session.
- Scope every response/store override to an active mapped shortcut Activity route and restore all
  wrapped methods during teardown or plugin reload.
- Preserve the original shortcut Activity content for missing or invalid mappings, changed native
  contracts, and mapped-detail failures.

## Capabilities

### New Capabilities

- `activity-tab-content`: Render mapped native announcements, optional Sentinel-backed native
  achievement activity, and recent local shortcut media.

### Modified Capabilities

- `shortcut-tab-injection`: Register the `WhatsNew` replacement through the existing shortcut-only
  tab-content contract.

## Impact

- `src/tabs/app-details-patch.tsx`: adapt Steam's complete native App Details tabs tree for mapped shortcuts.
- `src/tabs/activity-tab/activity-patch.ts`: retain the scoped native Activity patches used by the centralized wrapper.
- `src/tabs/your-stuff-tab/` and `src/shared/`: expose or extract the final mapped achievement-data
  provider so Activity does not depend on visiting Your Stuff first.
- `src/index.tsx`: install and clean up scoped UserNews and post-game summary integrations.
- No backend, credentials, new dependency, or Library Home What's New modification.
