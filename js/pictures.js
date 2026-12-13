// Pictures for games that use one (jigsaws), the scrapbook and backups: loading, resizing and encoding.
import { paintScene } from './scenes.js';
import { safePath } from './games/jigsaw.js';

/** Bigger puzzles need a sharper picture so pieces stay crisp when zoomed in. */
export const picSize = n => n > 300 ? 3200 : n > 100 ? 2600 : n > 48 ? 2000 : 1600;

export function toCanvas(src, max = 1600){
  const s = Math.min(1, max/Math.max(src.width, src.height)), c = document.createElement('canvas');
  c.width = Math.round(src.width*s); c.height = Math.round(src.height*s);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c;
}
export const loadImg = (url, cors) => new Promise((ok, fail) => { const i = new Image(); if(cors) i.crossOrigin = 'anonymous';
  i.onload = () => ok(i); i.onerror = () => fail(new Error('image')); i.src = url; });
export async function fromBlob(blob){ const u = URL.createObjectURL(blob); try{ return await loadImg(u); } finally{ URL.revokeObjectURL(u); } }
export const toBlob = (c, q = .85, max) => new Promise(ok => (max ? toCanvas(c, max) : c).toBlob(ok, 'image/jpeg', q));

/** A painted scene at the right size for a puzzle of n pieces. */
export const sceneFor = (id, seed, n) => paintScene(String(id), seed|0, picSize(n), Math.round(picSize(n)*.75));

/** The picture a recipe asks for. embed: a photo that travelled inside a link. */
export async function imageFor(r, embed){
  const s = r.src, W = picSize(r.n), H = Math.round(W*0.75);
  if(s.t === 'scene') return sceneFor(s.id, s.s, r.n);
  if(s.t === 'pic') return loadImg(`https://picsum.photos/id/${s.id|0}/${W}/${H}`, true);
  if(s.t === 'album' && safePath(s.u)) return loadImg(s.u);
  if(s.t === 'img' && typeof embed === 'string' && /^data:image\/(jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(embed)) return loadImg(embed);
  throw new Error('picture');
}
