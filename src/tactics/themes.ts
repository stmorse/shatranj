// Puzzle themes (Lichess tags) we expose as filters. Keep in sync with
// MOTIFS in scripts/build_puzzles.py.

export const MOTIFS: [tag: string, label: string][] = [
  ['fork', 'Fork'],
  ['pin', 'Pin'],
  ['skewer', 'Skewer'],
  ['discoveredAttack', 'Discovered attack'],
  ['doubleCheck', 'Double check'],
  ['deflection', 'Deflection'],
  ['attraction', 'Attraction'],
  ['sacrifice', 'Sacrifice'],
  ['hangingPiece', 'Hanging piece'],
  ['trappedPiece', 'Trapped piece'],
  ['capturingDefender', 'Remove the defender'],
  ['clearance', 'Clearance'],
  ['interference', 'Interference'],
  ['intermezzo', 'Intermezzo'],
  ['xRayAttack', 'X-ray'],
  ['quietMove', 'Quiet move'],
  ['defensiveMove', 'Defensive move'],
  ['zugzwang', 'Zugzwang'],
  ['promotion', 'Promotion'],
  ['underPromotion', 'Underpromotion'],
  ['enPassant', 'En passant'],
  ['exposedKing', 'Exposed king'],
  ['kingsideAttack', 'Kingside attack'],
  ['queensideAttack', 'Queenside attack'],
  ['backRankMate', 'Back-rank mate'],
  ['smotheredMate', 'Smothered mate'],
  ['mateIn1', 'Mate in 1'],
  ['mateIn2', 'Mate in 2'],
  ['mateIn3', 'Mate in 3'],
  ['mateIn4', 'Mate in 4'],
];

export type Phase = 'any' | 'opening' | 'middlegame' | 'endgame';

export const PHASES: [Phase, string][] = [
  ['any', 'Any'],
  ['opening', 'Opening'],
  ['middlegame', 'Middle'],
  ['endgame', 'Endgame'],
];

const LABELS = new Map<string, string>(MOTIFS);

/** Human label for any Lichess theme tag (camelCase → words as a fallback). */
export function themeLabel(tag: string): string {
  return LABELS.get(tag) ?? tag.replace(/([A-Z0-9]+)/g, ' $1').replace(/^./, (c) => c.toUpperCase()).trim();
}
