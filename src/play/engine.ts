// Stockfish in a Web Worker, spoken to over UCI. One search at a time: a new
// request stops the running one, whose caller gets null.

export type EngineWorker = Pick<Worker, 'postMessage' | 'terminate' | 'onmessage' | 'onerror'>;

const URL_JS = `${import.meta.env.BASE_URL}engine/stockfish-19-lite-single.js`;
const MOVE_TIME = 800;

/** Offered strengths. Stockfish's own limiter covers 1320–3190; null = unlimited. */
export const STRENGTHS: (number | null)[] = [1320, 1500, 1700, 1900, 2100, 2300, 2500, 2800, null];

export class Engine {
  private readonly worker: EngineWorker;
  private readonly ready: Promise<void>;
  private fail!: (e: Error) => void;
  private readonly failed: Promise<never>;
  private onLine: ((line: string) => void) | null = null;
  /** Settles when the engine is idle. */
  private idle: Promise<unknown> = Promise.resolve();
  private latest = 0;

  constructor(create: () => EngineWorker = () => new Worker(URL_JS)) {
    this.failed = new Promise<never>((_, reject) => (this.fail = reject));
    this.failed.catch(() => {}); // handled by whoever is waiting on a move
    this.worker = create();
    this.worker.onmessage = (e) => this.onLine?.(String(e.data));
    this.worker.onerror = () => this.fail(new Error('Engine failed to load'));
    this.ready = this.ask('uci', 'uciok').then(() => {});
    this.idle = this.ready;
  }

  /** Best move in UCI, or null if superseded or cancelled. Rejects if the engine can't run. */
  bestMove(ucis: string[], elo: number | null): Promise<string | null> {
    this.cancel();
    const my = this.latest;
    const run = async () => {
      if (my !== this.latest) return null;
      if (ucis.length < 2) this.worker.postMessage('ucinewgame');
      this.worker.postMessage(`setoption name UCI_LimitStrength value ${elo !== null}`);
      if (elo !== null) this.worker.postMessage(`setoption name UCI_Elo value ${elo}`);
      this.worker.postMessage(`position startpos${ucis.length ? ` moves ${ucis.join(' ')}` : ''}`);
      const line = await this.ask(`go movetime ${MOVE_TIME}`, 'bestmove');
      return my === this.latest ? line.split(' ')[1] : null;
    };
    const p = Promise.race([this.idle.then(run), this.failed]);
    this.idle = p.catch(() => {});
    return p;
  }

  /** Drop the current search, if any; its caller gets null. */
  cancel(): void {
    this.latest++;
    this.worker.postMessage('stop');
  }

  destroy(): void {
    this.latest++;
    this.worker.terminate();
  }

  /** Send a command and wait for the line starting with `reply`. */
  private ask(cmd: string, reply: string): Promise<string> {
    return new Promise((resolve) => {
      this.onLine = (line) => {
        if (!line.startsWith(reply)) return;
        this.onLine = null;
        resolve(line);
      };
      this.worker.postMessage(cmd);
    });
  }
}
