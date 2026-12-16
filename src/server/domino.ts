import * as D from "../shared/domino.ts";
import type { DominoAction, DominoView } from "../shared/protocol.ts";

// The domino table: seats, offline timers and the per-player view of one game in memory.
export class DominoTable {
  game = D.createLobby();
  chat: DominoView["chat"] = [];
  names: DominoView["names"] = {};
  nextAt = 0;
  private away = new Map<string, { timer: NodeJS.Timeout; until: number }>();

  nextRound() {
    D.nextRound(this.game);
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
            (p) => p.left || p.id.startsWith("test-") || this.away.get(p.id)?.until === 0,
          )
        )
          this.reset();
      } else this.leave(id);
      broadcast();
    }, timeout);
    this.away.set(id, { timer, until: Date.now() + timeout });
  }
  private leave(id: string) {
    this.reconnect(id);
    D.leave(this.game, id);
    if (this.game.players.every((p) => p.left || p.id.startsWith("test-"))) this.reset();
  }
  reset(game = D.createLobby()) {
    this.game = game;
    this.chat = [];
    for (const id of this.away.keys()) this.reconnect(id);
  }
  seated(id: string) {
    return this.game.players.some((p) => p.id === id && !p.left);
  }
  // In development a seated player moves for the test players on their turn.
  actor(id: string) {
    const { turn } = this.game;
    return turn?.startsWith("test-") && this.seated(id) ? turn : id;
  }
  view(me: string, online: string[]): Omit<DominoView, "ack"> {
    const { hands, bank, ...board } = this.game;
    const actor = this.actor(me);
    return {
      ...board,
      t: "view",
      me,
      actor,
      hand: hands[actor] ?? [],
      counts: Object.fromEntries(Object.entries(hands).map(([id, h]) => [id, h.length])),
      bank: bank.length,
      online,
      names: Object.fromEntries(board.players.map(({ id }) => [id, this.names[id]])),
      chat: this.chat,
      disconnectIn: Object.fromEntries(
        [...this.away].map(([id, { until }]) => [id, Math.max(0, until - Date.now())]),
      ),
      nextIn: Math.max(0, this.nextAt - Date.now()),
    };
  }
  act(me: string, msg: DominoAction) {
    const g = this.game;
    if (msg.a === "join") return D.join(g, me);
    if (msg.a === "newGame") {
      if (g.phase !== "over") throw Error("Партия ещё идёт");
      const lobby = D.newGame(g, new Set(this.away.keys()));
      if (lobby.players.length < 4) D.join(lobby, me);
      this.reset(lobby);
      return;
    }
    if (!this.seated(me)) throw Error("Сначала сядь за стол");
    switch (msg.a) {
      case "unjoin":
        return D.unjoin(g, me);
      case "start":
        return D.startGame(g);
      case "play":
        return D.play(g, this.actor(me), msg.tile, msg.arm, msg.then);
      case "leave":
        return this.leave(me);
      case "finish": {
        const others = g.players.filter((p) => !p.left && p.id !== me);
        if (g.phase !== "playing" || others.some((p) => !this.away.has(p.id)))
          throw Error("Соперник вернулся или партия уже завершена");
        for (const p of others) this.reconnect(p.id);
        return D.finishAlone(g, me);
      }
      case "reset":
        return this.reset();
      case "addTest": {
        if (process.env.BRIDGE_DEV !== "1") throw Error("Недоступно");
        let n = 1;
        while (this.seated("test-" + n)) n++;
        D.join(g, "test-" + n);
        this.names["test-" + n] = "Тест " + n;
      }
    }
  }
}
