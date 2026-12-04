# Drag songs into playlists from anywhere — design

Date: 2026-12-04 · Branch: `dev`

## Why

Songs can be dragged into a playlist only from Search, Album and Home. All tracks, Artist,
Favorites, Library, other playlists, the queue and profiles can't drag at all. Only the first four
sidebar playlists accept a drop. The drag itself is the browser's built-in one: a faded, frozen
snapshot that can't be animated and doesn't work on touch. The user wants dragging everywhere,
and wants it smooth and fluid.

## Goals

- Every list that shows songs can drag them: All tracks, Search, Album, Artist, Home, Favorites,
  Library, playlist pages, the queue and profile "recently played".
- The drop works into **any** of the user's playlists, not just the first four.
- It feels fluid:
  - a card lifts off and follows the pointer with a slight spring lag and tilt;
  - targets react as you pass over them;
  - the drop animates into the playlist.
- A click still plays the song. Scrolling and text selection still work.
- Touch screens: a long press starts the drag.

## Non-goals

- Reordering inside a playlist or the queue. These keep their current drag for now; moving them to
  the new drag is a planned second step.
- Dragging several songs at once, or dropping to create a new playlist.
- Dragging into Favorites or into the queue.

## Anti-goals

- A drag that stutters, or that makes long lists (All tracks has 448 songs) slower to scroll.
- Accidentally starting a drag when someone only meant to click or scroll.
- A song silently added twice.

## Approaches

1. **Custom pointer-based drag** (picked by the user): one shared drag layer, so every page behaves
   the same, with full control over the look and motion.
2. Keep the browser's built-in drag and add it to every page. Quick, but the frozen snapshot can't be
   made fluid, and it has no touch support.
3. The same as 1, built on the dnd-kit library: an extra dependency for a simple need.

## How it behaves

**Starting.**
- Press a song and move 6 px (mouse/pen) to start a drag; a press without moving stays a click.
- On touch, hold for 350 ms without moving; moving first scrolls as usual.
- Buttons inside a row (play, heart, menus) never start a drag.

**While dragging.**
- A small glass card (cover, title, artist) follows the pointer. Its position eases toward the pointer
  each frame, so it trails slightly, and it tilts a few degrees with sideways speed.
- The row it came from dims.
- A tray of all the user's playlists slides in beside the sidebar. Each target in the tray and in
  the sidebar grows slightly and glows while the card is over it.
- Pressing Esc, or dropping anywhere else, cancels: the card glides back to the row and fades.
- Near the top or bottom edge of a scrolling list, the list scrolls.

**Dropping.**
- Over a playlist, the card shrinks and flies into it, the target pulses, and a toast confirms.
- If the song is already in that playlist, nothing is added and the toast says so
  (existing `playlistAddDuplicate` text).
- If the save fails, the error toast shows and nothing changes.

**Reduced motion.** No tilt, trail or fly-in. The card moves with the pointer and the drop simply
confirms with the toast.

## How it's built (builder's calls, stated)

- A `SongDragProvider` in the app shell owns the drag. It renders the card in a portal on one
  fixed layer, moving it with `transform` only, from `requestAnimationFrame`.
- A `useSongDrag(song)` hook gives any row its pointer handlers. Rows don't re-render while a drag
  moves.
- Drop targets register with a `useDropTarget(playlistId)` hook. Hover is found from the pointer
  position against the registered rectangles, which are measured once when the drag starts.
- The playlists come from the catalog's own playlists, the same ones the sidebar shows.
- Adding uses the existing `addToPlaylist` in `CatalogContext`.
- The current HTML5 song drags (Search, Album, Home, and the sidebar drop) are replaced.
- hu/en/zh text for the tray heading and any new messages, like the rest of the app.
- Pure logic (the threshold and long-press rules, the hover hit test, the spring step) lives in a
  plain `.js` module, with `node --test` tests.

## Left to the builder

- The exact spring numbers, tray layout and timings, within the feel described above.
- How each page's row markup wires in the hook.
