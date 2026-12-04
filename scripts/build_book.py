"""Build an opening book (move statistics per position) from Lichess PGN dumps.

Sources (all CC0, https://database.lichess.org):
  masters  OTB tournament games from Lichess broadcasts, both players FIDE >= 2200.
           Downloads N monthly broadcast files (~25 MB each) to scripts/raw/.
  online   Rated Lichess blitz/rapid/classical games, both players >= 2000.
           Streams one monthly dump (~31 GB) without saving it, and stops
           once enough qualifying games have been read.

Output: public/data/book/<source>/meta.json and <shard>.json, where each shard is
  { "<position key>": [["<uci>", white_wins, draws, black_wins], ...], ... }
with moves sorted by popularity. Positions are assigned to shards by
fnv1a32(key) % shards (see common.py / src/openings/key.ts).

Memory is bounded with lossy counting: every `window` games, positions seen
too rarely to plausibly reach the threshold are dropped.

    uv run build_book.py masters
    uv run build_book.py online --games 1000000
"""

from __future__ import annotations

import argparse
import io
import re
import shutil
import sys
import time
import urllib.request
from collections.abc import Iterator
from datetime import date
from pathlib import Path

import chess
import zstandard

from common import DATA, RAW, position_key, shard_of, write_json

DB = "https://database.lichess.org"
RESULTS = {"1-0": 0, "1/2-1/2": 1, "0-1": 2}
COMMENT = re.compile(r"\{[^}]*\}")
MOVENUM = re.compile(r"^\d+\.+")
SHARD_TARGET_BYTES = 120_000

# ---- PGN streaming ------------------------------------------------------------


def iter_games(lines: Iterator[str]) -> Iterator[tuple[dict[str, str], str]]:
    """Yield (headers, movetext) from a PGN text stream. Headers parsed lazily-cheap."""
    headers: dict[str, str] = {}
    moves: list[str] = []
    for line in lines:
        if line.startswith("["):
            if moves:
                yield headers, " ".join(moves)
                headers, moves = {}, []
            sp = line.find(" ")
            if sp > 1:
                headers[line[1:sp]] = line[sp + 2 : line.rfind('"')]
        elif line.strip():
            moves.append(line.strip())
    if moves:
        yield headers, " ".join(moves)


def strip_variations(text: str) -> str:
    out, depth = [], 0
    for ch in text:
        if ch == "(":
            depth += 1
        elif ch == ")":
            depth = max(0, depth - 1)
        elif depth == 0:
            out.append(ch)
    return "".join(out)


def san_tokens(movetext: str, limit: int) -> list[str]:
    text = COMMENT.sub(" ", movetext)
    if "(" in text:
        text = strip_variations(text)
    out: list[str] = []
    for tok in text.split():
        if tok[0].isdigit():
            tok = MOVENUM.sub("", tok)  # "12." / "12..." / "12.Nf3"; results fall through as "0-1" etc.
            if not tok or tok in RESULTS or tok[0].isdigit():
                continue
        if tok[0] in "$*":
            continue
        out.append(tok.rstrip("!?+#") or tok)
        if len(out) >= limit:
            break
    return out


def elo(h: dict[str, str], side: str) -> int:
    try:
        return int(h.get(f"{side}Elo", "0"))
    except ValueError:
        return 0


# ---- sources --------------------------------------------------------------------


def months_back(n: int, last: str) -> list[str]:
    y, m = map(int, last.split("-"))
    out = []
    for _ in range(n):
        out.append(f"{y:04d}-{m:02d}")
        m -= 1
        if m == 0:
            y, m = y - 1, 12
    return out[::-1]


def open_zst_lines(stream) -> Iterator[str]:
    reader = zstandard.ZstdDecompressor().stream_reader(stream)
    return iter(io.TextIOWrapper(reader, encoding="utf-8", errors="replace"))


def masters_games(args) -> Iterator[tuple[dict[str, str], str]]:
    seen: set[tuple] = set()
    for month in months_back(args.months, args.last):
        name = f"lichess_db_broadcast_{month}.pgn.zst"
        path = RAW / "broadcast" / name
        if not path.exists():
            path.parent.mkdir(parents=True, exist_ok=True)
            print(f"downloading {name}", flush=True)
            tmp = path.with_suffix(".part")
            with urllib.request.urlopen(f"{DB}/broadcast/{name}") as r, open(tmp, "wb") as f:
                shutil.copyfileobj(r, f)
            tmp.rename(path)
        with open(path, "rb") as f:
            for h, mt in iter_games(open_zst_lines(f)):
                if "FEN" in h or h.get("Variant", "Standard") != "Standard":
                    continue
                if min(elo(h, "White"), elo(h, "Black")) < args.min_elo:
                    continue
                # Broadcasts relay some games more than once.
                sig = (h.get("White"), h.get("Black"), h.get("Date"), mt[:200])
                if sig in seen:
                    continue
                seen.add(sig)
                yield h, mt


def online_games(args) -> Iterator[tuple[dict[str, str], str]]:
    url = f"{DB}/standard/lichess_db_standard_rated_{args.last}.pgn.zst"
    print(f"streaming {url}", flush=True)
    speeds = {"Blitz", "Rapid", "Classical"}
    with urllib.request.urlopen(url) as r:
        for h, mt in iter_games(open_zst_lines(r)):
            ev = h.get("Event", "").split()
            if len(ev) < 2 or ev[0] != "Rated" or ev[1] not in speeds:
                continue
            if min(elo(h, "White"), elo(h, "Black")) < args.min_elo:
                continue
            yield h, mt


# ---- counting -------------------------------------------------------------------


class Counter:
    """Lossy counting over positions: entry = [total, delta, {uci: [w, d, b]}]."""

    def __init__(self) -> None:
        self.table: dict[str, list] = {}
        self.bucket = 1

    def add(self, key: str, uci: str, result: int) -> None:
        e = self.table.get(key)
        if e is None:
            e = self.table[key] = [0, self.bucket - 1, {}]
        e[0] += 1
        mv = e[2].get(uci)
        if mv is None:
            mv = e[2][uci] = [0, 0, 0]
        mv[result] += 1

    def end_window(self) -> int:
        b = self.bucket
        dead = [k for k, e in self.table.items() if e[0] + e[1] <= b]
        for k in dead:
            del self.table[k]
        self.bucket += 1
        return len(dead)


def build(args) -> None:
    games_iter = masters_games(args) if args.source == "masters" else online_games(args)
    counter = Counter()
    used = 0
    t0 = time.time()

    for h, mt in games_iter:
        result = RESULTS.get(h.get("Result", "*"))
        if result is None:
            continue
        toks = san_tokens(mt, args.max_ply)
        if len(toks) < 10 and len(toks) < args.max_ply:
            continue  # forfeits / aborted / trivially short
        board = chess.Board()
        for tok in toks:
            try:
                move = board.parse_san(tok)
            except ValueError:
                break
            counter.add(position_key(board), move.uci(), result)
            board.push(move)
        used += 1
        if used % args.window == 0:
            dropped = counter.end_window()
            rate = used / (time.time() - t0)
            print(f"{used:>9,} games  {len(counter.table):>9,} positions  (-{dropped:,})  {rate:,.0f}/s", flush=True)
        if args.games and used >= args.games:
            break

    # ---- prune + write ----
    book: dict[str, list] = {}
    for key, (total, _delta, moves) in counter.table.items():
        if total < args.min_pos:
            continue
        kept = [[u, *wdb] for u, wdb in moves.items() if sum(wdb) >= args.min_move]
        if kept:
            kept.sort(key=lambda m: -(m[1] + m[2] + m[3]))
            book[key] = kept

    est = sum(len(k) + 20 * len(v) + 10 for k, v in book.items())
    shards = 1
    while est / shards > SHARD_TARGET_BYTES:
        shards *= 2

    out_dir: Path = DATA / "book" / args.source
    if out_dir.exists():
        shutil.rmtree(out_dir)
    parts: list[dict] = [{} for _ in range(shards)]
    for key, moves in book.items():
        parts[shard_of(key, shards)][key] = moves
    total_bytes = sum(write_json(out_dir / f"{i}.json", p) for i, p in enumerate(parts))

    meta = {
        "version": 1,
        "source": args.source,
        "games": used,
        "positions": len(book),
        "shards": shards,
        "maxPly": args.max_ply,
        "minPos": args.min_pos,
        "minMove": args.min_move,
        "minElo": args.min_elo,
        "period": months_back(args.months, args.last) if args.source == "masters" else [args.last],
        "built": date.today().isoformat(),
    }
    write_json(out_dir / "meta.json", meta)
    mins = (time.time() - t0) / 60
    print(f"\n{used:,} games -> {len(book):,} positions in {shards} shards, {total_bytes / 1e6:.1f} MB ({mins:.1f} min)")


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("source", choices=["masters", "online"])
    p.add_argument("--last", default="2026-10", help="last (or only) month, YYYY-MM")
    p.add_argument("--months", type=int, default=12, help="masters: number of monthly files")
    p.add_argument("--games", type=int, default=None, help="stop after this many qualifying games")
    p.add_argument("--max-ply", type=int, default=None)
    p.add_argument("--min-pos", type=int, default=None, help="drop positions seen fewer times")
    p.add_argument("--min-move", type=int, default=None, help="drop moves played fewer times")
    p.add_argument("--min-elo", type=int, default=None)
    p.add_argument("--window", type=int, default=None, help="games per lossy-counting window")
    args = p.parse_args()

    defaults = {
        "masters": dict(max_ply=30, min_pos=5, min_move=2, min_elo=2200, window=200_000, games=None),
        "online": dict(max_ply=24, min_pos=30, min_move=5, min_elo=2000, window=100_000, games=1_000_000),
    }[args.source]
    for k, v in defaults.items():
        if getattr(args, k) is None:
            setattr(args, k, v)
    build(args)


if __name__ == "__main__":
    sys.exit(main())
