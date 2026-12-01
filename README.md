# shatranj

A quiet place to study chess: openings, tactics, and play against the computer. Runs entirely in the browser.

**Live:** https://stmorse.github.io/shatranj/

## Features

- **Openings**: explore a move tree built from master-level games, then drill your own repertoire.
- **Tactics**: solve puzzles filtered by theme (fork, pin, skewer, …) and rating.
- **Play**: play against Stockfish at adjustable strength.

There are no accounts. Your progress and settings stay in your browser, and you can export and import them.

## Development

```sh
npm install
npm run dev        # local dev server
npm run build      # production build to dist/
```

The data pipeline (opening book, puzzle subsets) lives in `scripts/` and is managed with [uv](https://docs.astral.sh/uv/):

```sh
cd scripts
uv run <script>.py
```

## Credits

- [chess.js](https://github.com/jhlywa/chess.js): move generation and validation
- [chessground](https://github.com/lichess-org/chessground): board UI
- [Stockfish](https://stockfishchess.org/): engine (WebAssembly build)
- [Lichess open database](https://database.lichess.org/): games and puzzles (CC0)
- [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings): opening names (CC0)

## License

GPL-3.0. See [LICENSE](LICENSE).
