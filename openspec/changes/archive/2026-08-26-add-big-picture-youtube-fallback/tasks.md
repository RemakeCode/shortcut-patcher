## 1. Durable setting and settings UI

- [x] 1.1 Add the default-disabled Big Picture YouTube fallback field to the Go durable settings model,
  state migration, settings update handler, and focused backend tests; verify `go test ./...` passes from
  `backend/src`.
- [x] 1.2 Expose, validate, hydrate, and update the setting through the frontend backend-state service and
  `useSettings`; verify `npx tsc --noEmit` passes.
- [x] 1.3 Add the QAM toggle labeled `Use fallback YouTube player in Big Picture` with Community-video fallback
  help text; verify toggling persists across a plugin reload and defaults to disabled for legacy state.

## 2. Big Picture Community video fallback

- [x] 2.1 Refactor the Community video patch's eligibility and refcounted lifecycle so mapped shortcuts remain
  eligible and every Steam App Details title classified as a game can opt in when enabled, without changing
  their tabs or mapped data; verify original playback is delegated for disabled, non-eligible, or ID-less
  activations.
- [x] 2.2 Update the App Details patch so it mounts the video-fallback lifecycle for a mapped shortcut or,
  when the setting is enabled, for any title Steam classifies as a game; pass unmodified tabs through for the
  setting-only game path, and verify the original `PlayVideo` descriptor is restored after the final eligible
  page unmounts.
- [x] 2.3 Preserve the existing `youtube-nocookie.com` modal, origin referrer policy, responsive layout, and
  iframe cleanup; verify TypeScript compilation and `npm run build` pass.

## 3. Manual validation

- [x] 3.1 In Big Picture, verify an enabled setting opens the fallback modal for a Steam title classified as a
  game and for a mapped shortcut's native Community video.
- [x] 3.2 Verify that disabling the setting restores native game-title behavior, an ID-less video delegates to
  Steam, and Desktop Steam's Community Hub remains unmodified.
