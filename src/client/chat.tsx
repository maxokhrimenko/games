import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ChatTeardropText, ChatsCircle, PaperPlaneRight } from "@phosphor-icons/react";
import { Button, Input } from "./ui/index.tsx";

// Reactions: a message that is exactly one of these plays its effect in the chat.
// Each has its own move and its own particles flying out in an arc (degrees, 0 = right, 90 = down).
const reactions: Record<string, { move: string; bit: string; arc: [number, number]; count: number }> = {
  "😂": { move: "shake", bit: "💧", arc: [190, 350], count: 6 },
  "🔥": { move: "pulse", bit: "🔥", arc: [235, 305], count: 6 },
  "💀": { move: "drop", bit: "🦴", arc: [200, 340], count: 4 },
  "🤡": { move: "boing", bit: "🎈", arc: [225, 315], count: 5 },
  "😭": { move: "wobble", bit: "💦", arc: [150, 390], count: 8 },
  "🤯": { move: "burst", bit: "💥", arc: [0, 315], count: 8 },
  "🐢": { move: "crawl", bit: "💨", arc: [170, 190], count: 3 },
  "🍀": { move: "spin", bit: "✨", arc: [0, 315], count: 8 },
  "🤬": { move: "rage", bit: "💢", arc: [200, 340], count: 5 },
  "😡": { move: "pulse", bit: "💨", arc: [170, 370], count: 3 },
  "😤": { move: "shake", bit: "💨", arc: [160, 200], count: 3 },
  "👊": { move: "punch", bit: "💥", arc: [0, 315], count: 6 },
  "🖕": { move: "boing", bit: "😈", arc: [225, 315], count: 3 },
  "💩": { move: "drop", bit: "🪰", arc: [200, 340], count: 3 },
};
const phrases = [
  "Это пизда, ха-ха 😂",
  "Ещё посидим, посидим 🪑",
  "Иииидиии нааааахуй, долбоёёёб 💪🏻🤛🏻",
  "Чел, ты в минусе 📉",
  "Можно, а зачем? 🤔",
  "Сикс-севен 🤙",
  "Вот такая соба хуйнячка 🐶",
  "Бурмалда 🚗",
  "НЕ СПАТЬ НАХУЙ, ТЫ БЛЯТЬ, ВАФЛЕДРОН ⏰",
  "Лови пачку 😈",
  "Ну ты жук 🪲",
  "Ходи уже 🐢",
  "Ой всё 🙄",
  "ГГ 🤝",
  "Крыса! 🐀",
  "Ща будет больно 👊",
  "Ты труп 💀",
  "Не плачь 😭",
];

// The table's chat.
export function Chat({
  chat,
  me,
  enabled,
  send,
}: {
  chat: { id: string; name: string; text: string; n: number }[];
  me: string;
  enabled: boolean;
  send: (text: string) => boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const recent = chat.at(-1);
  const pinned = useRef(true);
  // Messages already there when the chat opened stay still; only new ones play.
  const seen = useRef(recent?.n ?? 0);
  const [phrasesOpen, setPhrasesOpen] = useState(false);
  useEffect(() => {
    const el = box.current!;
    if (pinned.current || recent?.id === me) el.scrollTop = el.scrollHeight;
  }, [recent?.text, chat.length, me]);
  return (
    <>
      <h2>
        <ChatsCircle size={22} />
        Чат стола
      </h2>
      <div
        className="messages"
        ref={box}
        onScroll={({ currentTarget: el }) => {
          pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
      >
        {chat.length ? (
          chat.map((m, i) => {
            const mine = m.id === me;
            // A run of messages from one sender shows the name once.
            const first = chat[i - 1]?.id !== m.id;
            const fx = reactions[m.text];
            return (
              <p
                key={m.n}
                className={(mine ? "msg mine" : "msg") + (fx ? " react" : "")}
                data-first={first || undefined}
                style={mine ? undefined : ({ "--who": hue(m.id) } as CSSProperties)}
              >
                {first && !mine && <b>{m.name}</b>}
                {fx ? (
                  <span className="fx" data-move={m.n > seen.current ? fx.move : undefined}>
                    <span className="emoji">{m.text}</span>
                    {m.n > seen.current &&
                      Array.from({ length: fx.count }, (_, k) => {
                        const a = ((fx.arc[0] + ((fx.arc[1] - fx.arc[0]) * k) / Math.max(1, fx.count - 1)) * Math.PI) / 180;
                        return (
                          <i
                            key={k}
                            className="emoji"
                            style={{ "--x": Math.cos(a) * 46 + "px", "--y": Math.sin(a) * 40 + "px", "--d": k * 40 + "ms" } as CSSProperties}
                          >
                            {fx.bit}
                          </i>
                        );
                      })}
                  </span>
                ) : (
                  m.text
                )}
              </p>
            );
          })
        ) : (
          <p className="empty">Здесь можно переписываться до конца партии.</p>
        )}
      </div>
      {/* Stays open while you send, so phrases can be fired one after another. */}
      {phrasesOpen && (
        <div className="phrases">
          {phrases.map((p) => (
            <button key={p} type="button" disabled={!enabled} onClick={() => send(p)}>
              {p}
            </button>
          ))}
        </div>
      )}
      <div className="reacts">
        {Object.keys(reactions).map((e) => (
          <button key={e} type="button" className="emoji" disabled={!enabled} onClick={() => send(e)}>
            {e}
          </button>
        ))}
      </div>
      <form
        className="sendrow"
        onSubmit={(e) => {
          e.preventDefault();
          const input = e.currentTarget.elements.namedItem("message") as HTMLInputElement;
          if (input.value.trim() && send(input.value.trim())) input.value = "";
        }}
      >
        <Button
          type="button"
          aria-label="Фразы"
          aria-pressed={phrasesOpen}
          className="p-2 phrasebtn"
          onClick={() => setPhrasesOpen(!phrasesOpen)}
        >
          <ChatTeardropText weight={phrasesOpen ? "fill" : "regular"} size={20} />
        </Button>
        <Input
          aria-label="Сообщение"
          name="message"
          placeholder="Сообщение…"
          maxLength={300}
          autoComplete="off"
        />
        <Button disabled={!enabled} aria-label="Отправить" className="p-2 text-mint">
          <PaperPlaneRight weight="fill" size={20} />
        </Button>
      </form>
    </>
  );
}

// The last move, a card of its own under the chat: who did what, and what followed.
// Names wear the same colours as their chat bubbles.
export function LastMove({
  me,
  rows,
}: {
  me: string;
  rows: { id: string; name: string; text: ReactNode; gain?: number }[];
}) {
  return (
    <div className="last">
      <small>Последний ход</small>
      {rows.map((r, i) => (
        <p key={i}>
          <span
            className={r.id === me ? "who mine" : "who"}
            style={r.id === me ? undefined : ({ "--who": hue(r.id) } as CSSProperties)}
          >
            {r.name}
          </span>{" "}
          {r.text}
          {!!r.gain && <span className="gain">+{r.gain}</span>}
        </p>
      ))}
    </div>
  );
}

// Each player keeps one colour in the chat: a hue from their id, away from my mint (140–200).
function hue(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 300;
  return (h + 200) % 360;
}
