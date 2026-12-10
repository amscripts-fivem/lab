// Drives a lab instance's devtools MCP over stdio. Usage is documented in ../SKILL.md.
//   bun mcp.ts <instance-dir> list
//   bun mcp.ts <instance-dir> call <tool> ['{"json":"args"}']
import { join } from "node:path";

const [dir, action, tool, rawArgs] = process.argv.slice(2);
if (
  !dir ||
  (action !== "list" && action !== "call") ||
  (action === "call" && !tool)
) {
  console.error(
    "usage: bun mcp.ts <instance-dir> list | call <tool> [json-args]",
  );
  process.exit(2);
}

const server = Bun.spawn(
  ["bun", join(dir, "tools", "devtools-mcp", "index.ts")],
  {
    cwd: dir,
    stdin: "pipe",
    stdout: "pipe",
    stderr: "ignore",
  },
);
const reader = server.stdout.getReader();
const decoder = new TextDecoder();
let buffer = "";
let nextId = 0;

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

async function rpc(method: string, params: { [key: string]: Json }) {
  const id = ++nextId;
  server.stdin.write(
    `${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`,
  );
  while (true) {
    const newline = buffer.indexOf("\n");
    if (newline >= 0) {
      const message = JSON.parse(buffer.slice(0, newline));
      buffer = buffer.slice(newline + 1);
      if (message.id === id) return message;
      continue;
    }
    const { value, done } = await reader.read();
    if (done) throw new Error("MCP server exited");
    buffer += decoder.decode(value);
  }
}

let exitCode = 0;
try {
  await rpc("initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "lab-verify", version: "1" },
  });
  server.stdin.write(
    `${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`,
  );
  if (action === "list") {
    const response = await rpc("tools/list", {});
    for (const entry of response.result.tools) console.log(entry.name);
  } else {
    const response = await rpc("tools/call", {
      name: tool,
      arguments: rawArgs ? JSON.parse(rawArgs) : {},
    });
    if (response.error) throw new Error(JSON.stringify(response.error));
    for (const part of response.result.content) {
      console.log(
        part.type === "text"
          ? part.text
          : `[${part.type} ${part.mimeType ?? ""}, ${part.data?.length ?? 0} chars]`,
      );
    }
    if (response.result.isError) exitCode = 1;
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  exitCode = 1;
} finally {
  server.kill();
}
process.exit(exitCode);
