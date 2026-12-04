/**
 * Inline move line: "1. e4 e5 2. Nf3 …". Moves past `cursor` render dimmed
 * (a line you stepped back from). Clicking a move jumps to the position after it.
 */
export function renderMoveLine(
  el: HTMLElement,
  sans: string[],
  cursor: number,
  onJump?: (ply: number) => void,
): void {
  el.replaceChildren();
  sans.forEach((san, i) => {
    if (i % 2 === 0) {
      const num = document.createElement('span');
      num.className = 'mv-num';
      num.textContent = `${i / 2 + 1}.`;
      el.append(num);
    }
    const mv = document.createElement('button');
    mv.type = 'button';
    mv.className = 'mv';
    mv.textContent = san;
    if (i === cursor - 1) mv.classList.add('current');
    if (i >= cursor) mv.classList.add('ahead');
    if (onJump) mv.addEventListener('click', () => onJump(i + 1));
    el.append(mv);
  });
  el.querySelector('.current')?.scrollIntoView({ block: 'nearest' });
}
