import * as E from "../shared/engine.ts";
import type { Action, View } from "../shared/protocol.ts";
export class Table {
  game = E.createLobby();
  chat: View["chat"] = [];
  names: View["names"] = {};
  nextAt = 0;
  // Public values from before this turn's first private draw, also used on reconnect.
  private beforeDraw?: {
    id: string;
    count: number;
    deck: number;
    score: number;
    pile: string[];
    last: View["last"];
  };
  private away = new Map<string, { timer: NodeJS.Timeout; until: number }>();

  nextRound() {
    E.nextRound(this.game);
  }
  reconnect(id: string) {
    clearTimeout(this.away.get(id)?.timer);
    this.away.delete(id);
  }

  disconnect(id: string, broadcast: () => void) {
    if (!this.seated(id)) return;
    const timeout = 300_000;
    const timer = setTimeout(() => {
      // Keep the final standings intact while anyone still has a seat.
      if (this.game.phase === "over") {
        this.away.get(id)!.until = 0;
        if (
          this.game.players.every(
            (p) =>
              p.left ||
              p.id.startsWith("test-") ||
              this.away.get(p.id)?.until === 0,
          )
        )
          this.reset();
      } else {
        this.leave(id);
      }
      broadcast();
    }, timeout);
    this.away.set(id, { timer, until: Date.now() + timeout });
  }

  private leave(id: string) {
    this.reconnect(id);
    const returned = this.game.hands[id]?.length ?? 0;
    E.leave(this.game, id);
    if (this.beforeDraw) {
      if (this.game.turn !== this.beforeDraw.id) this.beforeDraw = undefined;
      else {
        this.beforeDraw.deck += returned;
        this.beforeDraw.last = this.game.last;
      }
    }
    if (this.game.players.every((p) => p.left || p.id.startsWith("test-")))
      this.reset();
  }
  reset(game = E.createLobby()) {
    this.game = game;
    this.beforeDraw = undefined;
    this.chat = [];
    for (const id of this.away.keys()) this.reconnect(id);
  }
  seated(id: string) {
    return this.game.players.some((p) => p.id === id && !p.left);
  }
  actor(id: string) {
    const { turn } = this.game;
    return turn?.startsWith("test-") && this.seated(id) ? turn : id;
  }
  view(me: string, online: string[]): Omit<View, "ack"> {
    const { deck, hands, pending, ...board } = this.game;
    const actor = this.actor(me);
    const counts = Object.fromEntries(
      Object.entries(hands).map(([id, h]) => [id, h.length]),
    );
    const mask = this.beforeDraw?.id === actor ? undefined : this.beforeDraw;
    if (mask) {
      counts[mask.id] = mask.count;
      board.last = mask.last;
      board.pile = mask.pile;
      board.drawn = board.stuck = false;
      board.players = board.players.map((p) =>
        p.id === mask.id ? { ...p, score: mask.score } : p,
      );
    }
    return {
      ...board,
      t: "view",
      me,
      actor,
      hand: hands[actor] ?? [],
      counts,
      deck: mask?.deck ?? deck.length,
      online,
      names: Object.fromEntries(
        board.players.map(({ id }) => [id, this.names[id]]),
      ),
      chat: this.chat,
      disconnectIn: Object.fromEntries(
        [...this.away].map(([id, { until }]) => [
          id,
          Math.max(0, until - Date.now()),
        ]),
      ),
      nextIn: Math.max(0, this.nextAt - Date.now()),
      eights: board.choice === "eight" ? pending!.group.length : 0,
    };
  }
  act(me: string, msg: Action) {
    const g = this.game;
    const id = this.actor(me);
    if (msg.a === "join") return E.join(g, me);
    if (msg.a === "newGame") {
      if (g.phase !== "over") throw Error("Партия ещё идёт");
      const lobby = E.newGame(g, new Set(this.away.keys()));
      if (lobby.players.length < 4) E.join(lobby, me);
      this.reset(lobby);
      return;
    }
    if (!this.seated(me)) throw Error("Сначала сядь за стол");
    switch (msg.a) {
      case "unjoin":
        return E.unjoin(g, me);
      case "start":
        return E.startGame(g);
      case "draw": {
        const before = this.beforeDraw ?? {
          id,
          count: g.hands[id]?.length ?? 0,
          deck: g.deck.length,
          score: g.players.find((p) => p.id === id)!.score,
          pile: g.pile,
          last: g.last,
        };
        // A forced run under a six takes one request regardless of its length.
        do {
          E.draw(g, id);
        } while (g.cover && !g.hands[id].some((c) => E.matches(g, c)));
        this.beforeDraw = g.turn === id ? before : undefined;
        return this.beforeDraw?.id;
      }
      case "play":
      case "pass":
        if (msg.a === "play") E.play(g, id, msg.cards);
        else E.pass(g, id);
        this.beforeDraw = undefined;
        return;
      case "suit":
        return E.chooseSuit(g, id, msg.s);
      case "eight":
        return E.chooseEight(g, id, msg.mode);
      case "bridge":
        return E.bridgeDecision(g, id, msg.call);
      case "leave":
        return this.leave(me);
      case "finish": {
        const others = g.players.filter((p) => !p.left && p.id !== me);
        if (g.phase !== "playing" || others.some((p) => !this.away.has(p.id)))
          throw Error("Соперник вернулся или партия уже завершена");
        for (const p of others) this.reconnect(p.id);
        E.finishAlone(g, me);
        this.beforeDraw = undefined;
        return;
      }
      case "reset":
        this.reset();
        return;
      case "addTest":
      case "removeTests": {
        if (process.env.BRIDGE_DEV !== "1") throw Error("Недоступно");
        if (msg.a === "removeTests") {
          for (const p of g.players)
            if (p.id.startsWith("test-")) E.unjoin(g, p.id);
        } else {
          let n = 1;
          while (this.seated("test-" + n)) n++;
          E.join(g, "test-" + n);
          this.names["test-" + n] = "Тест " + n;
        }
      }
    }
  }
}
