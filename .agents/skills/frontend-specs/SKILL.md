---
name: frontend-specs
description: Rules for creating and editing frontend components in this Decky Loader React plugin. Use when making frontend changes under src/.
---

# Frontend Specs

Use these guidelines when creating or editing frontend code for **Shortcut Patcher**.

## Project context

This frontend is for a Decky Loader plugin, not a standalone web app.

- Source directory: `src/`
- Plugin registration and route patching: `src/index.tsx`
- Side-panel UI entry component: `src/main.tsx`
- Static asset module declarations: `src/types.d.ts`
- Keep logical/feature in their own folder

## Tech stack

- React 19
- TypeScript
- Decky UI via `@decky/ui`
- Decky API via `@decky/api`
- Icons currently use `react-icons`
- Build tooling: Decky Rollup config in `rollup.config.js`

Do not introduce frontend assumptions

## Imports and TypeScript

Follow the existing TypeScript style:

- Prefer type-only imports for types:
  - `import type { FC } from 'react';`
  - `import type { RoutePatch } from '@decky/api';`
    `
- Use the `@/` alias for source imports when consistent with nearby code.
- Avoid adding new dependencies unless they are necessary and compatible with the Decky plugin runtime.
- Keep types specific enough to be useful, but avoid over-engineering abstractions before behavior exists.
- Use meaningful names for variables and arguments.

## React component patterns

- Use functional React components.
- Prefer explicit component types where helpful, e.g. `const MainPage: FC = () => { ... }`.
- Keep components small and focused.
- use lowercase and kebab-case for naming components folder and filenames. hooks should be camelCase
- Prefer Decky UI components from `@decky/ui` for plugin UI consistency.
- Do not add routing patterns intended for browser apps unless Decky plugin navigation explicitly requires them.
- Avoid assuming browser-only APIs are safe in all Decky contexts unless existing code already uses them or behavior is guarded.
- HTTP calls should use the shared fetcher library in shared/fetcher.ts instead of fetch. Only use fetchNoCors from @decky/ui to avoid CORS error.

## Decky plugin lifecycle and route patches

When adding Decky route patches or lifecycle behavior:

- Keep registration and cleanup paired.
- If using `routerHook.addPatch`, remove the same patch in `onDismount` with `routerHook.removePatch`.
- Avoid leaving global listeners, timers, observers, or route patches active after plugin dismount.
- Prefer clear constants for route paths and log prefixes.
- Preserve original route/component behavior unless intentionally changing it.

Example pattern:

```tsx
const registeredPatch = routerHook.addPatch(APP_DETAILS_ROUTE_PATH, appDetailsPatch);

return {
  name: 'Shortcut Patcher',
  content: <MainPage />,
  async onDismount() {
    routerHook.removePatch(APP_DETAILS_ROUTE_PATH, registeredPatch);
  }
};
```

## Styling

This project currently does not have an established SCSS/CSS module structure.

- Project convention is for each component to have its own style if needed and the style has to be CSS if the component been edited allows `className`. Style should be rendered as part of the component
- Follow nearby code when styling existing components.
- Prefer Decky UI primitives and props over custom CSS when possible.
- Use inline styles sparingly and only for simple, local layout needs, matching existing code if appropriate.
- Do not create a global styling system unless the task calls for it.
- If adding styles becomes necessary, keep them minimal and scoped, and update project conventions accordingly.

Example pattern:

```jsx
const style = `
  class-a: {
    height: 55%;
    padding: 2px;
    border: 1px solid #3d4450;
  }
`;
const Component = () => {
  return (
    <>
      <style></style>
    </>
  );
};
```

## Logging and debugging

- Use a consistent log prefix such as `[Shortcut Patcher]` for plugin logs.
- Avoid noisy logs in production-facing UI paths unless they are temporary diagnostics or intentionally useful.
- Remove temporary debugging logs before finishing a polished feature unless the task asks to keep them.

## Generated files and assets

- Do not edit `dist/` directly; it is generated build output.
- Static asset declarations belong in `src/types.d.ts`.
- If adding asset types, keep declarations minimal and consistent with existing module declarations.

## Formatting and validation

Follow `.prettierrc`:

- Single quotes
- JSX single quotes
- `printWidth: 120`
- No trailing commas
- Consistent quoted object properties when quoting is used

For frontend changes, run the most targeted validation that applies:

1. `npx tsc --noEmit`
2. `npm run build` for build-impacting changes
3. `npx prettier --check .` for formatting-sensitive changes

There is currently no dedicated test script in `package.json`.
