import { createServer, type Server } from "node:http";
import { createHash } from "node:crypto";
import { readFile } from "node:fs";
import { extname } from "node:path";
import { WebSocketServer, WebSocket } from "ws";
import type { ZodType } from "zod";
import { incoming, dominoIncoming } from "../shared/protocol.ts";
import { Table } from "./table.ts";
import { DominoTable } from "./domino.ts";

// Numbers chat messages, so a client animates only the ones that arrive while it watches.
let said = 0;
const mime: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".woff2": "font/woff2",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".txt": "text/plain",
};
export function serve() {
  const server = createServer((req, res) => {
    const path = req.url!.split("?")[0].replace(/(.)\/$/, "$1");
    // Every game is a page of the same app.
    const file = ["/", "/bridge", "/domino"].includes(path) ? "/index.html" : path;
    const type = mime[extname(file)];
    if (!type || !/^\/[\w./-]+$/.test(file) || file.includes(".."))
      return res.writeHead(404).end();
    readFile("dist" + file, (err, data) => {
      if (err) return res.writeHead(404).end();
      res
        .writeHead(200, {
          "Content-Type": type,
          "Cache-Control": file.startsWith("/assets/")
            ? "public, max-age=31536000, immutable"
            : "no-cache",
        })
        .end(data);
    });
  });
  attach(server);
  return server;
}
// What a game's table gives the room: seats, timers, views and its own actions.
type Seats<A> = {
  game: { phase: string; players: { id: string }[] };
  names: Record<string, string>;
  chat: { id: string; name: string; text: string; n: number }[];
  nextAt: number;
  nextRound(): void;
  reconnect(id: string): void;
  disconnect(id: string, broadcast: () => void): void;
  reset(): void;
  seated(id: string): boolean;
  actor(id: string): string;
  view(id: string, online: string[]): object;
  act(me: string, msg: A): unknown;
};
type Incoming<A> =
  | { t: "hello"; pid: string; name: string }
  | { t: "chat"; text: string }
  | (A & { t: "act"; a: string; seq?: number });
// Every game is one table in memory behind its own socket path.
export function attach(server: Server) {
  const rooms: Record<string, WebSocketServer> = {
    "/bridge/ws": room(server, new Table(), incoming),
    "/domino/ws": room(server, new DominoTable(), dominoIncoming),
  };
  server.on("upgrade", (req, socket, head) => {
    const ws = rooms[req.url!];
    if (ws)
      ws.handleUpgrade(req, socket, head, (client) =>
        ws.emit("connection", client),
      );
    else if (import.meta.main) socket.destroy();
  });
}
function room<A>(
  server: Server,
  table: Seats<A & { t: "act" }>,
  schema: ZodType<Incoming<A>>,
) {
  const ws = new WebSocketServer({ noServer: true, maxPayload: 4096 });
  const peers = new Map<WebSocket, string>();
  const waiting = new Set<WebSocket>();
  const heartbeat = setInterval(() => {
    for (const client of ws.clients) {
      if (waiting.has(client)) client.terminate();
      else {
        waiting.add(client);
        client.ping();
        client.send('{"t":"ping"}');
      }
    }
  }, 25000);
  let roundTimer: NodeJS.Timeout;
  const acks = new Map<WebSocket, number>();
  function broadcast(onlyActor?: string) {
    if (table.game.phase === "roundEnd") {
      if (!table.nextAt) {
        // The client shows the results 1.5 s after the round ends, so the last card is seen;
        // then 5 s of countdown are left.
        table.nextAt = Date.now() + 6500;
        roundTimer = setTimeout(() => {
          try {
            table.nextRound();
            broadcast();
          } catch (error) {
            console.error(error);
          }
        }, 6500);
      }
    } else {
      clearTimeout(roundTimer);
      table.nextAt = 0;
    }
    const online = [...new Set(peers.values())];
    for (const id of Object.keys(table.names)) {
      if (id.startsWith("test-") && table.seated(id)) online.push(id);
      if (
        !online.includes(id) &&
        !table.game.players.some((p) => p.id === id)
      ) {
        delete table.names[id];
      }
    }
    for (const [socket, id] of peers) {
      if (onlyActor && table.actor(id) !== onlyActor) continue;
      socket.send(
        JSON.stringify({ ...table.view(id, online), ack: acks.get(socket) ?? 0 }),
      );
    }
  }
  ws.on("connection", (client) => {
    client.on("pong", () => waiting.delete(client));
    client.on("error", () => client.terminate());
    client.on("message", (raw) => {
      try {
        const parsed = schema.safeParse(JSON.parse(raw.toString()));
        if (!parsed.success) throw Error("Некорректное сообщение");
        const msg = parsed.data;
        const me = peers.get(client);
        if (msg.t === "hello") {
          const id = createHash("sha256")
            .update(msg.pid)
            .digest("hex")
            .slice(0, 16);
          if (me && me !== id) throw Error("Смена игрока недоступна");
          peers.set(client, id);
          table.names[id] = msg.name;
          table.reconnect(id);
        } else {
          if (!me) throw Error("Сначала представься");
          if (msg.t === "chat") {
            if (!table.game.players.length)
              throw Error("Сначала кто-то должен сесть за стол");
            table.chat.push({ id: me, name: table.names[me], text: msg.text, n: ++said });
            if (table.chat.length > 80) table.chat.shift();
          } else if (msg.a === "next") {
            // Any seated player can skip the wait for the next round.
            if (table.game.phase === "roundEnd" && table.seated(me)) table.nextRound();
          } else {
            const onlyActor = table.act(me, msg as A & { t: "act" });
            if (msg.seq !== undefined) acks.set(client, msg.seq);
            if (typeof onlyActor === "string") return broadcast(onlyActor);
          }
        }
        broadcast();
      } catch (error) {
        const msg =
          error instanceof SyntaxError
            ? "Некорректное сообщение"
            : (error as Error).message;
        client.send(JSON.stringify({ t: "error", msg }));
      }
    });
    client.on("close", () => {
      waiting.delete(client);
      acks.delete(client);
      const id = peers.get(client);
      peers.delete(client);
      if (!id || [...peers.values()].includes(id)) return;
      table.disconnect(id, broadcast);
      broadcast();
    });
  });
  server.on("close", () => {
    clearInterval(heartbeat);
    clearTimeout(roundTimer);
    table.reset();
    ws.close();
  });
  return ws;
}
if (import.meta.main) {
  serve().listen(Number(process.env.PORT ?? 8080));
  process.on("SIGTERM", () => process.exit(0));
}
