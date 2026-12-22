// Puzzle history and your puzzle rating.

import { store } from '../storage';
import type { Puzzle } from './puzzles';
import { INITIAL, rate, type Glicko } from './rating';

export interface Attempt {
  id: string;
  rating: number;
  themes: string[];
  /** Solved without a mistake, hint or showing the solution. */
  ok: boolean;
  /** epoch ms */
  t: number;
  /** Your rating after this attempt (absent for unrated replays). */
  r?: number;
}

export interface TacticsData {
  history: Attempt[];
  glicko: Glicko;
}

const KEY = 'tactics';
const VERSION = 1;
const MAX_HISTORY = 5000;

export function loadTactics(): TacticsData {
  const d = store.get<Partial<TacticsData>>(KEY, VERSION, {});
  const history = d.history ?? [];
  // Older data had no rating: rebuild it from the history.
  const glicko = d.glicko ?? replay(history);
  return { history, glicko };
}

/** Recompute the rating from first attempts, annotating each with `r`. */
function replay(history: Attempt[]): Glicko {
  let g = INITIAL;
  const seen = new Set<string>();
  for (const a of history) {
    if (seen.has(a.id)) continue;
    seen.add(a.id);
    g = rate(g, a.rating, a.ok ? 1 : 0);
    a.r = Math.round(g.r);
  }
  return g;
}

/** Record an attempt; only the first attempt at a puzzle changes the rating. */
export function recordAttempt(p: Puzzle, ok: boolean): { data: TacticsData; delta: number | null } {
  const d = loadTactics();
  const rated = !d.history.some((a) => a.id === p.id);
  const before = d.glicko.r;
  const a: Attempt = { id: p.id, rating: p.rating, themes: p.themes, ok, t: Date.now() };
  if (rated) {
    d.glicko = rate(d.glicko, p.rating, ok ? 1 : 0);
    a.r = Math.round(d.glicko.r);
  }
  d.history.push(a);
  if (d.history.length > MAX_HISTORY) d.history.splice(0, d.history.length - MAX_HISTORY);
  store.set(KEY, VERSION, d);
  return { data: d, delta: rated ? Math.round(d.glicko.r) - Math.round(before) : null };
}

export function seenIds(d = loadTactics()): Set<string> {
  return new Set(d.history.map((a) => a.id));
}
