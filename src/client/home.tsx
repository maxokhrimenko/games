import { createRoot } from "react-dom/client";
import { ArrowRight } from "@phosphor-icons/react";
import type { Suit } from "../shared/engine.ts";
import { Pip } from "./Pip.tsx";
import { Sunset } from "./Sunset.tsx";
import { Bone } from "./domino/Bone.tsx";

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
        <a className="game panel" href="/domino">
          <span className="art bones" aria-hidden>
            <Bone a={6} b={3} />
            <Bone a={5} b={5} />
          </span>
          <span className="about">
            <b>Домино</b>
            <small>Кости · 2–4 игрока · до 200 очков</small>
          </span>
          <span className="go">
            Играть <ArrowRight weight="bold" />
          </span>
        </a>
      </div>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <>
    <Sunset />
    <header>
      <a className="logo" href="/">
        Игры
      </a>
    </header>
    <Games />
  </>,
);
