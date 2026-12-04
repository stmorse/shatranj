// Repertoire: per side, a graph of positions → chosen moves.
// On the repertoire side's turn a position has exactly one move (your choice);
// on the opponent's turn it may have several (the replies you've prepared).
// Keyed by position, so transpositions share nodes. Pure functions only;
// persistence lives in repStore.ts.

import { Chess, type Move } from 'chess.js';
import { positionKey } from './key';

export type Side = 'white' | 'black';

export interface Rep {
  /** position key → UCI moves */
  nodes: Record<string, string[]>;
}

export type Repertoire = Record<Side, Rep>;

export const START_FEN = new Chess().fen();

export function emptyRepertoire(): Repertoire {
  return { white: { nodes: {} }, black: { nodes: {} } };
}

export const uciOf = (m: Pick<Move, 'from' | 'to' | 'promotion'>): string => m.from + m.to + (m.promotion ?? '');

const sideOf = (fen: string): Side => (fen.split(' ')[1] === 'w' ? 'white' : 'black');

function playUci(chess: Chess, uci: string): Move | null {
  try {
    return chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  } catch {
    return null;
  }
}

/** Reachable positions from the start: key → FEN. */
export function positions(rep: Rep): Map<string, string> {
  const out = new Map<string, string>([[positionKey(START_FEN), START_FEN]]);
  const queue = [START_FEN];
  while (queue.length) {
    const fen = queue.shift()!;
    for (const uci of rep.nodes[positionKey(fen)] ?? []) {
      const c = new Chess(fen);
      if (!playUci(c, uci)) continue;
      const k = positionKey(c.fen());
      if (!out.has(k)) {
        out.set(k, c.fen());
        queue.push(c.fen());
      }
    }
  }
  return out;
}

/** Drop nodes no longer reachable from the start position. */
export function prune(rep: Rep): void {
  const live = positions(rep);
  for (const k of Object.keys(rep.nodes)) {
    if (!live.has(k) || rep.nodes[k].length === 0) delete rep.nodes[k];
  }
}

export interface AddResult {
  added: number;
  /** Your-side moves that were replaced: [ply index, old SAN, new SAN]. */
  replaced: [number, string, string][];
}

/** Add a line (SAN from the start) to one side's repertoire. Mutates rep. */
export function addLine(rep: Rep, side: Side, sans: string[]): AddResult {
  const chess = new Chess();
  const res: AddResult = { added: 0, replaced: [] };
  sans.forEach((san, ply) => {
    const fen = chess.fen();
    const key = positionKey(fen);
    const m = chess.move(san);
    const uci = uciOf(m);
    const list = (rep.nodes[key] ??= []);
    if (list.includes(uci)) return;
    if (sideOf(fen) === side && list.length) {
      const old = new Chess(fen);
      const oldMove = playUci(old, list[0]);
      res.replaced.push([ply, oldMove?.san ?? list[0], m.san]);
      list.length = 0;
    }
    list.push(uci);
    res.added++;
  });
  if (res.replaced.length) prune(rep);
  return res;
}

/** Remove the last move of a line (and everything only reachable through it). */
export function removeLast(rep: Rep, sans: string[]): boolean {
  if (!sans.length) return false;
  const chess = new Chess();
  for (const san of sans.slice(0, -1)) chess.move(san);
  const key = positionKey(chess.fen());
  const uci = uciOf(chess.move(sans[sans.length - 1]));
  const list = rep.nodes[key];
  if (!list?.includes(uci)) return false;
  rep.nodes[key] = list.filter((u) => u !== uci);
  prune(rep);
  return true;
}

/** Is every move of this line part of the repertoire? */
export function hasLine(rep: Rep, sans: string[]): boolean {
  const chess = new Chess();
  for (const san of sans) {
    const key = positionKey(chess.fen());
    if (!rep.nodes[key]?.includes(uciOf(chess.move(san)))) return false;
  }
  return sans.length > 0;
}

export interface CardRef {
  /** `${side}|${positionKey}` (stable SRS id) */
  id: string;
  key: string;
  fen: string;
  uci: string;
}

export const cardId = (side: Side, key: string) => `${side}|${key}`;

/** Every your-turn position in the repertoire (one card each). */
export function cards(rep: Rep, side: Side): CardRef[] {
  const out: CardRef[] = [];
  for (const [key, fen] of positions(rep)) {
    const mv = rep.nodes[key]?.[0];
    if (mv && sideOf(fen) === side) out.push({ id: cardId(side, key), key, fen, uci: mv });
  }
  return out;
}

/**
 * Keys of positions whose subtree (including itself) contains a your-turn
 * position matching `pred`. Used to steer training toward due cards.
 */
export function subtreesWith(rep: Rep, side: Side, pred: (key: string) => boolean): Set<string> {
  const fens = positions(rep);
  const memo = new Map<string, boolean>();
  const visit = (key: string): boolean => {
    const known = memo.get(key);
    if (known !== undefined) return known;
    memo.set(key, false); // cycle guard
    const fen = fens.get(key);
    if (!fen) return false;
    const moves = rep.nodes[key] ?? [];
    let hit = moves.length > 0 && sideOf(fen) === side && pred(key);
    for (const uci of moves) {
      const c = new Chess(fen);
      if (playUci(c, uci) && visit(positionKey(c.fen()))) hit = true;
    }
    memo.set(key, hit);
    return hit;
  };
  visit(positionKey(START_FEN));
  return new Set([...memo].filter(([, v]) => v).map(([k]) => k));
}
