// Openings trainer: plays through your repertoire. The opponent's moves are
// automatic; on your turn you must find your repertoire move.
//
// Review mode steers each line toward positions with due cards (spaced
// repetition) and auto-plays your moves that aren't due. Practice mode drills
// every position and leaves the schedule alone.

import { Chess, type Move } from 'chess.js';
import { positionKey } from '../openings/key';
import { openingName } from '../openings/names';
import { cardId, cards, subtreesWith, uciOf, type Side } from '../openings/repertoire';
import { loadRepertoire, loadSchedule, saveSchedule } from '../openings/repStore';
import { isDue, isNew, review } from '../openings/srs';
import type { Cleanup } from '../router';
import { loadSettings, updateSettings, type TrainSides } from '../settings';
import { Board } from '../ui/board';
import { iconButton, icons } from '../ui/icons';
import { boardLayout } from '../ui/layout';
import { openingsTabs } from '../ui/subtabs';

type Mode = 'idle' | 'review' | 'practice';

const OPPONENT_DELAY = 450;
const AUTO_DELAY = 250;

export function trainView(el: HTMLElement): Cleanup {
  const settings = loadSettings();
  const repertoire = loadRepertoire();
  const schedule = loadSchedule();

  let which: TrainSides = settings.trainSides;
  let mode: Mode = 'idle';
  let side: Side = 'white';
  let expected: string | null = null;
  let missed = false;
  let score = { right: 0, wrong: 0 };
  const timers = new Set<number>();

  // ---- layout ----
  const { boardSlot, panel } = boardLayout(el);
  panel.classList.add('trainer');
  const nameEl = div('op-name');
  const sideSeg = div('seg');
  const statsEl = div('train-stats');
  const statusEl = div('train-status');
  const actions = div('train-actions');
  const controls = div('controls');
  panel.append(openingsTabs('train'), nameEl, sideSeg, statsEl, statusEl, actions, controls);

  const sideOpts: [TrainSides, string][] = [
    ['white', 'White'],
    ['black', 'Black'],
    ['both', 'Both'],
  ];
  const sideBtns = sideOpts.map(([w, label]) => {
    const b = button(label, () => {
      if (mode !== 'idle') return;
      which = w;
      updateSettings({ trainSides: w });
      renderIdle();
    });
    sideSeg.append(b);
    return [w, b] as const;
  });

  const board = new Board(boardSlot, {
    movable: 'none',
    coordinates: settings.coordinates,
    onMove: (m, byUser) => byUser && onUserMove(m),
  });

  const hintBtn = iconButton(icons.hint, 'Show move', () => hint());
  const stopBtn = iconButton(icons.stop, 'Stop', () => stop());
  controls.append(hintBtn, stopBtn);

  // ---- helpers ----
  const sides = (): Side[] => (which === 'both' ? ['white', 'black'] : [which]);
  const later = (fn: () => void, ms: number) => {
    const t = window.setTimeout(() => {
      timers.delete(t);
      fn();
    }, ms);
    timers.add(t);
  };
  const clearTimers = () => {
    for (const t of timers) clearTimeout(t);
    timers.clear();
  };
  const dueFor = (s: Side) => (key: string) => isDue(schedule[cardId(s, key)]);

  function counts() {
    let total = 0;
    let due = 0;
    let fresh = 0;
    for (const s of sides()) {
      for (const c of cards(repertoire[s], s)) {
        total++;
        const st = schedule[c.id];
        if (isNew(st)) fresh++;
        else if (isDue(st)) due++;
      }
    }
    return { total, due, fresh };
  }

  function status(text: string, cls = '') {
    statusEl.textContent = text;
    statusEl.className = `train-status ${cls}`;
  }

  async function showName() {
    const fens = [new Chess().fen(), ...board.history().map((m) => m.after)];
    const n = await openingName(fens).catch(() => null);
    nameEl.replaceChildren();
    if (n) nameEl.append(span('eco', n.eco), span('name', n.name));
  }

  // ---- idle screen ----
  function renderIdle(message?: string) {
    mode = 'idle';
    for (const [w, b] of sideBtns) b.classList.toggle('active', w === which);
    sideSeg.classList.remove('locked');
    controls.hidden = true;
    actions.replaceChildren();

    const { total, due, fresh } = renderStats();
    if (total === 0) {
      status('');
      const p = document.createElement('p');
      p.className = 'muted';
      p.append('No lines yet. Save lines in ');
      const a = document.createElement('a');
      a.href = '#/openings';
      a.textContent = 'Explore';
      a.className = 'link';
      p.append(a, ' with the bookmark button.');
      statsEl.append(p);
      return;
    }
    status(message ?? '', 'muted');

    const reviewBtn = button(due + fresh ? 'Review' : 'Nothing due', () => start('review'));
    reviewBtn.className = 'btn primary';
    reviewBtn.disabled = due + fresh === 0;
    const practiceBtn = button('Practice all', () => start('practice'));
    practiceBtn.className = 'btn';
    actions.append(reviewBtn, practiceBtn);
  }

  function renderStats() {
    const c = counts();
    statsEl.replaceChildren();
    if (c.total) statsEl.append(stat(c.due, 'due'), stat(c.fresh, 'new'), stat(c.total, 'positions'));
    return c;
  }

  // ---- session ----
  function start(m: Exclude<Mode, 'idle'>) {
    mode = m;
    score = { right: 0, wrong: 0 };
    sideSeg.classList.add('locked');
    actions.replaceChildren();
    controls.hidden = false;
    nextLine();
  }

  function stop(message?: string) {
    clearTimers();
    expected = null;
    board.setMovable('none');
    board.setArrows([]);
    const { right, wrong } = score;
    const summary = right + wrong ? `${right} correct, ${wrong} missed` : undefined;
    renderIdle(message ? [message, summary].filter(Boolean).join(' · ') : summary);
  }

  function nextLine() {
    const candidates = sides().filter((s) =>
      mode === 'practice' ? cards(repertoire[s], s).length > 0 : subtreesWith(repertoire[s], s, dueFor(s)).size > 0,
    );
    if (!candidates.length) return stop('All caught up');
    side = candidates[Math.floor(Math.random() * candidates.length)];
    board.setOrientation(side);
    board.setMovable('none');
    board.setLine([]);
    step();
  }

  function step() {
    showName();
    const fen = board.fen;
    const key = positionKey(fen);
    const moves = repertoire[side].nodes[key] ?? [];
    if (!moves.length) return lineDone();

    const steer = mode === 'review' ? subtreesWith(repertoire[side], side, dueFor(side)) : null;
    const turn: Side = fen.split(' ')[1] === 'w' ? 'white' : 'black';

    if (turn === side) {
      const uci = moves[0];
      const st = schedule[cardId(side, key)];
      if (mode === 'practice' || isDue(st)) {
        expected = uci;
        missed = false;
        board.setMovable(side);
        if (mode === 'review' && isNew(st)) {
          board.setArrows([uci]);
          status('New move: play it', 'new');
        } else {
          status('Your move');
        }
        return;
      }
      if (steer && !steer.has(key)) return lineDone();
      status('');
      later(() => {
        playUci(uci);
        step();
      }, AUTO_DELAY);
    } else {
      const opts = steer ? moves.filter((u) => steer.has(keyAfter(fen, u))) : moves;
      if (!opts.length) return lineDone();
      status('');
      later(() => {
        playUci(opts[Math.floor(Math.random() * opts.length)]);
        step();
      }, OPPONENT_DELAY);
    }
  }

  function onUserMove(m: Move) {
    if (!expected) return;
    board.setMovable('none');
    const want = expected;
    if (uciOf(m) === want) {
      expected = null;
      if (missed) score.wrong++;
      else score.right++;
      if (mode === 'review') {
        const id = cardId(side, positionKey(m.before));
        schedule[id] = review(schedule[id], !missed);
        saveSchedule(schedule);
        renderStats();
      }
      status(missed ? 'Got it' : 'Correct', missed ? '' : 'good');
      later(step, AUTO_DELAY);
    } else {
      missed = true;
      status(`Not ${m.san}: play the repertoire move`, 'bad');
      later(() => {
        board.undo();
        board.setMovable(side);
        board.setArrows([want]);
      }, 500);
    }
  }

  function hint() {
    if (!expected) return;
    missed = true;
    board.setArrows([expected]);
  }

  function lineDone() {
    expected = null;
    board.setMovable('none');
    status('Line complete', 'muted');
    later(nextLine, 900);
  }

  function playUci(uci: string) {
    board.play({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  }

  renderIdle();

  return () => {
    clearTimers();
    board.destroy();
  };
}

// ---- helpers ----

function keyAfter(fen: string, uci: string): string {
  const c = new Chess(fen);
  c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  return positionKey(c.fen());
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

function button(label: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}

function stat(n: number, label: string): HTMLElement {
  const d = div('stat');
  d.append(span('n', String(n)), span('l', label));
  return d;
}
