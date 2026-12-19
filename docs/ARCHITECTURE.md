# Yuika Architecture

> One-page map for "future you" and new contributors. Written P2-QUA-3.
> Facts verified against code 2026-12-19. When this file and the code
> disagree, the code wins; fix this file in the same batch.

## 1. Processes and repos

| Piece | Where | Role |
| --- | --- | --- |
| `apps/api` | this repo | Fastify HTTP server (default `127.0.0.1:3211`). Owns the engine: sessions, tools, MCP, emulator, terminals, sandbox. |
| `apps/web` | this repo | Next.js UI. Dumb client: renders events, calls REST + SSE. No business logic beyond view state. |
| `apps/desktop` | this repo | Tauri shell (Rust supervisor). Spawns the API as a child, restarts it on exit code 87 (factory reset, see PLAN-RESET-DATA). |
| `yuika-portal` | separate repo | Relay (WS hub) + account web. Backups, device management, OAuth, push. |
| `yuika-mobile` | separate repo | React Native client. Talks to studio via relay (remote mode) or LAN. |
| `packages/*` | this repo | `contracts` (zod schemas shared web+api), `core` (the engine), `crypto` (dual web/node export), `personas`, `skills`, `relay-client`. |

Web never imports the engine root. The web app talks to the API over HTTP
(`NEXT_PUBLIC_API_BASE`, see `apps/web/src/lib/api.ts`); every component
must go through `apiUrl()`. In deployments the reverse proxy (Caddy) maps
`/api/*` to the API so the web build can use same-origin.

## 2. Event flow (the spine)

Everything observable is an event. The engine appends typed events
(zod schema in `packages/contracts/src/events.ts`) into the session store
(`session/store.ts`, SQLite table) and publishes on an in-process bus
(`bus.ts`). The API exposes:

- `GET /api/sessions/:id/stream` (SSE, `since` cursor). The web
  `EventSource` in `page.tsx` replays missed events on reconnect
  (`?since=<lastId>`); the poll fallback refetches when the tab regains
  focus, so a dropped SSE never loses a turn.
- `GET /api/sessions/:id/trace` (keyset window `beforeId`) for the Trace
  panel: per-turn token metering, tool calls, QA checks.

Turn lifecycle (see `loop.ts` `runTurn`): `user.message` +
`turn.started` → loop [provider stream → tool dispatch → approvals
(blocking, `approval/engine.ts`) → delegation child sessions] →
`turn.done` (+ `qa.check` post-turn rubric, fire-and-forget
`personas/post-turn.ts`). Events are append-only; retention
(`archiveOldEvents`) moves old rows to `events_archive`, still readable
via the trace window.

## 3. Session state, ledger, compression

- Messages are append-only rows in `demo.db`. The context sent to the
  provider is a VIEW: `session/compress.ts` (`slimHistory` trims old
  tool noise, aux-model checkpoint summary when token estimate exceeds
  the threshold). The DB stays the source of truth.
- Metering: `usage/ledger.ts` records tokens per turn; `budget.ts`
  (admission control) holds a turn while the budget window is hot,
  settles on `turn.done`.
- Sessions/SSO tokens/approvals/workflow runs/delegations all live in
  `demo.db` (see §5). Vault secrets live encrypted in `vault.db`
  (master key in `vault.key`, records are inert without it).

## 4. Isomorphic boundaries

`scripts/lint-boundaries.mjs` (runs in CI as part of `npm run lint`)
enforces:

1. `apps/web` may import subpaths (`@yuika/core/session/...`) but NOT the
   root `@yuika/core` entry, which pulls node-only modules.
2. Exports marked browser-safe must be free of `node:*` in their whole
   relative import graph; node-bound exports sit on an explicit allowlist
   and are banned from web.
3. File size gate: files over 800 lines need an explicit exception
   (that list must shrink, see PLAN-QUALITY P2-QUA-1).

`packages/crypto` is the model: `web.ts` / `node.ts` behind one index,
selected by conditions. Keep that pattern for anything shared.

## 5. Where state lives (per host)

Rooted at the data dir (directory of `demo.db`; desktop = Tauri
`app_data_dir`, deployment = `yui-data` volume). Lifted from
PLAN-RESET-DATA §1 (verified there):

| Artifact | Contents |
| --- | --- |
| `demo.db` | projects, sessions/messages, events (+archive), memory, approvals, workflow runs, delegations, SSO tokens, usage ledger, persona growth, roster, MCP audit, tasklists |
| `vault.db` + `vault.key` | encrypted vault records + master key |
| `workspace/` | `USER.md`, `memory/domains/*`, per-project files + `MEMORY.md`, `mcp.user.json` (user MCP installs + tokens), `reports/` |
| `budget.json` | admission-control budget |
| `.yuika/browser/<project>/<persona>` | persistent CDP browser profiles |
| `yuika.env`, `setup.json` | provider config / welcome picker (desktop) |

Reset scopes and the exit-code-87 restart handshake: see
PLAN-RESET-DATA. Never mutate these from the web; the API owns them.

## 6. Deployment topology

Deploy (VPS): docker compose runs `api` + `web` + Caddy (+ optional
redroid Android emulator container, and the sandbox sidecar used by
`run_command` tool isolation). Images are built per Dockerfile target
(`api`, `web`) and pushed to GHCR by the Docker workflow. State lives in
the `yui-data` volume. Remote clients (mobile, remote browser) connect
through the portal relay in the `yuika-portal` repo; the studio side is
the relay HOST (`packages/relay-client/src/host.ts` wired in
`apps/api/src/portal/`).

Tool execution sandboxing: `tools/sandbox.ts` wraps risky commands in a
docker container with workspace bind-mount; approvals gate the risky
ones interactively. MCP servers (`mcp-servers/`) run as separate
processes spawned by the engine; trust is TOFU with pinned command
hashes (P2-QUA-4).

## 7. Extension surfaces (no code changes needed)

- Persona: `packages/personas/<id>/PERSONA.md` + yaml (toolsets, skills,
  delegation graph, model override). Loader is pure file IO.
- Skill: `packages/skills/<id>/SKILL.md`, invoked via `/skillname` in
  chat or bound in persona yaml.
- MCP: base `mcp.json` + user `workspace/mcp.user.json`; catalog in
  `mcp/catalog.ts`.
- Model routing: model-router picks per persona with fallback +
  unhealthy cooldown.

## 8. Tests

- `packages/core/src/__tests__` (~670 vitest, forks pool): engine
  behavior, including mock-provider full turns.
- `apps/api/src/__tests__`: route contracts.
- `e2e/` (Playwright): boots a real API + web + mock provider stack
  (`e2e/mock-provider.mjs`), self-contained. Smoke subset runs per PR;
  full suite nightly (P3-QUA-1).
- `benchmarks/`: load gate (`load-trend.md`), persona eval
  (`persona-eval-trend.md`), restore drill (`restore-log.md`).

## 9. Reading order for new contributors

`packages/contracts/src/events.ts` (the vocabulary) →
`packages/core/src/loop.ts` (one turn) → `runtime.ts` (wiring) →
`apps/api/src/routes/sessions.ts` (HTTP surface) →
`apps/web/src/app/page.tsx` (event consumer). Then pick a domain folder
in `packages/core/src/`; they are deliberately independent.
