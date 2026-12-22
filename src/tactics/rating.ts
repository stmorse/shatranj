// Glicko-2 (Glickman 2012), one rating period per puzzle attempt.
// Puzzles are treated as opponents with a fixed, fairly certain rating.

export interface Glicko {
  r: number;
  rd: number;
  vol: number;
}

export const INITIAL: Glicko = { r: 1500, rd: 350, vol: 0.06 };

const SCALE = 173.7178;
const TAU = 0.75;
const MIN_RD = 50;
const MAX_RD = 350;
/** Deviation assumed for every puzzle (the DB keeps only well-established ones). */
export const PUZZLE_RD = 80;

const g = (phi: number) => 1 / Math.sqrt(1 + (3 * phi * phi) / (Math.PI * Math.PI));

/** New rating after one result against a puzzle of rating `opp` (score 1 = solved, 0 = failed). */
export function rate(p: Glicko, opp: number, score: 0 | 1, oppRd = PUZZLE_RD): Glicko {
  const mu = (p.r - 1500) / SCALE;
  const phi = p.rd / SCALE;
  const muJ = (opp - 1500) / SCALE;
  const gJ = g(oppRd / SCALE);
  const E = 1 / (1 + Math.exp(-gJ * (mu - muJ)));
  const v = 1 / (gJ * gJ * E * (1 - E));
  const delta = v * gJ * (score - E);

  // Volatility (Illinois iteration).
  const a = Math.log(p.vol * p.vol);
  const f = (x: number) => {
    const ex = Math.exp(x);
    const d = phi * phi + v + ex;
    return (ex * (delta * delta - d)) / (2 * d * d) - (x - a) / (TAU * TAU);
  };
  let A = a;
  let B: number;
  if (delta * delta > phi * phi + v) B = Math.log(delta * delta - phi * phi - v);
  else {
    let k = 1;
    while (f(a - k * TAU) < 0) k++;
    B = a - k * TAU;
  }
  let fA = f(A);
  let fB = f(B);
  for (let i = 0; i < 100 && Math.abs(B - A) > 1e-6; i++) {
    const C = A + ((A - B) * fA) / (fB - fA);
    const fC = f(C);
    if (fC * fB <= 0) {
      A = B;
      fA = fB;
    } else fA /= 2;
    B = C;
    fB = fC;
  }
  const vol = Math.exp(A / 2);

  const phiStar = Math.sqrt(phi * phi + vol * vol);
  const phiNew = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v);
  const muNew = mu + phiNew * phiNew * gJ * (score - E);
  return {
    r: muNew * SCALE + 1500,
    rd: Math.min(MAX_RD, Math.max(MIN_RD, phiNew * SCALE)),
    vol,
  };
}

/** Still calibrating: rating shown with a "?" until the deviation settles. */
export const provisional = (p: Glicko) => p.rd > 110;
