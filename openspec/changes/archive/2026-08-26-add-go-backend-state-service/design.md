## Context

The frontend currently stores two durable records in Steam CEF `localStorage`:

- `game-shortcut-patcher.mappings`
- `game-shortcut-patcher.settings`

It also uses `game-shortcut-patcher.route-achievements.<appid>` as a temporary same-origin bridge
between Steam CEF contexts. This scoped bridge remains in browser storage because it is ephemeral,
already proven across the relevant CEF contexts, and does not make browser storage authoritative for
user configuration. Several native patch callbacks require synchronous mapping access, so the
frontend must retain an in-memory snapshot even after durable persistence moves to Go.

The shortcut list itself comes from `window.appStore.allApps`. Steam has already selected the active
account, calculated shortcut AppIDs, and applied current in-memory changes. Reading
`shortcuts.vdf` in the backend would duplicate those responsibilities and may observe stale data.

## Goals / Non-Goals

**Goals:**

- Make Go the only persistence owner for mappings and settings.
- Remove browser-storage reads and writes for durable mappings and settings.
- Preserve synchronous mapping reads inside Steam patches after initial hydration.
- Exchange route-achievement snapshots across CEF contexts through scoped same-origin storage.
- Start and stop the Go process through Decky's Python lifecycle without orphan processes.
- Keep the API local, versioned, validated, and small.

**Non-Goals:**

- Parse or write `shortcuts.vdf`.
- Discover, add, remove, or edit Steam shortcuts from Go.
- Process artwork or inspect Steam installation files.
- Migrate existing `localStorage` data.
- Expose the backend outside loopback.
- Replace Decky's Python plugin lifecycle.

## Decisions

### 1. Python is a supervisor only

`Plugin._main()` SHALL resolve the packaged Go executable under
`decky.DECKY_PLUGIN_DIR/bin/gsp-backend` and start it in its own process session.
The Go process SHALL use the plugin's fixed loopback address and resolve the durable state file as
`state.json` inside the inherited `DECKY_PLUGIN_SETTINGS_DIR`. Neither process SHALL hardcode
`/home/deck` or another installation-specific path. Decky creates the per-plugin settings directory
for the host user (typically `deck:deck`), so the non-root Python plugin and its Go child can write
there without changing ownership or permissions.

Python SHALL retain the subprocess handle while allowing stdout/stderr to inherit Decky's logging
environment. `Plugin._unload()` SHALL terminate the process group, wait for a bounded timeout, and
force-stop the group only if it does not exit. Uninstall SHALL not delete persisted state unless a
later product requirement explicitly requests that behavior.

Python SHALL not implement mapping, settings, or API forwarding methods.

### 2. Go exposes a Chi-routed loopback API

The Go binary SHALL use `github.com/go-chi/chi/v5` with the standard `net/http` server and bind only
to a plugin-specific fixed `127.0.0.1` address shared by the Python launcher and frontend constant.
Startup SHALL fail clearly if that address is unavailable. The router SHALL provide JSON content
types, bounded request bodies, centralized error logging without payloads, panic recovery, and an
explicit Steam loopback-origin CORS policy. Routine successful requests SHALL not be logged because
the frontend may poll while App Details is open.

The first API surface SHALL be:

```text
GET    /api/v1/state
PUT    /api/v1/mappings/{shortcutAppId}
DELETE /api/v1/mappings/{shortcutAppId}
PATCH  /api/v1/settings

```

Unknown JSON fields SHALL be rejected. AppIDs SHALL be validated as positive unsigned 32-bit
decimal values represented as strings at the API boundary.

### 3. Go owns only durable configuration

The durable file SHALL contain only schema-versioned user configuration:

```json
{
  "version": 1,
  "mappings": [
    {
      "shortcutAppId": "2900811662",
      "steamAppId": "3489700"
    }
  ],
  "settings": {
    "showUnlockedAchievements": false
  }
}
```

The `mappings` and `settings` packages SHALL own their respective models and validation. The
`storage` package SHALL combine them into the versioned document, serialize mutations through a
mutex, write a sibling temporary file, flush and close it, then atomically rename it over the state
file. A missing file SHALL produce the default document. Malformed persisted data SHALL return a
startup error rather than silently overwriting it.

Route-achievement payloads SHALL remain in scoped same-origin `localStorage` entries. They SHALL be
removed when their registration is replaced, unmounted, or torn down and SHALL never be written into
the Go settings file.

### 4. Frontend hydration precedes mapping-dependent patches

The frontend SHALL request `GET /api/v1/state` once during plugin initialization. The mapping and
settings modules SHALL expose synchronous snapshots backed by `useSyncExternalStore`, plus explicit
hydration state. Mapping-dependent App Details, Activity, artwork, and achievement patches SHALL be
installed only after successful hydration.

The Decky panel MAY render a bounded loading or backend-unavailable state during hydration. There
SHALL be no local persistence fallback. If the backend is unavailable, the plugin SHALL leave
Steam's native behavior unchanged and allow a retry instead of installing patches with empty state.

Mutation endpoints SHALL return the complete updated durable state. The frontend SHALL update its
snapshot only from a successful backend response so Go remains authoritative.

### 5. Native callbacks read an in-memory mapping registry

Synchronous Steam callbacks cannot make network requests. All mapping checks in artwork, Activity,
and route integration SHALL use one shared hydrated mapping registry rather than each module parsing
storage independently.

The achievement response path MAY read a scoped route snapshot from same-origin `localStorage` when
its module-local registry has no payload. Registration replacement, unmount, and plugin teardown
SHALL delete the corresponding entry.

### 6. Steam remains the shortcut discovery authority

`useShortcuts` SHALL continue filtering Steam's live `window.appStore.allApps` collection by the
shortcut app type. The backend SHALL validate stored identifier syntax but SHALL not decide whether
a shortcut currently exists.

A temporary component lifecycle diagnostic SHALL confirm whether Decky unmounts the mapping panel
when it closes. If it does, the existing mount-time snapshot refresh is sufficient. If it does not,
the implementation SHALL add the smallest Steam-store-aware refresh mechanism. Temporary logs SHALL
not remain in the completed change.

## Failure Handling

- Go startup failure: Python logs the error; frontend hydration fails visibly; Steam patches remain
  uninstalled.
- Invalid API request: return a structured `400` response without changing state.
- Atomic write failure: retain the previous file and in-memory durable state.
- Route payload missing: delegate to Steam's original achievement behavior.
- Backend shutdown: stop accepting requests, drain the HTTP server, and exit within Python's
  timeout.

## Possible Edge Cases

- The frontend may issue its first request while Go is between process startup and listener
  readiness. A short bounded retry is sufficient; this is not part of the normal state flow.
- Decky may restart the frontend while the already-running Go process retains its loaded state. The
  frontend simply hydrates again from the same API.
- Decky may stop both processes together. Python's bounded shutdown remains the owner of child
  cleanup.

## Validation

- Go unit tests cover validation, default loading, malformed files, atomic persistence, concurrent
  mutations, and HTTP handlers.
- Python lifecycle testing confirms clean start, reload, graceful stop, and forced-stop fallback.
- Frontend testing confirms hydration, mapping/settings mutations, backend-unavailable fallback,
  absence of durable `localStorage` state, and scoped route-payload cleanup.
- CEF testing confirms mapped Activity, artwork, achievement navigation, and panel shortcut refresh
  still behave as before.
