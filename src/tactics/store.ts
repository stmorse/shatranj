// Puzzle history: which puzzles you've seen and how each attempt went.
// Phase 2b (ratings, per-theme stats) builds on `history`.

import { store } from '../storage';
import type { Puzzle } from './puzzles';

export interface Attempt {
  id: string;
  rating: number;
  themes: string[];
  /** Solved without a mistake or showing the solution. */
  ok: boolean;
  /** epoch ms */
  t: number;
}

interface TacticsData {
  history: Attempt[];
}

const KEY = 'tactics';
const VERSION = 1;
const MAX_HISTORY = 5000;

export function loadTactics(): TacticsData {
  return store.get<TacticsData>(KEY, VERSION, { history: [] });
}

export function recordAttempt(p: Puzzle, ok: boolean): TacticsData {
  const d = loadTactics();
  d.history.push({ id: p.id, rating: p.rating, themes: p.themes, ok, t: Date.now() });
  if (d.history.length > MAX_HISTORY) d.history.splice(0, d.history.length - MAX_HISTORY);
  store.set(KEY, VERSION, d);
  return d;
}

export function seenIds(d = loadTactics()): Set<string> {
  return new Set(d.history.map((a) => a.id));
}
