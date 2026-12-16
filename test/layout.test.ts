import { expect, test } from "vitest";
import * as D from "../src/shared/domino.ts";
import { layout, type Placed } from "../src/client/domino/layout.ts";

// The rectangle a placed tile covers, in cells.
const box = (p: Placed) => {
  const along = Math.abs(Math.cos((p.angle * Math.PI) / 180)) > 0.5;
  const [w, h] = along ? [1, 0.5] : [0.5, 1];
  return [p.x - w, p.y - h, p.x + w, p.y + h];
};
const overlap = (p: Placed, q: Placed) => {
  const [a, b, c, d] = box(p),
    [e, f, g, h] = box(q);
  return Math.max(0, Math.min(c, g) - Math.max(a, e)) * Math.max(0, Math.min(d, h) - Math.max(b, f));
};
// Seeded random, so a failure can be replayed.
const random = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

test("no tiles overlap in any layout of random games, wide or tall", () => {
  let checked = 0;
  let most = 0;
  for (let seed = 1; seed <= 600; seed++) {
    const rng = random(seed);
    const g = D.createLobby();
    for (const id of ["a", "b", "c", "d"].slice(0, 2 + (seed % 3))) D.join(g, id);
    D.startGame(g, rng);
    while (g.phase === "playing") {
      const id = g.turn!;
      const moves = g.hands[id].flatMap((t) => D.fits(g, t).map((arm) => [t, arm] as const));
      const [t, arm] = moves[Math.floor(rng() * moves.length)];
      D.play(g, id, t, arm);
      for (const aspect of [1.8, 1, 0.55]) {
        const { placed } = layout(g, aspect);
        expect(placed.length).toBe(g.line.length + g.up.length + g.down.length);
        for (let i = 0; i < placed.length; i++)
          for (let j = i + 1; j < placed.length; j++)
            if (overlap(placed[i], placed[j]) > 1e-9)
              throw Error(`seed ${seed} aspect ${aspect}: ${placed[i].key} overlaps ${placed[j].key}`);
        checked++;
        most = Math.max(most, placed.length);
      }
    }
  }
  expect(checked).toBeGreaterThan(1000);
  expect(most).toBeGreaterThan(20);
});
