import type { CSSProperties } from "react";

// Dots of one half on a 3×3 grid.
const dots: Record<number, number[]> = {
  0: [],
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};
// A domino standing upright, `a` on top.
export function Bone({
  a,
  b,
  className = "",
  style,
}: {
  a: number;
  b: number;
  className?: string;
  style?: CSSProperties;
}) {
  const half = (n: number) => (
    <span className="half">
      {Array.from({ length: 9 }, (_, i) => (
        <i key={i} className={dots[n].includes(i) ? "on" : ""} />
      ))}
    </span>
  );
  return (
    <span className={"domino " + className} style={style} aria-hidden>
      {half(a)}
      {half(b)}
    </span>
  );
}
