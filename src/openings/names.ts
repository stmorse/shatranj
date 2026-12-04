// Opening names (lichess-org/chess-openings), keyed by position.

import { positionKey } from './key';

export interface OpeningName {
  eco: string;
  name: string;
}

let names: Promise<Record<string, [string, string]>> | null = null;

function load() {
  names ??= fetch(`${import.meta.env.BASE_URL}data/openings/names.json`).then((r) => {
    if (!r.ok) throw new Error(`names.json: ${r.status}`);
    return r.json();
  });
  names.catch(() => (names = null));
  return names;
}

/** Name of the most recent named position along a line (FENs from start to current). */
export async function openingName(fens: string[]): Promise<OpeningName | null> {
  const map = await load();
  for (let i = fens.length - 1; i >= 0; i--) {
    const hit = map[positionKey(fens[i])];
    if (hit) return { eco: hit[0], name: hit[1] };
  }
  return null;
}
