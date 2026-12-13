// Sliding Picture — a game plug-in for the family games shell (see GAMES.md).
//
// The classic sliding-tile puzzle: one of the app's painted scenes is cut into square tiles with one gap.
// Slide tiles into the gap until the picture is whole again. Tap a tile in the gap's row or column and it
// slides (with any tiles between it and the gap), or drag it; a wobbly tap (≤ 16 px) is still a tap.
//
// Grandparent-first: 3×3 by default, big numbers on the tiles (can be turned off), unlimited Undo, a faint
// picture to peek at (the shell's 👀 Picture button), and Help that first points at the tile to move next
// ("Press Help again and I'll move it"), then moves it. Help follows a real plan: an optimal IDA* search for
// 3×3 and 4×4 (within a node budget), otherwise a sound row-by-row method, and keeps following that plan,
// so pressing Help again and again always finishes the picture.
//
// Accessible: the board is an ARIA grid with a roving tab stop. Arrow keys move, Enter/Space slides the tile,
// Shift+arrows or W A S D slide the tile next to the gap, H helps, U undoes. Each tile has a spoken name
// ("Tile 5, row 2, column 1, can slide right").
// Deterministic: { g:'slide', s:seed, z:3|4|5, u:0|1 } paints the same scene and deals the same shuffle on
// every device. The picture is painted here from the recipe (usesPicture: false), so a shared link needs no
// image and a resumed game needs no stored picture.
import { paintScene, pickScene, sceneName } from '../scenes.js';

const SIZES = [3, 4, 5];
const HIST_MAX = 20000;          // saved undo history (one letter per step): keeps state() far below 50 KB

// ───────────────────────────── pure puzzle logic (no DOM; tested in Node) ─────────────────────────────
function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/** Positions next to p on an n×n board. */
function around(n, p) {
  const r = (p / n) | 0, c = p % n, out = [];
  if (r > 0) out.push(p - n); if (r < n - 1) out.push(p + n); if (c > 0) out.push(p - 1); if (c < n - 1) out.push(p + 1);
  return out;
}
const solved = n => Array.from({ length: n * n }, (_, i) => i);
const isSolved = b => b.every((t, i) => t === i);
/** The gap is tile n²−1 and belongs bottom-right. Solvable ⇔ permutation parity = parity of the gap's distance from home. */
function solvable(b, n) {
  const N = n * n; if (!Array.isArray(b) || b.length !== N) return false;
  const seen = new Uint8Array(N);
  for (const t of b) { if (!Number.isInteger(t) || t < 0 || t >= N || seen[t]) return false; seen[t] = 1; }
  let par = 0; const vis = new Uint8Array(N);
  for (let i = 0; i < N; i++) { if (vis[i]) continue; let len = 0; for (let j = i; !vis[j]; j = b[j]) { vis[j] = 1; len++; } par += len - 1; }
  const g = b.indexOf(N - 1), dist = (n - 1 - ((g / n) | 0)) + (n - 1 - g % n);
  return (par & 1) === (dist & 1);
}
/** A seeded shuffle by random legal moves from the solved picture (so always solvable), never undoing the last move. */
function scramble(s, n) {
  const R = rng((s ^ 0x51D3A7) >>> 0), N = n * n, b = solved(n);
  let g = N - 1, prev = -1;
  const steps = { 3: 40, 4: 90, 5: 160 }[n], want = Math.ceil((N - 1) * 0.75);
  const misplaced = () => { let k = 0; for (let i = 0; i < N; i++) if (b[i] !== i && b[i] !== N - 1) k++; return k; };
  for (let i = 0; i < steps || (misplaced() < want && i < steps * 4); i++) {
    const opts = around(n, g).filter(p => p !== prev), p = opts[(R() * opts.length) | 0];
    b[g] = b[p]; b[p] = N - 1; prev = g; g = p;
  }
  return b;
}

// Heuristic: Manhattan distance + linear conflicts (both admissible together).
function lineConflict(b, n, line, horiz) {
  const goals = [];
  for (let k = 0; k < n; k++) {
    const p = horiz ? line * n + k : k * n + line, t = b[p];
    if (t === n * n - 1) continue;
    const gr = (t / n) | 0, gc = t % n;
    if (horiz ? gr === line : gc === line) goals.push(horiz ? gc : gr);
  }
  if (goals.length < 2) return 0;
  const lis = [];   // longest increasing subsequence: the tiles that need not step aside
  for (const v of goals) { let i = 0; while (i < lis.length && lis[i] < v) i++; lis[i] = v; }
  return 2 * (goals.length - lis.length);
}
function heuristic(b, n) {
  let h = 0; const N = n * n;
  for (let p = 0; p < N; p++) { const t = b[p]; if (t !== N - 1) h += Math.abs(((t / n) | 0) - ((p / n) | 0)) + Math.abs(t % n - p % n); }
  for (let k = 0; k < n; k++) h += lineConflict(b, n, k, true) + lineConflict(b, n, k, false);
  return h;
}

/** IDA*: an optimal list of moves (each is the position of the tile that slides into the gap), or null past the budget. */
function idaStar(start, n, budget = Infinity) {
  const N = n * n, b = Int8Array.from(start), path = [];
  let g = b.indexOf(N - 1), nodes = 0, bound = heuristic(b, n);
  const nb = Array.from({ length: N }, (_, p) => around(n, p));
  const md = (t, p) => Math.abs(((t / n) | 0) - ((p / n) | 0)) + Math.abs(t % n - p % n);
  const rowLC = new Int8Array(n), colLC = new Int8Array(n);
  for (let k = 0; k < n; k++) { rowLC[k] = lineConflict(b, n, k, true); colLC[k] = lineConflict(b, n, k, false); }
  let mdSum = 0; for (let p = 0; p < N; p++) if (b[p] !== N - 1) mdSum += md(b[p], p);
  let lcSum = rowLC.reduce((a, x) => a + x, 0) + colLC.reduce((a, x) => a + x, 0);
  const FOUND = -1;
  function step(p) {          // slide tile at p into the gap g; keeps mdSum / lcSum up to date
    const t = b[p], from = p, to = g;
    mdSum += md(t, to) - md(t, from);
    b[to] = t; b[from] = N - 1; g = from;
    if (((from / n) | 0) === ((to / n) | 0)) {            // horizontal: two columns change
      for (const c of [from % n, to % n]) { lcSum -= colLC[c]; colLC[c] = lineConflict(b, n, c, false); lcSum += colLC[c]; }
    } else {
      for (const r of [(from / n) | 0, (to / n) | 0]) { lcSum -= rowLC[r]; rowLC[r] = lineConflict(b, n, r, true); lcSum += rowLC[r]; }
    }
  }
  function search(cost, prev) {
    const h = mdSum + lcSum, f = cost + h;
    if (f > bound) return f;
    if (h === 0) return FOUND;
    if (++nodes > budget) return Infinity;
    let min = Infinity;
    for (const p of nb[g]) {
      if (p === prev) continue;
      const here = g;
      step(p); path.push(p);
      const r = search(cost + 1, here);
      if (r === FOUND) return FOUND;
      path.pop(); step(here);
      if (r < min) min = r;
      if (nodes > budget) return Infinity;
    }
    return min;
  }
  if (mdSum + lcSum === 0) return [];
  for (;;) {
    const r = search(0, -1);
    if (r === FOUND) return path.slice();
    if (r === Infinity) return null;
    bound = r;
  }
}

/** Breadth-first search that moves the given tiles to their target positions without touching locked squares.
 *  Tracks only those tiles and the gap (≤ 25³ states), so it is quick. Returns the moves, or null. */
function place(b, n, locked, tiles, targets) {
  const N = n * n, k = tiles.length, size = N ** (k + 1);
  const enc = (gp, ps) => { let x = gp; for (const q of ps) x = x * N + q; return x; };
  const start = enc(b.indexOf(N - 1), tiles.map(t => b.indexOf(t)));
  const goalOk = x => { for (let i = k - 1; i >= 0; i--) { if (x % N !== targets[i]) return false; x = (x / N) | 0; } return true; };
  const parent = new Int32Array(size).fill(-1), via = new Int8Array(size);
  parent[start] = start;
  let q = [start];
  const nb = Array.from({ length: N }, (_, p) => around(n, p).filter(x => !locked[x]));
  let found = goalOk(start) ? start : -1;
  while (q.length && found < 0) {
    const next = [];
    for (const x of q) {
      let rest = x; const ps = new Array(k);
      for (let i = k - 1; i >= 0; i--) { ps[i] = rest % N; rest = (rest / N) | 0; }
      const gp = rest;
      for (const p of nb[gp]) {          // the tile at p slides into the gap; the gap moves to p
        const ns = ps.map(q2 => q2 === p ? gp : q2), y = enc(p, ns);
        if (parent[y] !== -1) continue;
        parent[y] = x; via[y] = 1; next.push(y);
        if (goalOk(y)) { found = y; break; }
      }
      if (found >= 0) break;
    }
    q = next;
  }
  if (found < 0) return null;
  const moves = [];
  for (let x = found; x !== start; x = parent[x]) { let gp = x; for (let i = 0; i < k; i++) gp = (gp / N) | 0; moves.push(gp); }
  return moves.reverse();
}
const apply = (b, moves) => { const N = b.length; let g = b.indexOf(N - 1); for (const p of moves) { b[g] = b[p]; b[p] = N - 1; g = p; } return b; };
/** Drop a move that just undoes the one before it. */
function tidyMoves(g0, moves) {
  const st = [g0];
  for (const p of moves) { if (st.length >= 2 && st[st.length - 2] === p) st.pop(); else st.push(p); }
  return st.slice(1);
}

/** The row-by-row method: top row, then left column, shrinking the board until a 3×3 corner is left, which
 *  IDA* finishes. The last two tiles of each row or column are placed together, which is always possible. */
function reduceSolve(start, n) {
  const N = n * n, b = start.slice(), locked = new Uint8Array(N), all = [];
  const go = (tiles, targets) => { const m = place(b, n, locked, tiles, targets); if (!m) throw new Error('stuck'); apply(b, m); all.push(...m); for (const t of targets) locked[t] = 1; };
  for (let k = 0; n - k > 3; k++) {
    for (let c = k; c < n - 2; c++) go([k * n + c], [k * n + c]);
    go([k * n + n - 2, k * n + n - 1], [k * n + n - 2, k * n + n - 1]);
    for (let r = k + 1; r < n - 2; r++) go([r * n + k], [r * n + k]);
    go([(n - 2) * n + k, (n - 1) * n + k], [(n - 2) * n + k, (n - 1) * n + k]);
  }
  // the bottom-right 3×3: map to a small board, solve optimally, map back
  const o = n - 3, toSmall = p => (((p / n) | 0) - o) * 3 + (p % n - o), toBig = q => (o + ((q / 3) | 0)) * n + o + q % 3;
  const small = new Array(9);
  for (let q = 0; q < 9; q++) { const t = b[toBig(q)]; small[q] = t === N - 1 ? 8 : toSmall(t); }
  const rest = idaStar(small, 3);
  if (!rest) throw new Error('stuck');
  all.push(...rest.map(toBig));
  return tidyMoves(start.indexOf(N - 1), all);
}

/** A full plan to the finished picture (moves = positions of the tiles to slide, one step each). */
function plan(b, n) {
  if (isSolved(b)) return [];
  if (n === 3) return idaStar(b, 3);
  if (n === 4) { const m = idaStar(b, 4, 30000); if (m) return m; }
  return reduceSolve(b, n);
}

// ───────────────────────────── the game on screen ─────────────────────────────
const motionReduced = () => document.documentElement.dataset.motion === 'reduce' || !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const el = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
const DIR = { U: [-1, 0], D: [1, 0], L: [0, -1], R: [0, 1] };   // gap directions (saved undo history)
let instances = 0;

class Slide {
  constructor(host, hooks = {}) {
    this.host = host; this.hooks = hooks; this.ns = `sld${++instances}`;
    this.sel = 0; this.peekOn = false; this.timers = new Set(); this.drag = null;
    const root = this.root = el('div', 'sld');
    root.setAttribute('role', 'region'); root.setAttribute('aria-label', 'Sliding Picture game');
    const keys = el('p', 'sld-sr'); keys.id = `${this.ns}-keys`;
    keys.textContent = 'Slide the tiles into the empty space to rebuild the picture. Arrow keys move between tiles. Enter or Space slides a tile. Shift with an arrow key, or W, A, S, D, slides the tile next to the empty space. H for help, U to undo.';
    this.live = null;
    if (!hooks.announce) { this.live = el('div', 'sld-sr'); this.live.setAttribute('role', 'status'); this.live.setAttribute('aria-live', 'polite'); }
    this.board = el('div', 'sld-board');
    this.tilesLayer = el('div', 'sld-tiles'); this.tilesLayer.setAttribute('aria-hidden', 'true');
    this.ghost = el('canvas', 'sld-ghost'); this.ghost.setAttribute('aria-hidden', 'true');
    this.grid = el('div', 'sld-grid'); this.grid.setAttribute('role', 'grid'); this.grid.setAttribute('aria-describedby', keys.id);
    this.numsLayer = el('div', 'sld-tiles sld-nums'); this.numsLayer.setAttribute('aria-hidden', 'true');   // numbers stay above the faint picture
    this.board.append(this.tilesLayer, this.ghost, this.numsLayer, this.grid);
    this.msg = el('p', 'sld-msg');
    root.append(keys, this.board, this.msg); if (this.live) root.append(this.live);
    host.append(root);
    this._bind();
  }

  // ───── shell API ─────
  async load(recipe, { state } = {}) {
    const r = this.recipe = slide.normalize(recipe) || { g: 'slide', s: 0, z: 3, u: 1 };
    const n = this.n = r.z, N = this.N = n * n;
    this.scene = pickScene(r.s);
    this.b = scramble(r.s, n); this.hist = []; this.moves = 0; this.hints = 0;
    if (state && typeof state === 'object' && !Array.isArray(state) && state.v === 1 && solvable(state.b, n)) {
      this.b = state.b.slice();
      const num = x => Number.isInteger(x) && x >= 0 && x < 1e6 ? x : 0;
      this.moves = num(state.m); this.hints = num(state.k);
      if (typeof state.h === 'string' && state.h.length <= HIST_MAX && /^[UDLR,]*$/.test(state.h)) {
        const hist = state.h.split(',').filter(Boolean);
        if (this._replayable(hist)) this.hist = hist;
      }
    }
    this.g = this.b.indexOf(N - 1);
    this._done = isSolved(this.b); this._fired = this._done;
    this.plan = null; this.hint = null;
    this._paintPicture(); this._build(); this.resize(); this._paint(true); this._progress();
    this._note(this._done ? this._wonText() : 'Tap a tile next to the empty space to slide it.');
  }
  state() {
    let h = this.hist.join(',');
    if (h.length > HIST_MAX) { h = h.slice(-HIST_MAX); h = h.slice(h.indexOf(',') + 1); }   // keep whole, most recent slides
    return { v: 1, b: this.b.slice(), h, m: this.moves, k: this.hints };
  }
  progress() { return { done: this.b ? this._inPlace() : 0, total: this.N ? this.N - 1 : 0 }; }
  get done() { return !!this._done; }
  get peek() { return this.peekOn; }
  stats() { return { moves: this.moves, hints: this.hints }; }
  destroy() { for (const t of this.timers) clearTimeout(t); this.timers.clear(); this.root.remove(); }

  setPeek(on) {
    this.peekOn = !!on; this.root.classList.toggle('sld-peek', this.peekOn);
    this._note(this.peekOn ? 'The finished picture is showing faintly over the tiles.' : 'Tap a tile next to the empty space to slide it.');
  }

  undo() {
    if (this._done) { this._tell('The picture is finished.'); return; }
    const last = this.hist.pop();
    if (!last) { this._tell('Nothing to undo yet.'); return; }
    const back = { U: 'D', D: 'U', L: 'R', R: 'L' };
    for (const d of [...last].reverse()) this._step(this._dirPos(back[d]));
    this.moves++; this.plan = null; this._clearHint();
    this._paint(); this._progress(); this.hooks.onChange?.();
    this._tell(`Undone. ${this._progressText()}`);
  }

  help() {
    if (this._done) { this._tell('The picture is already finished.'); return; }
    this.hints++;
    const key = this.b.join(',');
    if (!this.plan || this.plan.key !== key || !this.plan.moves.length) {
      try { this.plan = { key, moves: plan(this.b, this.n) }; } catch (_) { this.plan = null; }
    }
    const p = this.plan?.moves[0];
    if (p == null) { this._tell('Slide any tile next to the empty space.'); this.hooks.onChange?.(); return; }
    if (this.hint && this.hint.key === key && this.hint.p === p) {     // second press: do it
      const t = this.b[p], dir = this._slideDir(p);
      this._clearHint();
      this._slide(p, `I slid tile ${t + 1} ${dir}.`);
      return;
    }
    this.hint = { key, p };
    this.sel = p; this._paint();
    if (this.grid.contains(document.activeElement)) this.cells[p].focus({ preventScroll: true });
    this._tell(`Try tile ${this.b[p] + 1}, ${this._pos(p)}: slide it ${this._slideDir(p)}. Press Help again and I’ll move it.`);
    this.hooks.onChange?.();
  }

  snapshot() {
    const S = this.pic.width, cap = 90, c = el('canvas'); c.width = S; c.height = S + cap;
    const g = c.getContext('2d'); g.fillStyle = '#fbf4e6'; g.fillRect(0, 0, S, S + cap);
    g.drawImage(this.pic, 0, 0);
    g.fillStyle = '#2b2118'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '600 40px Georgia, serif';
    g.fillText(`${sceneName(this.scene)} · ${this.n}×${this.n} in ${this.moves} moves`, S / 2, S + cap / 2);
    return c;
  }

  resize() {
    if (!this.b) return;
    const W = Math.max(160, this.host.clientWidth || innerWidth), H = Math.max(160, this.host.clientHeight || innerHeight), pad = 10;
    const mh = this.msg.offsetHeight || 60;
    const side = Math.min(W - 2 * pad, H - mh - 3 * pad, 900);
    const t = Math.max(44, Math.floor(side / this.n));
    if (t === this.t) return;
    this.t = t;
    this.root.style.setProperty('--t', t + 'px'); this.root.style.setProperty('--n', String(this.n));
    this.board.style.width = this.board.style.height = (t * this.n) + 'px';
    this.msg.style.maxWidth = Math.max(t * this.n, 260) + 'px';
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1), px = Math.round(t * dpr), src = this.pic.width / this.n;
    for (let k = 0; k < this.N; k++) {
      const cv = this.tiles[k].cv; cv.width = cv.height = px;
      cv.getContext('2d').drawImage(this.pic, (k % this.n) * src, ((k / this.n) | 0) * src, src, src, 0, 0, px, px);
    }
    const G = Math.round(t * this.n * dpr); this.ghost.width = this.ghost.height = G;
    this.ghost.getContext('2d').drawImage(this.pic, 0, 0, G, G);
    this._paint(true);
  }

  // ───── drawing ─────
  _paintPicture() {
    const S = 1200, art = paintScene(this.scene, this.recipe.s, 1600, 1200), c = el('canvas');
    c.width = c.height = S; c.getContext('2d').drawImage(art, (1600 - S) / 2, 0, S, S, 0, 0, S, S);
    this.pic = c;
  }
  _build() {
    const { n, N } = this;
    this.tiles = Array.from({ length: N }, (_, k) => {
      const d = el('div', 'sld-tile'), cv = el('canvas', 'sld-art'), nd = el('div', 'sld-tile'), num = el('span', 'sld-num');
      num.textContent = String(k + 1); d.append(cv); if (this.recipe.u && k < N - 1) nd.append(num);
      if (k === N - 1) { d.classList.add('sld-last'); nd.classList.add('sld-last'); }
      return { d, nd, cv };
    });
    this.tilesLayer.replaceChildren(...this.tiles.map(x => x.d));
    this.numsLayer.replaceChildren(...this.tiles.map(x => x.nd));
    this.cells = []; const rows = [];
    for (let r = 0; r < n; r++) {
      const row = el('div', 'sld-row'); row.setAttribute('role', 'row');
      for (let c = 0; c < n; c++) {
        const cell = el('div', 'sld-cell'); cell.setAttribute('role', 'gridcell'); cell.tabIndex = -1; cell.dataset.p = String(r * n + c);
        this.cells.push(cell); row.append(cell);
      }
      rows.push(row);
    }
    this.grid.replaceChildren(...rows);
    this.grid.setAttribute('aria-label', `Sliding picture, ${n} rows by ${n} columns`);
    this.t = 0;
  }
  _paint(instant) {
    if (!this.tiles || !this.t) return;
    const { n, N, t } = this, still = instant || motionReduced();
    this.root.classList.toggle('sld-still', !!still);
    for (let p = 0; p < N; p++) {
      const k = this.b[p];
      this._put(k, (p % n) * t, ((p / n) | 0) * t);
      this.tiles[k].nd.classList.toggle('home', k === p);
    }
    this.root.classList.toggle('sld-won', !!this._done);
    this.cells.forEach((c, p) => {
      c.tabIndex = p === this.sel ? 0 : -1;
      c.classList.toggle('gap', p === this.g && !this._done);
      c.classList.toggle('hint', !!this.hint && this.hint.p === p);
      c.setAttribute('aria-label', this._label(p));
    });
    if (still) { void this.tilesLayer.offsetWidth; this._later(() => this.root.classList.remove('sld-still'), 30); }
  }
  _put(k, x, y) { const tr = `translate(${x}px, ${y}px)`, T = this.tiles[k]; T.d.style.transform = tr; T.nd.style.transform = tr; }
  _label(p) {
    const k = this.b[p], where = this._pos(p);
    if (this._done) return `Tile ${k + 1}, ${where}, in its place`;
    if (k === this.N - 1) return `Empty space, ${where}`;
    const parts = [`Tile ${k + 1}`, where];
    if (k === p) parts.push('in its place');
    if (this._inLine(p)) parts.push(`can slide ${this._slideDir(p)}`);
    if (this.hint?.p === p) parts.push('Help suggests this one');
    return parts.join(', ');
  }
  _pos(p) { return `row ${((p / this.n) | 0) + 1}, column ${(p % this.n) + 1}`; }
  _inPlace() { let k = 0; for (let i = 0; i < this.N - 1; i++) if (this.b[i] === i) k++; return k; }
  _progressText() { return slide.progressLabel(this._inPlace(), this.N - 1) + '.'; }
  _wonText() { return `Well done! You rebuilt the picture: ${sceneName(this.scene)}.`; }
  _later(f, ms) { const id = setTimeout(() => { this.timers.delete(id); f(); }, ms); this.timers.add(id); }
  _say(t) { if (this.hooks.announce) this.hooks.announce(t); else if (this.live) { this.live.textContent = ''; this._later(() => { this.live.textContent = t; }, 50); } }
  _note(t) { this.msg.textContent = t; this.msg.classList.toggle('won', !!this._done); }
  _tell(t) { this._note(t); this._say(t); }
  _clearHint() { this.hint = null; }
  _progress() { const p = this.progress(); this.hooks.onProgress?.(p.done, p.total); }

  // ───── rules ─────
  _inLine(p) { const n = this.n; return p !== this.g && (((p / n) | 0) === ((this.g / n) | 0) || p % n === this.g % n); }
  /** Which way the tile at p would slide (towards the gap). */
  _slideDir(p) { const n = this.n, g = this.g; return ((p / n) | 0) === ((g / n) | 0) ? (p % n < g % n ? 'right' : 'left') : (p < g ? 'down' : 'up'); }
  _dirPos(d) { const [dr, dc] = DIR[d], n = this.n; return this.g + dr * n + dc; }
  /** One step: the tile at p (next to the gap) slides into it. Returns the gap's direction letter. */
  _step(p) {
    const n = this.n, g = this.g, d = p === g - n ? 'U' : p === g + n ? 'D' : p === g - 1 ? 'L' : 'R';
    this.b[g] = this.b[p]; this.b[p] = this.N - 1; this.g = p;
    return d;
  }
  _replayable(hist) {
    const b = this.b.slice(), n = this.n, N = this.N; let g = b.indexOf(N - 1);
    const back = { U: [1, 0], D: [-1, 0], L: [0, 1], R: [0, -1] };
    for (let i = hist.length - 1; i >= 0; i--) for (const d of [...hist[i]].reverse()) {
      const [dr, dc] = back[d], r = ((g / n) | 0) + dr, c = g % n + dc;
      if (r < 0 || r >= n || c < 0 || c >= n) return false;
      const p = r * n + c; b[g] = b[p]; b[p] = N - 1; g = p;
    }
    return true;
  }
  /** Slide the tile at p (and any between it and the gap) towards the gap. */
  _slide(p, said) {
    if (this._done) { this._tell('The picture is finished.'); return false; }
    if (p === this.g) { this._tell('That is the empty space. Pick a tile in the same row or column as it.'); return false; }
    if (!this._inLine(p)) { this._tell(`Tile ${this.b[p] + 1} can’t slide: it isn’t in the same row or column as the empty space.`); return false; }
    const k = this.b[p], dir = this._slideDir(p), n = this.n, stepBy = ((p / n) | 0) === ((this.g / n) | 0) ? (p < this.g ? -1 : 1) : (p < this.g ? -n : n);
    let ds = '', count = 0;
    while (this.g !== p) { ds += this._step(this.g + stepBy); count++; }
    this.hist.push(ds); this.moves++;
    if (this.plan && this.plan.key) {     // a move that follows Help's plan keeps the plan
      const m = this.plan.moves, gs = [];
      let ok = m.length >= count;
      // the slide walked the gap from its old place to p one step at a time: compare with the plan
      let g = p; for (let i = 0; i < count; i++) { gs.unshift(g); g -= stepBy; }
      for (let i = 0; ok && i < count; i++) ok = m[i] === gs[i];
      this.plan = ok ? { key: this.b.join(','), moves: m.slice(count) } : null;
    }
    this._clearHint();
    this._done = isSolved(this.b);
    this._paint(); this._progress();
    const landed = this._homeAfter(p, stepBy, count);
    if (this._done) {
      this.hooks.onPlace?.(true); this.hooks.onChange?.();
      this._tell(this._wonText());
      if (!this._fired) { this._fired = true; this.hooks.onComplete?.(); }
      return true;
    }
    if (landed) this.hooks.onPlace?.(false);
    this.hooks.onChange?.();
    const more = count > 1 ? ` with ${count - 1} other${count > 2 ? 's' : ''}` : '';
    this._tell(`${said || `Tile ${k + 1} slid ${dir}${more}.`} ${this._progressText()}`);
    return true;
  }
  /** Did one of the tiles just moved land in its own place? */
  _homeAfter(p, stepBy, count) { let q = p; for (let i = 0; i < count; i++) { q -= stepBy; if (this.b[q] === q) return true; } return false; }

  // ───── input ─────
  _focus(p) { this.sel = p; this._paint(); this.cells[p].focus({ preventScroll: true }); }
  _bind() {
    const g = this.grid;
    g.addEventListener('pointerdown', e => {
      const c = e.target.closest?.('.sld-cell'); if (!c || !this.b || (e.button && e.button !== 0)) return;
      const p = +c.dataset.p;
      this.drag = { p, x: e.clientX, y: e.clientY, id: e.pointerId, moved: [] , off: 0 };
      try { g.setPointerCapture(e.pointerId); } catch (_) {}
      this.hooks.onTouch?.();
    });
    g.addEventListener('pointermove', e => {
      const d = this.drag; if (!d || e.pointerId !== d.id || this._done || !this._inLine(d.p)) return;
      const n = this.n, horiz = ((d.p / n) | 0) === ((this.g / n) | 0), sign = d.p < this.g ? 1 : -1;
      const raw = (horiz ? e.clientX - d.x : e.clientY - d.y) * sign, off = Math.max(0, Math.min(this.t, raw));
      if (!d.moved.length && Math.hypot(e.clientX - d.x, e.clientY - d.y) <= 16) return;
      const stepBy = horiz ? sign : sign * n;
      if (!d.moved.length) for (let q = d.p; q !== this.g; q += stepBy) d.moved.push(q);
      d.off = off;
      for (const q of d.moved) {
        const T = this.tiles[this.b[q]]; T.d.classList.add('drag'); T.nd.classList.add('drag');
        this._put(this.b[q], (q % n) * this.t + (horiz ? off * sign : 0), ((q / n) | 0) * this.t + (horiz ? 0 : off * sign));
      }
    });
    const end = (e, cancel) => {
      const d = this.drag; if (!d || e.pointerId !== d.id) return; this.drag = null;
      for (const q of d.moved) { const T = this.tiles[this.b[q]]; T.d.classList.remove('drag'); T.nd.classList.remove('drag'); }
      const dist = Math.hypot(e.clientX - d.x, e.clientY - d.y);
      this.sel = d.p;
      if (cancel) { this._paint(); return; }
      if (dist <= 16) { this.cells[d.p].focus({ preventScroll: true }); this._slide(d.p); return; }
      if (d.moved.length && d.off >= this.t * 0.3) { this._slide(d.p); return; }
      this._paint();
      if (!d.moved.length && !this._done) this._swipe(e.clientX - d.x, e.clientY - d.y);
    };
    g.addEventListener('pointerup', e => end(e, false));
    g.addEventListener('pointercancel', e => end(e, true));
    g.addEventListener('keydown', e => {
      if (!this.b || e.altKey || e.ctrlKey && !(e.key === 'z' || e.key === 'Z') || e.metaKey) return;
      const n = this.n, i = this.sel, k = e.key, r = (i / n) | 0, c = i % n;
      if (e.ctrlKey) { e.preventDefault(); this.undo(); return; }
      const arrow = { ArrowLeft: 'L', ArrowRight: 'R', ArrowUp: 'U', ArrowDown: 'D' }[k];
      const wasd = { a: 'L', d: 'R', w: 'U', s: 'D', A: 'L', D: 'R', W: 'U', S: 'D' }[k];
      if (arrow && e.shiftKey || wasd) { e.preventDefault(); this._push(arrow || wasd); return; }
      if (arrow) {
        e.preventDefault();
        const j = { L: c > 0 ? i - 1 : i, R: c < n - 1 ? i + 1 : i, U: r > 0 ? i - n : i, D: r < n - 1 ? i + n : i }[arrow];
        this._focus(j); return;
      }
      if (k === 'Home') { e.preventDefault(); this._focus(r * n); return; }
      if (k === 'End') { e.preventDefault(); this._focus(r * n + n - 1); return; }
      if (k === 'PageUp') { e.preventDefault(); this._focus(c); return; }
      if (k === 'PageDown') { e.preventDefault(); this._focus((n - 1) * n + c); return; }
      if (k === 'Enter' || k === ' ') { e.preventDefault(); this._slide(i); return; }
      if (k === 'h' || k === 'H') { e.preventDefault(); this.help(); return; }
      if (k === 'u' || k === 'U') { e.preventDefault(); this.undo(); }
    });
    g.addEventListener('focusin', e => { const t = e.target.closest?.('.sld-cell'); if (t && +t.dataset.p !== this.sel) { this.sel = +t.dataset.p; this._paint(); } });
  }
  /** Slide the tile next to the gap in direction d ('L' = a tile moves left into the gap). */
  _push(d) {
    if (this._done) { this._tell('The picture is finished.'); return; }
    const n = this.n, r = (this.g / n) | 0, c = this.g % n;
    const p = { L: c < n - 1 ? this.g + 1 : -1, R: c > 0 ? this.g - 1 : -1, U: r < n - 1 ? this.g + n : -1, D: r > 0 ? this.g - n : -1 }[d];
    if (p < 0) { this._tell(`No tile can slide ${{ L: 'left', R: 'right', U: 'up', D: 'down' }[d]} into the empty space.`); return; }
    this._slide(p);
  }
  /** A swipe that started on a tile that can't move: slide the tile next to the gap that way instead. */
  _swipe(dx, dy) { if (Math.max(Math.abs(dx), Math.abs(dy)) < 30) return; this._push(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'L' : 'R') : (dy < 0 ? 'U' : 'D')); }
}

const slide = {
  id: 'slide', name: 'Sliding Picture', emoji: '🔲',
  blurb: 'Slide the tiles to put a painted picture back together',
  usesPicture: false, zoomable: false, noun: 'sliding puzzle', unit: 'tiles',
  tip: 'Tap a tile next to the empty space and it slides in. Tiles in the same row or column slide together. Put the numbers in order to rebuild the picture.',
  keys: 'Arrow keys move between tiles, Enter or Space slides a tile, Shift with an arrow or W A S D slides the tile next to the empty space, H for help, U to undo.',
  css: 'css/slide.css',
  daily: { size: 3, numbers: 1 },
  options: [
    { key: 'size', label: 'How many tiles?', choices: [[3, '3×3 (gentle)'], [4, '4×4'], [5, '5×5']], default: 3 },
    { key: 'numbers', label: 'Show numbers on tiles', choices: [[1, 'Yes (easier)'], [0, 'No, picture only']], default: 1 },
  ],
  newRecipe(seed, opts = {}) {
    const s = (Number(seed) >>> 0) & 0x7fffffff, z = SIZES.includes(Number(opts.size)) ? Number(opts.size) : 3;
    return { g: 'slide', s, z, u: Number(opts.numbers) === 0 ? 0 : 1 };
  },
  /** Untrusted recipe → a clean one, or null. Unknown keys are dropped; never throws. */
  normalize(r) {
    try {
      if (!r || typeof r !== 'object' || Array.isArray(r) || r.g !== 'slide') return null;
      const { s, z, u } = r;
      if (!Number.isInteger(s) || s < 0 || s > 0x7fffffff || !SIZES.includes(z)) return null;
      if (u !== undefined && u !== 0 && u !== 1) return null;
      return { g: 'slide', s, z, u: u === 0 ? 0 : 1 };
    } catch (_) { return null; }
  },
  title(r) { return `Sliding Picture · ${sceneName(pickScene(r.s))}`; },
  progressLabel(done, total) { return `${done} of ${total} tiles in place`; },
  describe(r) { return `${r.z}×${r.z} tiles${r.u === 0 ? ', picture only' : ', with numbers'}`; },
  finishText(r, seconds, stats = {}) {
    const m = stats.moves || 0, h = stats.hints || 0, mins = Math.max(1, Math.round((seconds || 0) / 60));
    return `You rebuilt ${sceneName(pickScene(r.s))} in ${m} move${m === 1 ? '' : 's'} and about ${mins} minute${mins === 1 ? '' : 's'}${h ? `, with ${h} hint${h === 1 ? '' : 's'}` : ''}!`;
  },
  create(host, hooks) { return new Slide(host, hooks); },
  // internals, exported for tests only
  _internal: { SIZES, scramble, solvable, isSolved, heuristic, idaStar, reduceSolve, plan, apply, around },
};
export default slide;
