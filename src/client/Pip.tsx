import type { Suit } from "../shared/engine.ts";

// Each suit is drawn in its own tight viewBox, so the shape sits exactly in the middle of its box.
export const pipPaths: Record<Suit, [string, string]> = {
  H: [
    "6 8 88 80",
    "M50 88C20 66 6 51 6 32 6 18 17 8 30 8c9 0 16 5 20 13 4-8 11-13 20-13 13 0 24 10 24 24 0 19-14 34-44 56Z",
  ],
  D: ["16 4 68 92", "M50 4 84 50 50 96 16 50Z"],
  S: [
    "6 4 88 92",
    "M50 4c14 22 44 36 44 60 0 13-10 21-21 21-8 0-14-3-18-9 1 9 5 15 13 20H32c8-5 12-11 13-20-4 6-10 9-18 9-11 0-21-8-21-21C6 40 36 26 50 4Z",
  ],
  C: [
    "8 6 84 90",
    "M50 6a20 20 0 0 1 16 32 20 20 0 1 1-12 34c1 10 5 17 13 24H33c8-7 12-14 13-24a20 20 0 1 1-12-34A20 20 0 0 1 50 6Z",
  ],
};
export function Pip({ s, className }: { s: Suit; className?: string }) {
  const [box, d] = pipPaths[s];
  return (
    <svg
      viewBox={box}
      className={"pip " + (className ?? "")}
      aria-hidden
      fill="currentColor"
    >
      <path d={d} />
    </svg>
  );
}
