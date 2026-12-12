/**
 * A small local host for the widget.
 *
 *   /         an MCP Apps host page: the widget in a sandboxed iframe, driven
 *             by the official AppBridge (harness/host.ts) over postMessage.
 *   /legacy   the widget alone with a mock window.openai, to exercise the
 *             legacy fallback.
 *
 * Both start from a real search_homes result and route tool calls to the real
 * MCP server through POST /call.
 *
 *   npm run harness      # then open the printed URL
 */
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { build } from "esbuild";
import { startServer } from "../src/server/dev.js";

export const DEMO_QUERY = {
  mode: "rent",
  place: "Austin, TX",
  max_price: 2600,
  beds_min: 2,
  pets: ["dog"],
  must_have: ["in_unit_laundry"],
  nice_to_have: ["fenced_yard"],
  other_requests: ["safe neighborhood", "lots of natural light"],
};

const json = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c");

function hostPage(config: unknown): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>HomeFit harness (MCP Apps host)</title>
<style>
  body { margin: 0; font: 13px system-ui, sans-serif; background: #f3f4f6; }
  header { padding: 8px 12px; color: #555; }
  iframe { display: block; width: 100%; border: 0; background: #fff; height: 600px; }
  body.fullscreen header { display: none; }
  body.fullscreen iframe { position: fixed; inset: 0; height: 100vh; }
</style></head>
<body>
<header>HomeFit harness: MCP Apps host (AppBridge), demo data</header>
<iframe id="widget" title="HomeFit widget" sandbox="allow-scripts"></iframe>
<script>window.__HARNESS__ = ${json(config)};</script>
<script type="module" src="/host.js"></script>
</body></html>`;
}

function legacyPage(widgetHtml: string, toolInput: unknown, toolOutput: unknown): string {
  const mock = `<script>
window.__hostCalls = [];
(function () {
  function setGlobals(patch) {
    Object.assign(window.openai, patch);
    window.dispatchEvent(new CustomEvent("openai:set_globals", { detail: { globals: patch } }));
  }
  window.openai = {
    toolInput: ${json(toolInput)}, toolOutput: ${json(toolOutput)}, displayMode: "inline", theme: "light",
    callTool: function (name, args) {
      window.__hostCalls.push({ type: "callTool", name: name, args: args });
      return fetch("/call", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: name, arguments: args }) })
        .then(function (r) { return r.json(); });
    },
    sendFollowUpMessage: function (m) { window.__hostCalls.push({ type: "message", text: m.prompt }); return Promise.resolve(); },
    requestDisplayMode: function (m) { window.__hostCalls.push({ type: "displayMode", mode: m.mode }); setGlobals({ displayMode: m.mode }); return Promise.resolve({ mode: m.mode }); },
    setWidgetState: function (s) { window.__hostCalls.push({ type: "widgetState", state: s }); return Promise.resolve(); }
  };
})();
</script>`;
  return widgetHtml.replace("<head>", `<head>\n${mock}`);
}

async function bundleHost(): Promise<string> {
  const r = await build({
    entryPoints: [fileURLToPath(new URL("./host.ts", import.meta.url))],
    bundle: true,
    write: false,
    format: "esm",
    platform: "browser",
    target: "es2022",
    logLevel: "silent",
  });
  return r.outputFiles[0]!.text;
}

/** A Content-Security-Policy for the widget page built from the resource's declared domains, as a host like ChatGPT applies it. */
export function widgetCsp(meta: Record<string, unknown> | undefined): string {
  const ui = (meta?.ui ?? {}) as { csp?: { connectDomains?: string[]; resourceDomains?: string[] } };
  const oa = (meta?.["openai/widgetCSP"] ?? {}) as { connect_domains?: string[]; resource_domains?: string[] };
  const resource = [...new Set([...(ui.csp?.resourceDomains ?? []), ...(oa.resource_domains ?? [])])].join(" ");
  const connect = [...new Set([...(ui.csp?.connectDomains ?? []), ...(oa.connect_domains ?? [])])].join(" ");
  return [
    "default-src 'none'",
    "script-src 'unsafe-inline' 'unsafe-eval'",
    `style-src 'unsafe-inline' ${resource}`.trim(),
    `img-src data: blob: ${resource}`.trim(),
    `font-src data: ${resource}`.trim(),
    `connect-src ${connect || "'none'"}`,
  ].join("; ");
}

export interface Harness {
  url: string;
  widgetHtml: string;
  /** The widget resource's URI and _meta as the server listed them. */
  widgetUri: string;
  widgetMeta: Record<string, unknown> | undefined;
  toolResult: CallToolResult;
  client: Client;
  close: () => Promise<void>;
}

/**
 * `mcpUrl` points the harness at a running server, such as the deployment,
 * instead of starting one. `csp` serves the widget under the CSP its resource
 * declares, so a missing domain shows up as a blocked request.
 */
export async function startHarness(
  opts: { port?: number; query?: Record<string, unknown>; theme?: "light" | "dark"; mcpUrl?: string; csp?: boolean } = {},
): Promise<Harness> {
  const mcp = opts.mcpUrl ? undefined : await startServer(0);
  const client = new Client({ name: "homefit-harness", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(opts.mcpUrl ?? mcp!.url)));

  // The template the search tool names, as a host finds it.
  const { tools } = await client.listTools();
  const widgetUri = (tools.find((t) => t.name === "search_homes")?._meta?.ui as { resourceUri?: string } | undefined)?.resourceUri;
  if (!widgetUri) throw new Error("search_homes names no widget template (_meta.ui.resourceUri)");
  const { contents } = await client.readResource({ uri: widgetUri });
  const widgetHtml = (contents[0] as { text: string }).text;
  const widgetMeta = (contents[0] as { _meta?: Record<string, unknown> })._meta;
  const query = opts.query ?? DEMO_QUERY;
  const toolResult = (await client.callTool({ name: "search_homes", arguments: query })) as CallToolResult;
  const hostJs = await bundleHost();
  const headers: Record<string, Record<string, string>> = opts.csp ? { "/widget": { "content-security-policy": widgetCsp(widgetMeta) } } : {};
  const pages: Record<string, [string, string]> = {
    "/": ["text/html; charset=utf-8", hostPage({ toolInput: query, toolResult, theme: opts.theme ?? "light" })],
    "/host.js": ["text/javascript; charset=utf-8", hostJs],
    "/widget": ["text/html; charset=utf-8", widgetHtml],
    // An error result has no structuredContent, and ChatGPT then leaves toolOutput null.
    "/legacy": ["text/html; charset=utf-8", legacyPage(widgetHtml, query, toolResult.structuredContent ?? null)],
  };

  const http: Server = createServer(async (req, res) => {
    if (req.method === "POST" && req.url === "/call") {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      const { name, arguments: args } = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      const r = await client.callTool({ name, arguments: args });
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(r));
      return;
    }
    const path = new URL(req.url ?? "/", "http://localhost").pathname;
    const page = pages[path];
    if (!page) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { "content-type": page[0], ...headers[path] }).end(page[1]);
  });
  await new Promise<void>((resolve) => http.listen(opts.port ?? 0, "127.0.0.1", resolve));
  const { port } = http.address() as AddressInfo;

  return {
    url: `http://127.0.0.1:${port}/`,
    widgetHtml,
    widgetUri,
    widgetMeta,
    toolResult,
    client,
    close: async () => {
      await client.close();
      await new Promise<void>((resolve) => http.close(() => resolve()));
      await mcp?.close();
    },
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const h = await startHarness({ port: Number(process.env.PORT ?? 4000) });
  console.log(`Widget harness (demo data): ${h.url}  (legacy window.openai fallback: ${h.url}legacy)`);
}
