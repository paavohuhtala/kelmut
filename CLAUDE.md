# Kelmut

A local-first, browser-based presentation editor. Slides are structured content (a layout tree of typed blocks), and the theme decides how they look. See [docs/PLAN.md](docs/PLAN.md) for the architecture and phases.

## Tooling
- Node through **fnm**. Run `fnm use` (or `fnm install --lts` first) before node commands. The project pins its version in `.node-version`.
- **pnpm** is the package manager. Don't use npm or yarn, and don't commit other lockfiles.
- The application lives at the repository root. `prototypes/` is a separate package with its own dependencies, kept as a record of what the prototype phase found (`prototypes/README.md`). Don't import from it. Port with tests instead.
- Checks: `pnpm check` (typecheck, oxlint, oxfmt check, Vitest). `pnpm format` formats with oxfmt and applies oxlint's fixes. `pnpm test:e2e` runs Playwright against a dev server on port 5199. `pnpm test:firefox` runs them in Firefox. `pnpm test:offline` builds the app and checks it works offline, against a preview on port 5198. `pnpm build` also builds the service worker.
- Unit tests sit next to their module as `*.test.ts`. End-to-end tests go in `e2e/`.
- `/?sheet` renders the sample deck in every theme and variant, for checking renderer and theme changes.

## UI and copy
- Load the `ui-design-copy` skill before any UI, UX or user-visible text work, including mockups, prototypes and default themes.
- Visible copy never uses em dashes, semicolons, center dots or emoji. Don't explain the obvious, and don't add tags or status dots for normal states.
- Suggest UI/UX simplifications when you see them. A feature gets one path, except for consistent patterns (context menu, command palette, shortcuts).

## Communication
- No time estimates in plans, docs or messages. Describe scope and order instead.

## Code
- Keep comments minimal. Comment only on intent the code can't express: a non-obvious constraint, a workaround, a "why". Don't write comments that restate a name or describe what the code obviously does.
- Names carry meaning. Rename rather than annotate.
- Refactor continuously. When you find duplicated logic, needless complexity or inconsistent patterns near your change, fix them (or flag them if the change would be large).
- All deck mutations go through the typed ops in `src/model/ops.ts` inside a single Yjs transaction each, so they stay undoable and testable.
- The renderer is shared by the editor, thumbnails, presenter and print. Don't fork it per mode. Use the `mode` prop.
