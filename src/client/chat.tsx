import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { ChatsCircle, PaperPlaneRight } from "@phosphor-icons/react";
import { Button, Input } from "./ui/index.tsx";

// The table's chat; `children` goes under the messages (the last move).
export function Chat({
  chat,
  me,
  enabled,
  send,
  children,
}: {
  chat: { id: string; name: string; text: string }[];
  me: string;
  enabled: boolean;
  send: (text: string) => boolean;
  children?: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const recent = chat.at(-1);
  const pinned = useRef(true);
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
            return (
              <p
                key={i}
                className={mine ? "msg mine" : "msg"}
                data-first={first || undefined}
                style={mine ? undefined : ({ "--who": hue(m.id) } as CSSProperties)}
              >
                {first && !mine && <b>{m.name}</b>}
                {m.text}
              </p>
            );
          })
        ) : (
          <p className="empty">Здесь можно переписываться до конца партии.</p>
        )}
      </div>
      {children}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const input = e.currentTarget.elements.namedItem("message") as HTMLInputElement;
          if (input.value.trim() && send(input.value.trim())) input.value = "";
        }}
      >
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

// Each player keeps one colour in the chat: a hue from their id, away from my mint (140–200).
function hue(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 300;
  return (h + 200) % 360;
}
