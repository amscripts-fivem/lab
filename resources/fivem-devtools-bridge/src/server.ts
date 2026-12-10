import http, { type IncomingMessage, type ServerResponse } from "node:http";
import { randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { fromThrowable, ResultAsync } from "neverthrow";

type LogEntry = {
  cursor: string;
  sequence: number;
  timestamp: number;
  channel: string;
  message: string;
};

type ResourceEntry = { name: string; state: string };
type Response = ServerResponse<IncomingMessage>;

class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

const resourceName = GetCurrentResourceName();
const port = Number(GetConvar("fivem_devtoolsPort", "3848"));
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("fivem_devtoolsPort must be a valid port");
}

const token = randomBytes(32).toString("hex");
const tokenPath = join(GetResourcePath(resourceName), ".devtools-token");
writeFileSync(tokenPath, token + "\n", { mode: 0o600 });

const bootId = randomUUID();
const clientSessions = new Map<number, string>();
const inventoryScenarios = new Map<
  string,
  { playerId: number; inventoryId: string; expiresAt: number }
>();
const logs: LogEntry[] = [];
let sequence = 0;

function cursor(): string {
  return `${bootId}:${sequence}`;
}

function appendLog(channel: string, message: string): void {
  const lines = message.slice(-65_536).split(/\r?\n/u);
  for (const line of lines) {
    if (!line) continue;
    sequence += 1;
    logs.push({
      cursor: cursor(),
      sequence,
      timestamp: Date.now(),
      channel,
      message: line.slice(0, 16_384),
    });
  }
  if (logs.length > 3000) logs.splice(0, logs.length - 3000);
}

function authorized(request: IncomingMessage): boolean {
  const supplied = request.headers.authorization;
  if (!supplied?.startsWith("Bearer ")) return false;
  const actual = Buffer.from(supplied.slice(7));
  const expected = Buffer.from(token);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function respond(response: Response, status: number, body: unknown): void {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(body));
}

function resources(): ResourceEntry[] {
  const items: ResourceEntry[] = [];
  for (let index = 0; index < GetNumResources(); index += 1) {
    const name = GetResourceByFindIndex(index);
    if (name) items.push({ name, state: GetResourceState(name) });
  }
  return items.sort((left, right) => left.name.localeCompare(right.name));
}

function onGameThread<T>(operation: () => T): Promise<T> {
  return new Promise((resolve, reject) => {
    setImmediate(() => {
      const result = fromThrowable(operation, (cause) =>
        cause instanceof Error ? cause : new Error(String(cause)),
      )();
      result.match(resolve, reject);
    });
  });
}

async function readCommand(request: IncomingMessage): Promise<string> {
  let content = "";
  for await (const chunk of request) {
    content += String(chunk);
    if (content.length > 4096) throw new HttpError("Request too large", 413);
  }
  const parsed = fromThrowable(
    () => JSON.parse(content) as { command?: unknown },
    () => new HttpError("Invalid JSON", 400),
  )();
  if (parsed.isErr()) throw parsed.error;
  const command = parsed.value.command;
  if (
    typeof command !== "string" ||
    !command.trim() ||
    command.length > 2048 ||
    /[\r\n]/u.test(command)
  ) {
    throw new HttpError("Expected a single server command", 400);
  }
  return command.trim();
}

async function readJson(
  request: IncomingMessage,
): Promise<Record<string, unknown>> {
  let content = "";
  for await (const chunk of request) {
    content += String(chunk);
    if (content.length > 4096) throw new HttpError("Request too large", 413);
  }
  const parsed = fromThrowable(
    () => JSON.parse(content) as unknown,
    () => new HttpError("Invalid JSON", 400),
  )();
  if (parsed.isErr()) throw parsed.error;
  if (
    !parsed.value ||
    typeof parsed.value !== "object" ||
    Array.isArray(parsed.value)
  )
    throw new HttpError("Expected JSON object", 400);
  return parsed.value as Record<string, unknown>;
}

function scenarioInventory(runId: string): {
  playerId: number;
  inventoryId: string;
  expiresAt: number;
} {
  const scenario = inventoryScenarios.get(runId);
  if (!scenario) throw new HttpError("Unknown inventory scenario", 404);
  return scenario;
}

function inventorySlots(
  inventoryId: string,
): { slot: number; name: string; count: number; tagged: boolean }[] {
  const inventory = exports.ox_inventory.GetInventory(inventoryId) as
    | {
        items?: Record<
          string,
          {
            slot?: number;
            name?: string;
            count?: number;
            metadata?: Record<string, unknown>;
          }
        >;
      }
    | undefined;
  if (!inventory) throw new HttpError("Temporary inventory has closed", 409);
  return Object.values(inventory.items ?? {})
    .filter((item) => item?.name)
    .map((item) => ({
      slot: Number(item.slot),
      name: String(item.name),
      count: Number(item.count),
      tagged: item.metadata?.fivemDevtools === true,
    }))
    .sort((a, b) => a.slot - b.slot);
}

async function handle(
  request: IncomingMessage,
  response: Response,
): Promise<void> {
  if (!authorized(request)) {
    respond(response, 401, { error: "Unauthorized" });
    return;
  }

  const url = new URL(request.url ?? "/", `http://127.0.0.1:${port}`);
  if (request.method === "GET" && url.pathname === "/v1/health") {
    respond(response, 200, {
      name: resourceName,
      bootId,
      server: GetConvar("sv_projectName", "FXServer"),
      cursor: cursor(),
    });
    return;
  }

  if (request.method === "GET" && url.pathname === "/v1/logs") {
    const limit = Number(url.searchParams.get("limit") ?? "100");
    if (!Number.isInteger(limit) || limit < 1 || limit > 500) {
      throw new HttpError("limit must be between 1 and 500", 400);
    }
    const after = url.searchParams.get("cursor");
    const match = after?.match(/^([0-9a-f-]+):(\d+)$/u);
    if (after && !match) throw new HttpError("Invalid cursor", 400);
    const reset = Boolean(match && match[1] !== bootId);
    const selected =
      match && !reset
        ? logs
            .filter((entry) => entry.sequence > Number(match[2]))
            .slice(0, limit)
        : logs.slice(-limit);
    respond(response, 200, {
      entries: selected,
      nextCursor: selected.at(-1)?.cursor ?? cursor(),
      reset,
      dropped: Boolean(
        match &&
        !reset &&
        selected.length &&
        selected[0]!.sequence > Number(match[2]) + 1,
      ),
    });
    return;
  }

  if (request.method === "GET" && url.pathname === "/v1/resources") {
    respond(response, 200, {
      resources: await onGameThread(resources),
      cursor: cursor(),
    });
    return;
  }

  if (request.method === "GET" && url.pathname === "/v1/clients/session") {
    const nonce = url.searchParams.get("nonce");
    const player = [...clientSessions].find(([, value]) => value === nonce);
    if (!player)
      throw new HttpError(
        "Local FiveM client is not connected to this deployment",
        404,
      );
    respond(response, 200, {
      playerId: player[0],
      playerName: GetPlayerName(String(player[0])),
      bootId,
    });
    return;
  }

  if (
    request.method === "POST" &&
    url.pathname === "/v1/scenarios/inventory/start"
  ) {
    const body = await readJson(request);
    const player = [...clientSessions].find(
      ([, nonce]) => nonce === body.nonce,
    );
    if (!player)
      throw new HttpError(
        "Local FiveM client is not connected to this deployment",
        404,
      );
    if (GetResourceState("ox_inventory") !== "started")
      throw new HttpError("ox_inventory is not started", 409);
    const runId = randomUUID();
    const inventoryId = await onGameThread(() => {
      const id = exports.ox_inventory.CreateTemporaryStash({
        label: `DevTools ${runId.slice(0, 8)}`,
        slots: 5,
        maxWeight: 10000,
        items: [["water", 1, { fivemDevtools: true, runId }]],
      }) as string | undefined;
      if (!id) throw new Error("Could not create temporary inventory");
      const opened = exports.ox_inventory.forceOpenInventory(
        player[0],
        "stash",
        id,
      ) as string | undefined;
      if (!opened) {
        exports.ox_inventory.RemoveInventory(id);
        throw new Error(
          "Could not open temporary inventory for the connected player",
        );
      }
      return id;
    });
    inventoryScenarios.set(runId, {
      playerId: player[0],
      inventoryId,
      expiresAt: Date.now() + 5 * 60_000,
    });
    setTimeout(() => {
      const scenario = inventoryScenarios.get(runId);
      if (scenario && Date.now() >= scenario.expiresAt) {
        inventoryScenarios.delete(runId);
        void onGameThread(() =>
          exports.ox_inventory.RemoveInventory(scenario.inventoryId),
        );
      }
    }, 5 * 60_000).unref();
    respond(response, 200, {
      runId,
      inventoryId,
      playerId: player[0],
      slots: await onGameThread(() => inventorySlots(inventoryId)),
    });
    return;
  }

  const scenarioRoute = url.pathname.match(
    /^\/v1\/scenarios\/inventory\/([0-9a-f-]+)\/(inspect|cleanup)$/u,
  );
  if (scenarioRoute) {
    const runId = scenarioRoute[1]!;
    const scenario = scenarioInventory(runId);
    if (request.method === "GET" && scenarioRoute[2] === "inspect") {
      respond(response, 200, {
        runId,
        inventoryId: scenario.inventoryId,
        playerId: scenario.playerId,
        slots: await onGameThread(() => inventorySlots(scenario.inventoryId)),
      });
      return;
    }
    if (request.method === "POST" && scenarioRoute[2] === "cleanup") {
      inventoryScenarios.delete(runId);
      await onGameThread(() =>
        exports.ox_inventory.RemoveInventory(scenario.inventoryId),
      );
      respond(response, 200, { runId, cleaned: true });
      return;
    }
  }

  const action = url.pathname.match(
    /^\/v1\/resources\/([^/]+)\/(start|stop|restart|ensure)$/u,
  );
  if (request.method === "POST" && action) {
    const name = decodeURIComponent(action[1]!);
    const verb = action[2]!;
    if (name === resourceName)
      throw new HttpError("The bridge cannot control itself", 409);
    const known = await onGameThread(resources);
    if (!known.some((entry) => entry.name === name))
      throw new HttpError("Unknown resource", 404);
    const before = cursor();
    await onGameThread(() => ExecuteCommand(`${verb} ${name}`));
    respond(response, 202, {
      accepted: true,
      name,
      action: verb,
      cursor: before,
    });
    return;
  }

  if (request.method === "POST" && url.pathname === "/v1/resources/refresh") {
    const before = cursor();
    await onGameThread(() => ExecuteCommand("refresh"));
    respond(response, 202, { accepted: true, cursor: before });
    return;
  }

  if (request.method === "POST" && url.pathname === "/v1/commands") {
    const command = await readCommand(request);
    // Controlling the bridge from inside its own request handler crashes FXServer.
    const targetsSelf = command
      .split(";")
      .some(
        (part) =>
          part.trim().split(/\s+/u)[1]?.replaceAll('"', "").toLowerCase() ===
          resourceName.toLowerCase(),
      );
    if (targetsSelf)
      throw new HttpError(
        "The bridge cannot control itself; use `bun lab restart`",
        409,
      );
    const before = cursor();
    await onGameThread(() => ExecuteCommand(command));
    respond(response, 202, { accepted: true, cursor: before });
    return;
  }

  throw new HttpError("Not found", 404);
}

const server = http.createServer((request, response) => {
  ResultAsync.fromPromise(handle(request, response), (cause) =>
    cause instanceof Error ? cause : new Error(String(cause)),
  ).match(
    () => undefined,
    (error) => {
      console.error(`[fivem-devtools] ${error.stack ?? error.message}`);
      if (!response.headersSent) {
        respond(response, error instanceof HttpError ? error.status : 500, {
          error: error.message,
        });
      } else {
        response.end();
      }
    },
  );
});

on("fivem-devtools:console", (channel: unknown, message: unknown) => {
  appendLog(String(channel), String(message));
});
onNet("fivem-devtools:registerClient", () => {
  const playerId = Number(source);
  if (!Number.isInteger(playerId) || playerId < 1) return;
  const nonce = randomBytes(32).toString("hex");
  clientSessions.set(playerId, nonce);
  emitNet("fivem-devtools:session", playerId, { nonce, bootId });
});
on("playerDropped", () => {
  const playerId = Number(source);
  if (Number.isInteger(playerId)) {
    clientSessions.delete(playerId);
    for (const [runId, scenario] of inventoryScenarios) {
      if (scenario.playerId !== playerId) continue;
      inventoryScenarios.delete(runId);
      void onGameThread(() =>
        exports.ox_inventory.RemoveInventory(scenario.inventoryId),
      );
    }
  }
});
on("onResourceStop", (name: unknown) => {
  if (name === resourceName) {
    for (const scenario of inventoryScenarios.values()) {
      try {
        exports.ox_inventory.RemoveInventory(scenario.inventoryId);
      } catch {}
    }
    inventoryScenarios.clear();
    server.close();
  }
});

setImmediate(() => {
  server.listen(port, "127.0.0.1", () => {
    console.info(`[fivem-devtools] listening on 127.0.0.1:${port}`);
  });
});
