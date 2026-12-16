import { describe, expect, test } from "vitest";
import * as D from "../src/shared/domino.ts";

// A table in the middle of a round: hands as given, the rest of the set in the bank.
function table(hands: Record<string, string[]>, line: string[] = [], bank?: string[]) {
  const g = D.createLobby();
  for (const id of Object.keys(hands)) D.join(g, id);
  g.phase = "playing";
  g.round = 1;
  g.hands = structuredClone(hands);
  g.line = line;
  g.spinner = line.findIndex((t, i) => i > 0 && i < line.length - 1 && D.isDouble(t));
  g.turn = Object.keys(hands)[0];
  const used = new Set([...Object.values(hands).flat(), ...line.map((t) => t.split("-").map(Number).sort().join("-"))]);
  g.bank = bank ?? D.tiles.filter((t) => !used.has(t));
  return g;
}

describe("count of the open ends", () => {
  test("a closed double does not count: 3:5 5:5 5:2 is 5", () => {
    const g = table({ a: ["2-5", "3-5"], b: ["6-6"] }, ["5-5"]);
    D.play(g, "a", "2-5", "right");
    expect(D.count(g)).toBe(10 + 2);
    g.turn = "a";
    D.play(g, "a", "3-5", "left");
    expect(g.line).toEqual(["3-5", "5-5", "5-2"]);
    expect(g.spinner).toBe(1);
    expect(D.count(g)).toBe(5);
  });
  test("a lone double counts both halves once", () => {
    const g = table({ a: ["5-5", "1-2"], b: ["6-6"] });
    D.play(g, "a", "5-5", "right");
    expect(D.count(g)).toBe(10);
    expect(g.players[0].score).toBe(10);
  });
  test("a double at an end counts both halves", () => {
    const g = table({ a: ["2-2", "1-1"], b: ["6-6"] }, ["5-2"]);
    D.play(g, "a", "2-2", "right");
    expect(D.count(g)).toBe(5 + 4);
  });
  test("the spinner opens up and down; only tiles put there count", () => {
    const g = table({ a: ["1-5", "0-6"], b: ["6-6", "3-3"] }, ["3-5", "5-5", "5-2"]);
    expect(D.fits(g, "1-5").sort()).toEqual(["down", "up"]);
    D.play(g, "a", "1-5", "up");
    expect(g.up).toEqual(["5-1"]);
    expect(D.count(g)).toBe(3 + 2 + 1);
    expect(D.ends(g).find((e) => e.arm === "down")!.value).toBe(5);
  });
  test("only the first double closed on both sides is a spinner", () => {
    const g = table({ a: ["2-6", "1-6"], b: ["0-0"] }, ["3-5", "5-5", "5-2", "2-2"]);
    D.play(g, "a", "2-6", "right");
    expect(g.spinner).toBe(1);
    expect(D.ends(g).map((e) => e.arm)).toEqual(["left", "right", "up", "down"]);
  });
  test("points go to the player only on a multiple of five", () => {
    const g = table({ a: ["1-3", "4-4"], b: ["6-6"] }, ["1-4"]);
    D.play(g, "a", "1-3", "left");
    expect(D.count(g)).toBe(3 + 4);
    expect(g.players[0].score).toBe(0);
  });
});

describe("moves", () => {
  test("a tile only fits a matching end and is turned to match", () => {
    const g = table({ a: ["4-6", "1-2"], b: ["0-0"] }, ["3-4"]);
    expect(D.fits(g, "1-2")).toEqual([]);
    expect(() => D.play(g, "a", "1-2", "right")).toThrow();
    D.play(g, "a", "4-6", "right");
    expect(g.line).toEqual(["3-4", "4-6"]);
  });
  test("with nothing to play the next player draws until a tile fits", () => {
    const g = table({ a: ["3-6", "0-1"], b: ["1-2", "2-2"] }, ["3-3"], ["0-0", "6-6", "4-5"]);
    D.play(g, "a", "3-6", "right");
    expect(g.turn).toBe("b");
    expect(g.hands.b).toEqual(["1-2", "2-2", "4-5", "6-6"]);
    expect(g.bank).toEqual(["0-0"]);
    expect(g.last!.after).toEqual([{ id: "b", text: "берёт из банка: 2" }]);
  });
  test("with an empty bank a player who cannot move is skipped", () => {
    const g = table({ a: ["3-6", "0-6"], b: ["1-2", "2-2"] }, ["3-3"], []);
    D.play(g, "a", "3-6", "right");
    expect(g.turn).toBe("a");
    expect(g.last!.after).toEqual([{ id: "b", text: "пропускает ход" }]);
  });
  test("nobody can move and the bank is empty: a fish", () => {
    const g = table({ a: ["3-6", "1-1"], b: ["1-2", "2-2"] }, ["3-3"], []);
    D.play(g, "a", "3-6", "right");
    expect(g.phase).toBe("roundEnd");
    expect(g.result!.winner).toBe(null);
    expect(g.result!.rows.map((r) => r.penalty)).toEqual([0, 5]);
    expect(g.starter).toBe(null);
  });
});

describe("rounds", () => {
  test("hands are 7 tiles, the lowest double opens the first round", () => {
    const g = D.createLobby();
    for (const id of ["a", "b", "c"]) D.join(g, id);
    D.startGame(g);
    const placed = g.line[0];
    expect(Object.values(g.hands).flat().length + g.bank.length).toBe(27);
    expect(g.line.length).toBe(1);
    const doubles = [...Object.values(g.hands).flat(), placed].filter((t) => D.isDouble(t) && t !== "0-0");
    if (doubles.length) expect(D.isDouble(placed)).toBe(true);
    for (const t of doubles) expect(+t[0]).toBeGreaterThanOrEqual(+placed[0]);
  });
  test("0-0 never opens: not as the lowest double, not as the starter's free choice", () => {
    for (let i = 0; i < 200; i++) {
      const g = D.createLobby();
      for (const id of ["a", "b", "c", "d"]) D.join(g, id);
      D.startGame(g);
      expect(g.line[0]).not.toBe("0-0");
    }
    const g = table({ a: ["0-0", "2-5"], b: ["1-1"] });
    expect(D.fits(g, "0-0")).toEqual([]);
    expect(() => D.play(g, "a", "0-0", "right")).toThrow();
    D.play(g, "a", "2-5", "right");
    expect(g.line).toEqual(["2-5"]);
  });
  test("four players take the whole set", () => {
    const g = D.createLobby();
    for (const id of ["a", "b", "c", "d"]) D.join(g, id);
    D.startGame(g);
    expect(g.bank).toEqual([]);
  });
  test("going out: the others lose their hands rounded to five, the blank double is 25", () => {
    const g = table({ a: ["3-6"], b: ["0-0", "3-4"], c: ["1-1"] }, ["3-3"]);
    g.players[1].score = 50;
    D.play(g, "a", "3-6", "right");
    expect(g.phase).toBe("roundEnd");
    expect(g.result!.rows.map((r) => [r.id, r.penalty, r.score])).toEqual([
      ["a", 0, 0],
      ["b", 30, 20],
      ["c", 0, 0],
    ]);
    expect(g.starter).toBe("a");
    D.nextRound(g);
    expect(g.turn).toBe("a");
    expect(g.line).toEqual([]);
  });
  test("rounding is ordinary: 12 is 10, 13 is 15", () => {
    expect(D.penalty(["6-6"])).toBe(10);
    expect(D.penalty(["6-6", "0-1"])).toBe(15);
    expect(D.penalty(["1-1"])).toBe(0);
    expect(D.penalty(["1-2"])).toBe(5);
  });
  test("the game ends after the round where someone reaches 200; all of them win", () => {
    const g = table({ a: ["3-6"], b: ["1-2"], c: ["4-5"] }, ["3-3"]);
    g.players[0].score = 200;
    g.players[1].score = 205;
    D.play(g, "a", "3-6", "right");
    expect(g.phase).toBe("over");
    expect(g.winners.sort()).toEqual(["a", "b"]);
  });
  test("leaving on your turn hands it on; one player left wins", () => {
    const g = table({ a: ["1-2"], b: ["3-4"] }, ["3-3"]);
    D.leave(g, "a");
    expect(g.phase).toBe("over");
    expect(g.winners).toEqual(["b"]);
  });
});

describe("two doubles in one move", () => {
  test("two doubles on two ends: one move, scored once after both", () => {
    const g = table({ a: ["5-5", "6-6", "1-2"], b: ["0-1"] }, ["5-6"]);
    D.play(g, "a", "5-5", "left", { tile: "6-6", arm: "right" });
    expect(g.line).toEqual(["5-5", "5-6", "6-6"]);
    // 10 + 12 = 22: not a multiple of 5, nothing scored for the pair (and nothing for 5:5 alone).
    expect(g.players[0].score).toBe(0);
    expect(g.turn).toBe("b");
    expect(g.last!.text).toBe("ставит 5:5 и 6:6");
  });
  test("the pair is scored once, on the table after both", () => {
    // 5:5 alone would already make 10; with 0:0 it is still 10, and it counts once, not 10 + 10.
    const g = table({ a: ["5-5", "0-0", "2-3"], b: ["1-6"] }, ["5-0"]);
    D.play(g, "a", "5-5", "left", { tile: "0-0", arm: "right" });
    expect(g.players[0].score).toBe(10);
    expect(g.last!.points).toBe(10);
  });
  test("only two doubles, and both or nothing", () => {
    const g = table({ a: ["5-5", "6-3", "6-6"], b: ["0-1"] }, ["5-6"]);
    expect(() => D.play(g, "a", "5-5", "left", { tile: "6-3", arm: "right" })).toThrow();
    expect(() => D.play(g, "a", "5-5", "left", { tile: "6-6", arm: "left" })).toThrow();
    expect(g.line).toEqual(["5-6"]);
    expect(g.hands.a).toEqual(["5-5", "6-3", "6-6"]);
    expect(g.turn).toBe("a");
  });
});
