// A game against the computer: rules, result and PGN, independent of the UI.

import { Chess, type Move } from 'chess.js';
import { uciOf } from '../openings/repertoire';

export type Side = 'white' | 'black';
export type Score = '1-0' | '0-1' | '1/2-1/2';

export interface Result {
  score: Score;
  reason: string;
}

/** What gets saved, so a game survives a reload. */
export interface SavedGame {
  sans: string[];
  side: Side;
  /** Engine Elo, or null for full strength. */
  elo: number | null;
  resigned: boolean;
  /** epoch ms */
  started: number;
}

export class Game {
  private readonly chess = new Chess();
  resigned = false;

  constructor(
    readonly side: Side,
    readonly elo: number | null,
    readonly started = Date.now(),
  ) {}

  /** Throws if the saved moves aren't legal. */
  static restore(s: SavedGame): Game {
    const g = new Game(s.side, s.elo, s.started);
    for (const san of s.sans) g.chess.move(san);
    g.resigned = s.resigned;
    return g;
  }

  save(): SavedGame {
    return { sans: this.sans, side: this.side, elo: this.elo, resigned: this.resigned, started: this.started };
  }

  get sans(): string[] {
    return this.chess.history();
  }

  get ucis(): string[] {
    return this.chess.history({ verbose: true }).map(uciOf);
  }

  get userToMove(): boolean {
    return this.chess.turn() === this.side[0];
  }

  /** SAN or UCI; null if illegal. */
  move(m: string): Move | null {
    try {
      return this.chess.move(m);
    } catch {
      return null;
    }
  }

  get result(): Result | null {
    const userWins: Score = this.side === 'white' ? '1-0' : '0-1';
    const userLoses: Score = this.side === 'white' ? '0-1' : '1-0';
    if (this.resigned) return { score: userLoses, reason: 'Resigned' };
    const c = this.chess;
    // The side to move is the one that's mated.
    if (c.isCheckmate()) return { score: this.userToMove ? userLoses : userWins, reason: 'Checkmate' };
    if (c.isStalemate()) return { score: '1/2-1/2', reason: 'Stalemate' };
    if (c.isInsufficientMaterial()) return { score: '1/2-1/2', reason: 'Insufficient material' };
    if (c.isThreefoldRepetition()) return { score: '1/2-1/2', reason: 'Threefold repetition' };
    if (c.isDrawByFiftyMoves()) return { score: '1/2-1/2', reason: 'Fifty-move rule' };
    return null;
  }

  get outcome(): 'win' | 'loss' | 'draw' | null {
    const r = this.result;
    if (!r) return null;
    if (r.score === '1/2-1/2') return 'draw';
    return (r.score === '1-0') === (this.side === 'white') ? 'win' : 'loss';
  }

  /** Plies to undo so it's the user's turn again before their last move; 0 if they haven't moved. */
  get takebackPlies(): number {
    const n = this.userToMove ? 2 : 1;
    // As Black, the engine's opening move alone isn't something to take back.
    return this.chess.history().length >= n ? n : 0;
  }

  takeback(): void {
    for (let n = this.takebackPlies; n > 0; n--) this.chess.undo();
  }

  pgn(): string {
    const engine = this.elo === null ? 'Stockfish' : `Stockfish (${this.elo})`;
    const d = new Date(this.started);
    const two = (n: number) => String(n).padStart(2, '0');
    const c = new Chess();
    c.setHeader('Event', 'Casual game');
    c.setHeader('Site', 'shatranj');
    c.setHeader('Date', `${d.getFullYear()}.${two(d.getMonth() + 1)}.${two(d.getDate())}`);
    c.setHeader('White', this.side === 'white' ? 'You' : engine);
    c.setHeader('Black', this.side === 'black' ? 'You' : engine);
    c.setHeader('Result', this.result?.score ?? '*');
    for (const san of this.sans) c.move(san);
    return c.pgn();
  }
}
