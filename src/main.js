import { MarkdownRenderChild, MarkdownView, Notice, Plugin, setIcon } from 'obsidian';
import { Chessground } from '@lichess-org/chessground';
import { start as startDrawing } from '@lichess-org/chessground/draw';
import { EMPTY, START, made, marks, placed, play, read, replace, under, write } from './text.js';

const ROLES = ['king', 'queen', 'rook', 'bishop', 'knight', 'pawn'], INK = { red: '#e02f2f', yellow: '#f5c518', green: '#2f9e44', blue: '#2f6fe0' };
const SAVE_MS = 350, SMALL = 120, SLIDE_MS = 350;

/** The board draws every arrow straight. A knight's goes as the knight does: two squares, then one, the head on the short leg. */
function bend(wrap) {
  for (const line of wrap.querySelectorAll('.cg-shapes line')) {
    const [x, y, x2, y2] = ['x1', 'y1', 'x2', 'y2'].map(k => Number(line.getAttribute(k))), dx = Math.round(x2 - x), dy = Math.round(y2 - y);
    if (Math.abs(dx * dy) !== 2) continue;
    const gap = Math.hypot(dx, dy) - Math.hypot(x2 - x, y2 - y);   // the line stops short of the square's middle to leave room for the head
    const el = line.ownerDocument.createElementNS(line.namespaceURI, 'polyline');
    for (const { name, value } of line.attributes) if (!/^[xy][12]$/.test(name)) el.setAttribute(name, value);
    el.setAttribute('fill', 'none');
    el.setAttribute('points', (Math.abs(dx) === 2 ? [[x, y], [x + dx, y], [x + dx, y + dy - Math.sign(dy) * gap]] : [[x, y], [x, y + dy], [x + dx - Math.sign(dx) * gap, y + dy]]).join(' '));
    line.replaceWith(el);
    const hash = el.parentNode.getAttribute('cgHash'), number = [...wrap.querySelectorAll('.cg-custom-svgs g[cgHash]')].find(g => g.getAttribute('cgHash') === hash);
    number?.setAttribute('transform', Math.abs(dx) === 2 ? `translate(${x + dx + 0.5},${y + 0.5})` : `translate(${x + 0.5},${y + dy + 0.5})`);   // on the bend, not on the straight way it would have gone
  }
}

let boardsMade = 0;
class Board {
  id = ++boardsMade;   // an arrowhead is looked up by name in the whole page: with one name for all, a board in a hidden tab took the heads off this one
  constructor(plugin, path, text) {
    Object.assign(this, { plugin, path, text, tool: null, last: 'red', dirty: false, past: [], future: [] });
    this.root = createDiv({ cls: 'pad-board' }); this.root.dataset.ignoreSwipe = 'true';   // a drag on the board never pulls Obsidian's sidebars
    this.wrap = this.root.createDiv({ cls: 'cg-wrap' }); new MutationObserver(() => bend(this.wrap)).observe(this.wrap, { childList: true, subtree: true });   // runs before the arrow is painted
    const side = this.root.createDiv({ cls: 'pad-board-side' });
    const act = (label, icon, run, to = side) => { const b = to.createEl('button', { cls: 'pad-board-act', attr: { 'aria-label': label } }); setIcon(b, icon); b.addEventListener('click', run); return b; };
    const walk = side.createDiv({ cls: 'pad-board-walk' });
    this.back = act('Previous move', 'chevron-left', () => this.walk(-1), walk); this.count = walk.createSpan(); this.next = act('Next move', 'chevron-right', () => this.walk(1), walk);
    for (const color of ['white', 'black']) for (const role of ROLES) {
      const spare = side.createDiv({ cls: 'cg-wrap pad-board-spare', attr: { 'aria-label': `${color} ${role}` } }); spare.createEl('piece', { cls: `${color} ${role}` });
      const take = e => { if (e.button) return; e.preventDefault(); this.cg.state.drawable.enabled = false; this.cg.dragNewPiece({ color, role }, e, true); };
      spare.addEventListener('mousedown', take); spare.addEventListener('touchstart', take, { passive: false });
    }
    this.dots = ['red', 'yellow'].map(color => {
      const dot = side.createEl('button', { cls: 'pad-board-dot', attr: { 'aria-label': `Mark in ${color}`, 'aria-pressed': 'false' } }); dot.style.setProperty('--ink', INK[color]);
      dot.addEventListener('click', () => this.pick(this.tool === color ? null : color)); return { dot, color };
    });
    this.undoer = act('Undo', 'undo-2', () => this.step(this.past, this.future)); this.redoer = act('Redo', 'redo-2', () => this.step(this.future, this.past));
    act('Flip board', 'arrow-up-down', () => this.flip());
    this.sure(side, 'Reset', 'rotate-ccw', START); this.sure(side, 'Clear', 'eraser', EMPTY);
    this.grip = this.root.createDiv({ cls: 'pad-board-grip' }); this.gripped();
    // a colour picked, or the right button: this press draws; else it moves a piece
    const press = e => {
      const s = this.cg.state, draws = this.tool || e.button === 2; s.drawable.enabled = !!draws;
      if (!draws || (e.touches && e.touches.length > 1)) return;
      e.stopImmediatePropagation(); startDrawing(s, e); if (s.drawable.current) s.drawable.current.brush = this.tool ?? this.last;
    };
    this.wrap.addEventListener('mousedown', press, { capture: true }); this.wrap.addEventListener('touchstart', press, { capture: true, passive: false });
    this.root.addEventListener('touchcancel', () => this.letGo());
    this.root.addEventListener('mousedown', e => e.preventDefault());   // no press here moves the focus: on an iPhone a tapped button would hand it to the note, and the keyboard would cover the tools
    this.root.addEventListener('click', e => { if (!this.isOpen && e.target !== this.grip) this.open(); });
    for (const ev of ['pointerdown', 'mousedown', 'touchstart', 'click', 'dblclick']) this.root.addEventListener(ev, e => e.stopPropagation());   // or the editor puts its cursor in the block; on an iPhone it also counts taps, and three quick ones select the paragraph
  }
  get isOpen() { return this.root.hasClass('is-open'); }
  /** In the note a board is a thumbnail; a tap opens it, with the pieces and tools beside it, and a tap anywhere else makes it a thumbnail again. */
  open() { for (const b of this.plugin.boards) if (b !== this) b.close(); this.root.addClass('is-open'); }
  close() { if (!this.isOpen) return; this.root.removeClass('is-open'); this.pick(null); this.disarm(); if (this.b.ply !== this.b.moves.length) this.go(this.b.moves.length); }
  /** A button that asks once more: the first tap turns it into Confirm, a tap on anything else turns it back. */
  sure(side, label, icon, fen) {
    const button = side.createEl('button', { cls: 'pad-board-act pad-board-sure' });
    const face = (i, text) => { button.empty(); setIcon(button.createSpan(), i); button.createSpan({ text }); button.toggleClass('is-armed', i === 'check'); }; face(icon, label);
    button.addEventListener('click', () => {
      if (this.armed?.button !== button) { this.disarm(); this.armed = { button, back: () => face(icon, label) }; return face('check', 'Confirm'); }
      this.disarm(); Object.assign(this.b, { fen, moves: [], ply: 0, marks: new Map() }); this.draw(); this.save();
    });
  }
  disarm() { this.armed?.back(); this.armed = null; }
  /** The thumbnail's corner: drag it to make the board as wide as wanted. */
  gripped() {
    let from = null;
    this.grip.addEventListener('pointerdown', e => { if (e.button) return; e.preventDefault(); this.grip.setPointerCapture(e.pointerId); from = { x: e.clientX, w: this.root.offsetWidth, most: this.root.parentElement.clientWidth }; });
    this.grip.addEventListener('pointermove', e => { if (from) { from.now = Math.round(Math.max(SMALL, Math.min(from.most, from.w + e.clientX - from.x))); this.root.style.setProperty('--size', `${from.now}px`); } });
    const done = keep => () => { const size = from?.now; from = null; if (!size) return; if (keep && size !== this.b.size) { this.b.size = size; this.save(); } else this.sized(); };
    this.grip.addEventListener('pointerup', done(true)); this.grip.addEventListener('pointercancel', done(false));
  }
  sized() { if (this.b.size) this.root.style.setProperty('--size', `${Math.max(SMALL, this.b.size)}px`); else this.root.style.removeProperty('--size'); }
  /** What undo takes back: the pieces, the moves, the marks and the size. */
  now() { const { fen, moves, ply, marks, size } = this.b; return structuredClone({ fen, moves, ply, marks, size }); }
  step(from, to) { if (!from.length) return; to.push(this.at); this.at = from.pop(); Object.assign(this.b, this.at); this.b = { ...this.b, ...this.now() }; this.draw(); this.save(true); }
  /** The block was changed in the note, by the editor's undo or another device: this board shows it, and stays open. */
  take(text) { this.past.push(this.at); this.future = []; this.text = text; requestAnimationFrame(() => { this.cg.state.dom.bounds.clear(); this.show(); }); }
  /** The phone took the finger away (a call, a system swipe): put the piece back. */
  letGo() { this.cg?.cancelMove(); if (this.cg) this.cg.state.drawable.current = undefined; this.cg?.state.dom.redraw(); }
  pick(color) { this.tool = color; if (color) this.last = color; for (const { dot, color: c } of this.dots) { dot.toggleClass('is-on', c === color); dot.setAttribute('aria-pressed', String(c === color)); } }
  squares() { return new Map([...marks(this.b).squares].map(([k, c]) => [k, `mark-${c}`])); }
  /** Seen from the other side. It saves into the note, but undo keeps to the pieces: turning the board to look never costs a step. */
  flip() { this.b.orientation = this.b.orientation === 'black' ? 'white' : 'black'; this.draw(); this.wait(); }
  /** Yellow arrows are moves in order: from the second on, each carries its number. Red ones point at something and stay plain. */
  arrows() {
    const { arrows } = marks(this.b), line = arrows.filter(a => a.brush === 'yellow');
    return arrows.map(a => ({ ...a, ...(line.length > 1 && line.includes(a) ? { label: { text: String(line.indexOf(a) + 1) } } : {}) }));
  }
  show() { this.b = read(this.text); this.at = this.now(); this.draw(); }
  /** One move back or on, the piece sliding as it goes; on from the last one is the start again. */
  walk(by) { const { ply, moves: { length: n } } = this.b; if (n) this.go(by > 0 && ply === n ? 0 : Math.max(0, ply + by), true); }
  go(ply, slide) { this.b.ply = this.at.ply = ply; this.draw(slide); }   // undo comes back to the move last looked at
  draw(slide = false) {
    this.sized(); this.steps(); const { fen, last } = play(this.b, this.b.ply); if (this.cg) this.cg.state.animation.enabled = slide;
    const config = {
      fen, lastMove: last.length ? last : undefined, orientation: this.b.orientation, coordinates: true, disableContextMenu: true, autoCastle: false,
      highlight: { lastMove: true, check: false, custom: this.squares() }, animation: { enabled: slide, duration: SLIDE_MS },
      movable: { free: true, color: 'both', showDests: false, rookCastle: false }, premovable: { enabled: false }, predroppable: { enabled: false },
      draggable: { enabled: true, showGhost: true, deleteOnDropOff: true }, selectable: { enabled: false },   // or a tapped piece jumps onto the next one picked up
      events: { change: () => this.moved() },
      drawable: { enabled: false, visible: true, defaultSnapToValidMove: false, eraseOnMovablePieceClick: false, shapes: this.arrows(), onChange: s => this.marked(s),
        brushes: Object.fromEntries(Object.entries(INK).map(([k, color]) => [k, { key: `${k}-${this.id}`, color, opacity: 1, lineWidth: 11 }])) },
    };
    if (this.cg) this.cg.set(config); else this.cg = Chessground(this.wrap, config);
  }
  steps() { this.undoer.disabled = !this.past.length; this.redoer.disabled = !this.future.length; const { ply, moves: { length: n } } = this.b; this.back.disabled = !ply; this.next.disabled = !n; this.count.setText(n ? `${ply} / ${n}` : ''); }
  /** A piece was moved, put on or taken off by hand: the next move of the line. A different one from the middle takes the place of what came after; undo brings that back. */
  moved() {
    const { b } = this, after = this.cg.getFen(), move = made(play(b, b.ply).fen, after); if (!move) return;
    if (move === b.moves[b.ply]) return this.go(b.ply + 1);
    if (!b.ply && !/-[a-h]/.test(move)) b.fen = placed(after, b.fen);   // before the first move, putting pieces on and off is setting up
    else { b.moves.splice(b.ply, Infinity, move); for (const k of b.marks.keys()) if (k > b.ply) b.marks.delete(k); b.ply++; }
    this.draw(); this.save();
  }
  marked(shapes) {
    const spot = shapes.find(s => !s.dest);   // one square: coloured in, and off again on the same colour
    const on = marks(this.b); if (spot) { if (on.squares.get(spot.orig) === spot.brush) on.squares.delete(spot.orig); else on.squares.set(spot.orig, spot.brush); }
    on.arrows = shapes.filter(s => s.dest).map(({ orig, dest, brush }) => ({ orig, dest, brush }));
    this.cg.set({ highlight: { custom: this.squares() }, drawable: { shapes: this.arrows() } }); this.save();
  }
  save(stepped) {
    if (!stepped) { this.past.push(this.at); this.future = []; this.at = this.now(); } this.steps();
    this.wait();
  }
  wait() { this.dirty = true; clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(), SAVE_MS); }
  async flush() {
    clearTimeout(this.timer); if (!this.dirty) return;
    if (this.cg.state.draggable.current || this.cg.state.drawable.current) return this.wait();   // never under a finger
    const was = this.text, now = write(this.b); this.dirty = false; if (now === was) return;
    this.text = now; this.moving = true; clearTimeout(this.still); this.still = setTimeout(() => { this.moving = false; }, 2000);   // one timer: an earlier save's would end this one's wait, and the board would be made anew, closed and with nothing to undo
    const near = this.owner?.ctx.getSectionInfo(this.owner.containerEl)?.lineStart ?? 0, { workspace, vault } = this.plugin.app;
    const view = workspace.getLeavesOfType('markdown').map(l => l.view).find(v => v instanceof MarkdownView && v.file?.path === this.path && v.getMode() === 'source');
    let wrote = false;
    if (view) {   // through the editor, so undo takes it back
      const r = replace(view.editor.getValue(), was, now, near);
      if (r) { const { editor } = view, none = r.to === r.from, from = editor.posToOffset({ line: r.from, ch: 0 });
        editor.cm.dispatch({ changes: { from, to: none ? from : editor.posToOffset({ line: r.to - 1, ch: editor.getLine(r.to - 1).length }), insert: r.lines.join('\n') + (none ? '\n' : '') } });   // not replaceRange: that also scrolls to the cursor, and a note scrolled down to the tools jumped at each move
        wrote = true; view.save(); /* now: the editor's own wait is 2 s, and the other device waits with it */ }
    } else {
      const file = vault.getFileByPath(this.path);
      if (file) await vault.process(file, note => { const r = replace(note, was, now, near); if (!r) return note; wrote = true; const l = note.split('\n'); l.splice(r.from, r.to - r.from, ...r.lines); return l.join('\n'); });
    }
    if (!wrote) { this.text = was; this.moving = false; this.past = []; this.future = []; this.show(); }   // the note changed under it (the other device): never show what was not saved
  }
  destroy() { this.flush(); this.cg?.destroy(); this.plugin.boards.delete(this); }
}

/** One place in a note where a board stands. Obsidian draws a block again after each save; the living board moves over, so nothing blinks, it stays open and the colour stays picked. */
class Place extends MarkdownRenderChild {
  constructor(plugin, el, ctx, source) { super(el); Object.assign(this, { plugin, ctx, source }); }
  onload() {
    const { boards } = this.plugin, path = this.ctx.sourcePath, 
      moving = [...boards].find(b => b.moving && b.path === path && b.text === this.source && b.owner.ctx.containerEl === this.ctx.containerEl);   // the same pane: one note can be open in two
    if (!moving) { const changed = this.changed(); if (!changed) return this.fresh(); changed.owner.board = null; changed.take(this.source); return this.hold(changed); }
    const old = moving.owner; old.board = null; moving.moving = false; this.hold(moving);
    moving.cg.state.dom.bounds.clear();   // it stands as drawn; a redraw here, before Obsidian puts the block in the page, would make it 0 wide
    // of two blocks with the same text, the editor gives the place this board left to the other one: that one's living board moves in before the next paint
    requestAnimationFrame(() => {
      if (old.gone || old.board || !old.containerEl.isConnected) return;
      const twin = [...boards].find(b => b.cg && b.owner.gone && b.path === path && b.text === old.source && b.owner.ctx.containerEl === this.ctx.containerEl);
      if (twin) { old.hold(twin); twin.cg.state.dom.bounds.clear(); } else { old.fresh(); old.board.show(); }
    });
  }
  /** The one board of this pane whose text the note no longer has: this block is what became of it. */
  changed() {
    const { boards, app } = this.plugin, here = this.ctx.containerEl, view = app.workspace.getLeavesOfType('markdown').map(l => l.view).find(v => v.containerEl?.contains(here)); if (!view?.getViewData) return null;
    const note = view.getViewData(), gone = [...boards].filter(b => b.cg && !b.dirty && b.path === this.ctx.sourcePath && b.owner.ctx.containerEl === here && !replace(note, b.text, b.text));
    return gone.length === 1 ? gone[0] : null;
  }
  hold(board) { this.board = board; board.owner = this; this.containerEl.appendChild(board.root); }
  fresh() {
    const b = new Board(this.plugin, this.ctx.sourcePath, this.source); this.plugin.boards.add(b); this.hold(b);
    requestAnimationFrame(() => { if (!b.cg) b.show(); });
  }
  onunload() { this.gone = true; const b = this.board; if (b) setTimeout(() => { if (b.owner === this) b.destroy(); }, b.moving || b.dirty ? 2500 : 250); }
}

export default class PadBoard extends Plugin {
  boards = new Set();
  onload() {
    for (const word of ['chess', 'chessboard']) this.registerMarkdownCodeBlockProcessor(word, (source, el, ctx) => { ctx.addChild(new Place(this, el, ctx, source)); });
    const word = { id: 'insert', name: 'Insert chessboard', icon: 'crown' };
    this.addCommand({ ...word, callback: () => this.insert() }); this.addRibbonIcon(word.icon, word.name, () => this.insert());
    this.registerEvent(this.app.workspace.on('editor-menu', menu => menu.addItem(i => i.setTitle(word.name).setIcon(word.icon).onClick(() => this.insert()))));
    this.listen(document); this.registerEvent(this.app.workspace.on('window-open', (_, win) => this.listen(win.document)));
  }
  /** A tap outside the open board closes it; one that began on the board (a piece dragged off) does not. */
  listen(doc) {
    let on = null;
    this.registerDomEvent(doc, 'pointerdown', e => { on = null; for (const b of this.boards) { if (b.root.contains(e.target)) on = b; if (b.armed && !b.armed.button.contains(e.target)) b.disarm(); } }, { capture: true });
    this.registerDomEvent(doc, 'click', e => { for (const b of this.boards) if (b !== on && b.root.ownerDocument === doc && !b.root.contains(e.target)) b.close(); }, { capture: true });
  }
  /** A new board, all 32 pieces at the start: under the cursor's line while writing, at the end of the note while reading. */
  async insert() {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView), block = `\`\`\`chessboard\nfen: ${START}\n\`\`\`\n`;
    if (!view?.file) { new Notice('Open a note first'); return; }
    if (view.getMode() !== 'source') { await this.app.vault.process(view.file, note => `${note.trimEnd()}${note.trim() ? '\n\n' : ''}${block}`); return; }
    const { editor } = view, line = under(editor.getValue().split('\n'), editor.getCursor().line), before = editor.getLine(line), text = (before.trim() ? '\n\n' : '') + block;
    editor.replaceRange(text, { line, ch: before.length }); editor.setCursor({ line: line + text.split('\n').length - 1, ch: 0 });
  }
  onunload() { for (const b of [...this.boards]) b.destroy(); }
}
