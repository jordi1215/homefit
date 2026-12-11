import { createServer as createHttpServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { health } from "./health.js";
import { handleMcp, readJsonBody } from "./http.js";

/** Local server: POST /mcp, GET /health. Port 0 picks a free port (tests). */
export async function startServer(port = Number(process.env.PORT ?? 3000)): Promise<{ url: string; server: Server; close: () => Promise<void> }> {
  const server = createHttpServer(async (req, res) => {
    const path = new URL(req.url ?? "/", "http://localhost").pathname;
    if (path === "/health") {
      res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" }).end(JSON.stringify(health()));
      return;
    }
    if (path !== "/mcp") {
      res.writeHead(404, { "content-type": "text/plain" }).end("Not found. The MCP endpoint is /mcp.");
      return;
    }
    let body: unknown;
    if (req.method === "POST") {
      try {
        body = await readJsonBody(req);
      } catch {
        res
          .writeHead(400, { "content-type": "application/json" })
          .end(JSON.stringify({ jsonrpc: "2.0", error: { code: -32700, message: "Parse error" }, id: null }));
        return;
      }
    }
    await handleMcp(req, res, body);
  });
  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
  const { port: actual } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${actual}/mcp`,
    server,
    close: () => new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve()))),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { url } = await startServer();
  console.log(`HomeFit MCP server (demo data) listening at ${url}`);
  console.log(`Inspect it: npx @modelcontextprotocol/inspector  → Streamable HTTP → ${url}`);
}
