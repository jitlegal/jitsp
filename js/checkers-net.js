// Checkers for two. "Someone next to me": ask the two names, then the shell plays it on this device.
// "A family member far away": a room like quiz night's (js/net.js: code, link, QR, sealed frames), for exactly two.
//
// The host keeps the game: the rules (must jump), who starts, and the list of moves. Each device runs the same rules
// engine (js/games/checkers.js) and plays every move it receives through it first: a move that isn't legal, isn't
// that player's turn, or isn't the next one is refused, and the other device is sent the whole game again.
// Messages (all small JSON, every field checked; names are shown with textContent only, cleaned with cleanName):
//   guest → host  ck-hi {r?, m?}      here I am (again): r = round, m = my moves (a move made while the host was away)
//                 ck-accept {} · ck-no {}       yes / no thanks to the offer
//                 ck-move {r, n, p}  move number n of round r: p = the squares visited, start first (a jump lists every landing)
//                 ck-again {r} · ck-sync {} · ck-bye {}
//   host → guest  ck-offer {j, y}    the rules, before the guest says yes (y: 1 = the host starts)
//                 ck-state {r, j, y, s, m}   the whole game (after yes, after a reconnect, a new round, or a refused move)
//                 ck-move {r, n, p} · ck-again {r} · ck-full {} · ck-bye {}
// The host plays the light pieces and the guest the dark ones; "Play again" swaps who starts.
// A reload on either side picks the game up again (sessionStorage, as quiz night does). No timers anywhere.
import { createRoom, joinRoom, pairingUI, cleanName, newPid, normalizeCode, FAIL_TEXT } from './net.js';
import { publicBase } from './share.js';
import checkers from './games/checkers.js';

const { Game, fromState, okPath, samePath } = checkers._internal;
const transport = () => ({ loop: 'loop', trystero: 'trystero', peerjs: 'peerjs' })[new URLSearchParams(location.search).get('net')] || 'auto';   // ?net= forces one route (loop = local tests only)
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const bit = v => v === 0 || v === 1;
const MAX_MOVES = 600;
/** Moves from another device: the shape only here; the rules check every one (replay). */
const okMoves = m => Array.isArray(m) && m.length <= MAX_MOVES && m.every(p => okPath(p) && p.length >= 2);
const replay = (m, j, y) => okMoves(m) ? fromState({ v: 1, m }, { j, y }) : null;
const PID = /^[A-Za-z0-9_-]{8,32}$/;

// ---------- sessions: a reload (or a phone that locks and wakes) picks the game back up ----------
const HOST_KEY = 'fp-ck-host', GUEST_KEY = 'fp-ck-guest';
const load = k => { try{ const v = JSON.parse(sessionStorage.getItem(k) || 'null'); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; }catch(_){ return null; } };
const save = (k, v) => { try{ sessionStorage.setItem(k, JSON.stringify(v)); }catch(_){} };
const drop = k => { try{ sessionStorage.removeItem(k); }catch(_){} };
const onHide = fn => { const f = () => fn(); addEventListener('pagehide', f); return () => removeEventListener('pagehide', f); };
addEventListener('pageshow', e => { if(e.persisted && (load(HOST_KEY) || load(GUEST_KEY))) location.reload(); });   // back/forward cache: reconnect fresh
/** Leave the "play together" screen, then (once the browser has gone back) do the next thing. */
const exitThen = (ui, fn) => { const back = !!history.state?.play; ui.onExit(); if(back) addEventListener('popstate', () => setTimeout(fn, 0), { once: true }); else fn(); };

const rulesWords = j => j ? 'You must jump when you can (the standard rules).' : 'Jumping is optional (the gentle rules).';
const recipeOf = (st, light, dark) => ({ g: 'checkers', s: st.s, a: 0, j: st.j, y: st.y, o: 2, u: [light, dark] });

/** From the Checkers options: set up the players, then start. Returns nothing (the shell has already let go). */
export function setup(recipe, ui){
  if(recipe.o === 1) return setupHere(recipe, ui);
  if(recipe.o === 2) return setupFar(recipe, ui);
}

// ---------- someone next to me: two names, one device ----------
function setupHere(recipe, ui){
  const { h, dialog, closeDialog, settings } = ui;
  const light = h('input', { type:'text', maxLength: 24, value: settings.get().name || '', placeholder:'e.g. Grandma Jo', autocomplete:'off' });
  const dark = h('input', { type:'text', maxLength: 24, value: '', placeholder:'e.g. Sam', autocomplete:'off' });
  const first = h('fieldset', { class:'opt-group' }, h('legend', {}, 'Who starts'), h('div', { class:'stack' },
    [[1, 'The light pieces'], [0, 'The dark pieces']].map(([v, label]) =>
      h('label', { class:'choice' }, h('input', { type:'radio', name:'ckw-first', value: String(v), checked: v === recipe.y }), h('span', {}, label)))));
  dialog(h('h2', {}, '👥 Two players, one device'),
    h('p', { class:'muted' }, 'Take turns on this phone or tablet. The board always says whose turn it is.'),
    h('label', { class:'field' }, 'Who plays the light pieces (at the bottom)?', light),
    h('label', { class:'field' }, 'Who plays the dark pieces (at the top)?', dark),
    first,
    h('div', { class:'sticky-go' }, h('button', { class:'primary', onclick: () => {
      const y = document.querySelector('#dlgBody input[name="ckw-first"]:checked')?.value === '0' ? 0 : 1;
      const u = [cleanName(light.value || 'Player 1'), cleanName(dark.value || 'Player 2')];
      if(u[0] === u[1]) u[1] += ' 2';
      if(light.value.trim()) settings.set({ name: light.value.trim() });
      closeDialog(); ui.guardNew('checkers', () => ui.startGame({ ...recipe, y, o: 1, u }));
    } }, 'Start the game')));
}

// ---------- a family member far away ----------
function setupFar(recipe, ui){
  const { h, dialog, closeDialog, settings } = ui;
  const nameIn = h('input', { type:'text', maxLength: 24, value: settings.get().name || '', placeholder:'e.g. Grandpa Joe', autocomplete:'name' });
  const named = () => { settings.set({ name: nameIn.value.trim() }); return cleanName(nameIn.value || 'Host'); };
  dialog(h('h2', {}, '🌍 Play with someone far away'),
    h('p', { class:'muted' }, 'You each play on your own phone or tablet, over the internet — no account needed. You both need to be there at the same time, like a phone call.'),
    h('label', { class:'field' }, 'Your name (they’ll see it)', nameIn),
    h('div', { class:'stack' },
      h('button', { class:'primary', onclick: () => { const name = named(); closeDialog(); runHost(ui, { name, j: recipe.j, y: recipe.y, s: recipe.s }); } }, '✉️ Invite someone to play'),
      h('button', { class:'secondary', onclick: () => { named(); openJoin(ui, null); } }, '📲 Someone invited me — join their game')));
}

/** Join from a '#cj=' link (code given) or by typing the code. The host lets the person in by name. */
export function openJoin(ui, code){
  const { h, dialog, closeDialog, settings } = ui;
  const c = normalizeCode(code);
  const nameIn = h('input', { type:'text', maxLength: 24, value: settings.get().name || '', placeholder:'Your first name', autocomplete:'name' });
  const codeIn = c ? null : h('input', { type:'text', maxLength: 9, placeholder:'e.g. HX7 K2M', autocomplete:'off', class:'ckn-code' });
  dialog(h('h2', {}, c ? '🔴 You’re invited to play checkers!' : '📲 Join a game of checkers'),
    c ? h('p', { class:'big' }, 'Someone in the family would like a game with you. They’ll see your name and let you in.')
      : h('label', { class:'field' }, 'The code on the other player’s screen', codeIn),
    h('label', { class:'field' }, 'Your name', nameIn),
    h('div', { class:'sticky-go' }, h('button', { class:'primary', onclick: () => {
      const name = cleanName(nameIn.value || 'Guest'); settings.set({ name: nameIn.value.trim() });
      closeDialog(); runGuest(ui, { code: c || codeIn.value, password: null, name });
    } }, 'Join')));
}
/** Someone typed a checkers code into quiz night's "Join a game" and the host let them in: carry on here. */
export function joinApproved(ui, d){ runGuest(ui, { code: d.code, password: d.password, name: cleanName(d.name) }); }

/** After a reload: back into the game this tab was in. */
export function resume(ui){
  const hs = load(HOST_KEY), gs = load(GUEST_KEY);
  if(hs && normalizeCode(hs.code) && typeof hs.password === 'string' && bit(hs.j) && bit(hs.y) && int(hs.s, 0, 0x7fffffff)) return runHost(ui, null, hs), true;
  drop(HOST_KEY);
  if(gs && normalizeCode(gs.code) && typeof gs.pid === 'string' && PID.test(gs.pid)) return runGuest(ui, { code: gs.code, password: typeof gs.password === 'string' ? gs.password : null, name: cleanName(gs.name), pid: gs.pid }), true;
  drop(GUEST_KEY); return false;
}

function rulesBox(h, j, lines){
  return h('div', { class:'ckn-rules' }, h('h3', {}, 'The game'), h('ul', {}, h('li', {}, rulesWords(j)), lines.map(t => h('li', {}, t))));
}

// ---------- the host ----------
function runHost(ui, start, saved = null){
  const { h, announce, toast } = ui;
  // everything the host keeps: rules, who starts, round, moves, and who has the other seat
  const st = saved ? {
    code: saved.code, password: saved.password, name: cleanName(saved.name), j: saved.j, y: saved.y, s: saved.s,
    r: int(saved.r, 0, 9999) ? saved.r : 0, m: okMoves(saved.m) ? saved.m : [], left: saved.left === true,
    seat: saved.seat && typeof saved.seat.pid === 'string' && PID.test(saved.seat.pid) ? { pid: saved.seat.pid, name: cleanName(saved.seat.name) } : null,
    phase: ['lobby', 'offer', 'play'].includes(saved.phase) ? saved.phase : 'lobby',
  } : { code: null, password: null, name: start.name, j: start.j ? 1 : 0, y: start.y ? 1 : 0, s: start.s, r: 0, m: [], left: false, seat: null, phase: 'lobby' };
  if(!st.seat && st.phase !== 'lobby') st.phase = 'lobby';
  const room = createRoom({ game: 'checkers', hostName: st.name, transport: transport(), code: st.code, password: st.password });
  st.code = room.code; st.password = room.password;
  let G = replay(st.m, st.j, st.y);
  if(!G){ st.m = []; G = new Game(st.j, st.y); }
  let want = { me: false, them: false }, closed = false, stage = null, note = '', wasHere = false;
  const requests = [];
  const persist = () => closed || save(HOST_KEY, st);
  const guest = () => room.peers().filter(p => st.seat && p.pid === st.seat.pid);
  const here = () => guest().length > 0;
  const toGuest = (t, d) => guest().forEach(p => room.send(t, d, p));
  const stateMsg = () => ({ r: st.r, j: st.j, y: st.y, s: st.s, m: st.m });
  const link = {
    side: 1, inst: null, rejected: 0,
    moves: () => st.m.map(p => p.slice()),
    claim(inst){ if(closed || st.phase !== 'play') return false; link.inst = inst; return true; },
    release(inst){ if(link.inst === inst) link.inst = null; },
    view: () => ({ here: here(), left: st.left || closed, meAgain: want.me, oppAgain: want.them }),
    local(path){
      if(closed || st.phase !== 'play' || st.left || G.turn !== 1 || !okPath(path) || !G.play(path)){ link.inst?.netSync(st.m); return false; }
      st.m.push(path.slice()); want = { me: false, them: false }; persist();
      toGuest('ck-move', { r: st.r, n: st.m.length - 1, p: path });
      return true;
    },
    again(){
      if(closed || st.left || !G.over()) return;
      want.me = true;
      if(want.them) newRound(); else toGuest('ck-again', { r: st.r });
    },
    leave(){ leave(false); },
  };
  function newRound(first = false){
    st.r++; if(!first) st.y = st.y ? 0 : 1;          // play again: the other player starts
    st.m = []; G = new Game(st.j, st.y); want = { me: false, them: false }; st.phase = 'play'; persist();
    toGuest('ck-state', stateMsg());
    play();
  }
  function play(){ checkers.attach(link); ui.startGame(recipeOf(st, st.name, st.seat?.name || 'Your partner')); }

  room.onJoinRequest(req => {
    if(closed || st.seat){ room.deny(req, 'full'); return; }                  // two players only
    requests.push(req); announce(`${req.name} would like to play.`); render();
  });
  room.onPeers(() => {
    const now = here(); if(now === wasHere) return; wasHere = now;
    if(st.phase === 'play') link.inst?.netUpdate(st.left ? '' : now ? `${st.seat.name} is back.` : `${st.seat.name} has lost connection.`);
    else render();
  });
  room.on('ck-hi', (d, from) => {
    if(closed) return;
    if(!st.seat){
      if(st.phase !== 'lobby') return;
      st.seat = { pid: from.pid, name: from.name }; st.phase = 'offer'; st.left = false; note = '';
      for(const q of requests.splice(0)) room.deny(q, 'full');
      persist(); announce(`${from.name} is here. Waiting for them to say yes to the game.`);
    }
    if(from.pid !== st.seat.pid){ room.send('ck-full', {}, from); return; }      // a third device (with the password): kindly no
    wasHere = true;
    if(st.phase === 'offer') room.send('ck-offer', { j: st.j, y: st.y }, from);
    else if(st.phase === 'play'){
      // a move they made while they couldn't reach us (one, by them, legal): keep it
      const m = d && typeof d === 'object' ? d.m : null;
      if(d && d.r === st.r && okMoves(m) && m.length === st.m.length + 1 && st.m.every((p, i) => samePath(p, m[i])) && G.turn === -1){
        const p = m[m.length - 1]; if(G.play(p)){ st.m.push(p.slice()); persist(); link.inst?.netMove(p); }
      }
      room.send('ck-state', stateMsg(), from);
    }
    render();
  });
  room.on('ck-accept', (d, from) => { if(!closed && st.phase === 'offer' && from.pid === st.seat?.pid) newRound(true); });
  room.on('ck-no', (d, from) => {
    if(closed || st.phase !== 'offer' || from.pid !== st.seat?.pid) return;
    note = `${st.seat.name} said no thanks this time.`; st.seat = null; st.phase = 'lobby'; persist(); announce(note); render();
  });
  room.on('ck-move', (d, from) => {
    if(closed || st.phase !== 'play' || from.pid !== st.seat?.pid) return;
    if(!d || typeof d !== 'object' || !int(d.r, 0, 9999) || !int(d.n, 0, MAX_MOVES) || !okPath(d.p) || d.p.length < 2){ link.rejected++; return; }   // malformed: ignored
    if(d.r !== st.r){ room.send('ck-state', stateMsg(), from); return; }                       // an old round
    if(d.n < st.m.length && samePath(st.m[d.n], d.p)) return;                                  // heard twice
    if(st.left || d.n !== st.m.length || G.turn !== -1 || !G.play(d.p)){                       // not theirs, not next, or not legal
      link.rejected++; room.send('ck-state', stateMsg(), from); return;
    }
    st.m.push(d.p.slice()); want = { me: false, them: false }; persist();
    link.inst?.netMove(d.p);
  });
  room.on('ck-again', (d, from) => {
    if(closed || st.phase !== 'play' || from.pid !== st.seat?.pid || !d || d.r !== st.r || !G.over() || st.left) return;
    want.them = true;
    if(want.me) newRound(); else link.inst?.netUpdate(`${st.seat.name} would like to play again!`);
  });
  room.on('ck-sync', (d, from) => { if(!closed && st.phase === 'play' && from.pid === st.seat?.pid) room.send('ck-state', stateMsg(), from); });
  room.on('ck-bye', (d, from) => {
    if(closed || from.pid !== st.seat?.pid) return;
    if(st.phase === 'play'){ st.left = true; persist(); link.inst?.netUpdate(`${st.seat.name} has left the game.`); }
    else { note = `${st.seat.name} has left.`; st.seat = null; st.phase = 'lobby'; persist(); announce(note); render(); }
  });

  const unHide = onHide(() => { closed = true; room.close(); });       // keep the saved game: a reload reopens the same room
  function leave(fromScreen){
    if(closed) return;
    if(st.seat) toGuest('ck-bye', {});
    closed = true; unHide(); drop(HOST_KEY); room.close(); checkers.attach(null); link.inst = null;
    if(fromScreen) ui.onExit();
  }
  const base = publicBase() || location.href.split('#')[0].split('?')[0];
  const invite = { code: room.code, joinLink: `${base}#cj=${room.code.replace('-', '')}` };   // no password in it: the host lets people in by name
  // for automated tests only (the online link of this page)
  link._room = room;

  function render(){
    if(closed || st.phase === 'play' || !stage) return;
    const kids = [h('h2', {}, '🔴 Checkers with someone far away')];
    const rules = rulesBox(h, st.j, ['You play the light pieces.', st.y ? 'You start.' : 'They start.']);
    if(st.phase === 'lobby'){
      kids.push(h('p', { class:'big' }, 'Send them this link. Or they can open Family Puzzles, tap “Join a game” and type this code:'),
        pairingUI({ h, qrCanvas: ui.qrCanvas, copy: ui.copy, toast }, invite),
        navigator.share ? h('button', { class:'secondary ckn-send', onclick: () => navigator.share({ title: 'Checkers', text: `${st.name} would like a game of checkers with you. Tap to join:`, url: invite.joinLink }).catch(() => {}) }, '📤 Send the link…') : null,
        note ? h('p', { class:'big' }, note) : null,
        requests.length ? h('div', { class:'pq-requests' }, requests.map(req => h('div', { class:'pq-req' },
          h('b', {}, `${req.name} would like to play`),
          h('button', { class:'primary', onclick: () => { room.approve(req); requests.splice(requests.indexOf(req), 1); note = `Letting ${req.name} in…`; announce(note); render(); } }, 'Let them in'),
          h('button', { class:'secondary', onclick: () => { room.deny(req); requests.splice(requests.indexOf(req), 1); render(); } }, 'Not now')))) : null,
        h('p', { class:'big ckn-wait', role:'status' }, requests.length ? '' : 'Waiting for them to join…'),
        rules);
    } else {
      kids.push(h('p', { class:'big ckn-wait', role:'status' }, here() ? `${st.seat.name} is here! Waiting for them to say yes to the game…` : `${st.seat.name} has lost connection. Waiting for them to come back…`), rules);
    }
    stage.replaceChildren(...kids.filter(Boolean));
  }
  if(st.phase === 'play'){ play(); if(saved) setTimeout(() => announce(`Back in your game. ${st.seat?.name || 'Your partner'} will reconnect by themselves.`), 2500); }
  else { stage = ui.show('party', { title: 'Checkers', onLeave: () => leave(true), leaveQ: 'Stop waiting and leave?' }); persist(); render(); }
  persist();
}

// ---------- the guest ----------
function runGuest(ui, { code, password, name, pid = null }){
  const { h, announce } = ui;
  const resumed = !!pid; pid ||= newPid();
  const g = joinRoom({ code, password, name, pid, transport: transport(), game: 'checkers' });
  let view = 'status', cur = null, G = null, want = { me: false, them: false }, left = false, done = false, stage = null;
  const host = () => cur?.hn || g.host?.name || 'The other player';
  const persist = () => done || save(GUEST_KEY, { code, password: g.password || password, name, pid });
  persist();
  const link = {
    side: -1, inst: null, rejected: 0,
    moves: () => cur ? cur.m.map(p => p.slice()) : [],
    claim(inst){ if(done || !cur) return false; link.inst = inst; return true; },
    release(inst){ if(link.inst === inst) link.inst = null; },
    view: () => ({ here: g.status === 'connected', left: left || done, meAgain: want.me, oppAgain: want.them }),
    local(path){
      if(done || left || !cur || G.turn !== -1 || !okPath(path) || !G.play(path)){ if(cur) link.inst?.netSync(cur.m); return false; }
      cur.m.push(path.slice()); want = { me: false, them: false };
      g.send('ck-move', { r: cur.r, n: cur.m.length - 1, p: path });       // lost if the host is away: ck-hi brings it back
      return true;
    },
    again(){ if(done || left || !cur || !G.over()) return; want.me = true; g.send('ck-again', { r: cur.r }); },
    leave(){ leave(false); },
    _send: (t, d) => g.send(t, d),                                          // for automated tests only
  };
  const hi = () => g.send('ck-hi', cur ? { r: cur.r, m: cur.m } : {});
  const STATUS = { connecting: resumed ? 'Reconnecting to your game…' : 'Connecting…', 'waiting-approval': 'Waiting for the other player to let you in…',
    denied: 'They didn’t let you in this time.', full: 'This game already has two players. Ask them to start a new game with you when they’re done.',
    'host-left': 'The other player has gone. Waiting in case they come back…', connected: 'You’re in!', left: 'You left the game.' };
  g.onStatus(s => {
    if(['denied', 'full', 'failed'].includes(s)){ done = true; drop(GUEST_KEY); }
    if(s === 'connected'){
      persist();                                                            // now we know the room's password: a reload rejoins directly
      if(g.host && g.host.game !== 'checkers'){                             // a quiz night code: over to quiz night
        const link2 = { code: normalizeCode(code), password: g.password };
        leave(false); exitThen(ui, () => ui.openQuizJoin?.(link2)); return;
      }
      hi();
      if(cur && link.inst) link.inst.netUpdate(`${host()} is back.`);
    }
    if(link.inst){ if(s === 'host-left') link.inst.netUpdate(`${host()} has lost connection.`); return; }
    if(view === 'status'){ announce(s === 'failed' ? (g.error || FAIL_TEXT) : s === 'connected' ? `You’re in! Waiting for ${host()} to start the game.` : (STATUS[s] || '')); render(); }
  });
  g.on('ck-offer', d => {
    if(done || cur || !d || typeof d !== 'object' || !bit(d.j) || !bit(d.y)) return;
    view = 'offer'; link.offer = { j: d.j, y: d.y };
    announce(`${host()} would like to play checkers with you. ${rulesWords(d.j)} ${d.y ? `${host()} starts.` : 'You start.'}`); render();
  });
  g.on('ck-state', d => {
    if(done || !d || typeof d !== 'object' || !int(d.r, 1, 9999) || !bit(d.j) || !bit(d.y) || !int(d.s, 0, 0x7fffffff)) return;
    const nG = replay(d.m, d.j, d.y); if(!nG){ link.rejected++; return; }                   // one bad move spoils it all
    if(cur && d.r < cur.r) return;                                                          // an old round
    if(cur && cur.r === d.r && link.inst){ cur.m = d.m.map(p => p.slice()); G = nG; link.inst.netSync(cur.m); return; }
    if(!cur || cur.r !== d.r) want = { me: false, them: false };
    cur = { r: d.r, j: d.j, y: d.y, s: d.s, m: d.m.map(p => p.slice()), hn: g.host?.name || 'Your partner' };
    G = nG; left = false; view = 'play';
    checkers.attach(link); ui.startGame(recipeOf(cur, cur.hn, name));
  });
  g.on('ck-move', d => {
    if(done || !cur || !d || typeof d !== 'object') return;
    if(!int(d.r, 0, 9999) || !int(d.n, 0, MAX_MOVES) || !okPath(d.p) || d.p.length < 2){ link.rejected++; return; }
    if(d.r !== cur.r){ g.send('ck-sync', {}); return; }
    if(d.n < cur.m.length && samePath(cur.m[d.n], d.p)) return;                              // heard twice
    if(d.n !== cur.m.length || G.turn !== 1 || !G.play(d.p)){ link.rejected++; g.send('ck-sync', {}); return; }
    cur.m.push(d.p.slice()); want = { me: false, them: false };
    link.inst?.netMove(d.p);
  });
  g.on('ck-again', d => { if(!done && cur && d && d.r === cur.r && G.over()){ want.them = true; link.inst?.netUpdate(`${host()} would like to play again!`); } });
  g.on('ck-full', () => { if(cur) return; done = true; drop(GUEST_KEY); view = 'full'; announce(STATUS.full); render(); });
  g.on('ck-bye', () => {
    left = true; drop(GUEST_KEY);
    if(link.inst) link.inst.netUpdate(`${host()} has left the game.`); else { view = 'gone'; announce(`${host()} has left.`); render(); }
  });
  const unHide = onHide(() => { done = true; g.leave(); });          // the saved session stays, so a reload rejoins
  function leave(fromScreen){
    if(!done) g.send('ck-bye', {});
    done = true; unHide(); drop(GUEST_KEY); g.leave(); checkers.attach(null); link.inst = null;
    if(fromScreen) ui.onExit();
  }
  function render(){
    if(!stage || view === 'play') return;
    const kids = [];
    const back = (cls = 'primary') => h('button', { class: cls + ' pq-big', onclick: () => leave(true) }, 'Back to the games');
    if(view === 'offer'){
      const o = link.offer;
      kids.push(h('h2', {}, `${host()} would like to play checkers with you!`),
        rulesBox(h, o.j, ['You play the dark pieces. Yours will be at the bottom of your screen.', o.y ? `${host()} starts.` : 'You start.']),
        h('button', { class:'primary pq-big', onclick: () => { g.send('ck-accept', {}); view = 'starting'; announce('Starting the game…'); render(); } }, '✓ Yes, let’s play'),
        h('button', { class:'secondary pq-big', onclick: () => { g.send('ck-no', {}); leave(true); } }, 'No thanks'));
    } else if(view === 'starting'){
      kids.push(h('h2', {}, 'Checkers'), h('p', { class:'big', role:'status' }, 'Starting the game…'));
    } else if(view === 'full'){
      kids.push(h('h2', {}, 'Checkers'), h('p', { class:'big', role:'status' }, STATUS.full), back());
    } else if(view === 'gone'){
      kids.push(h('h2', {}, 'Checkers'), h('p', { class:'big', role:'status' }, `${host()} has left the game.`), back());
    } else {
      const s = g.status;
      kids.push(h('h2', {}, s === 'connected' ? `You’re in, ${name}!` : 'Checkers'),
        h('p', { class:'big', role:'status' }, s === 'failed' ? (g.error || FAIL_TEXT) : s === 'connected' ? `Waiting for ${host()} to start the game…` : (STATUS[s] || '')));
      if(['denied', 'failed', 'left', 'full', 'host-left'].includes(s)) kids.push(back(s === 'host-left' ? 'secondary' : 'primary'));
    }
    stage.replaceChildren(...kids.filter(Boolean));
  }
  stage = ui.show('party', { title: 'Checkers', onLeave: () => leave(true), leaveQ: 'Leave this game?' });
  render();
}
