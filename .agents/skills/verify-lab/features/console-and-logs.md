# Console and logs

A user runs a server console command and sees its output, and reads or searches the server, stderr and database logs as plain text with the colour codes stripped.

## Sub-features

- `cmd-run` runs one console command through the bridge and prints the console lines it produced.
- `cmd-reject` refuses multi-line commands and commands that target the bridge itself.
- `logs-tail` prints the last N lines of the FXServer log (`--tail N`).
- `logs-grep` searches the whole log with a regex (`--grep REGEX`).
- `logs-err` reads FXServer's stderr log (`--err`).
- `logs-db` reads the MariaDB error log (`--db`).

## How to get to it (user POV)

- Run `bun lab cmd "<command>"` and `bun lab logs [--tail N] [--grep REGEX] [--err] [--db]`.
- In a verify instance, use `$V lab <id> cmd ...` and `$V lab <id> logs ...`.

## Driving it with lab-verify

Preconditions:

- The baseline is met: the instance is up and doctor passes.

- **Run a command.** Run `$V capture <id> <run> cmd-status -- bun lab.ts cmd status`. The output lists the server status (or the known `qbx_ambulancejob` error line, see Gotchas) and ends with `# exit: 0`.
- **Command output is real.** Run `$V capture <id> <run> cmd-unknown -- bun lab.ts cmd "lab_verify_nope"`. The output contains `No such command lab_verify_nope.`.
- **Tail.** Run `$V capture <id> <run> logs-tail -- bun lab.ts logs --tail 5`. There are at most 5 log lines, and no line contains an escape character. Check with `grep -c $'\x1b' .verify/evidence/<run>/logs-tail.txt`, which should print `0`.
- **Search.** Run `$V capture <id> <run> logs-grep -- bun lab.ts logs --grep "lab_verify_nope" --tail 3`. The output shows the `No such command` line from the previous step.
- **Stderr and DB logs.** Run `$V capture <id> <run> logs-err -- bun lab.ts logs --err --tail 5` and `$V capture <id> <run> logs-db -- bun lab.ts logs --db --tail 5`. Both exit 0. The DB log shows MariaDB startup lines such as `ready for connections`.
- **Refusal.** Run `$V capture <id> <run> cmd-self -- bun lab.ts cmd "restart fivem-devtools-bridge"`. The output contains `The bridge cannot control itself; use \`bun lab restart\``, with `# exit: 1`, and a follow-up `verify` still passes.

## Gotchas

- `cmd` returns the console lines from a short window after the command. Long-running commands may log later, so check with `logs --grep`.
- When nothing matches, `logs` prints `(no output in <log path>)` and exits 0. That isn't an error.
- `cmd status` triggers an upstream `qbx_ambulancejob` nil-player error. Don't treat that line as a lab failure.
- The bridge also refuses `RESTART`, quoted names and `; restart fivem-devtools-bridge` chains. Test those through the HTTP route (see SKILL.md) when you change the guard.
