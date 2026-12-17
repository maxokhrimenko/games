export const suits = ["S", "C", "D", "H"] as const;
export type Suit = (typeof suits)[number];
export const symbols = { S: "♠", C: "♣", D: "♦", H: "♥" };
const values: Record<string, number> = {
  "6": 0,
  "7": 0,
  "8": 0,
  "9": 0,
  "10": 10,
  J: 20,
  Q: 10,
  K: 10,
  A: 15,
};
export const cards = suits.flatMap((s) =>
  Object.keys(values).map((r) => r + s),
);
export const rank = (c: string) => c.slice(0, -1);
export const suit = (c: string) => c.slice(-1) as Suit;
const labels: Record<string, string> = { J: "В", Q: "Д", K: "К", A: "Т" };
export const face = (c: string) => labels[rank(c)] ?? rank(c);
export const cardName = (c: string) => face(c) + symbols[suit(c)];
export const points = (hand: string[]) =>
  hand.reduce((sum, c) => sum + (c === "QS" ? 50 : values[rank(c)]), 0);

export type Mode = "one" | "split";
type Result = {
  winner: string;
  kind: "bridge" | "out";
  rows: {
    id: string;
    delta: number;
    score: number;
    hand: string[];
    note: string;
  }[];
};
export type Board = {
  phase: "lobby" | "playing" | "roundEnd" | "over";
  players: { id: string; score: number; left: boolean }[];
  round: number;
  turn: string | null;
  pile: string[];
  suit: Suit;
  cover: boolean;
  drawn: boolean;
  stuck: boolean;
  opening: string | null;
  choice: "jack" | "eight" | null;
  bridge: boolean;
  result: Result | null;
  winners: string[];
  losers: string[];
  last: { id: string; text: string } | null;
  // The cards one player has put down in a row, while the others are skipped; a pass or
  // another player's card starts over. The table fans them out.
  run: string[];
  runBy: string | null;
};
export type Game = Board & {
  hands: Record<string, string[]>;
  deck: string[];
  pending: { group: string[]; mode?: Mode } | null;
};
export function createLobby(): Game {
  return {
    phase: "lobby",
    players: [],
    round: 0,
    turn: null,
    pile: [],
    suit: "S",
    cover: false,
    drawn: false,
    stuck: false,
    opening: null,
    choice: null,
    bridge: false,
    result: null,
    winners: [],
    losers: [],
    last: null,
    run: [],
    runBy: null,
    hands: {},
    deck: [],
    pending: null,
  };
}
function shuffle(list: string[], rng: () => number) {
  const shuffled = list.slice();
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}
const active = (g: Game) => g.players.filter((p) => !p.left);
function next(g: Game, steps = 1) {
  let index = g.players.findIndex((p) => p.id === g.turn);
  while (steps) {
    index = (index + 1) % g.players.length;
    if (!g.players[index].left) steps--;
  }
  return g.players[index].id;
}
function advance(g: Game, to: string) {
  g.turn = to;
  g.cover = g.drawn = g.stuck = false;
  g.pending = g.opening = null;
  g.bridge = false;
  g.choice = null;
}
function lobby(g: Game) {
  if (g.phase !== "lobby") throw Error("Партия уже идёт");
}
export function join(g: Game, id: string) {
  lobby(g);
  if (g.players.some((p) => p.id === id)) return;
  if (g.players.length >= 4) throw Error("Стол полон");
  g.players.push({ id, score: 0, left: false });
}
export function unjoin(g: Game, id: string) {
  lobby(g);
  g.players = g.players.filter((p) => p.id !== id);
}
export function startGame(g: Game, rng = Math.random) {
  lobby(g);
  if (g.players.length < 2) throw Error("Нужно минимум 2 игрока");
  deal(g, rng);
}
export function nextRound(g: Game, rng = Math.random) {
  if (g.phase !== "roundEnd") throw Error("Раунд ещё идёт");
  deal(g, rng);
}
function deal(g: Game, rng: () => number) {
  const players = active(g);
  const high = Math.max(...players.map((p) => p.score));
  const leaders = players.filter((p) => p.score === high);
  const starter = leaders[Math.floor(rng() * leaders.length)].id;
  advance(g, starter);
  g.phase = "playing";
  g.round++;
  g.result = null;
  g.deck = shuffle(cards, rng);
  g.hands = {};
  for (const p of players)
    g.hands[p.id] = Array.from({ length: p.id === starter ? 4 : 5 }, () =>
      g.deck.pop()!,
    );
  const first = g.deck.pop()!;
  g.pile = [first];
  g.run = [first];
  g.runBy = starter;
  g.suit = suit(first);
  g.cover = rank(first) === "6";
  if (!g.cover) g.opening = first;
  g.last = {
    id: starter,
    text: "начинает раунд " + g.round + ": на столе " + cardName(first),
  };
  if (g.opening && !g.hands[starter].some((c) => orderGroup(g, [c])))
    pass(g, starter, rng);
}
export function matches(g: Board, c: string) {
  return (
    !g.pile.length ||
    rank(c) === "J" ||
    suit(c) === g.suit ||
    rank(c) === rank(g.pile.at(-1)!)
  );
}
export function orderGroup(g: Board, list: string[]) {
  if (!list.length || !list.every((c) => rank(c) === rank(list[0])))
    return null;
  if (g.opening) return rank(list[0]) === rank(g.opening) ? list : null;
  const i = list.findIndex((c) => matches(g, c));
  if (i < 0) return null;
  return [list[i], ...list.slice(0, i), ...list.slice(i + 1)];
}
export function canAct(g: Board, id: string) {
  return g.phase === "playing" && g.turn === id && !g.choice && !g.bridge;
}
function requireTurn(g: Game, id: string) {
  if (!canAct(g, id)) throw Error("Сейчас не твой ход");
}
// Four of a kind on top of the pile allows a Bridge call; four sixes never do,
// a six always has to be covered.
function four(g: Board) {
  return (
    g.pile.length >= 4 &&
    rank(g.pile.at(-1)!) !== "6" &&
    g.pile.slice(-4).every((c) => rank(c) === rank(g.pile.at(-1)!))
  );
}
export function play(g: Game, id: string, list: string[], rng = Math.random) {
  requireTurn(g, id);
  if (list.some((c) => !g.hands[id].includes(c)))
    throw Error("Нет такой карты");
  if (new Set(list).size !== list.length) throw Error("Повтор карты");
  const ordered = orderGroup(g, list);
  if (!ordered)
    throw Error(
      g.opening
        ? "К первой карте можно докинуть только такие же"
        : "Так положить нельзя",
    );
  const group = g.opening ? [g.opening, ...ordered] : ordered;
  g.opening = null;
  g.hands[id] = g.hands[id].filter((c) => !ordered.includes(c));
  g.pile.push(...ordered);
  if (g.runBy !== id) g.run = [];
  g.runBy = id;
  g.run.push(...ordered);
  const top = ordered.at(-1)!;
  g.suit = suit(top);
  g.drawn = g.stuck = false;
  g.last = { id, text: "положил " + ordered.map(cardName).join(" ") };
  g.cover = rank(top) === "6";
  if (!g.cover) g.pending = { group };
  if (rank(top) === "J" && g.hands[id].length) g.choice = "jack";
  else if (
    rank(top) === "8" &&
    group.length >= 2 &&
    group.length < active(g).length
  )
    g.choice = "eight";
  else afterChoice(g, rng);
}
function afterChoice(g: Game, rng: () => number) {
  g.choice = null;
  if (four(g)) g.bridge = true;
  else if (!g.cover) resolve(g, rng);
}
export function chooseSuit(g: Game, id: string, s: Suit, rng = Math.random) {
  if (g.turn !== id || g.choice !== "jack") throw Error("Нечего выбирать");
  g.suit = s;
  g.last = { id, text: "заказал масть " + symbols[s] };
  afterChoice(g, rng);
}
export function chooseEight(
  g: Game,
  id: string,
  mode: Mode,
  rng = Math.random,
) {
  if (g.turn !== id || g.choice !== "eight") throw Error("Нечего выбирать");
  g.pending!.mode = mode;
  afterChoice(g, rng);
}
export function bridgeDecision(
  g: Game,
  id: string,
  call: boolean,
  rng = Math.random,
) {
  if (g.turn !== id || !g.bridge) throw Error("Бридж сейчас нельзя");
  g.bridge = false;
  // Calling Bridge ends the round, but the pack's 7 / 8 / Q♠ still hand out cards first.
  if (g.pending) resolve(g, rng, call);
  else if (call) endRound(g, id, "bridge");
}
function drawN(g: Game, id: string, count: number, rng: () => number) {
  for (let i = 0; i < count; i++) {
    if (!g.deck.length) {
      if (g.pile.length < 2) return i;
      g.deck = shuffle(g.pile.slice(0, -1), rng);
      g.pile = g.pile.slice(-1);
      g.players.find((p) => p.id === id)!.score += 20;
    }
    g.hands[id].push(g.deck.pop()!);
  }
  return count;
}
function resolve(g: Game, rng: () => number, call = false) {
  const id = g.turn!;
  const { group, mode } = g.pending!;
  const top = group.at(-1)!;
  const count = group.length;
  let to = next(g);
  if (rank(top) === "7" || top === "QS") {
    const n = drawN(g, to, top === "QS" ? 5 : count, rng);
    g.last = {
      id: to,
      text:
        "берёт " +
        n +
        (top === "QS"
          ? " (дама ♠)"
          : count === 1
            ? " (семёрка)"
            : " (семёрки)"),
    };
  } else if (rank(top) === "8") {
    const recipients = mode === "split" && count < active(g).length ? count : 1;
    const n = (2 * count) / recipients;
    for (let i = 1; i <= recipients; i++) {
      const target = next(g, i);
      const got = drawN(g, target, n, rng);
      g.last = { id: target, text: "берёт " + got + " и пропускает ход" };
    }
    to = next(g, recipients + 1);
  } else if (rank(top) === "A") {
    // Each ace skips the next opponent; the one who played the aces is passed over, not skipped.
    let step = 0;
    for (let skips = 0; skips < count; ) if (next(g, ++step) !== id) skips++;
    g.last = { id: next(g, step), text: "пропускает ход" };
    to = next(g, step + 1);
  }
  if (call) endRound(g, id, "bridge");
  else if (!g.hands[id].length) endRound(g, id, "out");
  else advance(g, to);
}
export function draw(g: Game, id: string, rng = Math.random) {
  requireTurn(g, id);
  if (g.opening) throw Error("Сначала докинь такие же или нажми «Пас»");
  if (!g.cover && g.drawn) throw Error("Ты уже брал карту");
  const got = drawN(g, id, 1, rng);
  if (g.cover && got) {
    g.last = { id, text: "берёт карту (кроет шестёрку)" };
    return;
  }
  if (!g.hands[id].some((c) => matches(g, c))) {
    g.last = {
      id,
      text: (got ? "взял карту" : "карт нет") + ", ходить нечем — ход дальше",
    };
    endRun(g);
    advance(g, next(g));
  } else {
    g.stuck = !got;
    g.drawn = true;
    g.last = { id, text: got ? "взял карту" : "хотел взять, но карт нет" };
  }
}
export function pass(g: Game, id: string, rng = Math.random) {
  requireTurn(g, id);
  if (g.opening) {
    const first = g.opening;
    g.opening = null;
    g.pending = { group: [first] };
    if (rank(first) === "J") g.choice = "jack";
    else resolve(g, rng);
    return;
  }
  if (g.cover && !g.stuck) throw Error("Шестёрку нужно покрыть");
  if (!g.cover && !g.drawn) throw Error("Сначала положи или возьми карту");
  g.last = { id, text: "пас" };
  endRun(g);
  advance(g, next(g));
}
function endRun(g: Game) {
  g.run = [];
  g.runBy = null;
}
function endRound(g: Game, winner: string, kind: Result["kind"]) {
  const rows = active(g).map((p) => {
    const hand = g.hands[p.id].slice();
    const delta =
      p.id === winner && kind === "out"
        ? -20 * g.pending!.group.filter((c) => rank(c) === "J").length
        : points(hand);
    p.score += delta;
    const note = p.score === 125 ? "ровно 125 — обнуление" : "";
    if (note) p.score = 0;
    return { id: p.id, delta, hand, note, score: p.score };
  });
  g.result = { winner, kind, rows };
  g.turn = null;
  g.pending = null;
  g.cover = false;
  g.last = {
    id: winner,
    text: kind === "out" ? "вышел — раунд окончен" : "закрыл раунд «Бриджем»",
  };
  g.phase = "roundEnd";
  if (rows.some((row) => row.score >= 130)) finish(g);
}
function finish(g: Game) {
  const sorted = active(g).sort((a, b) => a.score - b.score);
  g.losers = sorted.filter((p) => p.score >= 130).map((p) => p.id);
  g.winners = sorted
    .filter((p) => p.score === sorted[0].score && p.score < 130)
    .map((p) => p.id);
  g.phase = "over";
  g.choice = null;
  g.bridge = false;
  g.turn = null;
}
// Finish all departures together so an unresolved pack cannot apply between them.
export function finishAlone(g: Game, id: string) {
  for (const p of active(g)) {
    if (p.id === id) continue;
    p.left = true;
    g.deck.push(...g.hands[p.id]);
    g.hands[p.id] = [];
  }
  g.pending = null;
  g.last = { id, text: "завершил партию" };
  finish(g);
}
export function leave(g: Game, id: string, rng = Math.random) {
  if (g.phase === "over") return;
  if (g.phase === "lobby") return unjoin(g, id);
  const p = active(g).find((p) => p.id === id);
  if (!p) return;
  p.left = true;
  g.last = { id, text: "вышел из партии" };
  g.deck = shuffle(g.deck.concat(g.hands[id]), rng);
  g.hands[id] = [];
  if (active(g).length < 2) finish(g);
  else if (g.turn === id) advance(g, next(g));
  else if (g.choice === "eight" && g.pending!.group.length >= active(g).length)
    afterChoice(g, rng);
}
export function newGame(g: Game, offline: ReadonlySet<string> = new Set()) {
  const fresh = createLobby();
  for (const p of active(g)) if (!offline.has(p.id)) join(fresh, p.id);
  return fresh;
}
