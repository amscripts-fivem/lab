import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { createServer } from "./server.ts";

console.error("lab devtools MCP (stdio)");
void serveStdio(() => createServer());
