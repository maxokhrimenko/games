import { expect, it, vi } from "vitest";
import { WebSocket } from "ws";
import { once } from "node:events";
import { serve } from "../src/server/main.ts";
import type { View } from "../src/shared/protocol.ts";
import { Table } from "../src/server/table.ts";

it("два соединения видят одну раздачу, играют валета и возвращаются на место", async () => {
  const server = serve().listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw Error();
  const sockets: WebSocket[] = [];
  async function connect(name: string, pid = crypto.randomUUID()) {
    const socket = new WebSocket(
      "ws://127.0.0.1:" + (address as { port: number }).port + "/ws",
    );
    sockets.push(socket);
    await once(socket, "open");
    let view: View;
    socket.on("message", (raw) => {
      view = JSON.parse(raw.toString());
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
    const a = await connect("Луна");
    const b = await connect("Солнце");
    async function both(client: typeof a, action: string, fields = {}) {
      const replies = sockets.map((s) => once(s, "message"));
      client.send({ t: "act", a: action, ...fields });
      await Promise.all(replies);
    }
    await both(a, "join");
    await both(b, "join");
    vi.spyOn(Math, "random").mockReturnValue(0.18);
    await both(a, "start");
    vi.restoreAllMocks();
    expect(a.view.pile).toEqual(["10S"]);
    expect(a.view.turn).toBe(a.view.me);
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
    await both(a, "pass");
    const then = performance.now();
    await both(b, "play", { cards: ["JH"] });
    expect(a.view.choice).toBe("jack");
    await both(b, "suit", { s: "D" });
    expect(performance.now() - then).toBeLessThan(500);
    expect(a.view.suit).toBe("D");
    expect(b.view.turn).toBe(a.view.me);
    a.socket.close();
    await once(b.socket, "message");
    expect(b.view.canSkip).toBe(false);
    b.send({ t: "act", a: "skip" });
    await once(b.socket, "message");
    expect(b.view.t).toBe("error");
    const back = await connect("Луна", a.pid);
    expect(back.view.hand).toEqual(a.view.hand);
    expect(back.view.turn).toBe(back.view.me);
  } finally {
    vi.restoreAllMocks();
    for (const socket of sockets) socket.terminate();
    server.close();
  }
});
it("пропуск разрешён только через минуту отсутствия текущего игрока", () => {
  const t = new Table();
  for (const id of ["a", "b"]) t.act(id, { t: "act", a: "join" });
  t.act("a", { t: "act", a: "start" });
  const id = t.game.turn!;
  const other = id === "a" ? "b" : "a";
  t.offline.set(id, Date.now() - 59000);
  expect(() => t.act(other, { t: "act", a: "skip" })).toThrow();
  t.offline.set(id, Date.now() - 60000);
  t.act(other, { t: "act", a: "skip" });
  expect(t.game.turn).toBe(other);
});
