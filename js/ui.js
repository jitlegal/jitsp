// Shared UI kit for the shell and its feature modules: safe DOM building, the one dialog sheet,
// toasts, screen-reader announcements, and small text helpers. No game logic lives here.

export const $ = s => document.querySelector(s);

/** Build DOM safely: text is always set as text, never parsed as HTML; only plain props/attributes. */
export const h = (tag, props = {}, ...kids) => { const e = document.createElement(tag);
  for(const [k,v] of Object.entries(props)){
    if(v == null || v === false) continue;
    if(k === 'class') e.className = v;
    else if(/^on[a-z]+$/.test(k) && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if(k === 'style') e.style.cssText = v;                       // CSSOM: allowed under a strict CSP
    else if(k.startsWith('aria-') || k.startsWith('data-') || k === 'role') e.setAttribute(k, v);
    else if(k in e && !/^(innerHTML|outerHTML|srcdoc)$/.test(k)) e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...kids.flat().filter(x => x != null && x !== false)); return e; };

export const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export const kb = n => n < 1024 ? `${n} bytes` : n < 1048576 ? `${(n/1024).toFixed(n<10240?1:0)} KB` : `${(n/1048576).toFixed(1)} MB`;

/** One line of text from outside (a link, a backup, a search box): no control, invisible or
 *  direction-changing characters, spaces collapsed, at most `max` characters (never splits an emoji). */
export const cleanText = (v, max = 120) => typeof v !== 'string' ? '' :
  [...v.replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '').replace(/\s+/g, ' ').trim()].slice(0, max).join('');

/** FNV-1a: a short text (a date, a word) → a stable 31-bit seed, the same on every device. */
export const hashSeed = text => [...String(text)].reduce((a, c) => Math.imul(a ^ c.charCodeAt(0), 16777619), 2166136261) >>> 1;

// Safari can clear a website's storage after ~7 days unused unless it's on the Home Screen.
export const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const installed = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches;

// ---------------- the dialog sheet ----------------
let onClose = null, opener = null;
export const dialogOpen = () => !$('#dlg').classList.contains('hidden');
/** Run fn once when the current dialog closes (replaces any earlier one). */
export const onDialogClose = fn => { onClose = fn; };
export function dialog(...nodes){
  const b = $('#dlgBody'), wasOpen = dialogOpen();
  if(!wasOpen) opener = document.activeElement;
  b.replaceChildren(...nodes.flat(Infinity).filter(n => n != null && n !== false));
  const t = b.querySelector('h2'); if(t) t.id = 'dlgTitle';
  $('#dlg').classList.remove('hidden');
  (b.querySelector('[autofocus]') || $('#dlg .sheet')).focus({ preventScroll: true });
  $('#dlg .sheet').scrollTop = 0;                        // always open at the top, title first
}
export function closeDialog(){
  $('#dlg').classList.add('hidden'); const f = onClose; onClose = null; f && f();
  if(opener && document.contains(opener) && opener.offsetParent !== null) opener.focus();   // back to where you were
  opener = null;
}
$('#dlgClose').onclick = closeDialog;
$('#dlg').addEventListener('click', e => { if(e.target.id === 'dlg') closeDialog(); });
addEventListener('keydown', e => {
  if(!dialogOpen()) return;
  if(e.key === 'Escape'){ closeDialog(); return; }
  if(e.key === 'Tab'){                                   // keep keyboard focus inside the open dialog
    const f = [...$('#dlg').querySelectorAll('button,a[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')].filter(x => !x.disabled && x.offsetParent !== null);
    if(!f.length) return; const first = f[0], last = f[f.length-1];
    if(e.shiftKey && (document.activeElement === first || document.activeElement === $('#dlg .sheet'))){ e.preventDefault(); last.focus(); }
    else if(!e.shiftKey && document.activeElement === last){ e.preventDefault(); first.focus(); }
  }
});

// ---------------- toasts and announcements ----------------
let toastT;
export function toast(text, ms = 4000){ const t = $('#toast'); t.textContent = text; t.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), ms); }
export const hideToast = () => $('#toast').classList.add('hidden');
let annT;
/** Tell screen-reader users what just happened (polite, never interrupts). */
export function announce(text){ const a = $('#announce'); a.textContent = ''; clearTimeout(annT); annT = setTimeout(() => { a.textContent = text; }, 60); }

/** The kit as one object, for modules that take their UI as a parameter (family, playlists, party). */
export const ui = { h, dialog, closeDialog, toast, announce };
