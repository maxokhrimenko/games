import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import * as E from "../shared/engine.ts";
import type { Action, Message, View } from "../shared/protocol.ts";

const uuid = () =>
  "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
    (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16),
  );
const pid = localStorage.pid ?? (localStorage.pid = uuid());
let heard = Date.now();
// server = the server's own view; view = that view with our not yet confirmed actions applied.
let state: {
  view?: View;
  server?: View;
  connected: boolean;
  name: string;
  // The lobby action sent and not yet answered: its button shows a spinner.
  busy?: string;
} = {
  connected: false,
  name: localStorage.name || "",
};
let socket: WebSocket;
let seq = 0;
let unconfirmed: Action[] = [];
const replay = (server?: View) =>
  unconfirmed.reduce((v, msg) => v && (predict(v, msg) ?? v), server);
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
      "/bridge/ws",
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
    msg = { ...msg, seq: ++seq };
    unconfirmed.push(msg);
    update({ view: predict(state.view, msg) ?? state.view });
  }
  socket.send(JSON.stringify(msg));
  return true;
}
// Run our own move through the same rules engine the server uses, so the table answers at once.
// Hidden cards (other hands, the deck, what we draw) are "?" until the server's view arrives.
function predict(v: View, msg: Action): View | undefined {
  if (msg.a === "draw")
    return {
      ...v,
      hand: [...v.hand, "?"],
      deck: Math.max(0, v.deck - 1),
      counts: { ...v.counts, [v.actor]: v.hand.length + 1 },
      drawn: true,
    };
  const hide = (n: number) => Array<string>(n).fill("?");
  const { t, me, actor, hand, counts, deck, online, names, chat, disconnectIn, nextIn, eights, ack, ...board } = v;
  const g: E.Game = {
    ...structuredClone(board),
    hands: Object.fromEntries(
      Object.entries(counts).map(([id, n]) => [id, id === actor ? [...hand] : hide(n)]),
    ),
    deck: hide(deck),
    pending:
      v.choice === "eight"
        ? { group: v.pile.slice(-eights) }
        : v.choice === "jack"
          ? { group: v.pile.slice(-1) }
          : null,
  };
  try {
    if (msg.a === "play") E.play(g, actor, msg.cards, () => 0);
    else if (msg.a === "pass") E.pass(g, actor, () => 0);
    else if (msg.a === "suit") E.chooseSuit(g, actor, msg.s, () => 0);
    else if (msg.a === "eight") E.chooseEight(g, actor, msg.mode, () => 0);
    else if (msg.a === "bridge" && !msg.call) return { ...v, bridge: false };
    else return;
  } catch {
    return;
  }
  if (g.phase !== "playing") return;
  const { hands, deck: rest, pending, ...next } = g;
  return {
    ...v,
    ...next,
    hand: hands[actor],
    counts: Object.fromEntries(Object.entries(hands).map(([id, h]) => [id, h.length])),
    deck: rest.length,
    eights: next.choice === "eight" ? pending!.group.length : 0,
  };
}
export const act = (
  a: Exclude<Action["a"], "play" | "eight" | "suit" | "bridge">,
) => {
  if (send({ t: "act", a }) && state.view?.phase !== "playing") update({ busy: a });
};
if (state.name) connect();
