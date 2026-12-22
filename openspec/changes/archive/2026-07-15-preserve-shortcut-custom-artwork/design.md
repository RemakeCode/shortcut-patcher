## Context

SteamGrid artwork is recognized through an overview's `rt_custom_image_mtime`. Steam's app store builds custom URLs with the same overview's `appid` through `GetCustomVerticalCapsuleURLs`, `GetCustomLandcapeImageURLs`, `GetCustomHeroImageURLs`, and `GetCustomLogoImageURLs`.

Mapped shortcut overviews intentionally use the mapped Steam app ID for content, but their custom artwork files remain under the source shortcut app ID. This produces a mapped-ID custom URL that does not exist and falls back to official art.

Some native layouts, including mapped Activity announcements, consume a vertical capsule in a
fixed event composition where portrait SteamGrid artwork is inappropriate. Those callers may mark
their derived overview to use official mapped-app artwork; that explicit opt-out takes precedence
over the localStorage mapping fallback.

## Design

### Mark derived overviews with their artwork source

Game Info and Your Stuff SHALL add a non-enumerable symbol marker to their derived mapped overview. The marker contains the original shortcut overview and is only used by the artwork adapter.

### Patch only Steam's custom-image URL helpers

The adapter SHALL wrap the four custom-image URL helpers on `window.appStore`. When the overview carries the marker, it SHALL call the original helper with the source shortcut overview. The original helper then produces the exact custom URL Steam would use for the shortcut.

For a separate CEF context where the marker is unavailable, the adapter MAY find the source shortcut through the persisted mapping list, but only when the requested mapped overview is non-owned and the source shortcut has custom images.

The adapter SHALL delegate to the original helper for every other case, including normal Steam games, unmapped apps, source shortcuts without custom art, and official asset fallbacks.

### Lifecycle

The adapter SHALL preserve and restore each original app-store helper. Reload-stable markers prevent stacked wrapper chains if Decky replaces a plugin bundle without running its prior cleanup.

## Risks

- Steam may rename custom-image helpers. The adapter checks method availability and leaves unsupported helpers untouched.
- Steam may change custom-image overview fields. The adapter fails through to the original helper when no usable source overview is available.
