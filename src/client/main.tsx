import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Tooltip as T } from "radix-ui";
import { Toaster } from "sonner";
import {
  ChatsCircle,
  BookOpen,
  SignOut,
  ArrowCounterClockwise,
  PencilSimple,
  Plus,
} from "@phosphor-icons/react";
import type { View } from "../shared/protocol.ts";
import { Button, Dialog, Input, Tooltip, GamesLink, NextRound, useEnded } from "./ui/index.tsx";
import { Board, Avatar, Mini, ActionText } from "./board.tsx";
import { act, send, rename, useTable } from "./store.ts";
import { Chat, LastMove } from "./chat.tsx";

// The chat, and under it, in a bubble of its own, the last move.
function TableChat({ v }: { v: View }) {
  return (
    <>
      <Chat
        chat={v.chat}
        me={v.me}
        enabled={!!v.players.length}
        send={(text) => send({ t: "chat", text })}
      />
      {v.last && (
        <LastMove
          key={v.last.id + v.last.text}
          me={v.me}
          rows={[{ id: v.last.id, name: v.names[v.last.id], text: <ActionText text={v.last.text} /> }]}
        />
      )}
    </>
  );
}
function Name({ done }: { done: () => void }) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const name = String(new FormData(e.currentTarget).get("player")).trim();
        if (name) {
          rename(name);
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
        <h1>Бридж</h1>
        <p className="caption">2–4 игрока · проигрыш от 130</p>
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
      <h1>Бридж</h1>
      <p className="caption">2–4 игрока · проигрыш от 130</p>
      <div className="places">
        {Array.from({ length: 4 }, (_, i) => {
          const id = v.players[i]?.id;
          return (
            <div key={i}>
              {id ? (
                <>
                  <Avatar id={id} name={v.names[id]} />
                  <b>{v.names[id]}</b>
                  <small>
                    {!v.online.includes(id)
                      ? "Не в сети"
                      : v.me === id
                        ? "Это ты"
                        : "За столом"}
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
        {import.meta.env.DEV && seated && (
          <>
            {v.players.length < 4 && (
              <Button busy={busy === "addTest"} onClick={() => act("addTest")}>
                + Тестовый игрок
              </Button>
            )}
            {v.players.some((p) => p.id.startsWith("test-")) && (
              <Button onClick={() => act("removeTests")}>
                Убрать тестовых
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
function Rules() {
  return (
    <ol className="rules">
      <li>
        В колоде 36 карт. Всем по 5 карт. Пятая карта начинающего сразу ложится
        на стол. Можно докинуть карты того же достоинства или нажать «Пас».
        Если докинуть нечего, пас сработает автоматически. Шестёрку нужно
        покрыть. На валета закажи масть.
      </li>
      <li>Начинает игрок с наибольшим счётом, в первом раунде — случайный.</li>
      <li>
        Клади по масти или достоинству. Карты одного достоинства можно положить
        пачкой. Эффект определяет верхняя карта.
      </li>
      <li>
        Можно взять одну карту, даже если есть ход. Затем сыграй или нажми
        «Пас». Соперники увидят новый размер руки только после твоего решения.
      </li>
      <li>
        <b>6</b> — покрой сам по масти или шестёркой. Брать можно сколько
        угодно.
      </li>
      <li>
        <b>7</b> — следующий берёт по карте за каждую семёрку и ходит.
      </li>
      <li>
        <b>8</b> — две карты и пропуск. Пачку можно дать одному или разбить по
        игрокам, если соперников хватает.
      </li>
      <li>
        <b>Туз</b> — каждый туз пропускает следующего соперника по кругу. Тузов
        больше, чем соперников, — круг идёт дальше, сам сыгравший не
        пропускает.
      </li>
      <li>
        <b>Валет</b> ложится на любую карту. Закажи масть, если это не последняя
        карта.
      </li>
      <li>
        <b>Пиковая дама</b> <Mini c="QS" /> сверху — следующий берёт пять и ходит.
      </li>
      <li>
        <b>Бридж</b> — доложив четвёртую подряд карту одного достоинства, можешь
        сразу закрыть раунд. Семёрки, восьмёрки и <Mini c="QS" /> всё равно
        срабатывают: соперники берут карты до подсчёта. На четырёх шестёрках
        «Бридж» сказать нельзя — шестёрку всегда нужно покрыть.
      </li>
      <li>
        Туз — 15, король, дама и десятка — по 10, <Mini c="QS" /> — 50, валет —
        20, остальные — 0. Вышел валетами — минус 20 за каждого, при «Бридже» валетами минуса
        нет. Перевернул колоду — плюс 20.
      </li>
      <li>
        Ровно 125 обнуляет счёт. Кто набрал 130 или больше, проиграл партию.
        Побеждает меньший счёт, при равенстве — ничья.
      </li>
    </ol>
  );
}
function Results({
  v,
  seated,
  leave,
  busy,
}: {
  v: View;
  seated: boolean;
  leave: () => void;
  busy?: string;
}) {
  const over = v.phase === "over",
    r = v.result;
  const [seconds, setSeconds] = useState(Math.ceil(v.nextIn / 1000));
  useEffect(() => {
    if (!v.nextIn) return;
    const end = Date.now() + v.nextIn;
    const tick = setInterval(
      () => setSeconds(Math.max(0, Math.ceil((end - Date.now()) / 1000))),
      150,
    );
    return () => clearInterval(tick);
  }, [v.nextIn]);
  const standings = v.players.slice().sort((a, b) => a.score - b.score);
  return (
    <Dialog title={over ? "Партия окончена" : "Раунд " + v.round + " окончен"}>
      {over ? (
        <p className="verdict">
          {v.winners.length === 1
            ? "Победил " + v.names[v.winners[0]]
            : v.winners.length > 1
              ? "Ничья: " + v.winners.map((id) => v.names[id]).join(", ")
              : "Победителя нет"}
          {v.losers.length > 0 && (
            <small>
              {(v.losers.length === 1 ? "Проиграл " : "Проиграли ") +
                v.losers.map((id) => v.names[id]).join(", ")}
            </small>
          )}
        </p>
      ) : (
        r && (
          <p className="verdict">
            {v.names[r.winner]}{" "}
            {r.kind === "bridge" ? "сказал «Бридж!»" : "вышел первым"}
          </p>
        )
      )}
      {r && (
        <table className="res">
          <thead>
            <tr>
              <th>Игрок</th>
              <th>Карты<span> на руках</span></th>
              <th>Раунд</th>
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
                    <span className="minis">
                      {row.hand.map((c) => (
                        <Mini key={c} c={c} />
                      ))}
                    </span>
                  ) : (
                    "—"
                  )}
                </td>
                <td className={row.delta > 0 ? "up" : row.delta < 0 ? "down" : ""}>
                  {row.delta > 0 ? "+" : ""}
                  {row.delta}
                </td>
                <td>
                  <b>{row.score}</b>
                  {row.note && <small>{row.note}</small>}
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
              <li
                key={p.id}
                className={
                  v.winners.includes(p.id)
                    ? "won"
                    : v.losers.includes(p.id)
                      ? "lost"
                      : ""
                }
              >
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
        <NextRound
          seconds={seconds}
          next={seated ? () => act("next") : undefined}
          busy={busy === "next"}
          leave={seated ? leave : undefined}
        />
      )}
    </Dialog>
  );
}
function App() {
  const { view: v, connected, name, busy } = useTable();
  const ended = useEnded(v?.phase === "roundEnd" || v?.phase === "over");
  const [modal, open] = useState("");
  const close = () => open("");
  const seated = !!v?.players.some((p) => p.id === v.me && !p.left);
  const playing = v?.phase === "playing";
  // After the deal the table stays on screen, the results open over it.
  const atTable = !!v && v.phase !== "lobby";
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
          <a className="logo" href="/bridge">
            Бридж
          </a>
        </div>
        {v && v.phase !== "lobby" && (
          <span className="round">Раунд {v.round}</span>
        )}
        <nav>
          {name && (
            <span
              role="status"
              className={"dot " + (connected ? "live" : "")}
              aria-label={connected ? "В сети" : "Переподключаемся…"}
            />
          )}
          {name && (
            <Tooltip text="Изменить имя">
              <Button aria-label="Изменить имя" onClick={() => open("name")}>
                <span>{name}</span>
                <PencilSimple />
              </Button>
            </Tooltip>
          )}
          {v && (
            <Button
              className="chatbtn"
              aria-label="Чат"
              onClick={() => open("chat")}
            >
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
              <Button
                aria-label="Выйти из партии"
                onClick={() => open("leave")}
              >
                <SignOut />
              </Button>
            </Tooltip>
          )}
        </nav>
      </header>
      <main className={atTable ? "playing" : ""}>
        <div className="felt" aria-hidden />
        {!name ? (
          <div className="panel welcome">
            <h1>Бридж</h1>
            <p className="caption">Карточный клуб · 2–4 игрока</p>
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
              <Board
                connected={connected}
                finish={() => open("finish")}
                key={v.round + "-" + v.actor}
                v={v}
              />
            )}
            {v && ended && (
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
          title={modal === "reset" ? "Сбросить стол?" : modal === "finish" ? "Завершить партию?" : "Выйти из партии?"}
          close={close}
        >
          <p>
            {modal === "reset"
              ? "Партия и чат исчезнут для всех."
              : modal === "finish" ? "Все соперники не в сети. Завершить партию, не дожидаясь их возвращения?"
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
