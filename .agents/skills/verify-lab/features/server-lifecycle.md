# Server lifecycle

A user starts, inspects, restarts and stops their local Qbox server with single commands, and gets a non-zero exit code whenever the server isn't healthy.

## Sub-features

- `lifecycle-up` starts MariaDB and FXServer and returns once the game port and the bridge answer.
- `lifecycle-status` prints JSON with processes, ports, bridge health and links.
- `lifecycle-verify` prints `ok`/`FAIL` per check and exits 1 on any failure.
- `lifecycle-restart` restarts FXServer only and rebuilds the bridge bundle.
- `lifecycle-down` stops FXServer and MariaDB but keeps all data.
- `lifecycle-reset` wipes server-data and the database and reinstalls (requires `--yes`).

## How to get to it (user POV)

- Run `bun lab up`, `bun lab status`, `bun lab verify`, `bun lab restart`, `bun lab down` or `bun lab reset --yes` from the repo root.
- In a verify instance, use `$V lab <id> <command>`.

## Driving it with lab-verify

Preconditions:

- The instance has been created and is stopped: `$V lab <id> status` shows `"fxserver": null` and `"mariadb": null`.

- **Start.** Run `$V capture <id> <run> up -- bun lab.ts up`. The output ends with `Ready. Connect: F8 -> connect 127.0.0.1:30140` and `# exit: 0`.
- **Status.** Run `$V capture <id> <run> status -- bun lab.ts status`. The JSON has `"installed": true`, `fxserver.pid`, `"game": true`, `"bridge": true` and `mariadb.port` `3327`.
- **Health.** Run `$V capture <id> <run> verify -- bun lab.ts verify`. All lines start with `ok`, including `oxmysql started` and `qbx_core started`, with `# exit: 0`.
- **Restart.** Run `$V capture <id> <run> restart -- bun lab.ts restart`. The output shows `FXServer stopped (pid N)`, then `Ready.`. A second `status` shows a new `fxserver.pid` and the same `mariadb.pid`.
- **Stop.** Run `$V capture <id> <run> down -- bun lab.ts down`. The output shows `FXServer stopped` and `MariaDB stopped`. A follow-up `status` shows both as `null`, and `verify` exits 1 with `FAIL fxserver running`.
- **Reset (destructive, verify instances only).** Run `$V capture <id> <run> reset -- bun lab.ts reset --yes`. The recipe re-runs all tasks. Afterwards `up` followed by `sql "SHOW TABLES"` lists the Qbox tables, and earlier scratch rows are gone.

## Gotchas

- `up` refuses to start when FXServer is already running (`bun lab restart to restart it`) or when the game or devtools port is taken. Both exit 1, which is expected behaviour, not a failure of the feature.
- `up` returning `Ready` doesn't mean every resource has started. Always follow it with `verify`.
- If the bridge source doesn't compile, `restart` stops FXServer and then exits with `bridge build failed:` plus the compiler output, leaving the server down.
- `reset` without `--yes` exits 1 and changes nothing. Never run it in the user's checkout.
- `qbx_ambulancejob` logs `attempt to index a nil value (local 'player')` whenever `status` runs from the console. That's an upstream Qbox bug, not a lab failure.
