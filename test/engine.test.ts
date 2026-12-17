import { it, expect } from "vitest";
import * as E from "../src/shared/engine.ts";
function table(hand: string[], top = "9H") {
  const g = E.createLobby();
  for (const id of ["a", "b", "c", "d"]) E.join(g, id);
  g.phase = "playing";
  g.turn = "a";
  g.hands = { a: hand, b: ["KC"], c: ["KD"], d: ["KS"] };
  g.pile = [top];
  g.suit = E.suit(top);
  g.deck = ["10S", "10H", "10D", "10C", "AS", "AC", "AD", "AH"];
  return g;
}
it("36 unique cards, a random start, five each counting the discard, then the leader", () => {
  const g = E.createLobby();
  E.join(g, "a");
  expect(() => E.startGame(g)).toThrow();
  E.join(g, "b");
  E.startGame(g, () => 0.8);
  expect(g.opening).toBe("9D");
  expect(g.turn).toBe("b");
  expect(g.hands.b).toHaveLength(4);
  expect(g.hands.a).toHaveLength(5);
  expect(g.pile).toHaveLength(1);
  expect(
    new Set([...g.deck, ...g.pile, ...Object.values(g.hands).flat()]).size,
  ).toBe(36);
  g.phase = "roundEnd";
  g.players[0].score = 40;
  E.nextRound(g, () => 0.9);
  expect(g.hands.a).toHaveLength(4);
  expect(g.opening).toBeNull();
  expect(g.turn).toBe("b");
});
it.each([
  [0, "6H", "a", 26],
  [0.4, "7C", "b", 25],
  [0.44, "8C", "a", 24],
  [0.88, "JD", "b", 26],
] as const)("opening deal %s, card %s", (seed, first, turn, deck) => {
  const g = E.createLobby();
  E.join(g, "a");
  E.join(g, "b");
  E.startGame(g, () => seed);
  expect(g.pile).toEqual([first]);
  expect(g.opening).toBeNull();
  expect(g.turn).toBe(turn);
  expect(g.cover).toBe(first === "6H");
  expect(g.choice).toBe(first === "JD" ? "jack" : null);
  expect(g.deck).toHaveLength(deck);
});
it("only the same rank can join the first card, and the first card counts toward the effect", () => {
  const g = table(["7D", "9H"], "7H");
  g.opening = "7H";
  expect(() => E.play(g, "a", ["9H"])).toThrow();
  expect(() => E.draw(g, "a")).toThrow();
  E.play(g, "a", ["7D"]);
  expect(g.hands.b.length).toBe(3);
  expect(g.turn).toBe("b");
});
it("passing on a first jack asks for a suit", () => {
  const g = table(["9D"], "JS");
  g.opening = "JS";
  E.pass(g, "a");
  expect(g.choice).toBe("jack");
});
it("suit or rank, the matching card goes first, only the top queen has an effect", () => {
  const g = table(["QS", "QH", "9C"]);
  expect(E.matches(g, "9C")).toBe(true);
  expect(() => E.play(g, "a", ["QS"])).toThrow();
  expect(() => E.play(g, "a", ["QH", "9C"])).toThrow();
  E.play(g, "a", ["QS", "QH"]);
  expect(g.pile.slice(-2)).toEqual(["QH", "QS"]);
  expect(g.hands.b).toHaveLength(6);
  expect(g.turn).toBe("b");
  const h = table(["QS", "QH", "9C"], "QD");
  E.play(h, "a", ["QS", "QH"]);
  expect(h.hands.b).toHaveLength(1);
});
it("drawing with a move available: once only, then pass or play", () => {
  const g = table(["9C"]);
  expect(() => E.pass(g, "a")).toThrow();
  E.draw(g, "a");
  expect(() => E.draw(g, "a")).toThrow();
  E.pass(g, "a");
  expect(g.turn).toBe("b");
  E.draw(g, "b");
  expect(g.turn).toBe("c");
});
it("a six is covered by its player even with an empty hand, drawing without limit", () => {
  const g = table(["6H"]);
  E.play(g, "a", ["6H"]);
  expect(() => E.pass(g, "a")).toThrow();
  E.draw(g, "a");
  E.draw(g, "a");
  expect(g.turn).toBe("a");
  E.play(g, "a", ["AH"]);
  expect(g.turn).toBe("c");
});
it.each(["one", "split"] as const)("eights %s", (mode) => {
  const g = table(["8H", "8S", "9C"]);
  E.play(g, "a", ["8H", "8S"]);
  E.chooseEight(g, "a", mode);
  expect([g.hands.b.length, g.hands.c.length, g.turn]).toEqual(
    mode === "one" ? [5, 1, "c"] : [3, 3, "d"],
  );
});
it("two aces skip two opponents", () => {
  const g = table(["AH", "AS", "9C"]);
  E.play(g, "a", ["AH", "AS"]);
  expect(g.turn).toBe("d");
});
it.each([
  [2, ["a", "b"], "a"],
  [3, ["a", "b", "c"], "c"],
  [4, ["a", "b", "c"], "a"],
  [3, ["a", "b", "c", "d"], "a"],
] as const)(
  "%i aces with players %j: the player who played them is not counted, %s moves next",
  (aces, seats, turn) => {
    const cards = ["AH", "AS", "AD", "AC"].slice(0, aces);
    const g = table([...cards, "9C"]);
    for (const id of ["b", "c", "d"])
      if (!(seats as readonly string[]).includes(id)) E.leave(g, id);
    E.play(g, "a", cards);
    expect(g.turn).toBe(turn);
  },
);
it("a draw when several players share the lowest score", () => {
  const g = table(["9C"]);
  g.players.forEach((p, i) => (p.score = [10, 0, 60, 120][i]));
  g.hands.d.push("KH");
  E.play(g, "a", ["9C"]);
  expect(g.phase).toBe("over");
  expect(g.winners).toEqual(["a", "b"]);
});
it("Bridge on jacks gives no minus", () => {
  const g = table(["JC"]);
  g.pile = ["JH", "JS", "JD"];
  E.play(g, "a", ["JC"]);
  E.bridgeDecision(g, "a", true);
  expect(g.result?.rows.find((r) => r.id === "a")?.delta).toBe(0);
});
it("a jack goes on anything; after the call the new suit applies", () => {
  const g = table(["JS", "9C"]);
  E.play(g, "a", ["JS"]);
  E.chooseSuit(g, "a", "D");
  expect(E.matches(g, "KD")).toBe(true);
  expect(E.matches(g, "KH")).toBe(false);
});
it("going out on jacks without a call, minus 20 each", () => {
  const g = table(["JS", "JC"]);
  E.play(g, "a", g.hands.a);
  expect(g.choice).toBeNull();
  expect(g.players[0].score).toBe(-40);
});
it.each([
  ["7", "one"],
  ["8", "one"],
  ["8", "split"],
  ["Q", "one"],
] as const)("Bridge %s %s hands out the pack's cards before scoring", (r, mode) => {
  const g = table([r + "H", r + "S", "JD"], r + "C");
  g.pile.unshift(r + "D");
  E.play(g, "a", [r + "H", r + "S"]);
  if (r === "8") E.chooseEight(g, "a", mode);
  expect(() => E.bridgeDecision(g, "b", true)).toThrow();
  E.bridgeDecision(g, "a", true);
  expect(g.phase).toBe("roundEnd");
  expect(g.result?.kind).toBe("bridge");
  expect(g.players.map((p) => p.score)).toEqual(
    {
      "7one": [20, 40, 10, 10],
      "8one": [20, 70, 10, 10],
      "8split": [20, 40, 40, 10],
      Qone: [20, 80, 10, 10],
    }[r + mode],
  );
});
it("a last Q♠ with Bridge makes the next player take five", () => {
  const g = table(["QS"], "QC");
  g.pile = ["QD", "QH", "QC"];
  E.play(g, "a", ["QS"]);
  E.bridgeDecision(g, "a", true);
  expect(g.hands.b).toHaveLength(6);
  expect(g.result).toMatchObject({ winner: "a", kind: "bridge" });
});
it("declining Bridge keeps the split", () => {
  const g = table(["8H", "8S", "JD"], "8C");
  g.pile.unshift("8D");
  E.play(g, "a", ["8H", "8S"]);
  E.chooseEight(g, "a", "split");
  E.bridgeDecision(g, "a", false);
  expect([g.hands.b.length, g.hands.c.length, g.turn]).toEqual([3, 3, "d"]);
});
it("a last seven makes the next player draw before scoring; 125 resets, above ends the game", () => {
  expect(
    E.points(["AH", "KH", "QH", "QS", "10H", "JH", "9H", "8H", "7H", "6H"]),
  ).toBe(115);
  const g = table(["7H"]);
  g.players[1].score = 100;
  g.players[2].score = 120;
  E.play(g, "a", ["7H"]);
  expect(g.result!.rows[1]).toMatchObject({ delta: 25, score: 0 });
  expect(g.losers).toEqual(["c"]);
  expect(g.phase).toBe("over");
});
it("a reshuffle keeps the top card, uses the rng and gives +20", () => {
  const g = table(["9C"]);
  g.deck = [];
  g.pile.unshift("JS", "JC", "JD");
  E.draw(g, "a", () => 0);
  expect(g.pile).toEqual(["9H"]);
  expect(g.hands.a).toEqual(["9C", "JS"]);
  expect(g.players[0].score).toBe(20);
});
it("players who left are skipped and do not come back with a new game", () => {
  const g = table(["JS", "9C"]);
  E.play(g, "a", ["JS"]);
  E.leave(g, "a");
  expect(g.turn).toBe("b");
  E.leave(g, "b");
  expect(g.turn).toBe("c");
  E.leave(g, "d");
  expect(g.winners).toEqual(["c"]);
  expect(E.newGame(g).players.map((p) => p.id)).toEqual(["c"]);
});
it.each([
  [115, 0, "roundEnd"],
  [120, 130, "over"],
  [120, 135, "over"],
] as const)("score boundary %i → %i", (initial, total, phase) => {
  const g = table(["9C"]);
  g.players[1].score = initial;
  if (total === 135) g.hands.b = ["AC"];
  E.play(g, "a", ["9C"]);
  expect(g.phase).toBe(phase);
  expect(g.players[1].score).toBe(total);
});
it("leaving at the same time does not change the winner and still allows a new game", () => {
  const g = table(["9C"]);
  for (const id of ["c", "d", "a", "b"]) E.leave(g, id);
  expect(g.winners).toEqual(["b"]);
  expect(E.newGame(g).players).toHaveLength(1);
});
it.each([true, false])(
  "when the eights' recipient leaves, they do not return to the player, decision made %s",
  (decided) => {
    const g = table(["8S", "8H"], "8C");
    E.leave(g, "d");
    g.pile.unshift("8D");
    E.play(g, "a", ["8S", "8H"]);
    if (decided) E.chooseEight(g, "a", "split");
    E.leave(g, "c");
    E.bridgeDecision(g, "a", false);
    expect(g.hands.b).toHaveLength(5);
    expect(g.result?.winner).toBe("a");
  },
);
it("everyone who reaches 130 loses at once", () => {
  const g = table(["9C"]);
  g.players.forEach((p) => (p.score = 120));
  g.hands.a.push("KH");
  g.pile = ["9H", "9S", "9D"];
  E.play(g, "a", ["9C"]);
  E.bridgeDecision(g, "a", true);
  expect(g.losers).toEqual(["a", "b", "c", "d"]);
  expect(g.winners).toEqual([]);
});
it("with a short deck the actual number drawn is reported", () => {
  const g = table(["QS", "7S"], "9S");
  g.deck = [];
  E.play(g, "a", ["QS"]);
  expect(g.last?.text).toBe("берёт 1 (дама ♠)");
});
it("a run grows while the others are skipped and restarts on another player's card or a pass", () => {
  const g = table(["AH", "AS", "AC", "9C", "KH"], "KC");
  E.play(g, "a", ["AH", "AS", "AC"]);
  expect(g.turn).toBe("a");
  const aces = g.pile.slice(-3);
  expect(g.run).toEqual(aces);
  const nine = "9" + g.suit;
  g.hands.a = [nine, "KH"];
  E.play(g, "a", [nine]);
  expect(g.run).toEqual([...aces, nine]);
  const other = ["9C", "9D", "9H", "9S"].find((c) => c !== nine)!;
  g.hands.b = [other, "QD"];
  E.play(g, "b", [other]);
  expect(g.run).toEqual([other]);
  E.draw(g, "c");
  if (g.turn === "c") E.pass(g, "c");
  expect(g.run).toEqual([]);
});
it("four sixes never allow a Bridge call: the six still has to be covered", () => {
  const g = table(["6S", "6D", "6C", "KH"], "6H");
  E.play(g, "a", ["6S", "6D", "6C"]);
  expect(g.bridge).toBe(false);
  expect(g.cover).toBe(true);
  expect(g.turn).toBe("a");
});
