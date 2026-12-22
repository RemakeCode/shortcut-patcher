# Design: invalid mapped app fallback

## Decision

Wrap `window.appDetailsStore.RequestAppDetails` in one shared helper that:

1. rejects after a short bounded timeout;
2. rejects a missing details result; and
3. rejects a result whose `unAppID` does not match the requested mapped ID.

Game Info and Your Stuff already have failure states that render `originalContent`; they will
consume this helper. Community will wait for the same verification before replacing its original
content, so it cannot render an empty native section for a nonexistent numeric mapping.

## Rationale

Syntactic parsing alone cannot establish that an AppID exists. A single helper keeps the timeout
and result validation consistent across all mapped native tabs while leaving Steam's in-flight
request untouched if it eventually completes.

## Non-goals

- Changing mapping storage or validation UI.
- Cancelling Steam's internal request.
- Treating a temporarily slow but valid request as permanently invalid; the tab can be revisited
  to retry after fallback.
