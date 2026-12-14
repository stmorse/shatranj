import '@lichess-org/chessground/assets/chessground.base.css';
import '@lichess-org/chessground/assets/chessground.cburnett.css';
import './styles/main.css';
import './styles/board.css';

import { startRouter, type Route } from './router';
import { icons } from './ui/icons';
import { openingsView } from './views/openings';
import { placeholderView } from './views/placeholder';
import { tacticsView } from './views/tactics';

const routes: (Route & { icon: string })[] = [
  { path: 'openings', label: 'Openings', icon: icons.openings, view: openingsView },
  { path: 'tactics', label: 'Tactics', icon: icons.tactics, view: tacticsView },
  { path: 'play', label: 'Play', icon: icons.play, view: placeholderView('Coming soon') },
];

const app = document.getElementById('app')!;
app.innerHTML = `
  <header class="topbar">
    <a class="brand" href="#/">shatranj</a>
    <nav class="nav"></nav>
  </header>
  <main class="outlet"></main>
`;

const nav = app.querySelector<HTMLElement>('.nav')!;
for (const r of routes) {
  const a = document.createElement('a');
  a.href = `#/${r.path}`;
  a.dataset.path = r.path;
  a.innerHTML = `${r.icon}<span>${r.label}</span>`;
  nav.append(a);
}

startRouter(routes, app.querySelector<HTMLElement>('.outlet')!, (path) => {
  for (const a of nav.querySelectorAll<HTMLAnchorElement>('a')) {
    a.classList.toggle('active', a.dataset.path === path);
  }
});
