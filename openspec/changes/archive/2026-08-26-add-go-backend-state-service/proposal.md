## Why

Shortcut mappings and plugin settings are currently persisted in Steam CEF `localStorage`. That
makes browser state the source of truth and forces native Steam patches to read durable serialized
data directly. The plugin needs one process-owned state service for durable configuration that
survives CEF reloads. The temporary cross-context achievement payload remains in `localStorage`
because it is already a proven same-origin bridge and is not authoritative user configuration.

Decky still requires the Python plugin lifecycle, so `main.py` will remain a small supervisor that
starts and stops a bundled Go process. The Go process will own persistence and expose a bounded
loopback API to the frontend.

## What Changes

- Add a statically built Linux Go backend under `backend/src` and route its loopback HTTP API with
  `github.com/go-chi/chi/v5`.
- Keep `main.py` limited to resolving the packaged binary, starting it with
  `decky.DECKY_PLUGIN_SETTINGS_DIR`, and stopping it without leaving an orphan process.
- Persist shortcut mappings and settings in a versioned JSON file using validated, atomic writes.
- Keep native achievement-route snapshots in scoped `localStorage` entries for cross-CEF consumers
  and remove them when their registration ends.
- Hydrate frontend mapping and settings stores from Go before installing mapping-dependent Steam
  patches, then update those stores from mutation responses.
- Remove durable mapping and settings persistence and fallback reads from `localStorage`. This is a
  new application state model; no legacy migration path is provided.
- Continue discovering shortcuts through Steam's live app store. The backend does not parse or
  modify `shortcuts.vdf`.
- Temporarily instrument the shortcut panel mount/unmount lifecycle, verify whether reopening the
  panel refreshes `useShortcuts`, and remove the diagnostic before completion.

## Capabilities

### New Capabilities

- `backend-state-service`: Supervise a Chi-based Go loopback service that owns persistent mappings,
  settings, and ephemeral cross-CEF route payloads.

### Modified Capabilities

- `shortcut-custom-artwork`: Resolve mapping-based artwork from the hydrated in-memory mapping
  snapshot instead of browser storage.
- `activity-tab-content`: Validate active mappings from the hydrated Go snapshot while retaining the
  scoped same-origin achievement-route bridge.

## Impact

- `main.py`: becomes the Go process supervisor.
- `backend/`: adds the Go module, Chi router, mapping/settings models, JSON storage, HTTP handlers,
  tests, and build output contract.
- `src/index.tsx`: coordinates backend hydration with Steam patch installation and teardown.
- `src/shared/hooks/useShortcutMappings.ts` and `src/shared/hooks/useSettings.ts`: become subscribers
  to backend-hydrated in-memory stores.
- `src/shared/shortcut-custom-artwork.ts` and `src/tabs/activity-tab/activity-patch.ts`: stop reading
  durable mappings from `localStorage`; the achievement route patch retains only its temporary
  cross-context payload.
- Packaging gains a Linux AMD64 Go binary and a small runtime dependency on Chi.
