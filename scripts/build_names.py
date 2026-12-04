"""Build public/data/openings/names.json from lichess-org/chess-openings (CC0).

Output: { "<position key>": ["<ECO>", "<name>"], ... }
Every named line's final position is keyed, so transpositions get named too.
When two lines reach the same position, the shorter line's name wins.

    uv run build_names.py
"""

from __future__ import annotations

import csv
import io
import urllib.request

import chess

from common import DATA, RAW, position_key, write_json

BASE = "https://raw.githubusercontent.com/lichess-org/chess-openings/master/"
FILES = ["a.tsv", "b.tsv", "c.tsv", "d.tsv", "e.tsv"]


def fetch(name: str) -> str:
    path = RAW / "chess-openings" / name
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        print(f"downloading {name}")
        with urllib.request.urlopen(BASE + name) as r:
            path.write_bytes(r.read())
    return path.read_text(encoding="utf-8")


def main() -> None:
    best: dict[str, tuple[int, str, str]] = {}  # key -> (plies, eco, name)
    rows = 0
    for f in FILES:
        for row in csv.DictReader(io.StringIO(fetch(f)), delimiter="\t"):
            rows += 1
            board = chess.Board()
            plies = 0
            for tok in row["pgn"].split():
                if tok.endswith("."):
                    continue
                board.push_san(tok)
                plies += 1
            key = position_key(board)
            prev = best.get(key)
            if prev is None or plies < prev[0]:
                best[key] = (plies, row["eco"], row["name"])

    out = {k: [eco, name] for k, (_, eco, name) in sorted(best.items())}
    size = write_json(DATA / "openings" / "names.json", out)
    print(f"{rows} lines -> {len(out)} positions, {size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
