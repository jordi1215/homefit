/**
 * Browser side of the harness: a minimal MCP Apps host built on the official
 * AppBridge. It loads the widget in a sandboxed iframe, answers ui/initialize,
 * delivers the tool input and result, and records every request the widget
 * makes in window.__hostCalls. tools/call is forwarded to the real MCP server
 * through the harness's POST /call.
 */
import { AppBridge, PostMessageTransport } from "@modelcontextprotocol/ext-apps/app-bridge";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

interface HarnessConfig {
  toolInput: Record<string, unknown>;
  toolResult: CallToolResult;
  theme: "light" | "dark";
}
type HostCall = Record<string, unknown> & { type: string };

const config = (window as unknown as { __HARNESS__: HarnessConfig }).__HARNESS__;
const calls: HostCall[] = [];
const w = window as unknown as {
  __hostCalls: HostCall[];
  __deliver: (r: CallToolResult) => Promise<void>;
  __bridgeReady: boolean;
};
w.__hostCalls = calls;
w.__bridgeReady = false;

const iframe = document.getElementById("widget") as HTMLIFrameElement;
let displayMode: "inline" | "fullscreen" | "pip" = "inline";

const bridge = new AppBridge(
  null,
  { name: "homefit-harness", version: "1.0.0" },
  { serverTools: {}, message: { text: {} }, updateModelContext: { text: {}, structuredContent: {} }, openLinks: {} },
  {
    hostContext: {
      theme: config.theme,
      displayMode: "inline",
      availableDisplayModes: ["inline", "fullscreen"],
      platform: "web",
      locale: "en-US",
    },
  },
);

bridge.oncalltool = async (params) => {
  calls.push({ type: "callTool", name: params.name, args: params.arguments });
  const r = await fetch("/call", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: params.name, arguments: params.arguments }),
  });
  return (await r.json()) as CallToolResult;
};
bridge.onmessage = async (params) => {
  calls.push({ type: "message", role: params.role, text: params.content.map((c: { text?: string }) => c.text ?? "").join("") });
  return {};
};
bridge.onupdatemodelcontext = async (params) => {
  calls.push({ type: "modelContext", ...params });
  return {};
};
bridge.onrequestdisplaymode = async ({ mode }) => {
  calls.push({ type: "displayMode", mode });
  displayMode = mode === "pip" ? "inline" : mode;
  document.body.classList.toggle("fullscreen", displayMode === "fullscreen");
  // Fullscreen fills the viewport; drop the inline height from size-changed.
  if (displayMode === "fullscreen") iframe.style.height = "";
  await bridge.sendHostContextChange({ displayMode });
  return { mode: displayMode };
};
bridge.onsizechange = ({ height }) => {
  if (height && displayMode === "inline") iframe.style.height = `${Math.ceil(height)}px`;
};
bridge.oninitialized = async () => {
  calls.push({ type: "initialized" });
  await bridge.sendToolInput({ arguments: config.toolInput });
  await bridge.sendToolResult(config.toolResult);
  w.__bridgeReady = true;
};

w.__deliver = (r) => bridge.sendToolResult(r);

await bridge.connect(new PostMessageTransport(iframe.contentWindow!, iframe.contentWindow!));
iframe.src = "/widget";
