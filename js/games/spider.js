// Spider Solitaire — a game plug-in for the family games shell (see GAMES.md). Same look and controls as
// Solitaire and FreeCell: big four-colour cards (css/cards2.css .cx-* + css/spider.css .sp-*), tap a card and
// it goes to the best place, drag also works, unlimited Undo, Help shows (then does) a good move.
//
// Rules: two decks (104 cards), ten columns (4 of 6 and 6 of 5, top card face up), a 50-card stock dealt ten
// at a time, one onto each column (only when no column is empty). Build down regardless of suit; only a run of
// one suit in order moves together; a full king-to-ace run of one suit is cleared away by itself. 8 runs win.
// Suits: 1 (all spades, gentle), 2 (spades and hearts), 4 (all four).
//
// Accessible: every pile is a focusable, labelled group and every face-up card a labelled button inside it.
// Keyboard: Tab / arrows move, Up/Down walk a column, Enter = smart move, Space = pick up / drop, Esc cancels,
// D deals, U undoes, H helps. Every result is announced in words; suits are spelled out, never colour alone.
//
// Model (pure data, shared by the game and the hint solver):
//   card c in 0..103: rank = c % 13 (0 ace … 12 king), set = c / 13 | 0 (0..7), suit = set % n
//   M = { n, t:[{c:[cards bottom→top], d:faceDownCount}×10], s:[stock, next deal = end], f:[[13 cards K→A]…] }
//   piles: 0–9 columns · 10 stock · 11 finished runs

const SUIT_NAME = ['spades', 'hearts', 'diamonds', 'clubs'];
const RANK_NAME = ['ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'jack', 'queen', 'king'];
const RANK_TXT = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUIT_PATH = [
  'M50,4C62,22 96,40 94,62C92,80 72,84 58,74C60,86 64,93 72,98L28,98C36,93 40,86 42,74C28,84 8,80 6,62C4,40 38,22 50,4Z',
  'M50,92C34,78 4,58 4,32C4,16 16,6 29,6C39,6 46,12 50,20C54,12 61,6 71,6C84,6 96,16 96,32C96,58 66,78 50,92Z',
  'M50,2L90,50L50,98L10,50Z',
  'M29,30a21,21 0 1,0 42,0a21,21 0 1,0 -42,0M7,60a21,21 0 1,0 42,0a21,21 0 1,0 -42,0M51,60a21,21 0 1,0 42,0a21,21 0 1,0 -42,0M46,62C46,80 40,92 30,98L70,98C60,92 54,80 54,62Z',
];
const INK4 = ['#111111', '#c62828', '#1558b0', '#1b6e2a'];   // ♠ black · ♥ red · ♦ blue · ♣ green (all ≥ 5:1 on white)
const INK2 = ['#111111', '#c62828', '#c62828', '#111111'];
const NCOL = 10, STOCK = 10, FOUND = 11, RUNS = 8;

const rankOf = c => c % 13;
const suitOf = (c, n) => ((c / 13) | 0) % n;
const cardName = (c, n) => `${RANK_NAME[rankOf(c)]} of ${SUIT_NAME[suitOf(c, n)]}`;
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const plural = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`;

// ───────────────────────────── rules ─────────────────────────────
/** Our own seeded PRNG (mulberry32): the same numbers on every device. */
function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const derive = (seed, i) => i ? (Math.imul((seed ^ Math.imul(i, 0x9E3779B1)) >>> 0, 0x85EBCA6B) >>> 1) : seed;

/** Fisher–Yates shuffle of 104 cards, 54 dealt row by row (columns 1–4 get six), the other 50 are the stock. */
function dealModel(seed, n) {
  const r = rng(seed), d = [...Array(104).keys()];
  for (let i = 103; i > 0; i--) { const j = (r() * (i + 1)) | 0; [d[i], d[j]] = [d[j], d[i]]; }
  const t = Array.from({ length: NCOL }, () => ({ c: [], d: 0 }));
  for (let i = 0; i < 54; i++) t[i % NCOL].c.push(d[i]);
  for (const C of t) C.d = C.c.length - 1;
  return { n, t, s: d.slice(54), f: [] };
}
const cloneModel = M => ({ n: M.n, t: M.t.map(C => ({ c: C.c.slice(), d: C.d })), s: M.s.slice(), f: M.f.map(r => r.slice()) });
const won = M => M.f.length === RUNS;
/** b directly on a continues a run: same suit, one lower. */
const follows = (a, b, n) => rankOf(a) === rankOf(b) + 1 && suitOf(a, n) === suitOf(b, n);
/** Index where the one-suit run at the top of a column starts (always face up). */
function runStart(C, n) { let i = C.c.length - 1; while (i > C.d && follows(C.c[i - 1], C.c[i], n)) i--; return i; }
const tableCards = M => M.t.reduce((a, C) => a + C.c.length, 0);
/** Deal needs every column filled (unless there are too few cards on the table to fill them all). */
const canDeal = M => M.s.length > 0 && (M.t.every(C => C.c.length) || tableCards(M) < NCOL);

/** A finished king-to-ace run of one suit on top of column j leaves the table. */
function complete(M, j) {
  const C = M.t[j], L = C.c.length;
  if (L - C.d < 13 || rankOf(C.c[L - 1]) !== 0) return 0;
  for (let q = 1; q < 13; q++) if (!follows(C.c[L - 1 - q], C.c[L - q], M.n)) return 0;
  M.f.push(C.c.splice(L - 13)); return 1;
}
/** Turn over the top card of column j if it is face down. */
function flip(M, j) { const C = M.t[j]; if (C.c.length && C.d >= C.c.length) { C.d = C.c.length - 1; return 1; } return 0; }

/** mv {from, i, to} or {deal:true}. Returns an undo record (small int array):
 *  move [0, from, to, count, turnedFrom, runDone, turnedTo] · deal [1, runDoneMask, turnedMask]. */
function apply(M, mv) {
  if (mv.deal) {
    let dm = 0, fm = 0;
    for (let j = 0; j < NCOL && M.s.length; j++) M.t[j].c.push(M.s.pop());
    for (let j = 0; j < NCOL; j++) if (complete(M, j)) { dm |= 1 << j; if (flip(M, j)) fm |= 1 << j; }
    return [1, dm, fm];
  }
  const A = M.t[mv.from], B = M.t[mv.to], cards = A.c.splice(mv.i);
  const tf = flip(M, mv.from);
  B.c.push(...cards);
  const done = complete(M, mv.to), tt = done ? flip(M, mv.to) : 0;
  return [0, mv.from, mv.to, cards.length, tf, done, tt];
}
/** Undo one record. false (and M possibly part-changed) if the record doesn't fit the position. */
function revert(M, r) {
  if (!Array.isArray(r)) return false;
  if (r[0] === 1) {
    const [, dm, fm] = r;
    for (let j = NCOL - 1; j >= 0; j--) if (dm & (1 << j)) {
      const C = M.t[j]; if (!M.f.length) return false;
      if (fm & (1 << j)) { if (C.d !== C.c.length - 1) return false; C.d++; }
      C.c.push(...M.f.pop());
    }
    for (let j = NCOL - 1; j >= 0; j--) { const C = M.t[j]; if (C.c.length <= C.d) return false; M.s.push(C.c.pop()); }
    return true;
  }
  if (r[0] !== 0) return false;
  const [, from, to, n, tf, done, tt] = r, A = M.t[from], B = M.t[to];
  if (!A || !B || from === to) return false;
  if (done) {
    if (!M.f.length) return false;
    if (tt) { if (B.d !== B.c.length - 1) return false; B.d++; }
    B.c.push(...M.f.pop());
  }
  if (B.c.length - B.d < n) return false;
  const cards = B.c.splice(B.c.length - n);
  if (tf) { if (A.d !== A.c.length - 1) return false; A.d++; }
  A.c.push(...cards);
  return true;
}

/** Candidate moves, most promising first; the deal (if allowed) comes last. */
function gen(M) {
  const out = [], n = M.n, T = M.t;
  let empty = -1; for (let j = 0; j < NCOL; j++) if (!T[j].c.length) { empty = j; break; }
  for (let a = 0; a < NCOL; a++) {
    const A = T[a], L = A.c.length; if (!L) continue;
    const rs = runStart(A, n), c = A.c[rs], r = rankOf(c), s = suitOf(c, n);
    const reveal = rs === A.d && A.d > 0, clears = rs === 0;
    const natural = rs > A.d && rankOf(A.c[rs - 1]) === r + 1;           // already sits on a fitting card
    const bonus = (reveal ? 200 : 0) + (clears ? 150 : 0);
    for (let b = 0; b < NCOL; b++) {
      if (b === a) continue; const B = T[b], BL = B.c.length; if (!BL) continue;
      const top = B.c[BL - 1]; if (rankOf(top) !== r + 1) continue;
      if (suitOf(top, n) === s) {
        const len = L - rs + (BL - runStart(B, n));
        out.push({ from: a, i: rs, to: b, sc: 300 + len * 10 + (len >= 13 ? 1000 : 0) + bonus });
      } else if (!natural) out.push({ from: a, i: rs, to: b, sc: (bonus ? 100 : 40) + bonus });
    }
    if (empty >= 0 && rs > 0) out.push({ from: a, i: rs, to: empty, sc: reveal ? 120 : natural ? 3 : 30 });
    if (empty >= 0 && L - 1 > rs) out.push({ from: a, i: L - 1, to: empty, sc: 1 });
  }
  out.sort((x, y) => y.sc - x.sc);
  if (canDeal(M)) out.push({ deal: true, sc: 0 });
  return out;
}
/** Position key: columns (by suit+rank, so twin cards count as the same) in any order, plus stock size. */
function keyOf(M, exact = false) {
  const n = M.n, col = C => String.fromCharCode(C.d + 48, ...C.c.map(c => 64 + rankOf(c) + 13 * suitOf(c, n)));
  const cols = M.t.map(col); if (!exact) cols.sort();
  return cols.join('|') + '#' + M.s.length;
}
/** Bounded depth-first search with memoised positions. {ok, path, nodes}; ok=null when the cap was hit. */
function solve(M0, cap = 20000, ms = 1e9) {
  const M = cloneModel(M0), seen = new Set(), path = [], t0 = Date.now(); let nodes = 0, aborted = false;
  const rec = () => {
    if (won(M)) return true;
    if (++nodes > cap || ((nodes & 255) === 0 && Date.now() - t0 > ms)) { aborted = true; return false; }
    if (path.length > 1200) return false;
    const k = keyOf(M); if (seen.has(k)) return false; seen.add(k);
    for (const mv of gen(M)) {
      const r = apply(M, mv); path.push(mv);
      if (rec()) return true;
      path.pop(); revert(M, r);
      if (aborted) return false;
    }
    return false;
  };
  const ok = rec();
  return { ok: ok ? true : aborted ? null : false, path: ok ? path : null, nodes };
}

/** How good a position looks: finished runs, empty columns, few hidden cards, long one-suit runs. */
function worth(M) {
  let v = M.f.length * 1000;
  for (const C of M.t) {
    if (!C.c.length) { v += 60; continue; }
    v -= C.d * 40;
    for (let i = Math.max(1, C.d + 1); i < C.c.length; i++) if (follows(C.c[i - 1], C.c[i], M.n)) v += 3;
  }
  return v;
}
/** Short search without dealing for a few moves that turn a card over, empty a column or finish a run.
 *  Returns the best path found (or null). Used by Help when the full solver gives up. */
function improve(M0, cap = 15000, depth = 10, ms = 300) {
  const M = cloneModel(M0), seen = new Set(), path = [], t0 = Date.now(), base = worth(M0);
  let nodes = 0, best = null, bestV = base + 30;
  const rec = () => {
    if (++nodes > cap || ((nodes & 255) === 0 && Date.now() - t0 > ms)) return true;
    const k = keyOf(M); if (seen.has(k)) return false; seen.add(k);
    const v = worth(M) - path.length;
    if (path.length && v > bestV) { bestV = v; best = path.slice(); }
    if (path.length >= depth) return false;
    for (const mv of gen(M)) {
      if (mv.deal) continue;
      const r = apply(M, mv); path.push(mv);
      const stop = rec();
      path.pop(); revert(M, r);
      if (stop) return true;
    }
    return false;
  };
  rec();
  return best;
}

// ───────────────────────────── state (resume) ─────────────────────────────
const okRec = r => Array.isArray(r) && r.every(Number.isInteger) && (
  (r[0] === 0 && r.length === 7 && r[1] >= 0 && r[1] < NCOL && r[2] >= 0 && r[2] < NCOL && r[1] !== r[2] && r[3] >= 1 && r[3] <= 13 && r.slice(4).every(x => x === 0 || x === 1)) ||
  (r[0] === 1 && r.length === 3 && r[1] >= 0 && r[1] < 1024 && r[2] >= 0 && r[2] < 1024));
/** Untrusted saved state → {M, moves, hints, hist}, or null. Every card exactly once, runs valid. */
function fromState(st, n) {
  try {
    if (!st || typeof st !== 'object' || st.v !== 1 || ![1, 2, 4].includes(n)) return null;
    if (!Array.isArray(st.t) || st.t.length !== NCOL || !Array.isArray(st.s) || !Array.isArray(st.f)) return null;
    if (st.s.length > 50 || st.s.length % NCOL || st.f.length > RUNS) return null;
    const seen = new Set();
    const take = x => { if (!Number.isInteger(x) || x < 0 || x > 103 || seen.has(x)) throw 0; seen.add(x); return x; };
    const t = st.t.map(a => {
      if (!Array.isArray(a) || a.length < 1 || a.length > 105) throw 0;
      const d = a[0], c = a.slice(1).map(take);
      if (!Number.isInteger(d) || d < 0 || d > c.length || (c.length && d === c.length)) throw 0;
      return { c, d };
    });
    const s = st.s.map(take);
    const f = st.f.map(run => {
      if (!Array.isArray(run) || run.length !== 13) throw 0; run.forEach(take);
      if (rankOf(run[0]) !== 12) throw 0;
      for (let q = 1; q < 13; q++) if (!follows(run[q - 1], run[q], n)) throw 0;
      return run.slice();
    });
    if (seen.size !== 104) return null;
    const moves = Number.isInteger(st.m) && st.m >= 0 && st.m < 1e6 ? st.m : 0;
    const hints = Number.isInteger(st.n) && st.n >= 0 && st.n < 1e6 ? st.n : 0;
    const hist = Array.isArray(st.h) ? st.h.slice(-1000).filter(okRec).map(r => r.slice()) : [];
    return { M: { n, t, s, f }, moves, hints, hist };
  } catch (_) { return null; }
}

// ───────────────────────────── the game on screen ─────────────────────────────
let instances = 0;
const SVGNS = 'http://www.w3.org/2000/svg';
const COLS = [...Array(NCOL).keys()], ORDER = [STOCK, FOUND, ...COLS];
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduce';
const pileName = p => p < NCOL ? `column ${p + 1}` : p === STOCK ? 'the stock' : 'the finished runs';

class Spider {
  constructor(host, hooks = {}) {
    this.host = host; this.hooks = hooks; this.ns = `sp${++instances}`;
    this.M = null; this.hist = []; this.moves = 0; this.hints = 0; this._done = false; this.busy = false;
    this.picked = null; this.hint = null; this.plan = null; this.seen = new Set(); this.loc = new Array(104);
    const root = this.root = document.createElement('div');
    root.className = 'cx sp'; root.setAttribute('role', 'region'); root.setAttribute('aria-label', 'Spider table');
    const defs = document.createElementNS(SVGNS, 'svg'); defs.setAttribute('aria-hidden', 'true'); defs.setAttribute('class', 'cx-defs');
    defs.innerHTML = SUIT_PATH.map((d, s) => `<symbol id="${this.ns}-s${s}" viewBox="0 0 100 100"><path d="${d}"/></symbol>`).join('');   // static shapes only
    const help = document.createElement('p'); help.className = 'cx-sr'; help.id = `${this.ns}-keys`;
    help.textContent = 'Spider. Tab or the arrow keys move between piles. Up and Down move through the cards in a column. ' +
      'Enter moves a card to the best place. Space picks a card up, and Space on another column drops it there; Escape cancels. D deals a new row, U undoes, H gives a hint.';
    root.setAttribute('aria-describedby', help.id);
    this.live = null;
    if (!hooks.announce) { this.live = document.createElement('div'); this.live.className = 'cx-sr'; this.live.setAttribute('role', 'status'); this.live.setAttribute('aria-live', 'polite'); }
    root.append(defs, help); if (this.live) root.append(this.live);
    this.pileEl = []; this.slotEl = [];
    for (const p of ORDER) {
      const el = document.createElement('div');
      el.className = 'cx-pile ' + (p < NCOL ? 'cx-col' : p === STOCK ? 'sp-stock' : 'sp-found');
      el.dataset.p = p; el.tabIndex = 0; el.setAttribute('role', 'group');
      const mark = document.createElement('div'); mark.className = 'cx-mark'; mark.setAttribute('aria-hidden', 'true');
      if (p === FOUND) for (let k = 0; k < RUNS; k++) { const s = document.createElement('div'); s.className = 'sp-slot'; s.setAttribute('aria-hidden', 'true'); this.slotEl.push(s); el.append(s); }
      else el.append(mark);
      if (p === STOCK) { this.badge = document.createElement('div'); this.badge.className = 'sp-deals'; this.badge.setAttribute('aria-hidden', 'true'); el.append(this.badge); }
      this.pileEl[p] = el; root.append(el);
    }
    this.cardEl = []; for (let c = 0; c < 104; c++) this.cardEl[c] = this._makeCard(c);
    this.msgEl = document.createElement('div'); this.msgEl.className = 'cx-msg'; this.msgEl.setAttribute('aria-hidden', 'true');
    root.append(this.msgEl); host.append(root); this._bind();
  }
  _icon(s, cls) {
    const svg = document.createElementNS(SVGNS, 'svg'); svg.setAttribute('class', cls); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
    const use = document.createElementNS(SVGNS, 'use'); use.setAttribute('href', `#${this.ns}-s${s}`); svg.append(use); return svg;
  }
  _makeCard(c) {   // the face is drawn when the suit count is known (load)
    const el = document.createElement('div');
    el.className = 'cx-card down'; el.dataset.c = c; el.tabIndex = -1; el.setAttribute('aria-hidden', 'true');
    return el;
  }
  _paintCard(c) {
    const el = this.cardEl[c], r = rankOf(c), s = suitOf(c, this.M.n);
    el.className = `cx-card s${s} down`; el.replaceChildren();
    const front = document.createElement('div'); front.className = 'cx-front'; front.setAttribute('aria-hidden', 'true');
    const corner = document.createElement('div'); corner.className = 'cx-corner';
    const rk = document.createElement('span'); rk.className = 'cx-rank'; rk.dataset.r = RANK_TXT[r];
    corner.append(rk, this._icon(s, 'cx-pip'));
    const corner2 = corner.cloneNode(true); corner2.className = 'cx-corner cx-corner2';
    const mid = document.createElement('div'); mid.className = 'cx-mid';
    if (r >= 10) { const f = document.createElement('span'); f.className = 'cx-facecard'; f.dataset.r = RANK_TXT[r]; mid.append(f); }
    mid.append(this._icon(s, r >= 10 ? 'cx-big cx-small' : 'cx-big'));
    front.append(corner, mid, corner2);
    const back = document.createElement('div'); back.className = 'cx-back'; back.setAttribute('aria-hidden', 'true');
    el.append(front, back);
  }

  // ───── public interface ─────
  async load(recipe, { state } = {}) {
    this.recipe = recipe;
    const n = [1, 2, 4].includes(recipe.n) ? recipe.n : 1;
    const restored = state ? fromState(state, n) : null;
    if (restored) Object.assign(this, restored);
    else { this.M = dealModel(recipe.s, n); this.moves = 0; this.hints = 0; this.hist = []; }
    for (let c = 0; c < 104; c++) this._paintCard(c);
    this._done = won(this.M); this._completed = this._done; this.busy = false; this.picked = null; this.plan = null;
    this.seen = new Set([keyOf(this.M)]); this._clearHint();
    this.root.classList.toggle('c4', recipe.c !== 2);
    this.hooks.onZoomable?.(false);
    this.G = null; this._layout(); this._render(true); this._progress();
  }
  state() {
    const M = this.M;
    return { v: 1, t: M.t.map(C => [C.d, ...C.c]), s: M.s.slice(), f: M.f.map(r => r.slice()), m: this.moves, n: this.hints, h: this.hist.slice(-1000) };
  }
  progress() { return { done: this.M ? this.M.f.length : 0, total: RUNS }; }
  get done() { return this._done; }
  stats() { return { moves: this.moves, hints: this.hints }; }
  resize() { if (!this.M) return; this._layout(); this._render(true); }
  destroy() { for (const t of ['_msgT', '_hintT', '_zT', '_sayT']) clearTimeout(this[t]); this._unbind?.(); this.root.remove(); }

  undo() {
    if (this.busy || this._done) return;
    if (!this.hist.length) { this._say('Nothing to undo yet.', true); return; }
    const r = this.hist[this.hist.length - 1], save = cloneModel(this.M);
    if (!revert(this.M, r)) { this.M = save; this.hist = []; this._say('Nothing more to undo.'); return; }
    this.hist.pop(); this.moves = Math.max(0, this.moves - 1); this._cancelPick(true); this._clearHint();
    this.seen.add(keyOf(this.M));
    this._render(); this._progress(); this.hooks.onChange?.();
    let t;
    if (r[0] === 1) t = `The last row went back on the stock. ${plural(this.M.s.length / NCOL, 'deal')} left.`;
    else {
      const A = this.M.t[r[1]], c = A.c[A.c.length - r[3]];
      t = `${cap(cardName(c, this.M.n))}${r[3] > 1 ? ` and ${r[3] - 1} more` : ''} back to column ${r[1] + 1}.`;
    }
    if (r[0] === 1 ? r[1] : r[5]) t += ' The finished run is back on the table too.';
    this._say(`Undone. ${t}`);
  }
  help() {
    if (this.busy || this._done) return;
    if (this.hint && performance.now() < this.hint.until) { const mv = this.hint.mv; this._clearHint(); if (mv.deal) this._deal('help'); else this._do(mv, 'help'); return; }
    const mv = this._findHint();
    if (!mv) {
      this._say(this.M.s.length ? 'Every column needs a card before you can deal, and I can’t find a move to fill the gap. Try Undo to go back a few steps.'
        : 'I can’t find a helpful move, and there are no more cards to deal. Try Undo to go back a few steps — a different choice may open things up.', true);
      return;
    }
    this.hints++; this._showHint(mv); this.hooks.onChange?.();
  }
  snapshot() {
    const W = 1200, H = 900, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'), ink = this.recipe?.c === 2 ? INK2 : INK4, n = this.M.n;
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#2c5649'); bg.addColorStop(1, '#1c3a31');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const cw = 120, ch = 168, gap = 22, top = 60, x0 = (W - 8 * cw - 7 * gap) / 2, step = (H - top - ch - 40) / 12;
    this.M.f.forEach((run, k) => run.forEach((c, q) => drawCanvasCard(g, c, n, x0 + k * (cw + gap), top + q * step, cw, ch, ink)));
    return cv;
  }

  // ───── layout & drawing ─────
  /** Card size: as big as fits. Two arrangements: stock + finished runs in a row on top, or (wide, short
   *  screens) in an eleventh lane on the right. Long columns shrink the cards only if even the tightest
   *  readable fan won't fit. */
  _layout() {
    const W = Math.max(1, this.host.clientWidth), H = Math.max(1, this.host.clientHeight);
    const scale = Math.min(2, Math.max(1, parseFloat(getComputedStyle(this.host).getPropertyValue('--card-scale')) || 1));
    const m = 6, gapR = 0.08, minCw = 22;
    const metrics = cw => {
      const rk = Math.max(15, Math.min(cw * 0.5, cw * 0.34 * Math.min(1.4, scale)));
      return { rk, dMin: Math.max(3, cw * 0.07), sMin: Math.max(5, rk * 0.42), readMin: rk * 0.98 + 4,
        dPref: Math.max(6, cw * 0.15), uPref: Math.max(rk * 1.2 + 8, cw * 0.3) };
    };
    const need = (cw, read) => { const k = metrics(cw); if (read) k.sMin = k.readMin; let mx = 0; for (const C of this.M.t) mx = Math.max(mx, this._gaps(C, k).reduce((a, g) => a + g[2], 0)); return mx; };
    const fit = side => {
      const byW = (W - 2 * m) / (side ? NCOL + 1 + NCOL * gapR + 0.2 : NCOL + (NCOL - 1) * gapR);
      const byH = (H - 2 * m) / (side ? 1.4 + 5 * 0.3 : 1.4 + 0.16 + 1.4 + 5 * 0.3);
      let cw = Math.max(minCw, Math.min(byW, byH, 132 * scale));
      const colTop = c => m + (side ? 0 : c * 1.4 + Math.max(6, c * 0.16));
      for (let k = 0; k < 60 && cw > minCw && colTop(cw) + need(cw) + cw * 1.4 + m > H; k++) cw = Math.max(minCw, cw * 0.96);
      return { cw, tight: colTop(cw) + need(cw, true) + cw * 1.4 + m > H };
    };
    // wide screens: the side lane when it gives clearly bigger cards, or a readable fan where the top row can't
    const T = fit(false), S = W > H * 1.2 ? fit(true) : { cw: 0, tight: true };
    const side = S.cw > T.cw * 1.12 || (T.tight && S.cw > T.cw * 0.8);
    const cw = side ? S.cw : T.cw, ch = cw * 1.4, gap = cw * gapR, k = metrics(cw);
    const total = side ? (NCOL + 1) * cw + NCOL * gap + cw * 0.2 : NCOL * cw + (NCOL - 1) * gap;
    const x0 = Math.max(m, (W - total) / 2), y0 = m;
    const tabY = side ? y0 : y0 + ch + Math.max(6, cw * 0.16);
    const rk = k.rk, pip = Math.max(7, Math.min(rk * 0.72, cw * 0.9 - rk * 1.08 - 2));
    this.G = { W, H, cw, ch, gap, x0, y0, tabY, side, m, ...k, laneX: x0 + NCOL * (cw + gap) + cw * 0.2, fan: Math.min(cw * 0.12, 10) };
    const st = this.root.style;
    st.setProperty('--cw', cw + 'px'); st.setProperty('--ch', ch + 'px');
    st.setProperty('--rk', Math.round(rk) + 'px'); st.setProperty('--pip', Math.round(cw < 60 ? pip : rk * 0.72) + 'px');
    this.root.classList.toggle('compact', cw < 60);
    this.root.classList.toggle('side', side);
    this._sig = this._needSig();
  }
  /** Gaps under each card of a column: [kind, preferred, minimum] (kind d face-down · s inside a one-suit run · u other). */
  _gaps(C, k) {
    const out = [], n = this.M.n;
    for (let i = 0; i < C.c.length - 1; i++) {
      if (i < C.d) out.push(['d', k.dPref, k.dMin]);
      else if (follows(C.c[i], C.c[i + 1], n)) out.push(['s', k.uPref, k.sMin]);
      else out.push(['u', k.uPref, k.readMin]);
    }
    return out;
  }
  _needSig() { return this.M.t.map(C => this._gaps(C, { dPref: 0, uPref: 0, dMin: 1, sMin: 2, readMin: 4 }).reduce((a, g) => a + g[2], 0)).join(','); }
  _colX(i) { return this.G.x0 + i * (this.G.cw + this.G.gap); }
  _pilePos(p) {
    const G = this.G;
    if (p < NCOL) return [this._colX(p), G.tabY];
    if (G.side) return p === STOCK ? [G.laneX, G.y0] : [G.laneX, G.y0 + G.ch + 4 * G.fan + Math.max(8, G.cw * 0.2)];
    return p === STOCK ? [this._colX(0), G.y0] : [this._colX(2), G.y0];
  }
  /** Vertical offsets for a column, squeezed to fit: face-down first, then readable spacing, then runs. */
  _colOffsets(C) {
    const G = this.G, gaps = this._gaps(C, G), avail = Math.max(0, G.H - G.tabY - G.m - G.ch);
    const v = gaps.map(g => g[1]), sum = () => v.reduce((a, x) => a + x, 0);
    if (sum() > avail) {
      gaps.forEach((g, i) => { if (g[0] === 'd') v[i] = g[2]; });
      const dSum = sum() - gaps.reduce((a, g, i) => a + (g[0] === 'd' ? 0 : v[i]), 0);
      const nu = gaps.filter(g => g[0] !== 'd').length;
      if (nu && sum() > avail) { const x = Math.max(G.readMin, (avail - dSum) / nu); gaps.forEach((g, i) => { if (g[0] !== 'd') v[i] = Math.min(v[i], x); }); }
      const ns = gaps.filter(g => g[0] === 's').length;
      if (ns && sum() > avail) {
        const uSum = gaps.reduce((a, g, i) => a + (g[0] === 'u' ? v[i] : 0), 0);
        const x = Math.max(G.sMin, (avail - dSum - uSum) / ns); gaps.forEach((g, i) => { if (g[0] === 's') v[i] = x; });
      }
      if (sum() > avail) { const f = avail / sum(); for (let i = 0; i < v.length; i++) v[i] *= f; }
    }
    const ys = [0]; for (const x of v) ys.push(ys[ys.length - 1] + x);
    return ys;
  }
  _cardsOf(p) {
    const M = this.M;
    if (p < NCOL) return M.t[p].c; if (p === STOCK) return M.s;
    return M.f.flatMap(run => run.slice().reverse());           // ace at the bottom, the king shows on top
  }
  _render(instant = false) {
    const M = this.M;
    if (this._needSig() !== this._sig) this._layout();
    const G = this.G, anim = !instant && !reducedMotion();
    const active = document.activeElement, activeCard = active?.classList?.contains('cx-card') ? +active.dataset.c : -1;
    const flips = [], moved = [], deals = Math.ceil(M.s.length / NCOL);
    for (const p of ORDER) {
      const pel = this.pileEl[p], [px, py] = this._pilePos(p), cards = this._cardsOf(p);
      const ys = p < NCOL ? this._colOffsets(M.t[p]) : null;
      let w = G.cw, h = G.ch;
      if (ys && cards.length) h = ys[cards.length - 1] + G.ch;
      if (p === STOCK) { if (G.side) h += 4 * G.fan; else w += 4 * G.fan; }
      const foff = G.side ? Math.max(8, Math.min(G.rk * 1.1 + 6, (G.H - py - G.m - G.ch) / (RUNS - 1))) : 0;
      if (p === FOUND) {
        if (G.side) h = G.ch + (RUNS - 1) * foff; else w = RUNS * G.cw + (RUNS - 1) * G.gap;
        this.slotEl.forEach((s, k) => { s.style.transform = G.side ? `translate(0px,${k * foff}px)` : `translate(${k * (G.cw + G.gap)}px,0px)`; s.hidden = G.side && k > 0; });
      }
      Object.assign(pel.style, { left: px + 'px', top: py + 'px', width: w + 'px', height: h + 'px' });
      pel.classList.toggle('empty', !cards.length);
      pel.setAttribute('aria-label', this._pileLabel(p));
      if (p === STOCK) {
        this.badge.textContent = deals ? String(deals) : ''; this.badge.hidden = !deals;
        const g = Math.max(0, deals - 1); this.badge.style.transform = G.side ? `translate(0px,${g * G.fan}px)` : `translate(${g * G.fan}px,0px)`;
      }
      const kids = [...pel.querySelectorAll(':scope > .cx-card')].map(e => +e.dataset.c);
      const same = kids.length === cards.length && kids.every((c, i) => c === cards[i]);
      cards.forEach((c, i) => {
        const el = this.cardEl[c];
        let lx = 0, ly = 0, up = true, access = false, stacked = false;
        if (p < NCOL) { ly = ys[i]; up = i >= M.t[p].d; access = up; }
        else if (p === STOCK) { const g = (i / NCOL) | 0; up = false; if (G.side) ly = g * G.fan; else lx = g * G.fan; stacked = (i + 1) % NCOL !== 0 && i !== cards.length - 1; }
        else { const k = (i / 13) | 0; if (G.side) ly = k * foff; else lx = k * (G.cw + G.gap); stacked = i % 13 !== 12; }
        this.loc[c] = { p, i };
        el.classList.toggle('down', !up);
        el.classList.toggle('stacked', stacked);
        if (access) { el.removeAttribute('aria-hidden'); el.setAttribute('role', 'button'); el.setAttribute('aria-label', cap(cardName(c, M.n)) + (this._isPicked(c) ? ', picked up' : '')); }
        else { el.setAttribute('aria-hidden', 'true'); el.removeAttribute('role'); el.removeAttribute('aria-label'); }
        const z = (p === STOCK ? 100 : p === FOUND ? 200 : 400) + i, rx = px + lx, ry = py + ly, parentChanged = el.parentNode !== pel;
        if (!same) pel.append(el);
        if (anim && parentChanged && el._rx != null && (el._rx !== rx || el._ry !== ry)) {
          el.style.transition = 'none'; el.style.transform = `translate(${el._rx - px}px,${el._ry - py}px)`; flips.push([el, lx, ly]);
        } else el.style.transform = `translate(${lx}px,${ly}px)`;
        if (el._rx !== rx || el._ry !== ry) moved.push(el);
        el._rx = rx; el._ry = ry; el._ly = ly; el._z = z; el.style.zIndex = z;
      });
    }
    if (this.badge.parentNode) this.badge.style.zIndex = 160;
    if (flips.length) { void this.root.offsetWidth; for (const [el, lx, ly] of flips) { el.style.transition = ''; el.style.transform = `translate(${lx}px,${ly}px)`; } }
    if (anim && moved.length) { for (const el of moved) el.style.zIndex = 2000 + el._z; clearTimeout(this._zT); this._zT = setTimeout(() => { for (const el of moved) el.style.zIndex = el._z; }, 330); }
    this.root.classList.toggle('instant', instant);
    if (instant) requestAnimationFrame(() => this.root.classList.remove('instant'));
    if (activeCard >= 0 && document.activeElement !== this.cardEl[activeCard]) {
      const el = this.cardEl[activeCard]; if (el.getAttribute('role') === 'button') el.focus({ preventScroll: true }); else this.pileEl[this.loc[activeCard].p]?.focus({ preventScroll: true });
    }
  }
  _pileLabel(p) {
    const M = this.M, n = M.n;
    if (p === STOCK) { const k = M.s.length / NCOL; return k ? `Stock, ${plural(k, 'deal')} left. Press Enter to deal a new row, one card on each column.` : 'Stock, empty. No more deals.'; }
    if (p === FOUND) return M.f.length ? `Finished runs, ${M.f.length} of ${RUNS}: ${M.f.map(r => SUIT_NAME[suitOf(r[0], n)]).join(', ')}` : `Finished runs, none yet. ${RUNS} runs to go.`;
    const C = M.t[p];
    if (!C.c.length) return `Column ${p + 1}, empty. Any card or run can go here.`;
    const up = C.c.length - C.d, run = C.c.length - runStart(C, n);
    return `Column ${p + 1}, ${C.d ? `${C.d} face-down, ` : ''}${up} face-up, top: ${cardName(C.c[C.c.length - 1], n)}${run > 1 ? `, ${run} in a run of ${SUIT_NAME[suitOf(C.c[C.c.length - 1], n)]}` : ''}`;
  }
  _progress() { const { done, total } = this.progress(); this.hooks.onProgress?.(done, total); }
  _say(text, visual = false) {
    if (visual) { this.msgEl.textContent = text; this.msgEl.classList.add('show'); clearTimeout(this._msgT); this._msgT = setTimeout(() => this.msgEl.classList.remove('show'), 4200); }
    if (this.hooks.announce) { this.hooks.announce(text); return; }
    const r = this.live; r.textContent = ''; clearTimeout(this._sayT); this._sayT = setTimeout(() => { r.textContent = text; }, 40);
  }

  // ───── moves ─────
  /** The cards from index i up, if they may move together (face up, one suit, in order). */
  _run(from, i) {
    if (!(from >= 0 && from < NCOL)) return null;
    const C = this.M.t[from]; if (i < 0 || i >= C.c.length || i < runStart(C, this.M.n)) return null;
    return C.c.slice(i);
  }
  _legal(mv) {
    if (mv.deal) return canDeal(this.M);
    const run = this._run(mv.from, mv.i); if (!run || !(mv.to >= 0 && mv.to < NCOL) || mv.to === mv.from) return false;
    const T = this.M.t[mv.to].c;
    return !T.length || rankOf(T[T.length - 1]) === rankOf(run[0]) + 1;
  }
  _why(run, to) {
    if (to === STOCK) return 'Cards can’t go back on the stock.';
    if (to === FOUND) return 'A run goes there by itself once it’s complete, from king down to ace in one suit.';
    const c = run[0], r = rankOf(c);
    if (r === 12) return 'A king can only go into an empty column.';
    return `${cap(cardName(c, this.M.n))} needs a ${RANK_NAME[r + 1]} to sit on (any suit).`;
  }
  /** Tap / Enter: a matching suit first (or a run that completes), then any fitting card, then an empty column. */
  _best(from, i) {
    const M = this.M, run = this._run(from, i); if (!run) return null;
    const n = M.n, c = run[0], r = rankOf(c);
    let best = null, bs = -1;
    for (let k = 1; k < NCOL; k++) {
      const b = (from + k) % NCOL, T = M.t[b]; if (!T.c.length) continue;
      const top = T.c[T.c.length - 1]; if (rankOf(top) !== r + 1) continue;
      let sc = 1;
      if (suitOf(top, n) === suitOf(c, n)) { const len = run.length + T.c.length - runStart(T, n); sc = 10 + len + (len >= 13 ? 100 : 0); }
      if (sc > bs) { bs = sc; best = { from, i, to: b }; }
    }
    if (best) return best;
    if (i > 0) for (let k = 1; k < NCOL; k++) { const b = (from + k) % NCOL; if (!M.t[b].c.length) return { from, i, to: b }; }
    return null;
  }
  _do(mv, how) {
    if (this.busy || this._done || !this._legal(mv)) return false;
    const M = this.M, n = M.n, run = this._run(mv.from, mv.i), r = apply(M, mv);
    this.msgEl.classList.remove('show');
    this.hist.push(r); this.moves++; this._cancelPick(true); this._clearHint(); this.seen.add(keyOf(M));
    this._render();
    let t = run.length > 1 ? `${run.length} cards, ${cardName(run[0], n)} to ${cardName(run[run.length - 1], n)}, moved to column ${mv.to + 1}.` : `${cap(cardName(run[0], n))} moved to column ${mv.to + 1}.`;
    const A = M.t[mv.from], B = M.t[mv.to];
    if (r[4]) t += ` Turned over the ${cardName(A.c[A.c.length - 1], n)} in column ${mv.from + 1}.`;
    else if (!A.c.length) t += ` Column ${mv.from + 1} is now empty.`;
    if (r[5]) {
      t += ` Well done! A full run of ${SUIT_NAME[suitOf(run[0], n)]} is complete. ${M.f.length} of ${RUNS} runs complete.`;
      if (r[6]) t += ` Turned over the ${cardName(B.c[B.c.length - 1], n)} in column ${mv.to + 1}.`;
      this.hooks.onPlace?.(won(M));
    }
    if (won(M)) { this._progress(); this.hooks.onChange?.(); this._finish(); return true; }
    this._say(t, !!r[5]);
    this._progress(); this.hooks.onChange?.();
    if (how === 'key') this.pileEl[mv.from]?.focus({ preventScroll: true });
    return true;
  }
  _deal(how) {
    if (this.busy || this._done) return false;
    const M = this.M;
    this._cancelPick(true);
    if (!M.s.length) { this._say('The stock is empty — there are no more cards to deal.', true); return false; }
    if (!canDeal(M)) {
      const e = M.t.findIndex(C => !C.c.length);
      this._say(`Every column needs at least one card before you deal. Move any card into column ${e + 1} first.`, true);
      this._wiggle([this.pileEl[e]]); return false;
    }
    const r = apply(M, { deal: true });
    this.msgEl.classList.remove('show');
    this.hist.push(r); this.moves++; this._clearHint(); this.seen.add(keyOf(M));
    this._render();
    let t = `Dealt a new row, one card on each column. ${M.s.length ? `${plural(M.s.length / NCOL, 'deal')} left.` : 'That was the last deal.'}`;
    if (r[1]) { t += ` Well done! A full run is complete. ${M.f.length} of ${RUNS} runs complete.`; this.hooks.onPlace?.(won(M)); }
    if (won(M)) { this._progress(); this.hooks.onChange?.(); this._finish(); return true; }
    this._say(t);
    this._progress(); this.hooks.onChange?.();
    if (how === 'key') this.pileEl[STOCK]?.focus({ preventScroll: true });
    return true;
  }
  _finish() {
    this._done = true; this.busy = false;
    this._say(`You won! All ${RUNS} runs are complete in ${this.moves} moves.`, true);
    if (!this._completed) { this._completed = true; this.hooks.onComplete?.(); }
  }
  _wiggle(els) { for (const el of els) { el.classList.remove('wiggle'); void el.offsetWidth; el.classList.add('wiggle'); } }

  // ───── hints ─────
  /** A plan from the solver when it finds a win quickly; otherwise the most useful move to a new position,
   *  then a deal, then anything that fills an empty column. */
  _findHint() {
    const M = this.M, k = keyOf(M, true);
    if (this.plan) { const j = this.plan.keys.indexOf(k); if (j >= 0 && j < this.plan.path.length && this._legal(this.plan.path[j])) return this.plan.path[j]; this.plan = null; }
    const [cap, ms] = M.n === 1 ? [40000, 600] : M.n === 2 ? [60000, 400] : [15000, 150];
    const res = solve(M, cap, ms);
    if (res.ok && res.path.length) {
      const W = cloneModel(M), keys = [k];
      for (const mv of res.path) { apply(W, mv); keys.push(keyOf(W, true)); }
      this.plan = { path: res.path, keys }; return res.path[0];
    }
    const steps = improve(M);
    if (steps) {
      const W = cloneModel(M), keys = [k];
      for (const mv of steps) { apply(W, mv); keys.push(keyOf(W, true)); }
      if (!this.seen.has(keyOf(W))) { this.plan = { path: steps, keys }; return steps[0]; }
    }
    const list = gen(M), fresh = mv => { const W = cloneModel(M); apply(W, mv); return !this.seen.has(keyOf(W)); };
    for (const mv of list) if (!mv.deal && mv.sc > 3 && fresh(mv)) return mv;
    if (canDeal(M)) return { deal: true };
    for (const mv of list) if (!mv.deal && fresh(mv)) return mv;
    if (M.s.length && M.t.some(C => !C.c.length)) return list.find(mv => !mv.deal) || null;
    return null;
  }
  _showHint(mv) {
    this._clearHint();
    const M = this.M, n = M.n;
    if (mv.deal) {
      const top = M.s[M.s.length - 1], els = [this.pileEl[STOCK]]; if (top != null) els.push(this.cardEl[top]);
      for (const el of els) el.classList.add('hint');
      this.hint = { mv, els, until: performance.now() + 6000 };
      this._say(`Hint: no more useful moves on the table, so deal a new row from the stock. Press Help again and I'll do it.`, true);
    } else {
      const run = this._run(mv.from, mv.i), els = run.map(c => this.cardEl[c]), T = M.t[mv.to].c;
      els.push(T.length ? this.cardEl[T[T.length - 1]] : this.pileEl[mv.to]);
      for (const el of els) el.classList.add('hint');
      this.hint = { mv, els, until: performance.now() + 6000 };
      const why = mv.i === M.t[mv.from].d && mv.i > 0 ? ' That turns over a hidden card.' : mv.i === 0 && T.length ? ` That empties column ${mv.from + 1}.` : '';
      this._say(`Hint: move ${cardName(run[0], n)}${run.length > 1 ? ` and the ${plural(run.length - 1, 'card')} on it` : ''} from column ${mv.from + 1} to column ${mv.to + 1}.${why} Press Help again and I'll do it.`, true);
    }
    clearTimeout(this._hintT); this._hintT = setTimeout(() => this._clearHint(), 6000);
  }
  _clearHint() { if (this.hint) { for (const el of this.hint.els) el.classList.remove('hint'); this.hint = null; } clearTimeout(this._hintT); }

  // ───── picking up (keyboard / screen reader two-step move) ─────
  _isPicked(c) { if (!this.picked) return false; const run = this._run(this.picked.p, this.picked.i); return !!run && run.includes(c); }
  _pick(p, i) {
    const run = this._run(p, i);
    if (!run) { this._say(this._cantLift(p, i)); return; }
    this._cancelPick(true); this.picked = { p, i };
    for (const c of run) this.cardEl[c].classList.add('picked');
    this._render(true);
    this._say(`Picked up ${cardName(run[0], this.M.n)}${run.length > 1 ? ` and ${run.length - 1} more` : ''}. Move to a column and press Space to drop it there, or Escape to cancel.`);
  }
  _cancelPick(quiet) { if (!this.picked) return; for (const el of this.cardEl) el.classList.remove('picked'); this.picked = null; if (!quiet) { this._render(true); this._say('Put back.'); } }
  _drop(to) {
    const { p, i } = this.picked, run = this._run(p, i);
    if (!run) { this._cancelPick(true); return; }
    if (to === p) { this._cancelPick(); return; }
    if (!this._do({ from: p, i, to }, 'key')) this._say(`Can't go there. ${this._why(run, to)} Still holding it.`);
  }
  _cantLift(p, i) {
    if (p === FOUND) return 'Finished runs stay there. Undo can bring one back.';
    if (p === STOCK) return 'Press Enter on the stock to deal a new row.';
    const C = this.M.t[p];
    if (i >= 0 && i < C.d) return 'That card is face down. Move the cards on top of it and it will turn over.';
    if (i >= 0 && i < C.c.length) return `The cards on the ${cardName(C.c[i], this.M.n)} are not all one suit in order, so they can't move together. Move the top cards first.`;
    return 'There is no card to pick up here.';
  }

  // ───── input ─────
  _bind() {
    const root = this.root; let press = null, suppressClick = -1e9;
    const pt = e => { const r = root.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const down = e => {
      if (!this.M || this.busy || this._done || (e.button && e.button !== 0)) return;
      this.hooks.onTouch?.();
      const [x, y] = pt(e), cardEl = e.target.closest?.('.cx-card'), pileEl = e.target.closest?.('.cx-pile');
      press = { id: e.pointerId, x, y, slop: e.pointerType === 'mouse' ? 6 : 16, kind: 'none', drag: false };
      const L = cardEl ? this.loc[+cardEl.dataset.c] : null;
      if (L && L.p < NCOL) Object.assign(press, { kind: 'run', from: L.p, i: L.i });
      else if (L) Object.assign(press, { kind: 'pile', pile: L.p });
      else if (pileEl) Object.assign(press, { kind: 'pile', pile: +pileEl.dataset.p });
      if (press.kind === 'run') { const run = this._run(press.from, press.i); if (run) { const lead = this.cardEl[run[0]]; press.run = run; press.gx = x - lead._rx; press.gy = y - lead._ry; } }
      try { root.setPointerCapture(e.pointerId); } catch (_) {}
    };
    const move = e => {
      if (!press || e.pointerId !== press.id || !press.run) return;
      const [x, y] = pt(e);
      if (!press.drag) { if (Math.hypot(x - press.x, y - press.y) <= press.slop) return; press.drag = true; this._cancelPick(true); this._clearHint(); for (const c of press.run) this.cardEl[c].classList.add('drag'); }
      const [px, py] = this._pilePos(press.from), lead = this.cardEl[press.run[0]];
      press.run.forEach((c, k) => { const el = this.cardEl[c]; el.style.transform = `translate(${x - press.gx - px}px,${y - press.gy - py + (el._ly - lead._ly)}px)`; el.style.zIndex = 3000 + k; });
      press.lx = x - press.gx; press.ly = y - press.gy;
    };
    const up = e => {
      if (!press || e.pointerId !== press.id) return;
      const P = press; press = null;
      if (P.drag) {
        for (const c of P.run) this.cardEl[c].classList.remove('drag');
        const to = this._dropTarget(P.lx + this.G.cw / 2, P.ly + this.G.ch / 2, P);
        if (to == null || !this._do({ from: P.from, i: P.i, to }, 'drag')) { this._render(); if (to != null) this._say(`Can't go there. ${this._why(P.run, to)}`, true); }
        suppressClick = performance.now(); return;
      }
      if (P.kind === 'none') return;
      suppressClick = performance.now(); this._activate(P);
    };
    const cancel = e => { if (press && e.pointerId === press.id) { const P = press; press = null; if (P.drag) { for (const c of P.run) this.cardEl[c].classList.remove('drag'); this._render(); } } };
    const click = e => {
      if (performance.now() - suppressClick < 600 || !this.M || this.busy || this._done) return;
      const cardEl = e.target.closest?.('.cx-card'), pileEl = e.target.closest?.('.cx-pile');
      const L = cardEl ? this.loc[+cardEl.dataset.c] : null;
      if (L && L.p < NCOL) this._activate({ kind: 'run', from: L.p, i: L.i });
      else if (L) this._activate({ kind: 'pile', pile: L.p });
      else if (pileEl) this._activate({ kind: 'pile', pile: +pileEl.dataset.p });
    };
    const key = e => this._key(e);
    const ev = [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', cancel], ['click', click], ['keydown', key]];
    for (const [n, f] of ev) root.addEventListener(n, f);
    this._unbind = () => { for (const [n, f] of ev) root.removeEventListener(n, f); };
  }
  _activate(P) {
    if (P.kind === 'pile') {
      if (P.pile === STOCK) { this._deal('tap'); return; }
      if (this.picked) { this._drop(P.pile); return; }
      if (P.pile === FOUND) { this._say(this._pileLabel(FOUND), true); return; }
      const C = this.M.t[P.pile]; if (!C.c.length) { this._say(this._pileLabel(P.pile)); return; }
      P = { kind: 'run', from: P.pile, i: C.c.length - 1 };
    }
    if (this.picked) { this._drop(P.from); return; }
    const mv = this._best(P.from, P.i);
    if (mv) { this._do(mv, 'tap'); return; }
    const run = this._run(P.from, P.i), C = this.M.t[P.from];
    this._wiggle((run || C.c.slice(Math.max(P.i, C.d))).map(c => this.cardEl[c]));
    this._say(run ? `No place for the ${cardName(run[0], this.M.n)} right now.${rankOf(run[0]) === 12 ? ' A king needs an empty column.' : ''}` : this._cantLift(P.from, P.i), true);
  }
  _dropTarget(cx, cy, P) {
    const G = this.G; let best = null, bd = Infinity;
    if (!G.side && cy < G.tabY - G.ch * 0.15) return null;
    for (let b = 0; b < NCOL; b++) { const d = Math.abs(cx - (this._colX(b) + G.cw / 2)); if (d < G.cw * 0.8 && d < bd) { bd = d; best = b; } }
    return best == null || best === P.from ? null : best;
  }
  _focusInfo() {
    const a = document.activeElement; if (!a || !this.root.contains(a)) return null;
    if (a.classList.contains('cx-card')) { const L = this.loc[+a.dataset.c]; return { p: L.p, i: L.i }; }
    if (a.classList.contains('cx-pile')) return { p: +a.dataset.p, i: null };
    return null;
  }
  _focusPile(p) { this.pileEl[p]?.focus({ preventScroll: true }); }
  _key(e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const f = this._focusInfo(), k = e.key, handled = () => { e.preventDefault(); e.stopPropagation(); };
    if (k === 'u' || k === 'U') { handled(); this.undo(); return; }
    if (k === 'h' || k === 'H') { handled(); this.help(); return; }
    if (k === 'd' || k === 'D') { handled(); this._deal('key'); return; }
    if (k === 'Escape') { if (this.picked) { handled(); this._cancelPick(); return; } if (f && f.i != null && f.p < NCOL) { handled(); this._focusPile(f.p); } return; }
    if (!f) return;
    if (k === 'ArrowLeft' || k === 'ArrowRight') {
      handled(); const row = f.p < NCOL ? COLS : [STOCK, FOUND], idx = row.indexOf(f.p);
      this._focusPile(row[Math.max(0, Math.min(row.length - 1, idx + (k === 'ArrowRight' ? 1 : -1)))]); return;
    }
    if (k === 'ArrowDown' || k === 'ArrowUp') {
      handled();
      if (f.p >= NCOL) { if (k === 'ArrowDown') this._focusPile(f.p === STOCK ? 0 : 2); return; }
      const C = this.M.t[f.p];
      if (k === 'ArrowUp') {
        if (f.i == null || f.i <= C.d) this._focusPile(f.i == null ? (f.p < 2 ? STOCK : FOUND) : f.p);
        else this.cardEl[C.c[f.i - 1]].focus({ preventScroll: true });
        return;
      }
      if (!C.c.length) return;
      if (f.i == null) { this.cardEl[C.c[C.d]].focus({ preventScroll: true }); return; }
      if (f.i + 1 < C.c.length) this.cardEl[C.c[f.i + 1]].focus({ preventScroll: true }); else this._say(`${cap(cardName(C.c[f.i], this.M.n))} is the top card of column ${f.p + 1}.`);
      return;
    }
    if (k === 'Enter' || k === ' ' || k === 'Spacebar') {
      handled(); if (this.busy || this._done) return;
      if (f.p === STOCK) { this._deal('key'); return; }
      if (this.picked) { this._drop(f.p); return; }
      if (f.p === FOUND) { this._say(this._pileLabel(FOUND)); return; }
      const C = this.M.t[f.p]; if (!C.c.length) { this._say(this._pileLabel(f.p)); return; }
      const i = f.i != null ? f.i : C.c.length - 1;
      if (k === 'Enter') this._activate({ kind: 'run', from: f.p, i }); else this._pick(f.p, i);
    }
  }
}

/** Draw one card on a canvas (used by snapshot). */
function drawCanvasCard(g, c, n, x, y, w, h, ink) {
  const r = w * 0.08, s = suitOf(c, n), rk = rankOf(c);
  g.save();
  g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 10; g.shadowOffsetY = 3;
  g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); g.fillStyle = '#fff'; g.fill();
  g.shadowColor = 'transparent'; g.lineWidth = 1.5; g.strokeStyle = 'rgba(0,0,0,.35)'; g.stroke();
  g.fillStyle = ink[s];
  g.font = `700 ${Math.round(w * 0.24)}px "Atkinson Hyperlegible", system-ui, sans-serif`; g.textBaseline = 'top';
  g.fillText(RANK_TXT[rk], x + w * 0.07, y + w * 0.06);
  const pip = new Path2D(SUIT_PATH[s]), tw = g.measureText(RANK_TXT[rk]).width;
  g.save(); g.translate(x + w * 0.09 + tw, y + w * 0.08); g.scale(w * 0.0018, w * 0.0018); g.fill(pip); g.restore();
  g.save(); g.translate(x + w * 0.3, y + h * 0.36); g.scale(w * 0.004, w * 0.004); g.fill(pip); g.restore();
  g.restore();
}

// ───────────────────────────── the plug-in ─────────────────────────────
const SUITS_TXT = { 1: 'one suit', 2: 'two suits', 4: 'four suits' };
const spider = {
  id: 'spider', name: 'Spider', emoji: '🕷️',
  blurb: 'Build king down to ace in one suit to clear the table — calm and roomy',
  tip: 'Put each card on one a step higher (8 on 9, any suit). Cards of one suit in order move together, and a full king-to-ace run of one suit clears away by itself. Stuck? Tap the stock to deal a new row. 💡 Help shows a good move.',
  keys: 'Arrow keys move between piles, Enter plays a card, D deals a new row, H for a hint, U to undo.',
  css: ['css/cards2.css', 'css/spider.css'],
  usesPicture: false, zoomable: false, noun: 'game of Spider', unit: 'runs',
  options: [
    { key: 'suits', label: 'Suits', choices: [[1, 'One suit (Gentle)'], [2, 'Two suits (Classic)'], [4, 'Four suits (Challenge)']], default: 1 },
    { key: 'colors', label: 'Card colours', choices: [[4, 'Four colours (easier to see)'], [2, 'Classic red & black']], default: 4 },
  ],
  /** One- and two-suit deals are checked by the solver first (seed, then seeds derived from it), so they can be won. */
  newRecipe(seed, opts = {}) {
    const n = [1, 2, 4].includes(opts.suits) ? opts.suits : 1, c = opts.colors === 2 ? 2 : 4;
    const base = (Number(seed) >>> 0) & 0x7fffffff;
    const [tries, cap, ms] = n === 1 ? [12, 40000, 400] : n === 2 ? [6, 25000, 150] : [0, 0, 0];
    for (let i = 0; i < tries; i++) { const s = derive(base, i) & 0x7fffffff; if (solve(dealModel(s, n), cap, ms).ok) return { g: 'spider', s, n, c }; }
    return { g: 'spider', s: base, n, c };
  },
  normalize(r) {
    if (!r || typeof r !== 'object' || Array.isArray(r) || r.g !== 'spider') return null;
    const { s, n, c } = r;
    if (!Number.isInteger(s) || s < 0 || s > 0x7fffffff) return null;
    if (n !== 1 && n !== 2 && n !== 4) return null;
    if (c !== undefined && c !== 2 && c !== 4) return null;
    return { g: 'spider', s, n, c: c === 2 ? 2 : 4 };
  },
  title(r) { return `Spider · deal ${1000 + (r.s % 9000)}`; },
  progressLabel(done, total) { return `${done} of ${total} runs complete`; },
  describe(r) { return r.n === 1 ? 'one suit (gentle) · all spades' : `${SUITS_TXT[r.n] || 'one suit'} · ${r.c === 2 ? 'red & black' : 'four-colour'} deck`; },
  finishText(r, seconds, stats) {
    const mins = Math.max(1, Math.round((seconds || 0) / 60)), moves = stats?.moves;
    return `You cleared all ${RUNS} runs${moves ? ` in ${moves} moves` : ''} and ${mins} minute${mins === 1 ? '' : 's'}!`;
  },
  create(host, hooks) { return new Spider(host, hooks); },
  // internals, exported for tests only
  _internal: { dealModel, solve, improve, worth, apply, revert, gen, won, cloneModel, cardName, fromState, keyOf, canDeal, runStart, suitOf, rankOf },
};
export default spider;
