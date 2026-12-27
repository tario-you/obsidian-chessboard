<div align="center">

# ♞ Pad Board

**A chessboard you can play with, right inside an Obsidian note.**

Drag pieces anywhere, colour squares, draw arrows. Every change saves into the note as plain text.

[![Release](https://img.shields.io/github/v/release/tario-you/obsidian-chessboard?color=b58863&label=release)](https://github.com/tario-you/obsidian-chessboard/releases/latest)
![Obsidian](https://img.shields.io/badge/Obsidian-1.5%2B-7c3aed)
![Works on](https://img.shields.io/badge/works%20on-desktop%20%2B%20mobile-2f9e44)
[![License](https://img.shields.io/badge/license-GPL--3.0-e02f2f)](LICENSE)

<img src="docs/demo.gif" width="760" alt="A thumbnail board opens, a piece moves, a square turns red, an arrow is drawn, the board resets and undo brings it back">

</div>

## What it does

| You can | How |
|---|---|
| **Place pieces freely** | No chess rules. Drag a piece to any square, drop it on another to replace it, or drag it off the board to remove it. |
| **Add any piece** | All 12 pieces sit beside the board. Drag one on. |
| **Mark in red or yellow** | Pick a dot, then press a square to colour it or drag to draw an arrow. A knight's arrow bends into an L. The same mark again takes it off. |
| **Play through the moves** | Every piece you move is remembered. **‹** and **›** walk through the line, each piece sliding, with a count such as 3 / 8. What you draw stays with the move it was drawn on. |
| **Show a line of moves** | Draw the moves as yellow arrows. They number themselves 1, 2, 3 in the order you draw them. |
| **Flip the board** | The arrows button turns it to Black's side and back. Each board remembers its side. |
| **Keep it small** | A board is a thumbnail in your note. Tap it to open it with its tools, tap elsewhere to shrink it back. |
| **Pick the size** | While editing, drag the thumbnail's corner. Each board keeps its own width. |
| **Start over** | **Reset** puts back the 32 pieces and **Clear** empties the board. Both ask you to confirm. |
| **Undo and redo** | On the board itself, in Live Preview and in Reading view. |

<table align="center">
<tr>
<td align="center" width="68%">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/desktop-dark.png">
  <img src="docs/desktop-light.png" alt="An open board with its pieces, dots and buttons, on desktop">
</picture>
<br><sub>Open, on desktop</sub>
</td>
<td align="center" width="32%">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/phone-dark.png">
  <img src="docs/phone-light.png" alt="An open board at phone width">
</picture>
<br><sub>Open, at phone width</sub>
</td>
</tr>
</table>

## Add a board

Any of these puts a new board, set up with all 32 pieces, under the line you are on:

- the **crown** in the left ribbon
- **Insert chessboard** in the command palette (on mobile you can add it to the toolbar)
- **Insert chessboard** in the editor's right-click menu

Or type it: an empty ` ```chess ` block is a new board. ` ```chessboard ` works the same.

In Reading view the board goes to the end of the note.

## Install

**With [BRAT](https://github.com/TfTHacker/obsidian42-brat):** choose *Add beta plugin* and enter `tario-you/obsidian-chessboard`.

**By hand:** download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/tario-you/obsidian-chessboard/releases/latest) into `<your vault>/.obsidian/plugins/pad-board/`, then turn on **Pad Board** in *Settings → Community plugins*.

## The text behind it

A board is a code block, so it syncs, diffs and searches like the rest of your note:

````markdown
```chessboard
fen: r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b - - 0 1
orientation: white
size: 260
annotations: Ab5-c6/r He5/y
```
````

| Line | Meaning |
|---|---|
| `fen` | The position the moves start from. Leave it out for the starting position. |
| `moves` | The moves in order: `e2-e4` moves a piece, `e5-x` takes one off, `N@f3` puts one on. |
| `orientation` | `white` or `black` at the bottom. |
| `size` | The thumbnail's width in pixels. |
| `annotations` | `He5/y` colours a square, `Ab5-c6/r` draws an arrow. Colours: `r`, `y`, `g`, `b`. This is what shows after the last move; `annotations 3` shows after the third. |

Lines it does not know are left as they are. The format matches [Chessboard Viewer](https://github.com/THeK3nger/obsidian-chessboard), so notes made for that plugin open here. Turn that one off first, since both draw the same block.

> [!NOTE]
> Obsidian's Live Preview does not draw code blocks inside a plain `>` quote. Boards in callouts work, and boards in quotes work in Reading view.

## Build it

```bash
npm install
npm run build   # writes dist/
npm test
```

## Credits

The board is [chessground](https://github.com/lichess-org/chessground), the one lichess.org uses (GPL-3.0). The pieces are Colin M.L. Burnett's set, which ships with it. Pad Board is GPL-3.0 too.
