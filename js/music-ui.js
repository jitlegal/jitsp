// The music sheet: stations, record search, tunes from a word, kept songs and the restore switch.
// The player itself lives in music.js; this file only draws the controls and keeps the sheet in step.
import { $, h, dialog, closeDialog, onDialogClose, toast, announce, kb } from './ui.js';
import { createMusic, STATIONS, PD_YEAR } from './music.js';
import { MOODS as TUNE_MOODS } from './compose.js';
import { playlists, openPlaylistsDialog } from './playlists.js';

let nowPlaying = null, musicState = 'paused', musicPanelOpen = false;
export const music = createMusic({
  onTrack: t => { nowPlaying = t; if(musicPanelOpen) musicDialog(); else if(t && musicState === 'playing' && $('#play').classList.contains('hidden')) toast(`🎵 ${t.title}${t.artist ? ' — ' + t.artist : ''}${t.year ? ` (${t.year})` : ''}`, 5000); },
  onState: s => { musicState = s; for(const b of [$('#homeMusic'), $('#playMusic')]){ const on = s === 'playing' || s === 'loading' || (s === 'offline' && music.playing); b.classList.toggle('on', on); b.setAttribute('aria-label', on ? 'Music (playing)' : 'Music'); }
    if(musicPanelOpen) musicDialog(); },
});
// Search and 'tune from a word' state survives the sheet re-drawing when a song changes.
const musicFind = { q:'', results:null, busy:false, msg:'' }, tuneWord = { text:'', mood:'calm' };
async function runMusicSearch(){
  const q = musicFind.q.trim(); if(!q || musicFind.busy) return;
  musicFind.busy = true; musicFind.msg = 'Searching the old records…'; musicDialog();
  try { musicFind.results = await music.search(q); musicFind.msg = musicFind.results.length ? `Found ${musicFind.results.length} record${musicFind.results.length === 1 ? '' : 's'} for “${q}”.` : `No records found for “${q}”. Try a different word, or just a singer’s last name.`; }
  catch { musicFind.results = null; musicFind.msg = 'The record library can’t be reached right now. Please try again in a little while.'; }
  musicFind.busy = false; if(musicPanelOpen){ musicDialog(); document.getElementById('musicFindMsg')?.focus(); }
}
function musicFindBlock(){
  const input = h('input', { id:'musicFindQ', type:'search', value: musicFind.q, autocomplete:'off', enterkeyhint:'search', maxlength:60, 'aria-describedby':'musicFindMsg',
    oninput: e => { musicFind.q = e.target.value; } });
  const res = musicFind.results;
  return [h('h3', { style:'margin:16px 0 0;font:600 20px var(--title)' }, h('span', { 'aria-hidden':'true' }, '🔎 '), 'Find a song or singer'),
    h('form', { class:'find-row', role:'search', onsubmit: e => { e.preventDefault(); runMusicSearch(); } },
      h('label', { class:'field', for:'musicFindQ' }, `Song name, singer or word (records from 1900–${PD_YEAR})`), input,
      h('button', { type:'submit', disabled: musicFind.busy }, musicFind.busy ? 'Searching…' : 'Search')),
    h('p', { id:'musicFindMsg', class:'muted', tabindex:'-1', 'aria-live':'polite' }, musicFind.msg),
    res && res.length ? h('ul', { class:'find-list', 'aria-label':'Records found' }, res.map((r, i) => {
      const kept = playlists.isKept(r), playingThis = music.playing && music.nowPlayingRef?.id === r.id;
      return h('li', {},
        h('button', { class: playingThis ? 'secondary on' : 'secondary', 'data-k': 'play-' + r.id, 'aria-pressed': String(playingThis),
          onclick: () => { music.playPlaylist(res, i); announce(`Playing ${r.title}.`); } },
          h('span', { 'aria-hidden':'true' }, '▶ '), h('b', {}, r.title), h('small', {}, [r.artist, r.year].filter(Boolean).join(' · '))),
        h('button', { class: kept ? 'secondary keep on' : 'secondary keep', 'data-k': 'keep-' + r.id, 'aria-pressed': String(kept), 'aria-label': `Keep ${r.title}`,
          onclick: () => { if(playlists.isKept(r)) playlists.unkeep(r); else { playlists.keep(r); music.cacheIfKept?.(r); } announce(playlists.isKept(r) ? 'Kept in your playlist.' : 'Removed from kept songs.'); musicDialog(); } },
          kept ? '♥' : '♡'));
    })) : null];
}
function tuneWordBlock(){
  const cur = music.word;
  const input = h('input', { id:'tuneWord', type:'text', value: tuneWord.text || cur, autocomplete:'off', maxlength:40, enterkeyhint:'go', 'aria-describedby':'tuneWordHelp',
    oninput: e => { tuneWord.text = e.target.value; } });
  const go = () => { const w = (tuneWord.text || cur).trim(); if(!w){ toast('Type a word first — a name, a date, anything!'); $('#tuneWord')?.focus(); return; }
    music.setWord(w, tuneWord.mood); tuneWord.text = ''; announce(`Playing tunes made from “${music.word}”.`); musicDialog(); };
  return [h('h3', { style:'margin:16px 0 0;font:600 20px var(--title)' }, h('span', { 'aria-hidden':'true' }, '✏️ '), 'Make a tune from any word'),
    h('p', { id:'tuneWordHelp', class:'muted' }, 'Type a name, a birthday or any word. The same word always makes the same tunes — on any phone — so you can share it with family.'),
    h('form', { class:'find-row', onsubmit: e => { e.preventDefault(); go(); } },
      h('label', { class:'field', for:'tuneWord' }, 'Your word'), input,
      h('div', { class:'chips tune-moods', role:'group', 'aria-label':'Kind of tune' }, TUNE_MOODS.map(m => h('button', { type:'button', class: m.id === tuneWord.mood ? 'on' : '', 'aria-pressed': String(m.id === tuneWord.mood), 'data-k':'mood-' + m.id,
        onclick: () => { tuneWord.mood = m.id; if(music.word) music.setWord(music.word, m.id); musicDialog(); } }, h('span', { 'aria-hidden':'true' }, (m.id === tuneWord.mood ? '✓ ' : '') + m.emoji + ' '), m.name))),
      h('button', { type:'submit' }, '▶ Play my tune')),
    cur ? h('p', {}, `Now making tunes from “${cur}”. `, h('button', { class:'linkish', style:'color:var(--ink)', onclick: () => { music.setWord(''); announce('Back to a new tune for each puzzle.'); musicDialog(); } }, 'Stop using this word')) : null];
}
export function musicDialog(){
  // Keep the reader's place when the sheet re-draws (a song changed while it was open).
  const wasOpen = musicPanelOpen && !$('#dlg').classList.contains('hidden'), ae = document.activeElement, sheet = $('#dlg .sheet');
  const focusKey = wasOpen && $('#dlgBody').contains(ae) ? (ae.dataset.k || ae.id || ae.textContent) : null, top = wasOpen ? sheet.scrollTop : 0;
  musicPanelOpen = true; onDialogClose(() => { musicPanelOpen = false; });
  buildMusicDialog();
  if(wasOpen){ sheet.scrollTop = top; if(focusKey){ const el = [...$('#dlgBody').querySelectorAll('button,input,a,[tabindex]')].find(e => (e.dataset.k || e.id || e.textContent) === focusKey); el?.focus({ preventScroll:true }); } }
}
function buildMusicDialog(){
  const on = music.playing || musicState === 'loading';
  const vol = h('input', { type:'range', min:0, max:1, step:.05, value: music.volume, 'aria-label':'Volume', 'aria-valuetext': `${Math.round(music.volume*100)} percent`,
    oninput: e => { music.setVolume(+e.target.value); e.target.setAttribute('aria-valuetext', `${Math.round(+e.target.value*100)} percent`); } });
  const groups = [['', STATIONS.filter(s => s.group !== 'nostalgia' && !s.hidden)], [`Nostalgia: real records from 1900–${PD_YEAR}`, STATIONS.filter(s => s.group === 'nostalgia' && (!s.season || s.season === new Date().getMonth() + 1))]].filter(([,l]) => l.length);
  const nowBlock = nowPlaying && on ? h('div', { class:'now record' },
      nowPlaying.image && /^https:\/\/archive\.org\//.test(nowPlaying.image) ? h('img', { src: nowPlaying.image, alt:'The original record label', loading:'lazy', onerror: e => e.target.remove() }) : null,
      h('div', {}, h('small', { class:'muted' }, musicState === 'loading' ? 'Finding a record…' : 'Now playing'),
        h('b', {}, nowPlaying.title), h('span', {}, [nowPlaying.artist, nowPlaying.year].filter(Boolean).join(' · ')),
        nowPlaying.recorded ? h('small', {}, `Recorded ${nowPlaying.recorded}`) : null,
        nowPlaying.url && /^https:\/\/archive\.org\//.test(nowPlaying.url) ? h('div', {}, h('a', { href: nowPlaying.url, target:'_blank', rel:'noopener noreferrer' }, 'About this record')) : null)) : null;
  const keepBtn = on && music.nowPlayingRef ? (() => { const ref = music.nowPlayingRef, kept = playlists.isKept(ref);
      return h('button', { class: kept ? 'secondary on' : 'secondary', 'aria-pressed': String(kept),
        onclick: () => { if(playlists.isKept(ref)) playlists.unkeep(ref); else { playlists.keep(ref); music.cacheIfKept?.(ref); } announce(playlists.isKept(ref) ? 'Song kept in your playlist.' : 'Song removed from kept songs.'); musicDialog(); } },
        kept ? '♥ Kept' : '♡ Keep this song'); })() : null;
  dialog(h('h2', {}, '🎵 Music'),
    h('div', { class:'switch' }, h('span', {}, on ? 'Music is on' : 'Music is off'),
      h('button', { class: on ? 'on' : '', 'aria-pressed': String(on), onclick: () => on ? music.stop() : music.play() }, on ? 'Turn off' : 'Turn on')),
    musicState === 'offline' ? h('p', { class:'muted' }, '📻 The old records can’t be reached right now, so gentle made-up music is playing instead. It will try again soon.') : null,
    nowBlock,
    on ? h('div', { class:'share-btns', style:'margin-top:10px' }, h('button', { class:'secondary', onclick: () => music.next() }, '⏭️ Next song'), keepBtn,
      music.nowPlayingRef?.k === 'r' ? h('button', { class:'secondary', 'data-k':'never', onclick: () => { const r = music.nowPlayingRef; if(!r) return; playlists.isKept(r) && playlists.unkeep(r); music.neverPlay(r.id); announce('Okay — that record will never play again.'); } },
        h('span', { 'aria-hidden':'true' }, '🚫 '), 'Never play this again') : null) : null,
    h('button', { class:'secondary', style:'margin-top:10px;width:100%', onclick: () => { musicPanelOpen = false; openPlaylistsDialog({ dialog, closeDialog, h, toast, announce, music }); } }, '📋 My playlists'),
    musicFindBlock(), tuneWordBlock(),
    groups.map(([label, list]) => [h('h3', { style:'margin:16px 0 0;font:600 20px var(--title)' }, label || 'Made-up music — works without internet'),
      h('div', { class:'stations chips', role:'group', 'aria-label': label || 'Made-up music' }, list.map(st => h('button', { class: st.id === music.station ? 'on' : '', 'aria-pressed': String(st.id === music.station), onclick: () => music.play(st.id) },
        h('b', {}, h('span', { 'aria-hidden':'true' }, `${st.emoji} `), st.name), h('small', {}, st.blurb))))]),
    typeof music.setRestore === 'function' ? h('div', { class:'switch' },
      h('span', {}, 'Smooth out old-record crackle', h('small', { class:'muted', style:'display:block;font-weight:400' },
        music.cleanMode === 'plain' ? 'Not available for these records — playing them as they are.' : 'Softens pops, hiss and rumble from the 100-year-old records.')),
      h('button', { class: music.restore ? 'on' : '', 'aria-pressed': String(!!music.restore), onclick: () => { music.setRestore(!music.restore); musicDialog(); } }, music.restore ? 'On' : 'Off')) : null,
    typeof music.cacheInfo === 'function' ? cacheLine() : null,
    h('label', { class:'field' }, 'Volume', vol));
}
function cacheLine(){
  const line = h('p', { class:'muted' }, 'Saved cleaned songs: checking…');
  Promise.resolve(music.cacheInfo()).then(i => { if(!i || !i.songs){ line.textContent = 'Kept old records are saved here once cleaned, so they play instantly.'; return; }
    line.replaceChildren(`Saved cleaned songs: ${i.songs} (${kb(i.bytes)}) `, h('button', { class:'linkish', style:'color:var(--ink)', onclick: async () => { await music.clearCache?.(); toast('Saved songs cleared.'); musicDialog(); } }, 'Clear')); }).catch(() => line.remove());
  return line;
}
$('#homeMusic').onclick = musicDialog;
if($('#pdYear')) $('#pdYear').textContent = PD_YEAR;     // the public-domain year moves on each January
$('#playMusic').onclick = musicDialog;
// Browsers only allow sound after a tap: resume music on the first tap if it was on last time.
if(music.enabled) addEventListener('pointerdown', function once(){ removeEventListener('pointerdown', once, true); if(!music.playing) music.play(); }, true);
