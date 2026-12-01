import type { Move } from 'chess.js';

/** Render SAN moves as numbered pairs; highlights the latest move. */
export function renderMoveList(el: HTMLElement, moves: Move[]): void {
  el.replaceChildren();
  for (let i = 0; i < moves.length; i += 2) {
    const num = document.createElement('span');
    num.className = 'mv-num';
    num.textContent = `${i / 2 + 1}.`;
    el.append(num);
    for (const j of [i, i + 1]) {
      const cell = document.createElement('span');
      cell.className = 'mv';
      if (j < moves.length) {
        cell.textContent = moves[j].san;
        if (j === moves.length - 1) cell.classList.add('current');
      }
      el.append(cell);
    }
  }
  el.scrollTop = el.scrollHeight;
}
