// Settings (name, text size, contrast, movement, table, sounds), the look they apply, and "Share an idea".
import { $, h, dialog, closeDialog, onDialogClose, toast, announce, isIOS, installed } from './ui.js';
import { settings, LS } from './store.js';
import { musicDialog } from './music-ui.js';
import { backupDialog } from './backup-ui.js';
import { installRow } from './family.js';

let shell = { refreshHome: () => {}, active: () => null, version: '' };
/** refreshHome(), active() (the game on screen, for "Share an idea" context) and version come from the shell. */
export const initSettings = s => { shell = { ...shell, ...s }; };

/** Apply the look & feel choices to the whole page (CSS reads these). */
export function applyLook(){
  const s = settings.get(), d = document.documentElement;
  d.style.setProperty('--ui-zoom', s.textScale || 1);
  d.style.setProperty('--card-scale', s.textScale || 1);
  if(s.contrast === 'high') d.dataset.contrast = 'high'; else delete d.dataset.contrast;
  if(s.table === 'light') d.dataset.table = 'light'; else delete d.dataset.table;
  if(s.motion === 'reduce' || matchMedia('(prefers-reduced-motion: reduce)').matches) d.dataset.motion = 'reduce'; else delete d.dataset.motion;
}

export function openSettings(){
  const s = settings.get();
  const nameIn = h('input', { type:'text', value: s.name, placeholder:'e.g. Grandma Jo', maxLength: 40, oninput: e => { settings.set({ name: e.target.value.trim() }); } });
  const toggle = (key, onVal, offVal, label, help) => {
    const btn = h('button', {}); const paint = () => { const on = settings.get()[key] === onVal; btn.className = on ? 'on' : ''; btn.textContent = on ? 'On' : 'Off'; btn.setAttribute('aria-pressed', String(on)); };
    btn.onclick = () => { settings.set({ [key]: settings.get()[key] === onVal ? offVal : onVal }); paint(); applyLook(); }; paint();
    return h('div', { class:'switch' }, h('span', {}, label, help ? h('small', { class:'muted', style:'display:block;font-weight:400' }, help) : null), btn);
  };
  const sizeBtns = [[1,'Normal'],[1.25,'Large'],[1.5,'Largest']].map(([v, label]) => h('button', { 'aria-pressed': String((s.textScale||1) === v),
    onclick: e => { settings.set({ textScale: v }); applyLook(); for(const b of e.currentTarget.parentNode.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); } }, label));
  onDialogClose(shell.refreshHome);
  dialog(h('h2', {}, 'Settings'),
    h('label', { class:'field' }, 'Your name (shown on games you send)', nameIn),
    h('div', { class:'opt-group', role:'group', 'aria-label':'Text and button size' }, h('h3', {}, 'Text and button size'), h('div', { class:'seg' }, sizeBtns)),
    toggle('contrast', 'high', 'normal', 'High contrast', 'Black and white, with thick outlines'),
    toggle('motion', 'reduce', 'normal', 'Less movement', 'Pieces and cards jump instead of gliding'),
    toggle('table', 'light', 'dark', 'Light table', 'A pale table makes dark puzzle pieces easier to see'),
    toggle('sounds', true, false, 'Click sounds when something fits'),
    h('div', { class:'switch' }, h('span', {}, 'Music'), h('button', { onclick: musicDialog }, 'Choose…')),
    h('div', { class:'switch' }, h('span', {}, 'Back up or move my games'), h('button', { onclick: backupDialog }, 'Open…')),
    installRow(),
    h('div', { class:'switch' }, h('span', {}, 'Ideas, problems or kind words'), h('button', { onclick: ideaDialog }, '💡 Share an idea')),
    isIOS && !installed() ? h('div', { class:'card keep-safe', style:'margin-top:14px' }, h('h3', {}, 'Keep everything safe'), h('p', {}, 'Safari may clear saved games after a week away. Add this app to your Home Screen to keep your games, scrapbook and songs: tap the Share button, then “Add to Home Screen”.')) : null,
    h('details', { style:'margin-top:16px' }, h('summary', { style:'font-weight:700;cursor:pointer;min-height:44px' }, 'Accessibility'),
      h('p', {}, 'Made to work with screen readers (VoiceOver, TalkBack, NVDA), a keyboard alone, browser zoom up to 400%, and the larger-text, high-contrast and less-movement choices above. The card, word, number, memory and trivia games can all be played by keyboard or screen reader; each game says its keys when it starts. Jigsaw puzzles are a picture game, so they need sight, but every control has a spoken name and pieces can be moved with the arrow keys.')),
    h('p', { class:'muted', style:'margin-top:18px' }, `Version ${shell.version}. `, 'Your games and photos stay on this device. Shared photos travel inside the link itself. Surprise photos come from Lorem Picsum (Unsplash photographers); music from the Internet Archive.'));
}

// ---------------- share an idea (Netlify Forms; nothing else leaves the device; other hosts say so kindly) ----------------
export function ideaDialog(){
  const draft = LS.get('jig.ideaDraft', {}), kinds = [['idea','💡 An idea'],['problem','🐞 Something isn’t working'],['kind','💛 Kind words']];
  let kind = draft.kind || 'idea';
  const msg = h('textarea', { maxLength: 2000, placeholder:'Tell us in your own words. On a phone or tablet you can tap the microphone on the keyboard and just speak.', value: draft.message || '' });
  const name = h('input', { type:'text', maxLength: 60, autocomplete:'name', value: draft.name ?? settings.get().name ?? '' });
  const contact = h('input', { type:'text', maxLength: 120, placeholder:'Email or phone — only if you’d like a reply', value: draft.contact || '' });
  const ctx = h('input', { type:'checkbox', checked: draft.ctx !== false });
  const save = () => LS.set('jig.ideaDraft', { kind, message: msg.value, name: name.value, contact: contact.value, ctx: ctx.checked });
  for(const el of [msg, name, contact, ctx]) el.addEventListener('input', save);
  const kindBtns = kinds.map(([v, label]) => h('button', { 'aria-pressed': String(kind === v), onclick: e => { kind = v; save();
    for(const b of e.currentTarget.parentNode.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); } }, label));
  const send = h('button', { class:'primary', style:'width:100%;margin-top:14px', onclick: async () => {
    if(!msg.value.trim()){ announce('Please write a few words first.'); toast('Please write a few words first.'); msg.focus(); return; }
    send.disabled = true; send.textContent = 'Sending…';
    const a = shell.active();
    const context = ctx.checked ? `${a ? a.game.name + ' · ' + a.game.describe(a.recipe) : 'Home'} · ${innerWidth}×${innerHeight} · ${navigator.language}` : '';
    try{
      const r = await fetch(location.pathname, { method:'POST', headers:{ 'Content-Type':'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ 'form-name':'ideas', 'bot-field':'', kind, message: msg.value.trim().slice(0, 2000), name: name.value.trim().slice(0, 60), contact: contact.value.trim().slice(0, 120), context }).toString() });
      if(r.status === 404 || r.status === 405){                // this copy is on a host without form handling (e.g. GitHub Pages)
        send.disabled = false; send.textContent = 'Send';
        dialog(h('h2', {}, 'Messages can’t be sent from this copy'), h('p', { class:'big' }, 'This copy of the app isn’t set up to receive messages. Your words are saved here — you could tell the person who shared the app with you instead.'),
          h('button', { class:'primary', style:'width:100%', autofocus:true, onclick: closeDialog }, 'OK'));
        return;
      }
      if(!r.ok) throw new Error(r.status);
      LS.del('jig.ideaDraft');
      dialog(h('h2', {}, 'Thank you! 💛'), h('p', { class:'big' }, 'Your message is on its way. Ideas like yours make this better for everyone.'),
        h('button', { class:'primary', style:'width:100%', autofocus:true, onclick: closeDialog }, 'Lovely'));
    }catch(_){
      send.disabled = false; send.textContent = 'Try sending again';
      toast('It couldn’t be sent just now — your message is saved here, so you can try again later.', 7000);
    }
  } }, 'Send');
  dialog(h('h2', {}, 'Share an idea'), h('p', { class:'muted' }, 'Ideas, problems or kind words — we read every one. You don’t need to give your name.'),
    h('div', { class:'stack', role:'group', 'aria-label':'What is it about?' }, kindBtns),
    h('label', { class:'field' }, 'Your message', msg),
    h('label', { class:'field' }, 'Your name (optional)', name),
    h('label', { class:'field' }, 'How can we reply? (optional)', contact),
    h('label', { class:'check' }, ctx, h('span', {}, 'Include which game I’m on and my screen size (helps us fix problems). Nothing else is sent.')),
    send);
}
