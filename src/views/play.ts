// Play a game against Stockfish.

import type { Cleanup } from '../router';
import { loadSettings, updateSettings, type PlayAs } from '../settings';
import { Engine, STRENGTHS } from '../play/engine';
import { Game, type Side } from '../play/game';
import { loadGame, saveGame } from '../play/store';
import { uciOf } from '../openings/repertoire';
import { Board } from '../ui/board';
import { iconButton, icons } from '../ui/icons';
import { boardLayout } from '../ui/layout';
import { renderMoveLine } from '../ui/moveList';

/** Shortest pause before the engine's reply, so moves don't feel instant. */
const MIN_REPLY = 500;

const COLORS: [PlayAs, string][] = [
  ['white', 'White'],
  ['random', 'Random'],
  ['black', 'Black'],
];

const strengthLabel = (elo: number | null) => (elo === null ? 'Max' : String(elo));

export function playView(el: HTMLElement): Cleanup {
  const settings = loadSettings();
  let playAs = settings.playAs;
  let elo = settings.playElo;
  let game = loadGame();
  /** Ply shown on the board; equals the game length unless stepping back. */
  let cursor = 0;
  let engine: Engine | null = null;
  let engineError = false;
  let alive = true;
  let confirmTimer = 0;

  // ---- layout ----
  const { boardSlot, panel } = boardLayout(el);
  panel.classList.add('play');
  const statusEl = div('pz-status');
  const infoEl = div('pz-info');
  const setupEl = div('play-setup');
  const actions = div('play-actions');
  const lineEl = div('move-line');
  const controls = div('controls');
  panel.append(statusEl, infoEl, setupEl, actions, lineEl, controls);

  const board = new Board(boardSlot, {
    movable: 'none',
    coordinates: settings.coordinates,
    onMove: (m, byUser) => {
      if (!byUser || !game) return;
      game.move(uciOf(m));
      cursor = game.sans.length;
      saveGame(game);
      render();
      think();
    },
  });

  // ---- setup ----
  const colorSeg = div('seg');
  const colorBtns = COLORS.map(([c, label]) => {
    const b = textButton(label, () => {
      playAs = c;
      updateSettings({ playAs });
      if (!game && c !== 'random') board.setOrientation(c);
      renderSetup();
    });
    colorSeg.append(b);
    return [c, b] as const;
  });
  const eloVal = span('val', '');
  const step = (d: number) => {
    elo = STRENGTHS[Math.min(STRENGTHS.length - 1, Math.max(0, strengthIndex() + d))];
    updateSettings({ playElo: elo });
    renderSetup();
  };
  const strengthIndex = () => Math.max(0, STRENGTHS.indexOf(elo));
  const weaker = textButton('−', () => step(-1), 'step');
  const stronger = textButton('+', () => step(1), 'step');
  weaker.setAttribute('aria-label', 'Weaker');
  stronger.setAttribute('aria-label', 'Stronger');
  const eloRow = div('pz-rating');
  eloRow.append(span('lbl', 'Strength'), weaker, eloVal, stronger);
  setupEl.append(colorSeg, eloRow);

  function renderSetup() {
    for (const [c, b] of colorBtns) b.classList.toggle('active', c === playAs);
    eloVal.textContent = strengthLabel(elo);
    weaker.disabled = strengthIndex() === 0;
    stronger.disabled = strengthIndex() === STRENGTHS.length - 1;
  }

  // ---- controls ----
  const firstBtn = iconButton(icons.first, 'Start', () => goto(0));
  const backBtn = iconButton(icons.back, 'Back', () => goto(cursor - 1));
  const fwdBtn = iconButton(icons.forward, 'Forward', () => goto(cursor + 1));
  controls.append(firstBtn, backBtn, fwdBtn, iconButton(icons.flip, 'Flip board', () => board.flip()));

  const resignBtn = textButton('Resign', () => {
    // Two taps, so a stray one doesn't end the game.
    if (!confirmTimer) {
      resignBtn.textContent = 'Resign?';
      confirmTimer = window.setTimeout(resetResign, 3000);
      return;
    }
    if (!game) return;
    engine?.cancel();
    game.resigned = true;
    saveGame(game);
    showEnd();
  }, 'btn');
  const takebackBtn = textButton('Take back', () => {
    if (!game?.takebackPlies) return;
    engine?.cancel();
    game.takeback();
    saveGame(game);
    showEnd();
  }, 'btn');
  const startBtn = textButton('Play', newGame, 'btn primary');
  const pgnBtn = textButton('Copy PGN', async () => {
    if (!game) return;
    const ok = await navigator.clipboard.writeText(game.pgn()).then(() => true, () => false);
    pgnBtn.textContent = ok ? 'Copied' : 'Copy failed';
    window.setTimeout(() => (pgnBtn.textContent = 'Copy PGN'), 1500);
  }, 'btn');
  const retryBtn = textButton('Try again', () => think(), 'btn');

  function resetResign() {
    clearTimeout(confirmTimer);
    confirmTimer = 0;
    resignBtn.textContent = 'Resign';
  }

  // ---- game flow ----
  function newGame() {
    const side: Side = playAs === 'random' ? (Math.random() < 0.5 ? 'white' : 'black') : playAs;
    game = new Game(side, elo);
    saveGame(game);
    board.setOrientation(side);
    showEnd();
    think();
  }

  /** Let the engine move, if it's its turn. */
  async function think() {
    const g = game;
    if (!g || g.result || g.userToMove) return;
    const t0 = performance.now();
    engineError = false;
    render();
    let uci: string | null;
    try {
      engine ??= new Engine();
      uci = await engine.bestMove(g.ucis, g.elo);
    } catch {
      if (!alive) return;
      engine?.destroy();
      engine = null;
      engineError = true;
      return render();
    }
    const ply = g.sans.length;
    if (uci !== null) await new Promise((r) => setTimeout(r, Math.max(0, MIN_REPLY - (performance.now() - t0))));
    // The game may have moved on (take back, resign, new game) while waiting.
    if (uci === null || !alive || g !== game || g.result || g.userToMove || g.sans.length !== ply) return;
    // Catch up first if the user was looking at an earlier move.
    if (cursor !== ply) board.setLine(g.sans);
    const m = g.move(uci);
    if (!m) return;
    saveGame(g);
    board.play(m.san);
    cursor = g.sans.length;
    render();
  }

  function goto(ply: number) {
    if (!game) return;
    ply = Math.max(0, Math.min(game.sans.length, ply));
    if (ply === cursor) return;
    board.setLine(game.sans.slice(0, ply));
    cursor = ply;
    render();
  }

  /** Put the board on the current position. */
  function showEnd() {
    board.setLine(game?.sans ?? []);
    cursor = game?.sans.length ?? 0;
    render();
  }

  // ---- rendering ----
  function render() {
    resetResign();
    const result = game?.result ?? null;
    const playing = !!game && !result;
    const sans = game?.sans ?? [];
    board.setMovable(playing && game!.userToMove && cursor === sans.length ? game!.side : 'none');

    if (!game) status('New game', '');
    else if (result) {
      const o = game.outcome!;
      status(o === 'win' ? 'You won' : o === 'loss' ? 'You lost' : 'Draw', o === 'win' ? 'good' : o === 'loss' ? 'bad' : '');
    } else if (engineError) status('Engine unavailable', 'bad');
    else if (game.userToMove) status('Your move', 'turn', game.side);
    else status('Thinking…', 'turn', game.side === 'white' ? 'black' : 'white');

    infoEl.textContent = game ? `${result ? `${result.reason} · ` : ''}Stockfish ${strengthLabel(game.elo)}` : '';
    setupEl.hidden = playing;
    startBtn.textContent = game ? 'New game' : 'Play';
    takebackBtn.disabled = !game?.takebackPlies;
    if (!playing) actions.replaceChildren(...(game ? [pgnBtn, startBtn] : [startBtn]));
    else actions.replaceChildren(...(engineError ? [retryBtn] : []), takebackBtn, resignBtn);

    firstBtn.disabled = backBtn.disabled = cursor === 0;
    fwdBtn.disabled = cursor === sans.length;
    renderSetup();
    renderMoveLine(lineEl, sans, cursor, goto);
  }

  function status(text: string, cls: string, dot?: Side) {
    statusEl.className = `pz-status ${cls}`;
    statusEl.replaceChildren(...(dot ? [span(`dot ${dot}`, '')] : []), text);
  }

  const onKey = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'ArrowLeft') goto(cursor - 1);
    else if (e.key === 'ArrowRight') goto(cursor + 1);
    else if (e.key === 'Home') goto(0);
    else if (e.key === 'End') goto(Infinity);
    else if (e.key === 'f') board.flip();
    else return;
    e.preventDefault();
  };
  window.addEventListener('keydown', onKey);

  const side = game?.side ?? playAs;
  if (side !== 'random') board.setOrientation(side);
  showEnd();
  think();

  return () => {
    alive = false;
    clearTimeout(confirmTimer);
    window.removeEventListener('keydown', onKey);
    engine?.destroy();
    board.destroy();
  };
}

// ---- helpers ----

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

function textButton(label: string, onClick: () => void, cls = ''): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}
