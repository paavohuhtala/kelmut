# Kelmut

A local-first, browser-based presentation editor. Slides are structured content (a layout tree of typed blocks), and the theme decides how they look. See [docs/PLAN.md](docs/PLAN.md) for the architecture and phases.

## Tooling
- Node through **fnm**. Run `fnm use` (or `fnm install --lts` first) before node commands. The project pins its version in `.node-version`.
- **pnpm** is the package manager. Don't use npm or yarn, and don't commit other lockfiles.
- The application lives at the repository root. `prototypes/` is a separate package with its own dependencies, kept as a record of what the prototype phase found (`prototypes/README.md`). Don't import from it. Port with tests instead.
- Checks: `pnpm check` (typecheck, oxlint, oxfmt check, Vitest). `pnpm format` formats with oxfmt and applies oxlint's fixes. `pnpm test:e2e` runs Playwright in Chromium against a dev server on port 5199, and `pnpm test:firefox` runs them in Firefox. `pnpm exec playwright test` runs both. `pnpm test:offline` builds the app and checks it works offline, against a preview on port 5198. `pnpm build` also builds the service worker.
- CI (`.github/workflows/ci.yml`) runs on pushes to `main` and on pull requests: `pnpm check`, `pnpm build`, both browsers and `pnpm test:offline`. Run both browsers before pushing. A Firefox-only failure is still a failure.
- Port 5173 is the user's own dev server, with their real decks. Don't edit decks there. Check changes on port 5199, which keeps separate storage, preferably with throwaway Playwright screenshot specs. Parallel Playwright runs share port 5199 and stop each other's server, so a separate run needs its own port.
- `/?sheet` renders the built-in decks in every theme and variant, for checking renderer and theme changes.

## UI and copy
- Load the `ui-design-copy` skill before any UI, UX or user-visible text work, including mockups, prototypes and default themes.
- Visible copy never uses em dashes, semicolons, center dots or emoji. Don't explain the obvious, and don't add tags or status dots for normal states.
- Suggest UI/UX simplifications when you see them. A feature gets one visible control. See the `ui-design-copy` skill for what doesn't count as a second path.

## Tests
- Unit tests sit next to their module as `*.test.ts`. End-to-end tests go in `e2e/`.
- Unit-test logic: menu contents, layout and edge rules, presenting steps. End-to-end tests cover wiring and user journeys, and don't repeat what a unit test asserts.
- Each end-to-end test pays for a fresh browser context and the sample deck. Write one test per user story that continues from each step's end state, not one test per assertion.
- Keep a test separate when its setup differs (several tabs, an installed clock, patched browser APIs), when it needs a Firefox skip, or when an early failure would hide unrelated coverage.
- Use the helpers in `e2e/` (`open.ts`, `saved.ts`, `pasteImage.ts`). They handle the browsers' differences.
- A Firefox skip says why. A test must never pass in Firefox without testing anything.
- With two windows open, bring a window to the front before typing in it. Wait for an editor to have focus before pasting into it, as `startTyping` in `e2e/text.spec.ts` does.

## Communication
- No time estimates in plans, docs or messages. Describe scope and order instead.
- Build new features straight in the app, not as prototypes in `prototypes/`. Work in small increments and stop for review after each one: propose the order, build the first, report and ask to commit, then continue.

## Code
- Keep comments minimal. Comment only on intent the code can't express: a non-obvious constraint, a workaround, a "why". Don't write comments that restate a name or describe what the code obviously does.
- Names carry meaning. Rename rather than annotate.
- Refactor continuously. When you find duplicated logic, needless complexity or inconsistent patterns near your change, fix them (or flag them if the change would be large).
- All deck mutations go through the typed ops in `src/model/ops.ts` inside a single Yjs transaction each, so they stay undoable and testable.
- The renderer is shared by the editor, thumbnails, presenter and print. Don't fork it per mode. Use the `mode` prop.
- Menus and the command palette are built by pure functions in `src/editor/menus.ts`. Add actions there, with unit tests.
- Windows and tabs refer to slides by id, never by index. Every open tab of a deck stays in sync (`src/store/tabSync.ts`), so anything that changes deck state must work with two tabs open.
- When something takes over the keyboard, such as presenting, it also cancels the browser's default actions. The browser's own undo otherwise reaches back into the last edited field.
