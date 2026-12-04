// Opening book data access: lazily fetches sharded JSON from public/data/book/<source>/.

import { positionKey, shardOf } from './key';

export type BookSource = 'masters' | 'online';

export interface BookMeta {
  version: number;
  source: BookSource;
  games: number;
  positions: number;
  shards: number;
  maxPly: number;
  period: string[];
}

export interface BookMove {
  uci: string;
  white: number;
  draws: number;
  black: number;
  total: number;
}

type Shard = Record<string, [string, number, number, number][]>;

const DATA = `${import.meta.env.BASE_URL}data/`;
const metaCache = new Map<BookSource, Promise<BookMeta>>();
const shardCache = new Map<string, Promise<Shard>>();

async function getJson<T>(path: string): Promise<T> {
  const r = await fetch(DATA + path);
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return r.json() as Promise<T>;
}

export function bookMeta(source: BookSource): Promise<BookMeta> {
  let p = metaCache.get(source);
  if (!p) {
    p = getJson<BookMeta>(`book/${source}/meta.json`);
    p.catch(() => metaCache.delete(source));
    metaCache.set(source, p);
  }
  return p;
}

function shard(source: BookSource, i: number): Promise<Shard> {
  const id = `${source}/${i}`;
  let p = shardCache.get(id);
  if (!p) {
    p = getJson<Shard>(`book/${id}.json`);
    p.catch(() => shardCache.delete(id));
    shardCache.set(id, p);
  }
  return p;
}

/** Book moves for a position, most popular first. Empty if out of book. */
export async function bookMoves(source: BookSource, fen: string): Promise<BookMove[]> {
  const meta = await bookMeta(source);
  const key = positionKey(fen);
  const rows = (await shard(source, shardOf(key, meta.shards)))[key] ?? [];
  return rows.map(([uci, white, draws, black]) => ({ uci, white, draws, black, total: white + draws + black }));
}
