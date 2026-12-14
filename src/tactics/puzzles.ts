// Puzzle data access: meta + rating-band files from public/data/puzzles/.

import type { Phase } from './themes';

export interface Puzzle {
  id: string;
  /** Position before the opponent's setup move. */
  fen: string;
  /** UCI; [0] is the setup move, then solver/opponent alternate. */
  moves: string[];
  rating: number;
  themes: string[];
}

interface BandMeta {
  lo: number;
  hi: number | null;
  file: string;
  count: number;
}

interface Meta {
  version: number;
  count: number;
  themes: string[];
  bands: BandMeta[];
}

type Row = [string, string, string, number, number[]];

export interface PuzzleFilter {
  /** Center of the rating window (±RATING_WINDOW). */
  rating: number;
  phase: Phase;
  /** Match any of these tags; empty = no motif filter. */
  themes: string[];
}

export const RATING_WINDOW = 100;

const DATA = `${import.meta.env.BASE_URL}data/puzzles/`;
let metaP: Promise<Meta> | null = null;
const bandCache = new Map<string, Promise<Puzzle[]>>();

async function getJson<T>(file: string): Promise<T> {
  const r = await fetch(DATA + file);
  if (!r.ok) throw new Error(`${file}: ${r.status}`);
  return r.json() as Promise<T>;
}

function meta(): Promise<Meta> {
  metaP ??= getJson<Meta>('meta.json');
  metaP.catch(() => (metaP = null));
  return metaP;
}

function band(file: string, themes: string[]): Promise<Puzzle[]> {
  let p = bandCache.get(file);
  if (!p) {
    p = getJson<Row[]>(file).then((rows) =>
      rows.map(([id, fen, moves, rating, t]) => ({ id, fen, moves: moves.split(' '), rating, themes: t.map((i) => themes[i]) })),
    );
    p.catch(() => bandCache.delete(file));
    bandCache.set(file, p);
  }
  return p;
}

export function matches(p: Puzzle, f: PuzzleFilter): boolean {
  if (Math.abs(p.rating - f.rating) > RATING_WINDOW) return false;
  if (f.phase !== 'any' && !p.themes.includes(f.phase)) return false;
  if (f.themes.length && !f.themes.some((t) => p.themes.includes(t))) return false;
  return true;
}

/** Random puzzle matching the filter, skipping `seen` when possible. Null if none match. */
export async function pickPuzzle(f: PuzzleFilter, seen: Set<string>): Promise<Puzzle | null> {
  const m = await meta();
  const lo = f.rating - RATING_WINDOW;
  const hi = f.rating + RATING_WINDOW;
  const files = m.bands.filter((b) => (b.hi === null || b.hi > lo) && b.lo <= hi).map((b) => b.file);
  const pool = (await Promise.all(files.map((file) => band(file, m.themes)))).flat().filter((p) => matches(p, f));
  if (!pool.length) return null;
  const fresh = pool.filter((p) => !seen.has(p.id));
  const from = fresh.length ? fresh : pool;
  return from[Math.floor(Math.random() * from.length)];
}
