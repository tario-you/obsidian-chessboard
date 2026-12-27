// The board's text in a note. Same words as the Chessboard Viewer plugin (fen, orientation, annotations: He4/r Ae2-e4/y),
// so a note made for one opens in the other, plus `size`, the thumbnail's width. What this board does not know is kept as it stands.
export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', EMPTY = '8/8/8/8/8/8/8/8 w - - 0 1';
const side = v => v.toLowerCase() === 'black' ? 'black' : 'white';
const LINE = /^\s*(fen|orientation|annotations|size)\s*:\s*(.*?)\s*$/i;
const MARK = /^(?:A([a-h][1-8])-([a-h][1-8])|H([a-h][1-8]))(?:\/([rygb]))?$/;
const COLOR = { r: 'red', y: 'yellow', g: 'green', b: 'blue' }, LETTER = { red: 'r', yellow: 'y', green: 'g', blue: 'b' };

export function read(source) {
  const b = { fen: START, orientation: 'white', size: null, arrows: [], squares: new Map(), other: [], lines: source.split('\n') };
  for (const line of b.lines) {
    const m = LINE.exec(line); if (!m) continue;
    const key = m[1].toLowerCase();
    if (key === 'fen' && m[2]) b.fen = m[2];
    if (key === 'orientation') b.orientation = side(m[2]);
    if (key === 'size' && /^\d+$/.test(m[2])) b.size = Number(m[2]);
    if (key === 'annotations') for (const t of m[2].split(/\s+/).filter(Boolean)) {
      const a = MARK.exec(t);
      if (!a) b.other.push(t);
      else if (a[1]) b.arrows.push({ orig: a[1], dest: a[2], brush: COLOR[a[4] ?? 'y'] });   // with no colour, as they looked before
      else b.squares.set(a[3], COLOR[a[4] ?? 'r']);
    }
  }
  return b;
}

/** The same text with the new position, side and marks; lines it does not know stay where they are. */
export function write(b) {
  const marks = [...b.arrows.map(a => `A${a.orig}-${a.dest}/${LETTER[a.brush] ?? 'r'}`), ...[...b.squares].map(([k, c]) => `H${k}/${LETTER[c]}`), ...b.other].join(' ');
  if (!b.lines.some(l => l.trim())) return [`fen: ${b.fen}`, ...(b.orientation === 'black' ? ['orientation: black'] : []), ...(b.size ? [`size: ${b.size}`] : []), ...(marks ? [`annotations: ${marks}`] : [])].join('\n');
  const out = [], done = new Set(), now = { fen: `fen: ${b.fen}`, orientation: `orientation: ${b.orientation}`, size: b.size ? `size: ${b.size}` : '', annotations: marks ? `annotations: ${marks}` : '' };
  for (const line of b.lines) {
    const m = LINE.exec(line), key = m?.[1].toLowerCase();
    if (key === 'orientation' && side(m[2]) === b.orientation) { done.add(key); out.push(line); continue; }
    if (!key || (key === 'size' && !b.size && !/:\s*\d+\s*$/.test(line))) { out.push(line); continue; }
    if (done.has(key)) continue;
    done.add(key); if (now[key]) out.push(now[key]);
  }
  if (!done.has('fen')) out.unshift(now.fen);
  if (!done.has('orientation') && b.orientation === 'black') out.push(now.orientation);
  if (!done.has('size') && b.size) out.push(now.size);
  if (!done.has('annotations') && marks) out.push(now.annotations);
  return out.join('\n');
}

/** A hand-placed position has no castling, en passant or move count left to trust; whose turn it is stays. */
export const placed = (pieces, fen) => `${pieces} ${fen.split(/\s+/)[1] === 'b' ? 'b' : 'w'} - - 0 1`;

/** A line without the quote marks or indent its block stands behind (`>` alone counts as `> `). */
const inner = (line, pre) => {
  if (line.startsWith(pre)) return line.slice(pre.length);
  let rest = line; for (const _ of pre.matchAll(/>/g)) rest = rest.replace(/^\s*> ?/, '');
  return pre.includes('>') ? rest : rest.trimStart();
};

/** The note with this board's text changed, or null when the board is no longer there word for word. `near` is the line it was last seen on. */
export function replace(note, was, now, near = 0) {
  const lines = note.split('\n'), found = [];
  for (let i = 0; i < lines.length; i++) {
    const open = /^([\s>]*)(`{3,}|~{3,})\s*chess(?:board)?\s*$/.exec(lines[i]); if (!open) continue;
    let j = i + 1; while (j < lines.length && !inner(lines[j], open[1]).startsWith(open[2])) j++;
    if (j < lines.length && lines.slice(i + 1, j).map(l => inner(l, open[1])).join('\n') === was) found.push({ i, j, pre: open[1] });
    i = j;
  }
  if (!found.length) return null;
  const at = found.reduce((a, b) => Math.abs(b.i - near) < Math.abs(a.i - near) ? b : a);
  return { from: at.i + 1, to: at.j, lines: now.split('\n').map(l => at.pre + l) };
}

/** The line a new board goes under: the one asked for, or the end of the properties, code or quote it stands in. */
export function under(lines, at) {
  if (lines[0] === '---') { const end = lines.indexOf('---', 1); if (end >= at) return end; }
  let open = null;
  for (let i = 0; i < lines.length; i++) {
    const m = /^[\s>]*(`{3,}|~{3,})(.*)$/.exec(lines[i]); if (!m) { if (i === at && !open) break; continue; }
    if (!open) { open = m[1]; if (i > at) break; } else if (m[1].startsWith(open) && !m[2].trim()) { open = null; if (i >= at) { at = i; break; } }
  }
  if (/^\s*>/.test(lines[at] ?? '')) while (/^\s*>/.test(lines[at + 1] ?? '')) at++;
  return at;
}
