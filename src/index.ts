#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { loadConfig } from "./config.js";
import { QinglongClient } from "./client.js";
import { defineTools } from "./tools.js";
import { startHttpServer } from "./http.js";

const VERSION = "0.1.0";

async function main(): Promise<void> {
  const cfg = loadConfig(process.env);
  const client = new QinglongClient(cfg);
  const tools = defineTools(client);

  const server = new Server(
    { name: "qinglong-mcp", version: VERSION },
    { capabilities: { tools: {} } },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: tools.map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: t.inputSchema,
    })),
  }));

  server.setRequestHandler(CallToolRequestSchema, async (req) => {
    const tool = tools.find((t) => t.name === req.params.name);
    if (!tool) {
      return {
        content: [{ type: "text", text: `Unknown tool: ${req.params.name}` }],
        isError: true,
      };
    }
    try {
      const args = (req.params.arguments ?? {}) as Record<string, any>;
      const result = await tool.handler(args);
      const text =
        typeof result === "string"
          ? result
          : JSON.stringify(result, null, 2);
      return { content: [{ type: "text", text }] };
    } catch (err) {
      return {
        content: [{ type: "text", text: `Error: ${(err as Error).message ?? String(err)}` }],
        isError: true,
      };
    }
  });

  const argv = process.argv;
  const transportIdx = argv.indexOf("--transport");
  const transport = transportIdx !== -1 ? argv[transportIdx + 1] : "stdio";

  if (transport === "http" || transport === "sse") {
    const portIdx = argv.indexOf("--port");
    const port = portIdx !== -1 ? Number(argv[portIdx + 1]) : 3000;
    await startHttpServer(server, port);
    console.error(`qinglong-mcp HTTP server listening on http://0.0.0.0:${port}/mcp`);
  } else {
    const stdio = new StdioServerTransport();
    await server.connect(stdio);
    console.error("qinglong-mcp (stdio) started");
  }
}

main().catch((err) => {
  console.error(`Fatal: ${(err as Error).message ?? err}`);
  process.exit(1);
});
