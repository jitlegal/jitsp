// Peer-to-peer play without a server. Signalling goes through public Trystero (Nostr) relays;
// game data then flows browser-to-browser over encrypted WebRTC. A BroadcastChannel "loop"
// transport offers the same API for local testing (two tabs of one browser).
// Every inbound message is untrusted: size cap, JSON only, type allow-list, per-peer rate limit.
import { publicBase } from './share.js';

export const TRYSTERO_URL = 'https://cdn.jsdelivr.net/npm/trystero@0.27.0/+esm';   // pinned (re-exports @trystero-p2p/nostr@0.27.0)
export const RELAYS = ['wss://relay.primal.net', 'wss://relay.nostr.net', 'wss://nostr-pub.wellorder.net', 'wss://relay.snort.social', 'wss://relay.nostr.com'];
const APP = 'family-puzzles', MAX_BYTES = 16384, MAX_PLAYERS = 12, MAX_PENDING = 5, TIMEOUT_MS = 25000;
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';           // no 0/O/1/I/L
const INTERNAL = new Set(['hello', 'knock', 'welcome', 'deny', 'bye', 'full']);
export const MAX_GUESTS = MAX_PLAYERS - 1;
const PID = /^[A-Za-z0-9_-]{8,32}$/;
/** A random player id that stays the same across reconnects (kept by the caller). */
export const newPid = () => b64u(rnd(12));
export const FAIL_TEXT = 'Can’t connect — try both on Wi-Fi';

const rnd = n => crypto.getRandomValues(new Uint8Array(n));
const b64u = b => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export function newCode(){ const b = new Uint32Array(6); crypto.getRandomValues(b); const s = [...b].map(x => ALPHA[x % ALPHA.length]).join(''); return s.slice(0, 3) + '-' + s.slice(3); }
/** 'hx7 k2m' → 'HX7-K2M', or null. */
export function normalizeCode(c){ const s = String(c || '').toUpperCase().replace(/[\s-]/g, ''); return s.length === 6 && [...s].every(ch => ALPHA.includes(ch)) ? s.slice(0, 3) + '-' + s.slice(3) : null; }
export function cleanName(n){
  const s = String(n ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '').replace(/\s+/g, ' ').trim();
  return [...s].slice(0, 24).join('') || 'Guest';
}
/** '#j=HX7-K2M.<password>' → { code, password } or null (untrusted input). */
export function readJoinHash(hash = location.hash){
  const m = /^#j=([A-Za-z0-9-]{6,7})(?:\.([A-Za-z0-9_-]{22}))?$/.exec(String(hash || ''));
  const code = m && normalizeCode(m[1]); return code ? { code, password: m[2] || null } : null;
}
const chan = (code, lobby) => `fp1/${lobby ? 'lobby/' : ''}${code.replace('-', '')}`;
const lobbyPass = code => 'fp1-lobby-' + code;

// ---------- transports: open(channel, password) → { onPeer, onLeave, onFrame, send(frame, to?), close() } ----------
function loopTransport(channel, password){
  const me = b64u(rnd(9)), ev = { peer(){}, leave(){}, frame(){} }, known = new Set();
  let bc = null;
  const ready = crypto.subtle.digest('SHA-256', new TextEncoder().encode(channel + '\0' + password)).then(h => {
    bc = new BroadcastChannel('fp-loop:' + b64u(new Uint8Array(h)));
    bc.onmessage = ({ data: m }) => {
      if(!m || m.from === me || (m.to && m.to !== me)) return;
      if(m.k === 'hi'){ if(!known.has(m.from)){ known.add(m.from); bc.postMessage({ from: me, to: m.from, k: 'hi' }); ev.peer(m.from); } }
      else if(m.k === 'bye'){ if(known.delete(m.from)) ev.leave(m.from); }
      else if(m.k === 'f' && known.has(m.from)) ev.frame(m.f, m.from);
    };
    bc.postMessage({ from: me, k: 'hi' });
  });
  return { kind: 'loop', ev,
    send(f, to){ ready.then(() => bc && bc.postMessage({ from: me, to, k: 'f', f })); },
    close(){ ready.then(() => { if(!bc) return; bc.postMessage({ from: me, k: 'bye' }); bc.close(); bc = null; }); } };
}
let trysteroMod = null;
function trysteroTransport(channel, password){
  const ev = { peer(){}, leave(){}, frame(){}, error(){} }; let room = null, act = null, closed = false;
  (trysteroMod ||= import(TRYSTERO_URL)).then(({ joinRoom }) => {
    if(closed) return;
    room = joinRoom({ appId: APP, password, identity: 'none', maxUsers: MAX_PLAYERS + 1, maxReceiveBytes: MAX_BYTES, relayConfig: { urls: RELAYS } }, channel);
    act = room.makeAction('m');
    act.onMessage((d, { peerId }) => ev.frame(d, peerId));
    room.onPeerJoin(({ peerId }) => ev.peer(peerId));
    room.onPeerLeave(({ peerId }) => ev.leave(peerId));
    room.onError(e => ev.error(e));
  }).catch(e => ev.error(e));
  return { kind: 'trystero', ev,
    send(f, to){ act && act.send(f, to ? { target: to } : undefined).catch(() => {}); },
    close(){ closed = true; room && room.leave().catch(() => {}); } };
}
// ---------- PeerJS fallback: a star around the host, with free TURN relays for strict (e.g. mobile) networks ----------
// Loaded as the plain build with an SRI hash (exact bytes of the npm package). The host listens on a peer id derived
// from the room's code AND password, so the id can't be found without the link. Every frame is also sealed with
// AES-GCM (key from the password), so the signalling server or a relay can't read or forge game messages.
export const PEERJS_URL = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js';
export const PEERJS_SRI = 'sha384-x0YgkOr/3UOZP2CRDxGW9e0Q+2Qjyr3uJrm4xU32Y7ZCNAo7Cc7bjhrZMi/dwczu';
const FALLBACK_MS = 6000;               // a guest tries PeerJS too if Trystero hasn't found the host by then
let peerjsMod = null;
const loadPeerJS = () => peerjsMod ||= window.peerjs?.Peer ? Promise.resolve(window.peerjs.Peer) : new Promise((ok, no) => {
  const s = document.createElement('script');
  Object.assign(s, { src: PEERJS_URL, integrity: PEERJS_SRI, crossOrigin: 'anonymous', referrerPolicy: 'no-referrer' });
  s.onload = () => window.peerjs?.Peer ? ok(window.peerjs.Peer) : no(new Error('peerjs'));
  s.onerror = () => { peerjsMod = null; no(new Error('peerjs')); };
  document.head.append(s);
});
const te = new TextEncoder(), td = new TextDecoder();
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function sealer(channel, password){
  const base = await crypto.subtle.importKey('raw', te.encode(password), 'HKDF', false, ['deriveKey', 'deriveBits']);
  const key = await crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: te.encode(channel), info: te.encode('fp1-peerjs-key') }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const idb = new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: te.encode(channel), info: te.encode('fp1-peerjs-id') }, base, 128));
  return { hostId: 'fp1' + [...idb].map(x => x.toString(16).padStart(2, '0')).join(''),
    async seal(str){ const iv = rnd(12), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(str))); const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return b64u(out); },
    async open(b){ if(typeof b !== 'string' || b.length > MAX_BYTES * 1.4 + 64) return null;
      try{ const u = unb64(b); return td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, key, u.slice(12))); }catch(_){ return null; } } };
}
function peerjsTransport(channel, password, isHost){
  const ev = { peer(){}, leave(){}, frame(){}, error(){} }, conns = new Map();
  let peer = null, closed = false, sl = null, retry = null;
  const later = (fn, ms) => { clearTimeout(retry); if(!closed) retry = setTimeout(fn, ms); };
  const wire = conn => {
    conn.on('open', () => {
      if(closed || (isHost && conns.size >= MAX_PLAYERS + MAX_PENDING)){ conn.close(); return; }
      conns.get(conn.peer)?.close(); conns.set(conn.peer, conn); ev.peer(conn.peer);
    });
    conn.on('data', async d => { const f = await sl.open(d); if(f !== null && conns.get(conn.peer) === conn) ev.frame(f, conn.peer); });
    const gone = () => { if(conns.get(conn.peer) !== conn) return; conns.delete(conn.peer); ev.leave(conn.peer); if(!isHost) later(dial, 2000); };
    conn.on('close', gone); conn.on('error', gone);
  };
  const dial = () => { if(closed || !peer || peer.destroyed || conns.size) return; wire(peer.connect(sl.hostId, { reliable: true, serialization: 'raw' })); later(dial, 5000); };
  const start = async () => {
    const Peer = await loadPeerJS(); sl ||= await sealer(channel, password); if(closed) return;
    peer = new Peer(isHost ? sl.hostId : 'fp1g' + [...rnd(12)].map(x => x.toString(16).padStart(2, '0')).join(''), { debug: 0 });
    peer.on('open', () => { if(!isHost) dial(); });
    if(isHost) peer.on('connection', wire);
    peer.on('disconnected', () => { if(!closed && !peer.destroyed) later(() => peer.reconnect(), 2000); });   // lost the signalling server: open links keep working
    peer.on('error', e => {
      if(closed) return;
      if(e?.type === 'peer-unavailable') later(dial, 3000);                          // host not there (yet): keep trying quietly
      else if(e?.type === 'unavailable-id'){ peer.destroy(); later(start, 3000); }    // a reloaded host's old id is still held for a moment
      else if(['network', 'server-error', 'socket-error', 'socket-closed'].includes(e?.type)) later(() => { if(peer.destroyed) start(); else if(peer.disconnected) peer.reconnect(); }, 4000);
      else ev.error(e);
    });
  };
  start().catch(e => ev.error(e));
  return { kind: 'peerjs', ev,
    send(f, to){ if(!sl) return; sl.seal(f).then(b => (to ? [conns.get(to)] : [...conns.values()]).forEach(c => { try{ c?.open && c.send(b); }catch(_){} })); },
    close(){ closed = true; clearTimeout(retry); conns.forEach(c => { try{ c.close(); }catch(_){} }); conns.clear(); peer?.destroy(); } };
}
// Both at once: the host listens on Trystero and PeerJS; a guest starts with Trystero, adds PeerJS after a few
// seconds, and drops the other one as soon as it reaches the host. Peer ids are tagged so replies go back the same way.
function autoTransport(channel, password, isHost){
  const ev = { peer(){}, leave(){}, frame(){}, error(){} }, legs = {};
  const add = (tag, open) => { const t = legs[tag] = open(channel, password, isHost);
    t.ev.peer = id => ev.peer(tag + id); t.ev.leave = id => ev.leave(tag + id); t.ev.frame = (f, id) => ev.frame(f, tag + id); t.ev.error = e => console.warn('net ' + tag, e); };
  add('t:', trysteroTransport);
  let timer = null;
  if(isHost) add('p:', peerjsTransport); else timer = setTimeout(() => add('p:', peerjsTransport), FALLBACK_MS);
  return { kind: 'auto', ev,
    send(f, to){ if(to) legs[to.slice(0, 2)]?.send(f, to.slice(2)); else Object.values(legs).forEach(t => t.send(f)); },
    lock(id){ clearTimeout(timer); const keep = id.slice(0, 2); let dropped = false; for(const k of Object.keys(legs)) if(k !== keep){ legs[k].close(); delete legs[k]; dropped = true; } return dropped; },   // guest found the host
    close(){ clearTimeout(timer); Object.values(legs).forEach(t => t.close()); } };
}
const TRANSPORTS = { loop: loopTransport, trystero: trysteroTransport, peerjs: peerjsTransport, auto: autoTransport };

// ---------- protocol endpoint: envelope {v:1,t,d}, validation, rate limits ----------
function endpoint(tr, allowed, onMsg){
  const buckets = new Map();
  tr.ev.frame = (f, from) => {
    if(typeof f !== 'string' || f.length > MAX_BYTES) return;
    const now = Date.now(), b = buckets.get(from) || { n: 40, at: now };      // 20 msg/s, burst 40
    b.n = Math.min(40, b.n + (now - b.at) * 0.02); b.at = now; buckets.set(from, b);
    if(b.n < 1) return; b.n--;
    let m; try{ m = JSON.parse(f); }catch(_){ return; }
    if(!m || typeof m !== 'object' || m.v !== 1 || typeof m.t !== 'string' || !(INTERNAL.has(m.t) || allowed.has(m.t))) return;
    onMsg(m.t, m.d, from);
  };
  return (t, d, to) => { const f = JSON.stringify({ v: 1, t, d }); if(f.length <= MAX_BYTES) tr.send(f, to); };
}
function emitter(){ const ls = new Map(); return {
  on(t, cb){ if(!ls.has(t)) ls.set(t, new Set()); ls.get(t).add(cb); return () => ls.get(t).delete(cb); },
  emit(t, ...a){ ls.get(t)?.forEach(cb => { try{ cb(...a); }catch(e){ console.error(e); } }); } }; }

/** Host a game. Returns { code, password, joinLink, transport, onJoinRequest, approve, deny, send, on, onPeers, peers, close }. */
export function createRoom({ game = '', hostName = 'Host', transport = 'auto', code: reuseCode = null, password: reusePw = null } = {}){
  // a host that reloads can reopen the same room (same code + password), so players reconnect by themselves
  const reuse = normalizeCode(reuseCode) && typeof reusePw === 'string' && /^[A-Za-z0-9_-]{22}$/.test(reusePw);
  const code = reuse ? normalizeCode(reuseCode) : newCode(), password = reuse ? reusePw : b64u(rnd(16)), open = TRANSPORTS[transport];
  const allowed = new Set(), em = emitter(), players = new Map(), pending = new Map();
  let reqCb = () => {};
  const main = open(chan(code), password, true), lobby = open(chan(code, true), lobbyPass(code), true);
  const peersChanged = () => em.emit('@peers', [...players.values()]);
  const send = endpoint(main, allowed, (t, d, from) => {
    if(t === 'hello'){
      const pid = typeof d?.pid === 'string' && PID.test(d.pid) ? d.pid : from, sid = typeof d?.sid === 'string' && PID.test(d.sid) ? d.sid : from, lock = d?.lock === true;
      // a late hello over the route this page already gave up must not replace the route it chose
      if([...players].some(([id, p]) => id !== from && p.pid === pid && p.sid === sid && p.lock && !lock)) return;
      for(const [id, p] of players) if(p.pid === pid && id !== from) players.delete(id);   // same player on a new connection
      if(!players.has(from) && players.size >= MAX_GUESTS){ send('full', { max: MAX_GUESTS }, from); return; }
      players.set(from, { id: from, name: cleanName(d?.name), pid, sid, lock });
      send('hello', { host: true, name: cleanName(hostName), game: String(game).slice(0, 40) }, from); peersChanged();
    } else if(t === 'bye'){ if(players.delete(from)) peersChanged(); }
    else if(players.has(from) && !INTERNAL.has(t)) em.emit(t, d, players.get(from));
  });
  main.ev.peer = () => {};
  main.ev.leave = id => { if(players.delete(id)) peersChanged(); };
  const lsend = endpoint(lobby, new Set(), (t, d, from) => {
    // one request per connection, never merged: knocks on the Trystero lobby are seen by other knockers, so nothing in
    // them can be trusted to tie two connections together (a phone that knocks over both routes shows up twice, rarely)
    if(t !== 'knock' || pending.has(from) || pending.size >= MAX_PENDING) return;
    const req = { id: from, name: cleanName(d?.name) }; pending.set(from, req); reqCb(req);
  });
  lobby.ev.leave = id => pending.delete(id);
  const base = publicBase() || location.href.split('#')[0].split('?')[0];
  return { code, password, joinLink: `${base}#j=${code}.${password}`, transport,
    onJoinRequest(cb){ reqCb = cb; },
    approve(req){ if(pending.delete(req.id)) lsend('welcome', { password }, req.id); },
    deny(req, why){ if(pending.delete(req.id)) lsend('deny', why === 'full' ? { full: true } : {}, req.id); },   // 'full': the joiner is told the game has no room
    send(type, data, to){ if(!INTERNAL.has(type)) (to ? [to.id ?? to] : [...players.keys()]).forEach(id => send(type, data, id)); },
    on(type, cb){ allowed.add(type); return em.on(type, cb); },
    onPeers(cb){ return em.on('@peers', cb); },
    peers: () => [...players.values()],
    close(){ players.forEach((_, id) => send('bye', {}, id)); main.close(); lobby.close(); players.clear(); } };
}

/** Join a game. password → direct; code only → host must approve.
 *  status: 'connecting' | 'waiting-approval' | 'connected' | 'host-left' | 'denied' | 'full' | 'failed' | 'left' */
export function joinRoom({ code, password = null, name = 'Guest', transport = 'auto', pid = null, game = 'quiz' } = {}){
  pid = typeof pid === 'string' && PID.test(pid) ? pid : null;
  const sid = b64u(rnd(9)), hello = lock => ({ name: cleanName(name), sid, ...(pid ? { pid } : {}), ...(lock ? { lock: true } : {}) });
  code = normalizeCode(code); const open = TRANSPORTS[transport], allowed = new Set(), em = emitter();
  const g = { status: 'connecting', host: null, transport, error: null, password: null };
  const set = s => { if(g.status !== s){ g.status = s; em.emit('@status', s); } };
  let main = null, lobby = null, timer = null, gone = false, told = false, send = () => {};
  const arm = () => { clearTimeout(timer); timer = setTimeout(() => { if(g.status === 'connecting'){ g.error = FAIL_TEXT; set('failed'); } }, TIMEOUT_MS); };
  const connect = pw => {
    g.password = pw;                                  // kept by the caller so a reload can rejoin directly
    main = open(chan(code), pw, false);
    send = endpoint(main, allowed, (t, d, from) => {
      if(t === 'hello' && d?.host === true && (!g.host || g.host.id === from)){
        g.host = { id: from, name: cleanName(d.name), game: String(d.game || '').slice(0, 40) }; clearTimeout(timer); if(main.lock?.(from)) send('hello', hello(true), from); set('connected');   // re-hello: the host keeps this route
        // the room runs a different game than the one this page joined for (e.g. a checkers code typed into quiz night's
        // "Join a game"): the shell hears about it and can hand the person over to the right game (see main.js)
        if(!told && g.host.game && g.host.game !== game){ told = true; const detail = { game: g.host.game, code, password: g.password, name: cleanName(name) };
          setTimeout(() => dispatchEvent(new CustomEvent('fp-net-game', { detail })), 0); }
      } else if(t === 'full' && !g.host){ clearTimeout(timer); g.error = 'This game is full.'; set('full'); }
      else if(g.host && from === g.host.id){ if(t === 'bye'){ g.host = null; set('host-left'); } else if(!INTERNAL.has(t)) em.emit(t, d, g.host); }
    });
    main.ev.peer = id => send('hello', hello(false), id);
    main.ev.leave = id => { if(g.host?.id === id){ g.host = null; set('host-left'); } };   // host coming back re-hellos → connected
  };
  if(!code){ g.error = 'That code doesn’t look right.'; g.status = 'failed'; }
  else if(password) connect(password);
  else {
    lobby = open(chan(code, true), lobbyPass(code), false);
    const lsend = endpoint(lobby, new Set(), (t, d, from) => {
      if(!lobby) return;
      if(t === 'welcome' && typeof d?.password === 'string' && /^[A-Za-z0-9_-]{22}$/.test(d.password)){ lobby.close(); lobby = null; set('connecting'); arm(); connect(d.password); }
      else if(t === 'deny'){ clearTimeout(timer); lobby.close(); lobby = null; if(d?.full === true){ g.error = 'This game is full.'; set('full'); } else set('denied'); }
    });
    lobby.ev.peer = id => { lsend('knock', { name: cleanName(name) }, id); clearTimeout(timer); set('waiting-approval'); };
  }
  if(code) arm();
  return Object.assign(g, {
    send(type, data){ if(g.host && !INTERNAL.has(type)) send(type, data, g.host.id); },
    on(type, cb){ allowed.add(type); return em.on(type, cb); },
    onStatus(cb){ return em.on('@status', cb); },
    leave(){ if(gone) return; gone = true; clearTimeout(timer); if(g.host) send('bye', {}, g.host.id); main?.close(); lobby?.close(); set('left'); } });
}

/** Pairing UI using the shell's helpers: big spaced code, QR, copy link. */
export function pairingUI({ h, qrCanvas, copy, toast }, host){
  const qr = qrCanvas && qrCanvas(host.joinLink, 320);
  return h('div', { className: 'pairing' },
    h('p', { className: 'pair-code', style: 'font-size:2.6rem;letter-spacing:.3em;font-weight:700' }, host.code.replace('-', ' ')),
    qr ? h('div', {}, qr) : null,
    h('button', { onclick: async () => toast(await copy(host.joinLink) ? 'Link copied!' : 'Couldn’t copy.') }, '📋 Copy link'));
}
