import { createHash } from "node:crypto";
import { WIDGET_HTML } from "./html.js";

/**
 * A short hash of the built widget. ChatGPT keeps a widget template by its URI,
 * so a template served under an old URI can stay on screen after a deploy. The
 * URI carries this hash, so every widget change is a new URI and hosts fetch it.
 */
export const WIDGET_VERSION = createHash("sha256").update(WIDGET_HTML).digest("hex").slice(0, 12);
export const WIDGET_URI = `ui://homefit/app-${WIDGET_VERSION}.html`;
