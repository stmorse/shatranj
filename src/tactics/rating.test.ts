import { describe, expect, it } from 'vitest';
import { INITIAL, rate } from './rating';
import { summarize } from './stats';
import type { Attempt } from './store';

describe('glicko-2', () => {
  it('a win against a weaker opponent gains a little and narrows the deviation', () => {
    const p = rate({ r: 1500, rd: 200, vol: 0.06 }, 1400, 1, 30);
    expect(p.r).toBeGreaterThan(1500);
    expect(p.r).toBeLessThan(1600);
    expect(p.rd).toBeLessThan(200);
  });

  it('moves up on a win, down on a loss, symmetric at equal ratings', () => {
    const up = rate(INITIAL, 1500, 1);
    const down = rate(INITIAL, 1500, 0);
    expect(up.r - 1500).toBeCloseTo(1500 - down.r, 6);
    expect(up.r).toBeGreaterThan(1600); // provisional ratings move fast
  });

  it('settles: deviation shrinks and changes get small', () => {
    let p = INITIAL;
    for (let i = 0; i < 60; i++) p = rate(p, 1500, (i % 2) as 0 | 1);
    expect(p.rd).toBeLessThan(70);
    const next = rate(p, 1500, 1);
    expect(next.r - p.r).toBeLessThan(15);
  });

  it('beating a much weaker puzzle gains little', () => {
    let p = INITIAL;
    for (let i = 0; i < 40; i++) p = rate(p, 1800, (i % 2) as 0 | 1);
    const gain = rate(p, 1000, 1).r - p.r;
    expect(gain).toBeGreaterThan(0);
    expect(gain).toBeLessThan(2);
  });
});

describe('summarize', () => {
  const at = (id: string, ok: boolean, themes: string[], r?: number, t = 0): Attempt => ({ id, rating: 1500, themes, ok, t, r });

  it('counts motifs and ranks weakest first once there is enough data', () => {
    const h: Attempt[] = [];
    for (let i = 0; i < 6; i++) h.push(at(`f${i}`, i < 5, ['fork', 'middlegame'], 1500 + i));
    for (let i = 0; i < 5; i++) h.push(at(`p${i}`, i < 1, ['pin']));
    h.push(at('s', false, ['skewer']));
    const s = summarize(h);
    expect(s.attempts).toBe(12);
    expect(s.solved).toBe(6);
    expect(s.series).toEqual([1500, 1501, 1502, 1503, 1504, 1505]);
    expect(s.peak).toBe(1505);
    expect(s.motifs.map((m) => m.tag)).toEqual(['pin', 'fork', 'skewer']);
    expect(s.motifs[0]).toMatchObject({ n: 5, ok: 1 });
  });
});
