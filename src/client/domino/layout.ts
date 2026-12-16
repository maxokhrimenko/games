import { halves, isDouble, type Arm, type Board } from "../../shared/domino.ts";

// Where each tile lies, in cells (a tile is 2 × 1), counted from the first tile played.
// A tile's place depends only on the tiles before it on its arm, so once down it never moves:
// a move adds one tile and the table only rescales.
// - A double lies across its line; a line turns only between two plain tiles, never at a double.
// - The line runs right and left of the first tile, each side turning once, clockwise.
// - The spinner's arms leave across its line. On the straight part they go up and down and turn
//   clockwise; past a turn both bend the way the line goes. Either way no arm runs into another.
export type Placed = { key: string; a: number; b: number; x: number; y: number; angle: number };
export type Target = { arm: Arm; double: boolean; x: number; y: number; angle: number };
type Vec = [number, number];
const cw = ([x, y]: Vec): Vec => [-y, x];
const ccw = ([x, y]: Vec): Vec => [y, -x];
const angleOf = ([x, y]: Vec) => Math.round((Math.atan2(y, x) * 180) / Math.PI);
export const tileKey = (t: string) =>
  halves(t)
    .sort((p, q) => p - q)
    .join("-");
const flip = (t: string) => t.split("-").reverse().join("-");

// One arm, laid tile by tile from `from`, `start` cells out along `dir`.
function arm(from: Vec, dir: Vec, start: number, turn: Vec, limit: (d: Vec) => number, plain: boolean) {
  let d = dir;
  let cur: Vec = [from[0] + d[0] * start, from[1] + d[1] * start];
  let run = 0;
  let turned = false;
  // Where a tile would go next, without putting it there.
  const spot = (double: boolean) => {
    let [e, c] = [d, cur];
    const turns = !turned && !double && plain && run + 2 > limit(d);
    if (turns) {
      // Round the corner: the new tile's end meets the side of the last tile's end half.
      e = turn;
      c = [cur[0] - d[0] * 0.5 + e[0] * 0.5, cur[1] - d[1] * 0.5 + e[1] * 0.5];
    }
    const length = double ? 1 : 2;
    return {
      turns,
      d: e,
      start: c,
      length,
      x: c[0] + (e[0] * length) / 2,
      y: c[1] + (e[1] * length) / 2,
      angle: angleOf(e) + (double ? 90 : 0),
    };
  };
  const put = (double: boolean) => {
    const s = spot(double);
    turned ||= s.turns;
    d = s.d;
    cur = [s.start[0] + d[0] * s.length, s.start[1] + d[1] * s.length];
    run += s.length;
    plain = !double;
    return { ...s, turned };
  };
  return { spot, put };
}

export function layout(g: Pick<Board, "line" | "origin" | "spinner" | "up" | "down">, aspect: number) {
  const placed: Placed[] = [];
  const targets: Target[] = [];
  const both = (a: Arm, spot: (double: boolean) => { x: number; y: number; angle: number }) => {
    for (const double of [false, true]) {
      const { x, y, angle } = spot(double);
      targets.push({ arm: a, double, x, y, angle });
    }
  };
  if (!g.line.length) {
    both("right", (double) => ({ x: 0, y: 0, angle: double ? 90 : 0 }));
    return { placed, targets };
  }
  // How far an arm runs before it turns, in cells: longer across a wide table, along a tall one.
  const wide = Math.round(Math.min(14, Math.max(4, 7 * aspect)));
  const tall = Math.round(Math.min(12, Math.max(4, 6 / aspect)));
  const limit = (d: Vec) => (d[0] ? wide : tall);
  const lay = (t: string, x: number, y: number, angle: number) => {
    const [a, b] = halves(t);
    placed.push({ key: tileKey(t), a, b, x, y, angle });
  };
  const first = g.line[g.origin];
  const crosswise = isDouble(first);
  lay(first, 0, 0, crosswise ? 90 : 0);
  // The spinner: where it lies, the way its line runs there, and whether that line has turned.
  let spinner = g.origin === g.spinner ? { at: [0, 0] as Vec, d: [1, 0] as Vec, turned: false } : null;
  const sides = [
    { name: "right" as const, list: g.line.slice(g.origin + 1), index: (j: number) => g.origin + 1 + j, dir: [1, 0] as Vec },
    {
      name: "left" as const,
      list: g.line.slice(0, g.origin).reverse().map(flip),
      index: (j: number) => g.origin - 1 - j,
      dir: [-1, 0] as Vec,
    },
  ];
  for (const { name, list, index, dir } of sides) {
    const walk = arm([0, 0], dir, crosswise ? 0.5 : 1, cw(dir), limit, !crosswise);
    list.forEach((t, j) => {
      const s = walk.put(isDouble(t));
      lay(t, s.x, s.y, s.angle);
      if (index(j) === g.spinner) spinner = { at: [s.x, s.y], d: s.d, turned: s.turned };
    });
    both(name, walk.spot);
  }
  if (spinner) {
    const { at, d, turned } = spinner;
    const branches = turned
      ? ([["up", ccw(d), d], ["down", cw(d), d]] as const)
      : ([["up", [0, -1], [1, 0]], ["down", [0, 1], [-1, 0]]] as const);
    for (const [name, dir, turn] of branches) {
      const walk = arm(at, dir as Vec, 1, turn as Vec, limit, false);
      for (const t of g[name]) {
        const s = walk.put(isDouble(t));
        lay(t, s.x, s.y, s.angle);
      }
      both(name, walk.spot);
    }
  }
  return { placed, targets };
}
// The box around everything, in cells, with room for the targets.
export function bounds(placed: Placed[], targets: Target[]) {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of [...placed, ...targets]) {
    const along = Math.abs(Math.cos((p.angle * Math.PI) / 180)) > 0.5;
    const [w, h] = along ? [1, 0.5] : [0.5, 1];
    x0 = Math.min(x0, p.x - w);
    x1 = Math.max(x1, p.x + w);
    y0 = Math.min(y0, p.y - h);
    y1 = Math.max(y1, p.y + h);
  }
  return { x0, y0, x1, y1 };
}
