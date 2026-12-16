import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import {
  canAct,
  cardName,
  face,
  matches,
  orderGroup,
  rank,
  suit,
  suits,
  symbols,
} from "../shared/engine.ts";
import type { View } from "../shared/protocol.ts";
import { Button, Dialog } from "./ui/index.tsx";
import { act, send } from "./store.ts";
import { Pip } from "./Pip.tsx";
const names = { H: "Червы", D: "Бубны", C: "Трефы", S: "Пики" };
export function plural(n: number, one: string, few: string, many: string) {
  const num = Math.abs(n) % 100;
  return num > 10 && num < 20
    ? many
    : num % 10 === 1
      ? one
      : num % 10 >= 2 && num % 10 <= 4
        ? few
        : many;
}
export function Avatar({ id, name }: { id: string; name: string }) {
  const hue = id.startsWith("test")
    ? Number(id.at(-1)) * 60
    : parseInt(id.slice(0, 4), 16) % 360;
  return (
    <span className="avatar" style={{ background: `hsl(${hue} 60% 28%)` }}>
      {name
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0])
        .join("")
        .toUpperCase()}
    </span>
  );
}
function Card({ c }: { c: string }) {
  const s = suit(c);
  const corner = (
    <span className="idx">
      <b>{face(c)}</b>
      <Pip s={s} />
    </span>
  );
  return (
    <span
      className={
        "card" +
        ("HD".includes(s) ? " red" : "") +
        ("JQK".includes(rank(c)) ? " court" : rank(c) === "A" ? " ace" : "")
      }
      aria-label={cardName(c)}
    >
      {corner}
      <Pip s={s} className="mid" />
      {corner}
    </span>
  );
}
function statusText(v: View) {
  const mine = v.turn === v.actor,
    name = v.names[v.turn!];
  if (v.bridge)
    return mine ? "Сказать «Бридж»?" : name + " решает, говорить ли «Бридж»";
  if (v.choice)
    return mine
      ? "Выбери…"
      : name +
          (v.choice === "jack"
            ? " заказывает масть"
            : " решает, на кого восьмёрки");
  const top = v.pile.at(-1);
  if (v.opening)
    return mine
      ? "Первая карта " +
          cardName(v.opening) +
          " — докинь такие же или жми «Пас»" +
          (rank(v.opening) === "J" ? " (потом закажешь масть)" : "")
      : name + " открывает раунд: " + cardName(v.opening);
  if (!top) return mine ? "Твой ход — начни любой картой" : "Ходит " + name;
  if (!mine) return "Ходит " + name + (v.cover ? " — кроет шестёрку" : "");
  if (v.cover)
    return v.stuck
      ? "Карт нет — можно «Пас»"
      : "Покрой шестёрку: " +
          symbols[v.suit] +
          " или 6 · брать можно сколько хочешь";
  if (v.drawn) return "Положи карту или скажи «Пас»";
  return rank(top) === "J"
    ? "Твой ход — заказано " + symbols[v.suit] + " или валет"
    : "Твой ход — " + symbols[v.suit] + " или " + face(top);
}
function useFlights(v: View) {
  const prev = useRef<View>(undefined);
  useLayoutEffect(() => {
    const old = prev.current;
    prev.current = v;
    if (old && v.hand.length > old.hand.length) {
      const added = v.hand.find((c) => !old.hand.includes(c));
      document
        .querySelector('.fan [data-card="' + added + '"]')
        ?.scrollIntoView({ inline: "nearest", block: "nearest" });
    }
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const deck = document.querySelector(".deck")!.getBoundingClientRect();
    function fly(target: Element, from: DOMRect, delay: number) {
      const rect = target.getBoundingClientRect();
      return target.animate(
        [
          {
            translate: `${from.x + from.width / 2 - rect.x - rect.width / 2}px ${from.y + from.height / 2 - rect.y - rect.height / 2}px`,
            scale: ".7",
            rotate: "-22deg",
          },
          { translate: "0 0", scale: "1", rotate: "0deg" },
        ],
        { duration: 220, delay, fill: "backwards", easing: "ease-out" },
      );
    }
    document.querySelectorAll<HTMLElement>("[data-seat]").forEach((seat) => {
      const id = seat.dataset.seat!;
      const count = old?.counts[id] ?? 0;
      let delay = 0;
      seat.querySelectorAll<HTMLElement>("[data-card]").forEach((el, i) => {
        if (id === v.actor ? old?.hand.includes(el.dataset.card!) : i < count)
          return;
        const face = el.querySelector<HTMLElement>(".card") ?? el;
        const rect = face.getBoundingClientRect();
        const copy = face.cloneNode(true) as HTMLElement;
        copy.setAttribute("aria-hidden", "true");
        Object.assign(copy.style, {
          position: "fixed",
          pointerEvents: "none",
          zIndex: 10,
          left: rect.left + "px",
          top: rect.top + "px",

          padding: id === v.actor ? "calc(.06 * var(--size))" : "0",
        });
        copy.style.setProperty("--size", face.offsetWidth + "px");
        document.body.append(copy);
        const start = delay++ * 45;
        face.animate([{ opacity: 0 }, { opacity: 0 }], {
          duration: 220 + start,
        });
        fly(copy, deck, start).onfinish = () => copy.remove();
      });
    });
    if (!old || v.pile.at(-1) !== old.pile.at(-1)) {
      const origin =
        old &&
        document
          .querySelector(`[data-seat="${old.turn}"]`)
          ?.getBoundingClientRect();
      fly(document.querySelector(".pile>div:last-child")!, origin ?? deck, 0);
    }
  }, [v]);
}
export function Mini({ c }: { c: string }) {
  return (
    <span className={"mini " + ("HD".includes(suit(c)) ? "red" : "")}>
      <b>{face(c)}</b>
      <Pip s={suit(c)} />
    </span>
  );
}
export function Board({
  v,
  connected,
  busy,
}: {
  v: View;
  connected: boolean;
  busy: boolean;
}) {
  useFlights(v);
  const [picked, setPicked] = useState<string[]>([]);
  const me = v.players.find((p) => p.id === v.actor && !p.left);
  const sel = picked.filter((c) => v.hand.includes(c));
  if (sel.length !== picked.length) setPicked(sel);
  const group = orderGroup(v, sel);
  const live = connected && canAct(v, v.actor);
  const play = live && !busy;
  const mine = v.actor === v.turn;
  const bridge = mine && v.bridge;
  const seats = v.players.filter((p) => !p.left).map((p) => p.id);
  const at = seats.indexOf(v.actor);
  const targets = [...seats.slice(at + 1), ...seats.slice(0, at)];
  const hand = v.hand
    .slice()
    .sort(
      (a, b) =>
        "67891JQKA".indexOf(a[0]) - "67891JQKA".indexOf(b[0]) ||
        suits.indexOf(suit(a)) - suits.indexOf(suit(b)),
    );
  function toggle(c: string) {
    const list = sel.includes(c)
      ? sel.filter((x) => x !== c)
      : sel.length && rank(sel[0]) !== rank(c)
        ? [c]
        : [...sel, c];
    if (
      !sel.includes(c) &&
      play &&
      !v.opening &&
      list.length &&
      !orderGroup(v, list)
    ) {
      const helper = hand.find((x) => rank(x) === rank(c) && matches(v, x));
      if (helper) list.unshift(helper);
    }
    setPicked(list);
  }
  const index = v.players.indexOf(me!);
  const others = [
    ...v.players.slice(index + 1),
    ...v.players.slice(0, Math.max(index, 0)),
  ].filter((p) => !p.left);
  const top = v.pile.at(-1)!;
  return (
    <>
      <div className="opponents">
        {others.map(({ id, score }) => {
          const count = v.counts[id];
          return (
            <div key={id} className="opponent" data-seat={id}>
              <div className={"seat " + (id === v.turn ? "active" : "")}>
                <Avatar id={id} name={v.names[id]} />
                <div>
                  <b>{v.names[id]}</b>
                  <small>
                    {count} {plural(count, "карта", "карты", "карт")} · {score}{" "}
                    оч.{!v.online.includes(id) && " · не в сети"}
                  </small>
                </div>
              </div>
              <div
                className="backs"
                style={
                  {
                    "--spread": Math.min(0.45, 2.5 / Math.max(1, count - 1)),
                  } as CSSProperties
                }
              >
                {Array.from({ length: count }, (_, i) => (
                  <span
                    className="back"
                    key={i}
                    data-card=""
                    style={{
                      rotate:
                        (i - (count - 1) / 2) * Math.min(6, 40 / count) + "deg",
                    }}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <div className="center">
        <div className="deck back">
          <b>{v.deck}</b>
        </div>
        <div className="pile">
          {v.pile.slice(-5).map((c, i) => (
            <div key={c} style={{ rotate: ((i * 17) % 24) - 9 + "deg" }}>
              <Card c={c} />
            </div>
          ))}
        </div>
        {rank(top) === "J" && !v.opening && !v.choice && (
          <span
            key={v.suit + v.pile.length}
            className={"order" + ("HD".includes(v.suit) ? " red" : "")}
            aria-label={"Заказано " + names[v.suit]}
          >
            <Pip s={v.suit} />
          </span>
        )}
      </div>
      <div className={"status" + (mine ? " mine" : "")} role="status">
        {statusText(v)}
        {bridge && (
          <Button onClick={() => send({ t: "act", a: "bridge", call: false })}>
            Играть дальше
          </Button>
        )}
        {v.canSkip && me && (
          <Button onClick={() => send({ t: "act", a: "skip", turn: v.turn! })}>
            Пропустить ход
          </Button>
        )}
        {group && group.length > 1 && (
          <small>
            Порядок: {group.map(cardName).join(" → ")} · сверху{" "}
            {cardName(group.at(-1)!)}
          </small>
        )}
      </div>
      {me ? (
        <>
          <div className="actions panel">
            <Button
              tone="gold"
              disabled={!play || !group}
              onClick={() => {
                if (group) send({ t: "act", a: "play", cards: group });
              }}
            >
              Положить
            </Button>
            <Button
              tone="mint"
              disabled={
                !play || !!v.opening || (!v.cover && v.drawn) || v.stuck
              }
              onClick={() => act("draw")}
            >
              {v.cover ? "Взять ещё" : "Взять карту"}
            </Button>
            <Button
              disabled={
                !play ||
                !(v.opening || (v.drawn && !v.cover) || (v.cover && v.stuck))
              }
              onClick={() => act("pass")}
            >
              Пас
            </Button>
            <Button
              tone="pink"
              className={bridge ? "pulse" : ""}
              disabled={!connected || !bridge}
              onClick={() => send({ t: "act", a: "bridge", call: true })}
            >
              Бридж{bridge && "!"}
            </Button>
            {!bridge && <small>Загорится, когда на столе 4 одинаковых</small>}
          </div>
          <div className="hand" data-seat={me.id}>
            <div className="fan">
              {hand.map((c, i) => {
                const off = i - (hand.length - 1) / 2;
                const selected = sel.includes(c);
                const ok = hand.some(
                  (x) => rank(x) === rank(c) && orderGroup(v, [x]),
                );
                return (
                  <button
                    key={c}
                    data-card={c}
                    aria-label={cardName(c)}
                    aria-pressed={selected}
                    onClick={() => toggle(c)}
                    className={live && !ok ? "dim" : ""}
                    style={
                      {
                        "--angle": off * Math.min(5, 34 / hand.length) + "deg",
                        "--lift":
                          Math.abs(off) * Math.min(5, 32 / hand.length) + "px",
                      } as CSSProperties
                    }
                  >
                    <Card c={c} />
                    {selected && sel.length > 1 && (
                      <b>{(group ?? sel).indexOf(c) + 1}</b>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
          <div className={"seat self " + (mine ? "active" : "")}>
            <Avatar id={me.id} name={v.names[me.id]} />
            <span>
              <b>{v.names[me.id]}</b> · {me.score}{" "}
              {plural(me.score, "очко", "очка", "очков")}
            </span>
          </div>
        </>
      ) : (
        <div className="self">Ты смотришь партию</div>
      )}
      {mine && v.choice === "jack" && (
        <Dialog title="Заказываешь масть">
          <p>Следующий кладёт эту масть или валета.</p>
          <div className="suits">
            {suits.map((s) => (
              <button
                key={s}
                aria-label={names[s]}
                className={"HD".includes(s) ? "red" : ""}
                onClick={() => send({ t: "act", a: "suit", s })}
              >
                <Pip s={s} />
                <small>{names[s]}</small>
              </button>
            ))}
          </div>
        </Dialog>
      )}
      {mine && v.choice === "eight" && (
        <Dialog title={v.eights + " восьмёрки — на кого?"}>
          <p>Все, на кого пришлась восьмёрка, пропускают ход.</p>
          <div className="options">
            <Button
              tone="gold"
              onClick={() => send({ t: "act", a: "eight", mode: "one" })}
            >
              На одного
              <span>
                {v.names[targets[0]]} берёт {2 * v.eights}
              </span>
            </Button>
            <Button
              tone="mint"
              onClick={() => send({ t: "act", a: "eight", mode: "split" })}
            >
              Разбить
              <span>
                {targets
                  .slice(0, v.eights)
                  .map((id) => v.names[id])
                  .join(", ")}{" "}
                — по 2
              </span>
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
}
