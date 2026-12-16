import { expect, test } from "vitest";
import * as D from "../src/shared/domino.ts";
import { layout, tileKey, type Placed } from "../src/client/domino/layout.ts";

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
// The centre of each half, as drawn: an upright bone (a on top) turned by angle − 90°.
const halvesAt = (p: Placed) => {
  const r = ((p.angle - 90) * Math.PI) / 180;
  const at = (dy: number) => [p.x - dy * Math.sin(r), p.y + dy * Math.cos(r)];
  return [
    { value: p.a, at: at(-0.5) },
    { value: p.b, at: at(0.5) },
  ];
};
const distance = (u: number[], v: number[]) => Math.hypot(u[0] - v[0], u[1] - v[1]);
const near = (u: number, v: number) => Math.abs(u - v) < 1e-9;
// Seeded random, so a failure can be replayed.
const random = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const aspects = [2, 1, 0.5];

// Every move of 600 random games with 2–4 players, after each move, on a wide, square and tall table.
function games(check: (before: D.Game, after: D.Game, move: { tile: string; arm: D.Arm }) => void) {
  for (let seed = 1; seed <= 600; seed++) {
    const rng = random(seed);
    const g = D.createLobby();
    for (const id of ["a", "b", "c", "d"].slice(0, 2 + (seed % 3))) D.join(g, id);
    D.startGame(g, rng);
    while (g.phase === "playing") {
      const id = g.turn!;
      const moves = g.hands[id].flatMap((t) => D.fits(g, t).map((arm) => ({ tile: t, arm })));
      const move = moves[Math.floor(rng() * moves.length)];
      const before = structuredClone(g);
      D.play(g, id, move.tile, move.arm);
      try {
        check(before, g, move);
      } catch (e) {
        throw Error(`seed ${seed}, move ${move.tile} ${move.arm}: ${(e as Error).message}`);
      }
    }
  }
}

test("no tiles overlap", () => {
  let most = 0;
  games((_, g) => {
    for (const aspect of aspects) {
      const { placed } = layout(g, aspect);
      expect(placed.length).toBe(g.line.length + g.up.length + g.down.length);
      for (let i = 0; i < placed.length; i++)
        for (let j = i + 1; j < placed.length; j++)
          if (overlap(placed[i], placed[j]) > 1e-9)
            throw Error(`aspect ${aspect}: ${placed[i].key} overlaps ${placed[j].key}`);
      most = Math.max(most, placed.length);
    }
  });
  expect(most).toBeGreaterThan(20);
});

test("a tile never moves or turns once it is down", () => {
  games((before, after) => {
    for (const aspect of aspects) {
      const was = new Map(layout(before, aspect).placed.map((p) => [p.key, p]));
      for (const p of layout(after, aspect).placed) {
        const q = was.get(p.key);
        if (q && (q.x !== p.x || q.y !== p.y || q.angle !== p.angle || q.a !== p.a))
          throw Error(`aspect ${aspect}: ${p.key} moved from ${JSON.stringify(q)} to ${JSON.stringify(p)}`);
      }
    }
  });
});

test("a tile lands exactly on the slot shown for it", () => {
  games((before, after, { tile, arm }) => {
    for (const aspect of aspects) {
      const slot = layout(before, aspect).targets.find((t) => t.arm === arm && t.double === D.isDouble(tile));
      const laid = layout(after, aspect).placed.find((p) => p.key === tileKey(tile))!;
      expect(slot, `no ${arm} slot`).toBeDefined();
      // A slot is a tile's outline: its angle may differ by a half turn.
      expect([slot!.x, slot!.y, (((slot!.angle - laid.angle) % 180) + 180) % 180]).toEqual([laid.x, laid.y, 0]);
    }
  });
});

// Each pair of touching tiles: the matching halves meet, and a double is met in the middle of its long side.
// The spinner's up and down arms are the exception: they leave from its ends, making the cross.
test("neighbours meet with matching halves, doubles across their line", () => {
  games((_, g) => {
    const pairs: [string, string, boolean][] = [];
    for (let i = 0; i + 1 < g.line.length; i++) pairs.push([g.line[i], g.line[i + 1], false]);
    for (const branch of [g.up, g.down])
      branch.forEach((t, i) => pairs.push([i ? branch[i - 1] : g.line[g.spinner], t, !i]));
    for (const aspect of aspects) {
      const at = new Map(layout(g, aspect).placed.map((p) => [p.key, p]));
      for (const [s, t, end] of pairs) {
        const [p, q] = [at.get(tileKey(s))!, at.get(tileKey(t))!];
        const name = `aspect ${aspect}: ${s} → ${t}`;
        if (!end && (D.isDouble(s) || D.isDouble(t))) {
          const [double, plain] = D.isDouble(s) ? [p, q] : [q, p];
          // The plain tile points at the double's centre, one cell from its touching half, at a right angle.
          const [h0, h1] = halvesAt(plain);
          const [touching, other] = h0.value === double.a ? [h0, h1] : [h1, h0];
          expect(near(distance(touching.at, [double.x, double.y]), 1), name + " distance").toBe(true);
          expect(near(distance(other.at, [double.x, double.y]), 2), name + " in line").toBe(true);
          expect(near(Math.abs(Math.cos(((double.angle - plain.angle) * Math.PI) / 180)), 0), name + " across").toBe(true);
        } else {
          const close = halvesAt(p).flatMap((h) => halvesAt(q).map((k) => ({ h, k, d: distance(h.at, k.at) })));
          const best = close.reduce((m, c) => (c.d < m.d ? c : m));
          expect(near(best.d, 1), name + " touch").toBe(true);
          expect(best.h.value, name + " match").toBe(best.k.value);
        }
      }
    }
  });
});
