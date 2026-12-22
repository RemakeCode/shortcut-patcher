# backend-state-service Specification

## Purpose

TBD

## Requirements

### Requirement: Supervise the Go backend through Decky's lifecycle

The system SHALL use the Python Decky plugin only to start, monitor, and stop the packaged Go
backend process.

#### Scenario: Plugin starts successfully

- **WHEN** Decky invokes the plugin's main lifecycle method
- **THEN** Python SHALL resolve the packaged Go binary under
  `decky.DECKY_PLUGIN_DIR/bin/gsp-backend`
- **AND** it SHALL start the binary in a new process session
- **AND** Go SHALL use its fixed loopback address and resolve `state.json` inside the inherited
  `DECKY_PLUGIN_SETTINGS_DIR`
- **AND** it SHALL NOT hardcode `/home/deck` or require root ownership of the settings directory
- **AND** it SHALL retain the child process handle

#### Scenario: Plugin unloads

- **WHEN** Decky unloads or reloads the plugin
- **THEN** Python SHALL request graceful Go shutdown and wait for a bounded timeout
- **AND** it SHALL force-stop the process only if graceful shutdown does not complete
- **AND** no orphan backend process SHALL remain

### Requirement: Persist mappings and settings in Go

The system SHALL treat the Go storage layer as the only authoritative persistence layer for shortcut
mappings and plugin settings. The durable store SHALL use a versioned JSON file; it SHALL NOT require
SQLite or another embedded database.

#### Scenario: State file is absent

- **WHEN** the backend starts without an existing state file
- **THEN** it SHALL expose an empty mapping list and default settings
- **AND** it SHALL not read browser storage or `shortcuts.vdf`

#### Scenario: Mapping is saved

- **WHEN** the frontend submits valid shortcut and mapped Steam AppIDs
- **THEN** Go SHALL atomically persist the mapping
- **AND** the response SHALL contain the complete updated durable state

#### Scenario: Setting is updated

- **WHEN** the frontend changes a supported setting
- **THEN** Go SHALL atomically persist the new value
- **AND** the frontend SHALL update its snapshot from the successful response

#### Scenario: Durable state is written

- **WHEN** a valid mapping or setting mutation is accepted
- **THEN** Go SHALL serialize the complete durable state as JSON
- **AND** it SHALL replace the previous state atomically
- **AND** the file SHALL remain readable after a backend restart

#### Scenario: Persisted state is malformed

- **WHEN** an existing state file cannot be validated
- **THEN** the backend SHALL report the error
- **AND** it SHALL not silently replace the file with defaults

### Requirement: Expose a bounded Chi loopback API

The Go backend SHALL expose versioned JSON routes through Chi and listen only on its configured
loopback address.

#### Scenario: Request is valid

- **WHEN** the frontend sends a supported request with a valid body and identifiers
- **THEN** the router SHALL dispatch it to the corresponding state or runtime handler
- **AND** it SHALL return a JSON response with an appropriate status code

#### Scenario: Request is invalid

- **WHEN** a request has invalid identifiers, unknown fields, an oversized body, or malformed JSON
- **THEN** the backend SHALL return a structured client error
- **AND** it SHALL not mutate durable or runtime state

#### Scenario: Request originates outside the Steam loopback UI

- **WHEN** a browser origin is not in the configured Steam loopback allowlist
- **THEN** the backend SHALL not grant it cross-origin access

### Requirement: Hydrate frontend state before mapped patches

The frontend SHALL hydrate its synchronous mapping and settings registries from Go before installing
mapping-dependent Steam patches.

#### Scenario: Backend state loads

- **WHEN** the initial state request succeeds
- **THEN** the frontend SHALL publish the returned mappings and settings to subscribers
- **AND** it SHALL install mapping-dependent patches using that snapshot

#### Scenario: Backend state is unavailable

- **WHEN** initial hydration fails
- **THEN** mapping-dependent patches SHALL remain uninstalled
- **AND** ordinary Steam behavior SHALL remain unchanged
- **AND** the panel SHALL expose a retryable unavailable state

### Requirement: Exchange temporary route achievements through scoped browser storage

The frontend SHALL use scoped same-origin `localStorage` entries for cross-context achievement route
payloads without treating them as durable mappings or settings.

#### Scenario: Route payload is registered

- **WHEN** an active mapped shortcut registers its achievement route data
- **THEN** the frontend SHALL retain the payload under the mapped app ID
- **AND** another eligible asynchronous CEF consumer SHALL be able to retrieve it

#### Scenario: Registration ends

- **WHEN** the mapped registration is replaced, unmounted, or torn down
- **THEN** the frontend SHALL delete the corresponding scoped storage entry

#### Scenario: Route payload is absent

- **WHEN** no scoped route-achievement payload exists
- **THEN** the patched consumer SHALL delegate to Steam's original achievement behavior

### Requirement: Discover shortcuts from Steam's live app store

The frontend SHALL use Steam's live app store rather than parsing `shortcuts.vdf`.

#### Scenario: Mapping panel mounts

- **WHEN** the shortcut mapping panel mounts
- **THEN** it SHALL derive shortcut AppIDs and names from Steam's current app-store collection

#### Scenario: Panel lifecycle is retained by Decky

- **WHEN** validation shows that closing the panel does not unmount it
- **THEN** the frontend SHALL add a bounded refresh mechanism for live shortcut changes
- **AND** temporary lifecycle diagnostics SHALL be removed before release
