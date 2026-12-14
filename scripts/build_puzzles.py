"""Build a puzzle subset from the Lichess puzzle database (CC0).

Input:  scripts/raw/puzzles/lichess_db_puzzle.csv.zst
        (https://database.lichess.org/lichess_db_puzzle.csv.zst, ~311 MB)
Output: public/data/puzzles/meta.json and band-<lo>.json

Selection:
  1. Quality filter: popular, widely played, settled rating.
  2. Split into rating bands (<700, 700-799, ..., 2700-2799, 2800+).
  3. Per band, reserve up to --boost puzzles for each tactical motif (so rare
     motifs like doubleCheck still show up), then fill to --per-band at random.
  Reservoir sampling keeps memory small while streaming 5M+ rows.

Band file rows: [id, fen, moves, rating, [theme indices]]
  fen   = position BEFORE the opponent's setup move
  moves = UCI, space-separated; moves[0] is the opponent's setup move,
          then the solver and opponent alternate.

    uv run build_puzzles.py
"""

from __future__ import annotations

import argparse
import csv
import io
import random
import shutil
from datetime import date

import zstandard

from common import DATA, RAW, write_json

SRC = RAW / "puzzles" / "lichess_db_puzzle.csv.zst"

# Motifs we filter by in the UI and boost in sampling. Must match src/tactics/themes.ts.
MOTIFS = [
    "fork", "pin", "skewer", "discoveredAttack", "doubleCheck", "deflection",
    "attraction", "sacrifice", "hangingPiece", "trappedPiece", "capturingDefender",
    "clearance", "interference", "intermezzo", "xRayAttack", "quietMove",
    "defensiveMove", "zugzwang", "promotion", "underPromotion", "enPassant",
    "exposedKing", "kingsideAttack", "queensideAttack", "backRankMate",
    "smotheredMate", "mateIn1", "mateIn2", "mateIn3", "mateIn4",
]


def band_of(rating: int, lo: int, hi: int) -> int:
    if rating < lo:
        return 0
    if rating >= hi:
        return hi
    return rating // 100 * 100


class Reservoir:
    def __init__(self, size: int, rng: random.Random) -> None:
        self.size, self.rng, self.seen, self.items = size, rng, 0, []

    def add(self, item) -> None:
        self.seen += 1
        if len(self.items) < self.size:
            self.items.append(item)
        else:
            j = self.rng.randrange(self.seen)
            if j < self.size:
                self.items[j] = item


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--per-band", type=int, default=2300)
    p.add_argument("--boost", type=int, default=50, help="reserved puzzles per motif per band")
    p.add_argument("--min-popularity", type=int, default=85)
    p.add_argument("--min-plays", type=int, default=300)
    p.add_argument("--max-rd", type=int, default=90)
    p.add_argument("--seed", type=int, default=7)
    args = p.parse_args()

    rng = random.Random(args.seed)
    LO, HI = 700, 2800  # first band is <700, last is 2800+
    bands: dict[int, Reservoir] = {}
    motif_res: dict[tuple[int, str], Reservoir] = {}
    motif_set = set(MOTIFS)
    total = kept = 0

    with open(SRC, "rb") as f:
        text = io.TextIOWrapper(zstandard.ZstdDecompressor().stream_reader(f), encoding="utf-8")
        for row in csv.DictReader(text):
            total += 1
            try:
                if int(row["Popularity"]) < args.min_popularity:
                    continue
                if int(row["NbPlays"]) < args.min_plays or int(row["RatingDeviation"]) > args.max_rd:
                    continue
                rating = int(row["Rating"])
            except (KeyError, ValueError):
                continue
            kept += 1
            themes = row["Themes"].split()
            item = (row["PuzzleId"], row["FEN"], row["Moves"], rating, themes)
            b = band_of(rating, LO, HI)
            bands.setdefault(b, Reservoir(args.per_band, rng)).add(item)
            for t in themes:
                if t in motif_set:
                    motif_res.setdefault((b, t), Reservoir(args.boost, rng)).add(item)
            if total % 1_000_000 == 0:
                print(f"{total:>10,} rows  {kept:>9,} pass quality filter", flush=True)

    # ---- select ----
    selected: dict[int, list] = {}
    for b in sorted(bands):
        chosen: dict[str, tuple] = {}
        for t in MOTIFS:
            for it in motif_res.get((b, t), Reservoir(0, rng)).items:
                chosen[it[0]] = it
        for it in bands[b].items:
            if len(chosen) >= args.per_band:
                break
            chosen.setdefault(it[0], it)
        rows = list(chosen.values())
        rng.shuffle(rows)
        selected[b] = rows

    # ---- write ----
    all_themes = sorted({t for rows in selected.values() for it in rows for t in it[4]})
    tix = {t: i for i, t in enumerate(all_themes)}
    out = DATA / "puzzles"
    if out.exists():
        shutil.rmtree(out)

    band_meta = []
    size = 0
    for b, rows in selected.items():
        lo = 0 if b == 0 else b
        hi = LO if b == 0 else (None if b == HI else b + 100)
        name = f"band-{lo}.json"
        size += write_json(out / name, [[i, fen, mv, r, [tix[t] for t in th]] for i, fen, mv, r, th in rows])
        counts: dict[str, int] = {}
        for it in rows:
            for t in it[4]:
                counts[t] = counts.get(t, 0) + 1
        band_meta.append({"lo": lo, "hi": hi, "file": name, "count": len(rows),
                          "themes": {t: counts.get(t, 0) for t in all_themes if counts.get(t)}})

    n = sum(len(r) for r in selected.values())
    write_json(out / "meta.json", {
        "version": 1, "count": n, "themes": all_themes, "bands": band_meta,
        "filter": {"minPopularity": args.min_popularity, "minPlays": args.min_plays, "maxRd": args.max_rd},
        "built": date.today().isoformat(),
    })
    print(f"\n{total:,} rows, {kept:,} pass filter -> {n:,} puzzles in {len(band_meta)} bands, {size / 1e6:.1f} MB")
    for m in band_meta:
        print(f"  {m['lo']:>4}-{m['hi'] or '':<5} {m['count']:>5}  fork={m['themes'].get('fork', 0):<4} "
              f"pin={m['themes'].get('pin', 0):<4} doubleCheck={m['themes'].get('doubleCheck', 0)}")


if __name__ == "__main__":
    main()
