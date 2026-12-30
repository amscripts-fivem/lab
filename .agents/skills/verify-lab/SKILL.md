---
name: verify-lab
description: Verify the lab repo (local Qbox FiveM server CLI `bun lab`, its fivem_devtools MCP and the fivem-devtools-bridge resource) by driving a disposable, isolated lab instance end to end and capturing evidence. Use after changing lab.ts, tools/, resources/fivem-devtools-bridge, config/ or the recipe runner, or when asked to prove a lab feature works.
---

# Verify lab

lab is a CLI-first project. A user touches three surfaces:

1. **`bun lab <command>`**: the primary surface. Non-interactive, plain text, meaningful exit codes.
2. **The `fivem_devtools` MCP** (`tools/devtools-mcp`, stdio): server logs, resource control, console commands, and NUI tools.
3. **The FiveM game client** joining the server (`bun lab connect`). This needs GTA V and a saved Rockstar sign-in on this PC. There is one client per PC, so ask before taking it from the user's own session. See [devtools MCP](features/devtools-mcp.md).

Never verify against the user's own instance (the one in this checkout's `runtime/`). It holds their database and linked resources, and it may be running right now. Every proof runs in a disposable instance created by `scripts/lab-verify.sh`. That script clones the **working tree** (HEAD plus uncommitted and untracked changes) into `../.lab-verify/<id>/`, on its own ports and with its own `runtime/`.

All commands below run from the repo root in Git Bash. `V` is shorthand for the helper:

```bash
V=.agents/skills/verify-lab/scripts/lab-verify.sh
$V help
```

## Launch

```bash
$V create <id>        # clone + .env (ports 30140/3327/3868) + bun install + bun lab install
$V lab <id> up        # start MariaDB + FXServer; returns when ready
```

- `create` starts from an empty data dir. It installs FXServer and portable MariaDB, runs all 120 tasks of the official Qbox recipe, and creates the `qbox` database. It reuses the main checkout's `runtime/downloads` archives, but the recipe resources still download from GitHub. That took 63 s on this machine, and a cold cache takes several minutes. Set `GITHUB_TOKEN` in the main `.env` to avoid rate limits.
- `create` copies `CFX_LICENSE_KEY` from the main `.env`. Server listing is disabled (`sv_master1 ""`), so the instance can share the key with the user's server.
- **Ready** takes two steps:
  1. `up` prints `Ready. Connect: ...` and exits 0. That means the game port is open and the bridge answers. The bridge is ensured after every other resource in the cfg.
  2. `$V doctor <id>` passes. That confirms the core Qbox resources (`oxmysql`, `ox_lib`, `qbx_core`, `ox_inventory`) actually report `started`.

  Don't drive the instance before both have succeeded.

- After changing code, run `$V sync <id>`, then `$V lab <id> restart`. `restart` rebuilds the bridge bundle from `src/`.
- Ports are fixed per instance. To run two instances at once, give the second one `LAB_VERIFY_GAME_PORT`, `LAB_VERIFY_DB_PORT` and `LAB_VERIFY_DEVTOOLS_PORT` at `create` time. `create` refuses ports that are already in use.

## Doctor

Run this first, and whenever anything looks off:

```bash
$V doctor <id>
```

It's read-only. It prints the instance path, its commit next to the main checkout's, the ports, and `bun lab status`. Then it runs `bun lab verify` and exits non-zero unless FXServer is running and every check passes: MariaDB, FXServer, game TCP, `dynamic.json`, the bridge, the core resources, and every linked resource. `status` only reports PIDs whose image name matches (`FXServer.exe`, `mariadbd.exe`), so a stale PID file never passes as "ours".

## Drive

- **CLI:** `$V lab <id> <command> [args]`, for example `$V lab <id> cmd "status"` or `$V lab <id> sql "SELECT 1"`. The command reference is `$V lab <id> help`.
- **MCP:** `$V mcp <id> list` lists the 14 tools. `$V mcp <id> call <tool> '<json>'` prints the tool's text result and exits 1 when the tool returns `isError`.
- **Test resource:** `$V fixture <id>` writes `fixtures/lab-verify-probe/` inside the instance and prints its Windows path. On start it prints `[lab-verify-probe] started v1`, and it registers the console command `labprobe`, which prints `[lab-verify-probe] pong v1`. Link it with `P=$($V fixture <id>); $V lab <id> link "$P"`. `link` needs a Windows path (`V:/...`); a Git Bash path like `/v/...` resolves to the wrong place.
- **Bridge HTTP,** for request-level checks: `http://127.0.0.1:3868` with `Authorization: Bearer $(cat ../.lab-verify/<id>/resources/fivem-devtools-bridge/.devtools-token)`. Routes are under `/v1/` (`health`, `logs`, `resources`, `commands`).

Feature recipes live in [features/README.md](features/README.md). Use the matching feature file as the script.

## Evidence

```bash
$V capture <id> <run-id> <label> -- bun lab.ts verify
$V capture <id> <run-id> <label> -- bun "$PWD/.agents/skills/verify-lab/scripts/mcp.ts" . call list_resources
```

`capture` runs the command inside the instance and saves the command, a UTC timestamp, the combined stdout and stderr, and `# exit: N` to `.verify/evidence/<run-id>/<label>.txt` in the main checkout. `.verify/` is gitignored, and `destroy` never touches it. Use one `run-id` per verification run, for example `2026-12-12-link-loop`.

Proof standards:

- Drive the real user path: `bun lab` commands and MCP tools. Internal functions and hand-edited state files don't count.
- Capture the action and the resulting state. For a mutation, capture a second, read-only view: `logs --grep` after `ensure`, `verify` after `link`, `sql SELECT` after a write.
- Check side effects too. For example, a link creates a junction at `runtime/server-data/resources/[amscripts]/<name>`, a written SQL row survives `restart`, and `down` closes the ports.
- No mocks. Everything in the instance is real: FXServer, MariaDB and the Qbox resources.
- If a journey can't run, record the command you tried and the precondition that wasn't met. Don't report it as verified through a different path.

## Cleanup

```bash
$V destroy <id>
ls .verify/evidence/<run-id>/   # evidence survives
```

`destroy` runs `bun lab down` inside the instance, which stops only the PIDs that instance recorded. It then unlinks its resources and deletes the instance with `rmdir /s /q`, which removes junctions without following them. It refuses any directory that lacks the `.lab-verify` marker. Never kill FXServer or MariaDB by process name: the user's own server runs the same binaries. If a run fails halfway, still run `$V destroy <id>`, so failed attempts don't leave stray processes holding ports.

## Helpers

- `scripts/lab-verify.sh`: `create`, `sync`, `lab`, `doctor`, `fixture`, `capture`, `mcp`, `destroy`, `list`. Run `$V help` for usage. Override the defaults with `LAB_VERIFY_ROOT`, `LAB_VERIFY_EVIDENCE` and `LAB_VERIFY_*_PORT`.
- `scripts/mcp.ts`: a small stdio MCP client, `bun .agents/skills/verify-lab/scripts/mcp.ts <instance-dir> list | call <tool> [json]`. `$V mcp` wraps it.
