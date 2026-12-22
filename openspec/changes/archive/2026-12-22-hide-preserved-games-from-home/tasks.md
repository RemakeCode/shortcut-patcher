# Tasks

## 1. Home filtering integration

- [x] 1.1 Add a feature-scoped exclusion selector and shared immutable list filter using only explicit `saveToSteam` mappings. Verify duplicate AppIDs, unpreservation, source shortcut identity, retained ordering, and unchanged source arrays with targeted behavior checks; do not add mocked Steam overview regression tests.
- [x] 1.2 Implement guarded Home route/render discovery with stable wrappers and the shared filter applied to both native `games` inputs. Verify in CEF on port 8080 that the built integration excludes preserved candidates from cards and background while retaining native components and ordinary games.
- [x] 1.3 Connect the existing mapping-state subscription and paired plugin registration/cleanup. Verify preservation changes update an already mounted Home, unpreservation/deletion restores eligibility, and unload/reload restores native output without duplicate patches or subscriptions.
- [x] 1.4 Add atomic passthrough for unsupported Home/input shapes and bounded diagnostics. Verify a controlled discovery failure leaves both inputs untouched and does not repeatedly log; document the discovered structural contract and fallback in the feature's maintenance notes.

## 2. Native interaction and scope validation

- [x] 2.1 Inspect parent selection calculations and validate normal Home load and directional navigation in live CEF. Record whether a selection issue actually occurs; per the user clarification, add no special selected-state handling unless a real failure is reproduced. Record any running-game or empty-list scenarios that were not exercised.
- [x] 2.2 Validate Home-to-library-to-App-Details navigation with preserved entries, including their playtime and achievements, and return to Home. Verify native collections, timestamps, manifests, and hidden/private flags are unchanged by filtering; record the tested Steam client version and any untested versions.
- [x] 2.3 Verify explicit preservation remains the only exclusion criterion when the source shortcut returns or ownership is present, using available real state and recording any scenario that cannot be exercised. Confirm no ownership cleanup, settings flag, or manifest prerequisite was introduced.
- [x] 2.4 Verify repeated Home renders and mapping updates preserve wrapper identities and do not introduce avoidable remounts. Record any remaining native image flicker separately from this change's behavior.

## 3. Integration checks

- [x] 3.1 Run `npx tsc --noEmit`, `npm run build`, and `npx prettier --check .`; resolve failures introduced by this change and record results.
- [x] 3.2 Run the final built plugin through its normal Decky load/unload lifecycle in CEF on port 8080 and record acceptance results against the spec. Confirm installation uses ordinary route APIs without debugger scope replacement, hardcoded module IDs, DOM discovery, or fiber inspection; a feasibility probe alone does not complete this task.

Validation evidence and explicitly unexercised scenarios are recorded in `src/home/README.md`. Selection handling was limited according to the user clarification: no special handling without a reproduced failure.
