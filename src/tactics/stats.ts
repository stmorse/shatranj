// Summaries of puzzle history for the progress page.

import type { Attempt } from './store';
import { MOTIFS } from './themes';

export interface MotifStat {
  tag: string;
  label: string;
  n: number;
  ok: number;
}

export interface Summary {
  attempts: number;
  solved: number;
  today: number;
  /** Rating after each rated attempt, oldest first. */
  series: number[];
  peak: number | null;
  motifs: MotifStat[];
}

/** Below this many attempts a motif's accuracy isn't ranked. */
export const MIN_MOTIF_N = 5;

export function summarize(history: Attempt[], now = Date.now()): Summary {
  const dayStart = new Date(now).setHours(0, 0, 0, 0);
  const counts = new Map<string, { n: number; ok: number }>(MOTIFS.map(([t]) => [t, { n: 0, ok: 0 }]));
  const series: number[] = [];
  let solved = 0;
  let today = 0;
  for (const a of history) {
    if (a.ok) solved++;
    if (a.t >= dayStart) today++;
    if (a.r !== undefined) series.push(a.r);
    for (const t of a.themes) {
      const c = counts.get(t);
      if (c) {
        c.n++;
        if (a.ok) c.ok++;
      }
    }
  }
  const motifs = MOTIFS.map(([tag, label]) => ({ tag, label, ...counts.get(tag)! })).filter((m) => m.n > 0);
  // Weakest first among motifs with enough data; the rest after, by volume.
  const acc = (m: MotifStat) => m.ok / m.n;
  motifs.sort((a, b) => {
    const ra = a.n >= MIN_MOTIF_N;
    const rb = b.n >= MIN_MOTIF_N;
    if (ra !== rb) return ra ? -1 : 1;
    return ra ? acc(a) - acc(b) || b.n - a.n : b.n - a.n;
  });
  return {
    attempts: history.length,
    solved,
    today,
    series,
    peak: series.length ? Math.max(...series) : null,
    motifs,
  };
}
