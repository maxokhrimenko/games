import { z } from "zod";
import { cards, suits, type Board } from "./engine.ts";
import { tiles, type Board as DominoBoard } from "./domino.ts";

const hello = z.object({
  t: z.literal("hello"),
  pid: z.uuidv4(),
  name: z.string().trim().min(1).max(24),
});
const chat = z.object({ t: z.literal("chat"), text: z.string().trim().min(1).max(300) });
const act = z.object({ t: z.literal("act"), seq: z.number().int().min(0).optional() });
export const incoming = z.union([
  hello,
  chat,
  z.intersection(
    act,
    z.discriminatedUnion("a", [
      z.object({
        a: z.enum([
          "join",
          "unjoin",
          "start",
          "draw",
          "pass",
          "leave",
          "finish",
          "newGame",
          "next",
          "reset",
          "addTest",
          "removeTests",
        ]),
      }),
      z.object({
        a: z.literal("play"),
        cards: z.array(z.enum(cards)).min(1).max(4),
      }),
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
  chat: { id: string; name: string; text: string; n: number }[];
  disconnectIn: Record<string, number>;
  nextIn: number;
  eights: number;
  // The last action this connection sent that the server has applied.
  ack: number;
};

export const dominoIncoming = z.union([
  hello,
  chat,
  z.intersection(
    act,
    z.discriminatedUnion("a", [
      z.object({
        a: z.enum([
          "join",
          "unjoin",
          "start",
          "leave",
          "finish",
          "newGame",
          "next",
          "reset",
          "addTest",
        ]),
      }),
      z.object({
        a: z.literal("play"),
        tile: z.enum(tiles),
        arm: z.enum(["left", "right", "up", "down"]),
        // A second double in the same move.
        then: z.object({ tile: z.enum(tiles), arm: z.enum(["left", "right", "up", "down"]) }).optional(),
      }),
    ]),
  ),
]);
export type DominoMessage = z.infer<typeof dominoIncoming>;
export type DominoAction = Extract<DominoMessage, { t: "act" }>;
export type DominoView = DominoBoard & {
  t: "view";
  me: string;
  actor: string;
  hand: string[];
  counts: Record<string, number>;
  bank: number;
  online: string[];
  names: Record<string, string>;
  chat: { id: string; name: string; text: string; n: number }[];
  disconnectIn: Record<string, number>;
  nextIn: number;
  ack: number;
};
