import type { IncomingMessage, ServerResponse } from "node:http";
import { health } from "../src/server/health.js";

/** Vercel Function. vercel.json rewrites /health here. No network call. */
export default function handler(_req: IncomingMessage, res: ServerResponse) {
  res
    .writeHead(200, { "content-type": "application/json", "cache-control": "no-store", "access-control-allow-origin": "*" })
    .end(JSON.stringify(health()));
}
