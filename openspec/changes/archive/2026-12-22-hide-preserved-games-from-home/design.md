# Design

## Context

See proposal.md for motivation. Steam's Home candidate selection combines local play, purchases, installed games, and recent games before capping the list. Preserved manifests mark entries installed, so changing LastPlayed alone does not move them behind Recent-only games. Testing an uninstalled manifest state removed the tested preserved entry from the library as well.

A CEF feasibility probe registered a normal Decky `/library/home` route patch, wrapped the native Home render boundary, and filtered the `games` props passed to the native Recent Games carousel and background. It demonstrated removal of multiple preserved entries while retaining library and App Details access, live toggling, navigation, and cleanup. CEF evaluated ordinary JavaScript as the transport; installation did not require debugger scope access, hardcoded webpack module IDs, DOM discovery, or React fiber inspection. An earlier debugger-only interception of Steam's private candidate function is not the production approach.

The existing preservation policy explicitly follows `saveToSteam` even when Steam ownership changes or the source shortcut returns. This change follows that same policy.

## Goals / Non-Goals

**Goals:** Introduce a small Home integration using existing state subscriptions and Decky lifecycle APIs. Preserve native child components and stable React identities while changing only their validated list inputs.

**Non-Goals:** Reimplement Steam's ranking, refill its capped list, replace the carousel, alter manifest flags or hidden/private settings, add ownership reconciliation, or fix general Steam image flickering. The overview cloning fix is separate.

## Decisions

### One Home wrapper, one policy, two inputs

Register the Home route patch through `routerHook.addPatch`. Traverse React render output to identify the native Home and Recent Games boundaries using guarded structural discovery. Use stable cached wrappers compatible with the native memoized components; retain their native rendering and hook lifecycle.

At the Recent Games boundary, validate both expected list consumers before modifying either. Apply one shared filter to the carousel `games` input and the associated background `games` input through cloned React elements. Keep the native component types. This is two input applications within one integration, not a single upstream data-source interception. Do not patch global collections or Steam's private candidate function.

Global filtering would affect the library. Replacing the carousel would increase maintenance and focus risk. The ordinary route wrapper was proven accessible through APIs available to a shipped plugin.

### Derive exclusions from the existing mapping state

Build a deduplicated set of valid mapped Steam AppIDs from mappings with `saveToSteam === true`. Subscribe to the existing backend-state service using the established React subscription pattern. Recompute exclusions when mappings change, including deletion and unpreservation. Source shortcut IDs are not added to this set merely because their mappings are preserved.

Do not consult ownership or add a setting. Ownership exceptions would conflict with other preservation integrations and the agreed user-managed configuration lifecycle.

### Keep filtering immutable and narrowly scoped

Filter each native list without mutating it, preserving order. Reuse original elements and arrays when nothing changes where practical. Do not rebuild wrapper component types on each render. Preserve native collection membership and all overview fields.

Filtering follows Steam's capped list; fewer than 20 cards is accepted. Reproducing candidate selection to refill the list is outside this change.

### Guard compatibility and pair cleanup

If boundary discovery or either expected input shape is unsupported, return the original output and log a bounded diagnostic. Avoid partial carousel/background filtering. Remove the registered route patch and every subscription on dismount; clear integration caches and ensure subsequent renders no longer filter. Verify unload/reload with Home already mounted, including any render refresh needed by Decky.

## Risks / Trade-offs

- Steam internal render structure can change → Guard discovery and input shapes, retain a native passthrough, and validate the shipped integration in CEF.
- Calling wrapped native render functions relies on their current React structure → Keep wrappers stable, preserve hook order and memo behavior, and validate mount, update, navigation, and reload paths.
- Parent selection or feature calculations may still use the unfiltered list → Inspect these dependencies during implementation and validate that no excluded entry remains selected through the background or card presentation.
- Native background selection is stateful → Validate normal Home load and directional navigation. The user clarified that hypothetical selected-state edge cases do not justify extra handling; add selection adaptation only if an actual failure is reproduced.
- Filtering after the native cap reduces row length → Accept the shorter row explicitly; do not synthesize replacement candidates.
- Ordinary Steam image fallback may still flicker → Do not claim this filtering resolves the separate image issue; check for additional remounts introduced by this change.

## Migration Plan

No state or manifest migration is needed. Ship the frontend integration enabled by default for existing preserved mappings. Run the built plugin through its normal lifecycle in Steam CEF on port 8080. Validate the acceptance scenarios using current native components; debugger-only substitution and static Steam mocks do not establish production compatibility. Unloading or removing the integration restores native Home behavior.

The earlier preserved-entry manifest experiment is not part of deployment and must not become a production prerequisite. Focus, running-game, empty-list, and alternate Steam-version cases were not established by the feasibility probe and remain implementation validation work.
