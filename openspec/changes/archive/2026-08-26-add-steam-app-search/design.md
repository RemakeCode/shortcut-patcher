## Context

The QAM currently exposes a shortcut `Dropdown` followed by a numeric Steam AppID `TextField`.
Users must discover the target AppID outside the plugin, and the panel cannot confirm that the
entered value represents the intended Steam application before saving it.

Steam exposes an unauthenticated application-name search at
`https://steamcommunity.com/actions/SearchApps/{query}`. A response contains up to ten application
records with string AppIDs, names, icons, and capsule logos. The endpoint does not support numeric
AppID lookup and does not expose ordinary browser CORS headers. The Decky frontend can make the
request through the shared `Fetcher` after converting the endpoint with `getExternalResourceURL`.

The panel is narrow, gamepad-focused, and mounted independently of Steam's App Details patches.
Search must therefore remain contained in the QAM component tree, use Decky UI controls, and avoid
changing a mapping until the user explicitly saves.

## Goals / Non-Goals

**Goals:**

- Make selecting a real Steam application the primary way to create a shortcut mapping.
- Start the normal flow automatically from the selected shortcut's display name.
- Keep loading, empty, error, alternate-query, selection, review, and save states bounded and
  gamepad navigable.
- Validate all external response data before it can reach the mapping store.
- Preserve the current mapping schema, persistence API, existing mappings, and removal behavior.

**Non-Goals:**

- Search only applications owned by the current Steam account.
- Proxy search through the planned Go backend.
- Persist Steam result names, icons, logos, or search history.
- Accept arbitrary AppIDs that were not selected from a search result.
- Change shortcut discovery, mapped tab rendering, or Steam route patches.

## Decisions

### 1. Search directly from the Decky frontend

The self-contained QAM search form module SHALL convert the community endpoint with Decky's
`getExternalResourceURL` and call it through the existing shared `Fetcher`. The module SHALL
URL-encode the trimmed query and validate the response as unknown data.

Routing this request through the planned Go state service was rejected because search is
presentation-time external data, not plugin-owned state. A backend proxy would expand the backend's
security and availability responsibilities without improving the mapping contract.

### 2. Automatically search the selected shortcut name

Selecting an unmapped or mapped shortcut SHALL start a debounced search using its current display
name. The normal path SHALL show results directly without first rendering a search field.

The panel SHALL expose a **Search another name** action when results are present and SHALL reveal
the search field automatically when no valid results are returned. The alternate query remains a
name search; there is no raw AppID escape hatch in this change.

### 3. Model asynchronous search as explicit states

The focused shared search hook SHALL expose a discriminated state covering idle, loading, ready,
empty, and error outcomes. The QAM form SHALL provide its local Steam search function to the hook
so transport and response mapping remain feature-contained without introducing a shared-to-QAM
dependency. Queries shorter than two trimmed characters remain idle. A roughly 350 ms debounce
limits requests, an `AbortController` cancels superseded work, and stale responses SHALL NOT
replace newer results.

The hook SHALL release timers and abort active requests when its component unmounts. Search results
MAY be cached in memory by normalized query for the lifetime of the frontend, but search history
SHALL NOT be persisted.

Decky's shortcut dropdown MAY briefly remount the plugin panel while returning a selection. The
panel MAY hand the selected shortcut through one immediate, time-bounded remount, but it SHALL
consume that handoff once and SHALL NOT restore it when the user later reopens the plugin page.

### 4. Validate and normalize each result

A usable result requires:

- an AppID that passes the existing positive unsigned 32-bit decimal validation;
- a non-empty display name;
- an optional non-empty icon string.

Malformed entries SHALL be ignored, duplicate AppIDs SHALL be collapsed, and no more than ten
valid results SHALL be exposed. Missing or failed images SHALL use a compact placeholder without
making the result unselectable.

### 5. Use result buttons followed by explicit review and save

Each result SHALL be a focusable Decky control displaying its icon, application name, and AppID.
Selecting a result SHALL collapse or de-emphasize the result list and render a read-only mapping
summary:

```text
<Steam application name>
AppID <selected AppID>
```

The selected shortcut remains visible in the dropdown immediately above the summary, so repeating
its name inside the narrow review card is unnecessary. The Steam application name SHALL use a
marquee to preserve a single-line layout for long names.

The transient search and review controls SHALL share one subtle card treatment with a rounded
background, `12px 14px` padding, and `8px` internal spacing. The card SHALL remain `8px` below the
shortcut dropdown in both the search-results and final-review states.

The summary SHALL provide actions to change the search selection and to save. Save remains disabled
until a valid result is selected and SHALL update the mapping only when activated. Existing mapping
data remains unchanged through searching, errors, cancellation, or backing out of the form.

The active mapping flow SHALL provide an explicit cancel action. While the flow is active, the
unrelated Sentinel setting SHALL be hidden to keep the narrow panel focused; cancelling or saving
the flow SHALL restore it. Existing mappings and their removal controls remain available throughout
the flow. Each removal control SHALL use a compact Decky `Focusable` control so it participates in
gamepad focus navigation as well as pointer interaction without inheriting Steam's dialog-button
sizing.

### 6. Keep mapping state independent from transient result metadata

Only the existing shortcut AppID and selected Steam AppID SHALL be passed to `setMapping`. Names and
image URLs are transient presentation data and SHALL NOT be added to the persisted mapping schema.
The existing mapping list and removal action remain available below the search form.

## Risks / Trade-offs

- [Steam changes or removes the internal endpoint] → Validate responses, expose retryable failure,
  and never mutate existing mappings on search failure.
- [Shortcut names differ from Steam titles] → Provide the alternate-name search action and reveal
  it automatically for empty results.
- [Fast typing returns responses out of order] → Abort superseded requests and guard state updates
  with effect-local cancellation.
- [An otherwise valid Steam application is not searchable] → Leave raw AppID entry out of the
  initial flow; add an advanced escape hatch only if real-world validation demonstrates a need.
- [External icons fail] → Keep text and AppID usable with a fixed-size placeholder.

## Migration Plan

The UI change does not migrate or rewrite existing mappings. Deploying it replaces only the mapping
creation/edit flow. Rolling back restores the numeric TextField while retaining the same stored
mapping records.
