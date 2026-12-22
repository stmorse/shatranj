// Segmented links for sub-pages, e.g. Openings → Explore | Train.

export function subtabs(items: [href: string, label: string][], active: string): HTMLElement {
  const nav = document.createElement('nav');
  nav.className = 'seg subtabs';
  for (const [href, label] of items) {
    const a = document.createElement('a');
    a.href = href;
    a.textContent = label;
    if (href === active) a.classList.add('active');
    nav.append(a);
  }
  return nav;
}

export const openingsTabs = (active: 'explore' | 'train') =>
  subtabs(
    [
      ['#/openings', 'Explore'],
      ['#/openings/train', 'Train'],
    ],
    active === 'explore' ? '#/openings' : '#/openings/train',
  );

export const tacticsTabs = (active: 'puzzles' | 'progress') =>
  subtabs(
    [
      ['#/tactics', 'Puzzles'],
      ['#/tactics/progress', 'Progress'],
    ],
    active === 'puzzles' ? '#/tactics' : '#/tactics/progress',
  );
