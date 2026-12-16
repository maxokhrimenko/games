import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Tooltip as T } from "radix-ui";
import { Toaster } from "sonner";
import {
  ArrowCounterClockwise,
  BookOpen,
  ChatsCircle,
  PencilSimple,
  Plus,
  SignOut,
} from "@phosphor-icons/react";
import * as D from "../../shared/domino.ts";
import type { DominoView as View } from "../../shared/protocol.ts";
import { Button, Dialog, Input, Tooltip, GamesLink } from "../ui/index.tsx";
import { Avatar, plural } from "../board.tsx";
import { Chat } from "../chat.tsx";
import { Offline } from "../Offline.tsx";
import { Bone } from "./Bone.tsx";
import { bounds, layout, tileKey } from "./layout.ts";
import { act, play, rename, send, useTable } from "./store.ts";

const name = (v: View, id: string) => (id === v.me ? "Ты" : v.names[id]);
const label = (t: string) => t.replace("-", ":");

function TableChat({ v }: { v: View }) {
  return (
    <>
      <Chat
        chat={v.chat}
        me={v.me}
        enabled={!!v.players.length}
        send={(text) => send({ t: "chat", text })}
      />
      {v.last && <Last v={v} key={v.last.id + v.last.tile + v.round} />}
    </>
  );
}
// The last move and what happened after it: draws from the bank, skipped turns.
function Last({ v }: { v: View }) {
  const last = v.last!;
  return (
    <div className="last">
      <p>
        <b>{v.names[last.id]}</b> {last.text}
        {last.points > 0 && <b className="gain"> +{last.points}</b>}
      </p>
      {last.after.map((n, i) => (
        <p key={i}>
          <b>{v.names[n.id]}</b> {n.text}
        </p>
      ))}
    </div>
  );
}
function Name({ done }: { done: () => void }) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const value = String(new FormData(e.currentTarget).get("player")).trim();
        if (value) {
          rename(value);
          done();
        }
      }}
    >
      <Input
        autoFocus
        required
        name="player"
        placeholder="Твоё имя"
        aria-label="Твоё имя"
        maxLength={24}
        defaultValue={localStorage.name ?? ""}
      />
      <Button tone="gold">{localStorage.name ? "Сохранить" : "Войти"}</Button>
    </form>
  );
}
function Lobby({ v, seated, busy }: { v?: View; seated: boolean; busy?: string }) {
  if (!v)
    return (
      <div className="lobby panel skeleton" role="status" aria-label="Подключаемся к столу">
        <h1>Домино</h1>
        <p className="caption">2–4 игрока · до {D.WIN} очков</p>
        <div className="places">
          {[0, 1, 2, 3].map((i) => (
            <div key={i}>
              <i className="seat" />
              <i className="line short" />
            </div>
          ))}
        </div>
        <i className="line button" />
      </div>
    );
  return (
    <div className="lobby panel">
      <h1>Домино</h1>
      <p className="caption">2–4 игрока · до {D.WIN} очков</p>
      <div className="places">
        {[0, 1, 2, 3].map((i) => {
          const id = v.players[i]?.id;
          return (
            <div key={i}>
              {id ? (
                <>
                  <Avatar id={id} name={v.names[id]} />
                  <b>{v.names[id]}</b>
                  <small>
                    {!v.online.includes(id) ? "Не в сети" : v.me === id ? "Это ты" : "За столом"}
                  </small>
                </>
              ) : (
                <>
                  <span className="avatar empty">
                    <Plus />
                  </span>
                  <small>Свободно</small>
                </>
              )}
            </div>
          );
        })}
      </div>
      <div className="flex gap-3 flex-wrap justify-center">
        {seated ? (
          <>
            <Button
              tone="gold"
              disabled={v.players.length < 2}
              busy={busy === "start"}
              onClick={() => act("start")}
            >
              {v.players.length < 2 ? "Ждём второго игрока" : "Начать игру"}
            </Button>
            <Button busy={busy === "unjoin"} onClick={() => act("unjoin")}>
              Встать
            </Button>
          </>
        ) : v.players.length < 4 ? (
          <Button tone="gold" busy={busy === "join"} onClick={() => act("join")}>
            Сесть за стол
          </Button>
        ) : (
          <p>Все места заняты</p>
        )}
        {import.meta.env.DEV && seated && v.players.length < 4 && (
          <Button busy={busy === "addTest"} onClick={() => act("addTest")}>
            + Тестовый игрок
          </Button>
        )}
      </div>
    </div>
  );
}
// Players in turn order starting after me, so the table reads clockwise.
function around(v: View) {
  const seats = v.players.filter((p) => !p.left);
  const at = seats.findIndex((p) => p.id === v.actor);
  return at < 0 ? seats : [...seats.slice(at + 1), ...seats.slice(0, at)];
}
function Seat({ v, id }: { v: View; id: string }) {
  const p = v.players.find((q) => q.id === id)!;
  const away = v.disconnectIn[id];
  const n = v.counts[id] ?? 0;
  return (
    <div className={"dseat" + (v.turn === id ? " turn" : "")}>
      <Avatar id={id} name={v.names[id]} />
      <div>
        <b>{v.names[id]}</b>
        <small>
          {away !== undefined ? <Offline remaining={away} /> : n + " " + plural(n, "кость", "кости", "костей")}
        </small>
      </div>
      <span className="score">{p.score}</span>
    </div>
  );
}
// The table and our hand as they would be with a tile put down.
function after(v: View, m: { tile: string; arm: D.Arm }): View {
  const g = { ...structuredClone(v), hands: { [v.actor]: [...v.hand] } };
  D.place(g, v.actor, m.tile, m.arm);
  const { hands, ...rest } = g;
  return { ...rest, hand: hands[v.actor] };
}
// Pixel size of an element, kept up to date.
function useSize<E extends HTMLElement>() {
  const ref = useRef<E>(null);
  const [size, setSize] = useState({ w: 800, h: 500 });
  useLayoutEffect(() => {
    const el = ref.current!;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, size] as const;
}
function Board({ v, connected, finish }: { v: View; connected: boolean; finish: () => void }) {
  const [felt, size] = useSize<HTMLDivElement>();
  const [picked, setPicked] = useState<string | null>(null);
  // A first double waiting on the table while a second one may follow in the same move.
  const [pending, setPending] = useState<{ tile: string; arm: D.Arm } | null>(null);
  // Once the move is sent the double is in the view itself, not in our hand any more.
  const b = useMemo(() => (pending && v.hand.includes(pending.tile) ? after(v, pending) : v), [v, pending]);
  const myTurn = v.phase === "playing" && v.turn === v.actor;
  const mine = connected && myTurn;
  // The "+N" of the move that was already on the table when the board opened is not news.
  const lastKey = v.last ? v.last.id + v.last.tile + v.round : "";
  const openedWith = useRef(lastKey);
  // Only the table's rough shape decides where lines turn, so a small resize never re-flows the tiles.
  const ratio = size.w / size.h;
  const aspect = ratio > 1.4 ? 2 : ratio < 0.75 ? 0.5 : 1;
  const { placed, targets } = useMemo(() => layout(b, aspect), [b.line, b.up, b.down, b.spinner, b.origin, aspect]);
  const box = bounds(placed, targets);
  // Fit the layout into the felt; a short line keeps a comfortable tile size.
  const pad = 1.2;
  const unit = Math.min(
    44,
    size.w / Math.max(12, box.x1 - box.x0 + 2 * pad),
    size.h / Math.max(7, box.y1 - box.y0 + 2 * pad),
  );
  const cx = (box.x0 + box.x1) / 2,
    cy = (box.y0 + box.y1) / 2;
  // left/top and rotate, not transform: a tile's own scale (the gap, the landing) must not scale where it stands.
  const at = (x: number, y: number, angle: number) => ({
    "--u": unit + "px",
    left: size.w / 2 + (x - cx) * unit - unit / 2,
    top: size.h / 2 + (y - cy) * unit - unit,
    rotate: angle - 90 + "deg",
  });
  const arms = picked && mine ? D.fits(b, picked) : [];
  useEffect(() => {
    setPicked(null);
    setPending(null);
  }, [v.turn, v.line.length, v.up.length, v.down.length]);
  // Can this tile go down now? With a double waiting, only a second double can.
  const usable = (t: string) => mine && (!pending || D.isDouble(t)) && D.fits(b, t).length > 0;
  const put = (t: string, arm: D.Arm) => {
    setPicked(null);
    setPending(null);
    if (pending) return play(pending.tile, pending.arm, { tile: t, arm });
    if (D.isDouble(t)) {
      const next = after(v, { tile: t, arm });
      if (next.hand.some((d) => D.isDouble(d) && D.fits(next, d).length)) return setPending({ tile: t, arm });
    }
    play(t, arm);
  };
  const choose = (t: string) => {
    const fit = D.fits(b, t);
    if (fit.length === 1) put(t, fit[0]);
    else setPicked(picked === t ? null : t);
  };
  const others = around(v).filter((p) => p.id !== v.actor);
  const allAway = others.length > 0 && others.every((p) => v.disconnectIn[p.id] !== undefined);
  const me = v.players.find((p) => p.id === v.actor);
  return (
    <>
      <div className="dseats">
        {others.map((p) => (
          <Seat key={p.id} v={v} id={p.id} />
        ))}
      </div>
      <div className="dfelt" ref={felt}>
        {/* One layer, one shadow: lit from the same side whatever way a tile is turned. */}
        <div className="tiles">
        {/* A fixed order, so a tile put on the left does not make React move (and re-animate) the others. */}
        {placed
          .slice()
          .sort((a, b) => (a.key < b.key ? -1 : 1))
          .map((p) => (
          <Bone
            key={p.key}
            a={p.a}
            b={p.b}
            className={"laid" + (pending && p.key === tileKey(pending.tile) ? " draft" : "")}
            style={at(p.x, p.y, p.angle)}
          />
        ))}
        </div>
        {targets
          .filter((t) => arms.includes(t.arm) && t.double === D.isDouble(picked!))
          .map((t) => (
            <button
              key={t.arm}
              className="slot"
              aria-label={"Поставить сюда"}
              style={at(t.x, t.y, t.angle)}
              onClick={() => put(picked!, t.arm)}
            />
          ))}
        {v.last && v.last.points > 0 && lastKey !== openedWith.current && (
          <span key={lastKey} className="points">
            +{v.last.points}
          </span>
        )}
        <span className="bankchip" title="Банк">
          <span className="stack" aria-hidden />
          {v.bank ? "Банк: " + v.bank : "Банк пуст"}
        </span>
      </div>
      <div className="dstatus">
        {myTurn ? (
          <span className="status mine">
            <span className="tag">Твой ход</span>
            <span className="say">
              {!v.line.length
                ? "Ставь любую кость"
                : picked
                  ? "Куда ставим " + label(picked) + "?"
                  : pending
                    ? "Можно второй дубль"
                    : "Выбери кость"}
            </span>
          </span>
        ) : v.turn ? (
          <span className="status">
            <span className="say">
              <span className="dot live" /> Ходит {v.names[v.turn]}
            </span>
          </span>
        ) : null}
        {pending && mine && (
          <>
            <Button
              tone="gold"
              onClick={() => {
                setPending(null);
                play(pending.tile, pending.arm);
              }}
            >
              Готово
            </Button>
            <Button onClick={() => setPending(null)}>Отмена</Button>
          </>
        )}
        {allAway && (
          <Button tone="pink" onClick={finish}>
            Завершить партию
          </Button>
        )}
      </div>
      <div className="tray">
        {me && (
          <span className="mine-score">
            <b>{me.score}</b>
            <small>из {D.WIN}</small>
          </span>
        )}
        <div className="rack">
          {b.hand.map((t) => {
            const [a, b] = D.halves(t);
            const ok = usable(t);
            return (
              <button
                key={v.round + "-" + tileKey(t)}
                className={"pick" + (picked === t ? " picked" : "") + (mine && !ok ? " dim" : "")}
                disabled={!ok}
                aria-label={"Кость " + label(t)}
                onClick={() => choose(t)}
              >
                <Bone a={a} b={b} />
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
function Results({ v, seated, leave, busy }: { v: View; seated: boolean; leave: () => void; busy?: string }) {
  const r = v.result;
  const over = v.phase === "over";
  const [seconds, setSeconds] = useState(Math.ceil(v.nextIn / 1000));
  useEffect(() => {
    if (!v.nextIn) return;
    const end = Date.now() + v.nextIn;
    const timer = setInterval(() => setSeconds(Math.max(0, Math.ceil((end - Date.now()) / 1000))), 250);
    return () => clearInterval(timer);
  }, [v.nextIn]);
  const standings = [...v.players].sort((p, q) => q.score - p.score);
  return (
    <Dialog title={over ? "Партия окончена" : "Раунд " + v.round + " окончен"}>
      <p className="verdict">
        {over
          ? (v.winners.length > 1 ? "Победили " : "Победил ") + v.winners.map((id) => name(v, id)).join(", ")
          : r?.winner
            ? name(v, r.winner) + " — без костей на руках"
            : "Рыба: ходить больше некому"}
      </p>
      {r && (
        <table className="res">
          <thead>
            <tr>
              <th>Игрок</th>
              <th>Кости на руках</th>
              <th>Штраф</th>
              <th>Всего</th>
            </tr>
          </thead>
          <tbody>
            {r.rows.map((row) => (
              <tr key={row.id}>
                <td>
                  <span className="who">
                    <Avatar id={row.id} name={v.names[row.id]} />
                    {v.names[row.id]}
                  </span>
                </td>
                <td>
                  {row.hand.length ? (
                    <span className="minibones">
                      {row.hand.map((t) => (
                        <Bone key={t} a={D.halves(t)[0]} b={D.halves(t)[1]} />
                      ))}
                    </span>
                  ) : (
                    "—"
                  )}
                </td>
                <td className={row.penalty ? "fine" : ""}>{row.penalty ? "−" + row.penalty : "0"}</td>
                <td>
                  <b>{row.score}</b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {over ? (
        <>
          <ol className="standings">
            {standings.map((p) => (
              <li key={p.id} className={v.winners.includes(p.id) ? "won" : ""}>
                <Avatar id={p.id} name={v.names[p.id]} />
                <span>
                  {v.names[p.id]}
                  {p.left && <small>вышел</small>}
                </span>
                <b>{p.score}</b>
              </li>
            ))}
          </ol>
          <div className="foot">
            <Button tone="gold" busy={busy === "newGame"} onClick={() => act("newGame")}>
              Новая партия
            </Button>
          </div>
        </>
      ) : (
        <div className="foot">
          <span className="countdown">
            Следующий раунд через <b>{seconds}</b>
          </span>
          {seated && <Button onClick={leave}>Выйти из партии</Button>}
        </div>
      )}
    </Dialog>
  );
}
function Rules() {
  return (
    <ol className="rules">
      <li>В наборе 28 костей. Каждому по 7, остальное — банк.</li>
      <li>
        Первый раунд открывает тот, у кого наименьший дубль: он ставится сам. Следующие раунды
        начинает тот, кто первым избавился от костей, любой костью. Пусто-пусто первым ходом
        ставить нельзя.
      </li>
      <li>Кость ставится к концу с тем же числом. Ходить нечем — берёшь из банка, пока не найдётся подходящая; банк пуст — ход переходит дальше.</li>
      <li>
        Вместо одной кости можно за один ход поставить два дубля на два разных конца. Очки
        считаются один раз — после обоих.
      </li>
      <li>
        После хода считается сумма открытых концов. Если она кратна 5, она идёт тебе в очки.
        Дубль на конце считается обеими половинами.
      </li>
      <li>
        Первый дубль, закрытый с двух сторон, открывает ещё две стороны — вверх и вниз. Сам он в
        сумму больше не входит, считаются только приставленные к нему кости.
      </li>
      <li>
        Раунд кончается, когда у кого-то не осталось костей или никто не может походить («рыба»).
        У остальных кости на руках округляются до кратного 5 и вычитаются из счёта; пусто-пусто
        стоит 25.
      </li>
      <li>Партия заканчивается после раунда, в котором кто-то набрал {D.WIN}: побеждают все, у кого {D.WIN} и больше.</li>
    </ol>
  );
}
function App() {
  const { view: v, connected, name: me, busy } = useTable();
  const [modal, open] = useState("");
  const close = () => open("");
  const seated = !!v?.players.some((p) => p.id === v.me && !p.left);
  const playing = v?.phase === "playing";
  const confirm = modal === "reset" || modal === "leave" || modal === "finish" ? modal : null;
  useEffect(() => {
    if (v?.phase === "lobby" || v?.phase === "over") open("");
  }, [v?.phase]);
  return (
    <T.Provider>
      <Toaster position="top-center" theme="dark" />
      <header>
        <div className="brand">
          <GamesLink />
          <a className="logo" href="/domino">
            Домино
          </a>
        </div>
        {v && v.phase !== "lobby" && <span className="round">Раунд {v.round}</span>}
        <nav>
          {me && (
            <span
              role="status"
              className={"dot " + (connected ? "live" : "")}
              aria-label={connected ? "В сети" : "Переподключаемся…"}
            />
          )}
          {me && (
            <Tooltip text="Изменить имя">
              <Button aria-label="Изменить имя" onClick={() => open("name")}>
                <span>{me}</span>
                <PencilSimple />
              </Button>
            </Tooltip>
          )}
          {v && (
            <Button className="chatbtn" aria-label="Чат" onClick={() => open("chat")}>
              <ChatsCircle />
            </Button>
          )}
          <Button aria-label="Правила" onClick={() => open("rules")}>
            <BookOpen />
            <span>Правила</span>
          </Button>
          {seated && (
            <Tooltip text="Сбросить стол">
              <Button aria-label="Сбросить стол" onClick={() => open("reset")}>
                <ArrowCounterClockwise />
              </Button>
            </Tooltip>
          )}
          {playing && seated && (
            <Tooltip text="Выйти из партии">
              <Button aria-label="Выйти из партии" onClick={() => open("leave")}>
                <SignOut />
              </Button>
            </Tooltip>
          )}
        </nav>
      </header>
      <main className={v && v.phase !== "lobby" ? "dom playing" : ""}>
        {!(v && v.phase !== "lobby") && <div className="felt square" aria-hidden />}
        {!me ? (
          <div className="panel welcome">
            <h1>Домино</h1>
            <p className="caption">Кости · 2–4 игрока</p>
            <Name done={close} />
          </div>
        ) : (
          <>
            {/* The same elements before and after the table arrives, so the entrance plays once. */}
            <aside className={v ? "panel" : "panel skeleton"} aria-hidden={!v || undefined}>
              {v ? (
                <TableChat v={v} />
              ) : (
                <>
                  <i className="line short" />
                  <i className="line" />
                  <i className="line" />
                </>
              )}
            </aside>
            {!v || v.phase === "lobby" ? (
              <Lobby v={v} seated={seated} busy={busy} />
            ) : (
              <section className="dtable">
                <Board v={v} connected={connected} finish={() => open("finish")} />
              </section>
            )}
            {v && (v.phase === "roundEnd" || v.phase === "over") && (
              <Results v={v} seated={seated} leave={() => open("leave")} busy={busy} />
            )}
          </>
        )}
      </main>
      {modal === "chat" && v && (
        <Dialog title="Сообщения" sheet close={close}>
          <TableChat v={v} />
        </Dialog>
      )}
      {modal === "rules" && (
        <Dialog title="Как играть" close={close}>
          <Rules />
        </Dialog>
      )}
      {modal === "name" && (
        <Dialog title="Изменить имя" close={close}>
          <Name done={close} />
        </Dialog>
      )}
      {confirm && (
        <Dialog
          title={
            modal === "reset" ? "Сбросить стол?" : modal === "finish" ? "Завершить партию?" : "Выйти из партии?"
          }
          close={close}
        >
          <p>
            {modal === "reset"
              ? "Партия и чат исчезнут для всех."
              : modal === "finish"
                ? "Все соперники не в сети. Завершить партию, не дожидаясь их возвращения?"
                : "Вернуться можно будет только в следующей партии."}
          </p>
          <div className="foot">
            <Button onClick={close}>Отмена</Button>
            <Button
              tone="pink"
              onClick={() => {
                act(confirm);
                close();
              }}
            >
              Подтвердить
            </Button>
          </div>
        </Dialog>
      )}
    </T.Provider>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
