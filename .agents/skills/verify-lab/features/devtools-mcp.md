# Devtools MCP

A coding agent connected to the `fivem_devtools` MCP reads server logs with cursors, lists and controls resources, runs console commands, and, while a FiveM client is in game, inspects, clicks and screenshots resource UIs (NUI).

## Sub-features

- `mcp-tools` registers 14 tools.
- `mcp-resources` lists resources with their states (`list_resources`).
- `mcp-command` runs a console command and returns a log cursor (`run_server_command`).
- `mcp-logs` pages server logs from a cursor (`get_server_logs`).
- `mcp-manage` starts, stops, restarts or ensures a named resource (`manage_resource`).
- `mcp-self-guard` refuses to control the bridge itself, through both routes.
- `mcp-client-logs` reads this PC's FiveM client log (`get_my_client_logs`).
- `mcp-client-command` runs an F8 command in the local FiveM client (`run_client_command`).
- `mcp-nui` covers `list_nui`, `inspect_nui`, `get_nui_logs`, `interact_nui` and `capture_nui`, plus `capture_client_view` and `run_client_scenario`. All of them need a running FiveM client.

## How to get to it (user POV)

- An agent in this repo uses the `fivem_devtools` server from `.mcp.json` (`bun ./tools/devtools-mcp/index.ts`).
- In a verify instance, use `$V mcp <id> list` and `$V mcp <id> call <tool> '<json>'`.

## Driving it with lab-verify

Preconditions:

- The baseline is met: the instance is up and doctor passes.
- To exercise `mcp-manage`, the probe is linked (see [resource dev loop](./resource-dev-loop.md)).

- **Tools registered.** Run `$V capture <id> <run> mcp-list -- bun "$PWD/.agents/skills/verify-lab/scripts/mcp.ts" . list`. It prints 14 tool names, including `list_resources` and `inspect_nui`.
- **Resources.** Run `$V capture <id> <run> mcp-resources -- bun "$PWD/.agents/skills/verify-lab/scripts/mcp.ts" . call list_resources`. The JSON lists `qbx_core` with `"state":"started"`.
- **Command and cursor.** Run `$V mcp <id> call run_server_command '{"command":"labprobe"}'`. It returns `{"accepted":true,"cursor":"<boot>:<n>"}`. Then run `$V mcp <id> call get_server_logs '{"cursor":"<boot>:<n>","limit":20}'`. The entries contain `[lab-verify-probe] pong`.
- **Manage a resource.** Run `$V capture <id> <run> mcp-manage -- bun "$PWD/.agents/skills/verify-lab/scripts/mcp.ts" . call manage_resource '{"name":"lab-verify-probe","action":"restart"}'`. It returns `"accepted":true`, and the logs from its cursor show `[lab-verify-probe] started`.
- **Self-guard.** Run `$V mcp <id> call manage_resource '{"name":"fivem-devtools-bridge","action":"restart"}'` and `$V mcp <id> call run_server_command '{"command":"ensure fivem-devtools-bridge"}'`. Both exit 1 with `The bridge cannot control itself`, and `$V doctor <id>` still passes afterwards.
- **Client command (needs the FiveM client).** Run `$V lab <id> connect`, which ends with `Joined 127.0.0.1:30140 as player N`. Then run `$V mcp <id> call run_client_command '{"command":"cl_drawFPS"}'`. The output contains `"cl_drawFPS" is`.
- **NUI (needs the FiveM client).** With the client joined, run `$V mcp <id> call list_nui`. It lists the resource frames, including `fivem-devtools-bridge`, plus `connectedPlayer`. Without a client, every NUI tool exits 1 with `ECONNREFUSED`. Report that as unreachable, not as verified.

## Gotchas

- Check the tool's input schema for exact argument names (`$V mcp <id> list` shows only names). `manage_resource` takes `name` and `action`, and `get_server_logs` takes `cursor` and `limit`.
- The MCP reads the bridge token from the instance's `resources/fivem-devtools-bridge/.devtools-token`. The token rotates on every bridge start, and the client retries once after a 401.
- `bun lab connect` must open the link through `explorer.exe`. Launched with `cmd /c start`, FiveM logs `This application should be launched directly from the shell` and stops at the Rockstar launcher's prelaunch step. If `connect` times out there anyway, the launcher may need a sign-in. Ask the user, and don't retry in a loop.
- `connect` fails if the client is on another server, because FiveM ignores `connect` while connected. Run `$V lab <id> client disconnect` first, after asking the user.
- Unknown commands print nothing in the client console, so empty output doesn't prove a command ran.
- `get_my_client_logs` reads the newest local `CitizenFX_log_*.log` even when no client is connected. Data from it doesn't prove a client joined the instance.
- `capture_client_view` screenshots the foreground FiveM window through Windows. Chromium screenshots (`capture_nui`) contain NUI pixels only.
