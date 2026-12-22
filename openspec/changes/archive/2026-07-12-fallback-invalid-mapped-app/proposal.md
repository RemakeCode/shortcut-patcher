# Fallback invalid mapped app IDs

## Why

A numeric mapping can pass local AppID validation while referring to no Steam app. Steam's
`RequestAppDetails` may remain pending for that case, leaving Your Stuff on a spinner and
allowing Community to render an empty native view.

## What Changes

- Add a bounded, identity-checked mapped app-details request helper.
- Use it in Game Info and Your Stuff so an unresolved mapping returns to the original tab.
- Verify the mapped app before rendering Community's native section.

## Impact

- Affects mapped shortcut rendering only.
- Invalid numeric mappings take at most the configured bounded request time before fallback.
