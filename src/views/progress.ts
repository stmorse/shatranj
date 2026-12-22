// Tactics progress: your rating over time and accuracy by motif.
// Tapping a motif drills it at your rating.

import type { Cleanup } from '../router';
import { updateSettings } from '../settings';
import { provisional } from '../tactics/rating';
import { MIN_MOTIF_N, summarize } from '../tactics/stats';
import { loadTactics } from '../tactics/store';
import { tacticsTabs } from '../ui/subtabs';

const SERIES_MAX = 300;

export function progressView(el: HTMLElement): Cleanup {
  const { history, glicko } = loadTactics();
  const s = summarize(history);

  const page = document.createElement('div');
  page.className = 'page progress';
  page.append(tacticsTabs('progress'));
  el.append(page);

  if (!s.attempts) {
    page.append(p('muted empty', 'Solve a few puzzles to see your progress.'));
    return () => {};
  }

  // ---- rating ----
  const head = div('pg-rating');
  head.append(
    span('n', `${Math.round(glicko.r)}${provisional(glicko) ? '?' : ''}`),
    span('l', provisional(glicko) ? 'Puzzle rating · calibrating' : `Puzzle rating · ±${Math.round(2 * glicko.rd)}`),
  );
  page.append(head);
  if (s.series.length > 1) page.append(sparkline(s.series.slice(-SERIES_MAX), s.peak!));

  const stats = div('train-stats');
  stats.append(
    stat(String(s.attempts), 'puzzles'),
    stat(`${Math.round((100 * s.solved) / s.attempts)}%`, 'clean solves'),
    stat(String(s.today), 'today'),
  );
  page.append(stats);

  // ---- motifs ----
  if (s.motifs.length) {
    const table = div('pg-motifs');
    const ranked = s.motifs.some((m) => m.n >= MIN_MOTIF_N);
    table.append(p('muted pg-h', ranked ? 'By motif · weakest first' : 'By motif'));
    for (const m of s.motifs) {
      const pct = Math.round((100 * m.ok) / m.n);
      const row = document.createElement('a');
      row.className = 'pg-motif';
      if (m.n < MIN_MOTIF_N) row.classList.add('few');
      row.href = '#/tactics';
      row.title = `Practice ${m.label.toLowerCase()}`;
      row.addEventListener('click', () => updateSettings({ puzzleThemes: [m.tag], puzzleAuto: true }));
      const bar = div('bar');
      const fill = div('fill');
      fill.style.width = `${pct}%`;
      bar.append(fill);
      row.append(span('name', m.label), bar, span('pct', `${pct}%`), span('cnt', String(m.n)));
      table.append(row);
    }
    page.append(table);
  }

  return () => {};
}

function sparkline(series: number[], peak: number): HTMLElement {
  const W = 300;
  const H = 60;
  const lo = Math.min(...series);
  const hi = Math.max(...series);
  const span_ = Math.max(hi - lo, 50);
  const mid = (hi + lo) / 2;
  const y = (r: number) => H - 4 - ((r - (mid - span_ / 2)) / span_) * (H - 8);
  const x = (i: number) => (i / (series.length - 1)) * W;
  const pts = series.map((r, i) => `${x(i).toFixed(1)},${y(r).toFixed(1)}`).join(' ');

  const wrap = div('pg-spark');
  wrap.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
      <polyline points="${pts}" fill="none" stroke="var(--accent)" stroke-width="1.5" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>
    </svg>`;
  const legend = div('pg-spark-legend');
  legend.append(span('', `last ${series.length}`), span('', `peak ${peak}`));
  wrap.append(legend);
  return wrap;
}

function stat(n: string, l: string): HTMLElement {
  const d = div('stat');
  d.append(span('n', n), span('l', l));
  return d;
}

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

function p(cls: string, text: string): HTMLParagraphElement {
  const e = document.createElement('p');
  e.className = cls;
  e.textContent = text;
  return e;
}
