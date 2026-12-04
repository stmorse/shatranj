// Spaced repetition: a simplified SM-2.
// Pass: 1 day → 3 days → interval × ease. Fail: back to "due now", ease drops.

export interface CardState {
  ease: number;
  /** days */
  interval: number;
  /** epoch ms */
  due: number;
  reps: number;
  lapses: number;
}

const DAY = 86_400_000;
const MIN_EASE = 1.3;
const START_EASE = 2.5;

export function isDue(c: CardState | undefined, now = Date.now()): boolean {
  return !c || c.due <= now;
}

export function isNew(c: CardState | undefined): boolean {
  return !c || c.reps === 0;
}

export function review(c: CardState | undefined, pass: boolean, now = Date.now()): CardState {
  const prev = c ?? { ease: START_EASE, interval: 0, due: now, reps: 0, lapses: 0 };
  if (!pass) {
    return {
      ease: Math.max(MIN_EASE, prev.ease - 0.2),
      interval: 0,
      due: now,
      reps: prev.reps + 1,
      lapses: prev.lapses + (prev.interval > 0 ? 1 : 0),
    };
  }
  const interval = prev.interval < 1 ? 1 : prev.interval < 3 ? 3 : Math.round(prev.interval * prev.ease);
  return { ease: prev.ease, interval, due: now + interval * DAY, reps: prev.reps + 1, lapses: prev.lapses };
}
