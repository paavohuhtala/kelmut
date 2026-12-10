# Editor prototype

A sandbox for the slide editing model, using a sample deck, the default theme and the shared block renderer. The deck is saved in the browser. Open it with `?reset` to start again from the sample deck. Ctrl+Z and Ctrl+Shift+Z undo and redo.

Run it from the repo root:

```powershell
fnm use; pnpm --dir prototypes dev
```

## Decision
Three models were compared: a free split tree, fixed templates with typed regions, and layouts derived from an ordered content list. The split tree won. Templates as typed regions were too rigid once real slides mixed content, and the content-first model needed a second copy of the slide (the content list) to edit order. The split tree keeps templates as starting points and lets direct manipulation (splitting, snapping dividers, swapping areas) cover the rest. The other two are kept in `archive/` for reference and are not built.

## Slides and layout (`src/variants/splitTree`)
A slide is a free tree of row and column splits. Templates are presets that create a tree. Users select an area, split it into columns or rows, remove it, drag the divider (it snaps to 1/4, 1/3, 1/2, 2/3, 3/4) and drag blocks between areas with the handle. Switching template rebuilds the tree. Content that doesn't fit goes to a deck-wide shelf, labeled with its source slide's title. You can drag shelf items onto any area that accepts them, or onto a slide thumbnail to fill its first matching empty area. Dragging an area's handle onto the shelf stores its content there. Switching the slide back to a fitting layout pulls its own content back out of the shelf. The shelf is a panel docked under the canvas, collapsed by default, and accepts drops whether it is open or not.

The panel under the canvas has two tabs, Shelf and Speaker notes, with one expand and collapse button. Clicking a tab opens the panel on it. The side panel keeps its width while you select and deselect, and only the Settings button in the canvas toolbar closes it. It shows slide settings (colours, hide slide) when nothing is selected, image settings (fill or fit, position, edge-to-edge, alt text) for an image, alignment for text, and edge-to-edge for an empty area. The Layout button in the canvas toolbar names the slide's layout, or "Custom" once its structure is edited. It opens the layout previews, and hovering one shows it on the canvas at full size. Layouts are named by arrangement: Title, Section, Heading and content, Two columns, Three columns, Side by side, One area and Title over background. Any area takes any content. Only the image side of Side by side and the background of Title over background prefer images, which steers layout switches and the first add button. In layout previews, areas that would stay empty show a grey silhouette: a heading bar for title areas, an image block where images are preferred, and faint lines elsewhere. The New slide button at the end of the rail is a blank slide outline. Clicking it adds an empty copy of the last slide's layout, and hovering it offers every layout. A slide's context menu has New slide before and after (empty copies of that slide's layout), Duplicate, Hide or Show, and Delete.

## Text editing
Headings, body text and quotes are ProseMirror editors bound to Yjs text (see Document store). Thumbnails and other read-only views render ProseMirror JSON read from the same text, without an editor.

- Body text has paragraphs, bullet and numbered lists (type "- " or "1. ", Tab and Shift+Tab to nest), bold, italic, inline code and links. Headings and quotes are one line with the same inline formatting. Shift+Enter adds a line break, Enter leaves a heading.
- List keys follow one rule set (see `src/shared/listCommands.ts`). Tab and Shift+Tab only change the nesting level and do nothing at the edges. Enter on an empty item and Backspace at the start of an item step out one level per press: nested items outdent, top-level items become paragraphs. Text merges only from a plain paragraph (Backspace) or with Delete at the end of an item. An item is always one paragraph plus optional nested items, and lists of the same kind that end up adjacent merge.
- `src/shared/listFuzz.ts` checks these rules and fuzzes random key sequences for broken structure. Run `(await import('/src/shared/listFuzz.ts')).report()` in the page console.
- A format bar appears above a text selection. Ctrl+B, Ctrl+I, Ctrl+E and Ctrl+K do the same.
- Paste keeps structure and inline formatting and drops everything visual (colours, fonts, sizes). Pasted headings become paragraphs. Multi-line pastes into a heading join into one line. Plain text with "- " lines becomes a list.
- Text that doesn't fit its area steps down the theme's type scale twice (`--fit-1`, `--fit-2`), then the area is marked "Text doesn't fit". Areas never grow.

Findings:
- Fitting measures each text block with a ResizeObserver, thumbnails included. Fine for this deck, but it needs the renderer benchmark at a few hundred slides.
- Long headings in narrow columns (Side by side) still overflow after two steps. Headings may need their own steps, or the theme may need a narrower heading style for half-width columns.

## Document store
The deck lives in a Yjs document, saved to IndexedDB (`src/variants/splitTree/store.ts`).

- Slides are an array of maps. Each slide stores its layout tree as one plain value, with slots referencing blocks by id. Blocks are one deck-wide map, and each text block holds its own `Y.XmlFragment`. The shelf is an array of references.
- Moving, swapping and shelving content only rewrites references, so text keeps its identity and history wherever it goes. Restructuring a slide never has to copy text.
- Deck ops stay pure functions over a plain snapshot. The store writes the difference back in one transaction per op, touching only what changed. Reads are cached per block and per slide, so an edit gives new objects only for the slides it touched, and unchanged thumbnails skip rendering.
- Text binds straight to its fragment with y-prosemirror, so thumbnails update while you type.
- One Yjs undo manager covers deck ops and text. Each deck op is its own step. Typing groups into steps by pauses (1 second) and ends at leaving the text. Undo puts the cursor back where the edit was, even after it moved.

Findings:
- y-prosemirror's undo plugin destroys its undo manager when an editor unmounts, so it can't share one deck-wide manager. A small plugin replaces it, recording the selection for each step.
- Yjs reports an undone step only after applying it, which is too late for y-prosemirror to restore the cursor. The saved selection is handed to the editor before the step runs instead.
- Last-writer-wins on a slide's whole layout tree is a deliberate simplification. Two people restructuring the same slide at once keep one version, while their text edits still merge. Worth revisiting only if real use shows conflicts.
- Images are stored inline as data URLs in block maps. Content-addressed asset storage is part of the performance prototype.

## Themes
Three themes, each with a job. Clear (IBM Plex) is for reports and working decks. Editorial (Source Serif 4 headings, Source Sans 3 body, more whitespace, slow fades) is for narrative talks read up close. Signal (condensed heavy Archivo, dark by default, yellow inverted, fast wipes and pushes) is for keynotes on projectors. The theme is a deck setting in the side panel when nothing is selected. Open `?sheet` to see every sample slide in every theme and colour variant.

- Themes are tokens only (`src/shared/themes.css`). No theme needs its own rules. Beyond colours, type scale and spacing, the tokens that made the themes distinct were: heading font, weight, width (`font-stretch`), case and tracking, quote font and weight, list marker, cover overlay, image radius and filter.
- Larger margins (Editorial) push dense text into the fit steps sooner, which is the intended trade-off rather than a theme bug.

## Presenting and motion
Present in the canvas toolbar starts a full-screen presentation from the current slide. Click, Space, Enter, the right arrow or Page Down step forward. The left arrow, Page Up, Backspace or a right-click step back. Home and End jump, Escape exits back to the slide you ended on. Hidden slides are skipped.

- Any element can be set to "Reveal on click" in the side panel. Revealed elements appear in layout order, one per click.
- Entrances come from the theme: a named effect per content kind (`fade`, `rise`, `zoom`, `wipe`), a duration, an easing and a stagger in layout order. They play on entering a slide and on each reveal, and not when stepping back.
- Slide transitions use the browser's View Transitions with the theme's `--transition` (`fade`, `push`, `none`). Push reverses direction when stepping back.
- Magic transition: content that appears on consecutive slides (the same image, or the same text and kind) moves between its positions instead of entering again. In the editor, a wand in the corner of an element marks that it moves to or from a neighbouring slide.
- With reduced motion, entrances are skipped and slides change without transitions.

Findings:
- View Transitions work with container-scaled slides with no special handling, and matching content by signature is enough for magic transitions. Block identity isn't usable, because a duplicated slide gets new block ids.
- Magic transitions need care beyond the browser defaults:
  - The new slide's images must be decoded before the browser captures it, or they pop in mid-move.
  - The moving element is the content, not its area. The same heading can sit at the bottom of one area and the top of another, and text is shrink-wrapped so it scales with the type.
  - Moving content is layered by role (headings over text over images), not by document order.
  - Images are cropped differently on each slide, so the two snapshots are pinned to the whole picture, which moves from its old to its new placement while the moving box clips it (`magicTransition.ts`). The visible pixels stay put and there is no crossfade. Each snapshot holds the whole picture rather than its crop (`overflow: visible` on the moving image, which the slide itself never shows because a named element is left out of the page snapshot), so the moving box is always filled. The browser's default stretches and crossfades the two crops, which looks like a ghost.
- The browser pane used for testing refuses full screen, so the presentation fell back to filling the window. Full screen needs a check in a normal browser window.
- Reveal works per element. Revealing list items one at a time is the obvious next request and needs reveal on list items, not blocks.
- A revealed element that also appears on the next slide is held again there. Matched content should probably inherit its revealed state.

## Scale
Open `?perf` for a generated deck of 300 slides with 60 photo-sized JPEGs used 171 times, kept in its own database (`?perf&reset` regenerates it, `&slides=` and `&images=` change the size). Measured in Chromium:

| | Before | After |
|---|---|---|
| Deck document in IndexedDB | 59 MB | 0.26 MB (images 15.5 MB, stored once each) |
| Load until painted | 0.9 s | 0.3 s |
| JS heap | 166 to 294 MB | 61 MB |
| Hide, duplicate, undo | 110 to 305 ms | 17 to 43 ms |
| Switch slide | 30 ms | 11 ms |
| Typing in a heading | one frame per key | unchanged |
| Scrolling the whole rail | | 60 fps, no long frames |

Findings:
- The Yjs store itself was never the bottleneck. Reading the snapshot of 300 slides takes under 1 ms when only one slide changed, and a deck op's write takes a few ms.
- Images as data URLs in the document were the biggest cost: a 59 MB document, a copy per use, and slow loads. Images are now blobs in their own IndexedDB store keyed by SHA-256 (`src/shared/assets.ts`). Blocks hold `asset:<hash>`, which also gives magic transitions a reliable match. Object URLs are never revoked in the prototype, which the real app needs to handle.
- Thumbnail virtualization needs no JavaScript or screenshots. `content-visibility: auto` on each thumbnail lets the browser skip layout and paint for off-screen slides, and stops a change in one thumbnail from laying out the whole rail (86 ms before, 12 ms after).
- That only works if nothing measures skipped slides. Text fitting now waits until a thumbnail is shown (`checkVisibility` and `contentvisibilityautostatechange`). Without that, the first render took 4 s.
- The rail must key thumbnails by slide id, not position. By position, inserting a slide re-rendered and refitted every later thumbnail (6 s with the fitting problem above).
- Not measured: very large single images, decks with hundreds of unique images (memory for decoded images), and Yjs history growth over long editing sessions.

## Paste
Clipboard HTML is normalised before ProseMirror parses it (`src/shared/paste.ts`). A fixture harness holds trimmed clipboard HTML from classic Word, Word Online, Google Docs and a web page and checks what each becomes. All four pass. Run it from the console: `(await import('/src/shared/pasteFixtures.ts')).report()`.

- Classic Word pastes list items as paragraphs with an `mso-list` style and a typed bullet character. These are rebuilt as nested lists, numbered when the marker is a number or letter.
- Word Online and Google Docs paste flat lists with a level on each item (`aria-level`), and Google Docs nests a list directly inside a list. Both are rebuilt by level.
- Google Docs wraps the whole selection in a `<b style="font-weight:normal">`, which made everything bold. It's removed, and bold from styles counts only for weights 600 and up.
- Empty spacer paragraphs are dropped. Paragraphs inside one list item join into one line. Table rows become one line each, cells separated by commas. Images, figures (except captions) and media are dropped from text.
- Links keep only `http`, `https` and `mailto`. Relative links, page anchors and `javascript:` lose the link but keep the text.
- Pasted into a heading or quote, everything joins into one line.
- Text pasted with an empty area selected (not typing) fills it, as a heading in a title area. With nothing selected, a leading heading fills an empty title area and the rest the first empty content area, so a pasted outline becomes a slide. Plain text works too: a short first line above more lines is taken as the title.
- Not handled: heading anchors from documentation sites (a trailing "#"), code blocks pasted into body text (they become inline code on one line), and pasting a whole outline as several slides.

## Keyboard
- The rail is one tab stop. Arrow keys, Home and End move between slides. Before, every thumbnail was a tab stop.
- Each area is a tab stop in layout order, labelled by its content kind. Focus selects it. Enter goes into its text or its add buttons (arrow keys move between those), Escape comes back to the area. Text editors and fields are no longer tab stops of their own.
- Dividers are tab stops between their areas. Arrow keys step through the ratio snaps and the ratio shows while focused.
- The menu key and Shift+F10 open the focused element's context menu, positioned at the element. Focus returns to the element when the menu closes.
- The new slide layout popup opens on hover only. From the keyboard, Enter adds a slide and the Layout button changes it.
- Still mouse-only: swapping areas, reordering slides and placing shelf items.
