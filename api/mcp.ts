import type { IncomingMessage, ServerResponse } from "node:http";
import { handleMcp, readJsonBody } from "../src/server/http.js";

/**
 * Vercel Function. vercel.json rewrites /mcp here. Vercel's Node runtime
 * parses JSON bodies into req.body; fall back to reading the stream.
 */
export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  const body = req.method === "POST" ? (req.body ?? (await readJsonBody(req))) : undefined;
  await handleMcp(req, res, body);
}
