# Verification

## Automated checks

- `npx tsc --noEmit`: passed.
- `npm run build`: passed.
- `npx prettier --check .` and `git diff --check`: passed.
- `go test -race ./...` in `backend/src`: passed. Covers explicit false persistence, independent settings updates, and malformed settings.
- IDEA file inspections: no reported warnings or errors in changed frontend files.
- IDEA build: successful; the IDE reports limited build diagnostics, so TypeScript and Rollup are the authoritative frontend checks.
- `openspec validate mapped-shortcut-compatibility-icons --strict`: passed.

## Live CEF verification

Built a temporary IIFE from the actual overlay source and shared metadata loaders. The harness supplied only an in-memory backend snapshot and native Steam module lookup; saved settings and mappings were not changed. The native React renderer, hardware context, controller component, CSS, Store cache, and compatibility endpoint were used in the live client on port 8080.

- The mapped test shortcut (`3997566745` mapped to `2680010`) rendered one controller icon and one blue SteamOS compatibility checkmark on hover. Screenshot: `/tmp/gsp-compatibility-implementation-hover.png`.
- Disabling and re-enabling removed and restored the mapped badge. The owned test game's badge stayed visible, and the two unmapped test entries stayed undecorated.
- Remapping the test shortcut to another game updated the overlay to that game's unknown review status. Removing the mapping removed the badge.
- Selecting the mapped test shortcut opened `/library/app/3997566745`. Its live overview remained a shortcut with compatibility packed value `0`. Only the badge clone carried reviewed metadata.
- A delayed compatibility request for a test app did not create a badge after the feature was disabled, even after the request resolved.
- An unavailable mapped AppID produced no fabricated rating; restoring the valid mapping restored its badge.
- Cleanup removed every test host and backend subscription. Reinstall on the retained homepage immediately restored one badge without duplication.
- Missing native components returned a safe no-op.
- The test was fully cleaned up and the previous page restored.

The full plugin has been built, but not deployed. A physical Steam Deck was not available; Deck display selection delegates to the same native hardware hook and badge component verified in the SteamOS session.
