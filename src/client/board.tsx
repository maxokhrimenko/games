import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  canAct,
  cardName,
  cards,
  symbols,
  face,
  matches,
  orderGroup,
  rank,
  suit,
  suits,
  type Suit,
} from "../shared/engine.ts";
import type { View } from "../shared/protocol.ts";
import { Button, Dialog } from "./ui/index.tsx";
import { act, send } from "./store.ts";
import { Pip } from "./Pip.tsx";
import { Offline } from "./Offline.tsx";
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
const SuitChip = ({ s }: { s: Suit }) => (
  <span
    role="img"
    aria-label={names[s]}
    className={"chip" + ("HD".includes(s) ? " red" : "")}
  >
    <Pip s={s} />
  </span>
);
const RankChip = ({ c }: { c: string }) => (
  <span className="chip">{face(c)}</span>
);
function Status({ v, auto }: { v: View; auto: boolean }) {
  const mine = v.turn === v.actor,
    name = <b>{v.names[v.turn!]}</b>;
  const top = v.pile.at(-1);
  if (!mine) {
    const doing = v.bridge
      ? " решает, говорить ли «Бридж»"
      : v.choice === "jack"
        ? " заказывает масть"
        : v.choice === "eight"
          ? " решает, на кого восьмёрки"
          : v.opening
            ? " открывает раунд"
            : v.cover
              ? " кроет шестёрку"
              : "";
    return (
      <span className="say">
        <i className="dot live" />
        <span>
          {doing ? name : "Ходит "}
          {doing || name}
        </span>
        {v.opening && <Mini c={v.opening} />}
      </span>
    );
  }
  const say = v.bridge ? (
    "Сказать «Бридж»?"
  ) : v.choice ? (
    "Выбери…"
  ) : v.opening ? (
    <>
      На столе <Mini c={v.opening} /> — докинь такие же или «Пас»
    </>
  ) : !top ? (
    "Начни любой картой"
  ) : auto || v.hand.includes("?") ? (
    "Ходить нечем — берёшь карту…"
  ) : v.cover ? (
    v.stuck ? (
      "Карт нет — жми «Пас»"
    ) : (
      <>
        Покрой шестёрку: <SuitChip s={v.suit} /> или <RankChip c={top} />
      </>
    )
  ) : v.drawn ? (
    "Положи карту или скажи «Пас»"
  ) : rank(top) === "J" ? (
    <>
      Заказано <SuitChip s={v.suit} /> или валет
    </>
  ) : (
    <>
      <SuitChip s={v.suit} /> или <RankChip c={top} />
    </>
  );
  return (
    <>
      <span className="tag">Твой ход</span>
      <span className="say">{say}</span>
    </>
  );
}
// Degrees each card in the hand leans further than its neighbour.
const tilt = (count: number) => Math.min(5, 34 / count);
// Squeeze the hand to fit the table; once the corners would hide, scroll it and show what is off-screen.
function useRail(count: number) {
  const rail = useRef<HTMLDivElement>(null);
  const [hidden, setHidden] = useState({ left: 0, right: 0 });
  const step = useRef(1);
  function edges() {
    const el = rail.current!;
    const left = Math.round(el.scrollLeft / step.current);
    const right = Math.round(
      (el.scrollWidth - el.clientWidth - el.scrollLeft) / step.current,
    );
    setHidden((h) =>
      h.left === left && h.right === right ? h : { left, right },
    );
  }
  useLayoutEffect(() => {
    const el = rail.current;
    if (!el) return;
    function fit() {
      const fan = el!.firstElementChild as HTMLElement;
      const card = fan.querySelector("button");
      if (!card) return;
      const size = card.offsetWidth;
      // The outer cards lean by up to `turn`; their corners stick out past their slot by this much.
      const turn = (((count - 1) / 2) * tilt(count) * Math.PI) / 180;
      const side = Math.ceil(
        (size * Math.cos(turn) + card.offsetHeight * Math.sin(turn) - size) / 2 + 14,
      );
      fan.style.setProperty("--fan-edge", side + "px");
      const most = parseFloat(getComputedStyle(fan).getPropertyValue("--fan"));
      const fits = (el!.clientWidth - 2 * side - size) / Math.max(1, count - 1);
      step.current = Math.max(0.3 * size, Math.min(most * size, fits));
      fan.style.setProperty("--step", step.current + "px");
      edges();
    }
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, [count]);
  const scroll = (dir: number) =>
    rail.current!.scrollBy({
      left: dir * rail.current!.clientWidth * 0.7,
      behavior: "smooth",
    });
  return { rail, hidden, edges, scroll };
}
function useFlights(v: View) {
  const positions = useRef(new Map<HTMLElement, number>());
  const previousView = useRef<View>(undefined);
  const flights = useRef(new Map<HTMLElement, () => void>());

  useLayoutEffect(() => {
    const active = flights.current;
    return () => {
      active.forEach((stop) => stop());
    };
  }, []);

  useLayoutEffect(() => {
    const previous = positions.current;
    const next = new Map<HTMLElement, number>();
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const deck = document.querySelector(".deck")!.getBoundingClientRect();
    for (const [card, stop] of flights.current) {
      if (!card.isConnected) stop();
    }
    document.querySelectorAll<HTMLElement>("[data-seat]").forEach((seat) => {
      const own = seat.dataset.seat === v.actor;
      const cards = [...seat.querySelectorAll<HTMLElement>("[data-card]")];
      const added = cards.filter((el) => !previous.has(el));
      if (own && previous.size)
        added[0]?.scrollIntoView({ inline: "nearest", block: "nearest" });

      // offsetLeft ignores the previous animation and the tilt of each card.
      for (const card of cards) {
        const x = card.offsetLeft;
        next.set(card, x);
        const from = previous.get(card);
        if (!reduced && from !== undefined && from !== x) {
          flights.current.get(card)?.();
          card.animate(
            [{ translate: from - x + "px 0" }, { translate: "0 0" }],
            { duration: 160, easing: "ease-out", composite: "add" },
          );
        }
      }
      if (reduced) return;
      // Reveal the previous player's updated fan as a whole after their decision.
      if (!own && previousView.current?.turn === seat.dataset.seat && added.length) {
        seat.querySelector(".backs")?.animate(
          [{ translate: "0 -5px" }, { translate: "0 0" }],
          { duration: 160, easing: "ease-out" },
        );
        return;
      }
      added.forEach((card, i) => {
        const rect = card.getBoundingClientRect();
        const back = document.createElement("span");
        back.className = "back flying";
        back.setAttribute("aria-hidden", "true");
        back.style.setProperty("--size", card.offsetWidth + "px");
        back.style.left = rect.left + rect.width / 2 + "px";
        back.style.top = rect.top + rect.height / 2 + "px";
        document.body.append(back);
        const delay = own && previous.size ? 0 : i * 45;
        const travel = 180;
        const duration = travel + (own ? 70 : 0);
        const angle = getComputedStyle(card).rotate;
        const dx = deck.left + deck.width / 2 - rect.left - rect.width / 2;
        const dy = deck.top + deck.height / 2 - rect.top - rect.height / 2;
        const landing = `translate(0,0) scale(1) rotate(${angle})`;
        const motion = back.animate(
          [
            {
              transform: `translate(${dx}px,${dy}px) scale(${deck.width / card.offsetWidth}) rotate(0deg)`,
              easing: "ease-out",
            },
            { transform: landing, opacity: 1, offset: travel / duration },
            { transform: landing, opacity: 0 },
          ],
          { duration, delay, fill: "both" },
        );
        const face = card.querySelector(".card") ?? card;
        const hidden = face.animate(
          [{ opacity: 0 }, { opacity: 0 }],
          delay + travel,
        );
        // Keep the reveal and the moving back on the same frame.
        motion.startTime = hidden.startTime = document.timeline.currentTime;
        const stop = () => {
          motion.cancel();
          hidden.cancel();
          back.remove();
          flights.current.delete(card);
        };
        flights.current.set(card, stop);
        motion.onfinish = stop;
      });
    });
    positions.current = next;

    const old = previousView.current;
    previousView.current = v;
    if (!reduced && v.pile.at(-1) !== old?.pile.at(-1)) {
      const origin =
        document
          .querySelector(`[data-seat="${old?.turn}"]`)
          ?.getBoundingClientRect() ?? deck;
      const target = document.querySelector(".pile>div:last-child")!;
      const rect = target.getBoundingClientRect();
      target.animate(
        [
          {
            translate: `${origin.x + origin.width / 2 - rect.x - rect.width / 2}px ${origin.y + origin.height / 2 - rect.y - rect.height / 2}px`,
            scale: ".7",
          },
          { translate: "0 0", scale: "1" },
        ],
        { duration: 220, easing: "ease-out" },
      );
    }
  }, [v]);
}
export function Mini({ c }: { c: string }) {
  return (
    <span
      role="img"
      aria-label={cardName(c)}
      className={"mini " + ("HD".includes(suit(c)) ? "red" : "")}
    >
      <b>{face(c)}</b>
      <Pip s={suit(c)} />
    </span>
  );
}
export function ActionText({ text }: { text: string }) {
  return text.split(/([\s()]+)/).map((part, i) => {
    const card = cards.find((c) => cardName(c) === part);
    if (card) return <Mini key={i} c={card} />;
    const s = suits.find((s) => symbols[s] === part);
    return s ? <SuitChip key={i} s={s} /> : part;
  });
}

// The deck's side grows with what is left in it: one strip for every two cards,
// card edges and gaps in turn, and a shadow under the lowest.
function deckEdge(left: number) {
  const strips = Math.ceil(left / 2);
  if (!strips) return "none";
  const step = "var(--size) * 0.022";
  const edges = Array.from(
    { length: strips },
    (_, i) => `0 calc(${step} * ${i + 1}) ${i % 2 ? "#e9d8f5" : "#35243e"}`,
  );
  return [...edges, `0 calc(${step} * ${strips} + 6px) 12px #060721aa`].join(", ");
}
export function Board({
  v,
  connected,
  finish,
}: {
  v: View;
  connected: boolean;
  finish: () => void;
}) {
  // Unknown draws affect the deck immediately, but have no sorted position yet.
  const hand = v.hand.filter((card) => card !== "?");
  const { rail, hidden, edges, scroll } = useRail(hand.length);
  useFlights(v);
  const [picked, setPicked] = useState<string[]>([]);
  const me = v.players.find((p) => p.id === v.actor && !p.left);
  const sel = picked.filter((c) => v.hand.includes(c));
  if (sel.length !== picked.length) setPicked(sel);
  const group = orderGroup(v, sel);
  const unseen = v.hand.includes("?");
  const play = connected && !unseen && canAct(v, v.actor);
  // Nothing to play and drawing is allowed: the draw is forced, so take it for the player.
  const auto =
    play &&
    !v.opening &&
    !(v.cover ? v.stuck : v.drawn) &&
    !v.hand.some((c) => matches(v, c));
  useEffect(() => {
    if (!auto) return;
    const timer = setTimeout(() => act("draw"), 500);
    return () => clearTimeout(timer);
  }, [auto, v]);
  const mine = v.actor === v.turn;
  const bridge = mine && v.bridge;
  const seats = v.players.filter((p) => !p.left).map((p) => p.id);
  const at = seats.indexOf(v.actor);
  const targets = [...seats.slice(at + 1), ...seats.slice(0, at)];
  const order = (c: string) => "67891JQKA".indexOf(c[0]);
  hand.sort(
    (a, b) => order(a) - order(b) || suits.indexOf(suit(a)) - suits.indexOf(suit(b)),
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
  // The current run fans out on the pile; a single card lies on the stack as before.
  const run = v.run.length > 1 && v.run.at(-1) === top ? v.run.slice(-6) : [];
  const finishButton = me && others.every(p => !v.online.includes(p.id)) && (
    <Button disabled={!connected} onClick={finish}>Завершить партию</Button>
  );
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
                    оч.{v.disconnectIn[id] !== undefined && <> · <Offline remaining={v.disconnectIn[id]} /></>}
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
      <div className="center" style={{ "--n": Math.max(0, run.length - 1) } as CSSProperties}>
        <div
          className={"deck back" + (!v.deck ? " empty" : v.deck <= 5 ? " low" : "")}
          style={{ boxShadow: deckEdge(v.deck) }}
          aria-busy={unseen}
          aria-label={"В колоде " + v.deck}
        >
          <b>{v.deck}</b>
        </div>
        <div className="pile">
          {v.run.length > 1 && (
            <span className="runcount" key={"n" + v.run.length} aria-label={"Положено подряд: " + v.run.length}>
              ×{v.run.length}
            </span>
          )}
          {[...v.pile.slice(-5).filter((c) => !run.includes(c)).slice(-2), ...run].map((c, i, all) => {
            const j = run.indexOf(c);
            return (
              <div
                key={c}
                style={
                  j < 0
                    ? { rotate: ((i * 17) % 24) - 9 + "deg" }
                    : ({ "--i": j, rotate: (j - (run.length - 1) / 2) * 5 + "deg" } as CSSProperties)
                }
                className={j < 0 && all.length > i + 1 && run.length ? "under" : undefined}
              >
                <Card c={c} />
              </div>
            );
          })}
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
      {/* The turn: the status, and right under it the play button, within reach of the hand. */}
      <div className="turnbox">
      <div className={"status" + (mine ? " mine" : "")} role="status">
        {v.phase === "playing" && <Status v={v} auto={auto} />}
        {v.phase !== "playing" && v.result && (
          <span>
            {v.names[v.result.winner]} {v.result.kind === "bridge" ? "сказал «Бридж!»" : "вышел первым"}
          </span>
        )}
        {bridge && (
          <Button onClick={() => send({ t: "act", a: "bridge", call: false })}>
            Играть дальше
          </Button>
        )}
        {!(mine && v.choice) && finishButton}
        {group && group.length > 1 && (
          <small>
            Порядок:{" "}
            {group.map((c, i) => (
              <Fragment key={c}>
                {i > 0 && " → "}
                <Mini c={c} />
              </Fragment>
            ))}{" "}
            · сверху&nbsp;<Mini c={group.at(-1)!} />
          </small>
        )}
      </div>
      {me && (
        // Always laid out for a seated player, so the table does not shift when the turn passes.
        <Button
          tone="gold"
          className="put"
          style={{ visibility: mine && v.phase === "playing" && !v.choice ? undefined : "hidden" }}
          disabled={!play || !group}
          onClick={() => {
            if (group) send({ t: "act", a: "play", cards: group });
          }}
        >
          Положить{group && group.length > 1 ? " " + group.length : ""}
        </Button>
      )}
      </div>
      {me ? (
        <>
          <div className="actions panel">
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
            {!bridge && <small>Загорится, когда на столе 4 одинаковых (не шестёрки)</small>}
          </div>
          <div
            className={
              "hand" +
              (hidden.left ? " more-left" : "") +
              (hidden.right ? " more-right" : "")
            }
            data-seat={me.id}
          >
            {hidden.left > 0 && (
              <button
                className="more left"
                aria-label={"Ещё карт слева: " + hidden.left}
                onClick={() => scroll(-1)}
              >
                ‹ {hidden.left}
              </button>
            )}
            {hidden.right > 0 && (
              <button
                className="more right"
                aria-label={"Ещё карт справа: " + hidden.right}
                onClick={() => scroll(1)}
              >
                {hidden.right} ›
              </button>
            )}
            <div className="rail" ref={rail} onScroll={edges}>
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
                    className={play && !ok ? "dim" : ""}
                    style={
                      {
                        "--angle": off * tilt(hand.length) + "deg",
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
        <Dialog title="Заказываешь масть" open>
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
          {finishButton && <div className="foot">{finishButton}</div>}
        </Dialog>
      )}
      {mine && v.choice === "eight" && (
        <Dialog title={v.eights + " восьмёрки — на кого?"} open>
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
          {finishButton && <div className="foot">{finishButton}</div>}
        </Dialog>
      )}
    </>
  );
}
