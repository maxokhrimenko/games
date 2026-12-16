import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import type { Action, Message, View } from "../shared/protocol.ts";

const pid = localStorage.pid ?? (localStorage.pid = crypto.randomUUID());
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
  socket.onopen = () => send({ t: "hello", pid, name: state.name });
  socket.onmessage = (event) => {
    const msg: View | { t: "error"; msg: string } = JSON.parse(event.data);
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
