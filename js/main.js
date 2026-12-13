// The app shell: running games, the home screen, finishing, sharing, receiving links, the scrapbook
// and quiz night. Each game is a plug-in in js/games/ (see GAMES.md). Shared parts live in their own files:
//   ui.js (DOM, dialog, toasts)  pictures.js  music-ui.js  backup-ui.js  settings-ui.js  family.js  playlists.js
import { settings, current, album, streak, gameStreak, today, dayBefore, LS } from './store.js';
import { publicBase, makeLink, readLink, photoForLink, qrCanvas, shareLink, shareImage, copy, smsHref, mailHref, postcard, QR_MAX } from './share.js';
import { SCENES, paintScene, sceneName, pickScene } from './scenes.js';
import { $, h, dialog, closeDialog, onDialogClose, toast, hideToast, announce, cleanText, hashSeed, isIOS, installed, ui } from './ui.js';
import { picSize, toCanvas, fromBlob, toBlob, imageFor, sceneFor } from './pictures.js';
import { music } from './music-ui.js';
import { checkBackupLink, initBackup, stateOf } from './backup-ui.js';
import { applyLook, openSettings, ideaDialog, initSettings } from './settings-ui.js';
import { GAMES, gameOf, getGame, playable, noteOf } from './games/registry.js';
import { safePath } from './games/jigsaw.js';
import { readJoinHash } from './net.js';
import * as fam from './family.js';

const APP_VERSION = '2026.12.13-r18';                // shown in Settings so you can tell an update has arrived
const randSeed = () => (Math.random()*2**31)|0;
const SIZES = [[6,'Easy'],[12,'Relaxed'],[24,'Challenge'],[48,'Expert']];
const jigsaw = getGame('jigsaw');
/** A game's choices: its defaults, then what this person chose last time, then any fixed extras (daily games). */
const optsFor = (game, extra = {}) => ({ ...Object.fromEntries((game.options || []).map(o => [o.key, o.default])), ...(settings.get()['opts_' + game.id] || {}), ...extra });
// Each game brings its own stylesheet (GAMES.md: css); added once, at start-up, so adding a game never touches index.html.
for(const href of new Set(GAMES.flatMap(g => [].concat(g.css || []))))
  if(/^css\/[a-z0-9-]+\.css$/.test(href) && !document.querySelector(`link[href="${href}"]`)) document.head.append(h('link', { rel:'stylesheet', href }));

// ---------------- screens, dialogs, toasts, announcements ----------------
function show(id){
  for(const s of document.querySelectorAll('.screen')) s.classList.toggle('hidden', s.id !== id);
  document.body.classList.toggle('playing', id === 'play');
  if((id === 'play' || id === 'party') && !history.state?.play) history.pushState({play:1}, '');
  if(id === 'home'){ active?.inst.away?.(); refreshHome(); }      // away(): an online checkers game says goodbye when you go home
}
addEventListener('popstate', () => { if(!$('#play').classList.contains('hidden')) show('home'); else if(!$('#party').classList.contains('hidden')) partyLeave?.(); });

// ---------------- sounds ----------------
let ac;
function chime(big){
  if(!settings.get().sounds) return;
  try{ ac ||= new AudioContext();
    (big ? [523,659,784,1047] : [660,880]).forEach((f,i) => {
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i*0.09;
      o.frequency.value = f; g.gain.setValueAtTime(0.0001,t); g.gain.exponentialRampToValueAtTime(0.16,t+0.02); g.gain.exponentialRampToValueAtTime(0.0001,t+0.4);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t+0.45); });
  }catch(_){}
}

const MOODS = { seaside:'bubbly', balloons:'bubbly', tulips:'bubbly', birds:'bubbly', garden:'warm', autumn:'warm', quilt:'warm', lighthouse:'calm', night:'calm', mountains:'calm' };
const moodFor = r => r.g === 'solitaire' ? 'parlor' : r.src?.t === 'scene' ? (MOODS[r.src.id] || 'warm') : 'warm';

// ---------------- running a game ----------------
// Rings button: build the frame first, then each ring inwards (auto-advances as each ring is finished).
const ringName = n => n === 0 ? 'Edge' : `Ring ${n + 1}`;
function paintEdges(){
  const info = active?.inst.layerInfo?.(); if(!info) return;
  const label = info.ring == null ? 'Rings' : `${ringName(info.ring)} · ${info.left}`;
  $('#edgesBtn .lbl').textContent = ' ' + label;
  $('#edgesBtn').setAttribute('aria-pressed', String(info.on));
  $('#edgesBtn').setAttribute('aria-label', info.on ? `Showing only the ${ringName(info.ring).toLowerCase()} pieces, ${info.left} left. Tap to show all pieces.` : `Work ring by ring, starting with the ${info.ring == null ? 'edge' : ringName(info.ring).toLowerCase()} pieces`);
}
let active = null, thumbURL = null, starting = false;
const hooks = {
  onProgress: (n, t) => { if(active){ $('#count').textContent = active.game.progressLabel(n, t); paintEdges(); } },
  onPlace: last => { chime(last); navigator.vibrate?.(25); },
  onChange: () => active && saveProgress(),
  onComplete: () => finished(),
  startNew: recipe => startGame(recipe),                            // checkers for two: "Play again" (the other player starts)
  goHome: () => { if(history.state?.play) history.back(); else show('home'); },   // online checkers: "Back to the games"
  onTouch: () => {},
  onLayer: info => { paintEdges(); saveProgress(); if(!info.changed) return;
    if(info.ring == null){ announce('Every ring is done. All the pieces are showing again.'); toast('🎉 All rings done!', 3000); }
    else { const msg = `${ringName(info.finished)} done! Now ${ringName(info.ring).toLowerCase()} — ${info.left} pieces.`; announce(msg); toast('✨ ' + msg, 3500); } },
  onZoomable: z => { for(const b of document.querySelectorAll('.bar .zoom')) b.classList.toggle('hidden', !z || !active?.inst.zoomIn); },
  announce,
  avoidRect: () => { const t = $('#thumbBtn').getBoundingClientRect(), c = $('#stage').getBoundingClientRect();
    return t.width ? { x:t.left-c.left-10, y:t.top-c.top-10, w:t.width+20, h:t.height+20 } : null; },
};
function saveProgress(){ if(!active || active.noSave) return; current.saveState(active.game.id, active.inst.state(), active.seconds, active.inst.progress()); }

/** Start (or resume) any game from its recipe. source: a ready picture; embed: a photo from a link. */
async function startGame(recipe, { source, embed, resume, daily, challenge } = {}){
  if(starting) return; starting = true;
  try{
    const game = gameOf(recipe); if(!game){ toast('Sorry — that game isn’t available here.'); return; }
    if(!resume) countPlay(game.id);
    toast(`Getting your ${game.noun || 'game'} ready…`, 20000);
    let img = null;
    if(game.usesPicture){
      try{ img = toCanvas(source || await imageFor(recipe, embed), picSize(recipe.n)); }
      catch(_){
        if(recipe.src?.t === 'pic'){ toast("Couldn't fetch a photo just now — here's a painted picture instead.", 5000);
          recipe = { ...recipe, src:{ t:'scene', id:pickScene(randSeed()), s:randSeed() } }; img = sceneFor(recipe.src.id, recipe.src.s, recipe.n); }
        else { toast("Sorry — that picture couldn't be opened.", 5000); return; }
      }
    }
    if(active){ try{ active.inst.destroy(); }catch(_){} }
    $('#stage').replaceChildren();
    show('play');
    // the preview picture (only games that use one)
    let blob = null;
    $('#thumbBtn').classList.toggle('hidden', !img);
    if(img){
      blob = await toBlob(img, .85);
      if(thumbURL) URL.revokeObjectURL(thumbURL);
      thumbURL = URL.createObjectURL(blob); $('#thumb').src = thumbURL;
      await $('#thumb').decode().catch(()=>{});          // the tray must know where the preview sits
    }
    await new Promise(r => requestAnimationFrame(r));
    const inst = game.create($('#stage'), hooks);
    active = { game, inst, recipe, img, title: game.title(recipe, recipe.f), seconds: resume?.seconds || 0, embed: recipe.src?.t === 'img' ? embed : null, daily: daily || resume?.daily || null,
      challenge: fam.challengeOf(challenge || resume?.challenge), helps: 0, noSave: !!game.noSave?.(recipe) };   // noSave: online checkers lives between two devices
    await inst.load(recipe, { image: img, state: resume?.state });
    // toolbar: only the buttons this game supports
    $('#undoBtn').classList.toggle('hidden', !inst.undo);
    $('#tidyBtn').classList.toggle('hidden', !inst.tidy);
    $('#edgesBtn').classList.toggle('hidden', !(inst.setFilter && inst.edgesUseful)); paintEdges();
    $('#peekBtn').classList.toggle('hidden', !inst.setPeek); $('#peekBtn').setAttribute('aria-pressed', 'false');
    $('#shareNow').classList.toggle('hidden', game.shareable?.(recipe) === false);   // two-player checkers isn't sent as a link
    if(game.usesPicture) hooks.onZoomable(recipe.n >= 49); else if(!inst.zoomIn) hooks.onZoomable(false);
    const p = inst.progress(); hooks.onProgress(p.done, p.total);
    if(!resume && !active.noSave) await current.save({ recipe, state: inst.state(), seconds: 0, progress: p, image: blob, daily: active.daily, challenge: active.challenge });
    hideToast();
    const focusable = $('#stage').querySelector('[tabindex="0"], canvas, button, [role=grid]');
    focusable?.focus({ preventScroll: true });
    announce(`${active.title}. ${game.describe(recipe)}. ${game.keys || game.tip || ''}`);
    if(!resume && !LS.get('jig.tipSeen.' + game.id) && game.tip) showTip(game.tip, game.id);
    if(location.hash.startsWith('#p=')) history.replaceState(history.state, '', location.pathname + location.search);
    music.setContext?.({ seed: recipe.k ?? recipe.s ?? 0, mood: moodFor(recipe), title: active.title });
  } finally { starting = false; }
}

// First-time tip: a short "How to play" card before play starts, so nothing moves under the player's finger later.
function showTip(text, id){
  dialog(h('h2', {}, 'How to play'), h('p', { class:'big' }, text),
    h('button', { class:'primary', style:'width:100%', autofocus:true, onclick: () => { LS.set('jig.tipSeen.' + id, 1); closeDialog(); } }, 'Got it'));
}

// gentle clock: only counts while a game is on screen
setInterval(() => {
  if(!active || active.inst.done || document.hidden || $('#play').classList.contains('hidden')) return;
  active.seconds++; if(active.seconds % 10 === 0) saveProgress();
}, 1000);

// ---------------- play bar ----------------
// The game area always starts right below the toolbar, however tall it wraps (phones, larger text).
new ResizeObserver(() => { const hgt = Math.ceil($('.bar').getBoundingClientRect().height);
  if(!hgt) return; document.documentElement.style.setProperty('--bar-h', hgt + 'px');
  if(active && !$('#play').classList.contains('hidden')) active.inst.resize(); }).observe($('.bar'));
$('#homeBtn').onclick = () => {
  const go = () => { if(history.state?.play) history.back(); else show('home'); }, ask = active?.inst.leaveQuestion?.();
  if(!ask) return go();                                             // online checkers asks first: the other player is told
  dialog(h('h2', {}, ask), h('div', { class:'stack' }, h('button', { class:'primary', autofocus:true, onclick: () => { closeDialog(); go(); } }, 'Yes, leave'),
    h('button', { class:'secondary', onclick: closeDialog }, 'Keep playing')));
};
$('#peekBtn').onclick = () => { const i = active?.inst; if(!i?.setPeek) return; const on = !i.peek; i.setPeek(on); $('#peekBtn').setAttribute('aria-pressed', String(on)); announce(on ? 'Showing the picture faintly on the board.' : 'Picture hidden.'); };
// tap the preview to tuck it away into a small corner button (and back); remembered between games
const paintThumb = () => { const small = !!LS.get('jig.thumbSmall'); $('#thumbBtn').classList.toggle('tucked', small);
  $('#thumbBtn').setAttribute('aria-label', small ? 'Show the finished picture' : 'Hide the finished picture'); };
$('#thumbBtn').onclick = () => { LS.set('jig.thumbSmall', !LS.get('jig.thumbSmall')); paintThumb(); active?.inst.resize?.(); };
paintThumb();
$('#tidyBtn').onclick = () => { if(active?.inst.tidy){ active.inst.tidy(); saveProgress(); announce('Pieces tidied, edge pieces closest to the board.'); } };
$('#undoBtn').onclick = () => active?.inst.undo?.();
$('#edgesBtn').onclick = () => { const i = active?.inst; if(!i?.setFilter) return; const on = i.filter !== 'edges'; i.setFilter(on ? 'edges' : null); paintEdges(); saveProgress();
  const info = i.layerInfo(); announce(on ? `Showing only the ${ringName(info.ring).toLowerCase()} pieces — ${info.left} to place. The next ring opens by itself when you finish.` : 'Showing all pieces again.'); };
$('#helpBtn').onclick = () => { if(!active) return; active.helps = (active.helps || 0) + 1; active.inst.help(); };   // counted for family challenges (games without their own hint count)
$('#zoomIn').onclick = () => active?.inst.zoomIn?.();
$('#zoomOut').onclick = () => active?.inst.zoomOut?.();
$('#seeAll').onclick = () => active?.inst.showAll?.();
$('#shareNow').onclick = () => active && shareDialog(active, false);
let resizeT;
addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => { if(active && !$('#play').classList.contains('hidden')) active.inst.resize(); }, 150); });

// ---------------- finishing ----------------
async function finished(){
  const g = active; if(!g || g.finished) return; g.finished = true;
  const name = settings.get().name, isDaily = g.game.id === 'jigsaw' && (g.recipe.d === today() || g.recipe.d === dayBefore(today()));
  const st = isDaily ? streak.complete(g.recipe.d) : g.daily && (g.daily === today() || g.daily === dayBefore(today())) ? gameStreak(g.game.id).complete(g.daily) : null;
  if(!g.noSave) current.clear(g.game.id);
  fam.recordFinish(g, !!st);                              // today's details (Share my day) + this player's challenge result
  const fp = fam.finishParts(g, !!st);
  const pic = g.img || g.inst.snapshot?.() || null;
  if(pic) g.pic = pic;
  // save to the scrapbook in the background: the celebration should never wait for image encoding
  (async () => { try{ await album.add({ id: Date.now(), date: today(), title: g.title, recipe: g.recipe, seconds: g.seconds, stats: g.inst.stats?.() || null,
    thumb: pic ? await toBlob(pic, .8, 480) : null, full: pic ? await toBlob(pic, .85, g.recipe.n > 100 ? 2600 : 1400) : null, embed: g.embed || null }); }catch(_){} })();
  setTimeout(async () => {
    // picture games show their picture; others show their snapshot canvas directly (no slow image encoding)
    let picEl = null;
    if(g.img && thumbURL) picEl = h('img', { class:'win-pic', src: thumbURL, alt: g.title });
    else if(pic){ picEl = pic; pic.classList.add('win-pic'); pic.setAttribute('role', 'img'); pic.setAttribute('aria-label', `The finished ${g.game.noun}`); }
    dialog(
      celebrate(),
      h('h2', {}, name ? `Wonderful, ${name}!` : 'Wonderful!'),
      picEl,
      h('p', { class:'big' }, g.game.finishText(g.recipe, g.seconds, g.inst.stats?.() || {})),
      fp.block,
      st ? h('p', {}, st.count > 1 ? `🔥 That's ${st.count} days in a row!` : `🔥 Today’s ${isDaily ? 'puzzle' : g.game.id === 'solitaire' ? 'deal' : g.game.noun} is done. See you tomorrow for a new one!`) : null,
      h('div', { class:'stack' },
        g.game.shareable?.(g.recipe) === false ? null : h('button', { class:'primary', autofocus:true, onclick: () => shareDialog(g, true) }, '💌 Share with family'),
        ...fp.buttons,
        h('button', { class: g.game.shareable?.(g.recipe) === false ? 'primary' : 'secondary', autofocus: g.game.shareable?.(g.recipe) === false, onclick: () => { closeDialog(); anotherOfSame(g); } }, `${g.game.emoji} Another ${g.game.noun}`),
        h('button', { class:'secondary', onclick: () => { closeDialog(); show('home'); } }, '🏠 Choose a different game'),
        h('button', { class:'secondary', onclick: closeDialog }, g.game.usesPicture ? '🖼️ Look at the finished picture' : '👀 Look at the finished game')));
    announce(`Finished! ${g.game.finishText(g.recipe, g.seconds, g.inst.stats?.() || {})} ${fam.finishSay(g)}`);
    chime(true);
  }, 450);
}

/** A short, gentle burst of confetti (skipped when "less movement" is on). */
function celebrate(){
  if(document.documentElement.dataset.motion === 'reduce') return null;
  const box = h('div', { class:'confetti', 'aria-hidden':'true' });
  for(let i = 0; i < 28; i++){ const s = h('span', { class:'c' + (i % 6) }); s.style.left = (Math.random()*100).toFixed(1) + '%';
    s.style.animationDelay = (Math.random()*0.6).toFixed(2) + 's'; s.style.setProperty('--drift', ((Math.random()-.5)*160).toFixed(0) + 'px'); box.append(s); }
  setTimeout(() => box.remove(), 3200); return box;
}
/** Finish screen: start another of the same game straight away, with the same choices. */
function anotherOfSame(g){
  if(g.game.id === 'jigsaw'){
    const sc = pickScene(randSeed());
    return startGame(newJigsaw({ t:'scene', id: sc, s: randSeed() }, g.recipe.n));
  }
  if(g.inst.again?.()) return;                                      // two-player checkers: the same two play again
  startGame(g.game.newRecipe(randSeed(), { ...optsFor(g.game), ...(g.game.againOpts?.(g.recipe) || {}) }));
}

// ---------------- sharing ----------------
function shareDialog(g, done){
  const s = settings.get(), isPhoto = g.recipe.src?.t === 'img';
  let embed = isPhoto ? (g.embed || (g.img && photoForLink(g.img))) : null;
  if(isPhoto) g.embed = embed;
  if(isPhoto && !embed){ dialog(h('h2', {}, 'Sorry'), h('p', {}, "That photo is too detailed to fit in a link. Try a painted picture or a different photo.")); return; }
  const noun = g.game.noun || 'game';
  const nameIn = h('input', { type:'text', value: s.name, placeholder:'e.g. Grandma Jo', autocomplete:'name', maxLength: 40 });
  const noteIn = h('input', { type:'text', placeholder:'e.g. Thinking of you!', maxLength: 120 });
  const qrSlot = h('div'), sms = h('a', {}, '💬 Text message'), mail = h('a', {}, '✉️ Email');
  let link = '';
  if(!publicBase()) toast('Sharing works from the app’s web address, not from this computer’s test copy.', 6000);
  const update = () => {
    const name = nameIn.value.trim(), note = noteIn.value.trim();
    link = makeLink({ ...playable(g.recipe), ...(name ? { f:name } : {}), ...(note ? { note } : {}) }, embed);
    const msg = `${name || 'Someone'} sent you a ${noun}${note ? ` — “${note}”` : ''}. Tap to play: ${link}`;
    sms.href = smsHref(msg); mail.href = mailHref(`${name || 'Someone'} sent you a ${noun}`, msg);
    const qr = qrCanvas(link, 360);
    if(qr){ qr.setAttribute('role', 'img'); qr.setAttribute('aria-label', 'Scan code that opens this game on another phone'); }
    qrSlot.replaceChildren(qr
      ? h('div', { class:'qrbox' }, qr, h('p', {}, h('b', {}, 'In the same room?'), ' They can point their phone camera at this square to open it.'))
      : h('p', { class:'muted' }, link.length > QR_MAX ? '📷 Your photo travels inside the link itself — nothing is uploaded anywhere. It’s too big for a scan code, so send it by message or email.' : ''));
  };
  nameIn.oninput = () => { settings.set({ name: nameIn.value.trim() }); update(); };
  noteIn.oninput = update; update();
  const text = () => `${nameIn.value.trim() || 'Someone'} sent you a ${noun}`;
  dialog(
    h('h2', {}, `Send this ${noun} to family`),
    h('p', { class:'muted' }, `They’ll get the very same ${noun}: “${g.title}”, ${g.game.describe(g.recipe)}.`),
    h('label', { class:'field' }, 'Your name', nameIn),
    h('label', { class:'field' }, 'A little note (optional)', noteIn),
    qrSlot,
    h('div', { class:'share-btns' },
      navigator.share ? h('button', { class:'primary', onclick: async () => { const r = await shareLink({ title: g.game.name, text: text(), url: link }); if(r==='copied') toast('Link copied — paste it into a message.'); } }, '📤 Send…') : null,
      sms, mail,
      h('button', { onclick: async () => toast(await copy(link) ? 'Link copied! Paste it into a message or email.' : 'Couldn’t copy — try Text message or Email.') }, '📋 Copy link'),
      done && (g.img || g.pic) ? h('button', { onclick: async () => {
        const blob = await postcard({ image: g.img || g.pic, name: nameIn.value.trim(), pieces: g.recipe.n, seconds: g.seconds, title: g.title, link: link.length <= QR_MAX ? link : null,
          line: g.game.finishText(g.recipe, g.seconds, g.stats || g.inst?.stats?.() || {}) });
        const r = await shareImage(blob, 'finished.jpg', text());
        if(r === 'saved') toast('Postcard saved to your downloads.'); } }, '🖼️ Postcard') : null));
}

// ---------------- receiving a shared game ----------------
function checkIncoming(){
  const got = readLink(); if(!got) return;
  const game = gameOf(got.raw), recipe = game && game.normalize(got.raw);
  if(!recipe){ toast('That link doesn’t open a game this app knows.'); history.replaceState(null, '', location.pathname + location.search); return; }
  if(fam.incoming(got, recipe, game)) return;             // a family challenge (results checked strictly; bad ones open as a plain game)
  const from = cleanText(got.raw.f, 40), note = cleanText(noteOf(got.raw), 120);
  if(from) recipe.f = from;
  dialog(
    h('h2', {}, `💌 ${from || 'Someone'} sent you a ${game.noun}!`),
    note ? h('p', { class:'big' }, `“${note}”`) : null,
    h('p', {}, `${game.title(recipe, from)} · ${game.describe(recipe)}`),
    h('div', { class:'stack' },
      h('button', { class:'primary', autofocus:true, onclick: () => { closeDialog(); startGame(recipe, { embed: got.img }); } }, 'Start playing'),
      h('button', { class:'secondary', onclick: () => { closeDialog(); history.replaceState(null, '', location.pathname + location.search); } }, 'Maybe later')));
}
// ---------------- play together (quiz night over WebRTC; loaded only when used) ----------------
let partyLeave = null, partyLeaveQ = '';
const partyUI = () => ({ ...ui, settings, qrCanvas, copy,
  show: (id, { title, onLeave, leaveQ }) => { $('#partyTitle').textContent = title; partyLeave = onLeave; partyLeaveQ = leaveQ || ''; show('party'); $('#partyStage').focus?.(); return $('#partyStage'); },
  onExit: () => { partyLeave = null; show('home'); if(history.state?.play) history.back(); } });   // home first: the back step alone left the party screen showing
$('#partyLeave').onclick = () => dialog(h('h2', {}, partyLeaveQ || 'Leave quiz night?'), h('div', { class:'stack' },
  h('button', { class:'primary', autofocus:true, onclick: () => { closeDialog(); partyLeave?.(); } }, 'Yes, leave'),
  h('button', { class:'secondary', onclick: closeDialog }, 'Stay')));
$('#partyHost').onclick = async () => (await import('./party.js')).openPartyHost(partyUI());
$('#partyJoin').onclick = async () => (await import('./party.js')).openPartyJoin(partyUI(), null);
function checkPartyLink(){
  const j = readJoinHash(); if(!j) return false;
  history.replaceState(null, '', location.pathname + location.search);      // the room password leaves the address bar
  import('./party.js').then(m => m.openPartyJoin(partyUI(), j.password ? j : null));
  return true;
}
addEventListener('hashchange', () => checkCheckersLink() || checkPartyLink() || checkBackupLink() || checkIncoming());

// ---------------- checkers for two (js/checkers-net.js, loaded only when used) ----------------
// "Someone next to me" asks for names; "A family member far away" opens a room like quiz night's (code, link, QR).
const twoUI = () => ({ ...partyUI(), guardNew, startGame: (r, o) => startGame(r, o),
  openQuizJoin: link => import('./party.js').then(m => m.openPartyJoin(partyUI(), link)) });
/** '#cj=HX7K2M': an invitation to a game of checkers (code only: the host lets the person in by name). */
function checkCheckersLink(){
  const m = /^#cj=([A-Za-z0-9-]{6,7})$/.exec(location.hash); if(!m) return false;
  history.replaceState(null, '', location.pathname + location.search);
  import('./checkers-net.js').then(n => n.openJoin(twoUI(), m[1]));
  return true;
}
// A checkers code typed into quiz night's "Join a game": once the host has let them in, hand them over to checkers.
addEventListener('fp-net-game', e => {
  const d = e.detail; if(d?.game !== 'checkers' || typeof d.code !== 'string' || typeof d.password !== 'string') return;
  const go = () => import('./checkers-net.js').then(n => n.joinApproved(twoUI(), d));
  const back = !!history.state?.play;
  partyLeave?.();                                                   // quiz night's guest steps out (and says goodbye)
  if(back) addEventListener('popstate', () => setTimeout(go, 0), { once: true }); else go();
});

// ---------------- choosing a jigsaw ----------------
function chooseSize(then){
  const cur = settings.get().pieces;
  const pick = n => { settings.set({ pieces:n }); closeDialog(); then(n); };
  // granular 100–1000 for a real challenge, with big ± buttons because sliders are fiddly for shaky hands
  let big = cur >= 100 ? cur : 250;
  const num = h('div', { class:'count', 'aria-hidden':'true' }), mood = h('div', { class:'muted' });
  const range = h('input', { type:'range', min:100, max:1000, step:10, value:big, 'aria-label':'Number of pieces',
    oninput: e => { big = +e.target.value; paint(); } });
  const go = h('button', { class:'primary', style:'width:100%', onclick: () => pick(big) });
  const nudge = d => () => { big = Math.min(1000, Math.max(100, big + d)); range.value = big; paint(); announce(`${big} pieces`); };
  function paint(){
    num.textContent = `${big} pieces`; range.setAttribute('aria-valuetext', `${big} pieces`);
    mood.textContent = big <= 200 ? 'A relaxing afternoon' : big <= 500 ? 'A cosy weekend project' : 'A real classic — take your time';
    go.textContent = `Start with ${big} pieces`;
  }
  paint();
  dialog(h('h2', {}, 'How many pieces?'),
    h('p', { class:'muted' }, innerWidth < 600 ? 'Fewer pieces means bigger pieces. On a phone, 6 or 12 is most comfortable.' : 'Fewer pieces means bigger pieces.'),
    h('div', { class:'sizes', role:'group', 'aria-label':'Quick choices' }, SIZES.map(([n, label]) =>
      h('button', { class: n===cur ? 'on' : '', 'aria-pressed': String(n===cur), onclick: () => pick(n) }, String(n), h('small', {}, label)))),
    h('div', { class:'big-size', role:'group', 'aria-label':'A bigger challenge, 100 to 1000 pieces' },
      h('h3', {}, 'A bigger challenge'),
      num, mood,
      h('div', { class:'row' }, h('button', { onclick: nudge(-50), 'aria-label':'50 fewer pieces' }, '−'), range, h('button', { onclick: nudge(50), 'aria-label':'50 more pieces' }, '+')),
      h('p', { class:'muted' }, 'Big puzzles use a larger table: pinch or use ➕ ➖ to zoom, and drag the empty table to look around. Best on a tablet or computer.'),
      go));
}
const today$ = () => { const seed = hashSeed(today());
  return { g:'jigsaw', src:{ t:'scene', id: pickScene(seed), s: seed }, n: settings.get().pieces, k: seed ^ 0x2545F491, d: today() }; };
const newJigsaw = (src, n) => jigsaw.newRecipe(randSeed(), { src, n });

// Never silently replace a game in progress. Each game has its own save, so only the same game can be replaced.
function guardNew(id, go){
  const c = current.get(id); if(!c || !gameOf(c.recipe)) return go();
  const game = gameOf(c.recipe);
  dialog(h('h2', {}, `Start a new ${game.noun}?`), h('p', { class:'big' }, `You have a ${game.noun} in progress. Starting a new one will replace it. Your other games are kept.`),
    h('div', { class:'stack' }, h('button', { class:'primary', autofocus:true, onclick: () => { closeDialog(); resumeGame(id); } }, `Keep going with my ${game.noun}`),
      h('button', { class:'secondary', onclick: () => { closeDialog(); go(); } }, 'Start the new one')));
}
$('#todayBtn').onclick = () => guardNew('jigsaw', () => startGame(today$()));
// Daily games: the date (and the game) pick the seed, so everyone gets the same game today.
// A game joins by having a `daily` field: the fixed choices for the daily one (GAMES.md).
const DAILY = GAMES.filter(g => g.id !== 'jigsaw' && g.daily && typeof g.daily === 'object').map(g => g.id);
function startDaily(g){
  guardNew(g.id, () => startGame(g.newRecipe(hashSeed(today() + g.id), optsFor(g, g.daily)), { daily: today() }));
}
$('#photoBtn').onclick = () => $('#file').click();
$('#file').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if(!f) return;
  if(f.size > 40e6){ toast('That photo is too large to open.'); return; }
  let img; try{ img = await fromBlob(f); }catch(_){ toast("Sorry — that photo couldn't be opened."); return; }
  chooseSize(n => guardNew('jigsaw', () => startGame(newJigsaw({ t:'img' }, n), { source: img })));
};
$('#paintBtn').onclick = () => {
  const grid = h('div', { class:'pics' });
  for(const sc of SCENES){
    const seed = randSeed(), c = paintScene(sc.id, seed, 320, 240);
    c.setAttribute('aria-hidden', 'true');
    grid.append(h('button', { onclick: () => chooseSize(n => guardNew('jigsaw', () => startGame(newJigsaw({ t:'scene', id: sc.id, s: seed }, n)))) },
      c, h('span', {}, h('span', { 'aria-hidden':'true' }, sc.emoji + ' '), sc.name)));
  }
  dialog(h('h2', {}, 'Painted pictures'), h('p', { class:'muted' }, 'Each one is freshly painted — no two are ever the same.'), grid);
};
$('#surpriseBtn').onclick = async () => {
  toast('Finding a lovely photo…', 15000);
  let pick = null;
  try{
    const r = await fetch(`https://picsum.photos/v2/list?page=${1 + (Math.random()*10|0)}&limit=100`);
    const list = (await r.json()).filter(p => p && Number.isFinite(+p.id) && p.width >= p.height);
    pick = list[(Math.random()*list.length)|0];
  }catch(_){}
  hideToast();
  const src = pick ? { t:'pic', id: +pick.id, a: cleanText(String(pick.author), 40) } : { t:'scene', id: pickScene(randSeed()), s: randSeed() };
  if(!pick) toast("No internet photo right now — here's a painted picture instead.", 5000);
  chooseSize(n => guardNew('jigsaw', () => startGame(newJigsaw(src, n))));
};
let family = [];
fetch('photos.json').then(r => r.ok ? r.json() : []).then(l => { family = (Array.isArray(l) ? l : []).map(x => typeof x === 'string' ? { src:x } : x).filter(x => x && safePath(x.src)); $('#familyBtn').classList.toggle('hidden', !family.length); }).catch(()=>{});
$('#familyBtn').onclick = () => dialog(h('h2', {}, 'Family album'), h('div', { class:'pics' }, family.map(p =>
  h('button', { onclick: () => chooseSize(n => startGame(newJigsaw({ t:'album', u: p.src, ...(p.title ? { c: cleanText(String(p.title), 60) } : {}) }, n))) },
    h('img', { src: p.src, alt: '', loading:'lazy' }), h('span', {}, cleanText(String(p.title || 'Family photo'), 60))))));

// ---------------- other games: tiles + options from the registry ----------------
// Options use native radio buttons (styled as big buttons): selection is handled by the browser itself,
// so it works on every device, by touch, mouse, keyboard (arrow keys) and screen reader.
function gameOptions(game){
  const saved = settings.get()['opts_' + game.id] || {};
  const groups = (game.options || []).map(o => {
    const cur = o.key in saved && o.choices.some(([v]) => v === saved[o.key]) ? saved[o.key] : o.default;
    return h('fieldset', { class:'opt-group' }, h('legend', {}, o.label),
      h('div', { class: o.choices.length > 4 ? 'opt-chips' : 'stack' }, o.choices.map(([v, label], i) =>
        h('label', { class:'choice' }, h('input', { type:'radio', name:'opt-' + o.key, value: String(i), checked: v === cur }), h('span', {}, label)))));
  });
  const read = () => Object.fromEntries((game.options || []).map(o => {
    const el = $('#dlgBody').querySelector(`input[name="opt-${o.key}"]:checked`);
    return [o.key, el ? o.choices[+el.value][0] : o.default];
  }));
  dialog(h('h2', {}, `${game.name}`), h('p', { class:'muted' }, game.blurb),
    game.tip ? h('details', { class:'how-to' }, h('summary', {}, 'How to play'), h('p', {}, game.tip), game.keys ? h('p', { class:'muted' }, 'With a keyboard: ' + game.keys) : null) : null,
    groups,
    h('div', { class:'sticky-go' }, h('button', { class:'primary', onclick: async () => {
      const chosen = read();
      settings.set({ ['opts_' + game.id]: chosen }); closeDialog();
      toast(`Shuffling…`, 8000); await new Promise(r => setTimeout(r, 30));
      const recipe = game.newRecipe(randSeed(), chosen);
      if(game.setup?.(recipe, twoUI())){ hideToast(); return; }        // checkers for two sets up its players first
      guardNew(game.id, () => startGame(recipe));
    } }, `Start ${game.name}`)));
}
// Most-played games come first, so the ones a person loves are always near the top (ties keep the usual order).
const plays = () => { const p = LS.get('jig.plays'); return p && typeof p === 'object' ? p : {}; };
const countPlay = id => { const p = plays(); p[id] = Math.min(1e6, (+p[id] || 0) + 1); LS.set('jig.plays', p); };
function renderGameTiles(){
  const p = plays(), order = GAMES.filter(g => g.id !== 'jigsaw').map((g, i) => [g, +p[g.id] || 0, i]).sort((a, b) => b[1] - a[1] || a[2] - b[2]).map(x => x[0]);
  $('#gameTiles').replaceChildren(...order.map(g =>
    h('button', { class:'tile', onclick: () => gameOptions(g) }, h('span', { 'aria-hidden':'true' }, g.emoji), g.name)));
}

// ---------------- scrapbook ----------------
$('#albumBtn').onclick = async () => {
  const items = (await album.all()).filter(it => gameOf(it.recipe));
  if(!items.length){ dialog(h('h2', {}, 'My scrapbook'), h('p', { class:'big' }, 'Puzzles and games you finish will be kept here.')); return; }
  const urls = [];
  onDialogClose(() => urls.forEach(u => URL.revokeObjectURL(u)));
  dialog(h('h2', {}, 'My scrapbook'), h('p', { class:'muted' }, `${items.length} finished so far. Tap one to play it again or share it.`),
    h('div', { class:'pics' }, items.map(it => { const game = gameOf(it.recipe), u = it.thumb ? URL.createObjectURL(it.thumb) : null; if(u) urls.push(u);
      return h('button', { onclick: () => albumItem(it) },
        u ? h('img', { src:u, alt:'' }) : h('div', { class:'continue-pic', style:'width:100%;height:auto;aspect-ratio:4/3', 'aria-hidden':'true' }, game.emoji),
        h('span', {}, it.title), h('span', { class:'meta' }, `${new Date(it.id).toLocaleDateString()} · ${game.describe(it.recipe)}`)); })));
};
async function albumItem(it){
  const game = gameOf(it.recipe);
  const img = it.full ? toCanvas(await fromBlob(it.full), game.usesPicture ? picSize(it.recipe.n) : 1400) : null;
  const g = { game, recipe: it.recipe, img: game.usesPicture ? img : null, pic: img, title: it.title, seconds: it.seconds, stats: it.stats, embed: it.embed };
  dialog(h('h2', {}, it.title), img ? h('img', { class:'win-pic', src: img.toDataURL('image/jpeg', .7), alt: it.title }) : null,
    h('div', { class:'stack' },
      h('button', { class:'primary', onclick: () => { closeDialog(); const r = playable(it.recipe);
        startGame(game.usesPicture ? { ...r, k: randSeed() } : r, game.usesPicture ? { source: img } : {}); } }, `${game.emoji} Play it again`),
      h('button', { class:'secondary', onclick: () => shareDialog(g, true) }, '💌 Share with family'),
      h('button', { class:'secondary', onclick: async () => { await album.remove(it.id); closeDialog(); toast('Removed from your scrapbook.'); } }, '🗑️ Remove')));
}

async function resumeGame(id){
  const c = current.get(id); if(!c){ refreshHome(); return; }
  const game = gameOf(c.recipe); const recipe = game && game.normalize(c.recipe);
  if(!recipe){ current.clear(id); refreshHome(); return; }
  if(c.recipe.f) recipe.f = cleanText(c.recipe.f, 40);
  let source;
  if(game.usesPicture){ const blob = await current.image(id); if(!blob){ current.clear(id); refreshHome(); return; } source = await fromBlob(blob); }
  startGame(recipe, { source, resume: { ...c, state: stateOf(c) } });
}

// ---------------- keeping saved data safe ----------------
// Safari can clear a website's storage after ~7 days unused unless it's on the Home Screen (see ui.js isIOS/installed).
navigator.storage?.persist?.().catch(() => {});                // ask the browser to keep our data (honoured by Chrome/Android)
$('#keepSafeOk').onclick = () => { LS.set('jig.keepSafeSeen', 1); $('#keepSafe').classList.add('hidden'); $('#pickHeading').focus(); };

// ---------------- home ----------------
async function refreshHome(){
  const { name } = settings.get(), hr = new Date().getHours();
  $('#greet').textContent = `${hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening'}${name ? ', ' + name : ''}!`;
  const t = today$(), cv = $('#todayPic');
  if(cv.dataset.day !== t.d){ const p = paintScene(t.src.id, t.src.s, 480, 360); cv.getContext('2d').drawImage(p, 0, 0, 480, 360); cv.dataset.day = t.d; }
  $('#todayName').textContent = sceneName(t.src.id);
  cv.setAttribute('aria-label', `Preview of today's painted picture: ${sceneName(t.src.id)}`);
  const st = streak.get(), done = streak.doneToday();
  $('#streakText').textContent = done ? `✓ Done today${st.count > 1 ? ` — 🔥 ${st.count} days in a row` : ''}. A new one arrives tomorrow.`
    : st.count > 0 ? `🔥 ${st.count} day${st.count>1?'s':''} in a row — keep it going!` : 'A new painted picture every day.';
  $('#todayBtn').textContent = done ? 'Play it again' : 'Start today’s puzzle';
  const finishedCount = (await album.all()).length;
  $('#scrapNote').textContent = finishedCount === 1 ? 'Your first finished game is here — look back at it, share it, or play it again.' : finishedCount ? `${finishedCount} finished so far — look back at them, share one, or play one again.` : 'Everything you finish is kept here, to look back on or play again.';
  $('#keepSafe').classList.toggle('hidden', !(isIOS && !installed() && !LS.get('jig.keepSafeSeen') && (current.all().length || (await album.all()).length)));
  const dailies = DAILY.map(getGame).filter(Boolean);
  $('#dealCard').classList.toggle('hidden', !dailies.length);
  // one compact tile per daily game: tap to play; a tick once it's done, the streak while it's going
  $('#dailyRows').replaceChildren(...dailies.map(g => { const st = gameStreak(g.id), s = st.get(), done = st.doneToday();
    const note = done ? `✓ Done${s.count > 1 ? ` · 🔥 ${s.count}` : ''}` : s.count > 0 ? `🔥 ${s.count} day${s.count>1?'s':''}` : '';
    const said = done ? `done today${s.count > 1 ? `, ${s.count} days in a row` : ''}, play again` : s.count > 0 ? `${s.count} day${s.count>1?'s':''} in a row` : 'not played yet';
    return h('button', { class: 'daily-tile' + (done ? ' done' : ''), 'aria-label': `Today's ${g.name}: ${said}`, onclick: () => startDaily(g) },
      h('span', { class:'emoji', 'aria-hidden':'true' }, g.emoji), h('b', { 'aria-hidden':'true' }, g.name), note ? h('span', { class:'note', 'aria-hidden':'true' }, note) : null); }));
  renderGameTiles();
  fam.refreshFamily();
  const saved = current.all().filter(c => gameOf(c.recipe));
  $('#continueCard').classList.toggle('hidden', !saved.length);
  const urls = [];
  const rows = await Promise.all(saved.map(async c => {
    const game = gameOf(c.recipe), id = game.id;
    let prog = c.progress;
    if(!prog && id === 'jigsaw'){ const vals = Object.values(c.state?.p || c.state || {}); prog = { done: vals.filter(v => v && v[2]).length, total: vals.length }; }
    const title = game.title(c.recipe, c.recipe.f);
    let pic = h('span', { class:'continue-pic', 'aria-hidden':'true' }, game.emoji);
    if(game.usesPicture){ const blob = await current.image(id); if(blob){ const u = URL.createObjectURL(blob); urls.push(u); pic = h('span', { class:'continue-pic', 'aria-hidden':'true' }, h('img', { src:u, alt:'' })); } }
    return h('div', { class:'continue-row' }, pic,
      h('p', { class:'big' }, title, prog ? h('span', { class:'muted' }, ` — ${game.progressLabel(prog.done, prog.total)}`) : null),
      h('button', { class:'primary', 'aria-label': `Keep going with ${title}`, onclick: () => resumeGame(id) }, 'Keep going ▶'));
  }));
  $('#continueRows').replaceChildren(...rows);
  setTimeout(() => urls.forEach(u => URL.revokeObjectURL(u)), 60000);
}

// ---------------- start-up ----------------
applyLook();
$('#openSettings').onclick = openSettings;
$('#ideaLink').onclick = ideaDialog;
initSettings({ refreshHome, active: () => active, version: APP_VERSION });
initBackup({ show, refreshHome });
fam.initFamily({ ...ui, daily: DAILY,
  play: (recipe, opts) => guardNew(gameOf(recipe)?.id, () => startGame(recipe, opts)) });
renderGameTiles();
show('home');
// a reload during quiz night rejoins the same game (host reopens the room; players keep their scores)
let partyResumed = false;
try{ partyResumed = !location.hash && !!(sessionStorage.getItem('fp-party-host') || sessionStorage.getItem('fp-party-guest')); }catch(_){}
// …and a reload during a game of checkers with someone far away picks it up again
let ckResumed = false;
try{ ckResumed = !location.hash && !!(sessionStorage.getItem('fp-ck-host') || sessionStorage.getItem('fp-ck-guest')); }catch(_){}
if(ckResumed) import('./checkers-net.js').then(m => m.resume(twoUI()) || show('home'));
else if(partyResumed) import('./party.js').then(m => m.resumeParty(partyUI()) || show('home'));
else if(!checkCheckersLink() && !checkPartyLink() && !checkBackupLink()) checkIncoming();
if('serviceWorker' in navigator && location.protocol === 'https:'){
  const hadController = !!navigator.serviceWorker.controller; let reloaded = false;
  // a new version took over: reload once so the update shows immediately (never on the very first install)
  navigator.serviceWorker.addEventListener('controllerchange', () => { if(hadController && !reloaded && !active){ reloaded = true; location.reload(); } });
  navigator.serviceWorker.register('sw.js').then(r => r.update()).catch(()=>{});
}
// for automated tests
window.__jig = { get puzzle(){ return active?.inst.engine; }, get game(){ return active; }, makeLink, readLink };
