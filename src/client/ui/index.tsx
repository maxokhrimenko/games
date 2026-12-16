import { Dialog as D, Tooltip as T } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { twMerge } from "tailwind-merge";
import { clsx } from "clsx";
import type { ComponentProps, ReactNode, ReactElement } from "react";
import { X } from "@phosphor-icons/react";

const button = cva(
  "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 font-display text-sm transition enabled:cursor-pointer enabled:hover:brightness-110 active:translate-y-px disabled:cursor-default",
  {
    variants: {
      tone: {
        gold: "bg-gold text-ink shadow-[0_4px_0_#bd692f]",
        mint: "bg-mint text-ink shadow-[0_4px_0_#167878]",
        pink: "bg-pink text-white shadow-[0_4px_0_#86114b]",
        dark: "bg-white/10 border border-white/20 text-white enabled:hover:bg-white/20",
      },
    },
    defaultVariants: { tone: "dark" },
  },
);
export function Button({
  className,
  tone,
  ...props
}: ComponentProps<"button"> & VariantProps<typeof button>) {
  return (
    <button className={twMerge(clsx(button({ tone }), className))} {...props} />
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
}: {
  title: string;
  children: ReactNode;
  close?: () => void;
  sheet?: boolean;
}) {
  return (
    <D.Root
      open
      onOpenChange={(open) => {
        if (!open) close?.();
      }}
    >
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-40 bg-[#080524a8] backdrop-blur-sm" />
        <D.Content
          aria-describedby={undefined}
          className={clsx("panel modal animate-in fade-in", sheet && "sheet")}
        >
          <D.Title className="mb-4 pr-7 font-display text-xl">{title}</D.Title>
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
