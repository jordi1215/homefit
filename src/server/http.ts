import type { IncomingMessage, ServerResponse } from "node:http";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createServer } from "./mcp.js";

/**
 * A JSON-RPC call to this server is a few hundred bytes. The cap stops a body
 * being buffered in a function's memory before anything looks at it; Vercel's
 * own limit (4.5 MB) is both higher and not in our hands.
 */
export const MAX_BODY_BYTES = 1024 * 1024;

const rpcError = (res: ServerResponse, status: number, code: number, message: string) =>
  res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify({ jsonrpc: "2.0", error: { code, message }, id: null }));

/**
 * Stateless Streamable HTTP: a new server and transport per request, no
 * session store. Works the same in the local dev server and a Vercel Function.
 *
 * `parsed` is a body a platform already parsed for us (Vercel does); without
 * one the body is read here. Every way the request itself can be wrong is
 * answered as JSON-RPC, so a malformed body is a parse error and not a 500.
 */
export async function handleMcp(req: IncomingMessage, res: ServerResponse, parsed?: unknown): Promise<void> {
  setCors(res);
  if (req.method === "OPTIONS") {
    res.writeHead(204).end();
    return;
  }
  if (req.method !== "POST") {
    res
      .writeHead(405, { "content-type": "application/json", allow: "POST, OPTIONS" })
      .end(JSON.stringify({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed. This server is stateless: POST JSON-RPC to /mcp." }, id: null }));
    return;
  }

  let body = parsed;
  if (body === undefined) {
    const read = await readRpcBody(req, res);
    if (!read) return; // readRpcBody has answered.
    body = read.body;
  }

  const server = createServer();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on("close", () => {
    void transport.close();
    void server.close();
  });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, body);
  } catch (err) {
    console.error("mcp request failed", err);
    if (!res.headersSent) rpcError(res, 500, -32603, "Internal server error");
  }
}

function setCors(res: ServerResponse) {
  res.setHeader("access-control-allow-origin", "*");
  res.setHeader("access-control-allow-methods", "POST, GET, OPTIONS");
  res.setHeader("access-control-allow-headers", "content-type, accept, mcp-protocol-version, mcp-session-id, authorization");
  res.setHeader("access-control-expose-headers", "mcp-session-id");
}

/**
 * The request body as JSON, or undefined when this has already answered the
 * client: -32700 for a body that is not JSON, -32600 for one over the cap. An
 * empty body is `undefined`, which the transport reports as a parse error of
 * its own.
 */
export async function readRpcBody(req: IncomingMessage, res: ServerResponse): Promise<{ body: unknown } | undefined> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > MAX_BODY_BYTES) {
      rpcError(res, 413, -32600, `Request too large. This endpoint takes JSON-RPC bodies up to ${MAX_BODY_BYTES / 1024} KB.`);
      // Drain and discard the rest: nothing more is buffered, and the client
      // still gets the answer it would lose if the socket were torn down.
      req.resume();
      return undefined;
    }
    chunks.push(c as Buffer);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  if (!raw) return { body: undefined };
  try {
    return { body: JSON.parse(raw) };
  } catch {
    rpcError(res, 400, -32700, "Parse error. The body of a POST to this endpoint must be JSON-RPC 2.0.");
    return undefined;
  }
}
