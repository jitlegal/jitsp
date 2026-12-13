// Every game the app knows. Adding a game = writing js/games/<id>.js (see GAMES.md) and listing it here.
import jigsaw from './jigsaw.js';
// Optional games load defensively: a missing or broken game file must never take the whole app down.
const load = async (file, name) => { try{ return (await import(file)).default; }catch(e){ console.warn(name + ' unavailable', e); return null; } };
// Ordered by what adults 50+ play most (AARP 2023): puzzle & logic, card & tile, word games.
const [solitaire, sudoku, words, tiles, freecell, memory, trivia, wordbuild, spider, picross, checkers, slide] = await Promise.all([load('./solitaire.js', 'Solitaire'), load('./sudoku.js', 'Sudoku'), load('./words.js', 'Word Search'),
  load('./tiles.js', 'Tile Match'), load('./freecell.js', 'FreeCell'), load('./memory.js', 'Memory'), load('./trivia.js', 'Trivia'),
  load('./wordbuild.js', 'Word Builder'), load('./spider.js', 'Spider'), load('./picross.js', 'Picture Cross'), load('./checkers.js', 'Checkers'), load('./slide.js', 'Sliding Picture')]);

export const GAMES = [jigsaw, solitaire, tiles, words, wordbuild, sudoku, picross, slide, freecell, spider, checkers, memory, trivia].filter(g => g && typeof g.create === 'function' && typeof g.normalize === 'function');
const byId = new Map(GAMES.map(g => [g.id, g]));

/** Links and saves made before games existed have no `g`: they are jigsaw puzzles. */
export const gameOf = recipe => byId.get(recipe && typeof recipe.g === 'string' ? recipe.g : 'jigsaw') || null;
export const getGame = id => byId.get(id) || null;

/** A recipe without the shell's own extras: f (who sent it), note (their message) and — for jigsaws only,
 *  where they never clash with a game's own fields — m (the old note) and d (the daily date).
 *  Other games may use m, d… for their own choices (Sudoku's m = show mistakes), so those are kept. */
export function playable(recipe){
  const { f, note, ...r } = recipe || {};
  if((r.g || 'jigsaw') === 'jigsaw'){ delete r.m; delete r.d; }
  return r;
}
/** The note a link carries: 'note' (new links), or 'm' on jigsaw links made before games had their own m. */
export const noteOf = raw => typeof raw?.note === 'string' ? raw.note : (raw?.g || 'jigsaw') === 'jigsaw' && typeof raw?.m === 'string' ? raw.m : '';
