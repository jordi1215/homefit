import { descriptionNote, DESCRIPTION_SOURCE, isDescriptionOnlyFact } from "../data/extract.js";
import { findAnchor, type Anchor } from "../data/places.js";
import { dataInfo, defaultSource, type ListingSource } from "../data/source.js";
import { BUY_ONLY, DESCRIPTION_FACT_LABELS, RENT_ONLY, TAGS, TAG_LABELS, type Listing } from "../types.js";
import { estimateMonthly } from "./monthly.js";
import type { CompareOutput, DetailOutput, HomeCard, SearchInput } from "./schemas.js";
import { commuteMinutes, floodLabel, matchAgainst, monthlyFor, tagState } from "./search.js";
import { verdicts } from "./verdict.js";

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

function baseCard(l: Listing): HomeCard {
  const why: string[] = [];
  const watch: string[] = [];
  for (const tag of TAGS) {
    const c = l.tags[tag];
    if (c?.status === "ok" && c.value) why.push(`${TAG_LABELS[tag]} ${descriptionNote(l, tag) ?? "(listed)"}`);
  }
  if (l.priceCheck) watch.push(l.priceCheck);
  if (l.sizeCheck) watch.push(l.sizeCheck);
  if (l.flood.status === "ok" && l.flood.value.high_risk) watch.push(`Flood zone ${l.flood.value.zone}, high risk (demo flood table)`);
  if (l.mode === "buy" && (l.hoaMonthly ?? 0) >= 250) watch.push(`HOA ${usd(l.hoaMonthly!)}/mo`);
  if (l.daysOnMarket > 60) watch.push(`On the market ${l.daysOnMarket} days: ask why`);
  return {
    id: l.id,
    address: l.address,
    neighborhood: l.neighborhood,
    city: l.city,
    mode: l.mode,
    propertyType: l.propertyType,
    price: l.price,
    beds: l.beds,
    baths: l.baths,
    sqft: l.sqft,
    lat: l.lat,
    lng: l.lng,
    daysOnMarket: l.daysOnMarket,
    lastSeenDate: l.lastSeenDate,
    why_match: why,
    matched: [],
    watch_out: watch,
    monthly: monthlyFor(l),
    flood: floodLabel(l),
  };
}

export type ToolResult<T> = { ok: true; output: T } | { ok: false; message: string };

export function getHome(id: string, source: ListingSource = defaultSource): ToolResult<DetailOutput> {
  const l = source.byId(id);
  if (!l) return { ok: false, message: `No home with id "${id}". Use an id from search_homes results.` };

  const monthly =
    l.mode === "buy"
      ? (() => {
          const m = estimateMonthly({ price: l.price, state: l.state, hoa_monthly: l.hoaMonthly });
          return { total: m.total, parts: { ...m.parts }, assumptions: m.assumptions };
        })()
      : { total: l.price, parts: { rent: l.price }, assumptions: ["Listed rent only. Utilities, deposits and fees are not in the data."] };

  const skip = l.mode === "rent" ? BUY_ONLY : RENT_ONLY;
  const checks: DetailOutput["checks"] = TAGS.filter((t) => !skip.includes(t)).map((tag) => {
    const c = l.tags[tag];
    if (!c || c.status === "not_in_listing") return { label: TAG_LABELS[tag], value: "Not stated", status: "not_in_listing" as const };
    if (c.status === "unverified") return { label: TAG_LABELS[tag], value: c.reason, status: "unverified" as const };
    return { label: TAG_LABELS[tag], value: c.value ? "Yes" : "No", status: "ok" as const, source: c.source, asOf: c.asOf };
  });
  // What the description stated that no tag covers. Each carries the words it
  // was read from, the same way a tag carries its source.
  for (const f of l.descriptionFacts ?? []) {
    if (!isDescriptionOnlyFact(f.fact)) continue;
    checks.push({
      label: DESCRIPTION_FACT_LABELS[f.fact],
      value: f.value ? "Yes" : "No",
      status: "ok",
      source: `${DESCRIPTION_SOURCE}: "${f.evidence}"`,
      asOf: l.source.asOf,
    });
  }
  if (l.flood.status === "ok") {
    checks.push({ label: "Flood zone", value: floodLabel(l)!, status: "ok", source: l.flood.source, asOf: l.flood.asOf });
  } else {
    checks.push({ label: "Flood zone", value: "Not checked", status: l.flood.status });
  }
  checks.push({ label: "Last seen active", value: l.lastSeenDate, status: "ok", source: l.source.name, asOf: l.source.asOf });

  return {
    ok: true,
    output: {
      view: "detail",
      home: { ...baseCard(l), state: l.state, zip: l.zip, yearBuilt: l.yearBuilt, hoaMonthly: l.hoaMonthly },
      monthly,
      checks,
      source: l.source,
      data: dataInfo(source),
    },
  };
}

export interface CompareOptions {
  /** A place to compare drive times to. */
  commuteTo?: string;
  /** The search the homes came from: adds why-matched chips, commute times and verdict priorities. */
  criteria?: SearchInput;
}

export function compareHomes(ids: string[], opts: CompareOptions = {}, source: ListingSource = defaultSource): ToolResult<CompareOutput> {
  const { commuteTo, criteria } = opts;
  const unique = [...new Set(ids)];
  if (unique.length < 2 || unique.length > 4) return { ok: false, message: "Compare takes 2 to 4 different home ids." };
  const missing = unique.filter((id) => !source.byId(id));
  if (missing.length) return { ok: false, message: `Unknown home id(s): ${missing.join(", ")}. Use ids from search_homes results.` };
  const homes = unique.map((id) => source.byId(id)!);
  const anchor = commuteTo ? findAnchor(commuteTo) : undefined;
  // Saying nothing would hand back a comparison with no drive-time row and no
  // reason, which reads as "these homes have no commute" rather than "I could
  // not place that". search_homes answers an unknown commute the same way.
  const commute_note =
    commuteTo && !anchor
      ? `I don't know where "${commuteTo}" is, so drive times were not compared. Known places include Stanford, SFO, UT Austin and Downtown Austin.`
      : undefined;
  const anchors: Anchor[] = [];
  for (const a of [anchor, ...(criteria?.commute ?? []).map((c) => findAnchor(c.to))]) {
    if (a && !anchors.some((x) => x.name === a.name)) anchors.push(a);
  }

  const rows: CompareOutput["rows"] = [];
  const giveUp: string[][] = homes.map(() => []);
  const idxs = (vals: number[], pick: (xs: number[]) => number) => {
    const target = pick(vals);
    return vals.every((v) => v === target) ? [] : vals.flatMap((v, i) => (v === target ? [i] : []));
  };

  const numericRow = (
    label: string,
    vals: (number | undefined)[],
    fmt: (n: number) => string,
    better: "low" | "high",
    loss: (diff: number) => string,
  ) => {
    const known = vals.filter((v): v is number => v !== undefined);
    const target = known.length ? (better === "low" ? Math.min(...known) : Math.max(...known)) : undefined;
    const best =
      target === undefined || known.length < 2 || known.every((v) => v === target)
        ? []
        : vals.flatMap((v, i) => (v === target ? [i] : []));
    rows.push({ label, values: vals.map((v) => (v === undefined ? "Not stated" : fmt(v))), best });
    if (best.length && target !== undefined) {
      vals.forEach((v, i) => {
        if (v !== undefined && v !== target) giveUp[i]!.push(loss(Math.abs(v - target)));
      });
    }
  };

  const monthly = homes.map((l) => monthlyFor(l).total);
  numericRow("Price", homes.map((l) => l.price), (n) => usd(n), "low", (d) => `${usd(d)} more than the cheapest`);
  numericRow("Monthly cost (est.)", monthly, (n) => `${usd(n)}/mo`, "low", (d) => `${usd(d)}/mo more to live in`);
  numericRow("Beds", homes.map((l) => l.beds), String, "high", (d) => `${d} fewer bed${d === 1 ? "" : "s"}`);
  numericRow("Baths", homes.map((l) => l.baths), String, "high", (d) => `${d} fewer bath${d === 1 ? "" : "s"}`);
  numericRow("Sq ft", homes.map((l) => l.sqft), (n) => n.toLocaleString("en-US"), "high", (d) => `${d.toLocaleString("en-US")} sq ft smaller`);

  const flood = homes.map((l) => (l.flood.status === "ok" && l.flood.value.high_risk ? 1 : 0));
  const floodBest = idxs(flood, (xs) => Math.min(...xs));
  rows.push({ label: "Flood (demo table)", values: homes.map((l) => floodLabel(l) ?? "Not checked"), best: floodBest });
  if (floodBest.length) flood.forEach((f, i) => f && giveUp[i]!.push("High-risk flood zone"));

  for (const a of anchors) {
    numericRow(
      `Drive to ${a.name} (est.)`,
      homes.map((l) => commuteMinutes(l, a)),
      (n) => `${n} min`,
      "low",
      (d) => `${d} min longer drive to ${a.name}`,
    );
  }
  rows.push({ label: "Days on market", values: homes.map((l) => String(l.daysOnMarket)), best: [] });
  const verdict = verdicts(homes, anchors, criteria);

  return {
    ok: true,
    output: {
      view: "compare",
      homes: homes.map((l, i) => {
        const skip = l.mode === "rent" ? BUY_ONLY : RENT_ONLY;
        return {
          id: l.id,
          address: l.address,
          neighborhood: l.neighborhood,
          city: l.city,
          mode: l.mode,
          propertyType: l.propertyType,
          price: l.price,
          beds: l.beds,
          baths: l.baths,
          sqft: l.sqft,
          monthly: monthlyFor(l),
          commute: anchors.map((a) => ({ to: a.name, minutes: commuteMinutes(l, a) })),
          features: TAGS.filter((t) => !skip.includes(t) && tagState(l, t) === "yes").map((t) => TAG_LABELS[t]),
          ...(criteria ? matchAgainst(l, criteria) : { matched: [], misses: [] }),
          verdict: verdict[i]!,
          give_up: giveUp[i]!.length ? giveUp[i]! : ["Nothing on these rows: best or tied on each"],
        };
      }),
      rows,
      commute_to: anchor?.name,
      commute_note,
      with_criteria: !!criteria,
      data: dataInfo(source),
    },
  };
}
