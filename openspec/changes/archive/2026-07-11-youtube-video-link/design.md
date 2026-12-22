## Context

The native Community component supplies video IDs correctly, but Steam does not insert its YouTube iframe API script in the observed CEF context. The same failure affects normal Steam Community tabs, confirming it is upstream of the shortcut mapping. A direct `youtube-nocookie.com` iframe mounted in Steam's `https://steamloopback.host` document plays successfully when its referrer policy sends the origin.

## Decision

Patch the discovered Community video class only during the shortcut Community wrapper lifecycle. The replacement `PlayVideo` reads `this.props.strVideoID` and uses Decky's `showModal`, which resolves the active Steam render target through `findSP()`. The modal receives a dedicated class with a local responsive width rule, and its `youtube-nocookie.com` iframe fills the resulting 16:9 frame with `referrerPolicy='origin'`. React cleanup blanks and removes the iframe when the modal unmounts. Missing IDs delegate to the preserved original method.

The implementation stores the complete original property descriptor, reference-counts mounted shortcut wrappers, and restores that descriptor after the final cleanup. The method also verifies that the activated instance belongs to a marked shortcut Community wrapper; other Steam video instances always delegate to the original method, including in another window.

## Trade-off

Shortcut videos play in a Steam modal rather than Steam's native component. This avoids the unavailable native iframe API loader while retaining inline playback and does not require restoring custom feed cards.
