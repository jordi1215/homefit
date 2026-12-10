/**
 * A small local host for the widget. It plays ChatGPT's part: it injects a
 * mock `window.openai` with a real search result as `toolOutput`, and routes
 * `callTool` to the real MCP server through POST /call. Every host call the
 * widget makes is recorded in `window.__hostCalls`.
 *
 *   npm run harness      # then open the printed URL
 */
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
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

function mockOpenAi(toolInput: unknown, toolOutput: unknown, theme: string): string {
  return `<script>
window.__hostCalls = [];
(function () {
  var globals = { toolInput: ${JSON.stringify(toolInput)}, toolOutput: ${JSON.stringify(toolOutput)}, toolResponseMetadata: null,
    widgetState: null, displayMode: "inline", maxHeight: 640, theme: ${JSON.stringify(theme)}, locale: "en-US" };
  function setGlobals(patch) {
    Object.assign(window.openai, patch);
    window.dispatchEvent(new CustomEvent("openai:set_globals", { detail: { globals: patch } }));
  }
  window.openai = Object.assign({}, globals, {
    callTool: function (name, args) {
      window.__hostCalls.push({ type: "callTool", name: name, args: args });
      return fetch("/call", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: name, arguments: args }) })
        .then(function (r) { return r.json(); });
    },
    sendFollowUpMessage: function (m) { window.__hostCalls.push({ type: "followUp", prompt: m.prompt }); return Promise.resolve(); },
    requestDisplayMode: function (m) { window.__hostCalls.push({ type: "displayMode", mode: m.mode }); setGlobals({ displayMode: m.mode }); return Promise.resolve({ mode: m.mode }); },
    setWidgetState: function (s) { window.__hostCalls.push({ type: "widgetState", state: s }); window.openai.widgetState = s; return Promise.resolve(); },
    openExternal: function (o) { window.__hostCalls.push({ type: "openExternal", href: o.href }); },
    notifyIntrinsicHeight: function () {}
  });
  window.__setGlobals = setGlobals;
})();
</script>`;
}

export interface Harness {
  url: string;
  widgetHtml: string;
  toolOutput: Record<string, unknown>;
  client: Client;
  close: () => Promise<void>;
}

export async function startHarness(opts: { port?: number; query?: Record<string, unknown>; theme?: "light" | "dark" } = {}): Promise<Harness> {
  const mcp = await startServer(0);
  const client = new Client({ name: "homefit-harness", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(mcp.url)));

  const { contents } = await client.readResource({ uri: "ui://homefit/app.html" });
  const widgetHtml = (contents[0] as { text: string }).text;
  const query = opts.query ?? DEMO_QUERY;
  const result = await client.callTool({ name: "search_homes", arguments: query });
  const toolOutput = result.structuredContent as Record<string, unknown>;
  const page = widgetHtml.replace("<head>", `<head>\n${mockOpenAi(query, toolOutput, opts.theme ?? "light")}`);

  const http: Server = createServer(async (req, res) => {
    if (req.method === "POST" && req.url === "/call") {
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      const { name, arguments: args } = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      const r = await client.callTool({ name, arguments: args });
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(r));
      return;
    }
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(page);
  });
  await new Promise<void>((resolve) => http.listen(opts.port ?? 0, "127.0.0.1", resolve));
  const { port } = http.address() as AddressInfo;

  return {
    url: `http://127.0.0.1:${port}/`,
    widgetHtml,
    toolOutput,
    client,
    close: async () => {
      await client.close();
      await new Promise<void>((resolve) => http.close(() => resolve()));
      await mcp.close();
    },
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const h = await startHarness({ port: Number(process.env.PORT ?? 4000) });
  console.log(`Widget harness (demo data): ${h.url}`);
}
