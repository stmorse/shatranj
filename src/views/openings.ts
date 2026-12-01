// Openings: for now a free analysis board (move list + navigation).
// Phase 1a adds book moves / stats / names from public/data/book.

import type { Cleanup } from '../router';
import { loadSettings } from '../settings';
import { Board } from '../ui/board';
import { iconButton, icons } from '../ui/icons';
import { boardLayout } from '../ui/layout';
import { renderMoveList } from '../ui/moveList';

export function openingsView(el: HTMLElement): Cleanup {
  const { boardSlot, panel } = boardLayout(el);

  const moves = document.createElement('div');
  moves.className = 'move-list';

  const board = new Board(boardSlot, {
    coordinates: loadSettings().coordinates,
    onMove: () => update(),
  });
  const update = () => renderMoveList(moves, board.history());

  const controls = document.createElement('div');
  controls.className = 'controls';
  controls.append(
    iconButton(icons.first, 'Reset', () => {
      board.load();
      update();
    }),
    iconButton(icons.back, 'Back', () => {
      board.undo();
      update();
    }),
    iconButton(icons.flip, 'Flip board', () => board.flip()),
  );

  panel.append(moves, controls);
  update();

  const onKey = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement) return;
    if (e.key === 'ArrowLeft') {
      board.undo();
      update();
    } else if (e.key === 'f') board.flip();
  };
  window.addEventListener('keydown', onKey);

  return () => {
    window.removeEventListener('keydown', onKey);
    board.destroy();
  };
}
