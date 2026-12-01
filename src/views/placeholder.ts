// Placeholder for sections not yet built: a static board and a quiet label.

import type { View } from '../router';
import { loadSettings } from '../settings';
import { Board } from '../ui/board';
import { boardLayout } from '../ui/layout';

export function placeholderView(label: string): View {
  return (el) => {
    const { boardSlot, panel } = boardLayout(el);
    const board = new Board(boardSlot, { movable: 'none', coordinates: loadSettings().coordinates });
    const p = document.createElement('p');
    p.className = 'muted';
    p.textContent = label;
    panel.append(p);
    return () => board.destroy();
  };
}
