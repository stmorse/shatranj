import type { BookSource } from './openings/book';
import { store } from './storage';

export type TrainSides = 'white' | 'black' | 'both';

export interface Settings {
  coordinates: boolean;
  bookSource: BookSource;
  trainSides: TrainSides;
}

const KEY = 'settings';
const VERSION = 1;
const DEFAULTS: Settings = { coordinates: true, bookSource: 'masters', trainSides: 'both' };

export function loadSettings(): Settings {
  return { ...DEFAULTS, ...store.get<Partial<Settings>>(KEY, VERSION, {}) };
}

export function saveSettings(s: Settings): void {
  store.set(KEY, VERSION, s);
}

export function updateSettings(patch: Partial<Settings>): Settings {
  const s = { ...loadSettings(), ...patch };
  saveSettings(s);
  return s;
}
