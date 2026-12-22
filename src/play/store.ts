// The game in progress (or just finished), restored when you come back.

import { store } from '../storage';
import { Game, type SavedGame } from './game';

const KEY = 'game';
const VERSION = 1;

export function loadGame(): Game | null {
  const s = store.get<SavedGame | null>(KEY, VERSION, null);
  if (!s) return null;
  try {
    return Game.restore(s);
  } catch {
    return null;
  }
}

export function saveGame(g: Game): void {
  store.set(KEY, VERSION, g.save());
}
