// Standard page layout: board area + side panel.
// Desktop: side by side. Mobile: panel stacks under the board.

export function boardLayout(el: HTMLElement): { boardSlot: HTMLElement; panel: HTMLElement } {
  const wrap = document.createElement('div');
  wrap.className = 'board-layout';
  const boardSlot = document.createElement('div');
  boardSlot.className = 'board-slot';
  const panel = document.createElement('aside');
  panel.className = 'panel';
  wrap.append(boardSlot, panel);
  el.append(wrap);
  return { boardSlot, panel };
}
