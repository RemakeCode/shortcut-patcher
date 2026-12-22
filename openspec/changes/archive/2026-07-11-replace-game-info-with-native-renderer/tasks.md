## 1. Registry contract

- [x] 1.1 Define shared replacement props containing the shortcut app ID and original Steam tab content
- [x] 1.2 Pass each registered replacement its original `tab.content`
- [x] 1.3 Register Steam's `GameInfo` tab without changing the Tabs patch control flow

## 2. Native Game Info replacement

- [x] 2.1 Extract shared mapped Steam app ID parsing for Community and Game Info
- [x] 2.2 Validate and reuse the original outer Game Info element and native child
- [x] 2.3 Load mapped details through `appDetailsStore.RequestAppDetails`
- [x] 2.4 Restore the shared `Fetcher` and load/cache numeric Store category IDs through it
- [x] 2.5 Clone the source overview prototype and descriptors, overriding only writable mapped fields and `m_setStoreCategories`
- [x] 2.6 Clone the native child and outer wrapper with mapped data
- [x] 2.7 Show a neutral Steam loading state for valid mappings and preserve original shortcut Game Info on contained failures
- [x] 2.8 Centralize the shared normal Spinner sizing in a reusable loading component

## 3. Validation

- [x] 3.1 Run Prettier, TypeScript, build, and diff validation
- [x] 3.2 Manually verify mapped details, artwork, metadata, compatibility, quick links, and feature icons
- [x] 3.3 Manually verify missing/invalid mappings and failed requests preserve shortcut Game Info
- [x] 3.4 Manually verify ordinary Steam games remain unchanged
