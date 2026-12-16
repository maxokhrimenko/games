// Domino "fives": 2–4 players, 7 tiles each, the rest is the bank.
// A tile is "a-b". In hands a <= b; on the table it is turned so that touching halves match.
export const tiles = Array.from({ length: 7 }, (_, a) =>
  Array.from({ length: 7 - a }, (_, i) => a + "-" + (a + i)),
).flat();
export const halves = (t: string) => t.split("-").map(Number) as [number, number];
export const isDouble = (t: string) => {
  const [a, b] = halves(t);
  return a === b;
};
const flip = (t: string) => {
  const [a, b] = halves(t);
  return b + "-" + a;
};
// What a tile left in hand costs at the end of a round: its pips, 25 for the blank double.
const cost = (t: string) => (t === "0-0" ? 25 : halves(t)[0] + halves(t)[1]);
export const penalty = (hand: string[]) =>
  Math.round(hand.reduce((sum, t) => sum + cost(t), 0) / 5) * 5;
export const WIN = 200;

export type Arm = "left" | "right" | "up" | "down";
type Result = {
  winner: string | null;
  rows: { id: string; penalty: number; score: number; hand: string[] }[];
};
export type Board = {
  phase: "lobby" | "playing" | "roundEnd" | "over";
  players: { id: string; score: number; left: boolean }[];
  round: number;
  turn: string | null;
  // The main line, left to right: the right half of each tile touches the left half of the next.
  line: string[];
  // Index in line of the first tile played: the layout grows from it.
  origin: number;
  // Index in line of the first double closed on both sides: it opens up and down. -1 until then.
  spinner: number;
  // Branches of the spinner, outward: the first tile's left half touches the spinner.
  up: string[];
  down: string[];
  // Who opens the next round: the one who went out first.
  starter: string | null;
  result: Result | null;
  winners: string[];
  // The last move, its points, and who drew or passed after it.
  last: {
    id: string;
    text: string;
    points: number;
    tile?: string;
    after: { id: string; text: string }[];
  } | null;
};
export type Game = Board & {
  hands: Record<string, string[]>;
  bank: string[];
};
export function createLobby(): Game {
  return {
    phase: "lobby",
    players: [],
    round: 0,
    turn: null,
    line: [],
    origin: 0,
    spinner: -1,
    up: [],
    down: [],
    starter: null,
    result: null,
    winners: [],
    last: null,
    hands: {},
    bank: [],
  };
}
const active = (g: Board) => g.players.filter((p) => !p.left);
function shuffle(list: string[], rng: () => number) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
export function join(g: Game, id: string) {
  if (g.phase !== "lobby") throw Error("Партия уже идёт");
  if (g.players.some((p) => p.id === id)) return;
  if (g.players.length >= 4) throw Error("Все места заняты");
  g.players.push({ id, score: 0, left: false });
}
export function unjoin(g: Game, id: string) {
  if (g.phase !== "lobby") throw Error("Партия уже идёт");
  g.players = g.players.filter((p) => p.id !== id);
}
export function startGame(g: Game, rng = Math.random) {
  if (g.phase !== "lobby") throw Error("Партия уже идёт");
  if (g.players.length < 2) throw Error("Нужно минимум два игрока");
  nextRound(g, rng);
}
export function nextRound(g: Game, rng = Math.random) {
  const deck = shuffle(tiles, rng);
  g.round++;
  g.phase = "playing";
  g.line = [];
  g.origin = 0;
  g.spinner = -1;
  g.up = [];
  g.down = [];
  g.result = null;
  g.hands = {};
  for (const p of active(g)) g.hands[p.id] = deck.splice(0, 7).sort(order);
  g.bank = deck;
  if (g.starter && active(g).some((p) => p.id === g.starter)) {
    g.turn = g.starter;
    g.last = { id: g.starter, text: "начинает раунд " + g.round, points: 0, after: [] };
    return;
  }
  // Otherwise the lowest double opens; with no doubles dealt, the lowest tile. 0-0 never opens.
  const [tile, id] = active(g)
    .flatMap((p) => g.hands[p.id].map((t) => [t, p.id] as const))
    .filter(([t]) => t !== "0-0")
    .sort(([a], [b]) => opening(a) - opening(b))[0];
  g.turn = id;
  place(g, id, tile, "right");
  finishMove(g, id, tile, "открывает раунд " + g.round);
}
const opening = (t: string) => {
  const [a, b] = halves(t);
  // Doubles first, then the lowest total, then the lower half.
  return (a === b ? 0 : 1000) + (a + b) * 10 + Math.min(a, b);
};
const order = (x: string, y: string) => {
  const [a, b] = halves(x),
    [c, d] = halves(y);
  return a + b - c - d || a - c;
};
// The open ends a tile can be put to, with the number each one needs.
export function ends(g: Board) {
  const list: { arm: Arm; value: number }[] = [];
  if (!g.line.length) return list;
  list.push({ arm: "left", value: halves(g.line[0])[0] });
  list.push({ arm: "right", value: halves(g.line.at(-1)!)[1] });
  if (g.spinner >= 0) {
    const s = halves(g.line[g.spinner])[0];
    for (const arm of ["up", "down"] as const) {
      const branch = g[arm];
      list.push({ arm, value: branch.length ? halves(branch.at(-1)!)[1] : s });
    }
  }
  return list;
}
// Where a tile fits; any tile fits an empty table.
export function fits(g: Board, tile: string): Arm[] {
  if (!g.line.length) return tile === "0-0" ? [] : ["right"];
  const [a, b] = halves(tile);
  return ends(g)
    .filter((e) => e.value === a || e.value === b)
    .map((e) => e.arm);
}
export const canMove = (g: Game, id: string) =>
  g.hands[id].some((t) => fits(g, t).length);
// Sum of the open ends. A double at an end counts both halves; the spinner's own sides never count.
export function count(g: Board) {
  if (g.line.length === 1) return halves(g.line[0])[0] + halves(g.line[0])[1];
  let sum = 0;
  const end = (t: string, half: 0 | 1) =>
    isDouble(t) ? 2 * halves(t)[half] : halves(t)[half];
  if (g.line.length) {
    sum += end(g.line[0], 0) + end(g.line.at(-1)!, 1);
  }
  for (const branch of [g.up, g.down])
    if (branch.length) sum += end(branch.at(-1)!, 1);
  return sum;
}
// Put a tile on the table and turn it to match; no turn order, no scoring.
export function place(g: Board & { hands: Game["hands"] }, id: string, tile: string, arm: Arm) {
  const hand = g.hands[id];
  if (!hand.includes(tile)) throw Error("Такой кости нет на руке");
  if (!fits(g, tile).includes(arm)) throw Error("Сюда эта кость не подходит");
  const [a] = halves(tile);
  if (!g.line.length) g.line.push(tile);
  else {
    const need = ends(g).find((e) => e.arm === arm)!.value;
    // Outward arms want the touching half on the left.
    const out = a === need ? tile : flip(tile);
    if (arm === "left") {
      g.line.unshift(flip(out));
      g.origin++;
      if (g.spinner >= 0) g.spinner++;
    } else if (arm === "right") g.line.push(out);
    else g[arm].push(out);
  }
  hand.splice(hand.indexOf(tile), 1);
  if (g.spinner < 0)
    g.spinner = g.line.findIndex(
      (t, i) => i > 0 && i < g.line.length - 1 && isDouble(t),
    );
}
// A move is one tile, or two doubles on two ends at once: scored once, after both.
export function play(g: Game, id: string, tile: string, arm: Arm, then?: { tile: string; arm: Arm }) {
  if (g.phase !== "playing") throw Error("Раунд не идёт");
  if (g.turn !== id) throw Error("Сейчас не твой ход");
  const say = (t: string) => t.replace("-", ":");
  if (!then) {
    place(g, id, tile, arm);
    return finishMove(g, id, tile, "ставит " + say(tile));
  }
  if (!isDouble(tile) || !isDouble(then.tile)) throw Error("Две кости за ход — только два дубля");
  // Both must go down, or neither: try them on a copy first.
  const probe = structuredClone(g);
  place(probe, id, tile, arm);
  place(probe, id, then.tile, then.arm);
  place(g, id, tile, arm);
  place(g, id, then.tile, then.arm);
  finishMove(g, id, then.tile, "ставит " + say(tile) + " и " + say(then.tile));
}
// What the table scores right now: the sum of the ends when it is a multiple of 5.
export function points(g: Board) {
  const sum = count(g);
  return sum % 5 === 0 ? sum : 0;
}
function finishMove(g: Game, id: string, tile: string, text: string) {
  const gain = points(g);
  g.players.find((p) => p.id === id)!.score += gain;
  g.last = { id, text, points: gain, tile, after: [] };
  if (!g.hands[id].length) return endRound(g, id);
  advance(g, id);
}
// Hand the turn on. A player with nothing to play draws until a tile fits or the bank is empty,
// then passes; when nobody can move, the round is a "fish".
function advance(g: Game, from: string) {
  const at = g.players.findIndex((p) => p.id === from);
  for (let i = 1; i <= g.players.length; i++) {
    const { id, left } = g.players[(at + i) % g.players.length];
    if (left) continue;
    let drawn = 0;
    while (!canMove(g, id) && g.bank.length) {
      g.hands[id].push(g.bank.pop()!);
      drawn++;
    }
    g.hands[id].sort(order);
    if (drawn) g.last?.after.push({ id, text: "берёт из банка: " + drawn });
    if (canMove(g, id)) {
      g.turn = id;
      return;
    }
    g.last?.after.push({ id, text: "пропускает ход" });
  }
  endRound(g, null);
}
function endRound(g: Game, winner: string | null) {
  g.turn = null;
  g.starter = winner;
  const rows = active(g).map((p) => {
    const hand = g.hands[p.id];
    const fine = p.id === winner ? 0 : penalty(hand);
    p.score -= fine;
    return { id: p.id, penalty: fine, score: p.score, hand: hand.slice() };
  });
  g.result = { winner, rows };
  g.winners = active(g)
    .filter((p) => p.score >= WIN)
    .map((p) => p.id);
  g.phase = g.winners.length ? "over" : "roundEnd";
}
export function leave(g: Game, id: string, rng = Math.random) {
  const p = g.players.find((p) => p.id === id);
  if (!p || p.left) return;
  if (g.phase === "lobby") return unjoin(g, id);
  if (g.phase === "over") return;
  p.left = true;
  g.bank.push(...(g.hands[id] ?? []));
  g.bank = shuffle(g.bank, rng);
  delete g.hands[id];
  const rest = active(g);
  if (rest.length < 2) {
    g.phase = "over";
    g.turn = null;
    g.winners = rest.map((p) => p.id);
    return;
  }
  if (g.starter === id) g.starter = null;
  if (g.phase === "playing" && g.turn === id) advance(g, id);
}
// The others are gone for good: the one who stayed wins.
export function finishAlone(g: Game, id: string) {
  for (const p of g.players) if (p.id !== id) p.left = true;
  g.phase = "over";
  g.turn = null;
  g.winners = [id];
}
export function newGame(g: Game, offline: ReadonlySet<string> = new Set()) {
  const lobby = createLobby();
  for (const p of active(g)) if (!offline.has(p.id)) join(lobby, p.id);
  return lobby;
}
