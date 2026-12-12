import { createHash } from "node:crypto";
import pkg from "../../package.json" with { type: "json" };
import { ICON_PNG } from "./icon.js";

/** The public deployment. Other deployment URLs sit behind Vercel Authentication. */
export const PUBLIC_ORIGIN = "https://homefit-theta.vercel.app";

const hash12 = (b: Buffer) => createHash("sha256").update(b).digest("hex").slice(0, 12);

/**
 * The icon's address carries a hash of its bytes, so a changed icon is a new
 * URL and a host that keeps icons by URL fetches it fresh. Served by api/icon.ts;
 * the query string doesn't change the route.
 */
export const ICON_URL = `${PUBLIC_ORIGIN}/icon.png?v=${hash12(ICON_PNG)}`;

/**
 * The version initialize reports. On Vercel it carries the deployed commit
 * (VERCEL_GIT_COMMIT_SHA, a Vercel system variable), so every deploy reports a
 * new version; elsewhere it is the package version.
 */
export function serverVersion(env: NodeJS.ProcessEnv = process.env): string {
  const commit = env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7);
  return commit ? `${pkg.version}+${commit}` : pkg.version;
}

export const SERVER_VERSION = serverVersion();
