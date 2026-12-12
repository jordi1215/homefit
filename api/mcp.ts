import type { IncomingMessage, ServerResponse } from "node:http";
import { handleMcp } from "../src/server/http.js";

/**
 * Vercel Function. vercel.json rewrites /mcp here. Vercel's Node runtime
 * parses JSON bodies into req.body; with no parsed body, handleMcp reads the
 * stream itself and answers a malformed one as a JSON-RPC parse error.
 */
export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  await handleMcp(req, res, req.body);
}
