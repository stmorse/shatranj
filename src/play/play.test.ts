import { describe, expect, it } from 'vitest';
import { Engine, type EngineWorker } from './engine';
import { Game } from './game';

const play = (g: Game, line: string) => line.split(' ').forEach((m) => expect(g.move(m)).not.toBeNull());

describe('Game', () => {
  it('scores checkmate for the right side', () => {
    const lost = new Game('white', 1500);
    play(lost, 'f3 e5 g4 Qh4');
    expect(lost.result).toEqual({ score: '0-1', reason: 'Checkmate' });
    expect(lost.outcome).toBe('loss');
    const won = new Game('black', 1500);
    play(won, 'f3 e5 g4 Qh4');
    expect(won.outcome).toBe('win');
  });

  it('ends on resignation and threefold repetition', () => {
    const g = new Game('black', null);
    play(g, 'e4');
    g.resigned = true;
    expect(g.result?.score).toBe('1-0');
    expect(g.outcome).toBe('loss');
    const d = new Game('white', null);
    play(d, 'Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1');
    expect(d.result).toBeNull();
    play(d, 'Ng8');
    expect(d.result?.reason).toBe('Threefold repetition');
    expect(d.outcome).toBe('draw');
  });

  it('takes back to before your last move', () => {
    const g = new Game('white', 1500);
    expect(g.takebackPlies).toBe(0);
    play(g, 'e4');
    expect(g.takebackPlies).toBe(1); // engine still thinking
    play(g, 'e5 Nf3 Nc6');
    g.takeback();
    expect(g.sans).toEqual(['e4', 'e5']);
    const b = new Game('black', 1500);
    play(b, 'e4');
    expect(b.takebackPlies).toBe(0);
    play(b, 'e5 Nf3');
    b.takeback();
    expect(b.sans).toEqual(['e4']);
  });

  it('accepts UCI, survives a save, and writes PGN', () => {
    const g = new Game('black', 1700, new Date(2026, 0, 5).getTime());
    play(g, 'e2e4 e7e5');
    const r = Game.restore(JSON.parse(JSON.stringify(g.save())));
    expect(r.ucis).toEqual(['e2e4', 'e7e5']);
    const pgn = r.pgn();
    expect(pgn).toContain('[White "Stockfish (1700)"]');
    expect(pgn).toContain('[Date "2026.01.05"]');
    expect(pgn).toMatch(/1\. e4 e5 \*$/);
  });
});

/** Answers like Stockfish: `go` replies only on finish() or `stop`. */
class FakeWorker implements EngineWorker {
  onmessage: Worker['onmessage'] = null;
  onerror: Worker['onerror'] = null;
  sent: string[] = [];
  searching = false;
  postMessage(cmd: string) {
    this.sent.push(cmd);
    if (cmd === 'uci') queueMicrotask(() => this.say('uciok'));
    if (cmd.startsWith('position')) expect(this.searching).toBe(false);
    if (cmd.startsWith('go')) this.searching = true;
    if (cmd === 'stop' && this.searching) queueMicrotask(() => this.finish('a2a3'));
  }
  finish(uci: string) {
    this.searching = false;
    this.say(`bestmove ${uci} ponder e7e5`);
  }
  terminate() {}
  private say(data: string) {
    this.onmessage?.call(this as unknown as Worker, { data } as MessageEvent);
  }
}

const tick = () => new Promise((r) => setTimeout(r));

describe('Engine', () => {
  it('sets strength and position, and returns the move', async () => {
    const w = new FakeWorker();
    const p = new Engine(() => w).bestMove(['e2e4'], 1500);
    await tick();
    w.finish('c7c5');
    expect(await p).toBe('c7c5');
    expect(w.sent).toContain('setoption name UCI_Elo value 1500');
    expect(w.sent).toContain('position startpos moves e2e4');
  });

  it('drops a superseded search and answers the new one', async () => {
    const w = new FakeWorker();
    const e = new Engine(() => w);
    const first = e.bestMove(['e2e4'], null);
    await tick();
    const second = e.bestMove(['d2d4'], null);
    expect(await first).toBeNull();
    await tick();
    w.finish('d7d5');
    expect(await second).toBe('d7d5');
  });

  it('rejects when the worker fails', async () => {
    const w = new FakeWorker();
    const p = new Engine(() => w).bestMove([], null);
    w.onerror?.call(w as unknown as Worker, {} as ErrorEvent);
    await expect(p).rejects.toThrow('Engine failed');
  });
});
