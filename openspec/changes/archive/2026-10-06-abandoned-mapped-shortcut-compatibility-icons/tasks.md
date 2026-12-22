# Tasks

## 1. Setting and persistence

- [x] 1.1 Add the default-enabled Go setting and PATCH support; verify explicit false persistence, unrelated settings, and malformed state with Go tests.
- [x] 1.2 Add frontend validation, settings hook, and QAM toggle; verify TypeScript and IDE diagnostics.

## 2. Native tile overlay

- [x] 2.1 Implement native component discovery and scoped homepage overlay with derived metadata, reactive settings/mappings, async cancellation, and unload cleanup; verify the built implementation through CEF.
- [x] 2.2 Integrate plugin lifecycle and document the setting and behavior; verify no shortcut identity or global metadata changes.

## 3. Integration verification

- [x] 3.1 Run TypeScript, Rollup, formatting, Go tests, IDE build, and strict OpenSpec validation; record outcomes.
- [x] 3.2 Verify CEF hover, selection, disable/re-enable, remap/removal, missing data, and cleanup behavior; record results and any limits.
