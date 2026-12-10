import type { IncomingMessage, ServerResponse } from "node:http";
import { ICON_PNG } from "../src/server/icon.js";

/** Vercel Function. vercel.json rewrites /icon.png and /favicon.ico here. */
export default function handler(_req: IncomingMessage, res: ServerResponse) {
  res.writeHead(200, { "content-type": "image/png", "cache-control": "public, max-age=86400", "access-control-allow-origin": "*" }).end(ICON_PNG);
}
