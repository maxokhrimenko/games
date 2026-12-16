import { createServer, type Server } from "node:http";
import { createHash } from "node:crypto";
import { readFile } from "node:fs";
import { extname } from "node:path";
import { WebSocketServer, WebSocket } from "ws";
import { incoming } from "../shared/protocol.ts";
import { nextRound } from "../shared/engine.ts";
import { Table } from "./table.ts";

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
    const path = req.url!.split("?")[0];
    const file = path === "/" ? "/index.html" : path;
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
export function attach(server: Server) {
  const ws = new WebSocketServer({ noServer: true, maxPayload: 4096 });
  server.on("upgrade", (req, socket, head) => {
    if (req.url === "/ws")
      ws.handleUpgrade(req, socket, head, (client) =>
        ws.emit("connection", client),
      );
    else if (import.meta.main) socket.destroy();
  });
  const table = new Table();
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
  const skipTimers = new Map<string, NodeJS.Timeout>();
  const acks = new Map<WebSocket, number>();
  function broadcast() {
    if (table.game.phase === "roundEnd") {
      if (!table.nextAt) {
        table.nextAt = Date.now() + 3000;
        roundTimer = setTimeout(() => {
          try {
            nextRound(table.game);
            broadcast();
          } catch (error) {
            console.error(error);
          }
        }, 3000);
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
        table.skippable.delete(id);
      }
    }
    for (const [socket, id] of peers)
      socket.send(
        JSON.stringify({ ...table.view(id, online), ack: acks.get(socket) ?? 0 }),
      );
  }
  ws.on("connection", (client) => {
    client.on("pong", () => waiting.delete(client));
    client.on("error", () => client.terminate());
    client.on("message", (raw) => {
      try {
        const parsed = incoming.safeParse(JSON.parse(raw.toString()));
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
          table.skippable.delete(id);
          clearTimeout(skipTimers.get(id));
          skipTimers.delete(id);
        } else {
          if (!me) throw Error("Сначала представься");
          if (msg.t === "chat") {
            if (!table.game.players.length)
              throw Error("Сначала кто-то должен сесть за стол");
            table.chat.push({ id: me, name: table.names[me], text: msg.text });
            if (table.chat.length > 80) table.chat.shift();
          } else {
            table.act(me, msg);
            if (msg.seq !== undefined) acks.set(client, msg.seq);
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
      if (table.seated(id)) {
        skipTimers.set(
          id,
          setTimeout(() => {
            skipTimers.delete(id);
            if (table.seated(id)) table.skippable.add(id);
            try {
              broadcast();
            } catch (error) {
              console.error(error);
            }
          }, 60000),
        );
      }
      broadcast();
    });
  });
  server.on("close", () => {
    clearInterval(heartbeat);
    clearTimeout(roundTimer);
    for (const timer of skipTimers.values()) clearTimeout(timer);
    ws.close();
  });
}
if (import.meta.main) {
  serve().listen(Number(process.env.PORT ?? 8080));
  process.on("SIGTERM", () => process.exit(0));
}
