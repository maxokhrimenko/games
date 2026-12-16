import { createRoot } from "react-dom/client";
import { ArrowLeft, ArrowRight } from "@phosphor-icons/react";
import type { Suit } from "../shared/engine.ts";
import { Pip } from "./Pip.tsx";
import { Sunset } from "./Sunset.tsx";
import "./style.css";

function Card({ rank, s }: { rank: string; s: Suit }) {
  const corner = (
    <span className="idx">
      <b>{rank}</b>
      <Pip s={s} />
    </span>
  );
  return (
    <span className={"card ace" + ("HD".includes(s) ? " red" : "")}>
      {corner}
      <Pip s={s} className="mid" />
      {corner}
    </span>
  );
}
// Dots of one domino half on a 3×3 grid.
const dots: Record<number, number[]> = {
  0: [],
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};
export function Domino({ a, b }: { a: number; b: number }) {
  const half = (n: number) => (
    <span className="half">
      {Array.from({ length: 9 }, (_, i) => (
        <i key={i} className={dots[n].includes(i) ? "on" : ""} />
      ))}
    </span>
  );
  return (
    <span className="domino" aria-hidden>
      {half(a)}
      {half(b)}
    </span>
  );
}
function Games() {
  return (
    <div className="hub">
      <h1>Игры</h1>
      <p className="caption">Карточный клуб у моря · выбирай стол</p>
      <div className="games">
        <a className="game panel" href="/bridge">
          <span className="art fan" aria-hidden>
            <Card rank="Т" s="H" />
            <Card rank="Т" s="S" />
            <Card rank="Т" s="D" />
          </span>
          <span className="about">
            <b>Бридж</b>
            <small>Карты · 2–4 игрока · до 130 очков</small>
          </span>
          <span className="go">
            Играть <ArrowRight weight="bold" />
          </span>
        </a>
        <a className="game panel soon" href="/domino">
          <span className="art bones" aria-hidden>
            <Domino a={6} b={3} />
            <Domino a={5} b={5} />
          </span>
          <span className="about">
            <b>Домино</b>
            <small>Кости · скоро за этим столом</small>
          </span>
          <span className="go">Скоро</span>
        </a>
      </div>
    </div>
  );
}
function DominoSoon() {
  return (
    <div className="hub">
      <div className="panel welcome soon-page">
        <span className="art bones" aria-hidden>
          <Domino a={6} b={6} />
          <Domino a={6} b={1} />
          <Domino a={1} b={4} />
        </span>
        <h1>Домино</h1>
        <p className="caption">Стол готовится — скоро здесь можно будет сыграть</p>
        <a className="back-link" href="/">
          <ArrowLeft weight="bold" /> Все игры
        </a>
      </div>
    </div>
  );
}
const domino = location.pathname.startsWith("/domino");
document.title = domino ? "Домино · Игры" : "Игры";
createRoot(document.getElementById("root")!).render(
  <>
    <Sunset />
    <header>
      <a className="logo" href="/">
        Игры
      </a>
    </header>
    {domino ? <DominoSoon /> : <Games />}
  </>,
);
