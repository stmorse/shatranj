import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { fnv1a32, positionKey } from './key';

// Shared test vector with scripts/common.py (START_KEY / START_HASH).
const START_KEY = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq';

describe('position key', () => {
  it('matches the Python pipeline', () => {
    expect(positionKey(new Chess().fen())).toBe(START_KEY);
    expect(fnv1a32(START_KEY)).toBe(1709598787);
  });

  it('merges transpositions and ignores en passant', () => {
    const a = new Chess();
    for (const m of ['Nf3', 'Nf6', 'c4', 'e6']) a.move(m);
    const b = new Chess();
    for (const m of ['c4', 'e6', 'Nf3', 'Nf6']) b.move(m);
    expect(positionKey(a.fen())).toBe(positionKey(b.fen()));

    const c = new Chess();
    c.move('e4');
    expect(positionKey(c.fen())).toBe('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq');
  });
});
