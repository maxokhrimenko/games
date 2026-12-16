import { memo } from "react";

// A curved rib and alternating leaflets, mirrored for the opposite shore.
const frond = Array.from({ length: 39 }, (_, i) => {
  const t = i / 39,
    x = 210 * t,
    y = 210 * t * t - 152 * t;
  const length = 13 + 50 * Math.sin(t * Math.PI);
  return (
    "M" +
    x +
    " " +
    y +
    "q" +
    length * 0.42 +
    " " +
    length * 0.28 +
    " " +
    length * 0.46 +
    " " +
    length +
    "q-9 -" +
    length * 0.72 +
    " -" +
    (length * 0.46 + 7) +
    " -" +
    length
  );
}).join("");
export const Sunset = memo(function Sunset() {
  return (
    <div className="sky" aria-hidden>
      <div className="sun" />
      <svg className="city" viewBox="0 0 1600 360" preserveAspectRatio="none">
        <defs>
          <pattern
            id="windows"
            width="24"
            height="32"
            patternUnits="userSpaceOnUse"
          >
            <path
              stroke="#ff8eb6"
              strokeWidth="3"
              d="M3 4h5m6 0h6M14 13h6M3 22h5"
            />
            <path stroke="#68dfff" strokeWidth="2" d="M14 26h5M3 13h4" />
          </pattern>
          <linearGradient id="glass" x2="0" y2="1">
            <stop stopColor="#39205f" />
            <stop offset="1" stopColor="#100e38" />
          </linearGradient>
        </defs>
        {[0, 1].map((layer) => (
          <g key={layer} opacity={layer ? 1 : 0.4}>
            {Array.from({ length: 47 }, (_, i) => {
              const x = i * 36 - 20 * layer;
              const h =
                18 +
                Math.abs(i - 22) * 3 +
                Math.pow(Math.sin(i * 43 + layer * 13), 8) *
                  (i > 17 && i < 27 ? 24 : 160);
              const w = 30 + ((i * 7) % 36);
              return (
                <g key={i} transform={`translate(${x} ${360 - h})`}>
                  <rect width={w} height={h} fill="url(#glass)" />
                  <rect
                    width={w - 9}
                    x="4"
                    y="6"
                    height={h - 6}
                    fill="url(#windows)"
                    opacity={i % 3 ? 0.35 : 0.8}
                  />
                  <path
                    d={`M0 ${h}V0H${w}`}
                    fill="none"
                    stroke={i % 3 ? "#ff6293" : "#54f4fa"}
                    strokeWidth={i % 4 ? 1 : 3}
                  />
                  {h > 150 && (
                    <>
                      <rect
                        x="7"
                        y="-10"
                        height="10"
                        width={w - 14}
                        fill="#311c55"
                      />
                      <path d="M20 -10v-26" stroke="#43225b" strokeWidth="3" />
                      <circle cx="20" cy="-36" r="2" fill="#fff" />
                    </>
                  )}
                </g>
              );
            })}
          </g>
        ))}
      </svg>
      <div className="sea" />
      <svg
        className="palms"
        viewBox="0 0 1600 860"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <g id="palm" fill="#100d28">
            <path d="M-130 670Q0 235 0 0Q28 255 -76 670Z" />
            {[9, 41, 85, -30, -62].flatMap((angle, i) =>
              [1, -1].map((side) => (
                <path
                  key={angle * side}
                  d={frond}
                  transform={`scale(${side} 1) rotate(${angle + side * 6}) scale(${1 - i * 0.08})`}
                />
              )),
            )}
          </g>
        </defs>
        <use href="#palm" transform="translate(163 175) rotate(9) scale(1.3)" />
        <use href="#palm" transform="translate(327 319) scale(.65)" />
        <use
          href="#palm"
          transform="translate(1430 133) scale(-1.52 1.52) rotate(11)"
        />
        <use href="#palm" transform="translate(1297 295) scale(-.8 .8)" />
      </svg>
    </div>
  );
});
