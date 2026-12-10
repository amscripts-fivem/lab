// Shared settings for the lab CLI and the devtools MCP.
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dir, "..");

function loadEnv() {
  const file = join(root, ".env");
  const values = new Map<string, string>();
  if (!existsSync(file)) return values;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/u)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/u);
    if (match)
      values.set(match[1]!, match[2]!.replace(/^(["'])(.*)\1$/u, "$2"));
  }
  return values;
}

const fileEnv = loadEnv();
const env = (name: string, fallback = ""): string =>
  process.env[name] ?? fileEnv.get(name) ?? fallback;

export const settings = {
  licenseKey: env("CFX_LICENSE_KEY"),
  bind: env("LAB_BIND", "127.0.0.1"),
  gamePort: Number(env("LAB_GAME_PORT", "30120")),
  dbPort: Number(env("LAB_DB_PORT", "3307")),
  devtoolsPort: Number(env("LAB_DEVTOOLS_PORT", "3848")),
  maxClients: Number(env("LAB_MAX_CLIENTS", "8")),
  admins: env("LAB_ADMINS")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean),
  recipe: env(
    "LAB_RECIPE",
    "https://raw.githubusercontent.com/Qbox-project/txAdminRecipe/main/qbox.yaml",
  ),
  fxChannel: env("LAB_FXSERVER", "recommended"),
  mariadbSeries: env("LAB_MARIADB_SERIES", "11.4"),
  githubToken: env("GITHUB_TOKEN"),
};

const bridgeDir = join(root, "resources", "fivem-devtools-bridge");

export const paths = {
  root,
  runtime: join(root, "runtime"),
  downloads: join(root, "runtime", "downloads"),
  fxserver: join(root, "runtime", "fxserver"),
  mariadb: join(root, "runtime", "mariadb"),
  dbData: join(root, "runtime", "db"),
  serverData: join(root, "runtime", "server-data"),
  logs: join(root, "runtime", "logs"),
  state: join(root, "runtime", "state.json"),
  links: join(root, "lab.links.json"),
  labResources: join(root, "resources"),
  bridge: bridgeDir,
  bridgeToken: join(bridgeDir, ".devtools-token"),
};
