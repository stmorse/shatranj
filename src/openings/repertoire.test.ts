import { describe, expect, it } from 'vitest';
import { positionKey } from './key';
import { addLine, cards, emptyRepertoire, hasLine, positions, removeLast, START_FEN, subtreesWith } from './repertoire';
import { isDue, review } from './srs';

const START = positionKey(START_FEN);

describe('repertoire', () => {
  it('adds lines and shares common prefixes', () => {
    const r = emptyRepertoire().white;
    expect(addLine(r, 'white', ['e4', 'e5', 'Nf3']).added).toBe(3);
    expect(addLine(r, 'white', ['e4', 'c5', 'Nf3']).added).toBe(2);
    expect(r.nodes[START]).toEqual(['e2e4']);
    expect(hasLine(r, ['e4', 'c5', 'Nf3'])).toBe(true);
    expect(hasLine(r, ['e4', 'c5', 'd4'])).toBe(false);
    // Opponent node keeps both replies.
    expect(Object.values(r.nodes).some((m) => m.length === 2)).toBe(true);
  });

  it('replaces your-side moves and prunes the old branch', () => {
    const r = emptyRepertoire().white;
    addLine(r, 'white', ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']);
    const res = addLine(r, 'white', ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']);
    expect(res.replaced).toEqual([[4, 'Bb5', 'Bc4']]);
    expect(hasLine(r, ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'])).toBe(false);

    addLine(r, 'white', ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3']);
    addLine(r, 'white', ['d4']);
    expect(hasLine(r, ['e4'])).toBe(false);
    expect(positions(r).size).toBe(2); // start + after 1.d4
  });

  it('merges transpositions', () => {
    const r = emptyRepertoire().black;
    addLine(r, 'black', ['Nf3', 'Nf6', 'c4', 'e6']);
    addLine(r, 'black', ['c4', 'e6', 'Nf3', 'Nf6']);
    // Black's move in the position after 1.Nf3 Nf6 2.c4 and after 1.c4 e6 2.Nf3 differ, but
    // both lines reach the same final position.
    expect(hasLine(r, ['Nf3', 'Nf6', 'c4', 'e6'])).toBe(true);
    expect(hasLine(r, ['c4', 'e6', 'Nf3', 'Nf6'])).toBe(true);
  });

  it('removes a move and its continuation', () => {
    const r = emptyRepertoire().white;
    addLine(r, 'white', ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']);
    addLine(r, 'white', ['e4', 'c5', 'Nf3']);
    expect(removeLast(r, ['e4', 'e5'])).toBe(true);
    expect(hasLine(r, ['e4', 'e5'])).toBe(false);
    expect(hasLine(r, ['e4', 'c5', 'Nf3'])).toBe(true);
    expect(cards(r, 'white').map((c) => c.uci).sort()).toEqual(['e2e4', 'g1f3']);
  });

  it('finds subtrees containing due cards', () => {
    const r = emptyRepertoire().white;
    addLine(r, 'white', ['e4', 'e5', 'Nf3']);
    addLine(r, 'white', ['e4', 'c5', 'c3']);
    const c3 = cards(r, 'white').find((c) => c.uci === 'c2c3')!;
    const s = subtreesWith(r, 'white', (k) => k === c3.key);
    expect(s.has(START)).toBe(true);
    expect(s.has(c3.key)).toBe(true);
    expect(s.size).toBe(3); // start, after 1.e4, after 1.e4 c5 (= the c3 card's position)
  });
});

describe('srs', () => {
  it('schedules passes and resets on failure', () => {
    const t0 = 1_000_000;
    let c = review(undefined, true, t0);
    expect(c.interval).toBe(1);
    expect(isDue(c, t0 + 1000)).toBe(false);
    c = review(c, true, t0);
    expect(c.interval).toBe(3);
    c = review(c, true, t0);
    expect(c.interval).toBe(8); // 3 × 2.5 rounded
    c = review(c, false, t0);
    expect(c.interval).toBe(0);
    expect(c.lapses).toBe(1);
    expect(c.ease).toBeCloseTo(2.3);
    expect(isDue(c, t0)).toBe(true);
  });
});
