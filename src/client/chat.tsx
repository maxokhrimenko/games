import { useEffect, useRef, type ReactNode } from "react";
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
          chat.map((m, i) => (
            <p key={i}>
              <b>{m.id === me ? "Ты" : m.name}</b> {m.text}
            </p>
          ))
        ) : (
          <p>Здесь можно переписываться до конца партии.</p>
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
