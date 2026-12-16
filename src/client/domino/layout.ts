import { halves, isDouble, type Arm, type Board } from "../../shared/domino.ts";

// Where each tile lies, in cells: a tile is 2 × 1, a double lies across its line.
// From the anchor (the spinner, or the first tile until there is one) the arms run right, left,
// up and down; each turns once, clockwise, so arms never cross. The table scales the result.
export type Placed = { key: string; a: number; b: number; x: number; y: number; angle: number };
export type Target = { arm: Arm; x: number; y: number; angle: number };
type Vec = [number, number];
const clockwise = ([x, y]: Vec): Vec => [-y, x];
const angleOf = ([x, y]: Vec) => Math.round((Math.atan2(y, x) * 180) / Math.PI);
export const tileKey = (t: string) =>
  halves(t)
    .sort((p, q) => p - q)
    .join("-");
const flip = (t: string) => t.split("-").reverse().join("-");

export function layout(
  g: Pick<Board, "line" | "origin" | "spinner" | "up" | "down">,
  aspect: number,
) {
  const placed: Placed[] = [];
  const targets: Target[] = [];
  if (!g.line.length) {
    targets.push({ arm: "right", x: 0, y: 0, angle: 0 });
    return { placed, targets };
  }
  // How far an arm runs before it turns, in cells: longer across a wide table, along a tall one.
  const wide = Math.round(Math.min(14, Math.max(4, 7 * aspect)));
  const tall = Math.round(Math.min(12, Math.max(4, 6 / aspect)));
  const at = g.spinner >= 0 ? g.spinner : g.origin;
  const anchor = g.line[at];
  const crosswise = isDouble(anchor);
  const [a0, b0] = halves(anchor);
  placed.push({ key: tileKey(anchor), a: a0, b: b0, x: 0, y: 0, angle: crosswise ? 90 : 0 });
  const arms: { arm: Arm; list: string[]; dir: Vec; start: number }[] = [
    { arm: "right", list: g.line.slice(at + 1), dir: [1, 0], start: crosswise ? 0.5 : 1 },
    {
      arm: "left",
      list: g.line.slice(0, at).reverse().map(flip),
      dir: [-1, 0],
      start: crosswise ? 0.5 : 1,
    },
  ];
  if (g.spinner >= 0)
    arms.push(
      { arm: "up", list: g.up, dir: [0, -1], start: 1 },
      { arm: "down", list: g.down, dir: [0, 1], start: 1 },
    );
  for (const { arm, list, dir, start } of arms) {
    let d = dir;
    let cur: Vec = [d[0] * start, d[1] * start];
    let run = 0;
    let turned = false;
    // Half the width of the previous tile across the line: a turn has to clear it.
    let side = crosswise ? 1 : 0.5;
    // The first tile after a turn lies along, even a double.
    let corner = false;
    const fit = (double: boolean) => {
      let lies = double && !corner;
      let length = lies ? 1 : 2;
      if (!turned && run + length > (d[0] ? wide : tall)) {
        const next = clockwise(d);
        cur = [cur[0] - d[0] * 0.5 + next[0] * side, cur[1] - d[1] * 0.5 + next[1] * side];
        d = next;
        turned = corner = true;
        lies = false;
        length = 2;
      }
      return { lies, length };
    };
    for (const t of list) {
      const [a, b] = halves(t);
      const { lies, length } = fit(a === b);
      placed.push({
        key: tileKey(t),
        a,
        b,
        x: cur[0] + (d[0] * length) / 2,
        y: cur[1] + (d[1] * length) / 2,
        angle: angleOf(d) + (lies ? 90 : 0),
      });
      cur = [cur[0] + d[0] * length, cur[1] + d[1] * length];
      run += length;
      side = lies ? 1 : 0.5;
      corner = false;
    }
    // Where the next tile would go.
    const { length } = fit(false);
    targets.push({
      arm,
      x: cur[0] + (d[0] * length) / 2,
      y: cur[1] + (d[1] * length) / 2,
      angle: angleOf(d),
    });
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
