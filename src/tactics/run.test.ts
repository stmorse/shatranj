import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { matches, type Puzzle } from './puzzles';
import { PuzzleRun } from './run';

// Example puzzle from the Lichess puzzle database docs.
const P: Puzzle = {
  id: '00sHx',
  fen: 'q3k1nr/1pp1nQpp/3p4/1P2p3/4P3/B1PP1b2/B5PP/5K2 b k - 0 17',
  moves: ['e8d7', 'a2e6', 'd7d8', 'f7f8'],
  rating: 1760,
  themes: ['mate', 'mateIn2', 'middlegame', 'short'],
};

function apply(fen: string, uci: string): string {
  const c = new Chess(fen);
  c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  return c.fen();
}

describe('PuzzleRun', () => {
  it('walks the solution', () => {
    const r = new PuzzleRun(P);
    expect(r.solver).toBe('white');
    let fen = apply(P.fen, r.setupMove);
    expect(r.check(fen, 'a2e6')).toBe('correct');
    fen = apply(fen, 'a2e6');
    expect(r.takeReply()).toBe('d7d8');
    fen = apply(fen, 'd7d8');
    expect(r.check(fen, 'f7f8')).toBe('solved');
    expect(r.failed).toBe(false);
    expect(r.done).toBe(true);
  });

  it('marks wrong moves as failed but allows retry', () => {
    const r = new PuzzleRun(P);
    const fen = apply(P.fen, r.setupMove);
    expect(r.check(fen, 'f7g7')).toBe('wrong');
    expect(r.failed).toBe(true);
    expect(r.check(fen, 'a2e6')).toBe('correct');
  });

  it('accepts an alternative mate on the final move', () => {
    // Back rank: after ...c6, both Ra8# (the stored answer) and Rb8# mate.
    const alt: Puzzle = { id: 'x', fen: '6k1/2p2ppp/8/8/8/8/8/RR4K1 b - - 0 1', moves: ['c7c6', 'a1a8'], rating: 600, themes: [] };
    const r = new PuzzleRun(alt);
    const fen = apply(alt.fen, r.setupMove);
    expect(r.check(fen, 'b1b8')).toBe('solved');
    expect(r.failed).toBe(false);
    expect(new PuzzleRun(alt).check(fen, 'b1b7')).toBe('wrong');
  });
});

describe('matches', () => {
  it('filters by rating window, phase and motif', () => {
    expect(matches(P, { rating: 1700, phase: 'any', themes: [] })).toBe(true);
    expect(matches(P, { rating: 1500, phase: 'any', themes: [] })).toBe(false);
    expect(matches(P, { rating: 1700, phase: 'middlegame', themes: ['fork', 'mateIn2'] })).toBe(true);
    expect(matches(P, { rating: 1700, phase: 'endgame', themes: [] })).toBe(false);
    expect(matches(P, { rating: 1700, phase: 'any', themes: ['fork'] })).toBe(false);
  });
});
