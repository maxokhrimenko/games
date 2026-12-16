# Бридж

Карточная игра для 2–4 человек в браузере за одним столом на закате.

**Играть:** https://games.maxomen.com — выбор игры; Бридж — https://games.maxomen.com/bridge, Домино — скоро.

![Игровой стол Бриджа](.github/table.png)

## Как играть

Откройте одну ссылку в разных браузерах или профилях, введите имена и сядьте за стол. Когда соберутся минимум двое, нажмите «Начать игру».

Сбрасывайте карты по масти или достоинству, чтобы первым остаться без карт. Четыре карты одного достоинства подряд дают возможность закрыть раунд «Бриджем». Старайтесь набрать меньше очков. Ровно 125 обнуляет счёт, при 130 и выше игрок проигрывает. Полные правила доступны по кнопке «Правила» в игре.

## Локальный запуск

Для разработки нужны Node.js 24.16.0 и pnpm 11.5.0.

```sh
pnpm i --frozen-lockfile
pnpm dev
```

Откройте http://localhost:5173. В режиме разработки можно добавить тестовых игроков и ходить за них вручную.

Для запуска готовой игры в Docker выполните

```sh
docker build -t bridge:local .
docker run --rm --cpus=1 --memory=512m -p 8080:8080 bridge:local
```

Игра откроется на http://localhost:8080. Образ слушает порт из переменной `PORT`, по умолчанию 8080.

## Проверка

`pnpm test` запускает тесты правил и WebSocket. `pnpm build` проверяет типы и собирает клиент.

Для полной партии запустите свежий пустой контейнер, затем выполните `pnpm exec playwright install chromium` и `pnpm e2e`. Снимки попадут в `test-results/`. Каталог можно указать в `SCREENSHOTS`.

## Стек и архитектура

- Один процесс Node.js раздаёт клиент из Vite и хранит стол в памяти до перезапуска.
- Браузер отправляет действия через WebSocket. Сервер проверяет их через Zod, применяет общий движок TypeScript и рассылает каждому игроку его представление стола через ws.
- React, Tailwind CSS и Radix UI отображают игру. Имя и идентификатор остаются в браузере, чтобы можно было вернуться на своё место.

## Credits

- [Pacifico](https://github.com/google/fonts/tree/main/ofl/pacifico), [Russo One](https://github.com/google/fonts/tree/main/ofl/russoone) и [Manrope](https://github.com/google/fonts/tree/main/ofl/manrope) распространяются по SIL Open Font License 1.1. Файлы WOFF2 из [Fontsource](https://fontsource.org/) и тексты лицензий находятся в [public/fonts](public/fonts).
- Дерево — [Wood Table 001](https://polyhaven.com/a/wood_table_001) от Poly Haven, [CC0](https://polyhaven.com/license). Карты, сукно и панорама нарисованы в коде.
- Иконки — [Phosphor](https://github.com/phosphor-icons/react), MIT.
