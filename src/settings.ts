import type { BookSource } from './openings/book';
import { store } from './storage';
import type { Phase } from './tactics/themes';

export type TrainSides = 'white' | 'black' | 'both';

export type PlayAs = 'white' | 'black' | 'random';

export interface Settings {
  coordinates: boolean;
  bookSource: BookSource;
  trainSides: TrainSides;
  puzzleRating: number;
  /** Follow your puzzle rating instead of puzzleRating. */
  puzzleAuto: boolean;
  puzzlePhase: Phase;
  puzzleThemes: string[];
  playAs: PlayAs;
  /** Engine Elo; null = full strength. */
  playElo: number | null;
}

const KEY = 'settings';
const VERSION = 1;
const DEFAULTS: Settings = {
  coordinates: true,
  bookSource: 'masters',
  trainSides: 'both',
  puzzleRating: 1500,
  puzzleAuto: true,
  puzzlePhase: 'middlegame',
  puzzleThemes: [],
  playAs: 'white',
  playElo: 1500,
};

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
