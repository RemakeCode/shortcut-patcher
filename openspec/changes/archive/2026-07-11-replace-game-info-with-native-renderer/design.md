## Context

Steam creates the shortcut Game Info tab as an outer App Details content wrapper whose child is the native Game Info renderer. The observed child accepts:

- `details`
- `overview`
- `bSuppressTransition`
- `setSections` (present but unused by the observed build)

The renderer owns the details card, developer/publisher/franchise metadata, SteamOS compatibility, quick links, collections, and the right-hand Store feature list.

For mapped non-owned apps, `appDetailsStore.RequestAppDetails(appid)` successfully returns native app details, while `appStore.GetAppOverviewByAppID(appid)` remains null because `appStore` is a library-only cache. The public Store app-details response supplies feature category IDs but not a Steam `AppOverview` instance.

## Goals / Non-Goals

**Goals:**

- Render the mapped game's native Game Info presentation for shortcuts.
- Preserve Steam's current renderer and wrapper rather than discover a second webpack module or reproduce its HTML.
- Support mapped apps that are not owned in the current Steam library.
- Restore native Store feature icons from public category IDs.
- Preserve the original shortcut content as a contained fallback.

**Non-Goals:**

- Insert synthetic overview objects into `appStore.m_mapApps`.
- Recreate Steam's Game Info layout or quick links.
- Populate Steam tag IDs from Store genre IDs.
- Alter ordinary Steam-game App Details tabs.

## Decisions

### 1. Pass original content through the tab registry

The Tabs patch SHALL pass `originalContent: tab.content` to every registered replacement. Community may ignore it. Game Info SHALL validate and reuse the original outer element and its native child.

This is more stable than a second webpack search because Steam has already selected the correct renderer for the current build and context.

### 2. Clone the native elements

Game Info SHALL clone the original native child with mapped `details` and `overview`, then clone the original outer wrapper with that child. The original `setSections`, transition behavior, parent, and App Details navigation context remain intact.

If either element or its source overview has an unexpected shape, the original content SHALL render unchanged.

### 3. Use Steam's details lifecycle

Mapped native details SHALL load through `appDetailsStore.RequestAppDetails(appid)`. The component SHALL ignore stale asynchronous results after unmount or mapping changes. Steam's method owns its temporary registration and unregisters after details resolve.

### 4. Build a prototype-preserving overview clone

Because non-owned apps do not enter `appStore`, Game Info SHALL clone the shortcut overview with its original prototype and property descriptors, then override only fields proven writable by the console probe:

- mapped identity and display fields;
- game app type fields;
- subscription and playtime fields from native details;
- `m_setStoreCategories` from Store category IDs.

The implementation SHALL NOT assign getter-only fields such as `store_category` or controller-support getters. Steam derives those values from `m_setStoreCategories`.

### 5. Fetch Store categories without custom UI data

The wrapper SHALL request `https://store.steampowered.com/api/appdetails` through the shared `Fetcher`, retain only numeric category IDs, and cache successful requests per mapped app ID. Store category descriptions and genres are not required by the renderer.

### 6. Separate loading from fallback content

A valid mapped Game Info tab SHALL render a neutral `Spinner` inside Steam's original outer content wrapper until mapped details and Store categories are ready. This prevents the shortcut's old details from flashing before mapped native content.

No mapping, invalid mapping, request failure, stale response, or invalid native element shape SHALL preserve the original shortcut Game Info content as the contained fallback.

## Data Flow

```text
Steam tabs[]
   |
   +-- GameInfo original content ---------------------------+
   |                                                        |
   +-- tab registry --> GameInfoTab(shortcut id, original)  |
                              |                             |
                              +-- mapping --> mapped app id |
                              +-- RequestAppDetails --------+--> native child clone
                              +-- Store category request ---+       |
                              +-- source overview clone ------------+
                                                                    |
original outer wrapper clone <--------------------------------------+
```

## Risks / Trade-offs

- Steam may change the original element nesting. Mitigation: validate the outer and child elements and fall back unchanged.
- Steam may make additional overview properties getter-only. Mitigation: restrict overrides to probe-verified writable fields and never mutate the source instance.
- Store category requests may fail offline. Mitigation: keep the shortcut's original Game Info content authoritative on failure.
- A mapped app may have no Store response. Mitigation: treat missing data as fallback rather than rendering partial native content.
