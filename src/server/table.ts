import * as E from "../shared/engine.ts";
import type { Action, View } from "../shared/protocol.ts";
export class Table {
  game = E.createLobby();
  chat: View["chat"] = [];
  names: View["names"] = {};
  offline = new Map<string, number>();
  nextAt = 0;
  seated(id: string) {
    return this.game.players.some((p) => p.id === id && !p.left);
  }
  actor(id: string) {
    const { turn } = this.game;
    return turn?.startsWith("test-") && this.seated(id) ? turn : id;
  }
  get canSkip() {
    const since = this.offline.get(this.game.turn!);
    return since !== undefined && Date.now() - since >= 60000;
  }
  view(me: string, online: string[]): View {
    const { deck, hands, pending, ...board } = this.game;
    const actor = this.actor(me);
    return {
      ...board,
      t: "view",
      me,
      actor,
      hand: hands[actor] ?? [],
      counts: Object.fromEntries(
        Object.entries(hands).map(([id, h]) => [id, h.length]),
      ),
      deck: deck.length,
      online,
      names: Object.fromEntries(
        board.players.map(({ id }) => [id, this.names[id]]),
      ),
      chat: this.chat,
      canSkip: this.canSkip,
      nextIn: Math.max(0, this.nextAt - Date.now()),
    };
  }
  act(me: string, msg: Action) {
    const g = this.game;
    const id = this.actor(me);
    if (msg.a === "join") return E.join(g, me);
    if (!this.seated(me)) throw Error("Сначала сядь за стол");
    switch (msg.a) {
      case "unjoin":
        return E.unjoin(g, me);
      case "start":
        return E.startGame(g);
      case "play":
        return E.play(g, id, msg.cards);
      case "draw":
        return E.draw(g, id);
      case "pass":
        return E.pass(g, id);
      case "suit":
        return E.chooseSuit(g, id, msg.s);
      case "eight":
        return E.chooseEight(g, id, msg.mode);
      case "bridge":
        return E.bridgeDecision(g, id, msg.call);
      case "leave":
        return E.leave(g, me);
      case "skip":
        if (!this.canSkip) throw Error("Пока нельзя пропустить ход");
        return E.skipTurn(g);
      case "newGame":
        if (g.phase !== "over") throw Error("Партия ещё идёт");
        this.game = E.newGame(g);
        this.chat = [];
        return;
      case "reset":
        this.game = E.createLobby();
        this.chat = [];
        this.offline.clear();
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
