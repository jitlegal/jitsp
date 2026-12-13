// Back up & move games: a backup file or save code holds the scrapbook, games in progress, streaks,
// playlists and family challenges. Restoring treats the backup as untrusted input and only ever adds.
import { $, h, dialog, closeDialog, toast, hideToast, plural, kb, cleanText } from './ui.js';
import { settings, current, album, today, LS } from './store.js';
import { qrCanvas, shareImage, copy } from './share.js';
import { exportBackup, importBackup } from './backup.js';
import { exportPlaylists, importPlaylists } from './playlists.js';
import { exportChallenges, importChallenges } from './family.js';
import { gameOf } from './games/registry.js';
import { toCanvas, fromBlob, toBlob, picSize, sceneFor } from './pictures.js';

let shell = { show: () => {}, refreshHome: () => {} };
/** show(screenId) and refreshHome() come from the shell. */
export const initBackup = s => { shell = { ...shell, ...s }; };

/** Saves from before games existed stored the jigsaw map directly. */
export const stateOf = c => (c.g || c.state?.v) ? c.state : { v: c.sv === 2 ? 2 : 1, p: c.state };

export async function backupDialog(){
  const items = await album.all(), saved = current.all();
  const currents = await Promise.all(saved.map(async c => ({ ...c, state: stateOf(c), image: await current.image(c.g || 'jigsaw') })));
  const res = await exportBackup({ album: items, currents, streak: LS.get('jig.streak', null), settings: settings.get(), playlists: exportPlaylists(), challenges: exportChallenges() });
  const { finished, inProgress, photos, size } = res.summary;
  const what = [plural(finished, 'finished game'), inProgress ? `${inProgress} in progress` : null].filter(Boolean).join(' and ');
  const link = res.code ? location.href.split('#')[0] + '#b=' + res.code : null;
  const qr = link && qrCanvas(link, 360);
  if(qr){ qr.setAttribute('role', 'img'); qr.setAttribute('aria-label', 'Scan code that copies your games to another device'); }
  const fileIn = h('input', { type:'file', accept:'.jigsaw,application/octet-stream', hidden:true, onchange: async e => {
    const f = e.target.files[0]; e.target.value = ''; if(!f) return;
    if(f.size > 200e6){ dialog(h('h2', {}, 'Hmm'), h('p', { class:'big' }, 'That file is too large to be a backup.')); return; }
    restore(new Uint8Array(await f.arrayBuffer())); } });
  const codeIn = h('input', { type:'text', placeholder:'Paste a save code here', autocomplete:'off', 'aria-label':'Save code' });
  dialog(h('h2', {}, 'Back up & move games'),
    h('p', {}, `Your backup holds ${what || 'your settings'}${photos ? `, including ${plural(photos, 'photo')}` : ''} — just `, h('b', {}, kb(size)), '.'),
    qr ? h('div', { class:'qrbox' }, qr, h('p', {}, h('b', {}, 'Moving to a new tablet or phone?'), ' Point its camera at this square to copy everything over.')) : null,
    h('div', { class:'share-btns' },
      h('button', { class:'primary', onclick: async () => {
        const r = await shareImage(new Blob([res.bytes], { type:'application/octet-stream' }), `family-puzzles-${today()}.jigsaw`, 'My games backup');
        if(r === 'saved') toast('Backup saved to your downloads.'); } }, '💾 Save backup file'),
      res.code ? h('button', { onclick: async () => toast(await copy(link) ? 'Save code copied — paste it into an email to yourself.' : 'Couldn’t copy.') }, '📋 Copy save code') : null),
    h('h2', { style:'margin-top:22px;font-size:24px' }, 'Restore'),
    h('div', { class:'share-btns' }, h('button', { onclick: () => fileIn.click() }, '📂 Open a backup file'), fileIn),
    h('label', { class:'field' }, 'Or paste a save code', codeIn),
    h('button', { class:'secondary', style:'width:100%', onclick: () => codeIn.value.trim() && restore(codeIn.value) }, 'Restore from code'));
}

async function restore(input){
  let data;
  try{ data = await importBackup(input); }
  catch(_){ dialog(h('h2', {}, 'Hmm'), h('p', { class:'big' }, 'That doesn’t look like a backup, or it got cut off. Please try again.')); return; }
  toast('Restoring your games…', 20000);
  const have = new Set((await album.all()).map(a => a.id)); let added = 0;
  const imgOf = async (recipe, blob) => blob ? toCanvas(await fromBlob(blob), recipe.n ? picSize(recipe.n) : 1400)
    : recipe.src?.t === 'scene' ? sceneFor(recipe.src.id, recipe.src.s, recipe.n) : null;
  for(const it of data.album.slice(0, 200)){
    const game = gameOf(it.recipe), recipe = game && game.normalize(it.recipe);
    if(!recipe || !Number.isFinite(it.id) || have.has(it.id)) continue;
    try{ const img = await imgOf(recipe, it.image);
      await album.add({ id: it.id, date: cleanText(it.date, 10), title: cleanText(it.title, 80) || game.title(recipe), recipe, seconds: Math.max(0, it.seconds|0), stats: null,
        thumb: img ? await toBlob(img, .8, 480) : null, full: img ? await toBlob(img, .85, recipe.n > 100 ? 2600 : 1400) : null, embed: null });
      have.add(it.id); added++; }catch(_){}
  }
  let note = '', resumed = 0, kept = 0;
  for(const dc of (data.currents || []).slice(0, 12)){
    const game = gameOf(dc.recipe), recipe = game && game.normalize(dc.recipe);
    if(!recipe) continue;
    if(current.get(game.id)){ kept++; continue; }
    try{ const img = game.usesPicture ? await imgOf(recipe, dc.image) : null;
      if(game.usesPicture && !img) continue;
      await current.save({ recipe, state: dc.state, seconds: Math.max(0, dc.seconds|0), progress: null, image: img ? await toBlob(img, .85) : null });
      resumed++; }catch(_){}
  }
  if(resumed) note += ` ${plural(resumed, 'game')} in progress ready to continue.`;
  if(kept) note += ` Your own games in progress were kept.`;
  let songs = 0; try{ songs = importPlaylists(data.playlists) || 0; }catch(_){}
  if(songs) note += ` ${plural(songs, 'song')} added to your playlists.`;
  let chals = 0; try{ chals = importChallenges(data.challenges) || 0; }catch(_){}
  if(chals) note += ` ${plural(chals, 'family challenge')} brought over.`;
  const mine = LS.get('jig.streak', null), st = data.streak;
  if(st && typeof st === 'object' && Number.isFinite(st.total) && (!mine || st.total > (mine.total||0)))
    LS.set('jig.streak', { last: cleanText(st.last, 10) || null, count: Math.max(0, st.count|0), best: Math.max(0, st.best|0), total: Math.max(0, st.total|0) });
  if(data.settings && !settings.get().name && typeof data.settings.name === 'string') settings.set({ name: cleanText(data.settings.name, 40) });
  if(location.hash.startsWith('#b=')) history.replaceState(null, '', location.pathname + location.search);
  hideToast();
  dialog(h('h2', {}, 'All restored! 🎉'), h('p', { class:'big' }, `${plural(added, 'finished game')} added to your scrapbook.${note}`),
    h('button', { class:'primary', style:'width:100%', autofocus:true, onclick: () => { closeDialog(); shell.show('home'); } }, 'Lovely'));
  shell.refreshHome();
}

/** A '#b=' save-code link was opened: offer to copy everything over (never automatic). */
export function checkBackupLink(){
  if(!location.hash.startsWith('#b=')) return false;
  dialog(h('h2', {}, 'Copy games to this device?'), h('p', { class:'big' }, 'This will add the scrapbook and game in progress from your other device. Nothing here will be deleted.'),
    h('div', { class:'stack' }, h('button', { class:'primary', autofocus:true, onclick: () => restore(location.hash) }, 'Yes, copy them over'),
      h('button', { class:'secondary', onclick: () => { closeDialog(); history.replaceState(null, '', location.pathname + location.search); } }, 'No thanks')));
  return true;
}
