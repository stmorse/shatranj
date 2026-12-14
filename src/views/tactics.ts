// Tactics: solve puzzles filtered by rating, game phase and motif.

import type { Move } from 'chess.js';
import { uciOf } from '../openings/repertoire';
import type { Cleanup } from '../router';
import { loadSettings, updateSettings } from '../settings';
import { pickPuzzle, RATING_WINDOW, type PuzzleFilter } from '../tactics/puzzles';
import { PuzzleRun } from '../tactics/run';
import { recordAttempt, seenIds } from '../tactics/store';
import { MOTIFS, PHASES, themeLabel, type Phase } from '../tactics/themes';
import { Board } from '../ui/board';
import { boardLayout } from '../ui/layout';

const MIN_RATING = 600;
const MAX_RATING = 2900;
const SETUP_DELAY = 500;
const REPLY_DELAY = 350;

export function tacticsView(el: HTMLElement): Cleanup {
  const settings = loadSettings();
  const filter: PuzzleFilter = { rating: settings.puzzleRating, phase: settings.puzzlePhase, themes: [...settings.puzzleThemes] };
  let seen = seenIds();
  let run: PuzzleRun | null = null;
  let touched = false;
  let finished = false;
  let token = 0;
  const score = { solved: 0, total: 0 };
  const timers = new Set<number>();

  // ---- layout ----
  const { boardSlot, panel } = boardLayout(el);
  panel.classList.add('tactics');
  const statusEl = div('pz-status');
  const infoEl = div('pz-info');
  const actions = div('controls pz-actions');
  const scoreEl = div('pz-score muted');
  const filtersEl = document.createElement('details');
  filtersEl.className = 'pz-filters';
  filtersEl.open = !matchMedia('(max-width: 760px)').matches;
  panel.append(statusEl, infoEl, actions, filtersEl, scoreEl);

  const board = new Board(boardSlot, {
    movable: 'none',
    coordinates: settings.coordinates,
    onMove: (m, byUser) => byUser && onUserMove(m),
  });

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

  // ---- filters ----
  const summary = document.createElement('summary');
  const ratingRow = div('pz-rating');
  const ratingVal = span('val', '');
  const step = (d: number) => {
    filter.rating = Math.min(MAX_RATING, Math.max(MIN_RATING, filter.rating + d));
    filtersChanged();
  };
  ratingRow.append(span('lbl', 'Rating'), textButton('−', () => step(-100), 'step'), ratingVal, textButton('+', () => step(100), 'step'));

  const phaseSeg = div('seg');
  const phaseBtns = PHASES.map(([ph, label]) => {
    const b = textButton(label, () => {
      filter.phase = ph as Phase;
      filtersChanged();
    });
    phaseSeg.append(b);
    return [ph, b] as const;
  });

  const chips = div('chips');
  const chipBtns = MOTIFS.map(([tag, label]) => {
    const b = textButton(label, () => {
      filter.themes = filter.themes.includes(tag) ? filter.themes.filter((t) => t !== tag) : [...filter.themes, tag];
      filtersChanged();
    }, 'chip');
    chips.append(b);
    return [tag, b] as const;
  });
  const clearChips = textButton('Clear', () => {
    filter.themes = [];
    filtersChanged();
  }, 'chip clear');
  chips.append(clearChips);

  filtersEl.append(summary, ratingRow, phaseSeg, chips);

  function renderFilters() {
    ratingVal.textContent = `${filter.rating - RATING_WINDOW}–${filter.rating + RATING_WINDOW}`;
    for (const [ph, b] of phaseBtns) b.classList.toggle('active', ph === filter.phase);
    for (const [tag, b] of chipBtns) b.classList.toggle('on', filter.themes.includes(tag));
    clearChips.hidden = filter.themes.length === 0;
    const motifs = filter.themes.length ? filter.themes.map(themeLabel).join(', ') : 'All motifs';
    const phase = PHASES.find(([p]) => p === filter.phase)![1];
    summary.textContent = `${filter.rating} · ${filter.phase === 'any' ? 'Any phase' : phase} · ${motifs}`;
  }

  function filtersChanged() {
    updateSettings({ puzzleRating: filter.rating, puzzlePhase: filter.phase, puzzleThemes: filter.themes });
    renderFilters();
    // Swap the puzzle unless one is in progress.
    if (!touched || finished) next();
  }

  // ---- puzzle flow ----
  function status(text: string, cls = '') {
    statusEl.className = `pz-status ${cls}`;
    statusEl.replaceChildren();
    if (cls === 'turn' && run) {
      const dot = span(`dot ${run.solver}`, '');
      statusEl.append(dot);
    }
    statusEl.append(text);
  }

  function setActions(...btns: HTMLButtonElement[]) {
    actions.replaceChildren(...btns);
  }

  async function next() {
    const my = ++token;
    clearTimers();
    run = null;
    touched = false;
    finished = false;
    board.setMovable('none');
    board.setArrows([]);
    infoEl.replaceChildren();
    setActions();
    status('Loading…', 'muted');

    const p = await pickPuzzle(filter, seen).catch(() => undefined);
    if (my !== token) return;
    if (p === undefined) return status('Puzzles unavailable', 'muted');
    if (p === null) return status('No puzzles match these filters', 'muted');

    run = new PuzzleRun(p);
    board.load(p.fen);
    board.setOrientation(run.solver);
    infoEl.append(span('rating', `Rating ${p.rating}`));
    status(`${run.solver === 'white' ? 'White' : 'Black'} to move`, 'turn');
    setActions(textButton('Solution', showSolution, 'btn'));

    later(() => {
      if (!run) return;
      playUci(run.setupMove);
      board.setMovable(run.solver);
    }, SETUP_DELAY);
  }

  function onUserMove(m: Move) {
    if (!run || finished) return;
    touched = true;
    const r = run;
    board.setMovable('none');
    const verdict = r.check(m.before, uciOf(m));
    if (verdict === 'solved') return finish();
    if (verdict === 'wrong') {
      status('Not quite', 'bad');
      later(() => {
        board.undo();
        board.setMovable(r.solver);
        status('Try again', 'turn');
      }, 450);
      return;
    }
    status('Good, keep going', 'good');
    later(() => {
      const reply = r.takeReply();
      if (reply) playUci(reply);
      board.setMovable(r.solver);
      status('Your move', 'turn');
    }, REPLY_DELAY);
  }

  function showSolution() {
    if (!run || finished) return;
    const r = run;
    r.failed = true;
    touched = true;
    clearTimers();
    board.setMovable('none');
    setActions();
    status('Solution', 'muted');
    const playRest = () => {
      const mv = r.takeReply();
      if (!mv) return finish();
      playUci(mv);
      later(playRest, 650);
    };
    later(playRest, 300);
  }

  function finish() {
    if (!run || finished) return;
    finished = true;
    clearTimers();
    board.setMovable('none');
    const ok = !run.failed;
    recordAttempt(run.puzzle, ok);
    seen.add(run.puzzle.id);
    score.total++;
    if (ok) score.solved++;
    status(ok ? 'Solved' : 'Puzzle complete', ok ? 'good' : 'muted');

    const tags = div('pz-tags');
    for (const t of run.puzzle.themes) {
      if (['short', 'long', 'veryLong', 'oneMove', 'mate', 'crushing', 'advantage', 'equality'].includes(t)) continue;
      tags.append(span('tag', themeLabel(t)));
    }
    infoEl.append(tags);

    const nextBtn = textButton('Next puzzle', next, 'btn primary');
    setActions(nextBtn);
    nextBtn.focus({ preventScroll: true });
    scoreEl.textContent = `${score.solved} / ${score.total} solved this session`;
  }

  function playUci(uci: string) {
    board.play({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  }

  const onKey = (e: KeyboardEvent) => {
    if (finished && (e.key === 'n' || e.key === 'Enter')) {
      e.preventDefault();
      next();
    }
  };
  window.addEventListener('keydown', onKey);

  renderFilters();
  next();

  return () => {
    token++;
    clearTimers();
    window.removeEventListener('keydown', onKey);
    board.destroy();
    seen = new Set();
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
