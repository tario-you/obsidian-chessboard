import { read as pieces, write as fenOf } from '@lichess-org/chessground/fen';

// The board's text in a note. Same words as the Chessboard Viewer plugin (fen, orientation, annotations: He4/r Ae2-e4/y),
// so a note made for one opens in the other, plus `size`, the thumbnail's width, and `moves`, the line played from `fen`. What this board does not know is kept as it stands.
export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', EMPTY = '8/8/8/8/8/8/8/8 w - - 0 1';
const side = v => v.toLowerCase() === 'black' ? 'black' : 'white';
const LINE = /^\s*(fen|orientation|moves|annotations|size)(?: (\d+))?\s*:\s*(.*?)\s*$/i;
const MARK = /^(?:A([a-h][1-8])-([a-h][1-8])|H([a-h][1-8]))(?:\/([rygb]))?$/;
const MOVE = /^(?:([a-h][1-8])-([a-h][1-8])|([a-h][1-8])-x|([prnbqk])@([a-h][1-8]))$/i;   // e2-e4 a move, e5-x a piece taken off, N@f3 one put on
const COLOR = { r: 'red', y: 'yellow', g: 'green', b: 'blue' }, LETTER = { red: 'r', yellow: 'y', green: 'g', blue: 'b' };
/** What a line says; only `annotations` can name a move (`annotations 3:` is what is drawn after the third, with no number after the last). */
const part = line => { const m = LINE.exec(line), key = m?.[1].toLowerCase(); return !m || (m[2] && key !== 'annotations') ? null : { key, ply: m[2] ? Number(m[2]) : null, value: m[3] }; };

/** What is drawn on the board after so many moves. */
export function marks(b, ply = b.ply) { if (!b.marks.has(ply)) b.marks.set(ply, { arrows: [], squares: new Map(), other: [] }); return b.marks.get(ply); }

export function read(source) {
  const b = { fen: START, orientation: 'white', size: null, moves: [], ply: 0, marks: new Map(), kept: new Set(), lines: source.split('\n') }, parts = b.lines.map(part);
  parts.forEach((p, i) => { if (p?.key !== 'moves') return; const t = p.value.split(/\s+/).filter(Boolean); if (t.every(m => MOVE.test(m))) b.moves = t; else b.kept.add(i); });
  b.ply = b.moves.length;
  parts.forEach((p, i) => {
    if (p?.key === 'fen' && p.value) b.fen = p.value;
    if (p?.key === 'orientation') b.orientation = side(p.value);
    if (p?.key === 'size') { if (/^\d+$/.test(p.value)) b.size = Number(p.value); else b.kept.add(i); }
    if (p?.key !== 'annotations') return;
    if (p.ply > b.moves.length) return void b.kept.add(i);
    const on = marks(b, p.ply ?? b.moves.length);
    for (const t of p.value.split(/\s+/).filter(Boolean)) {
      const a = MARK.exec(t);
      if (!a) on.other.push(t);
      else if (a[1]) on.arrows.push({ orig: a[1], dest: a[2], brush: COLOR[a[4] ?? 'y'] });   // with no colour, as they looked before
      else on.squares.set(a[3], COLOR[a[4] ?? 'r']);
    }
  });
  return b;
}

/** The same text with the new position, moves, side and marks; lines it does not know stay where they are. */
export function write(b) {
  const now = new Map([['fen', b.fen]]);
  if (b.moves.length) now.set('moves', b.moves.join(' '));
  if (b.orientation === 'black') now.set('orientation', 'black');
  if (b.size) now.set('size', b.size);
  for (const [ply, m] of [...b.marks].sort((x, y) => x[0] - y[0])) {
    const text = [...m.arrows.map(a => `A${a.orig}-${a.dest}/${LETTER[a.brush] ?? 'r'}`), ...[...m.squares].map(([k, c]) => `H${k}/${LETTER[c]}`), ...m.other].join(' ');
    if (text) now.set(ply === b.moves.length ? 'annotations' : `annotations ${ply}`, text);
  }
  const line = key => `${key}: ${now.get(key)}`; if (!b.lines.some(l => l.trim())) return [...now.keys()].map(line).join('\n');
  const out = [], done = new Set();
  b.lines.forEach((l, i) => {
    const p = part(l); if (!p || (b.kept.has(i) && !(p.key === 'size' && b.size))) return void out.push(l);
    const key = p.ply === null ? p.key : `${p.key} ${p.ply}`;
    if (key === 'orientation' && side(p.value) === b.orientation) { done.add(key); return void out.push(l); }
    if (done.has(key)) return; done.add(key);
    if (now.has(key)) out.push(line(key)); else if (key === 'orientation') out.push('orientation: white');
  });
  if (!done.has('fen')) out.unshift(line('fen'));
  for (const key of now.keys()) if (key !== 'fen' && !done.has(key)) out.push(line(key));
  return out.join('\n');
}

/** The pieces after the first `ply` moves, and the squares the last of those touched. Any piece goes anywhere: no rules here either. */
export function play(b, ply = b.moves.length) {
  const on = pieces(b.fen); let last = [];
  for (const move of b.moves.slice(0, ply)) {
    const [, from, to, off, letter, put] = MOVE.exec(move);
    if (from) { const p = on.get(from); on.delete(from); if (p) on.set(to, p); last = [from, to]; }
    else if (off) { on.delete(off); last = [off]; }
    else { on.set(put, pieces(letter).get('a8')); last = [put]; }
  }
  return { fen: fenOf(on), last };
}

/** What was done between two positions, as one move, or null for nothing. */
export function made(was, is) {
  const a = pieces(was), z = pieces(is), same = (p, q) => p?.color === q?.color && p?.role === q?.role;
  const [gone] = [...a.keys()].filter(k => !z.has(k)), [come] = [...z.keys()].filter(k => !same(a.get(k), z.get(k)));
  if (gone && come) return `${gone}-${come}`;
  return gone ? `${gone}-x` : come ? `${fenOf(new Map([['a8', z.get(come)]]))[0]}@${come}` : null;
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
