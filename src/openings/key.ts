// Position keys and shard hashing. Must stay in sync with scripts/common.py.

/** Board + side to move + castling (first 3 FEN fields). */
export function positionKey(fen: string): string {
  return fen.split(' ').slice(0, 3).join(' ');
}

/** 32-bit FNV-1a over UTF-8 bytes. */
export function fnv1a32(s: string): number {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(s)) {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export function shardOf(key: string, shards: number): number {
  return fnv1a32(key) % shards;
}
