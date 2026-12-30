# lab

A disposable local Qbox FXServer for testing resources. Everything runs from
`bun lab <command>` in this directory; every command is non-interactive, prints
plain text, and exits non-zero on failure.

## First-time setup

1. Requirements: Windows 10/11, PowerShell 7 (`pwsh`), Bun 1.3 or newer
   (install with `powershell -c "irm bun.sh/install.ps1 | iex"` if missing).
2. `bun install`
3. Copy `.env.example` to `.env`. Ask the user for a Cfx.re server key
   (<https://portal.cfx.re/servers/registration-keys>) and set `CFX_LICENSE_KEY`.
   Never print, log, or commit the key.
4. If the user runs other FiveM servers, check ports 30120, 3307 and 3848, and
   set `LAB_GAME_PORT`, `LAB_DB_PORT` and `LAB_DEVTOOLS_PORT` in `.env` if they are taken.
5. `bun lab install` (5-10 minutes the first time), then `bun lab up` and
   `bun lab verify`. Join with `bun lab connect`.

## Loop for testing a resource

1. `bun lab status` — is it installed and running? If `installed` is false, run
   `bun lab install`. If `fxserver` is null, run `bun lab up` (waits until ready).
2. `bun lab link <path-to-resource>` — mounts the folder (must contain
   `fxmanifest.lua`) into `resources/[amscripts]` and ensures it on boot.
   Edits in that folder are live; no copying.
3. After editing, `bun lab ensure <name>` — refresh + restart, prints the
   resulting console lines (script errors show up here).
4. `bun lab logs --grep "error|warn" --tail 50` for anything earlier.
5. `bun lab sql "SELECT ..."` to inspect or seed the `qbox` database.
6. `bun lab verify` — exits 1 if any core resource or linked resource is not started.

Other commands: `cmd "<console command>"`, `restart` (FXServer only, rereads
cfg), `down`, `connect` (joins with the local
FiveM client, launching it if needed, and waits until it has joined),
`client "<F8 command>"` (runs it in the FiveM client), `reset --yes`
(destroys server files + DB and reinstalls). `bun lab help` lists all.

## MCP

`.mcp.json` registers `fivem_devtools` (`tools/devtools-mcp`). It talks to the
`fivem-devtools-bridge` resource on `127.0.0.1:$LAB_DEVTOOLS_PORT` and to the
local FiveM client's NUI debugger (`127.0.0.1:13172`). Use it for log cursors,
resource control, and NUI inspection/clicks/screenshots while a client is
connected. Lifecycle (install/up/down/link) stays in the CLI.

## Verification

- Repo skills live in `.agents/skills/`.
- To prove a change works, follow `.agents/skills/verify-lab/SKILL.md` (`/verify-lab`). It drives a disposable instance in `../.lab-verify/<id>` and never touches
  the user's own server. The feature recipes are in `.agents/skills/verify-lab/features/`.
- To audit and refresh those recipes, follow
  `.agents/skills/maintain-verification-skill/SKILL.md` (`/maintain-verification-skill`).

## Layout

- `lab.ts` — the CLI. `tools/config.ts` — `.env` + paths shared with the MCP.
- `resources/` — junctioned in as `resources/[lab]` (devtools bridge lives here).
- `config/lab.cfg` — persistent convars/ensures, exec'd last. Survives reset.
- `runtime/` — ignored. FXServer, portable MariaDB, recipe output
  (`runtime/server-data`), logs (`runtime/logs`), `state.json`.
- `runtime/server-data/server.cfg` — rendered once from the Qbox recipe.
  `lab.pre.cfg` / `lab.post.cfg` are regenerated on every `up`.

## Rules

- Never delete `runtime/server-data` with `rm -rf`: it contains junctions into
  linked source folders. Use `bun lab reset --yes`, which unlinks first.
- Don't commit `.env`, `lab.links.json`, or the bridge `.devtools-token`.
- Before committing: `bun run format`, `bun run lint` (oxlint plus the anti-slop
  rules in `tools/oxlint`), and `bun run check` (typecheck). Parse external input
  with zod at the boundary instead of `typeof` checks or `Record<string, unknown>`.
  The bridge resource is the exception: it stays dependency-light, so three
  anti-slop rules are off for `resources/fivem-devtools-bridge/src` in `.oxlintrc.json`.
- The bridge refuses console commands that target itself, because running them from its
  own request handler crashes FXServer. After changing it, run `bun lab restart`;
  `up` and `restart` rebuild `dist/server.js` from `src/`.
