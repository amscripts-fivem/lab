# Contributing to lab

Thanks for helping. lab is meant to stay small: one CLI file, one MCP, no
deployment tooling. Changes that keep it nimble are the easiest to accept.

## AI-assisted contributions

AI tools are welcome; lab is built for agents. [AGENTS.md](./AGENTS.md) holds the
shared agent instructions. Read the [AI Policy](./AI_POLICY.md). In short:

1. You own what you submit and can explain every line.
2. Disclose significant AI help in the PR description.
3. PRs address a real issue or a discussed feature.

## Setup

Requirements: Windows 10/11, [Bun](https://bun.sh) 1.3 or newer, PowerShell 7
(`pwsh`), and a FiveM server key from <https://portal.cfx.re/servers/registration-keys>.

```powershell
git clone https://github.com/amscripts-fivem/lab
cd lab
bun install
copy .env.example .env      # set CFX_LICENSE_KEY
bun lab install
bun lab up
```

If you already run other FiveM servers, change the ports in `.env`.

## Project layout

| Path                               | What it is                                                                    |
| ---------------------------------- | ----------------------------------------------------------------------------- |
| `lab.ts`                           | The CLI: install, process control, recipe runner, links, logs, SQL.           |
| `tools/config.ts`                  | `.env` parsing and paths shared by the CLI and the MCP.                       |
| `tools/devtools-mcp/`              | The `fivem_devtools` MCP server (stdio).                                      |
| `resources/fivem-devtools-bridge/` | FXServer resource the MCP talks to. `bun lab up` bundles `src/` into `dist/`. |
| `config/lab.cfg`                   | Default convars, loaded last.                                                 |
| `runtime/`                         | Ignored. Everything `install` downloads or generates.                         |

## Workflow

1. Open an issue or discussion first for anything beyond a small fix.
2. Branch from `main`.
3. Make the change. Keep commands non-interactive, with plain-text output and a
   non-zero exit code on failure; agents depend on that.
4. Run the checks below.
5. Open a PR using the template.

### Checks

```powershell
bun run format                # oxfmt
bun run lint                  # oxlint with the anti-slop rules
bun run check                 # typecheck the CLI, MCP and bridge
```

Then exercise what you changed against a real server. For changes to install or
the recipe runner, do a clean `bun lab reset --yes`, then `bun lab up` and
`bun lab verify`. For bridge changes, `bun lab restart` rebuilds it. For MCP changes, call the affected tools with a FiveM client
connected.

## Style

- TypeScript, strict mode, Bun APIs where they are simpler than Node's.
- LF line endings (`.gitattributes` enforces it; `.ps1` files stay CRLF).
- Comments explain why, not what.
- Conventional commit messages: `feat:`, `fix:`, `docs:`, `chore:`.

## Never commit

`.env`, `lab.links.json`, `runtime/`, or the bridge's `.devtools-token`. Remove
license keys and IP addresses from logs you paste into issues.

## Help

Ask on the [AM Scripts Discord](https://discord.com/invite/zgecfCQGHD) or in
[Discussions](https://github.com/amscripts-fivem/lab/discussions).

By contributing, you agree that your contributions are licensed under the
[AGPL-3.0](./LICENSE).
