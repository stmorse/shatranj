// Versioned localStorage wrapper. Every value is stored as an envelope
// { v: <schema version>, data: <value> } under a `shatranj:` key, so future
// schema changes can migrate old data instead of silently breaking.

const PREFIX = 'shatranj:';

interface Envelope<T> {
  v: number;
  data: T;
}

export type Migrate<T> = (data: unknown, fromVersion: number) => T;

/** Minimal subset of the Web Storage API, so tests can pass an in-memory fake. */
export type Backend = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

export function createStore(backend: Backend) {
  return {
    get<T>(key: string, version: number, fallback: T, migrate?: Migrate<T>): T {
      const raw = backend.getItem(PREFIX + key);
      if (raw === null) return fallback;
      try {
        const env = JSON.parse(raw) as Envelope<unknown>;
        if (env.v === version) return env.data as T;
        if (migrate) return migrate(env.data, env.v);
      } catch {
        // Corrupt entry: fall through to fallback.
      }
      return fallback;
    },

    set<T>(key: string, version: number, data: T): void {
      const env: Envelope<T> = { v: version, data };
      backend.setItem(PREFIX + key, JSON.stringify(env));
    },

    remove(key: string): void {
      backend.removeItem(PREFIX + key);
    },

    /** Serialize every shatranj entry, for a user-downloadable backup. */
    exportAll(): string {
      const out: Record<string, unknown> = {};
      for (let i = 0; i < backend.length; i++) {
        const k = backend.key(i);
        if (k?.startsWith(PREFIX)) out[k.slice(PREFIX.length)] = JSON.parse(backend.getItem(k)!);
      }
      return JSON.stringify({ app: 'shatranj', exported: new Date().toISOString(), entries: out });
    },

    /** Restore from exportAll() output. Overwrites matching keys; leaves others. */
    importAll(json: string): number {
      const parsed = JSON.parse(json) as { app?: string; entries?: Record<string, unknown> };
      if (parsed.app !== 'shatranj' || !parsed.entries) throw new Error('Not a shatranj backup');
      const entries = Object.entries(parsed.entries);
      for (const [k, env] of entries) backend.setItem(PREFIX + k, JSON.stringify(env));
      return entries.length;
    },
  };
}

export type Store = ReturnType<typeof createStore>;

export const store = createStore(globalThis.localStorage);
