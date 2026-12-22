// Board: chessground (view + input) kept in sync with chess.js (rules).
// chess.js is the single source of truth; chessground only displays it and
// reports user moves back.

import { Chessground } from '@lichess-org/chessground';
import type { Api } from '@lichess-org/chessground/api';
import type { DrawBrushes } from '@lichess-org/chessground/draw';
import type { Color, Key } from '@lichess-org/chessground/types';
import { Chess, type Move, type Square } from 'chess.js';

export type Mover = Color | 'both' | 'none';
export type PromotionPiece = 'q' | 'r' | 'b' | 'n';

export interface BoardOptions {
  orientation?: Color;
  /** Which side the user may move. Default 'both'. */
  movable?: Mover;
  coordinates?: boolean;
  /** Called after any move is made (user or programmatic). */
  onMove?: (move: Move, byUser: boolean) => void;
}

const toColor = (c: 'w' | 'b'): Color => (c === 'w' ? 'white' : 'black');

export class Board {
  readonly chess = new Chess();
  private readonly cg: Api;
  private readonly root: HTMLElement;
  private movable: Mover;
  private promoEl: HTMLElement | null = null;

  constructor(
    parent: HTMLElement,
    private readonly opts: BoardOptions = {},
  ) {
    this.movable = opts.movable ?? 'both';

    this.root = document.createElement('div');
    this.root.className = 'board';
    const cgEl = document.createElement('div');
    this.root.append(cgEl);
    parent.append(this.root);

    this.cg = Chessground(cgEl, {
      orientation: opts.orientation ?? 'white',
      coordinates: opts.coordinates ?? true,
      animation: { enabled: true, duration: 180 },
      highlight: { lastMove: true, check: true },
      movable: {
        free: false,
        showDests: true,
        events: { after: (orig, dest) => this.onUserMove(orig, dest) },
      },
      premovable: { enabled: false },
      draggable: { showGhost: true },
      drawable: {
        // Merged into chessground's default brushes.
        brushes: { accent: { key: 'ac', color: '#c9a45c', opacity: 0.85, lineWidth: 12 } } as unknown as DrawBrushes,
      },
    });
    this.sync();
  }

  // ---- public API ----------------------------------------------------------

  get fen(): string {
    return this.chess.fen();
  }

  get orientation(): Color {
    return this.cg.state.orientation;
  }

  history(): Move[] {
    return this.chess.history({ verbose: true });
  }

  /** Play a move programmatically (SAN like "Nf3" or {from,to,promotion}). Returns null if illegal. */
  play(move: string | { from: string; to: string; promotion?: string }): Move | null {
    let m: Move;
    try {
      m = this.chess.move(move);
    } catch {
      return null;
    }
    this.sync();
    this.opts.onMove?.(m, false);
    return m;
  }

  undo(): Move | null {
    this.closePromotion();
    const m = this.chess.undo();
    this.sync();
    return m;
  }

  load(fen?: string): void {
    this.closePromotion();
    if (fen) this.chess.load(fen);
    else this.chess.reset();
    this.sync();
  }

  /** Reset to the start position and replay SAN moves (keeps history + last-move highlight). */
  setLine(sans: string[]): void {
    this.closePromotion();
    this.chess.reset();
    for (const san of sans) this.chess.move(san);
    this.sync();
  }

  flip(): void {
    this.cg.toggleOrientation();
    this.closePromotion();
  }

  setOrientation(c: Color): void {
    if (this.orientation !== c) this.flip();
  }

  setMovable(m: Mover): void {
    this.movable = m;
    this.sync();
  }

  /** Show hint arrows from UCI moves (e.g. "e2e4"); pass [] to clear. */
  setArrows(ucis: string[], brush = 'accent'): void {
    this.cg.setAutoShapes(
      ucis.map((u) => ({ orig: u.slice(0, 2) as Key, dest: u.slice(2, 4) as Key, brush })),
    );
  }

  /** Circle squares (e.g. the piece a hint points at); pass [] to clear. */
  setCircles(squares: string[], brush = 'accent'): void {
    this.cg.setAutoShapes(squares.map((s) => ({ orig: s as Key, brush })));
  }

  setCoordinates(on: boolean): void {
    this.cg.set({ coordinates: on });
    this.cg.redrawAll();
  }

  destroy(): void {
    this.cg.destroy();
    this.root.remove();
  }

  // ---- internals -----------------------------------------------------------

  /** Push chess.js state to chessground. */
  private sync(): void {
    this.cg.setAutoShapes([]);
    const turn = toColor(this.chess.turn());
    const last = this.chess.history({ verbose: true }).at(-1);
    const canMove = this.movable === 'both' || this.movable === turn;
    this.cg.set({
      fen: this.chess.fen(),
      turnColor: turn,
      check: this.chess.inCheck() ? turn : false,
      lastMove: last ? [last.from as Key, last.to as Key] : undefined,
      movable: {
        color: canMove ? turn : undefined,
        dests: canMove ? this.dests() : new Map(),
      },
    });
  }

  private dests(): Map<Key, Key[]> {
    const d = new Map<Key, Key[]>();
    for (const m of this.chess.moves({ verbose: true })) {
      const list = d.get(m.from as Key);
      if (list) {
        if (!list.includes(m.to as Key)) list.push(m.to as Key);
      } else d.set(m.from as Key, [m.to as Key]);
    }
    return d;
  }

  private onUserMove(orig: Key, dest: Key): void {
    const piece = this.chess.get(orig as Square);
    const lastRank = dest[1] === '8' || dest[1] === '1';
    if (piece?.type === 'p' && lastRank) {
      this.askPromotion(dest, (p) => (p ? this.applyUserMove(orig, dest, p) : this.sync()));
    } else {
      this.applyUserMove(orig, dest);
    }
  }

  private applyUserMove(from: Key, to: Key, promotion?: PromotionPiece): void {
    let m: Move;
    try {
      m = this.chess.move({ from, to, promotion });
    } catch {
      this.sync();
      return;
    }
    this.sync();
    this.opts.onMove?.(m, true);
  }

  /** Overlay a 4-piece picker on the promotion file. */
  private askPromotion(dest: Key, done: (p: PromotionPiece | null) => void): void {
    this.closePromotion();
    const color = toColor(this.chess.turn());
    const file = dest.charCodeAt(0) - 97; // 0..7
    const fromLeft = this.orientation === 'white' ? file : 7 - file;
    const atTop = (dest[1] === '8') === (this.orientation === 'white');

    const el = document.createElement('div');
    // `cg-wrap` lets chessground's piece-set CSS apply to the picker's pieces.
    el.className = 'promo cg-wrap';
    el.addEventListener('pointerdown', (e) => {
      if (e.target === el) {
        this.closePromotion();
        done(null);
      }
    });

    const roles: [PromotionPiece, string][] = [
      ['q', 'queen'],
      ['n', 'knight'],
      ['r', 'rook'],
      ['b', 'bishop'],
    ];
    roles.forEach(([p, role], i) => {
      const btn = document.createElement('button');
      btn.className = 'promo-choice';
      btn.setAttribute('aria-label', role);
      btn.style.left = `${fromLeft * 12.5}%`;
      btn.style.top = `${(atTop ? i : 7 - i) * 12.5}%`;
      const pc = document.createElement('piece');
      pc.className = `${role} ${color}`;
      btn.append(pc);
      btn.addEventListener('click', () => {
        this.closePromotion();
        done(p);
      });
      el.append(btn);
    });

    this.root.append(el);
    this.promoEl = el;
  }

  private closePromotion(): void {
    this.promoEl?.remove();
    this.promoEl = null;
  }
}
