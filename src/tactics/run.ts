// Puzzle solving state, independent of the UI.

import { Chess } from 'chess.js';
import type { Puzzle } from './puzzles';

export type Verdict = 'correct' | 'wrong' | 'solved';

export class PuzzleRun {
  /** Index into puzzle.moves of the next expected move. */
  ply = 1;
  failed = false;
  readonly solver: 'white' | 'black';

  constructor(readonly puzzle: Puzzle) {
    // The setup move is the opponent's, so the solver is the other side.
    this.solver = puzzle.fen.split(' ')[1] === 'w' ? 'black' : 'white';
  }

  get setupMove(): string {
    return this.puzzle.moves[0];
  }

  get expected(): string | undefined {
    return this.puzzle.moves[this.ply];
  }

  get done(): boolean {
    return this.ply >= this.puzzle.moves.length;
  }

  /**
   * Judge the solver's move, given the position before it. Any mating move is
   * accepted (puzzles can have several mates in the final position).
   */
  check(fenBefore: string, uci: string): Verdict {
    if (uci === this.expected || isMate(fenBefore, uci)) {
      this.ply += 1;
      if (this.done) return 'solved';
      return 'correct';
    }
    this.failed = true;
    return 'wrong';
  }

  /** Opponent reply after a correct move (advances the run). */
  takeReply(): string | undefined {
    const m = this.puzzle.moves[this.ply];
    if (m) this.ply += 1;
    return m;
  }
}

function isMate(fen: string, uci: string): boolean {
  const c = new Chess(fen);
  try {
    c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  } catch {
    return false;
  }
  return c.isCheckmate();
}
