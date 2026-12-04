// Inline SVG icons (stroke-based, inherit currentColor).

const svg = (body: string) =>
  `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const icons = {
  back: svg('<path d="M15 6l-6 6 6 6"/>'),
  forward: svg('<path d="M9 6l6 6-6 6"/>'),
  first: svg('<path d="M17 6l-6 6 6 6"/><path d="M7 6v12"/>'),
  flip: svg('<path d="M7 4v16"/><path d="M3 8l4-4 4 4"/><path d="M17 20V4"/><path d="M13 16l4 4 4-4"/>'),
  bookmark: svg('<path d="M6 4h12v16l-6-4-6 4z"/>'),
  bookmarkFilled: svg('<path d="M6 4h12v16l-6-4-6 4z" fill="currentColor"/>'),
  hint: svg('<path d="M9 18h6"/><path d="M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>'),
  stop: svg('<rect x="6" y="6" width="12" height="12" rx="1.5"/>'),
  openings: svg('<path d="M4 19V5"/><path d="M4 12h6l4-6h6"/><path d="M10 12l4 6h6"/>'),
  tactics: svg('<path d="M13 3L5 14h6l-1 7 8-11h-6l1-7z"/>'),
  play: svg('<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 12h16M12 4v16"/>'),
};

export function iconButton(icon: string, label: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.className = 'icon-btn';
  b.type = 'button';
  b.title = label;
  b.setAttribute('aria-label', label);
  b.innerHTML = icon;
  b.addEventListener('click', onClick);
  return b;
}
