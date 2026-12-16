# Games by the Sea

Bridge and Dominoes for 2–4 people in the browser, around one table at sunset. The game itself is in Russian.

**Play:** https://games.maxomen.com picks a game; Bridge is at https://games.maxomen.com/bridge, Dominoes at https://games.maxomen.com/domino.

![The Bridge table](.github/table.png)

## How to play

Open the same link in different browsers or profiles, enter your names and sit down at the table. Once at least two players are seated, press «Начать игру» (Start game).

**Bridge.** Discard cards by suit or rank to be the first to run out. Four cards of the same rank in a row let you close the round with a «Бридж» call. Aim for a low score: exactly 125 resets it to zero, and 130 or more loses the game.

**Dominoes.** Everyone gets 7 tiles; the rest are the bank. Play a tile against an end with the same number; when the open ends add up to a multiple of 5, that sum is scored. The first double closed on both sides opens two more sides. At the end of a round the tiles left in hand are subtracted from the score; the game ends when someone reaches 200.

The full rules of both games are behind the «Правила» (Rules) button in the game.

## Running locally

Development needs Node.js 24.16.0 and pnpm 11.5.0.

```sh
pnpm i --frozen-lockfile
pnpm dev
```

Open http://localhost:5173. In development mode you can add test players and play their moves by hand.

To run the built game in Docker:

```sh
docker build -t games:local .
docker run --rm --cpus=1 --memory=512m -p 8080:8080 games:local
```

The game opens at http://localhost:8080. The image listens on the port in `PORT`, 8080 by default.

## Checks

`pnpm test` runs the rules and WebSocket tests. `pnpm build` checks types and builds the client.

For a full match, start a fresh, empty container, then run `pnpm exec playwright install chromium` and `pnpm e2e`. Screenshots go to `test-results/`, or to the folder in `SCREENSHOTS`.

## Stack and architecture

- One Node.js process serves the client built by Vite and keeps one table per game in memory until it restarts.
- The browser sends actions over a WebSocket. The server validates them with Zod, applies the shared TypeScript engine and sends every player their own view of the table over ws.
- React, Tailwind CSS and Radix UI render the game. The name and the player id stay in the browser, so a player can return to their seat.

## Credits

- [Pacifico](https://github.com/google/fonts/tree/main/ofl/pacifico), [Russo One](https://github.com/google/fonts/tree/main/ofl/russoone) and [Manrope](https://github.com/google/fonts/tree/main/ofl/manrope) are distributed under the SIL Open Font License 1.1. The WOFF2 files come from [Fontsource](https://fontsource.org/); they and the license texts are in [public/fonts](public/fonts).
- The wood is [Wood Table 001](https://polyhaven.com/a/wood_table_001) by Poly Haven, [CC0](https://polyhaven.com/license). The cards, the felt and the skyline are drawn in code.
- Icons: [Phosphor](https://github.com/phosphor-icons/react), MIT.
