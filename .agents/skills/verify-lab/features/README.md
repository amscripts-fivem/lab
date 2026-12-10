# lab verification map

This directory is the maintained source for verifying what lab does for a user. Read this index before you drive anything, then follow the matching feature file as the recipe.

## Baseline preconditions

- A disposable instance exists: `$V create <id>`, where `V=.agents/skills/verify-lab/scripts/lab-verify.sh`.
- `$V sync <id>` has been run after the latest code change, followed by `$V lab <id> restart` if the instance was already running.
- `$V lab <id> up` printed `Ready. Connect: 127.0.0.1:30140` and `$V doctor <id>` exits 0.
- No resources are linked (`links` is `{}` in `$V lab <id> status`), unless the recipe links its own.
- Never drive the user's instance (`bun lab` run from the repo root) or anything that `$V` did not create.

## Driving conventions

- Run CLI actions as `$V lab <id> <command>`. They behave exactly like `bun lab <command>` inside the instance.
- Run MCP actions as `$V mcp <id> call <tool> '<json>'`. Keep JSON keys exactly as the tool schema names them.
- Use the probe fixture (`$V fixture <id>`) whenever a recipe needs a resource it owns. Never link the user's real resources into a verify instance.
- Wrap every proof step in `$V capture <id> <run-id> <label> -- <command>` so the output and exit code land in `.verify/evidence/<run-id>/`.
- Restore the baseline after a mutation: unlink the probe and drop any scratch SQL tables.

## Proof and skip reporting

- CLI proof is the captured command, its combined output and `# exit: N`.
- Mutation proof includes a second, read-only view: `logs --grep` after `ensure`, `verify` or `status` after `link`, `sql SELECT` after a write.
- Side-effect proof checks the filesystem or the database directly: the junction under `runtime/server-data/resources/[amscripts]/`, rows in `qbox`, a closed port after `down`.
- Report an unreachable journey (for example, NUI tools without a FiveM client) with the command you tried and the precondition that wasn't met. Never report it as verified through a different path.

## Feature entry contract

Each feature file starts with an H1 title and one paragraph describing what the user sees. It then has exactly four H2 sections, in this order: `Sub-features`, `How to get to it (user POV)`, `Driving it with lab-verify`, and `Gotchas`.

## Features

- [Server lifecycle](./server-lifecycle.md) covers `up`, `status`, `verify`, `restart`, `down` and `reset`.
- [Resource dev loop](./resource-dev-loop.md) covers `link`, live edits through the junction, `ensure` and `unlink`.
- [Console and logs](./console-and-logs.md) covers `cmd` and `logs` with `--tail`, `--grep`, `--err` and `--db`.
- [Database](./database.md) covers `sql` queries, `sql --file`, and persistence across restarts.
- [Devtools MCP](./devtools-mcp.md) covers the server-side MCP tools and the bridge's guard against controlling itself. The NUI tools need a FiveM client.
