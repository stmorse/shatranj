import { store } from './storage';

export interface Settings {
  coordinates: boolean;
}

const KEY = 'settings';
const VERSION = 1;
const DEFAULTS: Settings = { coordinates: true };

export function loadSettings(): Settings {
  return { ...DEFAULTS, ...store.get<Partial<Settings>>(KEY, VERSION, {}) };
}

export function saveSettings(s: Settings): void {
  store.set(KEY, VERSION, s);
}
