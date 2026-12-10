/**
 * One-line "Best for ..." verdicts for a comparison. Each verdict names a
 * point where that home is strictly ahead of every other home in the set, and
 * shows the number behind it. A point with a tie or a missing value names no
 * one. Points the search asked about come first; each home takes the first
 * point it leads on. A point has one leader, so no two homes share a verdict.
 * A home that leads on nothing says so instead of claiming a "best".
 */
import { findAnchor, type Anchor } from "../data/places.js";
import { BUY_ONLY, RENT_ONLY, TAGS, type Listing, type Tag } from "../types.js";
import type { SearchInput, Verdict } from "./schemas.js";
import { commuteMinutes, monthlyFor, tagState } from "./search.js";

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const bedsText = (n: number) => (n === 0 ? "Studio" : `${n} bd`);
const sqftText = (n: number) => `${n.toLocaleString("en-US")} sq ft`;
/** What "Best for ..." names for each tag. */
const TAG_FOR: Record<Tag, string> = {
  fenced_yard: "a fenced yard",
  adu: "an ADU or guest unit",
  in_unit_laundry: "in-unit laundry",
  garage: "a garage",
  single_story: "single-story living",
  pool: "a pool",
  home_office: "a home office",
  no_hoa: "no HOA",
  new_roof: "a new roof",
  dog_ok: "a dog",
  cat_ok: "a cat",
};

/** The index of the one home strictly ahead on `vals`, or undefined on a tie or a missing value. */
export function soleLeader(vals: (number | undefined)[], better: "low" | "high"): number | undefined {
  if (vals.length < 2 || vals.some((v) => v === undefined)) return undefined;
  const xs = vals as number[];
  const best = better === "low" ? Math.min(...xs) : Math.max(...xs);
  const at = xs.flatMap((v, i) => (v === best ? [i] : []));
  return at.length === 1 ? at[0] : undefined;
}

interface Point {
  basis: string;
  leader: number | undefined;
  label: (i: number) => string;
}

export function verdicts(homes: Listing[], anchors: Anchor[], criteria?: SearchInput): Verdict[] {
  const points = new Map<string, Point>();
  const add = (p: Point) => points.set(p.basis, p);

  const monthly = homes.map((l) => monthlyFor(l).total);
  add({
    basis: "monthly",
    leader: soleLeader(monthly, "low"),
    label: (i) => `Best for lowest monthly cost: ${homes[i]!.mode === "rent" ? `${usd(monthly[i]!)}/mo` : `about ${usd(monthly[i]!)}/mo (est.)`}`,
  });

  for (const a of anchors) {
    const mins = homes.map((l) => commuteMinutes(l, a));
    add({ basis: `commute:${a.name}`, leader: soleLeader(mins, "low"), label: (i) => `Best for the shortest commute to ${a.name}: ~${mins[i]} min drive` });
  }

  // Space: ahead or level on both beds and floor area, and ahead on at least one.
  const beds = homes.map((l) => l.beds);
  const sqft = homes.map((l) => l.sqft);
  const dominates = (i: number) =>
    homes.every((_, j) => j === i || (beds[i]! >= beds[j]! && sqft[i]! >= sqft[j]! && (beds[i]! > beds[j]! || sqft[i]! > sqft[j]!)));
  const space = sqft.some((v) => v === undefined) ? [] : homes.flatMap((_, i) => (dominates(i) ? [i] : []));
  add({ basis: "space", leader: space.length === 1 ? space[0] : undefined, label: (i) => `Best for space: ${bedsText(beds[i]!)}, ${sqftText(sqft[i]!)}` });
  add({ basis: "beds", leader: soleLeader(beds, "high"), label: (i) => `Best for bedrooms: ${bedsText(beds[i]!)}` });
  add({ basis: "sqft", leader: soleLeader(sqft, "high"), label: (i) => `Best for floor area: ${sqftText(sqft[i]!)}` });
  add({ basis: "baths", leader: soleLeader(homes.map((l) => l.baths), "high"), label: (i) => `Best for bathrooms: ${homes[i]!.baths} ba` });

  for (const tag of TAGS) {
    // A tag that only applies to rentals (or sales) is only a point when every home is one.
    if (homes.some((l) => (l.mode === "buy" ? RENT_ONLY : BUY_ONLY).includes(tag))) continue;
    // Someone who named their pets gains nothing from a verdict about another kind of pet.
    const pet = tag === "dog_ok" ? "dog" : tag === "cat_ok" ? "cat" : undefined;
    if (pet && criteria?.pets?.length && !criteria.pets.includes(pet)) continue;
    const yes = homes.flatMap((l, i) => (tagState(l, tag) === "yes" ? [i] : []));
    add({ basis: `tag:${tag}`, leader: yes.length === 1 ? yes[0] : undefined, label: () => `Best for ${TAG_FOR[tag]}: the only listing that confirms it` });
  }

  const lowFlood = homes.flatMap((l, i) => (l.flood.status === "ok" && !l.flood.value.high_risk ? [i] : []));
  const allChecked = homes.every((l) => l.flood.status === "ok");
  add({
    basis: "flood",
    leader: allChecked && lowFlood.length === 1 ? lowFlood[0] : undefined,
    label: () => "Best for flood risk: the only one outside a high-risk zone (demo table)",
  });

  const days = homes.map((l) => l.daysOnMarket);
  add({ basis: "fresh", leader: soleLeader(days, "low"), label: (i) => `Best for a fresh listing: ${days[i]} day${days[i] === 1 ? "" : "s"} on the market` });

  // What the search asked about leads, then a fixed default order.
  const asked: string[] = [];
  if (criteria) {
    for (const c of criteria.commute ?? []) {
      const a = findAnchor(c.to);
      if (a) asked.push(`commute:${a.name}`);
    }
    if (criteria.max_price !== undefined || criteria.max_monthly_cost !== undefined) asked.push("monthly");
    if (criteria.beds_min !== undefined || criteria.sqft_min !== undefined) asked.push("space", "beds", "sqft");
    if (criteria.baths_min !== undefined) asked.push("baths");
    const pets = (criteria.pets ?? []).map((p): Tag => (p === "dog" ? "dog_ok" : "cat_ok"));
    for (const tag of [...(criteria.must_have ?? []), ...pets, ...(criteria.nice_to_have ?? [])]) asked.push(`tag:${tag}`);
    if (criteria.avoid_flood_zone) asked.push("flood");
  }
  const defaults = ["monthly", ...anchors.map((a) => `commute:${a.name}`), "space", "beds", "sqft", "flood", ...TAGS.map((t) => `tag:${t}`), "fresh", "baths"];
  const order = [...new Set([...asked, ...defaults])].map((b) => points.get(b)).filter((p): p is Point => !!p);

  const out = homes.map((_, i): Verdict | undefined => {
    const p = order.find((x) => x.leader === i);
    return p && { basis: p.basis, label: p.label(i) };
  });

  // Homes that lead on nothing: say so, with enough facts to tell them apart.
  const used = new Set(out.filter(Boolean).map((v) => v!.label));
  return out.map((v, i) => {
    if (v) return v;
    const l = homes[i]!;
    let label = `No clear edge here: ${bedsText(l.beds)}, ${l.mode === "rent" ? "" : "about "}${usd(monthly[i]!)}/mo`;
    if (used.has(label)) label += ` (${l.id})`;
    used.add(label);
    return { basis: "none", label };
  });
}
