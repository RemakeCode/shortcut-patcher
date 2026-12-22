# Design

## Context

CEF confirmed that the native library tile excludes `BIsModOrShortcut()` from its compatibility overlay. Steam's combined badge reads controller categories and packed hardware compatibility from an overview. The temporary test mapping rendered that native component correctly while selection opened `/library/app/3997566745`.

## Goals / Non-Goals

**Goals:** Patch the homepage overlay with native components and keep derived metadata local to the badge.

**Non-Goals:** Altering shortcut app types, global overview identity, Proton settings, library collection overlays, or owned-game rendering.

## Decisions

- Discover Steam's native badge, hardware context/display hook, React root renderer, and tile CSS by structural/source predicates rather than fixed webpack IDs or obfuscated export names. Mount independent React roots in existing mapped shortcut icon slots and pass each tile's native hardware provider value. Read the tile's app and provider from its React ancestry without modifying fibers. A debounced document observer discovers new/replaced tiles; backend snapshot changes add or remove roots. CEF showed that patching the memoized tile function does not refresh retained fibers reliably during unload/reinstall, so the final implementation leaves Steam's renderer untouched.
- Reuse shared Store metadata and compatibility report requests. Clone the shortcut overview for badge consumption only, supplying mapped categories and packed reviewed compatibility. Keep the original tile props and global overview untouched. This avoids the identity changes made by the game-details overview helper.
- Subscribe the overlay manager and badge components to backend snapshots. Cancel obsolete async results on disable, remap, removal, or unmount. Native components choose hardware display mode and adapt controller icons. Unload disconnects the observer, clears scheduled scans, unmounts all roots, removes hosts, and unsubscribes from backend state.
- Persist `showShortcutCompatibilityIcons` as a boolean with direct decoding and strict unknown-field validation. New installs default to enabled, explicit false values survive restarts, and the frontend requires a boolean value. No legacy settings handling is needed.

## Risks / Trade-offs

- Steam internals can change → fail discovery safely with a single warning, retain native tiles, and validate through CEF.
- Async metadata can become stale → scope loaded state to mapped AppID and ignore canceled requests.
- Shared rendering can affect unrelated views → inject only into recent-game shortcut overlays with a valid mapping; leave native badges on owned games unchanged.
- Plugin reloads can retain tiles → independent roots can be unmounted immediately, including their subscriptions; reinstall scans the retained native tiles without needing navigation or changing native functions.

## Deployment Plan

Deploy frontend and backend together. New installs default to enabled; persisted values are read directly. Disabling the setting restores ordinary tiles. No migrations are needed because the plugin has no users.
