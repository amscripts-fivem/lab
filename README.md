<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/logo-dark.svg">
    <img src="./assets/logo-light.svg" alt="AM LAB" height="72">
  </picture>

  <p>A local <a href="https://qbox.re">Qbox</a> FiveM server you can create, break, and rebuild in minutes, built to be driven by coding agents.</p>

[![CI](https://github.com/amscripts-fivem/lab/actions/workflows/ci.yml/badge.svg)](https://github.com/amscripts-fivem/lab/actions/workflows/ci.yml)
[![License: AGPL v3](https://img.shields.io/badge/license-AGPL--3.0-f0592a)](./LICENSE)
[![Discord](https://img.shields.io/badge/discord-AM%20Scripts-5865F2)](https://discord.com/invite/zgecfCQGHD)

</div>

## Set up with an agent

Paste this into Claude Code, Codex, Cursor, or any coding agent on a Windows PC:

```text
Clone https://github.com/amscripts-fivem/lab, then follow its AGENTS.md to install and start the Qbox server; ask me for my Cfx.re server key when you need it.
```

## Overview

One CLI, no Docker, no txAdmin setup screen.

- Installs the official [Qbox txAdmin recipe](https://github.com/Qbox-project/txAdminRecipe)
  headlessly (the recipe runs without txAdmin).
- Portable MariaDB and FXServer go into `runtime/`. Delete that folder and nothing else on the machine changes.
- `bun lab link <folder>` mounts the resource you're developing in place, using a junction instead of a copy.
- Every command is non-interactive and returns a meaningful exit code.
- Includes an MCP server for server logs, resource control, and NUI inspection,
  clicks, and screenshots in the running FiveM client.

Windows only for now (FXServer Windows build, junctions, PowerShell launcher).

## Requirements

- Windows 10/11, [Bun](https://bun.sh) ≥ 1.3, PowerShell 7 (`pwsh`)
- A FiveM server key from <https://portal.cfx.re/servers/registration-keys>
- GTA V + FiveM on the same machine to join or use the NUI tools

## Quick start

```powershell
bun install
bun lab install          # FXServer + MariaDB + Qbox recipe, ~5-10 min the first time
# put your key in .env -> CFX_LICENSE_KEY=...
bun lab up               # waits until every resource has started
bun lab connect          # opens FiveM if needed and waits until it joins 127.0.0.1:30120
```

## Developing a resource

```powershell
bun lab link V:\dev\my-resource     # mounted into resources/[amscripts], ensured on boot
bun lab ensure my-resource          # refresh + restart, prints the console output
bun lab logs --grep "error" --tail 50
bun lab sql "SELECT citizenid, charinfo FROM players"
bun lab verify                      # exits 1 if anything core or linked is not started
```

## Commands

| Command | What it does |
| --- | --- |
| `install` | Download FXServer + MariaDB, run the recipe. Idempotent. |
| `up` / `down` / `restart` | Start (waits for readiness), stop, restart FXServer. Data is kept. |
| `status` | JSON: processes, ports, bridge health, links. |
| `logs` | `--tail N`, `--grep REGEX`, `--err`, `--db`. |
| `cmd "<command>"` | Run a console command and print its output. |
| `ensure <name>` | Refresh + restart one resource and print its output. |
| `link <path>` / `unlink <name>` | Mount or unmount a resource folder. |
| `sql "<query>"` / `sql --file f.sql` | Query the `qbox` database. |
| `connect` | Join the server with the local FiveM client, launching it if needed. `--timeout SECONDS`. |
| `client "<command>"` | Run an F8 command in the local FiveM client and print its output. |
| `verify` | Health checks with a non-zero exit code on failure. |
| `reset --yes` | Wipe server files + DB and reinstall fresh. |

## Configuration

- `.env`: license key, ports, bind address, admins, FXServer channel. See `.env.example`.
- `config/lab.cfg`: your persistent convars and ensures. Loaded last, and kept across `reset`.
- `runtime/server-data/server.cfg`: the recipe's config, rendered once at install.

Default ports are game `30120`, MariaDB `3307`, and devtools bridge `3848`. Change them in `.env`
if you run other servers at the same time.

## Agents

`AGENTS.md` describes the test loop for coding agents. `.mcp.json` registers the
`fivem_devtools` MCP server (`bun tools/devtools-mcp/index.ts`):

`get_server_logs`, `list_resources`, `manage_resource`, `refresh_resources`,
`run_server_command`, `run_client_command`, `get_my_client_logs`, `list_nui`, `inspect_nui`,
`get_nui_logs`, `interact_nui`, `capture_nui`, `capture_client_view`,
`run_client_scenario`.

## Contributing

Read [CONTRIBUTING.md](./CONTRIBUTING.md) and the [AI Policy](./AI_POLICY.md). Report
vulnerabilities privately as described in [SECURITY.md](./SECURITY.md). Everyone
taking part follows the [Code of Conduct](./CODE_OF_CONDUCT.md).

## License

[GNU Affero General Public License v3.0 or later](./LICENSE). Third-party software is
listed in [THIRD-PARTY-NOTICES.md](./THIRD-PARTY-NOTICES.md).

lab is an [AM Scripts](https://amscripts.com) project. It is not affiliated with or
endorsed by Cfx.re, Rockstar Games, or the Qbox project.
