# Proposal

## Why

When a shortcut is removed and its mapping is preserved in Steam, the library page remains visible but its runtime shortcut identity is gone. Steam consequently has no playtime or achievement data for the preserved AppID, even though the plugin retains lifetime playtime and Sentinel unlock state.

## What Changes

- Extend playtime presentation to eligible preserved mappings, including Steam Home and the preserved library page.
- Load retained achievement data for preserved pages early enough to populate Your Stuff before Steam decides whether to render its achievement section.
- Reuse the native Activity integration to present Sentinel unlock events for preserved mappings.
- Restrict preservation presentation to mappings explicitly marked `saveToSteam`; retain populated native Steam data even when the user preserves a game they own.
- Support the October 2026 achievement-set beta's query-based Your Stuff and full achievement page for both active shortcuts and preserved entries, retaining the legacy format for current clients and beta Activity cards.

## Capabilities

### New Capabilities

- `preserved-entry-presentation`: define the explicit preservation opt-in shared by native integrations after a source shortcut disappears.

### Modified Capabilities

- `shortcut-playtime-presentation`: add persisted playtime presentation for eligible preserved entries while retaining the existing setting gate.
- `your-stuff-tab-content`: adapt achievements for eligible preserved entries and populate the summary before its render gate is evaluated.
- `activity-tab-content`: support Sentinel achievement Activity events for eligible preserved entries.

## Impact

Frontend playtime projection, mapped App Details and achievement route adapters, the Your Stuff achievement lifecycle, and native Activity registration and cleanup. No backend schema or ACF state change is required; saved mapping playtime and Sentinel state are the existing data sources.
