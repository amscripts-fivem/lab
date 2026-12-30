import { McpServer } from "@modelcontextprotocol/server";
import { ResultAsync } from "neverthrow";
import * as z from "zod/v4";

import { requestBridge } from "./bridge.ts";
import { runClientCommand } from "./client-console.ts";
import { readMyClientLogs } from "./client-logs.ts";
import { captureClientView } from "./client-view.ts";
import {
  captureNui,
  getNuiLogs,
  inspectNui,
  interactNui,
  listNui,
} from "./nui.ts";
import { runInventorySmoke } from "./scenario.ts";

async function run<T>(operation: () => Promise<T>) {
  const result = await ResultAsync.fromPromise(operation(), (cause) =>
    cause instanceof Error ? cause : new Error(String(cause)),
  );
  return result.match(
    (value) => ({
      content: [{ type: "text" as const, text: JSON.stringify(value) }],
      structuredContent: value,
    }),
    (error) => ({
      isError: true,
      content: [{ type: "text" as const, text: error.message }],
    }),
  );
}

export function createServer(): McpServer {
  const server = new McpServer({ name: "fivem-devtools", version: "0.1.0" });

  server.registerTool(
    "get_server_logs",
    {
      description:
        "Read recent FXServer console lines or continue from a returned cursor.",
      inputSchema: z.object({
        cursor: z.string().optional(),
        limit: z.number().int().min(1).max(500).default(100),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ cursor, limit }) =>
      run(() =>
        requestBridge(
          `/v1/logs?limit=${limit}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`,
        ),
      ),
  );

  server.registerTool(
    "get_my_client_logs",
    {
      description:
        "Read the local FiveM client log on the machine running this MCP. This is your client, not another player's.",
      inputSchema: z.object({
        cursor: z.string().optional(),
        limit: z.number().int().min(1).max(500).default(100),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ cursor, limit }) => run(() => readMyClientLogs(cursor, limit)),
  );

  server.registerTool(
    "list_resources",
    {
      description:
        "List FXServer resources and their current states on the lab server.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
    },
    async () => run(() => requestBridge("/v1/resources")),
  );

  server.registerTool(
    "manage_resource",
    {
      description:
        "Start, stop, restart, or ensure one resource on the lab server. Returns a log cursor for checking the result.",
      inputSchema: z.object({
        name: z.string().min(1),
        action: z.enum(["start", "stop", "restart", "ensure"]),
      }),
      annotations: { destructiveHint: true },
    },
    async ({ name, action }) =>
      run(() =>
        requestBridge(
          `/v1/resources/${encodeURIComponent(name)}/${action}`,
          "POST",
        ),
      ),
  );

  server.registerTool(
    "refresh_resources",
    {
      description:
        "Rescan FXServer resource manifests. Returns a log cursor for checking the result.",
      inputSchema: z.object({}),
      annotations: { destructiveHint: true },
    },
    async () => run(() => requestBridge("/v1/resources/refresh", "POST")),
  );

  server.registerTool(
    "run_server_command",
    {
      description:
        "Execute one FXServer console command on the lab server. Returns a log cursor for checking output.",
      inputSchema: z.object({ command: z.string().min(1).max(2048) }),
      annotations: { destructiveHint: true },
    },
    async ({ command }) =>
      run(() => requestBridge("/v1/commands", "POST", { command })),
  );

  server.registerTool(
    "run_client_command",
    {
      description:
        "Execute one F8 console command in the local FiveM client, such as `connect 127.0.0.1:30120`, `disconnect` or a client command registered by a resource. Returns everything the client console printed during waitMs. Unknown commands print nothing.",
      inputSchema: z.object({
        command: z.string().min(1).max(2048),
        waitMs: z.number().int().min(100).max(30_000).default(1500),
      }),
      annotations: { destructiveHint: true },
    },
    async ({ command, waitMs }) => run(() => runClientCommand(command, waitMs)),
  );

  server.registerTool(
    "list_nui",
    {
      description:
        "List the resource UI frames in the local FiveM client's Chromium debugger.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
    },
    async () => run(() => listNui()),
  );

  server.registerTool(
    "inspect_nui",
    {
      description:
        "Inspect visible text and bounded DOM elements in one FiveM resource UI.",
      inputSchema: z.object({
        resource: z.string().min(1),
        selector: z.string().max(500).optional(),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ resource, selector }) => run(() => inspectNui(resource, selector)),
  );

  server.registerTool(
    "get_nui_logs",
    {
      description:
        "Read captured NUI console errors, JavaScript exceptions, and network failures.",
      inputSchema: z.object({
        cursor: z.string().optional(),
        limit: z.number().int().min(1).max(500).default(100),
        resource: z.string().optional(),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ cursor, limit, resource }) =>
      run(() => getNuiLogs(cursor, limit, resource)),
  );

  server.registerTool(
    "interact_nui",
    {
      description:
        "Use real Chromium input to click, type, press a key, scroll, or drag within one visible resource UI.",
      inputSchema: z.object({
        resource: z.string().min(1),
        action: z.enum(["click", "type", "key", "scroll", "drag"]),
        selector: z.string().max(500).optional(),
        toSelector: z.string().max(500).optional(),
        text: z.string().max(1000).optional(),
        key: z.string().optional(),
      }),
      annotations: { destructiveHint: true },
    },
    async (input) => run(() => interactNui(input)),
  );

  server.registerTool(
    "capture_nui",
    {
      description:
        "Capture the locally connected FiveM client's composed NUI as an image.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
    },
    async () => {
      const result = await ResultAsync.fromPromise(captureNui(), (cause) =>
        cause instanceof Error ? cause : new Error(String(cause)),
      );
      return result.match(
        (image) => ({ content: [{ type: "image" as const, ...image }] }),
        (error) => ({
          isError: true,
          content: [{ type: "text" as const, text: error.message }],
        }),
      );
    },
  );

  server.registerTool(
    "capture_client_view",
    {
      description:
        "Capture the visible local FiveM window, including the game and composed NUI. FiveM must be in the foreground.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
    },
    async () => {
      const result = await ResultAsync.fromPromise(
        captureClientView(),
        (cause) => (cause instanceof Error ? cause : new Error(String(cause))),
      );
      return result.match(
        (image) => ({ content: [{ type: "image" as const, ...image }] }),
        (error) => ({
          isError: true,
          content: [{ type: "text" as const, text: error.message }],
        }),
      );
    },
  );

  server.registerTool(
    "run_client_scenario",
    {
      description:
        "Run a temporary inventory drag test on the locally paired player, verify the FXServer item move, and clean up the fixture.",
      inputSchema: z.object({ scenario: z.literal("inventory_smoke") }),
      annotations: { destructiveHint: true },
    },
    async () => run(() => runInventorySmoke()),
  );

  return server;
}
