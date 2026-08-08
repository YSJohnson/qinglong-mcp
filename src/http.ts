import type { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import express from "express";
import { randomUUID } from "node:crypto";

/**
 * Start the MCP server over HTTP (Streamable HTTP transport) on /mcp.
 * Enables multiple remote MCP clients (Claude Desktop, Cursor, WorkBuddy, …)
 * to share one running instance. Keep the port private or add a reverse
 * proxy with auth before exposing it publicly.
 */
export async function startHttpServer(server: Server, port: number): Promise<void> {
  const app = express();
  app.use(express.json({ limit: "10mb" }));

  const transports = new Map<string, StreamableHTTPServerTransport>();

  app.get("/mcp", (_req, res) => {
    res.status(405).json({ error: "Method not allowed. Use POST for MCP requests." });
  });

  app.post("/mcp", async (req, res) => {
    const sessionId = req.headers["mcp-session-id"] as string | undefined;
    let transport: StreamableHTTPServerTransport | undefined;

    if (sessionId) {
      transport = transports.get(sessionId);
      if (!transport) {
        res.status(400).json({ error: `Unknown session: ${sessionId}` });
        return;
      }
    } else {
      transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => randomUUID(),
      });
      await server.connect(transport);
    }

    await transport.handleRequest(req, res, req.body);

    const id = transport.sessionId ?? sessionId;
    if (id && !transports.has(id)) {
      transports.set(id, transport);
    }
  });

  app.delete("/mcp", async (req, res) => {
    const sessionId = req.headers["mcp-session-id"] as string | undefined;
    if (!sessionId) {
      res.status(400).json({ error: "Missing mcp-session-id header" });
      return;
    }
    const transport = transports.get(sessionId);
    if (transport) {
      await transport.close();
      transports.delete(sessionId);
    }
    res.status(200).json({});
  });

  await new Promise<void>((resolve) => app.listen(port, resolve));
}
