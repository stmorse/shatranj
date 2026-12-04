// Openings explorer: board + opening name + book moves with results.
// State is a line of SAN moves and a cursor into it, so stepping back keeps
// the rest of the line available to step forward through again.

import { Chess } from 'chess.js';
import { bookMeta, bookMoves, type BookMove, type BookSource } from '../openings/book';
import { positionKey } from '../openings/key';
import { openingName } from '../openings/names';
import { addLine, hasLine, removeLast, type Side } from '../openings/repertoire';
import { loadRepertoire, saveRepertoire } from '../openings/repStore';
import type { Cleanup } from '../router';
import { loadSettings, updateSettings } from '../settings';
import { Board } from '../ui/board';
import { iconButton, icons } from '../ui/icons';
import { boardLayout } from '../ui/layout';
import { renderMoveLine } from '../ui/moveList';
import { openingsTabs } from '../ui/subtabs';
import { trainView } from './train';

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
const full = new Intl.NumberFormat('en');

export function openingsView(el: HTMLElement, sub: string[]): Cleanup {
  return sub[0] === 'train' ? trainView(el) : explorerView(el);
}

function explorerView(el: HTMLElement): Cleanup {
  const settings = loadSettings();
  const repertoire = loadRepertoire();
  let source: BookSource = settings.bookSource;
  let line: string[] = [];
  let cursor = 0;
  let renderToken = 0;

  const { boardSlot, panel } = boardLayout(el);
  panel.classList.add('explorer');

  // ---- panel structure ----
  const nameEl = div('op-name');
  const toggle = div('seg');
  const sources: [BookSource, string][] = [
    ['masters', 'Masters'],
    ['online', 'Online'],
  ];
  const toggleBtns = sources.map(([s, label]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.addEventListener('click', () => {
      source = s;
      updateSettings({ bookSource: s });
      refresh();
    });
    toggle.append(b);
    return [s, b] as const;
  });
  const bookEl = div('book');
  const lineEl = div('move-line');
  const noteEl = div('note');
  const controls = div('controls');
  panel.append(openingsTabs('explore'), nameEl, toggle, bookEl, lineEl, noteEl, controls);

  // Repertoire side follows the board: white at the bottom = White repertoire.
  const side = (): Side => board.orientation;
  const sideLabel = () => (side() === 'white' ? 'White' : 'Black');

  const board = new Board(boardSlot, {
    coordinates: settings.coordinates,
    onMove: (m, byUser) => {
      if (!byUser) return;
      if (line[cursor] === m.san) cursor++;
      else {
        line = [...line.slice(0, cursor), m.san];
        cursor = line.length;
      }
      refresh();
    },
  });

  const goto = (ply: number) => {
    ply = Math.max(0, Math.min(line.length, ply));
    if (ply === cursor) return;
    board.setLine(line.slice(0, ply));
    cursor = ply;
    refresh();
  };

  const bookmark = iconButton(icons.bookmark, 'Add line to repertoire', () => toggleLine());
  bookmark.classList.add('bookmark');
  controls.append(
    iconButton(icons.first, 'Start', () => goto(0)),
    iconButton(icons.back, 'Back', () => goto(cursor - 1)),
    iconButton(icons.forward, 'Forward', () => goto(cursor + 1)),
    iconButton(icons.flip, 'Flip board', () => {
      board.flip();
      refresh();
    }),
    bookmark,
  );

  let noteTimer = 0;
  function note(text: string) {
    noteEl.textContent = text;
    noteEl.classList.add('show');
    clearTimeout(noteTimer);
    noteTimer = window.setTimeout(() => noteEl.classList.remove('show'), 3500);
  }

  /** Save the current line, or if it's already saved, remove its last move. */
  function toggleLine() {
    const cur = line.slice(0, cursor);
    if (!cur.length) return;
    const rep = repertoire[side()];
    if (hasLine(rep, cur)) {
      removeLast(rep, cur);
      note(`Removed ${moveLabel(cur.length - 1, cur[cur.length - 1])} from ${sideLabel()}`);
    } else {
      const res = addLine(rep, side(), cur);
      const r = res.replaced[0];
      note(r ? `${sideLabel()}: replaced ${moveLabel(r[0], r[1])} with ${r[2]}` : `Saved to ${sideLabel()}`);
    }
    saveRepertoire(repertoire);
    refresh();
  }

  // ---- rendering ----
  async function refresh() {
    const token = ++renderToken;
    for (const [s, b] of toggleBtns) b.classList.toggle('active', s === source);
    renderMoveLine(lineEl, line, cursor, goto);
    board.setArrows([]);

    const saved = hasLine(repertoire[side()], line.slice(0, cursor));
    bookmark.innerHTML = saved ? icons.bookmarkFilled : icons.bookmark;
    bookmark.classList.toggle('on', saved);
    bookmark.disabled = cursor === 0;
    const label = saved ? `Remove last move from ${sideLabel()} repertoire` : `Add line to ${sideLabel()} repertoire`;
    bookmark.title = label;
    bookmark.setAttribute('aria-label', label);

    const fen = board.fen;
    const fens = [new Chess().fen(), ...board.history().map((m) => m.after)];
    const [name, moves, meta] = await Promise.all([
      openingName(fens).catch(() => null),
      bookMoves(source, fen).catch(() => null),
      bookMeta(source).catch(() => null),
    ]);
    if (token !== renderToken) return; // a newer refresh superseded this one

    nameEl.replaceChildren();
    if (name) {
      nameEl.append(span('eco', name.eco), span('name', name.name));
    } else if (cursor === 0) {
      nameEl.append(span('name muted', 'Starting position'));
    }

    renderBook(fen, moves, meta?.games);
  }

  function renderBook(fen: string, moves: BookMove[] | null, sourceGames?: number) {
    bookEl.replaceChildren();
    if (moves === null) {
      bookEl.append(span('muted empty', 'Book unavailable'));
      return;
    }
    if (moves.length === 0) {
      bookEl.append(span('muted empty', 'Out of book'));
      return;
    }
    const pos = new Chess(fen);
    const repMoves = repertoire[side()].nodes[positionKey(fen)] ?? [];
    const posTotal = moves.reduce((a, m) => a + m.total, 0);

    for (const m of moves) {
      let san: string;
      try {
        san = pos.move({ from: m.uci.slice(0, 2), to: m.uci.slice(2, 4), promotion: m.uci[4] }).san;
        pos.undo();
      } catch {
        continue; // shouldn't happen; skip rather than break the table
      }
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'book-row';
      if (repMoves.includes(m.uci)) row.classList.add('in-rep');
      row.title = `${full.format(m.total)} games`;
      row.append(span('san', san), span('share', sharePct(m.total, posTotal)), span('games', compact.format(m.total)), wdbBar(m));
      row.addEventListener('click', () => board.play(san) && onBookPlay(san));
      row.addEventListener('pointerenter', () => board.setArrows([m.uci]));
      row.addEventListener('pointerleave', () => board.setArrows([]));
      bookEl.append(row);
    }

    const foot = div('book-row total');
    foot.append(span('san', 'Σ'), span('share', ''), span('games', compact.format(posTotal)), wdbBar(sumWdb(moves)));
    if (sourceGames) foot.title = `${full.format(posTotal)} of ${full.format(sourceGames)} games`;
    bookEl.append(foot);
  }

  // Board.play() fires onMove with byUser=false; mirror the user-move bookkeeping.
  function onBookPlay(san: string) {
    if (line[cursor] === san) cursor++;
    else {
      line = [...line.slice(0, cursor), san];
      cursor = line.length;
    }
    refresh();
  }

  // ---- keyboard ----
  const onKey = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey) return;
    const k: Record<string, () => void> = {
      ArrowLeft: () => goto(cursor - 1),
      ArrowRight: () => goto(cursor + 1),
      Home: () => goto(0),
      End: () => goto(line.length),
      f: () => board.flip(),
    };
    if (k[e.key]) {
      e.preventDefault();
      k[e.key]();
    }
  };
  window.addEventListener('keydown', onKey);

  refresh();

  return () => {
    renderToken++;
    window.removeEventListener('keydown', onKey);
    board.destroy();
  };
}

// ---- helpers ----

function div(cls: string): HTMLDivElement {
  const d = document.createElement('div');
  d.className = cls;
  return d;
}

function span(cls: string, text: string): HTMLSpanElement {
  const s = document.createElement('span');
  s.className = cls;
  s.textContent = text;
  return s;
}

function sumWdb(moves: BookMove[]): BookMove {
  return moves.reduce(
    (a, m) => ({ ...a, white: a.white + m.white, draws: a.draws + m.draws, black: a.black + m.black, total: a.total + m.total }),
    { uci: '', white: 0, draws: 0, black: 0, total: 0 },
  );
}

function wdbBar(m: BookMove): HTMLElement {
  const bar = div('wdb');
  for (const [cls, n] of [
    ['w', m.white],
    ['d', m.draws],
    ['b', m.black],
  ] as const) {
    const pct = (100 * n) / m.total;
    const seg = span(cls, pct >= 20 ? `${Math.round(pct)}%` : '');
    seg.style.width = `${pct}%`;
    bar.append(seg);
  }
  return bar;
}

function sharePct(n: number, total: number): string {
  const p = (100 * n) / total;
  return p < 1 ? '<1%' : `${Math.round(p)}%`;
}

function moveLabel(ply: number, san: string): string {
  return `${Math.floor(ply / 2) + 1}.${ply % 2 ? '..' : ''}${san}`;
}
