// Picture Cross — a game plug-in for the family games shell (see GAMES.md).
//
// A picture-logic puzzle: every row and column has number clues, the lengths of its runs of filled squares
// in order. Fill the right squares and a small picture appears; when it is finished it is shown in colour
// with its name ("You revealed a teapot!"). The pictures are original pixel drawings, and every one is
// checked (by the same line solver that Help uses) to be solvable by line logic alone: no guessing, ever.
//
// Grandparent-first: big squares (zoom on small phones for the large size), a big Fill / Mark switch,
// a gentle mode that puts a wrong square right at once (with words saying why) and crosses off the rest of a
// finished line, clues explained in plain words for the square you are on, unlimited Undo,
// and Help that first points to a row or column where logic can make progress, then fills a square.
//
// Accessible: the squares are an ARIA grid with a roving tab stop. Arrow keys move, Space/Enter use the
// chosen tool, F fills, X marks, Backspace clears, C reads the clues, H helps, U undoes, + and − zoom.
// Each square has a spoken name ("Row 3, column 2, filled") and its row and column clues as its description.
// Deterministic: { g:'picross', s:seed, z:5|8|10, m:0|1 } picks the same picture on every device.

// ───────────────────────────── the pictures ─────────────────────────────
// [name, fill colour, rows ('#' filled, '.' empty), givens?: [[row, col], …] pre-filled to make it line-solvable]
// Colours keep at least 3:1 against the white board, so the finished picture stays clear.
const LIB = {
  5: [
    ['heart', '#c62828', ['.#.#.', '#####', '#####', '.###.', '..#..']],
    ['house', '#a0461f', ['..#..', '.###.', '#####', '##.##', '##.##']],
    ['fir tree', '#2e7d32', ['..#..', '.###.', '#####', '..#..', '..#..']],
    ['mug', '#1565c0', ['###..', '#####', '###.#', '#####', '###..']],
    ['tulip', '#c2185b', ['#.#.#', '#####', '.###.', '..#..', '.##..']],
    ['bell', '#946200', ['..#..', '.###.', '.###.', '#####', '..#..']],
    ['fish', '#d84315', ['.....', '.##.#', '####.', '.##.#', '.....']],
    ['sailboat', '#1e5aa8', ['..#..', '..##.', '..###', '#####', '.##..']],
    ['sun', '#b45309', ['#.#.#', '.###.', '#####', '.###.', '#.#.#']],
    ['moon', '#3949ab', ['.###.', '##...', '##...', '##...', '.###.']],
    ['pair of cherries', '#b71c1c', ['...#.', '..#.#', '.#..#', '##.##', '##.##']],
    ['smiling face', '#a15c00', ['.#.#.', '.#.#.', '.....', '#...#', '.###.'], [[3, 0]]],
  ],
  8: [
    ['teapot', '#00796b', ['...##...', '..####..', '#.######', '.#####.#', '.#####.#', '..######', '..####..', '.######.']],
    ['umbrella', '#7b1fa2', ['...##...', '.######.', '########', '#.####.#', '...#....', '...#....', '...#.#..', '....#...']],
    ['cat', '#8d4a12', ['.#....#.', '##....##', '########', '##.##.##', '########', '###..###', '.######.', '..####..']],
    ['key', '#8a6d00', ['..####..', '.##..##.', '.##..##.', '..####..', '...##...', '...####.', '...##...', '...###..']],
    ['apple', '#c62828', ['....##..', '...#....', '.##.###.', '########', '########', '########', '.######.', '..##.##.']],
    ['anchor', '#0d47a1', ['...##...', '..#..#..', '...##...', '.######.', '...##...', '#..##..#', '##.##.##', '..####..']],
    ['bird', '#1976d2', ['.....##.', '....#.##', '#...###.', '##.####.', '.######.', '..####..', '...#.#..', '..######']],
    ['crown', '#a16207', ['...##...', '#..##..#', '##.##.##', '########', '#.#..#.#', '########', '########', '........']],
    ['snail', '#795548', ['.####...', '#....#..', '#.##.#.#', '#.#..#.#', '#.####.#', '#.....##', '########', '........']],
    ['mushroom', '#c62828', ['..####..', '.#.##.#.', '########', '########', '...##...', '...##...', '...##...', '..####..']],
  ],
  10: [
    ['star', '#a87000', ['....##....', '....##....', '...####...', '##########', '.########.', '..######..', '..######..', '.###..###.', '.##....##.', '.#......#.']],
    ['owl', '#6d4c41', ['#........#', '##......##', '##########', '#..####..#', '#.#.##.#.#', '##########', '####..####', '##########', '.########.', '..#....#..']],
    ['butterfly', '#8e24aa', ['...#..#...', '##..##..##', '###.##.###', '##########', '.########.', '..######..', '.########.', '####..####', '###.##.###', '.#..##..#.']],
    ['lighthouse', '#c62828', ['....##....', '...####...', '#..#..#..#', '...####...', '...####...', '...#..#...', '..######..', '..##..##..', '..######..', '##########']],
    ['rabbit', '#616161', ['..#.#.....', '..#.#.....', '..###.....', '.##.#.....', '.####.....', '..######..', '.########.', '.#########', '.########.', '..##..##..']],
    ['duck', '#9a6a00', ['..###.....', '.##.##....', '###.##....', '..###.....', '..####...#', '.#########', '.########.', '..######..', '..........', '##.##.##.#']],
    ['rocket', '#455a64', ['....##....', '...####...', '...#..#...', '...#..#...', '...####...', '..######..', '.###..###.', '##.####.##', '#..#..#..#', '...#..#...']],
    ['teacup', '#00838f', ['..#..#....', '...#..#...', '..#..#....', '##########', '########.#', '########.#', '.########.', '..######..', '##########', '.########.']],
    ['flower pot', '#d81b60', ['..#.##.#..', '..######..', '...####...', '....##....', '##..##..##', '.##.##.##.', '..######..', '##########', '.########.', '..######..']],
    ['snowman', '#546e7a', ['...####...', '..######..', '..#.##.#..', '..######..', '...####...', '.########.', '####.#####', '##########', '####.#####', '.########.']],
  ],
};
const SIZES = [5, 8, 10];
const SIZE_NAME = { 5: 'Small', 8: 'Medium', 10: 'Large' };
const ZOOM = [44, 56, 72];                              // zoomed-in square sizes, used when the whole puzzle would be smaller
const MIN_CELL = 24, MAX_CELL = 96, HIST = 120;
const ZOOM_BELOW = 38;                                  // offer zoom only when the squares would be smaller than this
const BLANK = 0, FILLED = 1, MARKED = 2;               // a square on the board; for the solver 0 = unknown, 1 = filled, 2 = empty

function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const aName = name => `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`;
const motionReduced = () => document.documentElement.dataset.motion === 'reduce' || !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// ───────────────────────────── line logic ─────────────────────────────
/** Run lengths of filled squares: [1,0,1,1] → [1, 2]; an empty line → []. */
function cluesOf(bits) { const out = []; let run = 0; for (const b of bits) { if (b === 1) run++; else if (run) { out.push(run); run = 0; } } if (run) out.push(run); return out; }
const sameRuns = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

/** Every way the clue fits this line (0 unknown, 1 filled, 2 empty); the squares they all agree on are settled.
 *  Returns the settled line (a new array), or null if the clue can't fit at all. */
function solveLine(clue, line) {
  const n = line.length, k = clue.length, W = k + 1;
  const fb = new Int16Array(n + 1), eb = new Int16Array(n + 1);
  for (let i = 0; i < n; i++) { fb[i + 1] = fb[i] + (line[i] === FILLED ? 1 : 0); eb[i + 1] = eb[i] + (line[i] === MARKED ? 1 : 0); }
  const memo = new Int8Array((n + 1) * W).fill(-1);
  const fits = (i, j) => { const e = i + clue[j]; return e <= n && eb[e] === eb[i] && (e === n || line[e] !== FILLED); };
  const can = (i, j) => {                              // can squares i… hold runs j…?
    const key = i * W + j; if (memo[key] >= 0) return memo[key] === 1;
    const ok = j === k ? fb[n] === fb[i] : (i < n && line[i] !== FILLED && can(i + 1, j)) || (fits(i, j) && can(Math.min(n, i + clue[j] + 1), j + 1));
    memo[key] = ok ? 1 : 0; return ok;
  };
  if (!can(0, 0)) return null;
  const canF = new Uint8Array(n), canE = new Uint8Array(n), seen = new Uint8Array((n + 1) * W), stack = [0];
  while (stack.length) {
    const key = stack.pop(); if (seen[key]) continue; seen[key] = 1;
    const i = (key / W) | 0, j = key % W;
    if (j === k) { for (let c = i; c < n; c++) canE[c] = 1; continue; }
    if (i < n && line[i] !== FILLED && can(i + 1, j)) { canE[i] = 1; stack.push((i + 1) * W + j); }
    const e = i + clue[j], nx = Math.min(n, e + 1);
    if (fits(i, j) && can(nx, j + 1)) { for (let c = i; c < e; c++) canF[c] = 1; if (e < n) canE[e] = 1; stack.push(nx * W + j + 1); }
  }
  const out = Array.from(line);
  for (let c = 0; c < n; c++) { if (canF[c] && !canE[c]) out[c] = FILLED; else if (canE[c] && !canF[c]) out[c] = MARKED; }
  return out;
}
const lineOf = (g, n, axis, k) => Array.from({ length: n }, (_, t) => g[axis === 'row' ? k * n + t : t * n + k]);
const idxOf = (n, axis, k, t) => axis === 'row' ? k * n + t : t * n + k;

/** Line logic over the whole grid until nothing more can be settled. Returns the grid (0 where still
 *  unknown), or null on a contradiction. A puzzle is line-solvable when nothing is left unknown. */
function solveGrid(rows, cols, known) {
  const n = rows.length, g = Uint8Array.from(known), dirty = { row: new Uint8Array(n).fill(1), col: new Uint8Array(n).fill(1) };
  for (let again = true; again;) {
    again = false;
    for (const [axis, other, clues] of [['row', 'col', rows], ['col', 'row', cols]]) for (let k = 0; k < n; k++) if (dirty[axis][k]) {
      dirty[axis][k] = 0;
      const line = lineOf(g, n, axis, k), out = solveLine(clues[k], line); if (!out) return null;
      for (let t = 0; t < n; t++) if (out[t] !== line[t]) { g[idxOf(n, axis, k, t)] = out[t]; dirty[other][t] = 1; again = true; }
    }
  }
  return g;
}

// ───────────────────────────── puzzles ─────────────────────────────
const cache = new Map();
/** The puzzle for a seed and size: one picture from the library (sometimes mirrored). Pure + deterministic. */
function puzzle(s, z) {
  const key = `${s}:${z}`; if (cache.has(key)) return cache.get(key);
  const list = LIB[z], r = rng((s ^ 0x51C7055) >>> 0), [name, colour, rows, givens = []] = list[Math.floor(r() * list.length)], flip = r() < 0.5;
  const n = z, sol = new Uint8Array(n * n), giv = new Uint8Array(n * n), at = (y, x) => y * n + (flip ? n - 1 - x : x);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) sol[at(y, x)] = rows[y][x] === '#' ? 1 : 0;
  for (const [y, x] of givens) giv[at(y, x)] = 1;
  const P = { n, name, colour, sol, giv, flip, rows: [], cols: [] };
  for (let k = 0; k < n; k++) { P.rows.push(cluesOf(lineOf(sol, n, 'row', k))); P.cols.push(cluesOf(lineOf(sol, n, 'col', k))); }
  if (cache.size > 12) cache.delete(cache.keys().next().value);
  cache.set(key, P); return P;
}

// ───────────────────────────── saved state ─────────────────────────────
/** Untrusted saved state → { cells, hist, tool, mistakes, hints }, or null (then the game starts afresh). */
function fromState(st, P) {
  try {
    const N = P.n * P.n;
    if (!st || typeof st !== 'object' || Array.isArray(st) || st.v !== 1) return null;
    if (typeof st.c !== 'string' || st.c.length !== N || !/^[012]+$/.test(st.c)) return null;
    const cells = Uint8Array.from(st.c, ch => +ch);
    for (let i = 0; i < N; i++) if (P.giv[i] && cells[i] !== FILLED) return null;
    const hist = [];
    if (st.h != null) {
      if (!Array.isArray(st.h) || st.h.length > 1000) return null;
      for (const e of st.h.slice(-HIST)) {
        if (!Array.isArray(e) || !e.length || e.length % 2 || e.length > 2 * N) return null;
        for (let k = 0; k < e.length; k += 2) {
          const i = e[k], v = e[k + 1];
          if (!Number.isInteger(i) || i < 0 || i >= N || P.giv[i] || !Number.isInteger(v) || v < 0 || v > 2) return null;
        }
        hist.push(e.slice());
      }
    }
    if (st.t != null && st.t !== FILLED && st.t !== MARKED) return null;
    const num = x => Number.isInteger(x) && x >= 0 && x < 1e6 ? x : 0;
    return { cells, hist, tool: st.t === MARKED ? MARKED : FILLED, mistakes: num(st.mi), hints: num(st.hi) };
  } catch (_) { return null; }
}

/** A clue in plain words: [2, 2] → "fill 2, gap, 2". */
function clueWords(clue, n) {
  if (!clue.length) return 'leave it empty';
  if (clue.length === 1) return clue[0] === n ? `fill all ${n}` : clue[0] === 1 ? 'fill just 1' : `fill ${clue[0]} together`;
  return `fill ${clue.join(', gap, ')}`;
}
const INTRO = 'Each number is a block to fill.\nStart with the biggest numbers.';

// ───────────────────────────── the game ─────────────────────────────
let instances = 0;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

class PictureCross {
  constructor(host, hooks = {}) {
    this.host = host; this.hooks = hooks; this.ns = `pcx${++instances}`;
    this.tool = FILLED; this.sel = 0; this.hist = []; this.hints = 0; this.mistakes = 0; this.stamp = 0; this.nudge = null;
    this.zi = 0; this.levels = [40]; this.zoomable = false; this._done = false; this.press = null; this.timers = new Set();
    this.ok = { row: [], col: [] };
    const root = this.root = el('div', 'pcx'); root.setAttribute('role', 'region'); root.setAttribute('aria-label', 'Picture Cross');
    const keys = el('p', 'pcx-sr', 'Picture Cross. Each number beside a row or above a column is a block of filled squares there, in order, with at least one empty square between blocks. For example 2 2 means 2 filled, a gap, then 2 more. ' +
      'Arrow keys move between squares. Space or Enter uses the chosen tool, F fills a square, X marks it as empty, Backspace clears it. C reads the clues, H asks for help, U undoes, plus and minus zoom.');
    keys.id = `${this.ns}-keys`;
    this.live = null;
    if (!hooks.announce) { this.live = el('div', 'pcx-sr'); this.live.setAttribute('role', 'status'); this.live.setAttribute('aria-live', 'polite'); }
    // the board: column clues on top, row clues on the left (both stay in view when zoomed in), the squares
    this.scroll = el('div', 'pcx-scroll');
    this.board = el('div', 'pcx-board');
    const corner = el('div', 'pcx-corner'); corner.setAttribute('aria-hidden', 'true');
    this.colBox = el('div', 'pcx-cols'); this.colBox.setAttribute('role', 'group'); this.colBox.setAttribute('aria-label', 'Column clues');
    this.rowBox = el('div', 'pcx-rows'); this.rowBox.setAttribute('role', 'group'); this.rowBox.setAttribute('aria-label', 'Row clues');
    this.grid = el('div', 'pcx-grid'); this.grid.setAttribute('role', 'grid'); this.grid.setAttribute('aria-describedby', keys.id);
    this.grid.tabIndex = -1;                             // the shell focuses the grid on start; it hands focus to the chosen square
    this.board.append(corner, this.colBox, this.rowBox, this.grid); this.scroll.append(this.board);
    // the tools: two big switches, and a line of words that says what is happening
    this.side = el('div', 'pcx-side');
    this.tools = el('div', 'pcx-tools'); this.tools.setAttribute('role', 'group'); this.tools.setAttribute('aria-label', 'Tool');
    const toolBtn = (icon, label, t) => {
      const b = el('button', `pcx-tool pcx-tool-${t === FILLED ? 'fill' : 'mark'}`); b.type = 'button'; b.dataset.t = t;
      const ic = el('span', 'pcx-tool-ico', icon); ic.setAttribute('aria-hidden', 'true');
      b.append(ic, el('span', 'pcx-tool-txt', label)); this.tools.append(b); return b;
    };
    this.fillBtn = toolBtn('■', 'Fill', FILLED); this.markBtn = toolBtn('✕', 'Mark', MARKED);
    this.msg = el('p', 'pcx-msg');
    this.side.append(this.tools, this.msg);
    root.append(keys, this.scroll, this.side); if (this.live) root.append(this.live);
    host.append(root);
    this._bind();
  }

  // ───── shell API ─────
  async load(recipe, { state } = {}) {
    const r = picross.normalize(recipe) || { g: 'picross', s: 0, z: 5, m: 1 };
    this.recipe = r; this.P = puzzle(r.s, r.z); this.gentle = r.m !== 0;
    const st = state ? fromState(state, this.P) : null;
    this.cells = st ? st.cells : Uint8Array.from(this.P.giv);
    this.hist = st ? st.hist : []; this.tool = st ? st.tool : FILLED; this.mistakes = st ? st.mistakes : 0; this.hints = st ? st.hints : 0;
    this.nudge = null; this.stamp++; this.zi = 0; this._zoomSaid = null;
    this._done = this._solved();
    this._build(); this._lines();
    if (!st && this.gentle) for (const axis of ['row', 'col']) for (let k = 0; k < this.P.n; k++) if (this.ok[axis][k])
      for (let t = 0; t < this.P.n; t++) { const i = idxOf(this.P.n, axis, k, t); if (this.cells[i] === BLANK) this.cells[i] = MARKED; }
    const firstOpen = this.cells.findIndex(c => c === BLANK);
    this.sel = firstOpen < 0 ? 0 : firstOpen;
    this._layout();
    if (this._done) this._showDone(); else this._note(INTRO);
    this._render(); this._progress();
    // the shell sets its zoom buttons after load(); say ours once it has
    this._later(() => this.hooks.onZoomable?.(this.zoomable), 0);
  }
  state() {
    return { v: 1, c: Array.from(this.cells).join(''), h: this.hist.slice(-HIST), t: this.tool, mi: this.mistakes, hi: this.hints };
  }
  progress() {
    let done = 0, total = 0;
    if (this.P) for (let i = 0; i < this.cells.length; i++) if (this.P.sol[i] && !this.P.giv[i]) { total++; if (this.cells[i] === FILLED) done++; }
    return { done, total };
  }
  get done() { return this._done; }
  stats() { return { hints: this.hints, mistakes: this.mistakes }; }
  resize() { this._layout(); }
  destroy() {
    for (const t of this.timers) clearTimeout(t); this.timers.clear();
    this.press = null; this.root.remove();
  }

  undo() {
    if (!this.P) return;
    if (this._done) { this._say('The picture is finished.'); return; }
    const e = this.hist.pop(); if (!e) { this._tell('Nothing to undo.'); return; }
    for (let k = e.length - 2; k >= 0; k -= 2) this.cells[e[k]] = e[k + 1];
    this.sel = e[0]; this.stamp++;
    this._lines(); this._render(); this._focusSel(); this._progress(); this.hooks.onChange?.();
    this._tell(e.length > 2 ? `Undone: ${e.length / 2} squares are back as they were.` : `Undone. ${this._cap(this._where(e[0]))} is ${this._word(this.cells[e[0]])} again.`);
  }

  /** First press: point to a line where logic can make progress. Second press (nothing changed since): do one step. */
  help() {
    if (!this.P || this._done) return;
    const nd = this.nudge;
    if (nd && nd.stamp === this.stamp) { this._step(nd); return; }
    const { n, sol } = this.P, cells = this.cells;
    let wrong = -1;
    for (let i = 0; i < n * n && wrong < 0; i++) if ((cells[i] === FILLED && !sol[i]) || (cells[i] === MARKED && sol[i])) wrong = i;
    this.hints++;
    if (wrong >= 0) {
      this.nudge = { kind: 'fix', i: wrong, stamp: this.stamp };
      this.sel = wrong; this._render(); this._focusSel(); this._ensureVisible(wrong);
      this._tell(`${this._cap(this._where(wrong))} isn’t right. Press Help again and I’ll fix it.`);
      this.hooks.onChange?.(); return;
    }
    const best = this._bestLine();
    if (!best) {                                       // never expected (every picture is line-solvable), but always help
      const i = sol.findIndex((v, j) => v && cells[j] !== FILLED);
      if (i >= 0) { this.nudge = { kind: 'fix', i, stamp: this.stamp }; this._tell(`Try ${this._where(i)}. Press Help again and I’ll fill it.`); this.sel = i; this._render(); }
      this.hooks.onChange?.(); return;
    }
    this.nudge = { kind: 'line', ...best, stamp: this.stamp };
    const name = `${best.axis === 'row' ? 'row' : 'column'} ${best.k + 1}`, clue = (best.axis === 'row' ? this.P.rows : this.P.cols)[best.k];
    this._render(); this._ensureVisible(idxOf(n, best.axis, best.k, best.fills.length ? best.fills[0] : best.empties[0]));
    const again = best.fills.length ? 'Press Help again and I’ll fill a square.' : 'Press Help again and I’ll mark them.';
    this._note(`Look at ${name}${best.fills.length ? '' : ': some squares must stay empty'}. ${again}`);
    this._say(`Look at ${name}, clue ${clue.length ? clue.join(', ') : '0'}. You can work out ${best.fills.length ? 'a square to fill' : 'squares that must stay empty'} there. ${again}`);
    this.hooks.onChange?.();
  }

  zoomIn() { if (this.zi < this.levels.length - 1) { this.zi++; this._applyZoom(); } else this._tell('That’s as big as the squares go.'); }
  zoomOut() { if (this.zi > 0) { this.zi--; this._applyZoom(); } else this._tell('You can already see the whole puzzle.'); }
  showAll() { this.zi = 0; this._applyZoom(); }

  snapshot() {
    const W = 1200, H = 900, c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'), P = this.P; if (!P) return c;
    const { n, sol, colour, name } = P, size = 680, cs = size / n, x0 = (W - size) / 2, y0 = 40;
    g.fillStyle = '#fbf4e6'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#ffffff'; g.fillRect(x0, y0, size, size);
    g.strokeStyle = '#ece3cf'; g.lineWidth = 2;
    for (let k = 1; k < n; k++) { g.beginPath(); g.moveTo(x0 + k * cs, y0); g.lineTo(x0 + k * cs, y0 + size); g.moveTo(x0, y0 + k * cs); g.lineTo(x0 + size, y0 + k * cs); g.stroke(); }
    g.fillStyle = colour;
    for (let i = 0; i < n * n; i++) if (sol[i]) g.fillRect(x0 + (i % n) * cs + 1, y0 + ((i / n) | 0) * cs + 1, cs - 2, cs - 2);
    g.strokeStyle = '#2b2118'; g.lineWidth = 6; g.strokeRect(x0, y0, size, size);
    g.fillStyle = '#2b2118'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = "700 54px 'Atkinson Hyperlegible', system-ui, sans-serif"; g.fillText(this._cap(aName(name)), W / 2, y0 + size + 70);
    g.font = '600 34px Georgia, serif'; g.fillText(`Picture Cross · ${n}×${n}`, W / 2, y0 + size + 130);
    return c;
  }

  // ───── layout ─────
  _build() {
    const { n, rows, cols } = this.P, ns = this.ns, sep = n === 10 ? 5 : n === 8 ? 4 : 0;
    const edge = k => sep && k % sep === sep - 1 && k < n - 1;
    const clueBox = (clue, axis, k) => {
      const b = el('div', `pcx-clue pcx-${axis === 'row' ? 'rc' : 'cc'}`); b.id = `${ns}-${axis === 'row' ? 'r' : 'c'}${k}`;
      if (edge(k)) b.classList.add('edge');
      const tick = el('span', 'pcx-tick', '✓'); tick.setAttribute('aria-hidden', 'true');
      const nums = el('span', 'pcx-nums'); nums.setAttribute('aria-hidden', 'true');
      for (const v of clue.length ? clue : [0]) nums.append(el('span', 'pcx-num', String(v)));
      b.append(tick, nums, el('span', 'pcx-sr'));
      return b;
    };
    this.rowClue = rows.map((c, k) => clueBox(c, 'row', k));
    this.colClue = cols.map((c, k) => clueBox(c, 'col', k));
    this.rowBox.replaceChildren(...this.rowClue); this.colBox.replaceChildren(...this.colClue);
    this.cellEls = []; const rowEls = [];
    for (let y = 0; y < n; y++) {
      const row = el('div', 'pcx-row'); row.setAttribute('role', 'row');
      for (let x = 0; x < n; x++) {
        const c = el('div', 'pcx-cell'); c.setAttribute('role', 'gridcell'); c.tabIndex = -1; c.dataset.i = y * n + x;
        c.setAttribute('aria-describedby', `${ns}-r${y} ${ns}-c${x}`);
        if (edge(x)) c.classList.add('edge-r');
        if (edge(y)) c.classList.add('edge-b');
        row.append(c); this.cellEls.push(c);
      }
      rowEls.push(row);
    }
    this.grid.replaceChildren(...rowEls);
    this.grid.setAttribute('aria-label', `Picture grid, ${n} rows by ${n} columns`);
    this.root.style.setProperty('--n', String(n));
    this.root.classList.remove('pcx-done');
  }
  _setCell(px) { this.root.style.setProperty('--cell', px + 'px'); }
  /** Fit the whole puzzle on screen; if that makes the squares small, offer zoom (the clues stay in view). */
  _layout() {
    if (!this.P || !this.cellEls) return;
    const W = Math.max(200, this.host.clientWidth || innerWidth), H = Math.max(200, this.host.clientHeight || innerHeight), n = this.P.n;
    const land = W > H * 1.15;
    this.root.classList.toggle('pcx-portrait', !land); this.root.classList.toggle('pcx-landscape', land);
    // the space left for the board once the tools have theirs (the board and tools sit together, centred)
    const cs = getComputedStyle(this.root), gap = parseFloat(cs.columnGap) || 0;
    const iw = this.root.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
    const ih = this.root.clientHeight - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0);
    // (measured with the message box at its reserved two lines, so longer messages never resize the board)
    this.root.classList.add('pcx-measure');
    this._setCell(MIN_CELL);
    const sideH = this.side.offsetHeight;
    const aw = Math.floor(land ? iw - gap - this.side.offsetWidth : iw), ah = Math.floor(land ? ih : ih - gap - sideH);
    const fits = c => { this._setCell(c); return this.board.offsetWidth <= aw && this.board.offsetHeight <= ah; };
    let lo = MIN_CELL, hi = MAX_CELL;
    if (fits(hi)) lo = hi;
    else while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (fits(mid)) lo = mid; else hi = mid; }
    this.root.classList.remove('pcx-measure');
    this.fit = lo;
    const was = this.zoomable;
    this.zoomable = lo < ZOOM_BELOW;
    this.levels = this.zoomable ? [lo, ...ZOOM.filter(z => z >= lo + 6)] : [lo];
    this.zi = Math.min(this.zi, this.levels.length - 1);
    this._setCell(this.levels[this.zi]);
    this.root.classList.toggle('pcx-zoomed', this.zi > 0);
    // the board scrolls (when zoomed in) inside the space it was given; in portrait the board and tools are
    // centred as a group and the message box may grow into the room below without moving anything
    const S = this.scroll.style; S.maxWidth = aw + 'px'; S.maxHeight = ah + 'px';
    this.room = land ? null : { ih, gap, sideH, ah };
    this._centre();
    if (was !== this.zoomable) this.hooks.onZoomable?.(this.zoomable);
  }
  /** In portrait, centre the board and tools as a group in the space they have (zooming changes the board's height). */
  _centre() {
    const r = this.room;
    this.scroll.style.marginTop = r ? Math.max(0, Math.floor((r.ih - Math.min(this.board.offsetHeight, r.ah) - r.gap - r.sideH) / 2)) + 'px' : '';
    this._fitMsg();
  }
  _applyZoom() {
    if (!this.P) return;
    this._setCell(this.levels[this.zi]);
    this.root.classList.toggle('pcx-zoomed', this.zi > 0);
    this._centre();
    if (this.zi === 0) { this.scroll.scrollLeft = 0; this.scroll.scrollTop = 0; } else this._ensureVisible(this.sel, true);
    this._note(this.zi === 0 ? 'Showing the whole puzzle.' : 'Zoomed in. Slide the puzzle to move around.');
    this._say(this.zi === 0 ? 'Showing the whole puzzle.' : `Zoomed in: bigger squares. ${this.zi < this.levels.length - 1 ? 'Zoom in again for even bigger ones. ' : ''}Slide the puzzle to move around; the clues stay in view.`);
  }
  /** Keep a square in view when zoomed in, clear of the clues that stay pinned to the top and left. */
  _ensureVisible(i, center = false) {
    if (!this.zi || !this.cellEls?.[i]) return;
    const S = this.scroll, sr = S.getBoundingClientRect(), cr = this.cellEls[i].getBoundingClientRect();
    const left = sr.left + this.rowBox.offsetWidth, top = sr.top + this.colBox.offsetHeight, right = sr.left + S.clientWidth, bottom = sr.top + S.clientHeight;
    if (center) {
      S.scrollLeft += (cr.left + cr.width / 2) - (left + right) / 2; S.scrollTop += (cr.top + cr.height / 2) - (top + bottom) / 2; return;
    }
    if (cr.left < left) S.scrollLeft -= left - cr.left + 4; else if (cr.right > right) S.scrollLeft += cr.right - right + 4;
    if (cr.top < top) S.scrollTop -= top - cr.top + 4; else if (cr.bottom > bottom) S.scrollTop += cr.bottom - bottom + 4;
  }

  // ───── drawing ─────
  _lines() {
    const { n, rows, cols } = this.P;
    // gentle: a clue is ticked only when its line is exactly right; classic: when its runs match the clue
    const right = (axis, k) => { const a = lineOf(this.cells, n, axis, k); for (let t = 0; t < n; t++) if ((a[t] === FILLED) !== !!this.P.sol[idxOf(n, axis, k, t)]) return false; return true; };
    const ok = (axis, k, clue) => this.gentle ? right(axis, k) : sameRuns(cluesOf(lineOf(this.cells, n, axis, k)), clue);
    for (let k = 0; k < n; k++) { this.ok.row[k] = ok('row', k, rows[k]); this.ok.col[k] = ok('col', k, cols[k]); }
  }
  _copyOk() { return { row: this.ok.row.slice(), col: this.ok.col.slice() }; }
  _render() {
    const { n, sol, giv, rows, cols } = this.P, cells = this.cells, sel = this.sel, sy = (sel / n) | 0, sx = sel % n, done = this._done;
    const nd = this.nudge && this.nudge.stamp === this.stamp ? this.nudge : null;
    const hintAt = (y, x) => nd && (nd.kind === 'fix' ? nd.i === y * n + x : nd.axis === 'row' ? nd.k === y : nd.k === x);
    for (let i = 0; i < n * n; i++) {
      const c = this.cellEls[i], v = cells[i], y = (i / n) | 0, x = i % n;
      const bad = this.gentle && !done && ((v === FILLED && !sol[i]) || (v === MARKED && !!sol[i]));
      c.classList.toggle('f', v === FILLED); c.classList.toggle('x', v === MARKED); c.classList.toggle('g', !!giv[i]); c.classList.toggle('bad', bad);
      c.classList.toggle('sel', !done && i === sel); c.classList.toggle('hl', !done && i !== sel && (y === sy || x === sx));
      c.classList.toggle('hint', !done && !!hintAt(y, x));
      c.tabIndex = i === sel ? 0 : -1;
      c.setAttribute('aria-label', `Row ${y + 1}, column ${x + 1}, ${this._word(v, giv[i])}${bad ? (v === FILLED ? ', should stay empty' : ', should be filled') : ''}`);
      if (giv[i] || done) c.setAttribute('aria-readonly', 'true'); else c.removeAttribute('aria-readonly');
    }
    for (const [axis, boxes, clues, cur] of [['row', this.rowClue, rows, sy], ['col', this.colClue, cols, sx]]) boxes.forEach((b, k) => {
      const ok = this.ok[axis][k];
      b.classList.toggle('ok', ok); b.classList.toggle('hl', !done && k === cur);
      b.classList.toggle('hint', !done && !!nd && nd.kind === 'line' && nd.axis === axis && nd.k === k);
      b.lastChild.textContent = `${axis === 'row' ? 'Row' : 'Column'} ${k + 1} clue: ${clues[k].length ? clues[k].join(', ') : '0'}${ok ? ', done' : ''}.`;
    });
    this.fillBtn.setAttribute('aria-pressed', String(this.tool === FILLED));
    this.markBtn.setAttribute('aria-pressed', String(this.tool === MARKED));
    this.root.classList.toggle('pcx-marking', this.tool === MARKED);
    this.root.classList.toggle('pcx-done', done);
  }
  _word(v, given) { return v === FILLED ? (given ? 'filled, given' : 'filled') : v === MARKED ? 'marked empty' : 'blank'; }
  _where(i) { const n = this.P.n; return `row ${((i / n) | 0) + 1}, column ${(i % n) + 1}`; }
  _cap(s) { return s[0].toUpperCase() + s.slice(1); }
  _note(t) { this.msg.textContent = t; this.msg.classList.remove('won'); this._fitMsg(); }
  /** A message too long for its box scrolls inside it; only then can the keyboard reach it to scroll. */
  _fitMsg() { if (this.msg.scrollHeight > this.msg.clientHeight + 1) this.msg.tabIndex = 0; else this.msg.removeAttribute('tabindex'); }
  _say(t) { if (this.hooks.announce) this.hooks.announce(t); else if (this.live) { this.live.textContent = ''; this._later(() => { this.live.textContent = t; }, 50); } }
  _tell(t) { this._note(t); this._say(t); }
  _progress() { const { done, total } = this.progress(); this.hooks.onProgress?.(done, total); }
  _later(f, ms) { const t = setTimeout(() => { this.timers.delete(t); f(); }, ms); this.timers.add(t); }
  _focusSel() { const c = this.cellEls?.[this.sel]; if (c && this.root.contains(document.activeElement) && document.activeElement !== c) c.focus({ preventScroll: true }); }
  _select(i, focus) {
    this.sel = i; this._render(); if (focus) this.cellEls[i].focus({ preventScroll: true }); this._ensureVisible(i);
    if (!this._done && !(this.nudge && this.nudge.stamp === this.stamp)) this._note(this._clueNote(i));   // keep a Help pointer in view
  }
  _flash(i, cls, ms = 1600) { const c = this.cellEls[i]; c.classList.remove(cls); void c.offsetWidth; c.classList.add(cls); this._later(() => c.classList.remove(cls), ms); }

  // ───── rules ─────
  _solved() { const { sol } = this.P; for (let i = 0; i < sol.length; i++) if ((this.cells[i] === FILLED) !== !!sol[i]) return false; return true; }
  _wrongMove(i, v) { return (v === FILLED && !this.P.sol[i]) || (v === MARKED && !!this.P.sol[i]); }
  /** Change one square, noting the old value (for Undo) in `changes`. */
  _put(i, v, changes) {
    if (this.P.giv[i] || this.cells[i] === v) return false;
    changes.push(i, this.cells[i]); this.cells[i] = v;
    if (this._wrongMove(i, v)) this.mistakes++;
    return true;
  }
  /** Tap (or Space/Enter): an empty square takes the tool; any other square is cleared. */
  _tap(i) {
    if (this._done) return;
    if (this.P.giv[i]) { this._tell('That square was filled in to start you off.'); this._nope(i); return; }
    const before = this._copyOk(), ch = [];
    this._put(i, this.cells[i] === BLANK ? this.tool : BLANK, ch);
    this._commit(ch, before);
  }
  /** F / X keys: put that mark (or take it away if it is already there). */
  _key(v) {
    if (this._done) return;
    const i = this.sel;
    if (this.P.giv[i]) { this._tell('That square was filled in to start you off.'); this._nope(i); return; }
    const before = this._copyOk(), ch = [];
    this._put(i, this.cells[i] === v ? BLANK : v, ch);
    this._commit(ch, before);
  }
  _clear() {
    if (this._done) return;
    const i = this.sel;
    if (this.P.giv[i]) { this._tell('That square was filled in to start you off.'); this._nope(i); return; }
    if (this.cells[i] === BLANK) { this._tell(`${this._cap(this._where(i))} is already blank.`); return; }
    const before = this._copyOk(), ch = []; this._put(i, BLANK, ch); this._commit(ch, before);
  }
  /** After a change: gentle corrections, Undo history, line ticks, words, and the finish. */
  _commit(ch, before, how = 'tap') {
    if (!ch.length) return;
    const n = this.P.n, count = ch.length / 2, v = this.cells[ch[0]], first = ch[0];
    // gentle: a wrong square never stays wrong. A wrong fill becomes ✕ (it stays empty); a wrong ✕ becomes filled.
    // (Undo still takes the whole move back, because the history keeps each square's value from before.)
    const fixed = [];
    if (this.gentle) for (let k = 0; k < ch.length; k += 2) {
      const i = ch[k], c = this.cells[i];
      if (this._wrongMove(i, c)) { this.cells[i] = c === FILLED ? MARKED : FILLED; fixed.push(i); }
    }
    this._lines();
    // gentle: a finished line has its other squares crossed off, so it is plain that nothing more goes there
    let crossed = 0;
    if (this.gentle) for (const axis of ['row', 'col']) for (let k = 0; k < n; k++) if (this.ok[axis][k] && !before[axis][k]) {
      for (let t = 0; t < n; t++) { const i = idxOf(n, axis, k, t); if (this.cells[i] === BLANK && this._put(i, MARKED, ch)) crossed++; }
    }
    this.hist.push(ch); if (this.hist.length > HIST) this.hist.shift();
    this.stamp++;
    const solved = this._solved();
    if (solved) this._done = true;
    this._render(); this._progress(); this.hooks.onChange?.();
    if (solved) { this._finish(); return; }
    for (const i of fixed) this._nope(i);
    // words: what happened, a correction, a finished line, or what the clues here mean
    const newly = [];
    for (const axis of ['row', 'col']) for (let k = 0; k < n; k++) if (this.ok[axis][k] && !before[axis][k]) newly.push(`${axis === 'row' ? 'Row' : 'Column'} ${k + 1}`);
    const did = v === FILLED ? 'filled' : v === MARKED ? 'marked empty' : 'cleared';
    const text = count > 1 || how === 'drag' ? `${count} square${count === 1 ? '' : 's'} ${did}.` : `${this._cap(this._where(first))} ${did}.`;
    if (fixed.length) {
      const i = fixed[0], one = fixed.length === 1, empty = this.cells[i] === MARKED;
      const note = one ? (empty ? 'Not that one: that square stays empty, so it gets a ✕.' : 'Not that one: that square is part of the picture, so I’ve filled it.')
        : `${fixed.length} of those weren’t right, so I’ve put them right.`;
      this._note(note);
      this._say(one ? `Not that one: ${this._where(i)} ${empty ? 'stays empty, so it is marked with a cross' : 'is part of the picture, so I’ve filled it'}.` : `${note} Filled squares are part of the picture; crossed squares stay empty.`);
      return;
    }
    if (newly.length) {
      const list = newly.length > 1 ? `${newly.slice(0, -1).join(', ')} and ${newly.at(-1)} are` : `${newly[0]} is`;
      const rest = crossed ? (newly.length > 1 ? '\nTheir other squares get a ✕.' : '\nIts other squares get a ✕.') : '';
      this._note(`${list} done ✓${rest}`);
      this._say(`${how === 'help' ? '' : `${text} `}${list} done.${crossed ? ' The other squares there stay empty, so they are marked with a cross.' : ''}`);
      this.hooks.onPlace?.(false);
      return;
    }
    this._say(text); this._note(this._clueNote(this.sel));
  }
  /** The selected square's row and column clues, in words. */
  _clueNote(i) {
    const { n, rows, cols } = this.P, y = (i / n) | 0, x = i % n;
    const one = (name, k, clue, ok) => `${name} ${k + 1}: ${ok ? 'done ✓' : clueWords(clue, n)}`;
    return `${one('Row', y, rows[y], this.ok.row[y])}\n${one('Column', x, cols[x], this.ok.col[x])}`;
  }
  _finish() {
    this.nudge = null; this.zi = 0; this._applyZoomQuiet();
    if (this.tools.contains(document.activeElement)) this.cellEls[this.sel]?.focus({ preventScroll: true });
    this._showDone();
    this._say(`You solved it! You revealed ${aName(this.P.name)}!`);
    this.hooks.onPlace?.(true);
    this._later(() => this.hooks.onComplete?.(), motionReduced() ? 600 : 1200);
  }
  _applyZoomQuiet() { this._setCell(this.levels[0]); this.root.classList.remove('pcx-zoomed'); this._centre(); this.scroll.scrollLeft = 0; this.scroll.scrollTop = 0; }
  _showDone() {
    this.root.style.setProperty('--pic', this.P.colour);
    this.root.classList.add('pcx-done');
    this.msg.textContent = `You revealed ${aName(this.P.name)}!`; this.msg.classList.add('won'); this._fitMsg();
  }
  _nope(i) { this._flash(i, 'nope', 600); }

  /** The line where logic settles the most new filled squares (or, failing that, empty ones). */
  _bestLine() {
    const { n, rows, cols, sol } = this.P;
    let best = null;
    for (const [axis, clues] of [['row', rows], ['col', cols]]) for (let k = 0; k < n; k++) {
      const line = lineOf(this.cells, n, axis, k), out = solveLine(clues[k], line); if (!out) continue;
      const fills = [], empties = [];
      for (let t = 0; t < n; t++) if (line[t] === BLANK && out[t] !== BLANK) {
        const i = idxOf(n, axis, k, t);
        if (out[t] === FILLED && sol[i]) fills.push(t); else if (out[t] === MARKED && !sol[i]) empties.push(t);
      }
      if (!fills.length && !empties.length) continue;
      const unknown = line.filter(v => v === BLANK).length;
      const score = fills.length ? 1000 + fills.length * 10 - unknown : empties.length * 10 - unknown;
      if (!best || score > best.score) best = { axis, k, fills, empties, score };
    }
    return best;
  }
  _step(nd) {
    const before = this._copyOk(), ch = [], n = this.P.n;
    this.hints++;
    if (nd.kind === 'fix') {
      const i = nd.i, v = this.P.sol[i] ? FILLED : BLANK;
      this._put(i, v, ch); this.sel = i;
      this._commit(ch, before, 'help'); if (this._done) return;
      this._flash(i, 'glow'); this._focusSel(); this._ensureVisible(i);
      this._tell(v === FILLED ? `I filled ${this._where(i)} for you.` : `I cleared ${this._where(i)} for you.`);
      return;
    }
    // re-check the line (cheap) so the step is always right for the board as it is now
    const best = this._bestLine(), use = best && best.axis === nd.axis && best.k === nd.k ? best : nd;
    if (use.fills.length) {
      const i = idxOf(n, use.axis, use.k, use.fills[0]);
      this._put(i, FILLED, ch); this.sel = i;
      this._commit(ch, before, 'help'); if (this._done) return;
      this._flash(i, 'glow'); this._focusSel(); this._ensureVisible(i);
      this._tell(`I filled ${this._where(i)} for you.`);
    } else {
      for (const t of use.empties) this._put(idxOf(n, use.axis, use.k, t), MARKED, ch);
      this.sel = idxOf(n, use.axis, use.k, use.empties[0]);
      this._commit(ch, before, 'help'); if (this._done) return;
      for (let k = 0; k < ch.length; k += 2) this._flash(ch[k], 'glow');
      this._focusSel(); this._ensureVisible(this.sel);
      this._tell(`I marked ${ch.length / 2} square${ch.length > 2 ? 's' : ''} in ${use.axis === 'row' ? 'row' : 'column'} ${use.k + 1} that stay${ch.length > 2 ? '' : 's'} empty.`);
    }
  }
  _readClues() {
    const n = this.P.n, y = (this.sel / n) | 0, x = this.sel % n, t = c => c.length ? c.join(', ') : '0';
    this._say(`Row ${y + 1} clue: ${t(this.P.rows[y])}${this.ok.row[y] ? ', done' : ''}. Column ${x + 1} clue: ${t(this.P.cols[x])}${this.ok.col[x] ? ', done' : ''}.`);
  }
  _setTool(t, speak = true) {
    this.tool = t; this._render(); this.hooks.onChange?.();
    if (speak) this._tell(t === FILLED ? 'Fill: tap a square to fill it.' : 'Mark: tap a square to mark it ✕ as empty.');
  }

  // ───── input ─────
  /** The square under a point (any square, even off the board edge → −1). */
  _cellAt(px, py) {
    const n = this.P.n, r0 = this.cellEls[0].getBoundingClientRect(), p = r0.width || 1;
    const x = Math.floor((px - r0.left) / p), y = Math.floor((py - r0.top) / p);
    return x < 0 || y < 0 || x >= n || y >= n ? -1 : y * n + x;
  }
  _dragTo(P, px, py) {
    const n = this.P.n, d = P.drag, a = P.i, ay = (a / n) | 0, ax = a % n, r0 = this.cellEls[0].getBoundingClientRect(), p = r0.width || 1;
    const clamp = v => Math.max(0, Math.min(n - 1, v));
    if (d.axis === 'row') { const cx = clamp(Math.floor((px - r0.left) / p)); for (let x = Math.min(ax, cx); x <= Math.max(ax, cx); x++) this._dragCell(d, ay * n + x); this.sel = ay * n + cx; }
    else { const cy = clamp(Math.floor((py - r0.top) / p)); for (let y = Math.min(ay, cy); y <= Math.max(ay, cy); y++) this._dragCell(d, y * n + ax); this.sel = cy * n + ax; }
    this._lines(); this._render();
  }
  _dragCell(d, i) { if (d.seen.has(i)) return; d.seen.add(i); if (this.cells[i] === d.from) this._put(i, d.to, d.changes); }
  _bind() {
    const G = this.grid;
    G.addEventListener('focus', () => this._focusSelNow());
    G.addEventListener('pointerdown', e => {
      if (!this.P || this._done || (e.pointerType === 'mouse' && e.button !== 0)) return;
      const c = e.target.closest?.('.pcx-cell'); if (!c) return;
      this.hooks.onTouch?.();
      const panning = this.zi > 0 && e.pointerType !== 'mouse';            // zoomed in: a finger slides the puzzle
      if (!panning) try { G.setPointerCapture(e.pointerId); } catch (_) { /* fine */ }
      this.press = { id: e.pointerId, i: +c.dataset.i, x: e.clientX, y: e.clientY, drag: null, panning };
    });
    G.addEventListener('pointermove', e => {
      const P = this.press; if (!P || P.id !== e.pointerId || P.panning) return;
      if (!P.drag) {
        if (Math.hypot(e.clientX - P.x, e.clientY - P.y) <= 16) return;      // a wobbly tap is still a tap
        const j = this._cellAt(e.clientX, e.clientY); if (j < 0 || j === P.i) return;
        const n = this.P.n, a = P.i, s0 = this.cells[a];
        const axis = ((a / n) | 0) === ((j / n) | 0) ? 'row' : a % n === j % n ? 'col' : Math.abs(e.clientX - P.x) >= Math.abs(e.clientY - P.y) ? 'row' : 'col';
        // starting on an empty (or given) square paints the tool; starting on a filled/marked square clears that kind
        P.drag = { axis, from: s0 === BLANK || this.P.giv[a] ? BLANK : s0, to: s0 === BLANK || this.P.giv[a] ? this.tool : BLANK, changes: [], seen: new Set(), before: this._copyOk() };
      }
      this._dragTo(P, e.clientX, e.clientY);
    });
    const up = e => {
      const P = this.press; if (!P || P.id !== e.pointerId) return; this.press = null;
      if (P.drag) { this._commit(P.drag.changes, P.drag.before, 'drag'); if (!P.drag.changes.length) this._render(); return; }
      if (e.type === 'pointercancel') return;
      const j = this._cellAt(e.clientX, e.clientY);
      if (Math.hypot(e.clientX - P.x, e.clientY - P.y) <= 16 || j === P.i) { this._select(P.i, true); this._tap(P.i); }
    };
    G.addEventListener('pointerup', up); G.addEventListener('pointercancel', up);
    G.addEventListener('focusin', e => { const t = e.target.closest?.('.pcx-cell'); if (t && +t.dataset.i !== this.sel) { this.sel = +t.dataset.i; this._render(); } });
    this.tools.addEventListener('click', e => {
      const b = e.target.closest?.('button'); if (!b || this._done) return; this.hooks.onTouch?.();
      this._setTool(+b.dataset.t);
    });
    this.root.addEventListener('keydown', e => {
      if (!this.P || e.altKey || e.metaKey) return;
      const k = e.key, onGrid = !!e.target.closest?.('.pcx-grid'), n = this.P.n, y = (this.sel / n) | 0, x = this.sel % n;
      if (onGrid) {
        const mv = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[k];
        if (mv) { e.preventDefault(); const ny = Math.max(0, Math.min(n - 1, y + mv[0])), nx = Math.max(0, Math.min(n - 1, x + mv[1])); this._select(ny * n + nx, true); return; }
        if (k === 'Home') { e.preventDefault(); this._select(e.ctrlKey ? 0 : y * n, true); return; }
        if (k === 'End') { e.preventDefault(); this._select(e.ctrlKey ? n * n - 1 : y * n + n - 1, true); return; }
        if (k === 'PageUp') { e.preventDefault(); this._select(x, true); return; }
        if (k === 'PageDown') { e.preventDefault(); this._select((n - 1) * n + x, true); return; }
        if (k === ' ' || k === 'Enter') { e.preventDefault(); this._tap(this.sel); return; }
        if (k === 'Backspace' || k === 'Delete') { e.preventDefault(); this._clear(); return; }
        if (!e.ctrlKey && (k === 'f' || k === 'F')) { e.preventDefault(); this._key(FILLED); return; }
        if (!e.ctrlKey && (k === 'x' || k === 'X')) { e.preventDefault(); this._key(MARKED); return; }
      }
      if (e.ctrlKey && (k === 'z' || k === 'Z')) { e.preventDefault(); this.undo(); return; }
      if (e.ctrlKey) return;
      if (k === 'h' || k === 'H') { e.preventDefault(); this.help(); return; }
      if (k === 'u' || k === 'U') { e.preventDefault(); this.undo(); return; }
      if (k === 'c' || k === 'C') { e.preventDefault(); this._readClues(); return; }
      if (k === '+' || k === '=') { e.preventDefault(); if (this.zoomable) this.zoomIn(); else this._tell('The squares are already full size.'); return; }
      if (k === '-' || k === '_') { e.preventDefault(); if (this.zoomable) this.zoomOut(); return; }
    });
  }
  _focusSelNow() { const c = this.cellEls?.[this.sel]; if (c) c.focus({ preventScroll: true }); }
}

const picross = {
  id: 'picross', name: 'Picture Cross', emoji: '🖍️',
  blurb: 'Use the number clues to fill in squares and reveal a hidden picture',
  usesPicture: false, zoomable: false, noun: 'picture puzzle', unit: 'squares',
  tip: 'Each number is a block of filled squares in that row or column, in order. “2 2” means 2 filled, a gap, then 2 more. ' +
    'Tap a square to fill it ■. Switch to ✕ Mark for squares you know stay empty. Stuck? Press 💡 Help.',
  keys: 'Arrow keys move, Space fills or marks with the chosen tool, F fills, X marks, C reads the clues, H for help, U to undo.',
  css: 'css/picross.css',
  daily: { size: 5, mistakes: 1 },   // the daily one uses these choices (shown on the home screen)
  options: [
    { key: 'size', label: 'How big?', choices: [[5, 'Small 5×5 (gentle)'], [8, 'Medium 8×8'], [10, 'Large 10×10']], default: 5 },
    { key: 'mistakes', label: 'Mistakes', choices: [[1, 'Gentle: put a wrong square right, and say why'], [0, 'Classic: don’t show mistakes']], default: 1 },
  ],
  newRecipe(seed, opts = {}) {
    const s = (Number(seed) >>> 0) & 0x7fffffff, z = SIZES.includes(Number(opts.size)) ? Number(opts.size) : 5, m = opts.mistakes === 0 ? 0 : 1;
    return { g: 'picross', s, z, m };
  },
  /** Untrusted recipe → a clean one, or null. `m` is lenient (0 = classic, anything else = gentle), because the
   *  shell also uses an `m` field for a sender's note in shared links. */
  normalize(r) {
    try {
      if (!r || typeof r !== 'object' || Array.isArray(r) || r.g !== 'picross') return null;
      const s = r.s, z = r.z;
      if (!Number.isInteger(s) || s < 0 || s > 0x7fffffff) return null;
      if (!SIZES.includes(z)) return null;
      return { g: 'picross', s, z, m: r.m === 0 ? 0 : 1 };
    } catch (_) { return null; }
  },
  title(r) { return `Picture Cross · ${SIZE_NAME[r.z] || 'Small'} ${1000 + (r.s % 9000)}`; },
  progressLabel(done, total) { return `${done} of ${total} squares filled`; },
  describe(r) { return `${SIZE_NAME[r.z] || 'Small'} ${r.z}×${r.z} picture${r.m === 0 ? ', classic (mistakes not shown)' : ''}`; },
  finishText(r, seconds, stats = {}) {
    const P = SIZES.includes(r?.z) && Number.isInteger(r?.s) ? puzzle(r.s, r.z) : null;
    const mins = Math.max(1, Math.round((seconds || 0) / 60)), hints = stats.hints || 0;
    return `${P ? `You revealed ${aName(P.name)}! ` : ''}Solved in about ${mins} minute${mins === 1 ? '' : 's'}${hints ? `, with ${hints} hint${hints === 1 ? '' : 's'}` : ' without any hints'}.`;
  },
  create(host, hooks) { return new PictureCross(host, hooks); },
  // internals, exported for tests only
  _internal: { LIB, SIZES, puzzle, solveLine, solveGrid, cluesOf, fromState },
};
export default picross;
