import pkg from "../../package.json" with { type: "json" };
import { defaultSource, type ListingSource } from "../data/source.js";
import { WIDGET_URI } from "../widget/version.js";

export interface Health {
  ok: true;
  data: { kind: ListingSource["kind"]; asOf: string; label: string; listings: number };
  version: string;
  /** The widget template URI this deploy serves, so a check can tell an old deploy from a new one. */
  widget: string;
}

/**
 * What /health answers: which snapshot is loaded, its date, its label, how many
 * listings it holds, the package version and the widget template URI. It reads the snapshot already in
 * memory, so it makes no network call and never touches RentCast.
 *
 * The label is here because `kind` alone cannot tell a deployment that is meant
 * to serve demo data from one whose listing snapshot failed to load: both say
 * "demo". The label of the second says it is unreadable.
 */
export function health(source: ListingSource = defaultSource): Health {
  return { ok: true, data: { kind: source.kind, asOf: source.asOf, label: source.label, listings: source.all().length }, version: pkg.version, widget: WIDGET_URI };
}
