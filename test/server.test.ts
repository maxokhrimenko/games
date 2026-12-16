import { expect, it, vi } from "vitest";
import { WebSocket } from "ws";
import { once } from "node:events";
import { serve } from "../src/server/main.ts";
import type { View } from "../src/shared/protocol.ts";
import { Table } from "../src/server/table.ts";

it("two connections see one deal, play a jack and return to their seat", async () => {
  const server = serve().listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw Error();
  const sockets: WebSocket[] = [];
  async function connect(name: string, pid = crypto.randomUUID()) {
    const socket = new WebSocket(
      "ws://127.0.0.1:" + (address as { port: number }).port + "/bridge/ws",
    );
    sockets.push(socket);
    await once(socket, "open");
    let view: View;
    socket.on("message", (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.t !== "ping") view = msg;
    });
    const send = (msg: object) => socket.send(JSON.stringify(msg));
    send({ t: "hello", pid, name });
    await once(socket, "message");
    return {
      socket,
      pid,
      send,
      get view() {
        return view;
      },
    };
  }
  try {
    const a = await connect("Luna");
    const b = await connect("Sol");
    async function both(client: typeof a, action: string, fields = {}) {
      const replies = sockets.map((s) => once(s, "message"));
      client.send({ t: "act", a: action, ...fields });
      await Promise.all(replies);
    }
    await both(a, "join");
    await both(b, "join");
    vi.spyOn(Math, "random").mockReturnValue(0.18);
    await both(a, "start", { seq: 7 });
    vi.restoreAllMocks();
    expect(a.view.pile).toEqual(["10S"]);
    expect(a.view.opening).toBeNull();
    expect(a.view.turn).toBe(b.view.me);
    expect(b.view).toMatchObject({
      turn: a.view.turn,
      pile: a.view.pile,
      counts: a.view.counts,
      deck: 26,
    });
    for (const [own, other] of [
      [a, b],
      [b, a],
    ]) {
      expect(own.view.counts[own.view.me]).toBe(own.view.hand.length);
      expect(own.view).not.toHaveProperty("hands");
      const raw = JSON.stringify(own.view);
      expect(raw).not.toContain(other.pid);
      for (const c of other.view.hand) expect(raw).not.toContain('"' + c + '"');
    }
    expect(a.view.ack).toBe(7);
    expect(b.view.ack).toBe(0);
    const publicView = a.view;
    const received = vi.fn();
    a.socket.on("message", received);
    b.send({ t: "act", a: "draw", seq: 1 });
    await once(b.socket, "message");
    expect(b.view.hand).toHaveLength(6);
    expect(b.view.ack).toBe(1);
    const replies = sockets.map((s) => once(s, "message"));
    a.send({ t: "chat", text: "Привет" });
    await Promise.all(replies);
    expect(received).toHaveBeenCalledTimes(1);
    expect(a.view).toEqual({ ...publicView, chat: b.view.chat });
    const then = performance.now();
    await both(b, "play", { cards: ["JH"] });
    expect(a.view.deck).toBe(25);
    expect(a.view.choice).toBe("jack");
    await both(b, "suit", { s: "D" });
    expect(performance.now() - then).toBeLessThan(500);
    expect(a.view.suit).toBe("D");
    expect(b.view.turn).toBe(a.view.me);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    a.socket.close();
    await once(b.socket, "message");
    expect(b.view.disconnectIn[a.view.me]).toBeGreaterThan(299_000);
    vi.advanceTimersByTime(299_999);
    const back = await connect("Luna", a.pid);
    vi.advanceTimersByTime(1);
    expect(back.view.disconnectIn).toEqual({});
    expect(back.view.hand).toEqual(a.view.hand);
    expect(back.view.turn).toBe(back.view.me);
  } finally {
    vi.useRealTimers();
    vi.restoreAllMocks();
    for (const socket of sockets) socket.terminate();
    server.close();
  }
});

it("test players exist only in dev and do not hold the table without a human", () => {
  const t = new Table();
  t.act("a", { t: "act", a: "join" });
  try {
    vi.stubEnv("GAMES_DEV", "0");
    expect(() => t.act("a", { t: "act", a: "addTest" })).toThrow();
    vi.stubEnv("GAMES_DEV", "1");
    t.act("a", { t: "act", a: "addTest" });
    t.act("a", { t: "act", a: "start" });
    t.act("a", { t: "act", a: "leave" });
    expect(t.game.phase).toBe("lobby");
    expect(t.game.players).toEqual([]);
  } finally {
    vi.unstubAllEnvs();
  }
});

function startTable(...ids: string[]) {
  const table = new Table();
  for (const id of ids) table.act(id, { t: "act", a: "join" });
  table.act(ids[0], { t: "act", a: "start" });
  return table;
}

it("a draw to cover a six stays hidden until the move, even across a reshuffle and a reconnect", () => {
  const t = startTable("a", "b", "c");
  Object.assign(t.game, {
    turn: "a",
    opening: null,
    cover: true,
    choice: null,
    pending: null,
    pile: ["KH", "6H"],
    suit: "H",
    hands: { a: ["9S"], b: ["9C"], c: ["9D"] },
    deck: ["7C", "8D"],
  });
  const before = structuredClone(t.view("b", []));
  t.act("a", { t: "act", a: "draw" });
  expect(t.view("a", []).hand).toEqual(["9S", "8D", "7C", "KH"]);
  expect(t.game.players[0].score).toBe(20);
  t.disconnect("b", vi.fn());
  t.reconnect("b");
  expect(t.view("b", [])).toEqual(before);
  expect(t.view("spectator", []).counts.a).toBe(1);
  t.act("c", { t: "act", a: "leave" });
  expect(t.view("b", []).deck).toBe(3);
  t.act("a", { t: "act", a: "draw" });
  expect(t.view("b", []).counts.a).toBe(1);
  expect(() => t.act("a", { t: "act", a: "pass" })).toThrow();
  expect(t.view("b", []).deck).toBe(3);
  t.act("a", { t: "act", a: "play", cards: ["KH"] });
  const after = t.view("b", []);
  expect(after.counts.a).toBe(4);
  expect(after.deck).toBe(0);
  expect(after.players[0].score).toBe(20);
});

it("a player who left can start a new game even if the winner closed the browser", () => {
  const t = startTable("max", "friend");
  t.game.players[1].score = 55;
  t.act("max", { t: "act", a: "leave" });
  expect(t.game.winners).toEqual(["friend"]);
  t.disconnect("friend", vi.fn());
  t.act("max", { t: "act", a: "newGame" });
  expect(t.game.phase).toBe("lobby");
  expect(t.game.players).toEqual([{ id: "max", score: 0, left: false }]);
  t.act("friend", { t: "act", a: "join" });
  t.act("max", { t: "act", a: "start" });
  expect(t.game.phase).toBe("playing");
});

it("disconnected players are dropped one by one only after five minutes; two players continue", () => {
  vi.useFakeTimers();
  try {
    const t = startTable("a", "b", "c", "d");
    t.disconnect("a", vi.fn());
    t.disconnect("b", vi.fn());
    vi.advanceTimersByTime(1000);
    t.disconnect("c", vi.fn());
    vi.advanceTimersByTime(298_999);
    expect(t.game.players.every((p) => !p.left)).toBe(true);
    vi.advanceTimersByTime(1);
    expect(t.game.phase).toBe("playing");
    expect(t.game.players.filter((p) => !p.left).map((p) => p.id)).toEqual([
      "c",
      "d",
    ]);
    vi.advanceTimersByTime(1000);
    expect(t.game.phase).toBe("over");
    expect(t.game.winners).toEqual(["d"]);
    t.act("spectator", { t: "act", a: "newGame" });
    expect(t.game.players.map((p) => p.id)).toEqual(["d", "spectator"]);
  } finally {
    vi.useRealTimers();
  }
});

it("finishing early is allowed only to the last player online", () => {
  const t = startTable("a", "b", "c");
  const finish = { t: "act", a: "finish" } as const;
  t.disconnect("b", vi.fn());
  t.disconnect("c", vi.fn());
  expect(() => t.act("spectator", finish)).toThrow();
  t.reconnect("c");
  expect(() => t.act("a", finish)).toThrow();
  expect(t.game.phase).toBe("playing");
  t.disconnect("c", vi.fn());
  t.act("a", finish);
  expect(t.game.winners).toEqual(["a"]);
  expect(t.game.phase).toBe("over");
});

it("when everyone leaves the table is freed; an old timer does not touch a new seat", () => {
  vi.useFakeTimers();
  try {
    const t = startTable("a", "b");
    t.disconnect("a", vi.fn());
    t.disconnect("b", vi.fn());
    vi.advanceTimersByTime(300_000);
    expect(t.game.phase).toBe("lobby");
    expect(t.game.players).toEqual([]);
    t.act("a", { t: "act", a: "join" });
    t.act("b", { t: "act", a: "join" });
    t.disconnect("a", vi.fn());
    vi.advanceTimersByTime(299_999);
    t.reconnect("a");
    t.disconnect("b", vi.fn());
    vi.advanceTimersByTime(300_000);
    expect(t.game.players.map((p) => p.id)).toEqual(["a"]);
  } finally {
    vi.useRealTimers();
  }
});

it("finishing early does not apply a disconnected player's pending eights", () => {
  const t = startTable("a", "b", "c");
  Object.assign(t.game, {
    turn: "c",
    opening: null,
    pile: ["9S"],
    suit: "S",
    hands: { a: ["KS"], b: ["KH"], c: ["8S", "8D"] },
    deck: ["AD", "AH", "AC", "AS"],
  });
  t.game.players[0].score = 120;
  t.act("c", { t: "act", a: "play", cards: ["8S", "8D"] });
  expect(t.game.choice).toBe("eight");
  t.disconnect("b", vi.fn());
  t.disconnect("c", vi.fn());
  t.act("a", { t: "act", a: "finish" });
  expect(t.game.players[0].score).toBe(120);
  expect(t.game.winners).toEqual(["a"]);
  t.act("a", { t: "act", a: "newGame" });
  expect(t.game.players.map((p) => p.id)).toEqual(["a"]);
});

it("dominoes: two players sit down, the lowest double opens the round, turns go around", async () => {
  const server = serve().listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address() as { port: number };
  const open: WebSocket[] = [];
  async function connect(name: string) {
    const socket = new WebSocket("ws://127.0.0.1:" + port + "/domino/ws");
    open.push(socket);
    await once(socket, "open");
    const client = { view: undefined as any, send: (m: object) => socket.send(JSON.stringify(m)) };
    socket.on("message", (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.t === "view") client.view = msg;
    });
    client.send({ t: "hello", pid: crypto.randomUUID(), name });
    await once(socket, "message");
    return client;
  }
  const settle = () => new Promise((r) => setTimeout(r, 60));
  try {
    const a = await connect("Luna");
    const b = await connect("Sol");
    a.send({ t: "act", a: "join" });
    b.send({ t: "act", a: "join" });
    await settle();
    a.send({ t: "act", a: "start" });
    await settle();
    expect(a.view.phase).toBe("playing");
    expect(a.view.line).toHaveLength(1);
    // Hands are private: each sees only their own tiles and the others' counts.
    expect(a.view.hand).not.toEqual(b.view.hand);
    expect(a.view.counts[b.view.me]).toBe(b.view.hand.length);
    const mover = a.view.turn === a.view.me ? a : b;
    const [tile] = mover.view.hand.filter((t: string) => {
      const end = [+a.view.line[0][0], +a.view.line[0][2]];
      return t.split("-").some((n) => end.includes(+n));
    });
    expect(tile).toBeDefined();
    {
      const arm = +tile[0] === +a.view.line[0][0] || +tile[2] === +a.view.line[0][0] ? "left" : "right";
      mover.send({ t: "act", a: "play", tile, arm, seq: 1 });
      await settle();
      expect(mover.view.line).toHaveLength(2);
      expect(mover.view.ack).toBe(1);
    }
  } finally {
    for (const socket of open) socket.close();
    server.close();
  }
});
