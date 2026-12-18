# Kelmut: a web-native presentation editor

## Context
Google Slides, PowerPoint and Keynote make good-looking decks fiddly. You drag boxes to pixel positions, styling drifts from slide to slide, and animation setup is manual. Kelmut flips this: **a slide is structured content (a layout tree of typed blocks), and the theme decides how it looks.** Users choose *what* goes on a slide and *roughly how it is arranged*. The theme handles typography, spacing, color and motion. The app is local-first, works offline, and a backend is optional.

Decisions so far: local-first PWA (IndexedDB plus file export/import), a 16:9 logical canvas that is ready for other ratios, React + TypeScript, and an MVP of edit + present + themes.

The prototype phase is done. `prototypes/` holds the Split tree editor that won over two other layout models, plus prototypes for the document store, themes and motion, scale, paste and keyboard editing. `prototypes/README.md` records what each one found. This plan describes the application built from those results.

**Deferred past the MVP:** PDF export and printing, advanced image options, syntax highlighting, backend and multi-user editing, sharing, and presenter view. The presenter view and image cropping are built since. See Phases for where things stand.

## Product principles
1. **No absolute positioning.** Layout is a tree of splits and layers. Ratios snap to ¼, ⅓, ½, ⅔ and ¾.
2. **The theme is the single source of style.** Fonts, type scale, spacing, palette, image treatment and motion all come from the theme. Per-slide choice is limited to a theme **variant** (default and inverted now, later accent and image background), never per-element colors or fonts.
3. **Purpose-built blocks** instead of generic text boxes: heading, text, image, quote, code. Later diagram, chart and expandable.
4. **Motion without setup.** The theme defines entrances per content kind and the slide transition. Users get one toggle per element, "Reveal on click", and the order follows the layout. Content shared by consecutive slides moves between them on its own.
5. **Interactive-first presenting.** A printable fallback comes after the MVP.
6. **Accessible output.** Semantic HTML, reading order = layout order, prompts for alt text, contrast-checked themes, reduced-motion support, and full keyboard control.

## Architecture

### Stack
Vite + React 19 + TypeScript, **Yjs** as the document store (undo, persistence, future sync and history), **ProseMirror** via `y-prosemirror` for rich text, `y-indexeddb` for persistence, `vite-plugin-pwa` for offline, Vitest + Playwright for tests, oxlint and oxfmt for linting and formatting. Self-hosted OFL fonts through Fontsource (no CDN, so it works offline). Node through fnm, pnpm as the package manager.

### Document model (`src/model/`)
One Y.Doc per deck:
```
meta:   Y.Map { title, theme, created, updated }
slides: Y.Array<Y.Map { id, root: LayoutNode, variant?, hidden?, notes? }>
blocks: Y.Map<id, Y.Map { kind, reveal?, ...fields, content?: Y.XmlFragment }>
shelf:  Y.Array<{ blockId, sourceSlideId, sourceTitle }>

LayoutNode = Split  { id, dir: 'row' | 'col', sizes: (number | 'band')[], children }
           | Layers { id, children: [background, foreground] }
           | Slot   { id, blockId?, role?: 'title', accepts?, prefer?, edge?: 'bleed' | 'inset', emphasis?, align? }

Block = heading { content }               content is ProseMirror JSON in a Y.XmlFragment
      | text    { content }
      | image   { src: 'asset:<sha256>', alt, caption?, crop?: { x, y, zoom } }
      | quote   { content, attribution }
      | code    { code }
      (each block: { id, reveal? }, and every kind but image also shrinkToFit?)
```
- A slide stores its layout tree as one plain value. Trees are small, so concurrent layout edits to one slide resolve to the last writer. Slots reference blocks by id in the deck-wide `blocks` map, so moving content between areas, slides and the shelf only rewrites references, and text keeps its own fragment and edit history wherever it goes.
- **Ops** (`ops.ts`) are pure functions on a plain deck snapshot. The store writes the difference back in one Yjs transaction, which is one undo step. Reads keep a cached snapshot per block and per slide. At 300 slides a read after a one-slide change takes under 1 ms and a write a few ms.
- **Undo:** one `Y.UndoManager` covers deck ops and text. Each deck op is its own step, typing merges within a short pause, and leaving a text ends its step. A small plugin replaces y-prosemirror's undo plugin, which can't share a manager, and restores the selection on undo and redo.
- **Layouts** (`layouts.ts`) are presets that create a layout tree, named by arrangement: Title, Section, Heading and content, Two columns, Three columns, Side by side, One area, Title over background. Any area takes any content, and a soft image preference marks the side and background areas. Users can change the tree freely afterwards.
- **Role areas and content areas.** A role area (the slide title, later caption or attribution) only takes its kind, so an image can't replace a title. Only layouts create role areas. Every other area is a content area that takes any block, with an optional soft preference that picks the first add button and guides mapping when switching layouts, but never blocks a drop. Splitting always creates content areas. Headings in content areas render as subheadings.
- **Layout mapping order** when switching layouts: role areas first, then preferences, then any free content area. Headings only go to the title role. The rest goes to the shelf.
- **Shelf:** a deck-wide tab in the bottom panel, next to Speaker notes. It holds content set aside from slides, labelled with its source slide, and becomes the deck's media bin for images, snippets, code files and links. Image areas pick from it through a media picker, which also guarantees the same asset reference for magic transitions.
- **Edge-to-edge is per area.** The layout sets each area's default, the content type decides whether it can bleed at all (images can, text keeps its margin), and the user can override it. Ratios measure the whole slide, so a ½ split is exactly the middle. Each area pads itself: the theme margin on slide edges, half the gap toward an inset neighbour, the full gap toward a bleeding neighbour, and nothing where it bleeds itself. Neighbouring areas that both bleed meet at the theme's seam, which makes image strips and mosaics.
- **Images:** a crop sets how an image sits in its area, whatever the area's shape. `x` and `y` (0 to 1) are the focal point, lined up with the same point of the area, and `zoom` runs from 0 (the whole image, letterboxed) through 1 (just covering the area) to 5. Older decks stored `fit` and `anchor`, which `cropOf` reads as a crop. Later, with advanced image options: original size, a backdrop for the space a letterboxed image leaves (theme, transparent, palette color or blurred copy), and background removal as a reversible derived asset.

### Rich text
- ProseMirror per block: a flow schema (paragraphs and nested lists) for body text and a one-line schema for headings and quotes, both with bold, italic, inline code and links.
- A list item is one paragraph plus an optional nested list. Tab, Shift+Tab, Enter, Backspace and Delete follow fixed list rules, and adjacent lists of one type merge. A fuzz harness checks the rules.
- Paste keeps structure and drops visual styling. See Clipboard.

### Themes (`src/themes/`)
- A theme is a set of tokens compiled to CSS custom properties. Themes need no rules of their own. The tokens that made three distinct themes:
  - fonts for body, headings, code and quotes
  - heading weight, width, case and tracking, quote weight
  - list marker, cover overlay, image radius and filter
  - type scale, spacing and a palette per variant
  - motion: duration, easing, stagger, an entrance effect per content kind, the slide transition and its duration
- **The three themes**, each with a job:
  - **Clear** (IBM Plex) for reports and working decks.
  - **Editorial** (Source Serif 4 headings, Source Sans 3 body, generous margins, slow fades) for narrative talks read up close.
  - **Signal** (condensed heavy Archivo, dark by default, yellow inverted, fast wipes and pushes) for keynotes on projectors.
- Later, user overrides (accent color, fonts) merge onto the base theme.
- **Text fitting:** step down the theme's type scale (at most 2 steps), then mark the area "Text doesn't fit". Never grow the area. Text shrinks without limit only when its "Shrink text to fit" setting is on. Fitting waits until a slide is actually rendered (see Scale).

### Renderer (`src/render/`), shared by the editor, thumbnails, presenter and print
- Each slide renders into a 16:9 container and uses container-query units (`cqw`/`cqh`), so other ratios can come later without data changes.
- The layout tree maps to CSS Grid and Flex. Blocks are semantic components (`<h1>`, `<figure>`, `<blockquote>`, `<pre>`).
- A `mode` prop switches between `edit | present | thumbnail | print` and controls editability, animation and interactivity. Empty areas render as silhouettes in layout previews.

### Motion (`src/render/motion.ts`)
- Entrances use the Web Animations API with the theme's effect for each content kind (fade, rise, zoom or wipe), staggered in layout order. They play on entering a slide and on each reveal, never when stepping back.
- "Reveal on click" holds an element back until the next click. Later, reveal per list item.
- Slide transitions use the **View Transitions API** with the theme's transition (fade, push or none). Push reverses when stepping back.
- **Magic transition:** content on consecutive slides moves between its positions instead of entering again. Images match by asset reference, text by kind and plain text (block ids can't be used, because a duplicated slide gets new ones). In edit mode, a wand marks each element that moves to or from a neighbouring slide. Making it look right needed: waiting for images to decode, moving the content box rather than the area, layering by role (headings over text over images), and pinning both image crops to the whole picture. Details in `prototypes/README.md`.
- `prefers-reduced-motion` turns entrances and transitions off.

### Editor (`src/editor/`)
- **Deck bar** across the top: deck title, Theme, Present, and later export.
  - **Theme** opens a gallery that shows each theme on the deck's own title slide and one content slide. Hovering a theme previews it on the canvas and rail, Escape restores the current one, and a click applies it as one undo step. Overrides go in the same popover later.
- **Slide rail:** thumbnails, drag to reorder, later sections. A blank slide outline at the end adds a slide like the last one and offers layouts on hover. Thumbnails use `content-visibility: auto`, so off-screen slides cost nothing.
- **Canvas** with a toolbar for Split, Layout and the settings panel toggle.
  - **Layout** names the current layout or "Custom", shows previews built from the slide's content, and previews the hovered layout on the canvas at full size.
  - **Split mode** splits an area where you click, and dividers drag between ratio snaps.
- **Settings panel:** fixed width, closed only explicitly, and only about the selection. Slide settings (variant, hidden) when nothing is selected. Otherwise the selected element's settings: image crop (a preview that opens the cropper), caption, edge-to-edge, alt text, text alignment, shrink text to fit, reveal on click.
- **Bottom panel** with Shelf and Speaker notes tabs sharing one expand and collapse control.
- **Context menus:** areas (element actions such as Clear formatting, then area actions: split into columns or rows, swap with the previous or next area, move to shelf, clear, edge to edge, remove) and slide thumbnails (new slide before and after, move up and down, duplicate, hide, delete). Clear formatting removes inline marks and keeps lists, since lists are structure the theme styles.
- **Command palette** (Ctrl+K, except in rich text where it adds a link) searches the selected area's and current slide's menu items, layouts, themes, view toggles and undo. It mirrors existing actions and has none of its own.
- **Keyboard:** the rail is one tab stop with arrow keys, Home and End. Each area is a tab stop in layout order, focus selects it, Enter goes into its content and Escape comes back out. Dividers are tab stops with arrow keys stepping through the snaps. The menu key and Shift+F10 open the focused element's context menu, and focus returns on close. Alt+arrows swap a focused area's content with the nearest area that takes it, in reading order, and move the focused slide in the rail. Shelf items place with their Place button.

### Clipboard & assets (`src/editor/clipboard.ts`, `src/storage/assets.ts`)
- Images are blobs in their own IndexedDB store, keyed by SHA-256 and referenced as `asset:<hash>`, so an image used twice is stored once and the deck document stays small. Object URLs are released when no longer shown.
- Paste an image → store it as an asset, then fill the selected image area, else the first empty one, else the shelf.
- **Pasted text** is normalised before the schema sees it:
  - Classic Word's paragraph lists, and the levelled flat lists from Word Online and Google Docs, are rebuilt as nested lists.
  - Google Docs' non-bold wrapper is removed, and bold from styles counts only from weight 600.
  - Table rows become one line each, and empty spacer paragraphs are dropped.
  - Links survive only for `http`, `https` and `mailto`.
- **Pasting onto a slide:** text pasted with an empty area selected fills it. With nothing selected, a leading heading fills an empty title area and the rest the first empty content area, so a pasted outline becomes a slide. Later, a longer outline pastes as several slides.
- Internal copy and paste of slides and blocks uses a custom MIME type with JSON, plus HTML and plain fallbacks for pasting into other apps.

### Storage (`src/storage/`)
- One Y.Doc per deck, persisted with `y-indexeddb`, plus a deck index (title, thumbnail, updated) for the home screen.
- A first visit gets two built-in decks: "About Kelmut" (`introDeck.ts`) and the sample deck (`sample.ts`). Development and preview builds offer a reset on the home screen that deletes every deck and image and adds them back.
- Export and import as a `.kelmut` zip: a manifest, the Yjs update, assets by hash, and a readable JSON snapshot.
- A service worker caches the app shell and fonts for full offline use. A new version waits until the user chooses to update.
- CI publishes `main` as a preview on GitHub Pages once its checks pass.

### Presenting (`src/present/`)
- Full screen from the current slide, on a black backdrop with the slide scaled to fit. Present also has a menu: with presenter view, without full screen, or open the presenter view alone.
- Forward: click, Space, Enter, Right, Down, Page Down. Back: right-click, Left, Up, Page Up, Backspace. Home and End jump, a typed slide number and Enter jump to that slide, Escape returns to the editor on the slide you ended on. A click moves on only if the mouse didn't move, so text can be selected.
- B and W cover the audience screen in black or white, and the same key uncovers it. Forward and back uncover it first instead of moving.
- Hidden slides are skipped.
- **Presenter view** in a second window: speaker notes, what comes next, a pausable timer with an optional target time, slides left, and a list of slides to jump to. Both windows read keys the same way and stay in step over a `BroadcastChannel`, finding slides by id (`showLink.ts`).
- Later: touch navigation and an image lightbox.

## Phases
Status: the MVP (phases 0 to 4) and the presenter view (6) are built. Of phase 8, images crop with a focal point and zoom. Syntax highlighting and the rest of the phases are not started.

**MVP**
0. **Setup:** git, Vite, React and TypeScript, linting and formatting, Vitest, Playwright, PWA plugin, folder structure.
1. **Model, store, renderer and themes:** types, ops and layouts with unit tests, the Yjs store with undo, the shared renderer, the three themes, text fitting, a sample deck and a read-only viewer route. Port from the prototypes with tests rather than copying.
2. **Presenting:** navigation, reveals, entrances, slide transitions, magic transitions.
3. **Editor:** deck bar with the theme gallery, rail, canvas selection and keyboard model, layouts and layout changes, split and dividers, settings panel, shelf and speaker notes, rich text with list rules, context menus, command palette.
4. **Assets, clipboard and storage:** asset store, paste, internal copy and paste, multiple decks on a home screen, zip export and import, offline.

**After the MVP**
5. **PDF export and printing:** a print route with `@page { size: 1920px 1080px }` and motion off. Reveals are shown, expandables open or become appendix slides.
6. **Presenter view.** Built.
7. **Version history:** autosave plus named Yjs snapshots, with browse and restore.
8. **Advanced image options and syntax highlighting.** Cropping with a focal point and zoom is built.
9. **Rich blocks:** image labels and callouts, diagrams laid out automatically (ELK), charts, expandable sections.
10. **Optional backend:** Yjs sync server (Hocuspocus), sharing, auth, server-side PDF.
11. **Other ratios and responsive presentations.**

## Key files
- `src/model/`: `types.ts`, `ops.ts`, `layouts.ts`, `tree.ts`, `crop.ts`, and the built-in decks `introDeck.ts` and `sample.ts`.
- `src/store/`: `deckStore.ts`, `tabSync.ts`.
- `src/themes/`: `index.ts`, `clear.css`, `editorial.css`, `signal.css`, `fonts.css`.
- `src/render/`: `Slide.tsx`, `BlockView.tsx`, `ImageCropper.tsx`, `motion.ts`, `magicTransition.ts`, `edges.ts`, `useTextFit.ts`, `ThemeSheet.tsx` (`/?sheet`).
- `src/text/`: `schema.ts`, `listCommands.ts`, `paste.ts`, `undo.ts`, `RichEditor.tsx`.
- `src/editor/`: `Editor.tsx`, `DeckBar.tsx`, `ThemeGallery.tsx`, `Rail.tsx`, `SettingsPanel.tsx`, `BottomPanel.tsx`, `menus.ts`, `CommandPalette.tsx`, `clipboard.ts`.
- `src/present/`: `Presenter.tsx`, `PresenterView.tsx`, `steps.ts`, `controls.ts`, `showLink.ts`, `timer.ts`.
- `src/storage/`: `decks.ts`, `assets.ts`, `deckFile.ts`.
- `src/home/Home.tsx`, `src/route.ts`.

## Verification
- **Unit (Vitest):** model ops (split, merge, ratio snapping, move, layout mapping), store round trips and undo grouping, list rules (the prototype's fuzz harness as tests), paste normalisation (the prototype's Word, Word Online, Google Docs and web page fixtures, plus fixtures captured from the real apps), magic transition matching.
- **E2E (Playwright):** create deck → add slides from layouts → type text → paste image and text → undo and redo → reload (persistence) → go offline and reload → present with reveals → export and import zip round trip.
- **Visual regression:** screenshots of every layout × theme × variant.
- **Performance budget:** a generated deck of 300 slides with 60 photos (the prototype's `?perf` generator). Load under 0.5 s, slide operations under 50 ms, typing within one frame, rail scrolling without long frames.
- **Manual:** `pnpm dev`, then preview in the built-in browser pane. Check full screen presenting in a normal browser window.
