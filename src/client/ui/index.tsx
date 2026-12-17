import { Dialog as D, Tooltip as T } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { twMerge } from "tailwind-merge";
import { clsx } from "clsx";
import { useEffect, useState, type ComponentProps, type ReactNode, type ReactElement } from "react";
import { SquaresFour, X } from "@phosphor-icons/react";

// True once a round has ended and its last move has been on the table for a moment;
// an end already there when the page opens shows at once.
export function useEnded(ended: boolean) {
  const [shown, setShown] = useState(ended);
  useEffect(() => {
    if (!ended) return setShown(false);
    const wait = setTimeout(() => setShown(true), 1500);
    return () => clearTimeout(wait);
  }, [ended]);
  return ended && shown;
}
// The round results' footer: countdown, next round, leave.
export function NextRound({
  seconds,
  next,
  busy,
  leave,
}: {
  seconds: number;
  next?: () => void;
  busy: boolean;
  leave?: () => void;
}) {
  return (
    <div className="foot">
      <span className="countdown">
        Следующий раунд через <b>{seconds}</b>
      </span>
      {leave && (
        <Button onClick={leave}>Выйти</Button>
      )}
      {next && (
        <Button tone="gold" busy={busy} onClick={next}>
          Следующий раунд
        </Button>
      )}
    </div>
  );
}
const button = cva(
  "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 font-display text-sm transition-[filter,translate,box-shadow] duration-100 enabled:cursor-pointer enabled:hover:brightness-110 enabled:active:translate-y-0.5 enabled:active:shadow-none disabled:cursor-default",
  {
    variants: {
      tone: {
        gold: "bg-gold text-ink shadow-[0_5px_0_#b8862e]",
        mint: "bg-[#13665e] text-white border border-[#2ee6d666] shadow-[0_5px_0_#073c37]",
        pink: "bg-[#ff3d8b] text-white shadow-[0_5px_0_#a81e57]",
        dark: "bg-[#0e081ad9] border border-white/25 text-white enabled:hover:bg-white/10",
      },
    },
    defaultVariants: { tone: "dark" },
  },
);
export function Button({
  className,
  tone,
  busy,
  ...props
}: ComponentProps<"button"> & VariantProps<typeof button> & { busy?: boolean }) {
  return (
    <button
      className={twMerge(clsx(button({ tone }), className))}
      aria-busy={busy || undefined}
      {...props}
    />
  );
}
// Back to the game picker: its own button, the game's name leads to the game itself.
export function GamesLink() {
  return (
    <a className={twMerge(button(), "tohome")} href="/" aria-label="Все игры">
      <SquaresFour />
      <span>Все игры</span>
    </a>
  );
}
export function Input(props: ComponentProps<"input">) {
  return (
    <input
      className="min-w-0 w-full rounded-xl border border-white/25 bg-black/30 px-3 py-3 text-base placeholder:text-lilac"
      {...props}
    />
  );
}
export function Dialog({
  title,
  children,
  close,
  sheet = false,
  open = false,
}: {
  title: string;
  children: ReactNode;
  close?: () => void;
  sheet?: boolean;
  // No backdrop and no focus trap: the table and your hand stay visible.
  open?: boolean;
}) {
  return (
    <D.Root
      open
      modal={!open}
      onOpenChange={(open) => {
        if (!open) close?.();
      }}
    >
      <D.Portal>
        {!open && (
          <D.Overlay className="animate-in fade-in fixed inset-0 z-40 bg-[#080524a8] backdrop-blur-sm" />
        )}
        <D.Content
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => {
            if (!close) e.preventDefault();
          }}
          onInteractOutside={open ? (e) => e.preventDefault() : undefined}
          className={clsx(
            "panel modal",
            sheet ? "sheet animate-in fade-in" : "rise",
            open && "open",
          )}
        >
          <D.Title className="pr-9 font-display text-[26px] leading-tight">
            {title}
          </D.Title>
          {close && (
            <D.Close asChild>
              <Button
                aria-label="Закрыть"
                className="absolute top-3 right-3 p-2"
              >
                <X size={20} />
              </Button>
            </D.Close>
          )}
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
export function Tooltip({
  text,
  children,
}: {
  text: string;
  children: ReactElement;
}) {
  return (
    <T.Root>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content
          sideOffset={6}
          className="rounded-lg bg-ink text-white text-sm px-3 py-2 z-50"
        >
          {text}
        </T.Content>
      </T.Portal>
    </T.Root>
  );
}
