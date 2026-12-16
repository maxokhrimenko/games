import { z } from "zod";
import { cards, suits, type Board } from "./engine.ts";

export const incoming = z.union([
  z.object({
    t: z.literal("hello"),
    pid: z.uuidv4(),
    name: z.string().trim().min(1).max(24),
  }),
  z.object({ t: z.literal("chat"), text: z.string().trim().min(1).max(300) }),
  z.intersection(
    z.object({ t: z.literal("act"), seq: z.number().int().min(0).optional() }),
    z.discriminatedUnion("a", [
      z.object({
        a: z.enum([
          "join",
          "unjoin",
          "start",
          "draw",
          "pass",
          "leave",
          "newGame",
          "reset",
          "addTest",
          "removeTests",
        ]),
      }),
      z.object({
        a: z.literal("play"),
        cards: z.array(z.enum(cards)).min(1).max(4),
      }),
      z.object({ a: z.literal("skip"), turn: z.string().optional() }),
      z.object({ a: z.literal("suit"), s: z.enum(suits) }),
      z.object({ a: z.literal("eight"), mode: z.enum(["one", "split"]) }),
      z.object({ a: z.literal("bridge"), call: z.boolean() }),
    ]),
  ),
]);
export type Message = z.infer<typeof incoming>;
export type Action = Extract<Message, { t: "act" }>;
export type View = Board & {
  t: "view";
  me: string;
  actor: string;
  hand: string[];
  counts: Record<string, number>;
  deck: number;
  online: string[];
  names: Record<string, string>;
  chat: { id: string; name: string; text: string }[];
  canSkip: boolean;
  nextIn: number;
  eights: number;
  // The last action this connection sent that the server has applied.
  ack: number;
};
