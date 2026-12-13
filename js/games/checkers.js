// Checkers (English draughts) — a game plug-in for the family games shell (see GAMES.md).
//
// You (the light pieces, at the bottom) play a gentle computer (the dark pieces) on one device.
// Rules: men move one square diagonally forward and become kings on the far row; kings move both ways;
// a jump takes the piece jumped over and keeps going while it can (a man that is crowned stops there).
// "Must jump when you can" is a choice: on is the standard rule, off is gentler for beginners.
// A game ends when the side to move has no move (that side loses), or as a draw after 40 moves each
// with no capture and no crowning.
//
// Grandparent-first: tap a piece and big dots show where it can go, then tap a dot (drag works too).
// The computer moves gently, says what it did, and Undo takes back your move and its reply, as often as
// you like. Help first points at a good piece, then makes a good move. Losing never ends in a dead end:
// a kind panel offers "Try again" and "Undo last moves".
//
// Accessible: the board is an ARIA grid with a roving tab stop. Arrow keys move, Enter or Space picks a
// piece and moves it, Escape lets go, H asks for help, U undoes. Every square has a spoken name
// ("D4, your king", "E5, empty, you can move here"). Pieces differ by lightness and by their markings
// (rings on yours, a solid centre on the computer's), and kings wear a crown.
//
// Two players: "Someone next to me" takes turns on one device (the side panel and announcements say whose
// turn it is); "A family member far away" plays over the internet through js/checkers-net.js, which hands this
// game a link (see attach()): each device checks every move with these same rules, and the far-away player's
// board is turned round so their own pieces are at the bottom (squares keep their names).
//
// Deterministic: { g:'checkers', s:seed, a:0|1|2 (computer), j:0|1 (must jump), y:0|1 (you start) }.
// Two players add o:1 (on this device) or o:2 (online), and u:[light player's name, dark player's name];
// then y:1 means the light pieces start. (f, note and m are the shell's, so they are never used here.)
// The computer's choices depend only on the seed and the position (seeded rng and node-counted search),
// so a shared link plays the same way on every device.
//
// Model: 32 playable squares, i = 0..31, row r = i >> 2 (0 = top, the computer's back row),
// column c = 2*(i & 3) + (r even ? 1 : 0). Board: Int8Array(32) of 0 empty, 1 your man, 2 your king,
// -1 computer man, -2 computer king. You move up (toward row 0). A move is { p:[squares visited], x:[squares
// jumped], xv:[values jumped], v: moving piece, k: crowned }.

// ───────────────────────────── board geometry ─────────────────────────────
const ROW = new Int8Array(32), COL = new Int8Array(32), SQ = new Int8Array(64).fill(-1);
for (let i = 0; i < 32; i++) { const r = i >> 2, c = 2 * (i & 3) + (r % 2 === 0 ? 1 : 0); ROW[i] = r; COL[i] = c; SQ[r * 8 + c] = i; }
const DR = [-1, -1, 1, 1], DC = [-1, 1, -1, 1];               // 0 up-left · 1 up-right · 2 down-left · 3 down-right
const ADJ = new Int8Array(128).fill(-1), JMP = new Int8Array(128).fill(-1);
for (let i = 0; i < 32; i++) for (let d = 0; d < 4; d++) {
  const r1 = ROW[i] + DR[d], c1 = COL[i] + DC[d], r2 = r1 + DR[d], c2 = c1 + DC[d];
  if (r1 >= 0 && r1 < 8 && c1 >= 0 && c1 < 8) ADJ[i * 4 + d] = SQ[r1 * 8 + c1];
  if (r2 >= 0 && r2 < 8 && c2 >= 0 && c2 < 8) JMP[i * 4 + d] = SQ[r2 * 8 + c2];
}
const YOU = 1, CPU = -1;
const DRAW_PLIES = 80;                                         // 40 moves each with no capture or crowning
const LETTERS = 'ABCDEFGH';
const sqName = i => LETTERS[COL[i]] + (8 - ROW[i]);
const cellOf = i => ROW[i] * 8 + COL[i];

function startBoard() {
  const b = new Int8Array(32);
  for (let i = 0; i < 12; i++) b[i] = CPU;
  for (let i = 20; i < 32; i++) b[i] = YOU;
  return b;
}

// ───────────────────────────── rules ─────────────────────────────
/** Every jump sequence for the piece on sq (value v). Captured pieces leave the board as they are jumped,
 *  which can never change a landing (jumped squares and landing squares are of different parity) and stops
 *  a piece being jumped twice. A man that reaches the far row is crowned and its move ends there. */
function jumps(b, sq, v, side, king, path, xs, xvs, out) {
  let any = false;
  const d0 = king ? 0 : side > 0 ? 0 : 2, d1 = king ? 4 : side > 0 ? 2 : 4;
  for (let d = d0; d < d1; d++) {
    const land = JMP[sq * 4 + d]; if (land < 0) continue;
    const mid = ADJ[sq * 4 + d], mv = b[mid];
    if (mv * side >= 0 || b[land] !== 0) continue;
    any = true;
    b[mid] = 0; b[sq] = 0; b[land] = v;
    path.push(land); xs.push(mid); xvs.push(mv);
    const crowned = !king && ROW[land] === (side > 0 ? 0 : 7);
    if (crowned || !jumps(b, land, v, side, king, path, xs, xvs, out))
      out.push({ p: path.slice(), x: xs.slice(), xv: xvs.slice(), v, k: crowned });
    path.pop(); xs.pop(); xvs.pop();
    b[land] = 0; b[sq] = v; b[mid] = mv;
  }
  return any;
}
/** All legal moves for side; captures come first (longest first). forced: a capture must be taken. */
function gen(b, side, forced) {
  const caps = [];
  for (let sq = 0; sq < 32; sq++) {
    const v = b[sq]; if (v * side <= 0) continue;
    jumps(b, sq, v, side, v === 2 * side, [sq], [], [], caps);
  }
  if (caps.length > 1) caps.sort((a, c) => c.x.length - a.x.length);
  if (caps.length && forced) return caps;
  const out = caps;
  for (let sq = 0; sq < 32; sq++) {
    const v = b[sq]; if (v * side <= 0) continue;
    const king = v === 2 * side, d0 = king ? 0 : side > 0 ? 0 : 2, d1 = king ? 4 : side > 0 ? 2 : 4;
    for (let d = d0; d < d1; d++) {
      const to = ADJ[sq * 4 + d];
      if (to >= 0 && b[to] === 0) out.push({ p: [sq, to], x: [], xv: [], v, k: !king && ROW[to] === (side > 0 ? 0 : 7) });
    }
  }
  return out;
}
function make(b, m) { b[m.p[0]] = 0; for (let i = 0; i < m.x.length; i++) b[m.x[i]] = 0; b[m.p[m.p.length - 1]] = m.k ? 2 * Math.sign(m.v) : m.v; }
function unmake(b, m) { b[m.p[m.p.length - 1]] = 0; for (let i = 0; i < m.x.length; i++) b[m.x[i]] = m.xv[i]; b[m.p[0]] = m.v; }
const samePath = (a, c) => a.length === c.length && a.every((s, i) => s === c[i]);
const count = (b, side) => { let n = 0; for (let i = 0; i < 32; i++) if (b[i] * side > 0) n++; return n; };

/** A whole game as data: replaying a list of moves through the rules (used for resume and undo). */
class Game {
  constructor(forced, youFirst) { this.forced = !!forced; this.b = startBoard(); this.turn = youFirst ? YOU : CPU; this.quiet = 0; this.hist = []; this.recs = []; }
  moves() { return gen(this.b, this.turn, this.forced); }
  /** Play a move given by its path; returns the move, or null if it isn't legal here. */
  play(path) {
    if (this.over()) return null;
    const m = this.moves().find(x => samePath(x.p, path)); if (!m) return null;
    this.recs.push(this.quiet);
    make(this.b, m); this.hist.push(m);
    this.quiet = m.x.length || m.k ? 0 : this.quiet + 1;
    this.turn = -this.turn;
    return m;
  }
  back() {
    const m = this.hist.pop(); if (!m) return null;
    unmake(this.b, m); this.quiet = this.recs.pop(); this.turn = -this.turn; return m;
  }
  /** null while playing; otherwise { winner: YOU | CPU | 0, why: 'stuck' | 'draw' } */
  over() {
    if (!gen(this.b, this.turn, this.forced).length) return { winner: -this.turn, why: 'stuck' };
    if (this.quiet >= DRAW_PLIES) return { winner: 0, why: 'draw' };
    return null;
  }
  taken(side) { return 12 - count(this.b, -side); }        // pieces this side has captured
}

// ───────────────────────────── the computer ─────────────────────────────
function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
/** A seed from the recipe seed and the position (board + side to move), never from the clock. */
function posSeed(seed, b, side, salt = 0) {
  let h = (seed ^ 0x9E3779B9 ^ Math.imul(salt + 1, 0x85EBCA6B)) | 0;
  for (let i = 0; i < 32; i++) h = Math.imul(h ^ (b[i] + 3 + i * 8), 16777619);
  return (h ^ (side > 0 ? 0x5bd1e995 : 0x1b873593)) >>> 0;
}

const MAN = 100, KING = 155, WIN = 30000;
// piece-square bonuses for your men (row by row from the top); the computer's are the same turned round
const ADV = [0, 18, 14, 10, 6, 3, 1, 7];
const PST_YOU = new Int16Array(32), PST_CPU = new Int16Array(32), PST_KING = new Int16Array(32);
for (let i = 0; i < 32; i++) {
  const r = ROW[i], c = COL[i], mid = c >= 2 && c <= 5 && r >= 2 && r <= 5 ? 3 : 0;
  PST_YOU[i] = ADV[r] + mid;
  PST_KING[i] = 8 - 2 * Math.max(Math.abs(3.5 - r), Math.abs(3.5 - c));
}
for (let i = 0; i < 32; i++) PST_CPU[i] = PST_YOU[31 - i];       // i → 31 - i turns the board round
/** Score for `side` (positive = good for side). */
function evaluate(b, side) {
  let s = 0, ym = 0, yk = 0, cm = 0, ck = 0;
  for (let i = 0; i < 32; i++) {
    const v = b[i]; if (!v) continue;
    if (v === 1) { ym++; s += MAN + PST_YOU[i]; }
    else if (v === -1) { cm++; s -= MAN + PST_CPU[i]; }
    else if (v === 2) { yk++; s += KING + PST_KING[i]; }
    else { ck++; s -= KING + PST_KING[i]; }
  }
  const my = ym * MAN + yk * KING, mc = cm * MAN + ck * KING;
  if (my !== mc) s += ((my - mc) * 250) / (my + mc + 50);          // ahead? trading pieces helps
  // endgame: the side ahead brings its kings towards the other side's pieces
  if (ym + yk + cm + ck <= 10 && my !== mc) {
    const lead = my > mc ? YOU : CPU, kv = 2 * lead;
    let dist = 0;
    for (let i = 0; i < 32; i++) {
      if (b[i] !== kv) continue;
      let best = 9;
      for (let j = 0; j < 32; j++) if (b[j] * lead < 0) best = Math.min(best, Math.max(Math.abs(ROW[i] - ROW[j]), Math.abs(COL[i] - COL[j])));
      dist += best;
    }
    s -= lead * dist * 3;
  }
  return s * side;
}

const ABORT = { abort: true };
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
/** Alpha-beta search with captures searched to the end (quiescence), killer moves and a node budget.
 *  The node budget makes the result the same on every device; the time limit is only a safety net. */
class Searcher {
  constructor(forced, nodeBudget, ms) { this.forced = forced; this.budget = nodeBudget; this.deadline = now() + ms; this.nodes = 0; this.killers = []; this.timedOut = false; }
  tick() {
    if (++this.nodes > this.budget) throw ABORT;
    if ((this.nodes & 255) === 0 && now() > this.deadline) { this.timedOut = true; throw ABORT; }
  }
  order(moves, ply) {
    const k = this.killers[ply];
    if (!k || moves[0].x.length) return moves;
    const i = moves.findIndex(m => m.p[0] === k[0] && m.p[m.p.length - 1] === k[1]);
    if (i > 0) { const m = moves[i]; moves.splice(i, 1); moves.unshift(m); }
    return moves;
  }
  search(b, side, quiet, depth, alpha, beta, ply) {
    this.tick();
    const moves = gen(b, side, this.forced);
    if (!moves.length) return -WIN + ply;
    if (quiet >= DRAW_PLIES) return 0;
    const caps = moves[0].x.length > 0;
    if (depth <= 0) {
      if (!caps || ply > 40) return evaluate(b, side);
      let best = -Infinity;
      if (!this.forced) { best = evaluate(b, side); if (best >= beta) return best; if (best > alpha) alpha = best; }
      for (const m of moves) {
        if (!m.x.length) break;
        make(b, m); const s = -this.search(b, -side, 0, 0, -beta, -alpha, ply + 1); unmake(b, m);
        if (s > best) { best = s; if (s > alpha) { alpha = s; if (s >= beta) break; } }
      }
      return best;
    }
    // a single forced reply doesn't use up depth
    if (moves.length === 1) depth++;
    let best = -Infinity;
    for (const m of this.order(moves, ply)) {
      make(b, m);
      const s = -this.search(b, -side, m.x.length || m.k ? 0 : quiet + 1, depth - 1, -beta, -alpha, ply + 1);
      unmake(b, m);
      if (s > best) {
        best = s;
        if (s > alpha) { alpha = s; if (s >= beta) { if (!m.x.length) this.killers[ply] = [m.p[0], m.p[m.p.length - 1]]; break; } }
      }
    }
    return best;
  }
  /** Score every root move at this depth (exact for the best, upper bounds for the rest). */
  root(b, side, quiet, moves, depth) {
    let alpha = -Infinity; const scores = [];
    for (const m of moves) {
      make(b, m);
      let s;
      try { s = -this.search(b, -side, m.x.length || m.k ? 0 : quiet + 1, depth - 1, -Infinity, -alpha, 1); }
      finally { unmake(b, m); }
      scores.push(s); if (s > alpha) alpha = s;
    }
    return scores;
  }
}

const LEVELS = [
  { name: 'Gentle', nodes: 3000, depth: 1 },
  { name: 'Fair', nodes: 8000, depth: 3 },
  { name: 'Sharp', nodes: 40000, depth: 24 },
];
/** Choose a move for `side`. level 0 Gentle · 1 Fair · 2 Sharp · 3 = Help (strong, for your side).
 *  prefix: only moves that start with these squares (a jump already under way).
 *  Same seed + same position → same move. Returns { move, info }. */
function think(b0, side, quiet, forced, level, seed, ms = 120, prefix = null) {
  const b = Int8Array.from(b0), t0 = now();
  let moves = gen(b, side, forced);
  if (prefix && prefix.length) moves = moves.filter(m => prefix.every((s, i) => m.p[i] === s));
  const info = { nodes: 0, depth: 0, ms: 0, timedOut: false };
  if (moves.length <= 1) return { move: moves[0] || null, info };
  const r = rng(posSeed(seed, b, side, level));
  // seeded shuffle, then captures (longest first) to the front: ties are broken by the seed, never by the clock
  for (let i = moves.length - 1; i > 0; i--) { const j = (r() * (i + 1)) | 0; [moves[i], moves[j]] = [moves[j], moves[i]]; }
  moves = moves.map((m, i) => [m, i]).sort((a, c) => (c[0].x.length - a[0].x.length) || (a[1] - c[1])).map(x => x[0]);
  const L = LEVELS[Math.min(level, 2)], S = new Searcher(forced, level === 3 ? 30000 : L.nodes, ms);
  let pick = moves[0];
  if (level === 0) {
    // Gentle: looks at the move itself (not your reply) half the time, with plenty of noise,
    // and now and then just plays any move. It often leaves pieces where you can take them.
    if (r() < 0.22) pick = moves[(r() * moves.length) | 0];
    else {
      const deep = r() < 0.45, scores = S.root(b, side, quiet, moves, deep ? 2 : 1);
      let best = -Infinity;
      scores.forEach((s, i) => { const n = s + (r() - 0.5) * 140; if (n > best) { best = n; pick = moves[i]; } });
    }
  } else if (level === 1) {
    // Fair: a shallow look ahead with a little noise; once in a while it only looks one move deep.
    const depth = r() < 0.1 ? 1 : L.depth;
    let scores;
    try { scores = S.root(b, side, quiet, moves, depth); } catch (e) { if (e !== ABORT) throw e; scores = S.root(b, side, quiet, moves, 1); }
    let best = -Infinity;
    scores.forEach((s, i) => { const n = s + (r() - 0.5) * 24; if (n > best) { best = n; pick = moves[i]; } });
    info.depth = depth;
  } else {
    // Sharp (and Help): iterative deepening until the node budget is spent; the last finished depth decides.
    let order = moves;
    for (let depth = 1; depth <= L.depth; depth++) {
      let scores;
      try { scores = S.root(b, side, quiet, order, depth); } catch (e) { if (e !== ABORT) throw e; break; }
      const ranked = order.map((m, i) => [m, scores[i], i]).sort((a, c) => (c[1] - a[1]) || (a[2] - c[2]));
      order = ranked.map(x => x[0]); pick = order[0]; info.depth = depth;
      if (Math.abs(ranked[0][1]) > WIN - 100) break;               // a forced win or loss is already found
    }
  }
  info.nodes = S.nodes; info.ms = now() - t0; info.timedOut = S.timedOut;
  return { move: pick, info };
}


// ───────────────────────────── a helper thread for the computer ─────────────────────────────
// This same file, loaded as a module worker, does the thinking, so the page never stutters while the
// computer plans. Without workers the main thread thinks instead, with a time limit as a safety net.
const IN_WORKER = typeof document === 'undefined' && typeof WorkerGlobalScope !== 'undefined' && typeof self !== 'undefined' && typeof self.postMessage === 'function';
const okBoard = b => Array.isArray(b) && b.length === 32 && b.every(v => Number.isInteger(v) && v >= -2 && v <= 2);
const okPath = p => Array.isArray(p) && p.length >= 1 && p.length <= 13 && p.every(x => Number.isInteger(x) && x >= 0 && x < 32);
function answer(d) {
  if (!d || typeof d !== 'object' || !okBoard(d.b) || (d.side !== 1 && d.side !== -1) || !Number.isInteger(d.quiet) || d.quiet < 0 ||
    ![0, 1, 2, 3].includes(d.level) || !Number.isInteger(d.seed) || (d.prefix != null && !okPath(d.prefix))) return null;
  const { move, info } = think(Int8Array.from(d.b), d.side, Math.min(d.quiet, DRAW_PLIES), !!d.forced, d.level, d.seed, 2500, d.prefix || null);
  return move ? { path: move.p, info } : null;
}
if (IN_WORKER) self.onmessage = e => { let r = null; try { r = answer(e.data); } catch (_) { r = null; } self.postMessage({ id: e.data && e.data.id, path: r ? r.path : null, info: r ? r.info : null }); };

class Brain {
  constructor() { this.w = null; this.off = typeof Worker === 'undefined'; this.n = 0; this.wait = new Map(); }
  _start() {
    if (this.w || this.off) return this.w;
    try {
      const w = new Worker(import.meta.url, { type: 'module' });
      w.onmessage = e => { const d = e.data, f = d && this.wait.get(d.id); if (f) { this.wait.delete(d.id); f(d); } };
      w.onerror = e => { e?.preventDefault?.(); this._drop(); };
      w.onmessageerror = () => this._drop();
      this.w = w;
    } catch (_) { this.off = true; }
    return this.w;
  }
  _drop() {
    this.off = true; try { this.w?.terminate(); } catch (_) { /* already gone */ }
    this.w = null; const f = [...this.wait.values()]; this.wait.clear(); f.forEach(fn => fn(null));
  }
  /** Ask for a move: resolves to { path, info }, or null (then the caller thinks on the main thread). */
  ask(req) {
    const w = this._start(); if (!w) return Promise.resolve(null);
    const id = ++this.n;
    return new Promise(res => {
      const t = setTimeout(() => { if (this.wait.has(id)) this._drop(); }, 5000);
      this.wait.set(id, d => { clearTimeout(t); res(d); });
      try { w.postMessage({ ...req, id }); } catch (_) { this.wait.delete(id); clearTimeout(t); res(null); }
    });
  }
  stop() { this._drop(); }
}

// ───────────────────────────── saved games ─────────────────────────────
const PLAYERS = ['Player 1', 'Player 2'];
/** A player's name from outside (a link, another device): no control or invisible characters, at most 24 characters. */
const cleanPlayer = (v, d) => (typeof v === 'string' && [...v.replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '').replace(/\s+/g, ' ').trim()].slice(0, 24).join('')) || d;
/** Clean recipe, or null. Missing j / y (older or hand-made links) get the gentle defaults. */
function clean(r) {
  try {
    if (!r || typeof r !== 'object' || Array.isArray(r) || r.g !== 'checkers') return null;
    const s = r.s, a = r.a, j = r.j, y = r.y, o = r.o, u = r.u;
    if (!Number.isInteger(s) || s < 0 || s > 0x7fffffff) return null;
    if (a !== 0 && a !== 1 && a !== 2) return null;
    if (j !== undefined && j !== 0 && j !== 1) return null;
    if (y !== undefined && y !== 0 && y !== 1) return null;
    if (o !== undefined && o !== 0 && o !== 1 && o !== 2) return null;
    const out = { g: 'checkers', s, a, j: j === undefined ? (a === 0 ? 0 : 1) : j, y: y === undefined ? 1 : y };
    if (o) {                                                         // two players: their names, cleaned
      if (u !== undefined && (!Array.isArray(u) || u.length !== 2 || !u.every(x => typeof x === 'string' && x.length <= 200))) return null;
      out.o = o; out.u = [cleanPlayer(u && u[0], PLAYERS[0]), cleanPlayer(u && u[1], PLAYERS[1])];
    }
    return out;
  } catch (_) { return null; }
}
// The online link (js/checkers-net.js): set while a game with someone far away is on, so the game that the
// shell starts next can join it. Without it, an o:2 recipe (from the scrapbook, say) plays on this device.
let netLink = null;
/** A saved game is only a list of moves: every one is replayed through the rules, and one bad move rejects it all. */
function fromState(st, recipe) {
  try {
    if (!st || typeof st !== 'object' || st.v !== 1 || !Array.isArray(st.m) || st.m.length > 4000) return null;
    const G = new Game(recipe.j, recipe.y);
    for (const p of st.m) if (!okPath(p) || p.length < 2 || !G.play(p)) return null;
    return G;
  } catch (_) { return null; }
}

// ───────────────────────────── the game on screen ─────────────────────────────
const reducedMotion = () => document.documentElement.dataset.motion === 'reduce' || !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const SVGNS = 'http://www.w3.org/2000/svg';
const CROWN = 'M12 76 L5 28 L30 50 L50 14 L70 50 L95 28 L88 76 Z M12 82 H88 V94 H12 Z';
const LEVEL_NAME = ['Gentle', 'Fair', 'Sharp'];
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const isPrefix = (pre, p) => pre.length <= p.length && pre.every((s, i) => p[i] === s);
const between = (a, c) => SQ[((ROW[a] + ROW[c]) >> 1) * 8 + ((COL[a] + COL[c]) >> 1)];       // the square jumped over
const listWords = a => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} or ${a[a.length - 1]}`;
const DEFAULT_RECIPE = { g: 'checkers', s: 1, a: 0, j: 0, y: 1 };
let instances = 0;

class Checkers {
  constructor(host, hooks = {}) {
    this.host = host; this.hooks = hooks; this.ns = `ck${++instances}`;
    this.G = null; this.sel = -1; this.partial = null; this.focus = 40; this.busy = false; this.helping = false;
    this.mode = 0; this.net = null; this.netSide = YOU; this.flip = false; this.names = PLAYERS.slice();   // 0 the computer · 1 two here · 2 online
    this.hint = null; this.hints = 0; this.req = 0; this.ver = 0; this.result = null; this._done = false; this._completed = false;
    this.lastCpu = null; this.timers = new Set(); this.brain = new Brain(); this.labels = new Array(64).fill(''); this.sqPx = 44;
    this.thinkLog = [];                                            // { ms, nodes, depth, where } per computer move (for tests)
    const el = (tag, cls, attrs) => { const e = document.createElement(tag); if (cls) e.className = cls; if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
    const root = this.root = el('div', 'ck', { role: 'region', 'aria-label': 'Checkers game' });
    const keys = this.keysEl = el('p', 'ck-sr', { id: `${this.ns}-keys` });
    keys.textContent = 'You play the light pieces and move up the board. Arrow keys move between squares. Enter or Space picks up one of your pieces; ' +
      'then Enter or Space on a square moves it there. Escape puts it down. H asks for help, U takes back your last move.';
    this.live = hooks.announce ? null : el('div', 'ck-sr', { role: 'status', 'aria-live': 'polite' });
    // the board: 8 rows of 8 squares, row 8 at the top (the computer's side)
    this.wrap = el('div', 'ck-wrap');
    this.grid = el('div', 'ck-board', { role: 'grid', 'aria-label': 'Checkers board. Row 8 is at the top, row 1 at the bottom.', 'aria-describedby': keys.id });
    this.cells = []; this.pieces = []; this.rows = []; this.ranks = []; this.files = [];
    for (let r = 0; r < 8; r++) {
      const row = el('div', 'ck-row', { role: 'row' });
      for (let c = 0; c < 8; c++) {
        const cell = r * 8 + c, dark = (r + c) % 2 === 1;
        const sq = el('div', 'ck-sq ' + (dark ? 'ck-dark' : 'ck-light'), { role: 'gridcell' });
        sq.tabIndex = -1; sq.dataset.cell = String(cell);
        if (dark) { const p = this._piece(); this.pieces[cell] = p; sq.append(p, el('span', 'ck-dot', { 'aria-hidden': 'true' })); }
        this.cells.push(sq); row.append(sq);
      }
      this.rows.push(row); this.grid.append(row);
      this.ranks.push(el('span', 'ck-coord ck-rank', { 'aria-hidden': 'true' })); this.files.push(el('span', 'ck-coord ck-file', { 'aria-hidden': 'true' }));
    }
    this._arrange();
    this.fly = el('div', 'ck-fly', { 'aria-hidden': 'true' });
    this.wrap.append(this.grid, this.fly);
    // beside or below the board: pieces taken, whose turn it is, the computer's last move, and the end-of-game panel
    this.side = el('div', 'ck-side');
    const score = (icon, words) => {
      const p = el('p', 'ck-score'), n = el('b', 'ck-n'), t = el('span'), m = el('span', 'ck-mini ' + icon, { 'aria-hidden': 'true' }); t.textContent = words;
      p.append(m, t, n); return [p, n, t, m];
    };
    const [youP, youN, youT, youM] = score('ck-mini-cpu', 'You took '), [cpuP, cpuN, cpuT, cpuM] = score('ck-mini-you', 'Computer took ');
    this.youN = youN; this.cpuN = cpuN; this.scoreT = [youT, cpuT]; this.scoreM = [youM, cpuM];
    const scores = el('div', 'ck-scores'); scores.append(youP, cpuP);
    this.statusEl = el('p', 'ck-status'); this.lastEl = el('p', 'ck-last');
    this.netEl = el('p', 'ck-net'); this.netEl.hidden = true;        // online: "Jo has lost connection…"
    this.end = el('div', 'ck-end', { role: 'group', 'aria-labelledby': `${this.ns}-end` }); this.end.hidden = true;
    this.endTitle = el('p', 'ck-end-title', { id: `${this.ns}-end` });
    const btns = el('div', 'ck-end-btns');
    this.againBtn = el('button', 'ck-btn ck-primary', { type: 'button' }); this.againBtn.textContent = 'Try again';
    this.backBtn = el('button', 'ck-btn', { type: 'button' }); this.backBtn.textContent = 'Undo last moves';
    btns.append(this.againBtn, this.backBtn); this.end.append(this.endTitle, btns);
    this.side.append(scores, this.statusEl, this.lastEl, this.netEl, this.end);
    root.append(keys, this.wrap, this.side); if (this.live) root.append(this.live);
    host.append(root);
    this._bind();
  }

  _piece() {
    const p = document.createElement('span'); p.className = 'ck-piece'; p.setAttribute('aria-hidden', 'true');
    const svg = document.createElementNS(SVGNS, 'svg'); svg.setAttribute('class', 'ck-crown'); svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('focusable', 'false'); svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(SVGNS, 'path'); path.setAttribute('d', CROWN); svg.append(path); p.append(svg);
    return p;
  }

  // ───── shell API ─────
  async load(recipe, { state } = {}) {
    this.recipe = clean(recipe) || { ...DEFAULT_RECIPE };
    this._cancel();
    const r = this.recipe;
    this.net?.release(this);
    this.net = r.o === 2 && netLink && netLink.claim(this) ? netLink : null;
    this.mode = this.net ? 2 : r.o ? 1 : 0;
    this.netSide = this.net ? this.net.side : YOU;                   // kept after the link is gone (the shell still asks for stats)
    this.names = r.u ? r.u.slice() : PLAYERS.slice();
    this.flip = this.mode === 2 && this.netSide < 0;               // far away with the dark pieces: yours at the bottom
    if (this.mode === 2) this.undo = undefined;                     // no taking back moves with someone far away (the shell hides Undo)
    this._arrange(); this._words();
    const G = this.mode === 2 ? fromState({ v: 1, m: this.net.moves() }, r) : state ? fromState(state, r) : null;
    this.G = G || new Game(r.j, r.y);
    this.hints = G && state && Number.isInteger(state.h) && state.h >= 0 && state.h <= 1e6 ? state.h : 0;
    this.sel = -1; this.partial = null; this.hint = null; this.result = null; this.ver++;
    this.lastCpu = this._lastCpuMove();
    const o = this.G.over();
    if (this.mode) {
      this.result = o || this._leftResult();
      this._done = !!o && (this.mode === 1 ? o.winner !== 0 : o.winner === this.netSide); this._completed = this._done;
    } else {
      this._done = !!o && o.winner === YOU; this._completed = this._done;
      if (o && o.winner !== YOU) this.result = o;
    }
    this.focus = this._startFocus();
    this.resize(); this._render(); this._progress();
    if (!o && !this.mode && this.G.turn === CPU) this._cpuTurn(true);
    if (!this.result && this.mode) this._later(() => this._say(this._turnWords()), 1800);   // after the shell has said the game's name
  }
  state() { return { v: 1, m: this.G ? this.G.hist.map(m => m.p.slice()) : [], h: this.hints }; }
  progress() {
    if (this.mode === 1) return { done: this.G ? this.G.taken(YOU) + this.G.taken(CPU) : 0, total: 24 };
    return { done: this.G ? this.G.taken(this._me()) : 0, total: 12 };
  }
  get done() { return this._done; }
  stats() {
    const G = this.G; let moves = 0;
    if (!this.mode) {
      if (G) for (let i = 0; i < G.hist.length; i++) if (this._mover(i) === YOU) moves++;
      return { moves, hints: this.hints, taken: G ? G.taken(YOU) : 0, lost: G ? G.taken(CPU) : 0 };
    }
    const o = G && G.over(), who = this.mode === 2 ? this.netSide : o && o.winner ? o.winner : 0;
    if (G && who) for (let i = 0; i < G.hist.length; i++) if (this._mover(i) === who) moves++;
    const st = { moves, hints: this.hints, taken: G && who ? G.taken(who) : 0, lost: G && who ? G.taken(-who) : 0 };
    if (this.mode === 1 && who) st.winner = this._name(who);
    if (this.mode === 2) st.opp = this._name(-this.netSide);
    return st;
  }
  destroy() { this._cancel(); this.brain.stop(); this.net?.release(this); this._unbind?.(); this.root.remove(); }
  /** The shell is going back home: a game with someone far away ends here (they are told). */
  away() { if (this.mode === 2 && this.net) { const n = this.net; this.net = null; n.leave(); } }
  /** The shell asks before Home: leaving an unfinished online game is worth a question. */
  leaveQuestion() { return this.mode === 2 && this.net && !this.result ? `Leave your game with ${this._name(-this.netSide)}?` : null; }
  /** "Play again" (also the shell's "Another game"): two players keep playing together, and the other one starts. */
  again() {
    if (this.mode === 1) { this.hooks.startNew?.({ ...this.recipe, y: this.recipe.y ? 0 : 1 }); return !!this.hooks.startNew; }
    if (this.mode === 2 && this.net) { this.net.again(); this._render(); return true; }
    return false;
  }

  /** Takes back your last move and the computer's reply (or a jump still under way). Unlimited.
   *  Two on one device: takes back the last move, whoever made it. */
  undo() {
    if (!this.G || this._done || this.mode === 2) return;
    const hadFocus = this.root.contains(document.activeElement);
    this._cancel();
    if (this.partial) {
      const from = this.partial[0]; this.partial = null; this.sel = -1; this.ver++;
      this._render(); this._say(`Jump taken back. Your piece is back on ${sqName(from)}.`); return;
    }
    const H = this.G.hist;
    if (this.mode === 1) {
      const m = this.G.back();
      if (!m) { this._render(); this._say('There is nothing to take back yet.'); return; }
      this.result = null; this.sel = -1; this.hint = null; this.ver++; this.end.hidden = true; this.lastCpu = this._lastCpuMove();
      this.resize(); this._render(); this._progress(); this.hooks.onChange?.();
      const a = document.activeElement;
      if (hadFocus && (!this.root.contains(a) || this.end.contains(a))) this.cells[this.focus].focus({ preventScroll: true });
      this._say(`Taken back: ${this._name(Math.sign(m.v))}’s move from ${sqName(m.p[0])} to ${sqName(m.p[m.p.length - 1])}. ${this._turnWords()}`);
      return;
    }
    let k = H.length - 1;
    while (k >= 0 && this._mover(k) !== YOU) k--;
    if (k < 0) {
      this._render(); this._say('There is nothing to take back yet.');
      if (!this.result && this.G.turn === CPU && !this.G.over()) this._cpuTurn();
      return;
    }
    const mine = H[k], reply = H.length - 1 > k;
    while (H.length > k) this.G.back();
    this.result = null; this.sel = -1; this.hint = null; this.ver++; this.end.hidden = true;
    this.lastCpu = this._lastCpuMove();
    this.resize(); this._render(); this._progress(); this.hooks.onChange?.();
    const a = document.activeElement;            // the end panel's button may have had focus, and it is now hidden
    if (hadFocus && (!this.root.contains(a) || this.end.contains(a))) this.cells[this.focus].focus({ preventScroll: true });
    this._say(`Taken back: your move from ${sqName(mine.p[0])} to ${sqName(mine.p[mine.p.length - 1])}${reply ? ' and the computer’s reply' : ''}. ${this._turnWords()}`);
  }

  /** First press: point at a good piece. Second press (same position): make that move. */
  async help() {
    if (!this.G) return;
    if (this.mode && this.result) { this._say(this.endTitle.textContent); return; }
    if (this._done) { this._say('You won this game. Well done!'); return; }
    if (this.result) { this._say('This game is over. Press Try again for a new game, or Undo last moves to take back your last move.'); return; }
    const me = this._me();
    if (this.mode === 2 && this.G.turn !== me) { this._say(`It’s ${this._name(-me)}’s turn. Help will be ready on your turn.`); return; }
    if (this.busy || this.G.turn !== me) { this._say(this.mode ? 'One moment.' : 'The computer is moving. Help will be ready in a moment.'); return; }
    if (this.helping) return;
    const key = this._pos();
    if (this.hint && this.hint.key === key) {
      const path = this.hint.path; this.hint = null; this.hints++; this.hooks.onChange?.();
      await this._playPath(path); return;
    }
    this.helping = true;
    const pre = this.partial ? this.partial.slice() : null, G = this.G;
    const res = await this.brain.ask({ b: Array.from(G.b), side: me, quiet: G.quiet, forced: G.forced, level: 3, seed: this.recipe.s, prefix: pre });
    this.helping = false;
    if (key !== this._pos() || this.busy || this.G !== G) return;      // something happened meanwhile
    let path = res && okPath(res.path) && G.moves().some(m => samePath(m.p, res.path)) && (!pre || isPrefix(pre, res.path)) ? res.path : null;
    if (!path) path = think(G.b, me, G.quiet, G.forced, 3, this.recipe.s, 120, pre).move?.p || null;
    if (!path) return;
    const show = pre ? path[pre.length] : path[0];
    this.hint = { key, path, show }; this.hints++;
    this._render(); this.hooks.onChange?.();
    this._say(pre ? `Jump next to ${sqName(show)}. Press Help again and I'll make a good move for you.`
      : `Try your piece on ${sqName(show)}. Press Help again and I'll make a good move for you.`);
  }

  /** "Try again": the same game from the start. */
  restart() {
    if (this.mode) { this.again(); return; }
    const hadFocus = this.root.contains(document.activeElement);
    this._cancel();
    this.G = new Game(this.recipe.j, this.recipe.y);
    this.sel = -1; this.partial = null; this.hint = null; this.result = null; this._done = false; this._completed = false; this.lastCpu = null;
    this.ver++; this.end.hidden = true; this.focus = this._startFocus();
    this.resize(); this._render(); this._progress(); this.hooks.onChange?.();
    if (hadFocus) this.cells[this.focus].focus({ preventScroll: true });
    this._say(this.recipe.y ? 'A new game. Your turn: you play the light pieces.' : 'A new game. The computer goes first.');
    if (this.G.turn === CPU) this._cpuTurn();
  }

  // ───── the online link (js/checkers-net.js calls these; it has already checked each move with the rules) ─────
  /** The other player's move arrived: slide it across, then play it. */
  async netMove(path) {
    const G = this.G; if (!G || this.mode !== 2 || G.turn === this.netSide || G.over()) return false;
    const m = G.moves().find(x => samePath(x.p, path)); if (!m) return false;
    const id = ++this.req; this.busy = true; this.sel = -1; this.hint = null; this._render();
    await this._animate(m.p, m.v, 360);
    if (id !== this.req || this.G !== G) return false;
    this._clearFly();
    G.play(m.p); this.lastCpu = m; this.busy = false; this.ver++;
    this._render(); this._progress(); this.hooks.onChange?.();
    const o = G.over(), words = this._cpuWords(m);
    if (o) { this._end(o, words); return true; }
    this.hooks.onPlace?.(false);
    this._say(`${words} ${this._turnWords()}`);
    return true;
  }
  /** The whole game again (after a reconnect, or if this device got out of step): every move is checked. */
  netSync(moves) {
    if (this.mode !== 2) return false;
    const G = fromState({ v: 1, m: moves }, this.recipe); if (!G) return false;
    if (G.hist.length === this.G.hist.length && G.hist.every((m, i) => samePath(m.p, this.G.hist[i].p))) { this.netUpdate(); return true; }
    this._cancel(); this.G = G;
    this.sel = -1; this.partial = null; this.hint = null; this.result = null; this.ver++; this.end.hidden = true;
    this.lastCpu = this._lastCpuMove();
    const o = G.over();
    this.resize(); this._render(); this._progress();
    if (o) this._end(o); else { this.result = this._leftResult(); this._render(); }
    return true;
  }
  /** Something about the other player changed (here, gone, wants to play again): show it, and say it if asked. */
  netUpdate(say = '') {
    if (this.mode !== 2 || !this.G) return;
    if (!this.result) { const l = this._leftResult(); if (l) { this.result = l; this.sel = -1; this.partial = null; } }
    this._render(); this.resize();
    if (say) this._say(say);
  }
  _leftResult() { return this.mode === 2 && this.net?.view().left ? { winner: 0, why: 'left' } : null; }

  snapshot() {
    const W = 1200, H = 900, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'), b = this.G ? this.G.b : startBoard(), S = 92, B = S * 8, x0 = (W - B) / 2, y0 = 36;
    g.fillStyle = '#24463c'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#3b2a1e'; g.beginPath(); if (g.roundRect) g.roundRect(x0 - 14, y0 - 14, B + 28, B + 28, 18); else g.rect(x0 - 14, y0 - 14, B + 28, B + 28); g.fill();
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { g.fillStyle = (r + c) % 2 ? '#4f7a5e' : '#efe0bf'; g.fillRect(x0 + c * S, y0 + r * S, S, S); }
    const crown = new Path2D(CROWN);
    for (let i = 0; i < 32; i++) {
      const v = b[i]; if (!v) continue;
      const cx = x0 + this._vx(i) * S + S / 2, cy = y0 + this._vy(i) * S + S / 2, R = S * 0.41;
      g.beginPath(); g.arc(cx, cy + 4, R, 0, Math.PI * 2); g.fillStyle = 'rgba(0,0,0,.35)'; g.fill();
      g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fillStyle = v > 0 ? '#fbf3e0' : '#1c1c1c'; g.fill();
      g.lineWidth = 4; g.strokeStyle = v > 0 ? '#5c4630' : '#e8dcc4'; g.stroke();
      if (v > 0) { g.beginPath(); g.arc(cx, cy, R * 0.7, 0, Math.PI * 2); g.lineWidth = 4; g.strokeStyle = '#9c8358'; g.stroke(); }
      else { g.beginPath(); g.arc(cx, cy, R * 0.55, 0, Math.PI * 2); g.fillStyle = '#383838'; g.fill(); }
      if (Math.abs(v) === 2) {
        g.save(); g.translate(cx - R * 0.6, cy - R * 0.62); g.scale(R * 0.012, R * 0.012); g.fillStyle = v > 0 ? '#8a5a00' : '#f2b632'; g.fill(crown); g.restore();
      }
    }
    const t = this.G ? this.G.taken(YOU) : 0, o = this.G?.over();
    g.fillStyle = '#fbf4e6'; g.font = '600 40px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const name = LEVEL_NAME[this.recipe?.a] || 'Gentle';
    let line = o && o.winner === YOU ? `Checkers · you beat the ${name} computer · ${t} of 12 taken` : `Checkers · ${name} computer · ${t} of 12 taken`;
    if (this.mode) line = `Checkers · ${this.names[0]} and ${this.names[1]}${o && o.winner ? ` · ${this._name(o.winner)} won` : ''}`;
    g.fillText(line, W / 2, H - 40);
    return cv;
  }

  resize() {
    if (!this.G) return;
    const W = Math.max(200, this.host.clientWidth || innerWidth), H = Math.max(200, this.host.clientHeight || innerHeight);
    const scale = Math.min(2, Math.max(1, parseFloat(getComputedStyle(this.host).getPropertyValue('--card-scale')) || 1));
    const small = Math.min(W, H) < 440, pad = small ? 2 : 10, frame = small ? 3 : 8, gap = small ? 6 : 12;
    this._paintSide();                                             // measure the panel with its real words in it
    // below the board (phones, portrait tablets): the panel is as wide as the board
    this.root.classList.remove('ck-land');
    // (on phones the panel keeps the full width even when the board has to shrink, so its words never pile up)
    const sideWidth = n => Math.min(W - 2 * pad, Math.max(8 * n + 2 * frame, 520));
    let below = Math.min(120, Math.floor((W - 2 * pad - 2 * frame) / 8));
    for (let k = 0; k < 6; k++) {
      this.side.style.width = sideWidth(below) + 'px';
      const fit = Math.floor((H - 2 * pad - 2 * frame - this.side.offsetHeight - gap) / 8);
      if (fit >= below) break;
      below = fit;
    }
    // beside the board (landscape screens only)
    const byH = Math.floor((H - 2 * pad - 2 * frame) / 8), room = W - 2 * pad - 2 * frame - gap - 8 * byH;
    const sideW = Math.floor(Math.min(W * 0.45, 440 * scale, Math.max(240, 240 * scale, room)));
    const beside = Math.floor(Math.min(H - 2 * pad - 2 * frame, W - 2 * pad - 2 * frame - sideW - gap) / 8);
    const land = W >= H && beside > below + 2;
    const sq = Math.max(24, Math.min(120, land ? beside : below));
    this.root.classList.toggle('ck-land', land);
    const st = this.root.style;
    st.setProperty('--sq', sq + 'px'); st.setProperty('--frame', frame + 'px'); st.setProperty('--gap', gap + 'px'); st.setProperty('--pad', pad + 'px');
    this.side.style.width = (land ? sideW : sideWidth(sq)) + 'px';
    this.sqPx = sq; this.land = land; this.sideH = this.side.offsetHeight; this.room = { W, H, pad, frame, gap };
  }
  /** The panel's words changed: if it no longer fits, size the board again. */
  _fit() {
    if (!this.room) return;
    const { W, H, pad, frame, gap } = this.room, h = this.side.offsetHeight;
    const need = this.land ? h + 2 * pad : 8 * this.sqPx + 2 * frame + gap + h + 2 * pad;
    if (h > this.sideH + 1 && need > H) this.resize();
    else if (!this.land && W && h < this.sideH - 30) this.resize();
  }

  // ───── drawing ─────
  _myTurn() { return !!this.G && !this.busy && !this.result && !this._done && this.G.turn === this._me(); }
  /** The side this device moves now: you (vs the computer), whoever's turn it is (two here), or your own side (online). */
  _me() { return this.mode === 2 ? this.netSide : this.mode === 1 && this.G ? this.G.turn : YOU; }
  _name(side) { return side > 0 ? this.names[0] : this.names[1]; }
  /** Screen position of a square (the far-away dark player sees the board turned round). */
  _vx(i) { return this.flip ? 7 - COL[i] : COL[i]; }
  _vy(i) { return this.flip ? 7 - ROW[i] : ROW[i]; }
  _vis(cell) { return this.flip ? 63 - cell : cell; }
  /** Put the squares in screen order, with row numbers down the left and letters along the bottom. */
  _arrange() {
    for (let vr = 0; vr < 8; vr++) {
      for (let vc = 0; vc < 8; vc++) this.rows[vr].append(this.cells[this._vis(vr * 8 + vc)]);
      const left = this._vis(vr * 8), bottom = this._vis(56 + vr);
      this.ranks[vr].textContent = String(8 - (left >> 3)); this.cells[left].append(this.ranks[vr]);
      this.files[vr].textContent = LETTERS[bottom & 7];
    }
    for (let vc = 0; vc < 8; vc++) this.cells[this._vis(56 + vc)].append(this.files[vc]);
    this.root.classList.toggle('ck-flip', this.flip);
  }
  /** The words that depend on who is playing. */
  _words() {
    const m = this.mode, me = this._me();
    this.keysEl.textContent = (m === 0 ? 'You play the light pieces and move up the board. '
      : m === 1 ? 'Two players take turns on this device. The light pieces move up the board, the dark pieces move down. '
      : `You play the ${me > 0 ? 'light' : 'dark'} pieces, at the bottom, and move up the board. `) +
      'Arrow keys move between squares. Enter or Space picks up one of your pieces; then Enter or Space on a square moves it there. Escape puts it down. ' +
      (m === 2 ? 'H asks for help.' : m === 1 ? 'H asks for help, U takes back the last move.' : 'H asks for help, U takes back your last move.');
    this.grid.setAttribute('aria-label', this.flip ? 'Checkers board. Row 1 is at the top, row 8 at the bottom.' : 'Checkers board. Row 8 is at the top, row 1 at the bottom.');
    const [yt, ct] = this.scoreT, [ym, cm] = this.scoreM;
    const opp = m === 2 ? -me : CPU;
    yt.textContent = m === 1 ? `${this.names[0]} took ` : 'You took ';
    ct.textContent = m === 1 ? `${this.names[1]} took ` : m === 2 ? `${this._name(opp)} took ` : 'Computer took ';
    ym.className = 'ck-mini ' + (m === 2 && me < 0 ? 'ck-mini-you' : 'ck-mini-cpu');   // the colour of the pieces taken
    cm.className = 'ck-mini ' + (m === 2 && me < 0 ? 'ck-mini-cpu' : 'ck-mini-you');
    this.againBtn.textContent = m ? 'Play again' : 'Try again';
    this.backBtn.textContent = m === 2 ? 'Back to the games' : 'Undo last moves';
  }
  _mover(i) { return (i % 2 === 0) === !!this.recipe.y ? YOU : CPU; }
  _pos() { return `${this.ver}|${this.partial ? this.partial.join(',') : ''}`; }
  _lastCpuMove() { const H = this.G.hist, i = H.length - 1; return i >= 0 && this._mover(i) === CPU ? H[i] : null; }
  _startFocus() {
    if (this.G && this.G.turn === this._me()) { const ms = this.G.moves(); if (ms.length) return this._vis(Math.min(...ms.map(m => this._vis(cellOf(m.p[0]))))); }
    return this._vis(56);
  }
  /** The board as you see it: a jump still under way is shown half done. */
  _view() {
    const b = Int8Array.from(this.G.b), P = this.partial;
    if (P) { const v = b[P[0]]; b[P[0]] = 0; for (let i = 1; i < P.length; i++) b[between(P[i - 1], P[i])] = 0; b[P[P.length - 1]] = v; }
    return b;
  }
  _moverSq() { return this.partial ? this.partial[this.partial.length - 1] : this.sel; }
  _targets() {
    const s = new Set(); if (!this._myTurn()) return s;
    const pre = this.partial || (this.sel >= 0 ? [this.sel] : null); if (!pre) return s;
    for (const m of this.G.moves()) if (m.p.length > pre.length && isPrefix(pre, m.p)) s.add(m.p[pre.length]);
    return s;
  }
  _render() {
    if (!this.G) return;
    const view = this._view(), tg = this._targets(), mover = this._moverSq(), mine = this._myTurn(), me = this._me(), M = this.mode;
    const opp = M === 1 ? this._name(-me) : M === 2 ? this._name(-me) : '', colour = v => (v > 0 ? 'light ' : 'dark ');
    const legal = mine && !this.partial ? this.G.moves() : [];
    const can = new Set(legal.map(m => m.p[0])), jumpers = new Set(legal.filter(m => m.x.length).map(m => m.p[0]));
    const L = this.lastCpu, lastFrom = L ? L.p[0] : -1, lastTo = L ? L.p[L.p.length - 1] : -1;
    const hintSq = this.hint && this.hint.key === this._pos() ? this.hint.show : -1;
    for (let cell = 0; cell < 64; cell++) {
      const el = this.cells[cell], sq = SQ[cell];
      el.tabIndex = cell === this.focus ? 0 : -1;
      let label;
      if (sq < 0) label = `${LETTERS[cell & 7]}${8 - (cell >> 3)}, light square, not used`;
      else {
        const v = view[sq], p = this.pieces[cell], t = tg.has(sq), name = sqName(sq);
        p.classList.toggle('ck-has', v !== 0); p.classList.toggle('ck-you', v > 0); p.classList.toggle('ck-cpu', v < 0);
        p.classList.toggle('ck-king', v === 2 || v === -2);
        el.classList.toggle('ck-sel', sq === mover && v * me > 0); el.classList.toggle('ck-target', t); el.classList.toggle('ck-hint', sq === hintSq);
        el.classList.toggle('ck-from', sq === lastFrom && v === 0); el.classList.toggle('ck-to', sq === lastTo && v * me < 0);
        if (v === 0) {
          const jump = t && Math.abs(ROW[sq] - ROW[mover]) === 2;
          label = `${name}, empty${t ? (jump ? ', you can jump here' : ', you can move here') : ''}${sq === hintSq ? ', Help suggests going here' : ''}${sq === lastFrom ? (M ? `, ${opp} moved from here` : ', the computer moved from here') : ''}`;
        } else if (v * me > 0) {
          label = `${name}, your ${M ? colour(v) : ''}${v === 2 * me ? 'king' : 'piece'}${sq === mover ? ', picked up' : jumpers.has(sq) ? ', can jump' : can.has(sq) ? ', can move' : ''}${sq === hintSq ? ', Help suggests this piece' : ''}`;
        } else label = `${name}, ${M ? `${opp}’s ${colour(v)}` : 'computer\'s '}${Math.abs(v) === 2 ? 'king' : 'piece'}${sq === lastTo ? ', just moved here' : ''}`;
      }
      if (this.labels[cell] !== label) { this.labels[cell] = label; el.setAttribute('aria-label', label); }
    }
    this.root.classList.toggle('ck-busy', this.busy);
    this._paintSide(legal);
    this._fit();
  }
  _paintSide(legal = this._myTurn() && !this.partial ? this.G.moves() : []) {
    const G = this.G;
    if (this.mode) { this._paintSide2(legal); return; }
    this.youN.textContent = String(G.taken(YOU)); this.cpuN.textContent = String(G.taken(CPU));
    let s = '';
    if (this._done) s = 'You won! Well played.';
    else if (this.result) s = '';
    else if (G.turn === CPU) s = this.busy ? 'The computer is thinking…' : '';
    else if (this.busy) s = 'Moving…';
    else if (this.partial) s = 'Keep jumping: tap the next dot.';
    else if (this.sel >= 0) s = 'Now tap a dot to move there.';
    else if (legal.length && legal[0].x.length) s = G.forced ? 'Your turn. You must jump!' : 'Your turn. You can take a piece!';
    else s = 'Your turn: tap a light piece.';
    if (this.statusEl.textContent !== s) this.statusEl.textContent = s;
    const L = this.lastCpu && !this.result ? this.lastCpu : null;
    const last = L ? `Computer moved ${sqName(L.p[0])} to ${sqName(L.p[L.p.length - 1])}${L.x.length ? ` and took ${L.x.length === 1 ? 'your piece' : `${L.x.length} of your pieces`}` : ''}${L.k ? ', and was crowned' : ''}.` : '';
    if (this.lastEl.textContent !== last) this.lastEl.textContent = last;
    this.statusEl.hidden = this.lastEl.hidden = !!this.result;
    if (this.result) {
      const t = this.result.winner === CPU ? 'The computer won this time — have another go?' : 'A draw: 40 moves each with nothing taken or crowned. Have another go?';
      if (this.endTitle.textContent !== t) this.endTitle.textContent = t;
    }
    this.end.hidden = !this.result;
  }
  /** Two players: whose turn (by name and colour), the other player's last move, and a kind end panel. */
  _paintSide2(legal) {
    const G = this.G, me = this._me(), M = this.mode, net = M === 2 ? this.net?.view() || { here: false, left: true } : null;
    const set = (el, t) => { if (el.textContent !== t) el.textContent = t; };
    if (M === 1) { this.youN.textContent = String(G.taken(YOU)); this.cpuN.textContent = String(G.taken(CPU)); }
    else { this.youN.textContent = String(G.taken(me)); this.cpuN.textContent = String(G.taken(-me)); }
    const turn = G.turn, opp = this._name(-me);
    let s = '';
    if (this.result) s = '';
    else if (turn !== me) s = this.busy ? `${opp} is moving…` : net && !net.here ? `${opp}’s turn.` : `${opp}’s turn — waiting for them to move.`;
    else if (this.busy) s = 'Moving…';
    else if (this.partial) s = 'Keep jumping: tap the next dot.';
    else if (this.sel >= 0) s = 'Now tap a dot to move there.';
    else s = `Your turn, ${this._name(turn)} — you’re the ${turn > 0 ? 'light' : 'dark'} pieces.${legal.length && legal[0].x.length ? (G.forced ? ' You must jump!' : ' You can take a piece!') : ''}`;
    set(this.statusEl, s);
    this.statusEl.classList.toggle('ck-turn-light', !this.result && turn > 0); this.statusEl.classList.toggle('ck-turn-dark', !this.result && turn < 0);
    const L = this.lastCpu && !this.result ? this.lastCpu : null;
    set(this.lastEl, L ? this._cpuWords(L, true) : '');
    this.statusEl.hidden = this.lastEl.hidden = !!this.result;
    // online: the other player's connection, and "play again"
    let n = '';
    if (net && !net.left && !net.here) n = `${opp} has lost connection. Waiting for them to come back — no hurry.`;
    set(this.netEl, n); this.netEl.hidden = !n;
    if (this.result) {
      const o = this.result, won = M === 1 ? o.winner !== 0 : o.winner === me;
      let t;
      const gone = !!net && net.left;                                 // the other player has left: no "play again"
      if (o.why === 'left') t = `${opp} has left the game.`;
      else if (o.why === 'draw') t = gone ? `A draw. ${opp} has left the game.` : 'A draw: 40 moves each with nothing taken or crowned. Play again?';
      else if (M === 1) t = `${this._name(o.winner)} won — well played, both of you! Play again?`;
      else if (won) t = gone ? `You won! Well played, ${this._name(me)}. ${opp} has left the game.` : `You won! Well played, ${this._name(me)}. Play again with ${opp}?`;
      else t = gone ? `Well played! ${opp} won this one, and has left the game.` : `Well played! ${opp} won this one — play again?`;
      if (net && !net.left && o.why !== 'left') {
        if (net.meAgain) t += ` Waiting for ${opp} to say yes…`;
        else if (net.oppAgain) t += ` ${opp} would like to play again!`;
      }
      set(this.endTitle, t);
      this.againBtn.hidden = !!net && (net.left || net.meAgain || o.why === 'left');
      set(this.againBtn, net && net.oppAgain ? 'Yes, play again' : 'Play again');
      this.backBtn.hidden = M !== 2 || !this.hooks.goHome;
    }
    this.end.hidden = !this.result;
  }
  _say(t) {
    if (this.hooks.announce) { this.hooks.announce(t); return; }
    const r = this.live; r.textContent = ''; this._later(() => { r.textContent = t; }, 50);
  }
  _progress() { const p = this.progress(); this.hooks.onProgress?.(p.done, p.total); }
  _later(fn, ms) { const t = setTimeout(() => { this.timers.delete(t); fn(); }, ms); this.timers.add(t); return t; }
  _sleep(ms) { return new Promise(res => this._later(res, ms)); }
  /** Stop anything in flight: the computer's thinking, animations, waits. */
  _cancel() {
    this.req++; for (const t of this.timers) clearTimeout(t); this.timers.clear();
    this.busy = false; this.helping = false; this._clearFly();
  }
  _clearFly() {
    this.fly.replaceChildren();
    for (const p of this.pieces) if (p) p.classList.remove('ck-lift', 'ck-gone');
  }
  _ghost(v) {
    const g = document.createElement('div'); g.className = 'ck-ghost';
    const p = this._piece(); p.classList.add('ck-has', v > 0 ? 'ck-you' : 'ck-cpu'); if (Math.abs(v) === 2) p.classList.add('ck-king');
    g.append(p); this.fly.append(g); return g;
  }
  /** Slide a piece along its path, taking jumped pieces away as it goes (skipped with reduced motion). */
  async _animate(path, v, per) {
    if (reducedMotion() || path.length < 2) return;
    const S = this.sqPx, g = this._ghost(v), at = i => `translate(${this._vx(i) * S}px,${this._vy(i) * S}px)`;
    g.style.transform = at(path[0]);
    this.pieces[cellOf(path[0])].classList.add('ck-lift');
    const id = this.req;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], c = path[i];
      g.style.transform = at(c);
      const anim = typeof g.animate === 'function' ? g.animate([{ transform: at(a) }, { transform: at(c) }], { duration: per, easing: 'ease-in-out' }) : null;
      if (anim) await anim.finished.catch(() => {}); else await this._sleep(per);
      if (id !== this.req) return;
      if (Math.abs(ROW[a] - ROW[c]) === 2) this.pieces[cellOf(between(a, c))].classList.add('ck-gone');
    }
  }

  // ───── words ─────
  _cpuWords(m, short = false) {
    const to = m.p.slice(1).map(sqName).join(' to '), n = m.x.length;
    const who = this.mode ? this._name(Math.sign(m.v)) : 'Computer';
    let t = `${who} moved from ${sqName(m.p[0])} to ${short ? sqName(m.p[m.p.length - 1]) : to}${n ? ` and took ${n === 1 ? 'your piece' : `${n} of your pieces`}` : ''}.`;
    if (m.k) t += this.mode ? ` ${who}’s piece was crowned king.` : ' It was crowned king.';
    return t;
  }
  _turnWords() {
    const ms = this.G.moves(), jump = ms.length && ms[0].x.length;
    if (this.mode) {
      const me = this._me(), turn = this.G.turn;
      if (turn !== me) return `Now it’s ${this._name(turn)}’s turn.`;
      return `Your turn, ${this._name(turn)} — you’re the ${turn > 0 ? 'light' : 'dark'} pieces.${jump ? (this.G.forced ? ' You must jump.' : ' You can take a piece.') : ''}`;
    }
    if (jump) return this.G.forced ? 'Your turn. You must jump.' : 'Your turn. You can take a piece.';
    return 'Your turn.';
  }

  // ───── playing ─────
  /** Tap, click or Enter on a square. */
  _activate(cell, how) {
    if (!this.G) return;
    const sq = SQ[cell];
    if (this.mode && this.result) { this._say(`${this.labels[cell] || ''}. ${this.endTitle.textContent}`); return; }
    if (this._done) { this._say('You won this game. Well done!'); return; }
    if (this.result) { this._say(this.labels[cell] || ''); return; }
    const me = this._me(), opp = this._name(-me);
    if (this.mode === 2 && this.G.turn !== me) { this._say(this.busy ? `${opp} is moving.` : `It’s ${opp}’s turn. You’ll hear when they have moved.`); return; }
    if (this.busy) { this._say(this.G.turn === CPU && !this.mode ? 'The computer is moving. Your turn is next.' : 'One moment.'); return; }
    if (sq < 0) { if (how !== 'key') this._say('Pieces only go on the dark squares.'); else this._say(this.labels[cell]); return; }
    if (this._targets().has(sq)) { this._step(sq, how); return; }
    const v = this._view()[sq];
    if (this.partial) {
      this._say(sq === this._moverSq() ? 'This piece must keep jumping: choose one of the dots.' : 'Your piece must keep jumping. Choose one of the dots, or press Undo to take the jump back.');
      return;
    }
    if (v * me > 0) {
      if (this.sel === sq) { this.sel = -1; this._render(); this._say('Put down.'); return; }
      const legal = this.G.moves(), mine = legal.filter(m => m.p[0] === sq);
      if (!mine.length) {
        const jumpers = [...new Set(legal.filter(m => m.x.length).map(m => sqName(m.p[0])))];
        this._wiggle(cell);
        this._say(this.G.forced && jumpers.length ? `You must jump when you can. Try the piece on ${listWords(jumpers)}.` : 'That piece can’t move just now. Try another one.');
        return;
      }
      this.sel = sq; this._render();
      const goes = [...new Set(mine.map(m => sqName(m.p[1])))];
      this._say(`Piece on ${sqName(sq)} picked up. It can go to ${listWords(goes)}.`);
      return;
    }
    if (this.sel >= 0) { this.sel = -1; this._render(); }
    const yours = me > 0 ? 'light' : 'dark';
    if (this.mode) this._say(v ? `That’s one of ${opp}’s pieces. Tap one of your ${yours} pieces.` : how === 'key' ? `${this.labels[cell]}. Pick up one of your pieces first.` : `Tap one of your ${yours} pieces first.`);
    else this._say(v < 0 ? 'That’s one of the computer’s pieces. Tap one of your light pieces.' : how === 'key' ? `${this.labels[cell]}. Pick up one of your pieces first.` : 'Tap one of your light pieces first.');
  }
  _wiggle(cell) {
    const p = this.pieces[cell]; if (!p || reducedMotion()) return;
    p.classList.remove('ck-wiggle'); void p.offsetWidth; p.classList.add('ck-wiggle');
    this._later(() => p.classList.remove('ck-wiggle'), 500);
  }
  /** One hop of your move: a simple move, or one jump of a chain. */
  async _step(sq, how) {
    const pre = this.partial ? this.partial.slice() : [this.sel], P = [...pre, sq];
    const cands = this.G.moves().filter(m => isPrefix(P, m.p)); if (!cands.length) return false;
    const full = cands.find(m => m.p.length === P.length), from = pre[pre.length - 1];
    if (how !== 'drag') {
      const id = ++this.req; this.busy = true; this._render();
      await this._animate([from, sq], this._view()[from], 170);
      if (id !== this.req) return false;
      this._clearFly(); this.busy = false;
    }
    this._moveFocus(cellOf(sq));
    if (full) { this._commit(full, how); return true; }
    this.partial = P; this.sel = -1; this.ver++; this._render();
    const next = [...this._targets()].map(sqName);
    this._say(`Jumped to ${sqName(sq)} and took a piece. Keep jumping: next to ${listWords(next)}.`);
    return true;
  }
  _moveFocus(cell) {
    this.focus = cell;
    if (this.root.contains(document.activeElement) && document.activeElement !== this.cells[cell]) this.cells[cell].focus({ preventScroll: true });
  }
  /** Play the rest of a whole move (Help's second press). */
  async _playPath(path) {
    if (!this.partial) this.sel = path[0];
    for (let i = this.partial ? this.partial.length : 1; i < path.length; i++) {
      if (!this._myTurn() || !(await this._step(path[i], 'help'))) return;
    }
  }
  _commit(m, how) {
    if (this.mode) { this._commit2(m, how); return; }
    this.G.play(m.p); this.sel = -1; this.partial = null; this.hint = null; this.lastCpu = null; this.ver++;
    this._render(); this._progress(); this.hooks.onChange?.();
    const o = this.G.over(), n = m.x.length;
    let t = `${how === 'help' ? 'Help moved your piece' : 'You moved'} from ${sqName(m.p[0])} to ${sqName(m.p[m.p.length - 1])}`;
    t += n ? ` and took ${n === 1 ? 'a piece' : `${n} pieces`}. You have taken ${this.G.taken(YOU)} of 12.` : '.';
    if (m.k) t += ' Your piece is crowned king!';
    if (n && !(o && o.winner === YOU)) this.hooks.onPlace?.(false);
    if (o) { this._end(o, t); return; }
    this._say(t);
    this._cpuTurn();
  }
  /** Two players: play the move, tell the other device (online), and hand the turn over. */
  _commit2(m, how) {
    const who = this._name(Math.sign(m.v));
    this.G.play(m.p); this.sel = -1; this.partial = null; this.hint = null; this.ver++;
    if (this.mode === 2 && this.net && !this.net.local(m.p)) return;    // out of step: the link sends the whole game back (netSync)
    this.lastCpu = this._lastCpuMove();
    this.focus = this.mode === 1 ? this._startFocus() : this.focus;
    this._render(); this._progress(); this.hooks.onChange?.();
    if (this.mode === 1 && this.root.contains(document.activeElement)) this.cells[this.focus].focus({ preventScroll: true });
    const o = this.G.over(), n = m.x.length;
    let t = `${how === 'help' ? 'Help moved your piece' : this.mode === 1 ? `${who} moved` : 'You moved'} from ${sqName(m.p[0])} to ${sqName(m.p[m.p.length - 1])}`;
    t += n ? ` and took ${n === 1 ? 'a piece' : `${n} pieces`}.` : '.';
    if (m.k) t += this.mode === 1 ? ` ${who}’s piece is crowned king!` : ' Your piece is crowned king!';
    if (n && !o) this.hooks.onPlace?.(false);
    if (o) { this._end(o, t); return; }
    this._say(`${t} ${this._turnWords()}`);
  }
  async _cpuTurn(first = false) {
    const id = ++this.req, G = this.G; this.busy = true; this._render();
    const t0 = now();
    let res = await this.brain.ask({ b: Array.from(G.b), side: CPU, quiet: G.quiet, forced: G.forced, level: this.recipe.a, seed: this.recipe.s });
    if (id !== this.req) return;
    let move = res && okPath(res.path) ? G.moves().find(m => samePath(m.p, res.path)) : null, where = 'worker';
    if (!move) { const r = think(G.b, CPU, G.quiet, G.forced, this.recipe.a, this.recipe.s, 120); move = r.move; res = { info: r.info }; where = 'main'; }
    if (!move) { this.busy = false; this._render(); return; }
    if (res.info) this.thinkLog.push({ ms: res.info.ms, nodes: res.info.nodes, depth: res.info.depth, where });
    const wait = (first ? 1300 : 550) - (now() - t0);
    if (wait > 0) { await this._sleep(wait); if (id !== this.req) return; }
    await this._animate(move.p, move.v, 360);
    if (id !== this.req) return;
    this._clearFly();
    G.play(move.p); this.lastCpu = move; this.busy = false; this.hint = null; this.ver++;
    this._render(); this._progress(); this.hooks.onChange?.();
    const o = G.over(), words = this._cpuWords(move);
    if (o) { this._end(o, words); return; }
    this._say(`${words} ${this._turnWords()}`);
  }
  _end(o, before = '') {
    if (this.mode) {
      const hadFocus = this.root.contains(document.activeElement), won = this.mode === 1 ? o.winner !== 0 : o.winner === this._me();
      this.result = o; this.sel = -1; this.partial = null; this._render(); this.resize();
      this._say(`${before} ${this.endTitle.textContent}`.trim());
      if (hadFocus && !this.againBtn.hidden) this.againBtn.focus({ preventScroll: true });
      if (won) {
        this._done = true; this.hooks.onPlace?.(true);
        if (!this._completed) { this._completed = true; this.hooks.onComplete?.(); }
      }
      return;
    }
    if (o.winner === YOU) {
      this._done = true; this._render();
      this._say(`${before} You won! You took ${this.G.taken(YOU)} of the computer’s pieces.`.trim());
      this.hooks.onPlace?.(true);
      if (!this._completed) { this._completed = true; this.hooks.onComplete?.(); }
      return;
    }
    const hadFocus = this.root.contains(document.activeElement);
    this.result = o; this._render(); this.resize();
    this._say(`${before} ${this.endTitle.textContent} Try again starts a new game. Undo last moves takes back your last move.`.trim());
    if (hadFocus) this.againBtn.focus({ preventScroll: true });
  }

  // ───── input ─────
  _cellAt(x, y) {
    const r = this.grid.getBoundingClientRect(), S = r.width / 8;
    const c = Math.floor((x - r.left) / S), row = Math.floor((y - r.top) / S);
    return c >= 0 && c < 8 && row >= 0 && row < 8 ? this._vis(row * 8 + c) : -1;
  }
  _bind() {
    const grid = this.grid, root = this.root;
    let press = null, suppress = 0;
    const cellOfEvent = e => { const c = e.target.closest?.('.ck-sq'); return c && grid.contains(c) ? +c.dataset.cell : -1; };
    const down = e => {
      if (e.button > 0 || !this.G) return;
      const cell = cellOfEvent(e); if (cell < 0) return;
      this.hooks.onTouch?.();
      const sq = SQ[cell], v = sq >= 0 ? this._view()[sq] : 0;
      const canDrag = this._myTurn() && v * this._me() > 0 && (this.partial ? sq === this._moverSq() : this.G.moves().some(m => m.p[0] === sq));
      press = { id: e.pointerId, cell, sq, x: e.clientX, y: e.clientY, drag: false, canDrag, ghost: null };
      try { grid.setPointerCapture(e.pointerId); } catch (_) { /* fine without */ }
    };
    const move = e => {
      const P = press; if (!P || e.pointerId !== P.id || !P.canDrag) return;
      if (!P.drag) {
        if (Math.hypot(e.clientX - P.x, e.clientY - P.y) <= 16) return;
        if (!this._myTurn()) return;
        P.drag = true;
        if (!this.partial && this.sel !== P.sq) { this.sel = P.sq; this._render(); }
        P.ghost = this._ghost(this._view()[P.sq]); P.ghost.classList.add('ck-drag');
        this.pieces[P.cell].classList.add('ck-lift');
      }
      const r = grid.getBoundingClientRect(), S = r.width / 8;
      P.ghost.style.transform = `translate(${e.clientX - r.left - S / 2}px,${e.clientY - r.top - S / 2}px)`;
    };
    const up = e => {
      const P = press; if (!P || e.pointerId !== P.id) return;
      press = null; suppress = performance.now();
      if (P.drag) {
        this._clearFly();
        const cell = this._cellAt(e.clientX, e.clientY), sq = cell >= 0 ? SQ[cell] : -1;
        if (sq >= 0 && this._targets().has(sq)) this._step(sq, 'drag');
        else { this._render(); if (cell >= 0 && cell !== P.cell) this._say('That isn’t a place this piece can go. Try one of the dots.'); }
        return;
      }
      if (Math.hypot(e.clientX - P.x, e.clientY - P.y) > 16) return;            // a slide, not a tap
      this._moveFocusTap(P.cell); this._activate(P.cell, 'tap');
    };
    const cancel = e => { if (press && e.pointerId === press.id) { const P = press; press = null; if (P.drag) { this._clearFly(); this._render(); } } };
    // clicks that don't come from a pointer (screen reader double-tap, switch access)
    const click = e => { if (performance.now() - suppress < 600) return; const cell = cellOfEvent(e); if (cell >= 0) { this._moveFocusTap(cell); this._activate(cell, 'click'); } };
    const key = e => this._onKey(e);
    const focusin = e => { const c = e.target.closest?.('.ck-sq'); if (c && grid.contains(c) && +c.dataset.cell !== this.focus) { this.focus = +c.dataset.cell; this._render(); } };
    const again = () => this.restart(), back = () => { if (this.mode === 2) this.hooks.goHome?.(); else this.undo(); };
    grid.addEventListener('pointerdown', down); grid.addEventListener('pointermove', move); grid.addEventListener('pointerup', up);
    grid.addEventListener('pointercancel', cancel); grid.addEventListener('click', click); grid.addEventListener('focusin', focusin);
    root.addEventListener('keydown', key); this.againBtn.addEventListener('click', again); this.backBtn.addEventListener('click', back);
    this._unbind = () => {
      grid.removeEventListener('pointerdown', down); grid.removeEventListener('pointermove', move); grid.removeEventListener('pointerup', up);
      grid.removeEventListener('pointercancel', cancel); grid.removeEventListener('click', click); grid.removeEventListener('focusin', focusin);
      root.removeEventListener('keydown', key); this.againBtn.removeEventListener('click', again); this.backBtn.removeEventListener('click', back);
    };
  }
  _moveFocusTap(cell) { this.focus = cell; this.cells[cell].focus({ preventScroll: true }); }
  _onKey(e) {
    if (!this.G || e.altKey || e.ctrlKey || e.metaKey) return;
    const k = e.key, onCell = !!e.target.closest?.('.ck-sq');
    if (k === 'h' || k === 'H') { e.preventDefault(); this.help(); return; }
    if (k === 'u' || k === 'U') { e.preventDefault(); this.undo?.(); return; }
    if (!onCell) return;
    // arrows follow the screen (the board may be turned round); f is the focused square's screen position
    const f = this._vis(this.focus), r = f >> 3, c = f & 7;
    const go = v => { e.preventDefault(); const n = this._vis(v); if (v !== f) { this.focus = n; this._render(); this.cells[n].focus({ preventScroll: true }); } };
    switch (k) {
      case 'ArrowUp': go(r > 0 ? f - 8 : f); return;
      case 'ArrowDown': go(r < 7 ? f + 8 : f); return;
      case 'ArrowLeft': go(c > 0 ? f - 1 : f); return;
      case 'ArrowRight': go(c < 7 ? f + 1 : f); return;
      case 'Home': go(f - c); return;
      case 'End': go(f - c + 7); return;
      case 'PageUp': go(c); return;
      case 'PageDown': go(56 + c); return;
      case 'Enter': case ' ': case 'Spacebar': e.preventDefault(); this._activate(this.focus, 'key'); return;
      case 'Escape':
        if (this.sel >= 0 && !this.partial) { e.preventDefault(); this.sel = -1; this._render(); this._say('Put down.'); }
        return;
      default:
    }
  }
}

// ───────────────────────────── the plug-in ─────────────────────────────
const checkers = {
  id: 'checkers', name: 'Checkers', emoji: '🔴',
  blurb: 'The classic board game against a gentle computer — tap a piece, then tap where it goes',
  usesPicture: false, zoomable: false, noun: 'game of checkers', unit: 'pieces',
  tip: 'You are the light pieces. Tap one and big dots show where it can go, then tap a dot. Jump over the computer’s dark pieces to take them, and reach the far side to be crowned king. 💡 Help shows a good move, and ↩️ Undo takes a move back.',
  keys: 'Arrow keys move around the board, Enter picks up a piece and moves it, Escape puts it down, H for help, U to undo.',
  css: 'css/checkers.css',
  options: [
    { key: 'who', label: 'Who are you playing?', choices: [[0, 'The computer'], [1, 'Someone next to me (take turns on this device)'], [2, 'A family member far away (on their own phone or tablet)']], default: 0 },
    { key: 'level', label: 'Computer', choices: [[0, 'Gentle — often misses things (good for beginners)'], [1, 'Fair — thinks a little ahead'], [2, 'Sharp — a real game']], default: 0 },
    { key: 'jumps', label: 'Must jump when you can', choices: [[0, 'Off (gentle)'], [1, 'On (standard rules)']], default: 0 },
    { key: 'first', label: 'Who starts', choices: [[1, 'You'], [0, 'The computer']], default: 1 },
  ],
  newRecipe(seed, opts = {}) {
    const a = [0, 1, 2].includes(opts.level) ? opts.level : 0;
    const j = opts.jumps === 0 || opts.jumps === 1 ? opts.jumps : a === 0 ? 0 : 1;
    const r = { g: 'checkers', s: (Number(seed) >>> 0) & 0x7fffffff, a, j, y: opts.first === 0 ? 0 : 1 };
    if (opts.who === 1 || opts.who === 2) { r.o = opts.who; r.u = PLAYERS.slice(); }       // the names come from setup()
    return r;
  },
  normalize: clean,
  title(r) { return r?.o ? `Checkers · ${r.u?.[0] || PLAYERS[0]} and ${r.u?.[1] || PLAYERS[1]}` : `Checkers · ${LEVEL_NAME[r?.a] || 'Gentle'} computer`; },
  progressLabel(done, total) { return `${done} of ${total} pieces taken`; },
  describe(r) {
    const starts = r?.o ? `${(r.y === 0 ? r.u?.[1] : r.u?.[0]) || 'light'} starts` : r?.y === 0 ? 'the computer starts' : 'you start';
    return `${r?.o === 2 ? 'played over the internet · ' : r?.o ? 'taking turns on one device · ' : ''}${r?.j ? 'must jump when you can' : 'jumping is optional'} · ${starts}`;   // the title already names the computer
  },
  finishText(r, seconds, stats = {}) {
    const mins = Math.max(1, Math.round((seconds || 0) / 60)), moves = stats.moves, h = stats.hints;
    const tail = `${moves ? ` in ${moves} moves` : ''} and ${mins} minute${mins === 1 ? '' : 's'}${h ? ` (with ${plural(h, 'hint')})` : ''}!`;
    if (r?.o && stats.opp) return `You beat ${cleanPlayer(stats.opp, 'your partner')}${tail}`;
    if (r?.o) return `${cleanPlayer(stats.winner, 'The winner')} won${tail}`;
    return `You beat the ${LEVEL_NAME[r?.a] || 'Gentle'} computer${tail}`;
  },
  /** The shell: a two-player game first sets up its players (names, or a room for someone far away). */
  setup(recipe, ui) {
    if (!recipe || !recipe.o) return false;
    import('../checkers-net.js').then(m => m.setup(recipe, ui)).catch(() => ui.toast?.('Sorry — that couldn’t start just now.'));
    return true;
  },
  /** The shell: online games aren't kept in "Keep going" (the game lives between two devices). */
  noSave(r) { return r?.o === 2; },
  /** The shell: two-player games aren't sent as links (Share is hidden for them). */
  shareable(r) { return !r?.o; },
  /** The shell's "Another game" after a game against the computer stays against the computer. */
  againOpts(r) { return r?.o ? null : { who: 0 }; },
  /** js/checkers-net.js: the online link for the next game the shell starts (null when there is none). */
  attach(link) { netLink = link || null; },
  create(host, hooks) { return new Checkers(host, hooks); },
  // internals, exported for tests only (and for js/checkers-net.js, which checks moves with the same rules)
  _internal: { ROW, COL, SQ, sqName, cellOf, startBoard, gen, make, unmake, Game, think, evaluate, posSeed, rng, clean, fromState, answer, YOU, CPU, DRAW_PLIES, LEVELS, okPath, samePath, cleanPlayer, link: () => netLink },
};
export default checkers;
