// "Reasons to come back": installing the app, sharing today's results, and family challenges.
// Everything stays on this device. Challenges travel only inside links (#p=…&c=…), never via a server.
// Anything that arrives in a link is untrusted: it is validated strictly and shown with textContent only.
import { LS, settings, streak, gameStreak, today, extras } from './store.js';
import { publicBase, makeChallengeLink, unpackJSON, photoForLink, qrCanvas, copy, smsHref, mailHref, QR_MAX } from './share.js';
import { gameOf, getGame } from './games/registry.js';
import { cleanText, isIOS, installed as standalone } from './ui.js';

const $ = s => document.querySelector(s);
let ui = null;                 // { h, dialog, closeDialog, toast, announce, play, daily }
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

// ================= names, times and hints =================
/** A player's name: one clean line, 24 characters at most (same rules as everywhere else in the app). */
export const cleanName = n => cleanText(String(n ?? ''), 24);
export const fmtTime = t => { if(t < 60) return 'under a minute'; const m = Math.round(t/60); return m < 60 ? `${m} min` : `${Math.floor(m/60)} hr${m % 60 ? ` ${m % 60} min` : ''}`; };
const hintWords = h => h ? plural(h, 'hint') : 'no hints';
/** Hints for a finished game: the game's own count when it keeps one, else the Help presses the shell counted. */
const hintsOf = g => { const s = (g.inst?.stats?.() || g.stats || {}); return Number.isInteger(s.hints) && s.hints >= 0 ? Math.min(s.hints, 999) : Math.min(g.helps | 0, 999); };

// ================= 1. install =================
let bip = window.__bip || null;          // look.js catches the event early, before this module loads
addEventListener('beforeinstallprompt', e => { e.preventDefault(); bip = e; paintInstall(); });
addEventListener('appinstalled', () => { bip = null; window.__bip = null; paintInstall(); ui?.toast('📲 Installed! Look for Family Puzzles on your home screen.', 6000); ui?.announce('Installed. Look for Family Puzzles on your home screen.'); });
function paintInstall(){ const b = $('#installBtn'); if(b) b.classList.toggle('hidden', !bip || standalone()); }
async function install(){
  if(!bip){ if(isIOS) iosSteps(); return; }
  const e = bip; bip = null; window.__bip = null; paintInstall();
  try{ await e.prompt(); const r = await e.userChoice; if(r?.outcome !== 'accepted') ui.toast('No problem — you can install it any time from Settings.', 5000); }catch(_){}
}
function iosSteps(){
  const { h } = ui;
  const key = (icon, text) => h('span', { class:'ios-key' }, h('span', { 'aria-hidden':'true' }, icon), text ? ' ' + text : null);
  ui.dialog(h('h2', {}, 'Install on this device'),
    h('p', {}, 'Put Family Puzzles on your Home Screen. It opens like any other app, and keeps your games safe.'),
    h('ol', { class:'ios-steps' },
      h('li', {}, h('span', {}, 'Tap the Share button '), key('⬆️', 'Share'), h('small', { class:'muted' }, 'At the bottom of the screen on iPhone, at the top on iPad.')),
      h('li', {}, h('span', {}, 'Scroll down a little and tap '), key('➕', 'Add to Home Screen')),
      h('li', {}, h('span', {}, 'Tap '), key('', 'Add'), h('span', {}, ' in the top corner. That’s it!'))),
    h('button', { class:'primary', style:'width:100%;margin-top:12px', autofocus:true, onclick: ui.closeDialog }, 'Got it'));
}
/** The Settings row (null when already installed or this browser can't install). */
export function installRow(){
  if(standalone() || (!bip && !isIOS)) return null;
  const { h } = ui;
  return h('div', { class:'switch' }, h('span', {}, 'Install on this device', h('small', { class:'muted', style:'display:block;font-weight:400' }, 'Opens like an app, works without internet')),
    h('button', { onclick: install }, bip ? '📲 Install' : 'How?'));
}

// ================= 2. share my day =================
const DAYLOG = 'jig.dayLog';
function logDay(day, id, entry){
  const all = LS.get(DAYLOG, {}); const log = all && typeof all === 'object' && !Array.isArray(all) ? all : {};
  const keep = Object.keys(log).filter(d => /^\d{4}-\d\d-\d\d$/.test(d)).sort().slice(-3);
  const next = {}; for(const d of keep) next[d] = log[d];
  next[day] = { ...(next[day] && typeof next[day] === 'object' ? next[day] : {}), [id]: entry };
  LS.set(DAYLOG, next);
}
function dayEntry(id){ const d = LS.get(DAYLOG, {})?.[today()]?.[id]; return d && typeof d === 'object' ? d : {}; }
function doneToday(){
  const out = [];
  if(streak.doneToday()) out.push({ emoji:'🧩', name:'Today’s puzzle', count: streak.get().count, h: dayEntry('jigsaw').h });
  for(const id of ui.daily){ const g = getGame(id), st = gameStreak(id); if(g && st.doneToday()) out.push({ emoji: g.emoji, name: g.name, count: st.get().count, h: dayEntry(id).h }); }
  return out;
}
export function dayText(){
  const list = doneToday(); if(!list.length) return null;
  const date = new Date().toLocaleDateString('en-GB', { weekday:'short', day:'numeric', month:'short' }).replace(',', '');
  const lines = list.map(x => `${x.emoji} ${x.name} ✅${x.count > 1 ? ` 🔥${x.count}` : ''}${Number.isInteger(x.h) && x.h > 0 ? ` (${plural(x.h, 'hint')})` : ''}`);
  const base = publicBase();                               // never a link to this device
  return `Family Puzzles — ${date}\n${lines.join('\n')}${base ? `\n${base}` : ''}`;
}
export async function shareMyDay(){
  const text = dayText(); if(!text){ ui.toast('Finish one of today’s games first, then you can share your day.'); return; }
  if(navigator.share){
    try{ await navigator.share({ text }); return; }catch(e){ if(e && e.name === 'AbortError') return; }
  }
  const ok = await copy(text);
  ui.toast(ok ? '📋 Copied! Paste it into a message to the family.' : 'Couldn’t copy just now — please try again.', 5000);
  ui.announce(ok ? 'Your day is copied. Paste it into a message to the family.' : 'Could not copy.');
}

// ================= 3. family challenges =================
const CHAL = 'jig.challenges', MAX_CHAL = 20, MAX_RES = 8;
const DAY = /^(20[2-9]\d)-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
/** One result, untrusted → clean, or null. Only these four fields are ever read. */
function cleanResult(e, allowBlank){
  if(!e || typeof e !== 'object' || Array.isArray(e)) return null;
  const n = typeof e.n === 'string' && e.n.length <= 200 ? cleanName(e.n) : null;
  if(n == null || (!n && !allowBlank)) return null;
  if(!Number.isInteger(e.t) || e.t < 0 || e.t > 360000) return null;          // up to 100 hours
  if(!Number.isInteger(e.h) || e.h < 0 || e.h > 999) return null;
  if(typeof e.d !== 'string' || !DAY.test(e.d)) return null;
  return { n, t: e.t, h: e.h, d: e.d };
}
/** A list from a link: an array of 1–8 valid results, or null (the whole list is refused if anything is off). */
export function cleanResults(v, allowBlank = false){
  if(!Array.isArray(v) || !v.length || v.length > MAX_RES) return null;
  const out = []; for(const e of v){ const c = cleanResult(e, allowBlank); if(!c) return null; out.push(c); }
  return out;
}
export const readResults = packed => cleanResults(unpackJSON(packed));
const sameRes = (a, b) => !!a && !!b && a.n === b.n && a.t === b.t && a.h === b.h && a.d === b.d;
const baseRecipe = r => { const { f, m, ...b } = r; return b; };
function idOf(recipe){ const s = JSON.stringify(baseRecipe(recipe)); let x = 2166136261; for(const ch of s) x = Math.imul(x ^ ch.codePointAt(0), 16777619); return (x >>> 0).toString(36); }

/** Saved challenges (localStorage is re-checked on every read, like any other input). */
function load(){
  const raw = LS.get(CHAL, []); if(!Array.isArray(raw)) return [];
  const out = [];
  for(const c of raw.slice(0, MAX_CHAL)){
    if(!c || typeof c !== 'object') continue;
    const game = gameOf(c.r), r = game && game.normalize(c.r), res = cleanResults(c.res, true);
    if(!r || !res || typeof c.id !== 'string') continue;
    out.push({ id: c.id, r, res, mine: cleanResult(c.mine, true), at: Number.isFinite(c.at) ? c.at : 0, img: !!c.img });
  }
  return out;
}
function save(list){
  list.sort((a, b) => b.at - a.at);
  for(const gone of list.slice(MAX_CHAL)) if(gone.img) extras.del('chal.' + gone.id);
  LS.set(CHAL, list.slice(0, MAX_CHAL));
}
const getChal = id => load().find(c => c.id === id) || null;
/** For backups: every challenge that can be played again without its photo (photo jigsaws stay on this device). */
export const exportChallenges = () => load().filter(c => !c.img).map(({ id, r, res, mine, at }) => ({ id, r, res, mine, at }));
/** From a backup (untrusted): checked exactly like a link, merged with what is here. Returns how many were new. */
export function importChallenges(list){
  if(!Array.isArray(list)) return 0;
  const mineNow = load(); let added = 0;
  for(const c of list.slice(0, MAX_CHAL)){
    if(!c || typeof c !== 'object' || !challengeOf(c.id)) continue;
    const game = gameOf(c.r), r = game && game.normalize(c.r), res = cleanResults(c.res, true);
    if(!r || !res) continue;
    const have = mineNow.find(x => x.id === c.id);
    if(have) have.res = merge(have.res, res);
    else { mineNow.push({ id: c.id, r, res, mine: cleanResult(c.mine, true), at: Number.isFinite(c.at) ? Math.min(c.at, Date.now()) : 0, img: false }); added++; }
  }
  save(mineNow); return added;
}
function putChal(c){ const list = load().filter(x => x.id !== c.id); list.push(c); save(list); }
/** Merge two result lists: everyone once, oldest first, the newest 8 kept. */
function merge(a, b){
  const out = []; for(const e of [...a, ...b]) if(!out.some(x => sameRes(x, e))) out.push(e);
  return out.map((e, i) => [e, i]).sort((x, y) => x[0].d < y[0].d ? -1 : x[0].d > y[0].d ? 1 : x[1] - y[1]).map(x => x[0]).slice(-MAX_RES);
}

/** The list everyone sees: quickest first, fewer hints breaking ties. "You" is marked in words, not only colour. */
function resultList(res, mine){
  const { h } = ui;
  const sorted = res.map((e, i) => [e, i]).sort((a, b) => a[0].t - b[0].t || a[0].h - b[0].h || a[1] - b[1]).map(x => x[0]);
  return h('ul', { class:'chal-list' }, sorted.map(e => { const me = sameRes(e, mine);
    const tie = sorted.some(o => o !== e && fmtTime(o.t) === fmtTime(e.t));
    return h('li', { class: me ? 'me' : '' },
      h('b', {}, me ? (e.n ? `${e.n} (you)` : 'You') : e.n),
      h('span', {}, `${fmtTime(e.t)} · ${hintWords(e.h)}${tie ? ' · 🤝 same time' : ''}`)); }));
}
function cheer(res, mine){
  if(!mine || res.length < 2) return 'Lovely — you’ve set the first time for the family!';
  const others = res.filter(e => !sameRes(e, mine)), tied = others.filter(o => fmtTime(o.t) === fmtTime(mine.t));
  if(tied.length) return `A tie with ${tied.map(o => o.n).slice(0, 2).join(' and ')} — how lovely! 🤝`;
  if(others.every(o => mine.t < o.t)) return 'Lovely — the quickest so far! 🌟';
  return 'Lovely — you’re in good company!';
}

/** Called the moment a game is finished: notes today's details and this player's challenge result. */
export function recordFinish(g, credited){
  const entry = { n: cleanName(settings.get().name), t: Math.max(0, Math.min(360000, g.seconds | 0)), h: hintsOf(g), d: today() };
  g.result = entry;
  if(credited) logDay(g.game.id === 'jigsaw' && g.recipe.d ? g.recipe.d : (g.daily || today()), g.game.id, { h: entry.h, t: entry.t });
  if(g.challenge){
    const c = getChal(g.challenge);
    if(c){ c.res = c.res.filter(e => !sameRes(e, c.mine)); c.res.push(entry); c.res = c.res.slice(-MAX_RES); c.mine = entry; c.at = Date.now(); putChal(c); g.chal = c; }
  }
}
/** Spoken after the finish text. */
export const finishSay = g => g.chal ? cheer(g.chal.res, g.chal.mine) : '';
/** Extra parts of the finish screen: the comparison (for a challenge) and the extra buttons. */
export function finishParts(g, credited){
  const { h } = ui;
  const block = g.chal ? h('div', { class:'chal-result' }, h('p', { class:'big' }, cheer(g.chal.res, g.chal.mine)), resultList(g.chal.res, g.chal.mine)) : null;
  const buttons = [
    h('button', { class:'secondary', onclick: () => challengeFrom(g) }, g.chal ? '🏆 Pass it on' : '🏆 Challenge the family'),
    credited ? h('button', { class:'secondary', onclick: shareMyDay }, '💌 Share my day') : null,
  ];
  return { block, buttons };
}

/** Ask for a name once ("Grandma Jo"), then carry on. */
function withName(then){
  const cur = cleanName(settings.get().name); if(cur) return then(cur);
  const { h } = ui;
  const inp = h('input', { type:'text', placeholder:'e.g. Grandma Jo', autocomplete:'name', maxLength: 24, autofocus:true });
  const go = () => { const n = cleanName(inp.value); if(!n){ ui.announce('Please type a name first.'); inp.focus(); return; } settings.set({ name: n }); then(n); };
  inp.addEventListener('keydown', e => { if(e.key === 'Enter') go(); });
  ui.dialog(h('h2', {}, 'What should the family call you?'), h('p', {}, 'Your name is shown next to your time. You only need to do this once.'),
    h('label', { class:'field' }, 'Your name', inp), h('button', { class:'primary', style:'width:100%;margin-top:12px', onclick: go }, 'Continue'));
}
/** Finish screen → share a challenge for this very game, with this player's result. */
function challengeFrom(g){
  withName(async name => {
    const isPhoto = g.recipe.src?.t === 'img';
    let embed = isPhoto ? (g.embed || (g.img && photoForLink(g.img))) : null;
    if(isPhoto && !embed){ ui.dialog(ui.h('h2', {}, 'Sorry'), ui.h('p', {}, 'That photo is too detailed to fit in a link, so it can’t be a family challenge. Painted pictures and games work well.')); return; }
    if(isPhoto) g.embed = embed;
    const fix = e => e && !e.n ? { ...e, n: name } : e;
    let c = g.chal || getChal(idOf(g.recipe));
    if(!c) c = { id: idOf(g.recipe), r: baseRecipe(g.recipe), res: [], mine: null, at: 0, img: false };
    const mine = fix(g.result);
    c.res = c.res.map(e => sameRes(e, c.mine) || sameRes(e, g.result) ? null : e).filter(Boolean);
    if(mine) c.res.push(mine);
    c.res = c.res.slice(-MAX_RES); c.mine = mine; c.at = Date.now();
    if(embed && !c.img){ await extras.put('chal.' + c.id, embed); c.img = true; }
    putChal(c); g.chal = c; g.result = mine;
    shareChallenge(c, g.game, embed);
  });
}
/** The share sheet for a challenge: scan code, message, email, copy. */
function shareChallenge(c, game, embed){
  const { h } = ui, res = c.res.filter(e => e.n), last = c.mine && c.mine.n ? c.mine : res[res.length - 1];
  const link = makeChallengeLink(baseRecipe(c.r), embed, res);
  const noun = game.noun || 'game';
  const line = last ? `${last.n} did this ${noun} in ${fmtTime(last.t)} with ${hintWords(last.h)} — can you have a go?` : `Can you have a go at this ${noun}?`;
  const msg = `🏆 ${line} ${link}`;
  if(!publicBase()) ui.toast('Sharing works from the app’s web address, not from this computer’s test copy.', 6000);
  // The scan code must stay easy to read: if all the results make it too dense, it carries only the newest ones
  // (the text link always carries everyone).
  let qrLink = null, kept = res.length;
  for(; kept >= 1; kept--){ const l = makeChallengeLink(baseRecipe(c.r), embed, res.slice(-kept)); if(l.length <= QR_MAX){ qrLink = l; break; } }
  const qr = qrLink && qrCanvas(qrLink, 360);
  if(qr){ qr.setAttribute('role', 'img'); qr.setAttribute('aria-label', 'Scan code that opens this challenge on another phone'); }
  ui.dialog(h('h2', {}, '🏆 Challenge the family'),
    h('p', {}, `They’ll get the very same ${noun}, and see everyone’s times. Nobody loses — it’s just for fun.`),
    resultList(c.res, c.mine),
    qr ? h('div', { class:'qrbox' }, qr, h('p', {}, h('b', {}, 'In the same room?'), ' They can point their phone camera at this square.',
      kept < res.length ? h('small', { class:'muted', style:'display:block' }, `The square carries the newest ${plural(kept, 'result')}; the link carries everyone.`) : null)) : null,
    h('div', { class:'share-btns' },
      navigator.share ? h('button', { class:'primary', onclick: async () => {
        try{ await navigator.share({ title: 'Family challenge', text: `🏆 ${line}`, url: link }); }
        catch(e){ if(!(e && e.name === 'AbortError')) ui.toast(await copy(link) ? 'Link copied — paste it into a message.' : 'Couldn’t share — try Text message or Email.'); } } }, '📤 Send…') : null,
      h('a', { href: smsHref(msg) }, '💬 Text message'),
      h('a', { href: mailHref('A family challenge for you', msg) }, '✉️ Email'),
      h('button', { onclick: async () => ui.toast(await copy(link) ? 'Link copied! Paste it into a message or email.' : 'Couldn’t copy — try Text message or Email.') }, '📋 Copy link')));
}

/** A challenge link was opened. Returns true when it was a (valid) challenge and has been shown. */
export function incoming(got, recipe, game){
  const res = got && got.c ? readResults(got.c) : null;
  if(!res) return false;                                   // bad or missing results: it opens as a plain shared game
  const id = idOf(recipe), old = getChal(id);
  const c = old ? { ...old, res: merge(old.res, res), at: Date.now() } : { id, r: baseRecipe(recipe), res, mine: null, at: Date.now(), img: false };
  if(got.img && !c.img){ c.img = true; extras.put('chal.' + id, got.img); }
  putChal(c); refreshFamily();
  history.replaceState(null, '', location.pathname + location.search);
  openChallenge(c, got.img || null);
  return true;
}
/** The challenge card: who did it and how, then play (or look at the results and pass it on). */
async function openChallenge(c, embed){
  const { h } = ui, game = gameOf(c.r); if(!game) return;
  if(c.img && !embed) embed = await extras.get('chal.' + c.id);
  const others = c.res.filter(e => !sameRes(e, c.mine)), last = others[others.length - 1];
  const played = !!c.mine;
  const lead = last ? `${last.n} did this ${game.noun || 'game'} in ${fmtTime(last.t)} with ${hintWords(last.h)}${played ? '.' : ' — have a go!'}` : 'Have a go!';
  const canPlay = !(c.r.src?.t === 'img' && !embed);
  ui.dialog(h('h2', {}, played ? '🏆 Family challenge' : '🏆 A family challenge!'),
    h('p', { class:'big' }, lead),
    h('p', { class:'muted' }, ((t, d) => `${game.emoji} ${t}${t.includes(d.split(',')[0]) ? '' : ` · ${d}`}`)(game.title(c.r), game.describe(c.r))),
    c.res.length > 1 || played ? resultList(c.res, c.mine) : null,
    played ? h('p', {}, cheer(c.res, c.mine)) : h('p', { class:'muted' }, 'Take your time — there’s no clock on screen, and hints are fine.'),
    h('div', { class:'stack' },
      canPlay ? h('button', { class:'primary', autofocus:true, onclick: () => { ui.closeDialog(); ui.play(c.r, { embed, challenge: c.id }); } }, played ? `${game.emoji} Play it again` : `${game.emoji} Have a go`)
        : h('p', {}, 'The photo for this puzzle isn’t on this device any more. Open the link again to play.'),
      played ? h('button', { class:'secondary', onclick: () => withName(n => { const cur = getChal(c.id) || c;
        if(cur.mine && !cur.mine.n){ const fixed = { ...cur.mine, n }; cur.res = cur.res.map(e => sameRes(e, cur.mine) ? fixed : e); cur.mine = fixed; putChal(cur); }
        shareChallenge(cur, game, embed); }) }, '🏆 Pass it on') : null,
      h('button', { class:'secondary', onclick: () => { ui.closeDialog(); if(!played) ui.toast('It’s waiting for you under “Family challenges” on the home page.', 5000); } }, played ? 'Close' : 'Maybe later')));
}

/** Home page: the "Share my day" button and the "Family challenges" card. */
export function refreshFamily(){
  if(!ui) return;
  paintInstall();
  const day = $('#shareDayBtn'); if(day) day.classList.toggle('hidden', !doneToday().length);
  const card = $('#challengeCard'), list = load(); if(!card) return;
  card.classList.toggle('hidden', !list.length);
  const { h } = ui;
  $('#challengeRows').replaceChildren(...list.slice(0, 4).map(c => {
    const game = gameOf(c.r), title = game.title(c.r), others = c.res.filter(e => !sameRes(e, c.mine)), last = others[others.length - 1];
    const line = c.mine ? `You: ${fmtTime(c.mine.t)} · ${hintWords(c.mine.h)}${others.length ? ` · ${plural(others.length, 'other')} played` : ''}`
      : last ? `${last.n}: ${fmtTime(last.t)} · ${hintWords(last.h)}${others.length > 1 ? ` · ${others.length - 1} more` : ''}` : '';
    return h('div', { class:'chal-row' },
      h('span', { class:'continue-pic', 'aria-hidden':'true' }, game.emoji),
      h('p', {}, h('b', {}, title), h('span', { class:'muted' }, line)),
      h('button', { class: c.mine ? 'secondary' : 'primary', 'aria-label': `${c.mine ? 'See results for' : 'Play the challenge'}: ${title}`, onclick: () => openChallenge(c, null) }, c.mine ? 'Results' : 'Play ▶'));
  }));
}
export const challengeOf = id => typeof id === 'string' && /^[a-z0-9]{1,8}$/.test(id) ? id : null;

export function initFamily(opts){
  ui = opts;
  $('#installBtn')?.addEventListener('click', install);
  $('#shareDayBtn')?.addEventListener('click', shareMyDay);
  matchMedia('(display-mode: standalone)').addEventListener?.('change', paintInstall);
  paintInstall();
}
