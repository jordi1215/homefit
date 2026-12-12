import type { IncomingMessage, ServerResponse } from "node:http";
import { ICON_PNG } from "../src/server/icon.js";

/**
 * The headers a host needs to show the icon from another origin. A page that
 * isolates itself (Cross-Origin-Embedder-Policy) shows a cross-origin image
 * only when it says Cross-Origin-Resource-Policy: cross-origin; without it the
 * image fails as a broken icon, though the URL opens fine on its own.
 */
export const ICON_HEADERS = {
  "content-type": "image/png",
  "content-length": String(ICON_PNG.length),
  "cache-control": "public, max-age=3600",
  "access-control-allow-origin": "*",
  "cross-origin-resource-policy": "cross-origin",
  "x-content-type-options": "nosniff",
} as const;

/** Vercel Function. vercel.json rewrites /icon.png and /favicon.ico here. HEAD gets the headers alone. */
export default function handler(req: IncomingMessage, res: ServerResponse) {
  res.writeHead(200, ICON_HEADERS).end(req.method === "HEAD" ? undefined : ICON_PNG);
}
