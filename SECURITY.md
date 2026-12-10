# Security Policy

## Supported versions

Only the latest commit on `main` is supported.

## Reporting a vulnerability

Report vulnerabilities privately:

1. **GitHub Security Advisories** (preferred): [Report a vulnerability](https://github.com/amscripts-fivem/lab/security/advisories/new)
2. **Email**: [contact@amscripts.com](mailto:contact@amscripts.com)

Do not open a public issue. Include a description, the impact, steps to
reproduce, and your environment. We aim to acknowledge reports within 48 hours
and to assess them within 7 days.

## Scope and design

lab is a **local development server**, not a production hosting tool. Do not
expose it to the internet.

- **Bind address**: FXServer listens on `127.0.0.1` by default. Setting
  `LAB_BIND=0.0.0.0` opens the game port to your network.
- **Database**: portable MariaDB listens on `127.0.0.1` only. Its root password
  is random per install and stored in `runtime/state.json`.
- **Devtools bridge**: the `fivem-devtools-bridge` resource listens on
  `127.0.0.1:3848` and requires a bearer token that rotates on every resource
  start (`resources/fivem-devtools-bridge/.devtools-token`, gitignored). It can
  run console commands, so treat the token like a password.
- **NUI debugger**: the MCP's NUI tools use the FiveM client's Chromium
  debugger on `127.0.0.1:13172`. Anything running on your PC can reach that
  port while FiveM is open.
- **Downloads**: `install` downloads FXServer from Cfx.re, MariaDB from
  mariadb.org (SHA-256 verified), and the resources named in the Qbox recipe
  from GitHub. Pinning or verifying recipe downloads is the recipe's job.
- **Secrets**: the license key lives only in `.env`, which is gitignored.

Issues in FXServer, MariaDB, or Qbox resources belong upstream.
