## 1. Backend build and lifecycle

- [x] 1.1 Add the Go module under `backend/src` with Chi v5 and a reproducible Linux AMD64 static build that outputs to `backend/bin`.
- [x] 1.2 Implement the Go process entry point, loopback server configuration, signal handling, and graceful HTTP shutdown.
- [x] 1.3 Replace the Python scaffold with a bounded subprocess supervisor that starts `decky.DECKY_PLUGIN_DIR/bin/gsp-backend` in a new process session without CLI flags, hardcoded Deck paths, or ownership changes, lets Go resolve `state.json` from inherited `DECKY_PLUGIN_SETTINGS_DIR`, and stops the process group without orphaning.
- [x] 1.4 Add lifecycle validation for start, Decky reload, graceful stop, and forced-stop fallback.

## 2. Durable state service

- [x] 2.1 Define the versioned mapping/settings state schema and strict AppID/request validation.
- [x] 2.2 Implement default loading, malformed-file failure, mutex-protected mutations, and atomic JSON persistence.
- [x] 2.3 Add Chi handlers for state retrieval, mapping upsert/removal, and settings updates.
- [x] 2.4 Add unit and HTTP tests for validation, persistence failures, concurrency, and response shapes.

## 3. Cross-context route data

- [x] 3.1 Retain scoped same-origin `localStorage` route-achievement payloads.
- [x] 3.2 Keep route payloads isolated from durable Go mappings and settings.
- [x] 3.3 Remove route payloads explicitly when their registration ends or the plugin dismounts.

## 4. Frontend backend integration

- [x] 4.1 Add typed backend state/API clients using the shared fetcher and explicit hydration/error states.
- [x] 4.2 Refactor mapping and settings external stores to hydrate from Go and update only from successful mutation responses.
- [x] 4.3 Delay mapping-dependent Steam patch installation until hydration succeeds and provide retryable panel feedback when it fails.
- [x] 4.4 Replace synchronous mapping `localStorage` reads in artwork, Activity, and achievement integration with the shared hydrated registry.
- [x] 4.5 Preserve native fallback behavior when scoped route-achievement data is missing.
- [x] 4.6 Remove durable mapping/settings `localStorage` calls and verify there is no migration or durable browser-storage fallback.

## 5. Shortcut panel lifecycle

- [x] 5.1 Add temporary mount/unmount diagnostics to the mapping panel and validate Decky's close/reopen behavior.
- [x] 5.2 If the panel remains mounted, add the smallest bounded refresh path for Steam's live shortcut collection.
- [x] 5.3 Remove the temporary lifecycle diagnostics and confirm the panel reflects shortcut additions, removals, and renames after reopen.

## 6. Validation

- [x] 6.1 Run `go test ./...`, frontend TypeScript validation, Prettier, plugin build, and diff checks.
- [x] 6.2 Verify mappings and settings survive CEF and Decky reloads and scoped route-achievement entries are removed during registration teardown.
- [x] 6.3 Verify mapped Activity, announcement modals, achievement navigation, custom artwork, Your Stuff, Community, Game Info, Back, and Play remain functional.
- [x] 6.4 Verify backend failure leaves ordinary Steam behavior intact and does not install partially hydrated mapping patches.
