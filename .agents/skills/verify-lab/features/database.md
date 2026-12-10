# Database

A user queries and seeds the server's `qbox` database from the terminal, and the data survives server restarts.

## Sub-features

- `sql-query` runs one statement and prints the result as a table.
- `sql-file` runs a `.sql` file.
- `sql-persist` keeps rows across `restart` and `down`/`up`.
- `sql-error` exits non-zero with the MariaDB error on a bad statement.

## How to get to it (user POV)

- Run `bun lab sql "<statement>"` or `bun lab sql --file <path>`.
- In a verify instance, use `$V lab <id> sql ...`.

## Driving it with lab-verify

Preconditions:

- The baseline is met: the instance is up and doctor passes.
- No table named `lab_verify_probe` exists.

- **Schema is installed.** Run `$V capture <id> <run> tables -- bun lab.ts sql "SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema='qbox'"`. `n` is well above zero (76 with the current recipe), with `# exit: 0`.
- **Write from a file.** Write `fixtures/probe.sql` inside the instance containing `CREATE TABLE lab_verify_probe (id INT PRIMARY KEY, note VARCHAR(32)); INSERT INTO lab_verify_probe VALUES (1, 'from-file');`. Then run `$V capture <id> <run> sql-file -- bun lab.ts sql --file fixtures/probe.sql`, which exits 0.
- **Read it back.** Run `$V capture <id> <run> sql-read -- bun lab.ts sql "SELECT note FROM lab_verify_probe"`. The output shows `from-file`.
- **Survives restart.** Run `$V lab <id> restart`, then `$V capture <id> <run> sql-persist -- bun lab.ts sql "SELECT note FROM lab_verify_probe"`. The output still shows `from-file`.
- **Error path.** Run `$V capture <id> <run> sql-bad -- bun lab.ts sql "SELEC 1"`. The output shows a MariaDB syntax error, with a non-zero `# exit`.
- **Clean up.** Run `$V lab <id> sql "DROP TABLE lab_verify_probe"`.

## Gotchas

- `sql` talks to the instance's MariaDB on its own port (3327) as root. The password is in that instance's `runtime/state.json`. Never point it at the user's 3307.
- `restart` only restarts FXServer, so MariaDB keeps running. To prove persistence across a full stop, use `down` then `up`.
- `reset --yes` drops the database. Don't run it between a write and its persistence check.
