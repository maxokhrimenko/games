import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import * as D from "../../shared/domino.ts";
import type { DominoAction, DominoMessage, DominoView } from "../../shared/protocol.ts";

const uuid = () =>
  "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
    (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16),
  );
// The same player and name as at the other games.
const pid: string = localStorage.pid ?? (localStorage.pid = uuid());
let heard = Date.now();
// server = the server's own view; view = that view with our not yet confirmed moves applied.
let state: {
  view?: DominoView;
  server?: DominoView;
  connected: boolean;
  name: string;
  // The lobby action sent and not yet answered: its button shows a spinner.
  busy?: string;
} = { connected: false, name: localStorage.name || "" };
let socket: WebSocket;
let seq = 0;
let unconfirmed: DominoAction[] = [];
let delay = 500;
const listeners = new Set<() => void>();
function update(patch: Partial<typeof state>) {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
}
export const useTable = () =>
  useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => state,
  );
const replay = (server?: DominoView) =>
  unconfirmed.reduce((v, msg) => v && (predict(v, msg) ?? v), server);
function connect() {
  socket = new WebSocket(
    (location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/domino/ws",
  );
  socket.onopen = () => {
    heard = Date.now();
    send({ t: "hello", pid, name: state.name });
  };
  socket.onmessage = (event) => {
    heard = Date.now();
    const msg: DominoView | { t: "error"; msg: string } | { t: "ping" } = JSON.parse(event.data);
    if (msg.t === "ping") return;
    if (msg.t === "error") {
      unconfirmed = [];
      update({ view: state.server, busy: undefined });
      return toast.error(msg.msg);
    }
    // The skeleton is already on screen: the table takes its place without a second entrance.
    const skeleton = document.querySelector("main > .skeleton");
    if (!state.server && skeleton && getComputedStyle(skeleton).opacity !== "0")
      document.documentElement.classList.remove("intro");
    delay = 500;
    unconfirmed = unconfirmed.filter((a) => a.seq! > msg.ack);
    update({ view: replay(msg), server: msg, connected: true, busy: undefined });
  };
  socket.onclose = () => {
    unconfirmed = [];
    update({ view: state.server, connected: false, busy: undefined });
    setTimeout(connect, delay);
    delay = Math.min(delay * 2, 5000);
  };
}
// The server talks at least every 25 s; silence means a dead socket the browser has not noticed.
function reconnect() {
  if (!socket) return;
  socket.onclose = null;
  socket.close();
  unconfirmed = [];
  update({ view: state.server, connected: false });
  connect();
}
setInterval(() => {
  if (socket?.readyState === WebSocket.OPEN && Date.now() - heard > 60000) reconnect();
}, 10000);
addEventListener("online", reconnect);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && socket?.readyState === WebSocket.OPEN && Date.now() - heard > 60000)
    reconnect();
});
export function rename(name: string) {
  localStorage.name = name;
  update({ name });
  if (!socket) connect();
  else if (socket.readyState === WebSocket.OPEN) send({ t: "hello", pid, name });
}
export function send(msg: DominoMessage) {
  if ((msg.t !== "hello" && !state.connected) || socket.readyState !== WebSocket.OPEN) {
    toast("Переподключаемся…");
    return false;
  }
  if (msg.t === "act") {
    msg = { ...msg, seq: ++seq };
    if (msg.a === "play") {
      unconfirmed.push(msg);
      update({ view: predict(state.view!, msg) ?? state.view });
    } else if (state.view?.phase !== "playing") update({ busy: msg.a });
  }
  socket.send(JSON.stringify(msg));
  return true;
}
export const act = (a: Exclude<DominoAction["a"], "play">) => send({ t: "act", a });
export const play = (tile: string, arm: D.Arm, then?: { tile: string; arm: D.Arm }) =>
  send({ t: "act", a: "play", tile, arm, then });
// Our own tile goes on the table at once and the turn passes on; draws and skips come from the server.
function predict(v: DominoView, msg: DominoAction): DominoView | undefined {
  if (msg.a !== "play" || v.turn !== v.actor) return;
  const board = structuredClone(v);
  const g = { ...board, hands: { [v.actor]: board.hand } };
  try {
    D.place(g, v.actor, msg.tile, msg.arm);
    if (msg.then) D.place(g, v.actor, msg.then.tile, msg.then.arm);
  } catch {
    return;
  }
  const points = D.points(g);
  const { hands, ...rest } = g;
  const at = v.players.findIndex((p) => p.id === v.actor);
  const next = [...v.players.slice(at + 1), ...v.players.slice(0, at)].find((p) => !p.left);
  return {
    ...rest,
    hand: hands[v.actor],
    counts: { ...v.counts, [v.actor]: v.hand.length - 1 },
    turn: hands[v.actor].length ? (next?.id ?? null) : null,
    players: v.players.map((p) => (p.id === v.actor ? { ...p, score: p.score + points } : p)),
    last: {
      id: v.actor,
      text: "ставит " + [msg.tile, msg.then?.tile].filter(Boolean).map((t) => t!.replace("-", ":")).join(" и "),
      points,
      tile: msg.then?.tile ?? msg.tile,
      after: [],
    },
  };
}
if (state.name) connect();
