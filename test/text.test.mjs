import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EMPTY, START, made, marks, placed, play, read, replace, under, write } from '../src/text.js';

const REAL = 'fen: rn1qkbnr/pp2pppp/2p5/3pPb2/3P4/8/PPP2PPP/RNBQKBNR w KQkq - 1 4\norientation: black\nannotations: Ac6-c5 Hd4';
const put = (note, r) => { const l = note.split('\n'); l.splice(r.from, r.to - r.from, ...r.lines); return l.join('\n'); };
const fence = (text, pre = '') => ['```chessboard', ...(text === '' ? [] : text.split('\n')), '```'].map(l => pre + l).join('\n');

test('reads a block with no colours', () => {
  const b = read(REAL);
  assert.equal(b.fen, 'rn1qkbnr/pp2pppp/2p5/3pPb2/3P4/8/PPP2PPP/RNBQKBNR w KQkq - 1 4');
  assert.equal(b.orientation, 'black');
  assert.deepEqual(marks(b).arrows, [{ orig: 'c6', dest: 'c5', brush: 'yellow' }]);
  assert.deepEqual([...marks(b).squares], [['d4', 'red']]);
});

test('write then read gives the same board, and writing again changes nothing', () => {
  const b = read(REAL); marks(b).squares.set('a1', 'yellow'); marks(b).arrows.push({ orig: 'g1', dest: 'b7', brush: 'red' });
  const text = write(b), again = read(text);
  assert.deepEqual([again.fen, again.orientation, marks(again).arrows, [...marks(again).squares]], [b.fen, b.orientation, marks(b).arrows, [...marks(b).squares]]);
  assert.equal(write(again), text);
  assert.match(text, /^annotations: Ac6-c5\/y Ag1-b7\/r Hd4\/r Ha1\/y$/m);
});

test('all four colours survive', () => {
  const t = `fen: ${START}\nannotations: Aa1-a2/r Aa1-a3/y Aa1-a4/g Aa1-a5/b Hb1/r Hb2/y Hb3/g Hb4/b`;
  assert.equal(write(read(t)), t);
});

test('unknown lines and marks stay, blank lines too', () => {
  const t = `\n# mine\nwidth: 300\nfen: 8/8/8/8/8/8/8/K6k w - - 0 1\n\nannotations: Ha1/r Hz9 Aa1-a9/r what\nlast: x\n`;
  const b = read(t); assert.deepEqual(marks(b).other, ['Hz9', 'Aa1-a9/r', 'what']);
  assert.equal(write(b), t);
  marks(b).squares.clear(); marks(b).other = [];
  assert.equal(write(b), '\n# mine\nwidth: 300\nfen: 8/8/8/8/8/8/8/K6k w - - 0 1\n\nlast: x\n');
});

test('an empty block is the start position and gets its first lines', () => {
  for (const t of ['', '\n', '  ']) {
    const b = read(t); assert.equal(b.fen, START); assert.equal(b.orientation, 'white');
    assert.equal(write(b), `fen: ${START}`);
    marks(b).squares.set('e4', 'red'); assert.equal(write(b), `fen: ${START}\nannotations: He4/r`);
  }
});

test('a block with marks only gets its fen first', () => assert.equal(write(read('annotations: He4/r')), `fen: ${START}\nannotations: He4/r`));

test('a hand-placed position keeps whose turn it is and drops the rest', () => {
  assert.equal(placed('8/8/8/8/8/8/8/K6k', 'x b KQkq e3 4 9'), '8/8/8/8/8/8/8/K6k b - - 0 1');
  assert.equal(placed('8/8/8/8/8/8/8/K6k', 'x'), '8/8/8/8/8/8/8/K6k w - - 0 1');
});

test('replace changes only the block', () => {
  const note = `top\n\n${fence(REAL)}\n\nafter \`\`\`x\`\`\`\n`, now = write(read(REAL));
  assert.equal(put(note, replace(note, REAL, now)), `top\n\n${fence(now)}\n\nafter \`\`\`x\`\`\`\n`);
  assert.equal(put(put(note, replace(note, REAL, now)), replace(put(note, replace(note, REAL, now)), now, REAL)), note);
});

test('replace fills an empty block', () => {
  const note = `a\n${fence('')}\nb`;
  assert.equal(put(note, replace(note, '', 'fen: x\nannotations: He4/r')), `a\n${fence('fen: x\nannotations: He4/r')}\nb`);
});

test('of two identical blocks, the one near the line it was seen on', () => {
  const note = `a\n${fence('fen: x')}\nb\nc\n${fence('fen: x')}\nd`;
  assert.equal(put(note, replace(note, 'fen: x', 'fen: y', 1)), `a\n${fence('fen: y')}\nb\nc\n${fence('fen: x')}\nd`);
  assert.equal(put(note, replace(note, 'fen: x', 'fen: y', 6)), `a\n${fence('fen: x')}\nb\nc\n${fence('fen: y')}\nd`);
});

test('a block inside a quote, a nested quote, and an indent', () => {
  for (const pre of ['> ', '> > ', '>', '    ', '\t']) {
    const note = `q\n${fence('fen: x\nsize: 3', pre)}\nend`;
    assert.equal(put(note, replace(note, 'fen: x\nsize: 3', 'fen: y\nsize: 3\nannotations: He4/r')), `q\n${fence('fen: y\nsize: 3\nannotations: He4/r', pre)}\nend`, JSON.stringify(pre));
  }
  const mixed = '> ```chessboard\n>fen: x\n>\n> size: 3\n> ```';
  assert.equal(put(mixed, replace(mixed, 'fen: x\n\nsize: 3', 'fen: y')), '> ```chessboard\n> fen: y\n> ```');
});

test('```chess is a board too, and keeps its short name', () => {
  const short = 'a\n```chess\n```\nb'; assert.equal(put(short, replace(short, '', 'fen: x')), 'a\n```chess\nfen: x\n```\nb');
  for (const other of ['chessy', 'chess board', 'mychess']) assert.equal(replace('```' + other + '\nfen: x\n```', 'fen: x', 'fen: y'), null);
});

test('longer fences, tildes, other languages, a changed or open block', () => {
  const four = '````chessboard\nfen: x\n````', tilde = '~~~chessboard\nfen: x\n~~~';
  assert.equal(put(four, replace(four, 'fen: x', 'fen: y')), '````chessboard\nfen: y\n````');
  assert.equal(put(tilde, replace(tilde, 'fen: x', 'fen: y')), '~~~chessboard\nfen: y\n~~~');
  assert.equal(replace('```js\nfen: x\n```', 'fen: x', 'fen: y'), null);
  assert.equal(replace(fence('fen: z'), 'fen: x', 'fen: y'), null);
  assert.equal(replace('```chessboard\nfen: x', 'fen: x', 'fen: y'), null);
});

test('the size is read, changed, added, and a size it cannot read stays', () => {
  const t = 'fen: 8/8/8/8/8/8/8/K6k w - - 0 1\nsize: 300', b = read(t); assert.equal(b.size, 300); assert.equal(write(b), t);
  b.size = 180; assert.equal(write(b), t.replace('300', '180'));
  b.size = null; assert.equal(write(b), t.split('\n')[0]);
  const plain = read(t.split('\n')[0]); plain.size = 250; marks(plain).squares.set('a1', 'red'); assert.equal(write(plain), `${t.split('\n')[0]}\nsize: 250\nannotations: Ha1/r`);
  const odd = t.replace('300', 'big'); assert.equal(read(odd).size, null); assert.equal(write(read(odd)), odd);
  const empty = read(''); empty.size = 200; assert.equal(write(empty), `fen: ${START}\nsize: 200`);
  assert.equal(read(write({ ...b, fen: EMPTY })).fen, EMPTY);
});

test('a flipped board: written when it is black, changed in place, and flipped back leaves the text as it was', () => {
  const flip = t => { const b = read(t); b.orientation = b.orientation === 'black' ? 'white' : 'black'; return write(b); };
  assert.equal(flip(''), `fen: ${START}\norientation: black`);
  assert.equal(flip(`fen: ${START}\nsize: 300`), `fen: ${START}\nsize: 300\norientation: black`);
  assert.equal(flip(REAL), write(read(REAL)).replace('black', 'white')); assert.equal(flip(flip(REAL)), write(read(REAL)));
  const b = read(`fen: ${START}`); b.orientation = 'black'; write(b); b.orientation = 'white'; assert.equal(write(b), `fen: ${START}`);
  const odd = `fen: ${START}\nOrientation:  sideways`; assert.equal(write(read(odd)), odd); assert.equal(flip(odd), `fen: ${START}\norientation: black`);
  const twice = `fen: ${START}\norientation: black\norientation: white`; assert.equal(write(read(flip(twice))), flip(twice)); assert.equal(read(flip(twice)).orientation, 'black');
});

test('a line of moves: played, saved, read back, with the marks of each move', () => {
  const b = read(''); for (const m of ['e2-e4', 'c7-c6', 'e4-c6', 'c6-x', 'N@f3']) b.moves.push(m); b.ply = 5;
  assert.deepEqual(play(b, 0), { fen: START.split(' ')[0], last: [] }); assert.deepEqual(play(b, 2), { fen: 'rnbqkbnr/pp1ppppp/2p5/8/4P3/8/PPPP1PPP/RNBQKBNR', last: ['c7', 'c6'] });
  assert.equal(play(b, 3).fen, 'rnbqkbnr/pp1ppppp/2P5/8/8/8/PPPP1PPP/RNBQKBNR'); assert.deepEqual(play(b), { fen: 'rnbqkbnr/pp1ppppp/8/8/8/5N2/PPPP1PPP/RNBQKBNR', last: ['f3'] });
  for (let i = 0; i < 5; i++) assert.equal(made(play(b, i).fen, play(b, i + 1).fen), b.moves[i]); assert.equal(made(START, START), null);
  marks(b, 2).squares.set('d5', 'red'); marks(b).arrows.push({ orig: 'g8', dest: 'f6', brush: 'yellow' });
  const text = write(b); assert.equal(text, `fen: ${START}\nmoves: e2-e4 c7-c6 e4-c6 c6-x N@f3\nannotations 2: Hd5/r\nannotations: Ag8-f6/y`);
  const again = read(text); assert.equal(write(again), text); assert.equal(again.ply, 5); assert.equal(marks(again, 2).squares.get('d5'), 'red'); assert.equal(marks(again).arrows.length, 1);
  again.moves.push('g8-f6'); again.ply = 6; assert.equal(write(again), `fen: ${START}\nmoves: e2-e4 c7-c6 e4-c6 c6-x N@f3 g8-f6\nannotations 2: Hd5/r\nannotations 5: Ag8-f6/y`);
});

test('moves it cannot read, and marks past the last move, stay as they are', () => {
  for (const t of [`fen: ${START}\nmoves: e4 c6 d4`, `fen: ${START}\nmoves: e2-e4\nannotations 9: Ha1/r`, `fen: ${START}\nsize 3: 4`]) assert.equal(write(read(t)), t);
  assert.deepEqual(read(`fen: ${START}\nmoves: e4 c6 d4`).moves, []);
});

test('a new board goes under the line, and out of properties, code and quotes', () => {
  const at = (note, line) => under(note.split('\n'), line);
  assert.equal(at('a\nb', 0), 0); assert.equal(at('a\n\nb', 1), 1); assert.equal(at('', 0), 0);
  assert.equal(at('---\nx: 1\n---\nb', 0), 2); assert.equal(at('---\nx: 1\n---\nb', 1), 2); assert.equal(at('---\nx: 1\n---\nb', 3), 3);
  assert.equal(at('```js\na\n```\nb', 0), 2); assert.equal(at('```js\na\n```\nb', 1), 2); assert.equal(at('```js\na\n```\nb', 2), 2); assert.equal(at('```js\na\n```\nb', 3), 3);
  assert.equal(at('b\n````\n```\n````\nc', 2), 3); assert.equal(at('a\n```\nb\n```', 0), 0);
  assert.equal(at('> a\n> b\nc', 0), 1); assert.equal(at('> ```x\n> a\n> ```\n> z\nc', 1), 3);
});
