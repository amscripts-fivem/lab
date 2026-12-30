#!/usr/bin/env bun
// lab: a disposable Qbox FXServer for testing amscripts resources.
// Run `bun lab help` for commands.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createConnection } from "node:net";
import { basename, dirname, join, relative, resolve } from "node:path";
import { stripVTControlCharacters } from "node:util";
import { z } from "zod";
import { paths, settings } from "./tools/config.ts";
import { requestBridge } from "./tools/devtools-mcp/bridge.ts";
import {
  CLIENT_CONSOLE_PORT,
  runClientCommand,
} from "./tools/devtools-mcp/client-console.ts";
import { readMyClientLogs } from "./tools/devtools-mcp/client-logs.ts";
import { nui, pairedClient } from "./tools/devtools-mcp/nui.ts";

type State = {
  fxserverBuild?: string;
  mariadbVersion?: string;
  dbPassword?: string;
  recipeInstalledAt?: string;
  pids: { fxserver?: number; mariadb?: number };
};
type Links = Record<string, string>;
type LogEntry = { channel: string; message: string };

const DB_NAME = "qbox";
const tarExe = join(
  process.env.SystemRoot ?? "C:\\Windows",
  "System32",
  "tar.exe",
);
const fxLog = join(paths.logs, "fxserver.log");
const fxErrLog = join(paths.logs, "fxserver.error.log");

const log = (message: string) => console.log(message);
const fail = (message: string): never => {
  console.error(`error: ${message}`);
  process.exit(1);
};

function readJson<T>(file: string, fallback: T): T {
  return existsSync(file)
    ? (JSON.parse(readFileSync(file, "utf8")) as T)
    : fallback;
}
const loadState = () => readJson<State>(paths.state, { pids: {} });
function saveState(state: State) {
  mkdirSync(paths.runtime, { recursive: true });
  writeFileSync(paths.state, JSON.stringify(state, null, 2));
}
const loadLinks = () => readJson<Links>(paths.links, {});
const saveLinks = (links: Links) =>
  writeFileSync(paths.links, JSON.stringify(links, null, 2) + "\n");

function run(
  command: string,
  args: string[],
  options: { cwd?: string; input?: string; env?: Record<string, string> } = {},
) {
  const result = spawnSync(command, args, {
    cwd: options.cwd,
    input: options.input,
    env: { ...process.env, ...options.env },
    encoding: "utf8",
    windowsHide: true,
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(
      `${basename(command)} ${args.join(" ")} exited with ${result.status}\n${(result.stderr || result.stdout).trim().slice(-2000)}`,
    );
  }
  return result.stdout.trim();
}

const psQuote = (value: string) => `'${value.replaceAll("'", "''")}'`;

function githubHeaders(url: string) {
  const headers = new Headers({ "User-Agent": "amscripts-fivem/lab" });
  if (settings.githubToken && /github\.com/u.test(url))
    headers.set("Authorization", `Bearer ${settings.githubToken}`);
  return headers;
}

async function download(url: string, dest: string) {
  mkdirSync(dirname(dest), { recursive: true });
  const response = await fetch(url, {
    headers: githubHeaders(url),
    redirect: "follow",
  });
  if (!response.ok)
    throw new Error(`Download failed (${response.status}): ${url}`);
  await Bun.write(dest, response);
}

function extract(archive: string, dest: string) {
  mkdirSync(dest, { recursive: true });
  run(tarExe, ["-xf", archive, "-C", dest]);
}

async function sha256(file: string) {
  return Bun.CryptoHasher.hash(
    "sha256",
    await Bun.file(file).arrayBuffer(),
    "hex",
  );
}

function portOpen(
  port: number,
  host = "127.0.0.1",
  timeout = 500,
): Promise<boolean> {
  return new Promise((resolvePort) => {
    const socket = createConnection({ port, host });
    const done = (open: boolean) => {
      socket.destroy();
      resolvePort(open);
    };
    socket.setTimeout(timeout, () => done(false));
    socket.once("connect", () => done(true));
    socket.once("error", () => done(false));
  });
}

async function waitFor(
  check: () => Promise<boolean> | boolean,
  seconds: number,
  onTick?: () => void,
) {
  const deadline = Date.now() + seconds * 1000;
  while (Date.now() < deadline) {
    if (await check()) return true;
    onTick?.();
    await Bun.sleep(500);
  }
  return false;
}

function processImage(pid: number | undefined): string | undefined {
  if (!pid) return undefined;
  const out =
    spawnSync("tasklist", ["/FI", `PID eq ${pid}`, "/FO", "CSV", "/NH"], {
      encoding: "utf8",
      windowsHide: true,
    }).stdout ?? "";
  const match = out.match(/^"([^"]+)","(\d+)"/mu);
  return match && Number(match[2]) === pid ? match[1] : undefined;
}

function ownedPid(kind: "fxserver" | "mariadb"): number | undefined {
  const pid = loadState().pids[kind];
  const image = processImage(pid)?.toLowerCase();
  const expected =
    kind === "fxserver" ? ["fxserver.exe"] : ["mariadbd.exe", "mysqld.exe"];
  return image && expected.includes(image) ? pid : undefined;
}

// Launch through pwsh with no inherited pipes: a detached child would otherwise
// hold our stdout handle open and block spawnSync until it exits.
// Cheap liveness check for poll loops; ownedPid() also verifies the image name.
function alive(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function startDetached(
  exe: string,
  args: string[],
  cwd: string,
  stdout: string,
  stderr: string,
) {
  mkdirSync(dirname(stdout), { recursive: true });
  const pidFile = join(paths.runtime, `launch-${process.pid}.txt`);
  rmSync(pidFile, { force: true });
  const argList = args.length
    ? `-ArgumentList @(${args.map(psQuote).join(",")})`
    : "";
  const script =
    `try { $p = Start-Process -FilePath ${psQuote(exe)} ${argList} -WorkingDirectory ${psQuote(cwd)} ` +
    `-RedirectStandardOutput ${psQuote(stdout)} -RedirectStandardError ${psQuote(stderr)} -WindowStyle Hidden -PassThru; ` +
    `Set-Content -LiteralPath ${psQuote(pidFile)} -Value $p.Id } catch { Set-Content -LiteralPath ${psQuote(pidFile)} -Value "error: $_" }`;
  spawnSync("pwsh", ["-NoProfile", "-NonInteractive", "-Command", script], {
    stdio: "ignore",
    windowsHide: true,
  });
  const result = existsSync(pidFile)
    ? readFileSync(pidFile, "utf8").trim()
    : "error: launcher wrote no pid";
  rmSync(pidFile, { force: true });
  if (!/^\d+$/u.test(result))
    throw new Error(`Could not start ${basename(exe)}: ${result}`);
  return Number(result);
}

function kill(pid: number) {
  spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], {
    windowsHide: true,
  });
}

function mariadbBin(name: string) {
  return join(paths.mariadb, "bin", `${name}.exe`);
}

function dbPassword(state = loadState()) {
  if (!state.dbPassword) {
    state.dbPassword = randomBytes(16).toString("hex");
    saveState(state);
  }
  return state.dbPassword;
}

function sql(query: string | undefined, file?: string, database = DB_NAME) {
  const args = [
    "-uroot",
    "-h127.0.0.1",
    `-P${settings.dbPort}`,
    "--default-character-set=utf8mb4",
    "--table",
  ];
  if (database) args.push(database);
  if (query) args.push("-e", query);
  return run(mariadbBin("mariadb"), args, {
    input: file ? readFileSync(file, "utf8") : undefined,
    env: { MYSQL_PWD: dbPassword() },
  });
}

async function installMariaDb(state: State) {
  if (existsSync(mariadbBin("mariadb"))) return;
  log(`Installing portable MariaDB ${settings.mariadbSeries}...`);
  const api = (await (
    await fetch(
      `https://downloads.mariadb.org/rest-api/mariadb/${settings.mariadbSeries}/latest/`,
    )
  ).json()) as {
    releases: Record<
      string,
      {
        release_id: string;
        files: {
          file_name: string;
          file_download_url: string;
          checksum: { sha256sum: string };
        }[];
      }
    >;
  };
  const release = Object.values(api.releases)[0]!;
  const file = release.files.find((entry) =>
    entry.file_name.endsWith("-winx64.zip"),
  );
  if (!file) throw new Error(`No winx64 zip for MariaDB ${release.release_id}`);
  const archive = join(paths.downloads, file.file_name);
  if (!existsSync(archive))
    await download(
      file.file_download_url.replace(/^http:/u, "https:"),
      archive,
    );
  if ((await sha256(archive)) !== file.checksum.sha256sum) {
    rmSync(archive);
    throw new Error(
      "MariaDB archive checksum mismatch; deleted, rerun install",
    );
  }
  const staging = join(paths.runtime, "mariadb-staging");
  rmSync(staging, { recursive: true, force: true });
  extract(archive, staging);
  renameSync(join(staging, readdirSync(staging)[0]!), paths.mariadb);
  rmSync(staging, { recursive: true, force: true });
  state.mariadbVersion = release.release_id;
  saveState(state);
}

async function startDb() {
  if (ownedPid("mariadb")) return;
  if (await portOpen(settings.dbPort))
    fail(
      `port ${settings.dbPort} is in use by another process; set LAB_DB_PORT in .env`,
    );
  const state = loadState();
  if (!existsSync(join(paths.dbData, "my.ini"))) {
    log("Initializing database...");
    run(mariadbBin("mariadb-install-db"), [
      `--datadir=${paths.dbData}`,
      `--port=${settings.dbPort}`,
      `--password=${dbPassword(state)}`,
    ]);
  }
  const daemon = existsSync(mariadbBin("mariadbd"))
    ? mariadbBin("mariadbd")
    : mariadbBin("mysqld");
  const pid = startDetached(
    daemon,
    [
      `--defaults-file=${join(paths.dbData, "my.ini")}`,
      "--bind-address=127.0.0.1",
      "--console",
    ],
    paths.runtime,
    join(paths.logs, "mariadb.log"),
    join(paths.logs, "mariadb.error.log"),
  );
  const fresh = loadState();
  fresh.pids.mariadb = pid;
  saveState(fresh);
  if (!(await waitFor(() => portOpen(settings.dbPort), 30)))
    fail(`MariaDB did not start; see ${join(paths.logs, "mariadb.error.log")}`);
  sql(
    `CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
    undefined,
    "",
  );
  log(`MariaDB up on 127.0.0.1:${settings.dbPort} (pid ${pid})`);
}

function stopDb() {
  const pid = ownedPid("mariadb");
  if (!pid) return;
  try {
    run(
      mariadbBin("mariadb-admin"),
      ["-uroot", "-h127.0.0.1", `-P${settings.dbPort}`, "shutdown"],
      { env: { MYSQL_PWD: dbPassword() } },
    );
  } catch {
    kill(pid);
  }
  log(`MariaDB stopped (pid ${pid})`);
}

async function installFxServer(state: State) {
  if (existsSync(join(paths.fxserver, "FXServer.exe"))) return;
  const versions = (await (
    await fetch(
      "https://changelogs-live.fivem.net/api/changelog/versions/win32/server",
    )
  ).json()) as Record<string, string>;
  const channel = settings.fxChannel;
  const build = versions[channel] ?? channel;
  const url = versions[`${channel}_download`];
  if (!url)
    throw new Error(
      `Unknown LAB_FXSERVER channel '${channel}' (use recommended, latest, optional or critical)`,
    );
  log(`Installing FXServer ${build} (${channel})...`);
  const archive = join(paths.downloads, `fxserver-${build}.zip`);
  if (!existsSync(archive)) await download(url, archive);
  extract(archive, paths.fxserver);
  state.fxserverBuild = build;
  saveState(state);
}

const optionalText = z.string().optional();
const RecipeTask = z.object({
  action: z.string(),
  src: optionalText,
  dest: optionalText,
  path: optionalText,
  file: optionalText,
  url: optionalText,
  ref: optionalText,
  subpath: optionalText,
  query: optionalText,
  overwrite: z.boolean().optional(),
  seconds: z.coerce.number().optional(),
});
type RecipeTask = z.infer<typeof RecipeTask>;
const Recipe = z.object({
  name: z.string().optional(),
  tasks: z.array(RecipeTask),
});

function inside(path: string | undefined) {
  if (!path) throw new Error("Recipe task is missing a path");
  const full = resolve(paths.serverData, path);
  const rel = relative(paths.serverData, full);
  if (rel.startsWith("..") || resolve(rel) === rel)
    throw new Error(`Recipe path escapes server-data: ${path}`);
  return full;
}

async function downloadGithub(task: RecipeTask) {
  if (!task.src) throw new Error("download_github task is missing a src");
  const [owner, repo] = task.src
    .replace(/^https:\/\/github\.com\//u, "")
    .replace(/\.git$/u, "")
    .split("/");
  let ref = task.ref;
  if (!ref) {
    const api = `https://api.github.com/repos/${owner}/${repo}`;
    ref = (
      (await (await fetch(api, { headers: githubHeaders(api) })).json()) as {
        default_branch: string;
      }
    ).default_branch;
  }
  const archive = join(
    paths.downloads,
    "recipe",
    `${owner}-${repo}-${ref.replaceAll("/", "_")}.zip`,
  );
  await download(
    `https://codeload.github.com/${owner}/${repo}/zip/${ref}`,
    archive,
  );
  const staging = join(paths.runtime, "recipe-staging");
  rmSync(staging, { recursive: true, force: true });
  extract(archive, staging);
  const top = join(staging, readdirSync(staging)[0]!);
  const source = task.subpath ? join(top, task.subpath) : top;
  const dest = inside(task.dest);
  rmSync(dest, { recursive: true, force: true });
  mkdirSync(dirname(dest), { recursive: true });
  cpSync(source, dest, { recursive: true });
  rmSync(staging, { recursive: true, force: true });
}

async function runRecipe() {
  const source = settings.recipe;
  const text = /^https?:/u.test(source)
    ? await (await fetch(source)).text()
    : readFileSync(resolve(paths.root, source), "utf8");
  const recipe = Recipe.parse(Bun.YAML.parse(text));
  mkdirSync(paths.serverData, { recursive: true });
  writeFileSync(join(paths.runtime, "recipe.yaml"), text);
  log(
    `Running recipe '${recipe.name ?? source}' (${recipe.tasks.length} tasks)...`,
  );

  for (const [index, task] of recipe.tasks.entries()) {
    const label = `[${index + 1}/${recipe.tasks.length}] ${task.action} ${task.src ?? task.url ?? task.path ?? task.file ?? ""}`;
    log(label.trim());
    switch (task.action) {
      case "download_github":
        await downloadGithub(task);
        break;
      case "download_file":
        if (!task.url) throw new Error("download_file task is missing a url");
        await download(task.url, inside(task.path));
        break;
      case "unzip":
        extract(inside(task.src), inside(task.dest));
        break;
      case "move_path": {
        const dest = inside(task.dest);
        if (existsSync(dest)) {
          if (!task.overwrite)
            throw new Error(`move_path destination exists: ${task.dest}`);
          rmSync(dest, { recursive: true, force: true });
        }
        mkdirSync(dirname(dest), { recursive: true });
        renameSync(inside(task.src), dest);
        break;
      }
      case "copy_path":
        cpSync(inside(task.src), inside(task.dest), {
          recursive: true,
          force: task.overwrite ?? false,
        });
        break;
      case "remove_path":
        rmSync(inside(task.path), { recursive: true, force: true });
        break;
      case "ensure_dir":
        mkdirSync(inside(task.path), { recursive: true });
        break;
      case "connect_database":
        break; // the lab database is always connected
      case "query_database":
        if (task.file) sql(undefined, inside(task.file));
        else sql(task.query);
        break;
      case "waste_time":
        await Bun.sleep((task.seconds ?? 1) * 1000);
        break;
      default:
        throw new Error(`Unsupported recipe action: ${task.action}`);
    }
  }
  rmSync(inside("tmp"), { recursive: true, force: true });
  renderServerCfg();
}

// The recipe's server.cfg holds txAdmin placeholders. Keep a pristine copy and
// move the machine-specific values into generated lab.pre.cfg / lab.post.cfg.
function renderServerCfg() {
  const cfg = join(paths.serverData, "server.cfg");
  const pristine = join(paths.serverData, "server.recipe.cfg");
  if (!existsSync(pristine)) renameSync(cfg, pristine);
  const body = readFileSync(pristine, "utf8")
    .split(/\r?\n/u)
    .map((line) => (line.includes("{{") ? `# (lab) ${line}` : line))
    .join("\n");
  writeFileSync(
    cfg,
    `# Generated by lab from server.recipe.cfg. Safe to edit.\nexec lab.pre.cfg\n\n${body}\n\nexec lab.post.cfg\n`,
  );
}

const forward = (path: string) => path.replaceAll("\\", "/");

function writeGeneratedCfg() {
  const endpoint = `${settings.bind}:${settings.gamePort}`;
  writeFileSync(
    join(paths.serverData, "lab.pre.cfg"),
    [
      "# Generated by `bun lab up` from .env. Do not edit.",
      `sv_licenseKey "${settings.licenseKey}"`,
      `sv_maxclients ${settings.maxClients}`,
      `set mysql_connection_string "mysql://root:${dbPassword()}@127.0.0.1:${settings.dbPort}/${DB_NAME}?charset=utf8mb4"`,
      `endpoint_add_tcp "${endpoint}"`,
      `endpoint_add_udp "${endpoint}"`,
      'sv_master1 ""',
      `set fivem_devtoolsPort ${settings.devtoolsPort}`,
      "",
    ].join("\n"),
  );

  const links = loadLinks();
  writeFileSync(
    join(paths.serverData, "lab.post.cfg"),
    [
      "# Generated by `bun lab up`. Do not edit; use config/lab.cfg instead.",
      "add_ace resource.fivem-devtools-bridge command allow",
      ...settings.admins.map(
        (id) => `add_principal identifier.${id} group.admin`,
      ),
      // FXServer scans junctioned categories but `ensure [category]` can't resolve them.
      ...readdirSync(paths.labResources)
        .filter((entry) =>
          existsSync(join(paths.labResources, entry, "fxmanifest.lua")),
        )
        .map((entry) => `ensure ${entry}`),
      ...Object.keys(links).map((name) => `ensure ${name}`),
      `exec "${forward(join(paths.root, "config", "lab.cfg"))}"`,
      "",
    ].join("\n"),
  );
}

function isJunction(path: string) {
  try {
    return lstatSync(path).isSymbolicLink();
  } catch {
    return false;
  }
}

// `rmdir` on a junction removes only the link, never the target's files.
function removeJunction(path: string) {
  if (isJunction(path)) run("cmd", ["/c", "rmdir", path]);
  else if (existsSync(path))
    throw new Error(`${path} exists and is not a junction`);
}

function junction(link: string, target: string) {
  removeJunction(link);
  mkdirSync(dirname(link), { recursive: true });
  run("cmd", ["/c", "mklink", "/J", link, target]);
}

function removeAllJunctions() {
  removeJunction(join(paths.serverData, "resources", "[lab]"));
  const amscripts = join(paths.serverData, "resources", "[amscripts]");
  if (existsSync(amscripts))
    for (const entry of readdirSync(amscripts))
      removeJunction(join(amscripts, entry));
}

function applyLinks() {
  syncJunctions();
  writeGeneratedCfg();
}

function syncJunctions() {
  junction(join(paths.serverData, "resources", "[lab]"), paths.labResources);
  const amscripts = join(paths.serverData, "resources", "[amscripts]");
  mkdirSync(amscripts, { recursive: true });
  const links = loadLinks();
  for (const entry of readdirSync(amscripts)) {
    if (!links[entry]) removeJunction(join(amscripts, entry));
  }
  for (const [name, target] of Object.entries(links)) {
    if (!existsSync(join(target, "fxmanifest.lua"))) {
      console.warn(
        `warning: skipping ${name}; ${target} has no fxmanifest.lua`,
      );
      continue;
    }
    junction(join(amscripts, name), target);
  }
}

function bridgeUp() {
  return requestBridge("/v1/health").then(
    () => true,
    () => false,
  );
}

// FXServer runs plain JavaScript, so the bridge is bundled from src/ on every start.
async function buildBridge() {
  const result = await Bun.build({
    entrypoints: [join(paths.bridge, "src", "server.ts")],
    outdir: join(paths.bridge, "dist"),
    target: "node",
    format: "cjs",
    throw: false,
  });
  if (!result.success) fail(`bridge build failed:\n${result.logs.join("\n")}`);
}

async function fxStart() {
  if (ownedPid("fxserver"))
    fail("FXServer is already running (bun lab restart to restart it)");
  if (!settings.licenseKey)
    fail(
      "CFX_LICENSE_KEY is missing in .env (get one at https://portal.cfx.re/servers/registration-keys)",
    );
  if (!existsSync(join(paths.serverData, "server.cfg")))
    fail("server is not installed; run `bun lab install`");
  for (const port of [settings.gamePort, settings.devtoolsPort]) {
    if (await portOpen(port))
      fail(
        `port ${port} is in use (another FXServer?); change LAB_GAME_PORT / LAB_DEVTOOLS_PORT in .env`,
      );
  }
  await buildBridge();
  await startDb();
  applyLinks();
  rmSync(paths.bridgeToken, { force: true });

  const pid = startDetached(
    join(paths.fxserver, "FXServer.exe"),
    ["+set", "onesync", "on", "+exec", "server.cfg"],
    paths.serverData,
    fxLog,
    fxErrLog,
  );
  const state = loadState();
  state.pids.fxserver = pid;
  saveState(state);
  log(`FXServer starting (pid ${pid})...`);

  const ready = await waitFor(async () => {
    if (!alive(pid)) return true;
    return (await portOpen(settings.gamePort)) && (await bridgeUp());
  }, 180);
  if (!ownedPid("fxserver")) {
    log(tail(fxLog, 40).join("\n"));
    fail(`FXServer exited during startup; see ${fxLog}`);
  }
  if (!ready)
    fail(
      `FXServer did not become ready in 180s; inspect with \`bun lab logs\``,
    );
  log(
    `Ready. Connect: F8 -> connect 127.0.0.1:${settings.gamePort}   (or \`bun lab connect\`)`,
  );
}

async function fxStop() {
  const pid = ownedPid("fxserver");
  if (!pid) return;
  try {
    await requestBridge("/v1/commands", "POST", {
      command: 'quit "lab shutdown"',
    });
    await waitFor(() => !alive(pid), 10);
  } catch {
    /* fall through to kill */
  }
  if (ownedPid("fxserver")) kill(pid);
  log(`FXServer stopped (pid ${pid})`);
}

function tail(file: string, lines: number) {
  if (!existsSync(file)) return [];
  // Strip terminal escape codes so agents get plain text.
  return stripVTControlCharacters(readFileSync(file, "utf8"))
    .split(/\r?\n/u)
    .filter(Boolean)
    .slice(-lines);
}

async function ensureResource(name: string, waitMs: number) {
  await runConsole("refresh", 500);
  await runConsole(`ensure ${name}`, waitMs);
}

async function runConsole(command: string, waitMs: number) {
  const { cursor } = await requestBridge<{ cursor: string }>(
    "/v1/commands",
    "POST",
    { command },
  );
  await Bun.sleep(waitMs);
  const { entries } = await requestBridge<{ entries: LogEntry[] }>(
    `/v1/logs?limit=500&cursor=${encodeURIComponent(cursor)}`,
  );
  for (const entry of entries) log(entry.message);
}

const joinedPlayer = () => pairedClient().catch(() => undefined);

async function connectClient(timeoutSeconds: number) {
  if (!Number.isFinite(timeoutSeconds) || timeoutSeconds <= 0)
    fail("--timeout needs a number of seconds");
  if (!(await bridgeUp()))
    fail("the lab server is not running; run `bun lab up` first");
  const address = `127.0.0.1:${settings.gamePort}`;
  const alreadyJoined = await joinedPlayer();
  if (alreadyJoined) {
    log(`Already joined ${address} as player ${alreadyJoined.playerId}`);
    return;
  }

  let cursor = await readMyClientLogs().then(
    (logs) => logs.nextCursor,
    () => undefined,
  );
  let stage = "FiveM has not written a log yet";
  let connecting = false;
  let connectionError: string | undefined;
  const readProgress = async () => {
    const logs = await readMyClientLogs(cursor, 5000).catch(() => undefined);
    if (!logs) return;
    cursor = logs.nextCursor;
    for (const line of logs.lines) {
      const launcher = line.match(/"launchState":"(\w+)"/u)?.[1];
      const progress = line.match(/OnConnectionProgress: (.+)/u)?.[1];
      if (launcher) stage = `Rockstar launcher: ${launcher}`;
      if (progress) {
        connecting = true;
        stage = progress;
      }
      connectionError ??= line.match(
        /OnConnectionError: .+|Error: This application should be launched directly.+/u,
      )?.[0];
    }
  };
  const sendConnect = async () => {
    const { output } = await runClientCommand(`connect ${address}`);
    if (output.includes("Ignoring ConnectTo"))
      fail(
        "FiveM is already connected or connecting to a server; run `bun lab client disconnect`, then retry",
      );
  };

  if (await portOpen(CLIENT_CONSOLE_PORT)) {
    log(`FiveM is running; connecting to ${address}...`);
    await sendConnect();
    connecting = true;
  } else {
    log(`Launching FiveM -> ${address}...`);
    // FiveM refuses to start the game unless the Windows shell launched it.
    // explorer.exe exits with 1 even when it opens the link.
    spawnSync("explorer.exe", [`fivem://connect/${address}`]);
  }

  let consoleOpenSince: number | undefined;
  await waitFor(async () => {
    await readProgress();
    if (connectionError) return true;
    if (await joinedPlayer()) return true;
    if (!connecting && (await portOpen(CLIENT_CONSOLE_PORT))) {
      consoleOpenSince ??= Date.now();
      // The launch link normally connects by itself soon after the console opens.
      if (Date.now() - consoleOpenSince > 30_000) {
        log("The launch link did not connect; sending the connect command...");
        await sendConnect();
        connecting = true;
      }
    }
    return false;
  }, timeoutSeconds);
  const player = await joinedPlayer();
  if (player) log(`Joined ${address} as player ${player.playerId}`);
  else if (connectionError) fail(`FiveM could not join: ${connectionError}`);
  else
    fail(
      `FiveM did not join within ${timeoutSeconds}s. Last stage: ${stage}. If the Rockstar launcher is asking for a sign-in, sign in and retry.`,
    );
}

async function install() {
  if (!existsSync(join(paths.root, ".env")))
    cpSync(join(paths.root, ".env.example"), join(paths.root, ".env"));
  const state = loadState();
  await installFxServer(state);
  await installMariaDb(state);
  if (state.recipeInstalledAt && !flags.has("--force")) {
    log(
      `Recipe already installed at ${state.recipeInstalledAt} (use \`bun lab reset --yes\` for a fresh one).`,
    );
  } else {
    await startDb();
    await runRecipe();
    const fresh = loadState();
    fresh.recipeInstalledAt = new Date().toISOString();
    saveState(fresh);
  }
  log(
    settings.licenseKey
      ? "Installed. Next: bun lab up"
      : "Installed. Add CFX_LICENSE_KEY to .env, then: bun lab up",
  );
}

const VALUE_OPTIONS = new Set([
  "name",
  "wait",
  "tail",
  "grep",
  "file",
  "timeout",
]);
const flags = new Set<string>();
const values = new Map<string, string>();
const positional: string[] = [];
for (let index = 3; index < process.argv.length; index += 1) {
  const arg = process.argv[index]!;
  if (!arg.startsWith("--")) positional.push(arg);
  else if (VALUE_OPTIONS.has(arg.slice(2)))
    values.set(arg.slice(2), process.argv[++index] ?? "");
  else flags.add(arg);
}
const option = (name: string) => values.get(name);

const commands = {
  install: [
    "Download FXServer + MariaDB and run the Qbox recipe (idempotent)",
    install,
  ],
  up: ["Start MariaDB + FXServer and wait until ready", fxStart],
  down: [
    "Stop FXServer and MariaDB (keeps all data)",
    async () => {
      await fxStop();
      stopDb();
    },
  ],
  restart: [
    "Restart FXServer (picks up cfg and link changes)",
    async () => {
      await fxStop();
      await fxStart();
    },
  ],
  status: [
    "Show process, port and bridge health",
    async () => {
      const state = loadState();
      const fx = ownedPid("fxserver"),
        db = ownedPid("mariadb");
      const status = {
        installed: Boolean(state.recipeInstalledAt),
        fxserver: fx
          ? {
              pid: fx,
              build: state.fxserverBuild,
              game: await portOpen(settings.gamePort),
              bridge: await bridgeUp(),
            }
          : null,
        mariadb: db
          ? { pid: db, version: state.mariadbVersion, port: settings.dbPort }
          : null,
        connect: `127.0.0.1:${settings.gamePort}`,
        links: loadLinks(),
      };
      log(JSON.stringify(status, null, 2));
    },
  ],
  logs: [
    "Server log tail. --tail N, --grep REGEX, --err (stderr log), --db",
    () => {
      const file = flags.has("--db")
        ? join(paths.logs, "mariadb.error.log")
        : flags.has("--err")
          ? fxErrLog
          : fxLog;
      const grep = option("grep");
      const pattern = grep ? new RegExp(grep, "iu") : undefined;
      const lines = tail(file, Infinity);
      const shown = (
        pattern ? lines.filter((line) => pattern.test(line)) : lines
      ).slice(-Number(option("tail") ?? 150));
      log(shown.join("\n") || `(no output in ${file})`);
    },
  ],
  cmd: [
    'Run a server console command and print its output: cmd "ensure my_res"',
    async () => {
      const command = positional.join(" ");
      if (!command) fail('usage: bun lab cmd "<console command>" [--wait ms]');
      await runConsole(command, Number(option("wait") ?? 1500));
    },
  ],
  ensure: [
    "Refresh + (re)start a resource and print its log output: ensure <name>",
    async () => {
      const name = positional[0] ?? fail("usage: bun lab ensure <resource>");
      await ensureResource(name, Number(option("wait") ?? 2500));
    },
  ],
  link: [
    "Mount a resource folder into [amscripts]: link <path> [--name n]",
    async () => {
      const target = resolve(
        positional[0] ??
          fail("usage: bun lab link <path-to-resource> [--name name]"),
      );
      if (!existsSync(join(target, "fxmanifest.lua")))
        fail(`${target} has no fxmanifest.lua`);
      const name = option("name") ?? basename(target);
      const links = loadLinks();
      links[name] = target;
      saveLinks(links);
      log(`Linked ${name} -> ${target}`);
      if (ownedPid("fxserver") && existsSync(paths.serverData)) {
        applyLinks();
        await ensureResource(name, 2500);
      }
    },
  ],
  unlink: [
    "Remove a linked resource: unlink <name>",
    async () => {
      const name = positional[0] ?? fail("usage: bun lab unlink <name>");
      const links = loadLinks();
      if (!links[name]) fail(`${name} is not linked`);
      if (ownedPid("fxserver"))
        await runConsole(`stop ${name}`, 500).catch(() => undefined);
      delete links[name];
      saveLinks(links);
      if (existsSync(paths.serverData)) applyLinks();
      log(`Unlinked ${name}`);
    },
  ],
  sql: [
    'Query the qbox database: sql "SELECT ..." | sql --file x.sql',
    () => {
      const file = option("file");
      log(
        sql(
          file ? undefined : positional.join(" "),
          file ? resolve(file) : undefined,
        ),
      );
    },
  ],
  connect: [
    "Join the lab server with the local FiveM client, launching it if needed. --timeout seconds",
    () =>
      connectClient(Number(option("timeout") ?? 240)).finally(() =>
        nui.close(),
      ),
  ],
  client: [
    'Run an F8 command in the local FiveM client and print its output: client "disconnect" [--wait ms]',
    async () => {
      const command = positional.join(" ");
      if (!command)
        fail('usage: bun lab client "<console command>" [--wait ms]');
      const { output } = await runClientCommand(
        command,
        Number(option("wait") ?? 1500),
      );
      log(output || "(no output)");
    },
  ],
  verify: [
    "Health checks: processes, ports, dynamic.json, bridge, qbx_core",
    async () => {
      const checks: [string, boolean][] = [];
      checks.push(["mariadb running", Boolean(ownedPid("mariadb"))]);
      checks.push(["fxserver running", Boolean(ownedPid("fxserver"))]);
      checks.push([
        `game tcp ${settings.gamePort}`,
        await portOpen(settings.gamePort),
      ]);
      const dynamic = await fetch(
        `http://127.0.0.1:${settings.gamePort}/dynamic.json`,
        { signal: AbortSignal.timeout(3000) },
      )
        .then((response) => response.ok)
        .catch(() => false);
      checks.push(["dynamic.json", dynamic]);
      checks.push(["devtools bridge", await bridgeUp()]);
      let resources: { name: string; state: string }[] = [];
      try {
        resources = (
          await requestBridge<{ resources: typeof resources }>("/v1/resources")
        ).resources;
      } catch {
        /* reported below */
      }
      for (const name of [
        "oxmysql",
        "ox_lib",
        "qbx_core",
        "ox_inventory",
        ...Object.keys(loadLinks()),
      ]) {
        checks.push([
          `${name} started`,
          resources.some(
            (entry) => entry.name === name && entry.state === "started",
          ),
        ]);
      }
      for (const [label, ok] of checks) log(`${ok ? "ok  " : "FAIL"} ${label}`);
      if (checks.some(([, ok]) => !ok)) process.exit(1);
    },
  ],
  reset: [
    "Wipe server-data + database and reinstall (keeps downloads). Needs --yes",
    async () => {
      if (!flags.has("--yes"))
        fail("reset deletes the server files and database; rerun with --yes");
      await fxStop();
      stopDb();
      await waitFor(() => !ownedPid("mariadb"), 15);
      removeAllJunctions();
      for (const dir of [paths.serverData, paths.dbData])
        rmSync(dir, { recursive: true, force: true });
      const state = loadState();
      delete state.recipeInstalledAt;
      delete state.dbPassword;
      saveState(state);
      await install();
    },
  ],
  help: [
    "Show this help",
    () => {
      log("lab: bun lab <command>\n");
      for (const [name, [description]] of Object.entries(commands))
        log(`  ${name.padEnd(9)} ${description}`);
    },
  ],
} satisfies Record<string, [string, () => Promise<void> | void]>;

const name = process.argv[2] ?? "help";
const entry =
  Object.entries(commands).find(([key]) => key === name)?.[1] ??
  fail(`unknown command '${name}' (bun lab help)`);
try {
  await entry[1]();
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}
