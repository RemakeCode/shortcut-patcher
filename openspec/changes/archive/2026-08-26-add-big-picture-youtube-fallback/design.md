## Context

See [proposal.md](proposal.md) for motivation. The existing video patch discovers Steam's native Community
video component and temporarily replaces its shared `PlayVideo` descriptor while mapped shortcut Community
content is mounted. It deliberately delegates a normal Steam game's activation to Steam, and the App Details
tabs wrapper currently returns the original tabs before mounting any plugin component for a normal Steam game.

The plugin is a Decky Big Picture UI plugin. The fallback is therefore scoped to the client surface in which
the plugin is running; it must not modify Desktop Steam's separate Community Hub renderer.

## Goals / Non-Goals

**Goals:**

- Preserve the existing mapped-shortcut fallback.
- Let an opt-in setting extend the fallback to every Steam App Details title classified as a game in Big Picture.
- Keep the native player authoritative for every ineligible activation and restore it cleanly.
- Persist the setting compatibly with pre-setting state files.

**Non-Goals:**

- Detect, diagnose, or work around a Gamescope, SteamOS, or Chromium defect.
- Replace YouTube links outside Steam's native App Details Community video component.
- Change the desktop Steam Community Hub or add a custom Community feed.

## Decisions

### Persist one extension setting alongside the existing plugin settings

Add a boolean durable-state field, defaulting to `false`, and expose it through the existing settings service,
hook, and QAM panel. Existing saved state must decode with the zero-value default.

This reuses the established settings endpoint and serialization pattern rather than adding a separate storage
path. The new setting controls only the extension to owned App Details pages; mapped shortcut behavior remains
available as it is today.

### Mount a lightweight game-title video-fallback host through the existing App Details wrapper

Keep the mapped shortcut tab adaptation untouched. Extend the App Details wrapper so that, when the setting is
enabled, every title Steam classifies as a game can mount only the video-patch lifecycle host while passing
Steam's original tabs and data through unchanged. Eligibility is therefore `mapped shortcut OR (setting enabled
AND Steam classifies the title as a game)`. The host must not fetch mapped data, register activity, replace
tabs, or require a mapping.

An always-on prototype patch was rejected because it could affect unrelated Steam UI surfaces. Removing only
the shortcut route guard was rejected because owned pages never currently mount the video patch and would make
the patch's scope implicit.

### Keep activation eligibility explicit and reference-counted

The video patch will retain behavioral discovery, complete property-descriptor restoration, and refcounted
cleanup. It will distinguish:

1. mapped shortcut Community content, which remains eligible; and
2. an App Details Community activation for a Steam title classified as a game, eligible only while the opt-in
   host is mounted.

Every other component instance, an unusable video ID, a disabled setting, and cleanup after the final eligible
host unmounts delegates to or restores Steam's original method. The direct `youtube-nocookie.com` iframe and
modal cleanup behavior remain unchanged.

### Make the setting take effect in the active Big Picture session

The setting host reacts to backend-state updates. Enabling it mounts the game-title lifecycle path on the current
or next eligible App Details render; disabling it removes that path and restores Steam's descriptor once no
eligible shortcut or game-title host remains. No plugin reload or Steam restart is required.

## Risks / Trade-offs

- [Steam changes the Community video component shape] → Keep the existing guarded behavioral discovery and
  delegate to native playback when it cannot be resolved.
- [A shared prototype affects another mounted Community instance] → Keep eligibility tied to an active,
  refcounted App Details host and delegate every instance outside that boundary.
- [The setting changes while a modal is open] → Do not tear down an already-open modal; apply the setting to
  subsequent activations and preserve normal modal unmount cleanup.
- [Desktop and Big Picture UI contexts differ across Steam releases] → Validate in both contexts; the patch is
  installed only through the Decky Big Picture UI path and does not patch Desktop Steam's Community Hub.

## Migration Plan

1. Deploy the added optional setting with a disabled default.
2. Existing settings files load without migration because a missing boolean is treated as disabled.
3. Roll back by disabling the setting; the final host cleanup restores Steam's original video method. Removing
   the release leaves the stored setting harmless to earlier plugin versions.
