// Quiz night: play together. One device hosts (ideally a tablet or TV) and shows the questions big;
// everyone answers on their own phone. Built on js/net.js (WebRTC, no game server) and the
// reviewed Trivia question bank. Gentle rules: one point per right answer, no timers, no speed bonus.
//
// Safety: the right answer is never sent before the reveal; every message from another device is
// validated (types, ranges, lengths) and shown with textContent only.
import { createRoom, joinRoom, pairingUI, cleanName, newPid, MAX_GUESTS, FAIL_TEXT } from './net.js';
import trivia from './games/trivia.js';

const { pick, layout } = trivia._internal;
const LETTERS = ['A', 'B', 'C', 'D'];
const transport = () => ({ loop: 'loop', trystero: 'trystero', peerjs: 'peerjs' })[new URLSearchParams(location.search).get('net')] || 'auto';   // ?net= forces one route (loop = local tests only)
const str = (v, max) => typeof v === 'string' ? v.slice(0, max) : '';
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const cleanBoard = b => (Array.isArray(b) ? b : []).slice(0, 12).filter(x => x && typeof x === 'object')
  .map(x => ({ name: cleanName(x.name), score: int(x.score, 0, 99) ? x.score : 0 }));

/** ui: { h, dialog, closeDialog, toast, announce, show, settings, qrCanvas, copy, onExit } */
export function openPartyHost(ui){
  const { h, dialog, closeDialog, settings } = ui;
  const opts = Object.fromEntries((trivia.options || []).map(o => [o.key, o.default]));
  const nameIn = h('input', { type:'text', maxLength: 24, value: settings.get().name || '', placeholder:'e.g. Grandma Jo', autocomplete:'name' });
  const groups = (trivia.options || []).map(o => h('fieldset', { class:'opt-group' }, h('legend', {}, o.label),
    h('div', { class: o.choices.length > 4 ? 'opt-chips' : 'stack' }, o.choices.map(([v, label], i) =>
      h('label', { class:'choice' }, h('input', { type:'radio', name:'pq-' + o.key, value: String(i), checked: v === opts[o.key] }), h('span', {}, label))))));
  dialog(h('h2', {}, '🎉 Quiz night'),
    h('p', { class:'muted' }, 'Everyone answers on their own phone while this screen shows the questions. Best on a tablet or TV, with everyone on the same Wi-Fi.'),
    h('label', { class:'field' }, 'Your name (shown to players)', nameIn), groups,
    h('div', { class:'sticky-go' }, h('button', { class:'primary', onclick: () => {
      for(const o of trivia.options || []){ const el = document.querySelector(`#dlgBody input[name="pq-${o.key}"]:checked`); if(el) opts[o.key] = o.choices[+el.value][0]; }
      const hostName = cleanName(nameIn.value || 'Host'); settings.set({ name: nameIn.value.trim() });
      closeDialog(); runHost(ui, hostName, opts);
    } }, 'Open the room')));
}

// ---------- sessions: a reload (or a phone that locks and wakes) picks the game back up ----------
const HOST_KEY = 'fp-party-host', GUEST_KEY = 'fp-party-guest';
const load = k => { try{ const v = JSON.parse(sessionStorage.getItem(k) || 'null'); return v && typeof v === 'object' ? v : null; }catch(_){ return null; } };
const save = (k, v) => { try{ sessionStorage.setItem(k, JSON.stringify(v)); }catch(_){} };
const drop = k => { try{ sessionStorage.removeItem(k); }catch(_){} };
/** True when this tab was in a quiz before a reload. */
export const hasPartySession = () => !!(load(HOST_KEY) || load(GUEST_KEY));
/** Rejoin the quiz this tab was in (host reopens the same room; a guest rejoins with the same player id). */
export function resumeParty(ui){
  const hs = load(HOST_KEY), gs = load(GUEST_KEY);
  if(hs && typeof hs.code === 'string' && Array.isArray(hs.ids) && hs.ids.length && hs.ids.every(x => typeof x === 'string' && x.length < 16)) return runHost(ui, cleanName(hs.hostName), hs.opts || {}, hs), true;
  drop(HOST_KEY);
  if(gs && typeof gs.code === 'string' && typeof gs.pid === 'string') return runGuest(ui, gs.code, typeof gs.password === 'string' ? gs.password : null, cleanName(gs.name), gs.pid), true;
  drop(GUEST_KEY); return false;
}
// a tab that is closed or reloaded says goodbye at once, so the others don't wait for a timeout
const onHide = fn => { const f = () => fn(); addEventListener('pagehide', f); return () => removeEventListener('pagehide', f); };
addEventListener('pageshow', e => { if(e.persisted && hasPartySession()) location.reload(); });   // back/forward cache: reconnect fresh

function runHost(ui, hostName, opts, resume = null){
  const { h, announce, toast } = ui;
  const room = createRoom({ game: 'quiz', hostName, transport: transport(), code: resume?.code, password: resume?.password });
  const seed = resume && Number.isInteger(resume.seed) ? resume.seed : (crypto.getRandomValues(new Uint32Array(1))[0] >>> 1);
  const ids = resume ? resume.ids : pick({ s: seed, n: opts.length, t: opts.topic });
  // everything is keyed by the player's own id (pid), which survives reloads and new connections
  const scores = new Map(Object.entries(resume?.scores || {}).filter(([, v]) => v && int(v.score, 0, 99)).map(([pid, v]) => [pid, { name: cleanName(v.name), score: v.score }]));
  let qi = resume && int(resume.qi, -1, ids.length - 1) ? resume.qi : -1;
  let phase = resume && ['lobby', 'question', 'reveal', 'end'].includes(resume.phase) ? resume.phase : 'lobby';
  let answers = new Map(Object.entries(resume?.answers || {}).filter(([, k]) => int(k, 0, 3)));
  let stage = null, closed = false;
  const greeted = new Set();          // connections already caught up
  const persist = () => closed || save(HOST_KEY, { code: room.code, password: room.password, hostName, opts, seed, ids, qi, phase,
    scores: Object.fromEntries(scores), answers: Object.fromEntries(answers) });
  const board = () => [...scores.values()].sort((a, b) => b.score - a.score).map(p => ({ name: p.name, score: p.score }));
  const online = () => room.peers();
  const Q = () => { const L = layout(seed, ids[qi]); return { L, msg: { i: qi, n: ids.length, q: L.x.q, opts: L.opts } }; };   // never the answer
  // what one player needs to see right now (also used to catch up late joiners and reconnects)
  function sendState(p){
    const me = scores.get(p.pid)?.score || 0, picked = answers.has(p.pid) ? answers.get(p.pid) : null;
    if(phase === 'question') room.send('q', { ...Q().msg, picked, me }, p);
    else if(phase === 'reveal'){ const { L, msg } = Q(); room.send('reveal', { ...msg, right: L.right, fact: str(L.x.fact, 300), board: board(), me, picked, ok: picked === L.right }, p); }
    else if(phase === 'end') room.send('end', { board: board(), me }, p);
  }
  room.onPeers(peers => {
    for(const p of peers){
      const s = scores.get(p.pid); if(s) s.name = p.name; else scores.set(p.pid, { name: p.name, score: 0 });
      if(!greeted.has(p.id)){ greeted.add(p.id); sendState(p); if(phase !== 'lobby') announce(`${p.name} joined.`); }
    }
    room.send('lobby', { names: peers.map(p => p.name), phase }); persist(); render(); maybeReveal();
  });
  const requests = [];
  room.onJoinRequest(req => { requests.push(req); announce(`${req.name} would like to join.`); render(); });
  room.on('ans', (d, from) => {
    if(phase !== 'question' || !d || d.i !== qi || !int(d.k, 0, 3) || answers.has(from.pid)) return;
    answers.set(from.pid, d.k); persist(); render(); maybeReveal();
  });
  let revealT = 0;
  function maybeReveal(){   // everyone who is here has answered → show the answer (after a breath)
    const here = online(); clearTimeout(revealT);
    if(phase === 'question' && here.length && here.every(p => answers.has(p.pid))) revealT = setTimeout(() => phase === 'question' && reveal(), 600);
  }
  function ask(){
    qi++; answers = new Map(); phase = 'question';
    for(const p of online()) sendState(p);
    announce(`Question ${qi + 1}: ${Q().L.x.q}`); persist(); render();
  }
  function reveal(){
    clearTimeout(revealT); phase = 'reveal'; const { L } = Q();
    for(const [pid, k] of answers) if(k === L.right && scores.has(pid)) scores.get(pid).score++;
    for(const p of online()) sendState(p);          // each phone gets its own score from here: the host keeps the scores
    announce(`The answer: ${L.opts[L.right]}. ${L.x.fact || ''}`); persist(); render();
  }
  function finish(){ phase = 'end'; for(const p of online()) sendState(p); persist(); render(); }
  const unHide = onHide(() => { closed = true; room.close(); });     // keep the saved game: a reload reopens the same room
  function leave(){ closed = true; unHide(); drop(HOST_KEY); room.close(); ui.onExit(); }

  function render(){
    const { h } = ui; const kids = [], here = online();
    if(phase === 'lobby'){
      kids.push(h('h2', {}, 'Join the quiz'),
        h('p', { class:'big' }, 'On each phone: scan this code with the camera, or open the app and tap “Join a game” and type:'),
        pairingUI({ h, qrCanvas: ui.qrCanvas, copy: ui.copy, toast }, room),
        requests.length ? h('div', { class:'pq-requests' }, requests.map(req => h('div', { class:'pq-req' },
          h('b', {}, `${req.name} would like to join`),
          h('button', { class:'primary', onclick: () => { room.approve(req); for(let i = requests.length; i--;) if(requests[i] === req || requests[i].name === req.name) requests.splice(i, 1); render(); } }, 'Allow'),
          h('button', { class:'secondary', onclick: () => { room.deny(req); requests.splice(requests.indexOf(req), 1); render(); } }, 'Not now')))) : null,
        h('h3', {}, here.length ? `Players (${here.length} of ${MAX_GUESTS})` : 'Waiting for players…'),
        h('ul', { class:'pq-players' }, here.map(p => h('li', {}, p.name))),
        h('button', { class:'primary pq-big', disabled: !here.length, onclick: ask }, here.length ? `Start the quiz (${ids.length} questions)` : 'Start (waiting for players)'));
    } else if(phase === 'question' || phase === 'reveal'){
      const { L } = Q(), shown = phase === 'reveal';
      kids.push(h('p', { class:'pq-count' }, `Question ${qi + 1} of ${ids.length}`), h('h2', { class:'pq-q' }, L.x.q),
        h('ol', { class:'pq-opts' }, L.opts.map((o, k) => h('li', { class: shown ? (k === L.right ? 'right' : 'dim') : '' },
          h('span', { class:'pq-letter', 'aria-hidden':'true' }, LETTERS[k]), h('span', {}, o), shown && k === L.right ? h('span', { class:'pq-mark' }, ' ✓ the answer') : null))));
      if(!shown) kids.push(h('p', { class:'big', role:'status' }, `${here.filter(p => answers.has(p.pid)).length} of ${here.length} answered`),
        h('ul', { class:'pq-players' }, here.map(p => h('li', { class: answers.has(p.pid) ? 'done' : '' }, `${answers.has(p.pid) ? '✓ ' : '… '}${p.name}`))),
        h('button', { class:'secondary pq-big', onclick: reveal }, 'Show the answer now'),
        h('p', { class:'muted' }, `New players can still join with code ${room.code.replace('-', ' ')}.`));
      else { const right = [...answers].filter(([, k]) => k === L.right).map(([pid]) => scores.get(pid)?.name).filter(Boolean);
        kids.push(L.x.fact ? h('p', { class:'pq-fact' }, `💡 ${L.x.fact}`) : null,
          h('p', { class:'big' }, right.length ? `Got it right: ${right.join(', ')}` : 'Nobody this time — a tricky one!'),
          scoreList(h, board()),
          h('button', { class:'primary pq-big', onclick: qi + 1 < ids.length ? ask : finish }, qi + 1 < ids.length ? 'Next question ▶' : 'See the final scores')); }
      if(requests.length) kids.push(h('div', { class:'pq-requests' }, requests.map(req => h('div', { class:'pq-req' },
        h('b', {}, `${req.name} would like to join`),
        h('button', { class:'primary', onclick: () => { room.approve(req); for(let i = requests.length; i--;) if(requests[i] === req || requests[i].name === req.name) requests.splice(i, 1); render(); } }, 'Allow'),
        h('button', { class:'secondary', onclick: () => { room.deny(req); requests.splice(requests.indexOf(req), 1); render(); } }, 'Not now')))));
    } else {
      kids.push(h('h2', {}, '🎉 Final scores'), scoreList(h, board(), true), h('button', { class:'primary pq-big', onclick: leave }, 'Finish'));
    }
    stage.replaceChildren(...kids.filter(Boolean));
  }
  stage = ui.show('party', { title: 'Quiz night — host', onLeave: leave });
  if(resume) announce('Back in the room — players will reconnect by themselves.');
  persist(); render();
}

function scoreList(h, board, final){
  return h('ol', { class: 'pq-board' + (final ? ' final' : ''), 'aria-label':'Scores' },
    board.map(p => h('li', { class: final && board.length && p.score === board[0].score ? 'top' : '' }, h('span', {}, `${final && board.length && p.score === board[0].score ? '🏆 ' : ''}${p.name}`), h('b', {}, String(p.score)))));   // ties share the trophy
}

/** Join from a scanned link ({code, password}) or by typing a code. */
export function openPartyJoin(ui, link){
  const { h, dialog, closeDialog, settings } = ui;
  const nameIn = h('input', { type:'text', maxLength: 24, value: settings.get().name || '', placeholder:'Your first name', autocomplete:'name' });
  const codeIn = link ? null : h('input', { type:'text', maxLength: 9, placeholder:'e.g. HX7 K2M', autocomplete:'off', inputMode:'text', style:'text-transform:uppercase;letter-spacing:.2em;font-size:28px' });
  dialog(h('h2', {}, link ? '🎉 Join the quiz' : '📲 Join a game'),
    link ? h('p', { class:'big' }, 'You’ve been invited to play together!') : h('label', { class:'field' }, 'The code on the host’s screen', codeIn),
    h('label', { class:'field' }, 'Your name', nameIn),
    h('button', { class:'primary', style:'width:100%;margin-top:14px', onclick: () => {
      const name = cleanName(nameIn.value || 'Guest'); settings.set({ name: nameIn.value.trim() });
      closeDialog(); runGuest(ui, link ? link.code : codeIn.value, link ? link.password : null, name);
    } }, 'Join'));
}

function runGuest(ui, code, password, name, pid = null){
  const { h, announce } = ui;
  pid ||= newPid();
  const g = joinRoom({ code, password, name, pid, transport: transport() });
  let view = { kind: 'status' }, myPick = null, score = 0, names = [], done = false;
  const persist = () => done || save(GUEST_KEY, { code, password: g.password || password, name, pid });
  persist();
  const STATUS = { connecting: 'Connecting…', 'waiting-approval': 'Waiting for the host to let you in…', denied: 'The host didn’t let you in this time.',
    full: 'This game is full. Ask the host to start a second game, or watch along on their screen.',
    failed: g.error || FAIL_TEXT, 'host-left': 'The host has left. Waiting in case they come back…', connected: 'You’re in!', left: 'You left the game.' };
  g.onStatus(s => {
    if(s === 'connected') persist();                 // now we know the room's password: a reload rejoins directly
    if(['denied', 'full'].includes(s)){ done = true; drop(GUEST_KEY); }
    announce(STATUS[s] || ''); if(s !== 'connected' || view.kind === 'status') view = { kind: 'status' }; render();
  });
  g.on('lobby', d => { names = (Array.isArray(d?.names) ? d.names : []).slice(0, 12).map(cleanName); if(view.kind === 'status') render(); });
  const question = d => d && int(d.i, 0, 99) && int(d.n, 1, 99) && d.i < d.n && Array.isArray(d.opts) && d.opts.length === 4
    ? { i: d.i, n: d.n, q: str(d.q, 300), opts: d.opts.map(o => str(o, 120)) } : null;
  const myScore = d => { if(int(d?.me, 0, 99)) score = d.me; };     // the host keeps the scores
  g.on('q', d => {
    const q = question(d); if(!q) return;
    const again = view.kind === 'q' && view.i === q.i;
    view = { kind: 'q', ...q }; myPick = int(d.picked, 0, 3) ? d.picked : (again ? myPick : null); myScore(d);
    if(!again) announce(`Question ${q.i + 1}: ${q.q}`); render();
  });
  g.on('reveal', d => {
    const q = question(d); if(!q || !int(d.right, 0, 3)) return;
    if(int(d.picked, 0, 3)) myPick = d.picked; else if(!(view.i === q.i)) myPick = null;
    const correct = myPick === d.right; myScore(d);
    view = { kind: 'reveal', ...q, right: d.right, fact: str(d.fact, 300), board: cleanBoard(d.board), correct };
    announce(correct ? 'Correct!' : myPick === null ? `The answer was ${q.opts[d.right]}.` : `Not quite — it was ${q.opts[d.right]}.`); render();
  });
  g.on('end', d => { myScore(d); view = { kind: 'end', board: cleanBoard(d?.board) }; done = true; drop(GUEST_KEY); announce('That’s the end of the quiz!'); render(); });
  const unHide = onHide(() => { done = true; g.leave(); });          // the saved session stays, so a reload rejoins
  function leave(){ done = true; unHide(); drop(GUEST_KEY); g.leave(); ui.onExit(); }
  function render(){
    const kids = [];
    if(view.kind === 'status'){
      kids.push(h('h2', {}, g.status === 'connected' ? `You’re in, ${name}!` : 'Quiz night'), h('p', { class:'big', role:'status' }, g.status === 'failed' ? (g.error || FAIL_TEXT) : (STATUS[g.status] || '')));
      if(g.status === 'connected') kids.push(h('p', {}, `Waiting for ${g.host?.name || 'the host'} to start…`), names.length ? h('ul', { class:'pq-players' }, names.map(n => h('li', {}, n))) : null);
      if(['denied', 'failed', 'left', 'full', 'host-left'].includes(g.status)) kids.push(h('button', { class: (g.status === 'host-left' ? 'secondary' : 'primary') + ' pq-big', onclick: leave }, 'Back to the games'));
    } else if(view.kind === 'q' || view.kind === 'reveal'){
      const shown = view.kind === 'reveal';
      kids.push(h('p', { class:'pq-count' }, `Question ${view.i + 1} of ${view.n} · your score ${score}`), h('h2', { class:'pq-q' }, view.q),
        h('div', { class:'pq-answers' }, view.opts.map((o, k) => h('button', {
          class: 'pq-ans' + (myPick === k ? ' picked' : '') + (shown && k === view.right ? ' right' : ''), disabled: myPick !== null || shown,
          'aria-label': `${LETTERS[k]}: ${o}${myPick === k ? ', your answer' : ''}${shown && k === view.right ? ', the right answer' : ''}`,
          onclick: () => { if(myPick !== null) return; myPick = k; g.send('ans', { i: view.i, k }); announce('Answer sent. Waiting for the others.'); render(); } },
          h('span', { class:'pq-letter', 'aria-hidden':'true' }, LETTERS[k]), h('span', {}, o),
          myPick === k ? h('span', { class:'pq-mark' }, ' • your answer') : null, shown && k === view.right ? h('span', { class:'pq-mark' }, ' ✓') : null))));
      if(!shown && myPick !== null) kids.push(h('p', { class:'big', role:'status' }, 'Answer sent ✓ — waiting for the others…'));
      if(shown) kids.push(h('p', { class:'big pq-result' }, view.correct ? '✓ Correct!' : myPick === null ? `The answer was ${view.opts[view.right]}.` : `✗ Not quite — it was ${view.opts[view.right]}.`),
        view.fact ? h('p', { class:'pq-fact' }, `💡 ${view.fact}`) : null, scoreList(h, view.board));
    } else {
      kids.push(h('h2', {}, '🎉 That’s the quiz!'), h('p', { class:'big' }, `You scored ${score}.`), scoreList(h, view.board, true),
        h('button', { class:'primary pq-big', onclick: leave }, 'Back to the games'));
    }
    stage.replaceChildren(...kids.filter(Boolean));
  }
  const stage = ui.show('party', { title: 'Quiz night', onLeave: leave });
  render();
}
