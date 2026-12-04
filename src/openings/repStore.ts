// Persistence for the repertoire and its review schedule.

import { store } from '../storage';
import { emptyRepertoire, type Repertoire } from './repertoire';
import type { CardState } from './srs';

const REP_KEY = 'repertoire';
const REP_VERSION = 1;
const SRS_KEY = 'srs';
const SRS_VERSION = 1;

export function loadRepertoire(): Repertoire {
  return store.get<Repertoire>(REP_KEY, REP_VERSION, emptyRepertoire());
}

export function saveRepertoire(r: Repertoire): void {
  store.set(REP_KEY, REP_VERSION, r);
}

export type Schedule = Record<string, CardState>;

export function loadSchedule(): Schedule {
  return store.get<Schedule>(SRS_KEY, SRS_VERSION, {});
}

export function saveSchedule(s: Schedule): void {
  store.set(SRS_KEY, SRS_VERSION, s);
}
