import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import type { Action, Message, View } from "../shared/protocol.ts";

const uuid = () =>
  "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
    (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16),
  );
const pid = localStorage.pid ?? (localStorage.pid = uuid());
let heard = Date.now();
let state: { view?: View; connected: boolean; name: string } = {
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
    if (msg.t === "error") return toast.error(msg.msg);
    delay = 500;
    update({ view: msg, connected: true });
  };
  socket.onclose = () => {
    update({ connected: false });
    setTimeout(connect, delay);
    delay = Math.min(delay * 2, 5000);
  };
}
// The server talks at least every 25 s; silence means a dead socket the browser has not noticed.
function reconnect() {
  if (!socket) return;
  socket.onclose = null;
  socket.close();
  update({ connected: false });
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
  socket.send(JSON.stringify(msg));
  return true;
}
export const act = (
  a: Exclude<Action["a"], "skip" | "play" | "eight" | "suit" | "bridge">,
) => send({ t: "act", a });
if (state.name) connect();
