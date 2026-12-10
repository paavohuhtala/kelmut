---
name: ui-design-copy
description: Kelmut's rules for UI design, interaction and user-visible copy. Load before any UI or UX work: components, styling, layout, labels, empty states, errors, tooltips, menus, onboarding, default themes, mockups and prototypes.
---

# UI design & copywriting

Kelmut is a tool. The app chrome stays out of the way so the user's slides are what stands out. Every element must help the user orient, understand state, or act next. If something only shows that it was possible to build, delete it.

## Copy

Write literal, plain copy with nouns and verbs. Name the thing or the action.

- Labels say what happens: "Duplicate slide", "Export PDF", "Split horizontally".
- Headings name the place: "Decks", "Theme", "Speaker notes". Don't greet the user, and don't write taglines or slogans.
- Don't use stock verbs: elevate, supercharge, unleash, streamline, empower, unlock, transform, seamless, intuitive, effortless.
- Don't use "not just X, it's Y" contrast formulas.
- Don't explain the obvious. A button labeled "Add image" needs no hint sentence below it. Add help text only when the action has a non-obvious consequence.
- A disabled control keeps its normal label. It doesn't become an instruction like "Select a slide to delete". Disable it, or hide it when it never applies in the context.
- Say nothing about the implementation. Users don't care about IndexedDB, Yjs, CRDTs, service workers, React or "local processing". Describe their data in their terms: "Saved", "Available offline", "Not synced".
- Don't turn internal field or variable names into labels.
- Error messages say what failed and what the user can do: "Couldn't read this image. Try PNG, JPEG or WebP."

### Banned characters and forms in visible copy
- Em dashes (—). Use a period, comma or parentheses. En dashes are fine only in numeric ranges.
- Semicolons.
- Center dots (·) and other decorative separators between items. Use layout, spacing or line breaks.
- Emoji anywhere in the UI.
- Exclamation marks, except in rare, real warnings.
- Title Case for long labels. Use sentence case ("Export as PDF").

## Visual design

- **Every flourish needs a motive.** Animation, gradient, shadow, border and blur are allowed only when they communicate state, hierarchy or spatial relationships. "It looked too plain" is not a reason.
- **No tactical furniture.** Don't put monospace uppercase eyebrows above headings, numbered section tags ("01 / Overview"), `//` prefixes or fake terminal text. Use monospace only for code and real identifiers.
- **Badges and status dots mark real exceptions.** Show nothing for a normal, permanent state, so no "Saved" pill that is always there, "Active", "Live" or "Ready". Show state only when it is abnormal or in progress: "Offline", "Couldn't save", "Uploading 3 images". Pulse or spin only while work is actually happening.
- **Avoid useless tags.** Don't add labels, chips or counts that repeat what is already visible.
- **Structure with whitespace and type, not boxes.** Use spacing, alignment, type scale and a hairline divider when needed. Don't nest cards in cards or build grids of identical bordered cards. Give the slide canvas the space and keep panels compact.
- **Palette.** Use neutrals with one deliberate accent for focus, selection and primary actions. Don't use default indigo/violet (`#6366f1`, `#8b5cf6`), diagonal gradients or blurred aurora blobs.
- **Avoid the "tasteful AI" trap as well.** Don't reach for cream backgrounds, Fraunces/Playfair with JetBrains Mono, or terracotta and sage accents. Pick the look from the job, which is a precise, fast editing tool.
- **Icons.** Use one consistent single-weight icon set (Lucide), and only where an icon is faster to recognize than a word or space is tight. Icon-only buttons need a tooltip and an accessible name.
- **Motion in the chrome** is short (100 to 200 ms) and functional, showing where something came from or went. Respect `prefers-reduced-motion`.

Deck themes are user content and may be expressive. The rules above still apply to their defaults. Each bundled theme needs a reason to exist beyond "looks nice", and none should be the statistical average.

## Interaction

- **One path per feature.** A feature has one obvious place. The exceptions are consistent, app-wide patterns: context menus, the command palette and keyboard shortcuts. These mirror existing actions and never add actions of their own.
- **Prefer direct manipulation** on the slide over inspector forms when the result is visual: split, resize with snapping, drag between slots.
- **Make the safe action easy and the destructive action undoable** rather than confirmed. Use confirmation dialogs only for actions that can't be undone.
- **Contextual over global.** The inspector shows only what applies to the current selection.
- **Simplify whenever you can.** When building or reviewing UI, look for controls, steps or options that can be removed, merged or inferred, and suggest the simplification to the user.

## Pre-ship check
For every screen or component you touch:
1. Can each visual element name the state or hierarchy it communicates?
2. Does any string mention the implementation, restate its control, or use a banned word or character?
3. Is there a badge, dot or tag for a normal state?
4. Is any box there only to group things that spacing could group?
5. Does this feature now have two entry points that aren't a consistent pattern?
6. Does it work with the keyboard, have accessible names, and hold up with reduced motion?
