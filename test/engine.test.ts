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
it("36 уникальных карт, случайный старт, по пять с учётом сброса, затем лидер", () => {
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
] as const)("стартовая раздача %s, карта %s", (seed, first, turn, deck) => {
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
it("докинуть к первой можно только такой же ранг, первая входит в эффект", () => {
  const g = table(["7D", "9H"], "7H");
  g.opening = "7H";
  expect(() => E.play(g, "a", ["9H"])).toThrow();
  expect(() => E.draw(g, "a")).toThrow();
  E.play(g, "a", ["7D"]);
  expect(g.hands.b.length).toBe(3);
  expect(g.turn).toBe("b");
});
it("пас на первом валете требует масть", () => {
  const g = table(["9D"], "JS");
  g.opening = "JS";
  E.pass(g, "a");
  expect(g.choice).toBe("jack");
});
it("масть или ранг, подходящая карта первой, эффект только верхней дамы", () => {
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
it("добор при наличии хода, только один, потом пас или игра", () => {
  const g = table(["9C"]);
  expect(() => E.pass(g, "a")).toThrow();
  E.draw(g, "a");
  expect(() => E.draw(g, "a")).toThrow();
  E.pass(g, "a");
  expect(g.turn).toBe("b");
  E.draw(g, "b");
  expect(g.turn).toBe("c");
});
it("шестёрку кроет сам даже с пустой рукой, добор без лимита", () => {
  const g = table(["6H"]);
  E.play(g, "a", ["6H"]);
  expect(() => E.pass(g, "a")).toThrow();
  E.draw(g, "a");
  E.draw(g, "a");
  expect(g.turn).toBe("a");
  E.play(g, "a", ["AH"]);
  expect(g.turn).toBe("c");
});
it.each(["one", "split"] as const)("восьмёрки %s", (mode) => {
  const g = table(["8H", "8S", "9C"]);
  E.play(g, "a", ["8H", "8S"]);
  E.chooseEight(g, "a", mode);
  expect([g.hands.b.length, g.hands.c.length, g.turn]).toEqual(
    mode === "one" ? [5, 1, "c"] : [3, 3, "d"],
  );
});
it("два туза пропускают двух соперников", () => {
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
  "%i туза при игроках %j: сыгравший не считается, ход у %s",
  (aces, seats, turn) => {
    const cards = ["AH", "AS", "AD", "AC"].slice(0, aces);
    const g = table([...cards, "9C"]);
    for (const id of ["b", "c", "d"])
      if (!(seats as readonly string[]).includes(id)) E.leave(g, id);
    E.play(g, "a", cards);
    expect(g.turn).toBe(turn);
  },
);
it("ничья, когда у нескольких одинаковый минимум", () => {
  const g = table(["9C"]);
  g.players.forEach((p, i) => (p.score = [10, 0, 60, 120][i]));
  g.hands.d.push("KH");
  E.play(g, "a", ["9C"]);
  expect(g.phase).toBe("over");
  expect(g.winners).toEqual(["a", "b"]);
});
it("Бридж валетами не даёт минуса", () => {
  const g = table(["JC"]);
  g.pile = ["JH", "JS", "JD"];
  E.play(g, "a", ["JC"]);
  E.bridgeDecision(g, "a", true);
  expect(g.result?.rows.find((r) => r.id === "a")?.delta).toBe(0);
});
it("валет на любую, после заказа действует новая масть", () => {
  const g = table(["JS", "9C"]);
  E.play(g, "a", ["JS"]);
  E.chooseSuit(g, "a", "D");
  expect(E.matches(g, "KD")).toBe(true);
  expect(E.matches(g, "KH")).toBe(false);
});
it("выход валетами без заказа, по минус 20", () => {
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
] as const)("Бридж %s %s раздаёт карты пачки до подсчёта", (r, mode) => {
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
it("последняя Д♠ с «Бриджем» — следующий берёт пять", () => {
  const g = table(["QS"], "QC");
  g.pile = ["QD", "QH", "QC"];
  E.play(g, "a", ["QS"]);
  E.bridgeDecision(g, "a", true);
  expect(g.hands.b).toHaveLength(6);
  expect(g.result).toMatchObject({ winner: "a", kind: "bridge" });
});
it("отказ от Бриджа сохраняет разбивку", () => {
  const g = table(["8H", "8S", "JD"], "8C");
  g.pile.unshift("8D");
  E.play(g, "a", ["8H", "8S"]);
  E.chooseEight(g, "a", "split");
  E.bridgeDecision(g, "a", false);
  expect([g.hands.b.length, g.hands.c.length, g.turn]).toEqual([3, 3, "d"]);
});
it("последняя семёрка даёт взятку до подсчёта, 125 обнуляется, выше — конец", () => {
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
it("переворот сохраняет верхнюю, использует rng и даёт +20", () => {
  const g = table(["9C"]);
  g.deck = [];
  g.pile.unshift("JS", "JC", "JD");
  E.draw(g, "a", () => 0);
  expect(g.pile).toEqual(["9H"]);
  expect(g.hands.a).toEqual(["9C", "JS"]);
  expect(g.players[0].score).toBe(20);
});
it("вышедшие пропускаются и не возвращаются с новой партией", () => {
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
] as const)("граница счёта %i → %i", (initial, total, phase) => {
  const g = table(["9C"]);
  g.players[1].score = initial;
  if (total === 135) g.hands.b = ["AC"];
  E.play(g, "a", ["9C"]);
  expect(g.phase).toBe(phase);
  expect(g.players[1].score).toBe(total);
});
it("одновременный выход не меняет победителя и оставляет возможность начать заново", () => {
  const g = table(["9C"]);
  for (const id of ["c", "d", "a", "b"]) E.leave(g, id);
  expect(g.winners).toEqual(["b"]);
  expect(E.newGame(g).players).toHaveLength(1);
});
it.each([true, false])(
  "уход получателя восьмёрок не возвращает их сыгравшему, решение принято %s",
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
it("все достигшие 130 проигрывают одновременно", () => {
  const g = table(["9C"]);
  g.players.forEach((p) => (p.score = 120));
  g.hands.a.push("KH");
  g.pile = ["9H", "9S", "9D"];
  E.play(g, "a", ["9C"]);
  E.bridgeDecision(g, "a", true);
  expect(g.losers).toEqual(["a", "b", "c", "d"]);
  expect(g.winners).toEqual([]);
});
it("при короткой колоде сообщается фактическая взятка", () => {
  const g = table(["QS", "7S"], "9S");
  g.deck = [];
  E.play(g, "a", ["QS"]);
  expect(g.last?.text).toBe("берёт 1 (дама ♠)");
});
