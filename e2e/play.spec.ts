import { chromium, type Page } from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";
import type { View } from "../src/shared/protocol.ts";
import { orderGroup, rank, suit } from "../src/shared/engine.ts";

const dir = process.env.SCREENSHOTS ?? "test-results";
await mkdir(dir, { recursive: true });
const url = process.env.GAME_URL ?? "http://localhost:8080";
const browser = await chromium.launch();
const players: { page: Page; view: View }[] = [];
const latencies: number[] = [];
const errors: string[] = [];
async function until(done: () => boolean) {
  const end = Date.now() + 6000;
  while (!done()) {
    assert.deepEqual(errors, []);
    if (Date.now() > end) throw Error("Timed out: " + done);
    await wait(5);
  }
}
async function join(name: string) {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  const player = { page, view: undefined as unknown as View };
  page.setDefaultTimeout(4000);
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("websocket", (socket) => {
    if (!socket.url().endsWith("/ws")) return;
    let sent = 0;
    socket.on("framesent", ({ payload }) => {
      if (JSON.parse(String(payload)).t === "act") sent = performance.now();
    });
    socket.on("framereceived", ({ payload }) => {
      const v = JSON.parse(String(payload));
      if (v.t === "error") errors.push(v.msg);
      else {
        player.view = v;
        if (sent) {
          latencies.push(performance.now() - sent);
          sent = 0;
        }
      }
    });
  });
  await page.addInitScript(() => {
    window.WebSocket = class extends WebSocket {
      constructor(url: string | URL, protocols?: string | string[]) {
        super(url, protocols);
        if (this.url.endsWith("/ws"))
          window.addEventListener("disconnect-test", () => this.close(), {
            once: true,
          });
      }
    };
  });
  await page.goto(url);
  await page.getByLabel("Твоё имя").fill(name);
  await page.getByText("Войти", { exact: true }).click();
  await page.getByText("Сесть за стол").click();
  await until(() => player.view.players.length === players.length + 1);
  players.push(player);
}
async function action(page: Page, label: RegExp) {
  const previous = players.map((p) => p.view);
  await page.getByRole("button", { name: label }).click();
  await until(() => players.every((p, i) => p.view !== previous[i]));
  const publicState = ({ hand, actor, me, nextIn, ...v }: View) => v;
  assert.deepEqual(publicState(players[0].view), publicState(players[1].view));
}
async function photos(page: Page) {
  for (const [width, height] of [
    [1024, 768],
    [390, 844],
    [844, 390],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: dir + "/" + width + "x" + height + ".png",
      animations: "disabled",
    });
  }
}
try {
  await join("Луна");
  await join("Скай");
  const first = players[0].page;
  await first
    .getByRole("complementary")
    .getByLabel("Сообщение")
    .fill("Играем? 🌴");
  await first.getByRole("complementary").getByLabel("Отправить").click();
  await until(() => players.every((p) => p.view.chat.length === 1));
  await first.screenshot({ path: dir + "/lobby.png", animations: "disabled" });
  await action(first, /начать игру/i);
  let jacks = 0,
    rounds = 0,
    moves = 0;
  const starter = players.find((p) => p.view.turn === p.view.me)!;
  await photos(starter.page);
  const selected = starter.page.locator(".fan button").last();
  await selected.click();
  const before = starter.view;
  const reconnect = performance.now();
  await starter.page.evaluate(() =>
    window.dispatchEvent(new Event("disconnect-test")),
  );
  await until(
    () =>
      starter.view !== before &&
      players.every((p) => p.view.online.length === 2),
  );
  assert.deepEqual(starter.view.hand, before.hand);
  assert.equal(await selected.getAttribute("aria-pressed"), "true");
  console.log("Reconnect ms", performance.now() - reconnect);
  for (const card of await starter.page
    .locator('.fan [aria-pressed="true"]')
    .all())
    await card.click();
  let captured = false;
  while (moves++ < 800) {
    const game = players[0].view;
    if (game.phase === "over") {
      await Promise.all(
        players.map((p) => p.page.getByText("Партия окончена").waitFor()),
      );
      console.log(
        "Scores",
        game.players.map((p) => p.score),
      );
      assert(game.players.some((p) => p.score >= 130));
      await action(first, /новая партия/i);
      assert.equal(players[0].view.chat.length, 0);
      if (jacks && rounds) break;
      await action(first, /начать игру/i);
      continue;
    }
    if (game.phase === "roundEnd") {
      rounds++;
      await Promise.all(
        players.map((p) => p.page.getByText(/Раунд \d+ окончен/).waitFor()),
      );
      await until(() =>
        players.every(
          (p) => p.view.phase === "playing" && p.view.round === game.round + 1,
        ),
      );
      continue;
    }
    const { page, view: v } = players.find((p) => p.view.me === game.turn)!;
    if (v.choice === "jack") {
      const wanted = suit(v.hand[0]);
      await action(
        page,
        new RegExp({ C: "Трефы", D: "Бубны", H: "Червы", S: "Пики" }[wanted]),
      );
      assert.equal(players[0].view.suit, wanted);
      jacks++;
    } else if (v.bridge) await action(page, /бридж!/i);
    else {
      const playable = v.hand.filter((c) => orderGroup(v, [c]));
      const c = playable.find((x) => rank(x) === "J") ?? playable[0];
      if (c) {
        const button = page.locator(`button[data-card="${c}"]`);
        await button.click();
        assert.equal(await button.getAttribute("aria-pressed"), "true");
        if (!captured && !v.opening && v.hand.length >= 4) {
          await page.screenshot({
            path: dir + "/table.png",
            animations: "disabled",
          });
          captured = true;
        }
        await action(page, /положить/i);
      } else if (v.opening || v.drawn || v.stuck) await action(page, /^пас$/i);
      else await action(page, /взять/i);
    }
  }
  assert(moves <= 800);
  assert.deepEqual(errors, []);
  latencies.sort((a, b) => a - b);
  console.log({
    moves,
    jacks,
    rounds,
    actions: latencies.length,
    median: latencies[Math.floor(latencies.length / 2)],
    p95: latencies[Math.floor(latencies.length * 0.95)],
    max: latencies.at(-1),
  });
} finally {
  await browser.close();
}
