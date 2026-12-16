import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import type { Action, Message, View } from "../shared/protocol.ts";

const uuid = () =>
  "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
    (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16),
  );
const pid = localStorage.pid ?? (localStorage.pid = uuid());
let heard = Date.now();
// view = the server's view with our last action applied locally; server = the server's own.
let state: {
  view?: View;
  server?: View;
  busy: boolean;
  connected: boolean;
  name: string;
} = {
  busy: false,
  connected: false,
  name: localStorage.name || "",
};
let socket: WebSocket;
let delay = 500;
const listeners = new Set<() => void>();
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
function update(patch: Partial<typeof state>) {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
}
export const useTable = () => useSyncExternalStore(subscribe, () => state);
function connect() {
  socket = new WebSocket(
    (location.protocol === "https:" ? "wss://" : "ws://") +
      location.host +
      "/ws",
  );
  socket.onopen = () => {
    heard = Date.now();
    send({ t: "hello", pid, name: state.name });
  };
  socket.onmessage = (event) => {
    heard = Date.now();
    const msg: View | { t: "error"; msg: string } | { t: "ping" } =
      JSON.parse(event.data);
    if (msg.t === "ping") return;
    if (msg.t === "error") {
      update({ view: state.server, busy: false });
      return toast.error(msg.msg);
    }
    delay = 500;
    update({ view: msg, server: msg, busy: false, connected: true });
  };
  socket.onclose = () => {
    update({ view: state.server, busy: false, connected: false });
    setTimeout(connect, delay);
    delay = Math.min(delay * 2, 5000);
  };
}
// The server talks at least every 25 s; silence means a dead socket the browser has not noticed.
function reconnect() {
  if (!socket) return;
  socket.onclose = null;
  socket.close();
  update({ view: state.server, busy: false, connected: false });
  connect();
}
function checkAlive() {
  if (socket?.readyState === WebSocket.OPEN && Date.now() - heard > 60000)
    reconnect();
}
setInterval(checkAlive, 10000);
addEventListener("online", reconnect);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") checkAlive();
});
export function rename(name: string) {
  localStorage.name = name;
  update({ name });
  if (!socket) connect();
  else if (socket.readyState === WebSocket.OPEN)
    send({ t: "hello", pid, name });
}
export function send(msg: Message) {
  if (
    (msg.t !== "hello" && !state.connected) ||
    socket.readyState !== WebSocket.OPEN
  ) {
    toast("Переподключаемся…");
    return false;
  }
  if (msg.t === "act" && state.view?.phase === "playing") {
    if (state.busy) return false;
    update({ view: predict(state.view, msg), busy: true });
  }
  socket.send(JSON.stringify(msg));
  return true;
}
// Show the obvious part of our own move at once; the server's view replaces it a round trip later.
function predict(v: View, msg: Action): View {
  switch (msg.a) {
    case "play":
      return {
        ...v,
        hand: v.hand.filter((c) => !msg.cards.includes(c)),
        pile: [...v.pile, ...msg.cards],
        counts: { ...v.counts, [v.actor]: v.hand.length - msg.cards.length },
        opening: null,
        drawn: false,
      };
    case "suit":
      return { ...v, suit: msg.s, choice: null };
    case "eight":
      return { ...v, choice: null };
    case "bridge":
      return msg.call ? v : { ...v, bridge: false };
    default:
      return v;
  }
}
export const act = (
  a: Exclude<Action["a"], "skip" | "play" | "eight" | "suit" | "bridge">,
) => send({ t: "act", a });
if (state.name) connect();
