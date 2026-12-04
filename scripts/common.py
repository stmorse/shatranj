"""Shared helpers for the data pipeline. Must stay in sync with src/openings/key.ts."""

from __future__ import annotations

import json
from pathlib import Path

import chess

ROOT = Path(__file__).resolve().parent.parent
RAW = Path(__file__).resolve().parent / "raw"
DATA = ROOT / "public" / "data"


def position_key(board: chess.Board) -> str:
    """Board + side to move + castling rights (first 3 FEN fields).

    En passant and move counters are dropped so transpositions merge and the
    key matches regardless of how chess libraries report the ep square.
    """
    return " ".join(board.fen().split(" ")[:3])


def fnv1a32(s: str) -> int:
    """32-bit FNV-1a over UTF-8 bytes. Mirrors fnv1a32() in src/openings/key.ts."""
    h = 0x811C9DC5
    for b in s.encode("utf-8"):
        h ^= b
        h = (h * 0x01000193) & 0xFFFFFFFF
    return h


def shard_of(key: str, shards: int) -> int:
    return fnv1a32(key) % shards


def write_json(path: Path, obj: object) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(obj, separators=(",", ":"), ensure_ascii=False)
    path.write_text(text, encoding="utf-8")
    return len(text.encode("utf-8"))


# Test vector shared with src/openings/key.test.ts
START_KEY = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq"
assert position_key(chess.Board()) == START_KEY
START_HASH = 1709598787
assert fnv1a32(START_KEY) == START_HASH

if __name__ == "__main__":
    print(START_KEY, fnv1a32(START_KEY))
