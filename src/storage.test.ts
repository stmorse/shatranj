import { describe, expect, it } from 'vitest';
import { createStore, type Backend } from './storage';

function memoryBackend(): Backend & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
    key: (i) => [...map.keys()][i] ?? null,
    get length() {
      return map.size;
    },
  };
}

describe('store', () => {
  it('returns fallback when missing', () => {
    const s = createStore(memoryBackend());
    expect(s.get('settings', 1, { a: 1 })).toEqual({ a: 1 });
  });

  it('round-trips a value', () => {
    const s = createStore(memoryBackend());
    s.set('settings', 1, { coords: false });
    expect(s.get('settings', 1, { coords: true })).toEqual({ coords: false });
  });

  it('migrates old versions, or falls back without a migrator', () => {
    const s = createStore(memoryBackend());
    s.set('x', 1, { n: 2 });
    expect(s.get('x', 2, { n: 0 })).toEqual({ n: 0 });
    expect(s.get('x', 2, { n: 0 }, (d) => ({ n: (d as { n: number }).n * 10 }))).toEqual({ n: 20 });
  });

  it('falls back on corrupt data', () => {
    const b = memoryBackend();
    b.setItem('shatranj:x', '{not json');
    expect(createStore(b).get('x', 1, 'ok')).toBe('ok');
  });

  it('exports and imports only shatranj keys', () => {
    const a = memoryBackend();
    a.setItem('other', 'ignore me');
    const s1 = createStore(a);
    s1.set('settings', 1, { coords: false });
    const dump = s1.exportAll();

    const b = memoryBackend();
    expect(createStore(b).importAll(dump)).toBe(1);
    expect(createStore(b).get('settings', 1, null)).toEqual({ coords: false });
    expect(b.map.has('other')).toBe(false);
  });

  it('rejects foreign backups', () => {
    expect(() => createStore(memoryBackend()).importAll('{"entries":{}}')).toThrow();
  });
});
