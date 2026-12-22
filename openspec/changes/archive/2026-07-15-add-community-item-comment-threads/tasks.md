## 1. Native ownership

- [x] 1.1 Confirm Steam's native published-file modal uses CommunityStore-backed threads
- [x] 1.2 Confirm native comments display cached author names and avatars
- [x] 1.3 Delegate Community item activation and details to Steam's native Community renderer

## 2. Remove parallel implementation

- [x] 2.1 Remove the plugin-owned published-file details modal
- [x] 2.2 Remove plugin-managed comment request, pagination, and persona resolution paths
- [x] 2.3 Remove comment response types and utilities used only by the custom modal

## 3. Validation

- [x] 3.1 Run targeted formatting checks
- [x] 3.2 Run `npx tsc --noEmit`
- [x] 3.3 Run `npm run build`
- [ ] 3.4 Manually verify native item details and comments after the full native Community feed is enabled
