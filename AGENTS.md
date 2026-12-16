# AGENTS.md

Games for friends at games.maxomen.com: the card game Bridge (`/bridge`) and Dominoes (`/domino`), both for 2–4 players. One Node process, WebSocket, all state in memory, one container on Cloud Run.

- **Language: everything in this repo and its git history is in English** — code, identifiers, comments, tests, docs, commit messages, branch names, PR titles and descriptions. The only exception is the text players see in the game (UI strings, rules, move texts, error messages shown to players): it stays in Russian.
- Task scratch and working files go in `temporary/YYYY-MM-DD-<topic>/`; the folder is in `.gitignore`. Tracked files never point into it. The owner names the task and its folder.
- Node `24.16.0` (`.node-version`, `fnm use`), pnpm `11.5.0`. No `npm` or `yarn`.
- The repository is public: no secrets, cloud project ids or personal data.
- Git: every task gets its own branch from `main` and a PR into `main`, merged only with a merge commit. No `rebase`, force-push, direct commits to `main` or `Co-Authored-By` lines. After a merge Cloud Build deploys the service by itself.
- Simplicity beats "proper architecture": this is a game for a couple of friends. No extra layers, config or guards against the impossible.
