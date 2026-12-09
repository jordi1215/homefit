# Enrichment data for criteria listing feeds lack

**Bottom line:**
- Ship four enrichments: **(1) FEMA flood zone**, **(2) drive time to the user's place**, **(3) full monthly cost**, and **(4) nearby amenities and busy-road proximity from OpenStreetMap**. Add **(5) a FEMA NRI wildfire rating** if there is time. All of these are free, and all except Mapbox need no card. [inference]
- Use **Mapbox** for the map, geocoding and the drive-time matrix. Using one vendor keeps the terms consistent. Google's terms forbid showing its Directions and Geocoding content on a non-Google map. [sourced] [Google Maps Service Terms, archived May 2025](https://cloud.google.com/archive/maps-platform/terms/maps-service-terms-20250501). Use **OpenRouteService** as the fallback; it needs no card. [inference]
- **Transit:** don't call a transit API. Each card gets a "Check transit in Google Maps" deep link. No API in 1.5 days returns honest transit times without a conflict with the map terms. [inference]
- **Schools:** show the nearest public schools from NCES, without ratings, and label them "assignment not verified." GreatSchools' standard API omits the 1–10 ratings. [sourced] [GreatSchools FAQ](https://intercom.help/greatschools/en-us/articles/18234008-nearbyschools-api-faqs). NCES attendance boundaries stop at 2015-16. [sourced] [NCES SABS](https://nces.ed.gov/programs/edge/SABS)
- **Crime:** don't filter or rank on it. When asked, point to the source. HUD's April 2026 letter says discussing crime doesn't violate the Fair Housing Act by itself. [sourced] [HUD DCL](https://www.hud.gov/sites/default/files/hudclips/documents/AS-Trainor's-DCL-on-Neighborhood-Crime-Data-and-School-Quality.pdf). A crime score still adds risk to the demo and little value. [inference]
- **Biggest risk:** I could not confirm that RentCast listings include description text. Without it, the "extract facts from the description" feature has no input. Check with one live call before building it. [inference]

> **Source note:** Direct page fetches were blocked in this research session; only github.com loaded. Unless a link is marked *(opened)*, every [sourced] claim comes from **search-result snippets** of the linked page. Verify all prices and limits on the live pages before the README cites them.

## Summary table

| # | Criterion | Pick | Fallback | Auth / cost | Query by lat/long? | Ship in 1.5 days? |
|---|---|---|---|---|---|---|
| 1 | Drive commute | Mapbox Matrix (`driving-traffic`) | OpenRouteService Matrix; OSRM for dev only | Mapbox token, 100k free elements/mo; ORS free key, 500 matrix calls/day | Yes | **Yes** |
| 2 | Transit commute | Google Maps deep link (no API) | Google Routes `TRANSIT` matrix (stretch goal) | None; Google needs a billing account | n/a | Link only |
| 3 | Geocode a named place | Mapbox Geocoding/Search (temporary) | Census Geocoder (addresses, no key); Nominatim (≤1 req/s) | Mapbox token; Census keyless | Yes (forward and reverse) | **Yes** |
| 4 | Flood | FEMA NFHL layer 28 point query | FEMA NRI tract rating | Keyless | Yes | **Yes** |
| 5 | Wildfire | FEMA NRI tract wildfire rating (CSV) | CAL FIRE FHSZ (CA only); USFS WRC | Keyless | Via tract GEOID or point query | Yes, if time |
| 6 | Schools | NCES EDGE school points, nearest 3 | SchoolDigger (20 calls/day free) | Keyless | Yes | Basic version |
| 7 | Walkability / amenities | Overpass counts within 800 m | EPA National Walkability Index | Keyless | Yes | **Yes** |
| 8 | Road / airport noise | OSM distance to motorway/trunk/aerodrome | BTS Noise Map raster (too heavy) | Keyless | Yes | **Yes** (proxy only) |
| 9 | Monthly cost | FRED MORTGAGE30US + ACS county tax + state insurance table + PMI rule + RentCast `hoa.fee` | Static Freddie Mac rate | FRED free key; Census keyless ≤500/day | County lookup | **Yes** |
| 10 | Description facts | LLM extraction, if RentCast has text | RentCast structured fields | n/a | n/a | Only after a live check |
| 11 | Crime | Don't include | FBI CDE link if asked | api.data.gov key | Agency-level only | **No** |

## Questions this answers

- For each criterion: what is the cheapest credible source, can it be queried by lat/long, and what are its limits and terms?
- Which enrichments can one person ship by Friday, and in what order?
- How should the app say "couldn't verify" without looking broken?

## Findings

### 1. Drive commute (many origins → one destination)

| Option | Free allowance | Matrix fit | Terms that matter |
|---|---|---|---|
| OSRM demo | ≤1 req/s; "reasonable, non-commercial use-cases" [sourced] [OSRM wiki *(opened)*](https://github.com/Project-OSRM/osrm-backend/wiki/Demo-server) | `/table` service. One third-party doc says the demo server caps a matrix at 10,000 cells [sourced] [osrm R docs](https://search.r-project.org/CRAN/refmans/osrm/html/osrmTable.html) | No uptime guarantee [sourced] (same wiki). Access "shall be withdrawn at any time" [sourced] [API Usage Policy](https://github.com/Project-OSRM/osrm-backend/wiki/API%20Usage%20Policy). FOSSGIS now runs it at ≤1 req/s [sourced] [FOSSGIS terms](https://fossgis.de/arbeitsgruppen/osm-server/nutzungsbedingungen) |
| OpenRouteService | Matrix 500/day, 40/min; Directions 2,000/day [sourced] [ORS restrictions](https://openrouteservice.org/restrictions/) | One call: N listings plus one destination | Branded "free … for everyone" [sourced] [ORS plans](https://openrouteservice.org/plans/). No traffic data [inference] |
| Mapbox Matrix | 100k elements/mo free, then about $2 per 1k [sourced] [Mapbox pricing](https://www.mapbox.com/pricing/); figures confirmed only by third parties [sourced] [Woosmap](https://www.woosmap.com/blog/mapbox-pricing) | Billed per element (origins × destinations) | Coordinate caps per request are unverified (I recall 25, or 10 with traffic) [inference] |
| Google Routes `computeRouteMatrix` | Essentials 10k elements/mo free, $5 per 1k; Pro 5k free [sourced] [Routes billing](https://developers.google.com/maps/documentation/routes/usage-and-billing?authuser=8) | ≤625 elements per request; ≤100 with `TRAFFIC_AWARE_OPTIMAL` or transit [sourced] [Route matrix guide](https://developers.google.com/maps/documentation/routes/compute_route_matrix?authuser=0) | Directions content can't be used "in conjunction with a non-Google map" [sourced] [Service Terms 2025](https://cloud.google.com/archive/maps-platform/terms/maps-service-terms-20250501). I didn't find a matching Routes clause, but expect one [inference] |
| HERE | The Limited plan (1,000/day) was retired Aug 31, 2025. The Base plan needs a card [sourced] [HERE KB](https://docs.here.com/here-kb/docs/can-i-switch-from-here-base-plan-to-here-limited-plan) | Matrix exists | Card at onboarding is friction [inference] |
| TomTom | "Freemium" [sourced] [TomTom Routing docs](https://docs.tomtom.com/routing-api/). 2,500/day per a third party only [sourced] [gotime docs](https://gotime.readthedocs.io/en/latest/pricing.html) | Matrix v2 is billed by matrix size [sourced] [TomTom Matrix v2](https://docs.tomtom.com/matrix-routing-v2-api/documentation/discounted-transaction-billing) | Unverified [inference] |

- **Latency:** one matrix call for about 25 listings should take well under a second on any of these. I didn't measure it. [inference]
- **Accuracy:** OSRM and ORS give free-flow times. Free-flow times understate rush-hour commutes, especially in the Bay Area. Mapbox `driving-traffic` and Google traffic-aware routing are closer. [inference]
- **Pick:** Mapbox Matrix, since the same token draws the map. Label results "~32 min drive, typical weekday traffic (Mapbox)." [inference]
- **Fallback:** ORS, labelled "no traffic." Use the OSRM demo only for local development, because its policy is non-commercial. [inference]

### 2. Transit commute

- **Google Routes `TRANSIT`:** supported in the matrix, with ≤100 elements and departures up to 100 days ahead. [sourced] [transit route matrix](https://developers.google.com/maps/documentation/routes/transit-rm?authuser=580). It needs a GCP billing account. Its terms likely conflict with a Mapbox map. [inference]
- **HERE Public Transit:** 5,000 free transactions/mo, but only on the card-required Base plan. [sourced] [local-eyes reseller page](https://local-eyes.nl/pricing/)
- **OpenTripPlanner:** you build a graph from GTFS and OSM. The build "loads the entire GTFS and OSM data sets into memory." [sourced] [OTP build config](https://docs.opentripplanner.org/en/latest/BuildConfiguration/). A national US build in 1.5 days is unrealistic. One metro, such as the Bay Area, is possible but would eat a day. [inference]
- **Transitland:** v2 REST is on a free tier with a "relatively low rate limit." It can find stops within a radius of a point. [sourced] [Transitland REST](https://transit.land/documentation/rest-api/). It gives stops and schedules, not door-to-door times. [inference]
- **Pick:** a per-card "Transit in Google Maps" link. Use `google.com/maps/dir/?api=1&origin=…&destination=…&travelmode=transit`, which needs no key. [inference] For "near Caltrain", show distance to the nearest station from OSM instead (§7). [inference]

### 3. Geocoding a user-named place

| Option | Handles | Limits / terms |
|---|---|---|
| Mapbox Geocoding v6 | Addresses and places | 100k/mo free for temporary use [sourced] [mapbox.com/geocoding](https://mapbox.com/geocoding). Temporary results can't be stored or cached [sourced] [Geocodio comparison](https://www.geocod.io/geocoding-terms-of-use-comparison). Permanent use has no free tier [sourced] (same page) |
| Census Geocoder | US street addresses only | No key [sourced] [UA Libraries cookbook](https://ua-libraries-research-data-services.github.io/UALIB_ScholarlyAPI_Cookbook/python/us-census-geocoding.html). `onelineaddress` with `Public_AR_Current` [sourced] [Census API docs](https://geocoding.geo.census.gov/geocoder/Geocoding_Services_API.html). Its geographies mode returns the census tract, which is useful for NRI joins [inference, verify] |
| Nominatim (public) | Addresses and POIs | ≤1 req/s for the whole app, a custom User-Agent, no autocomplete, no bulk [sourced] [OSM wiki](https://wiki.openstreetmap.org/wiki/Nominatim). The policy says LLMs may only suggest it if they "prominently point to this usage policy" [sourced] [Nominatim policy](https://operations.osmfoundation.org/policies/nominatim/) |
| Photon (komoot) | POIs and autocomplete | "Extensive usage will be throttled"; "demo and testing purposes only" [sourced] [Photon list](https://lists.openstreetmap.org/pipermail/photon/2023-June/000209.html) |
| Google Geocoding / Places | Best POI quality | Free caps per SKU since Mar 2025 [sourced] [Google Mar 2025 change](https://developers.google.com/maps/billing-and-pricing/march-2025). Text Search Enterprise has 1k free, then $35 per 1k [sourced] [pricing](https://developers.google.com/maps/billing-and-pricing/pricing?authuser=1). Barred from non-Google maps [sourced] (Service Terms above) |

- **Ambiguity:** "Near Caltrain" names a category of places (stations), not an address. Resolve it to the set of Caltrain stations from OSM and filter by distance to the nearest one. [inference]
- **Accuracy:** always echo the resolved place as a chip ("1 Market St, San Francisco, CA 94105 · Mapbox") so the user can correct it. Don't let the model invent coordinates. [inference]

### 4. Flood risk (FEMA)

- **Endpoint:** `hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/28` is "Flood Hazard Zones," a polygon layer. [sourced] [FEMA NFHL services](https://hazards.fema.gov/femaportal/resources/flood_map_svc.htm); the layer ID is confirmed on a mirror. [sourced] [Lake County mirror](https://maps.lakecountyil.gov/arcgis/rest/services/GISMapping/NFHL/MapServer/28?f=pjson)
- **Fields:** `FLD_ZONE` and `ZONE_SUBTY`. [sourced] [NASA HIFLD mirror](https://maps.nccs.nasa.gov/mapping/rest/services/hifld_open/national_flood_hazard/MapServer/5)
- **Query:** `…/28/query?geometry=lng,lat&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=FLD_ZONE,ZONE_SUBTY&returnGeometry=false&f=json`. This is a standard ArcGIS query that I didn't test. [inference]
- **Auth and latency:** keyless and free. FEMA's server is often slow, sometimes several seconds, so cache by listing and set a timeout. [inference]

| Zone | Meaning | Card label |
|---|---|---|
| A, AE, AH, AO | Special Flood Hazard Area (1% annual chance, the "100-year" flood). AE has base flood elevations; AH means ponding 1–3 ft; AO means sheet flow 1–3 ft [sourced] [Oregon OEM](https://www.oregon.gov/oem/Documents/Definitions-of-FEMA-Flood-Zone-Designations.pdf) | "FEMA high-risk flood zone (AE); lenders usually require flood insurance" |
| V, VE | Coastal high hazard, with wave action [sourced] (same) | "FEMA coastal high-risk zone (VE)" |
| X (shaded), `ZONE_SUBTY` "0.2 PCT ANNUAL CHANCE" | Moderate risk: between the 100- and 500-year floods, or protected by a levee [sourced] (same) | "Moderate flood risk (500-year zone)" |
| X (unshaded) | Minimal risk [sourced] (same) | No warning |
| D | Undetermined; insurance optional [sourced] (same) | "Flood risk not studied by FEMA" |
| No polygon returned | The area has no NFHL coverage | "Couldn't verify flood zone" |

- **Accuracy:** FEMA maps can be decades old and miss pluvial (rain-driven) flooding. Zone X does not mean "no flood." [inference]
- **First Street:** prices on inquiry only. [sourced] [First Street API docs](https://docs.firststreet.org/api). Not viable by Friday. [inference]
- **Fallback:** the FEMA NRI riverine and coastal flood rating by tract. [sourced] [NRI data resources](https://hazards.fema.gov/nri/data-resources)

### 5. Wildfire risk

- **FEMA National Risk Index:** county and tract tables are downloadable as CSV, shapefile or geodatabase. [sourced] [NRI data resources](https://hazards.fema.gov/nri/data-resources). Ratings run "Very Low" to "Very High." It is national and keyless. Load the tract CSV at startup and join on the tract GEOID. [inference] FEMA consolidated NRI into a new planning tool on Dec 15, 2025, so old URLs may move. [sourced] [NACCHO](https://www.naccho.org/blog/articles/fema-updates-national-risk-index-other-agency-tools)
- **USFS Wildfire Risk to Communities v2:** includes a "Risk to Homes" raster. Burn probability is modelled at 270 m and upsampled to 30 m, using landscape conditions as of 2020–2022. Downloads are per-state zips, for example Arizona at 8.87 GB. [sourced] [RDS-2020-0016-2](https://www.fs.usda.gov/rds/archive/Catalog/RDS-2020-0016-2). Image services exist, but USFS says to use the source data for quantitative analysis. [sourced] (same). Too heavy for this build. [inference]
- **CAL FIRE FHSZ:** SRA zones are effective Apr 1, 2024; LRA zones were recommended in 2025, and the hosted copies disagree on dates. [sourced] [data.gov FHSZ viewer](https://catalog.data.gov/dataset/fire-hazard-severity-zone-viewer-fb851); [Dublin CA layer](https://gis111.dublin.ca.gov/arcgis/rest/services/Hazard/FireHazardSeverityZone/MapServer/1). It is the legally meaningful zone for California disclosures [inference], and it can be point-queried like NFHL. [inference]
- **Pick:** NRI tract wildfire rating nationally. Add an FHSZ point query if the demo city is in California. [inference]

### 6. Schools

- **NCES EDGE school locations:** annual point files exposed as ArcGIS MapServers, for example `nces.ed.gov/opengis/rest/services/K12_School_Locations/EDGE_GEOCODE_PUBLICSCH_1819/MapServer`. [sourced] [NCES opengis](https://nces.ed.gov/opengis/rest/services/K12_School_Locations/EDGE_GEOCODE_PUBLICSCH_1819/MapServer). Keyless. I didn't confirm the newest year. [sourced] (same search)
- **SABS attendance boundaries:** an "experimental survey" covering only 2013-14 and 2015-16. [sourced] [NCES SABS](https://nces.ed.gov/programs/edge/SABS). Ten years stale, so it can't be used to claim school assignment. [inference]
- **GreatSchools NearbySchools API:**
  - Two plans: Essentials, and Quality, which adds rating *bands* only. [sourced] [GreatSchools API page](https://solutions.greatschools.org/k12-data-solutions/nearbyschools-api)
  - A 14-day free trial and a limit of 10 req/s. The 1–10 ratings and assigned-school data require a separate data license. [sourced] [FAQ](https://intercom.help/greatschools/en-us/articles/18234008-nearbyschools-api-faqs)
  - Requires logo display, citation and backlinks. [sourced] [GreatSchools developer page](https://www.greatschools.org/gk/about/api-developer-resources/). Prices aren't public. [sourced] (same search)
- **SchoolDigger:** the free Dev/Test plan allows 1 call/min and 20/day, and returns obfuscated results past that. Paid plans run from $19.90 to $189/mo. [sourced] [SchoolDigger API](https://api.schooldigger.com)
- **Fair housing:** HUD's April 2026 Dear Colleague letter says agents don't violate the Fair Housing Act "merely by discussing … the quality of schools." [sourced] [HUD DCL](https://www.hud.gov/sites/default/files/hudclips/documents/AS-Trainor's-DCL-on-Neighborhood-Crime-Data-and-School-Quality.pdf). NAR's long-standing advice is objective third-party data, given equally to all clients. [sourced] [NAR FAQ](https://www.nar.realtor/fair-housing/faqs-on-steering-crime-and-schools). Ratings correlate with demographics, so the debate continues. [inference]
- **Pick:** the nearest three public schools from NCES, with distance and grade span. Label: "Nearest public schools. Assignment depends on district boundaries; not verified." No ratings in v1. In the README, mention that a GreatSchools license would add rating bands. [inference]

### 7. Walkability and amenities

- **Walk Score API:**
  - Free tier of 5,000 calls/day. [sourced] [Redfin terms clause via conductatlas](https://conductatlas.com/platform/redfin/redfin-terms-of-use/provision/CA-P-035163/walk-score-daily-usage-limits-for-widget-and-api/)
  - Branding is mandatory: the logo must link to walkscore.com, and unavailable scores show "Get Score" with a link. [sourced] [Walk Score API](https://www.walkscore.com/professional/api.php); [trademark guidelines](https://www.walkscore.com/trademark-use.shtml)
  - Key approval isn't instant in my experience [inference]. The logo also clashes with the Plugins UI guideline of no logos in widgets, which ANALYSIS.md covers. [inference]
- **EPA National Walkability Index:** scores run 1–20 by block group and are national *ranks*. [sourced] [EPA user guide](https://www.epa.gov/smartgrowth/national-walkability-index-user-guide-and-methodology). Served at `geodata.epa.gov/arcgis/rest/services/OA/WalkabilityIndex/MapServer` [sourced] [EPA metadata](https://edg.epa.gov/data/public/OLEM/WalkabilityIndex.xml). It uses 2010/2017 geography vintages. [sourced] [NCI codebook](https://gis.cancer.gov/research/WalkIndex_Codebook.pdf)
- **Overpass (OSM):**
  - Public instance guideline: ≤10,000 queries/day and ≤1 GB/day; divide by 100 for anything running regularly. [sourced] [OSM wiki](https://wiki.openstreetmap.org/wiki/Overpass_API)
  - In 2026, admins blocked IPs that didn't back off after HTTP 429. Wait at least 30 s after a 429. [sourced] [OSM community](https://community.openstreetmap.org/t/blocked-ip-on-overpass-api/146883)
- **Pick:** one batched Overpass query per search over the result set's bounding box, cached. Count supermarkets, parks, and rail or bus stops within 800 m of each listing, and give each card concrete facts: "Grocery 0.4 mi · Park 0.2 mi · Caltrain 0.9 mi". Concrete facts beat an opaque score and avoid the branding rules. Fallback: the EPA index as "Walkability 14/20 (EPA)". [inference]

### 8. Road and airport noise

- **BTS National Transportation Noise Map:** raster downloads of LAeq 24-hr levels. For the 2020 rasters, BTS says to repair the mosaic before use. [sourced] [BTS noise map](https://www.bts.gov/geospatial/national-transportation-noise-map). BTS says to use them "for tracking trends, not for assessing impacts." [sourced] (same). A 2022-based update was released in May 2026. [sourced] [data.gov Noise 2022](https://catalog.data.gov/dataset/noise-data-2022)
- **Assessment:** gigabyte rasters plus mosaic repair means a no for 1.5 days. [inference]
- **Pick:** in the same Overpass call as §7, find the distance to the nearest `highway=motorway|trunk|primary`, `railway=rail` and `aeroway=aerodrome`. Card: "~90 m from I-280 (busy road)". It's a proxy, not a decibel figure, so say so. [inference]

### 9. Full monthly cost

| Component | Source | Notes |
|---|---|---|
| Rate | FRED `MORTGAGE30US`: weekly Freddie Mac PMMS. Free key, 120 req/min [sourced] [FRED API](https://fred.stlouisfed.org/docs/api/fred/index.html) | Cite it as "Freddie Mac, retrieved from FRED" [sourced] (same search). Fetch once a day [inference] |
| Property tax | ACS county effective rate = median taxes paid ÷ median value. Census API allows 500 queries/day per IP without a key [sourced] [Census API guide](https://www.census.gov/data/developers/guidance/api-user-guide.Query_Limits.html). Tax Foundation publishes a 2024 5-year county table [sourced] [Tax Foundation](https://taxfoundation.org/data/all/state/property-taxes-by-state-county/) | Table IDs B25103 and B25077 unverified [inference]. A buyer is reassessed at purchase price, which matters in CA (Prop 13): apply the rate to the list price, not the seller's bill [inference] |
| Insurance | State averages. Bankrate 2025: $2,470/yr nationally for $300K dwelling coverage, from Vermont at $834 to Louisiana at $6,274 [sourced] [Bankrate via Yahoo](https://finance.yahoo.com/economy/policy/articles/true-cost-home-insurance-2025-080000083.html) | Ship as a static table. Label it "state average" [inference] |
| PMI | 0.46%–1.5% of the loan per year, per Urban Institute [sourced] [NerdWallet](https://www.nerdwallet.com/mortgages/calculators/pmi). Use about 0.8% when the down payment is under 20% [inference]. Request removal at 80% LTV; automatic at 78% [sourced] [FDIC HPA manual](https://www.fdic.gov/consumer-compliance-examination-manual/v-5-homeowners-protection-act) | |
| HOA | RentCast listing field `hoa.fee` (monthly), present only for HOA properties [sourced] [RentCast listing schema](https://developers.rentcast.io/reference/property-listings-schema) | A missing value means "unknown," not $0 [inference] |
| Tax from RentCast | `propertyTaxes` by year appears in *property records*, not listings [sourced] (same search) | It costs an extra RentCast call per home, and it is the seller's assessed tax [inference] |

- **Pick:** compute the payment server-side. Return each line item with its source and an "estimate" flag. Let the user override the down payment and rate in chat. [inference]

### 10. Extracting facts from listing descriptions

- **RentCast fields confirmed:** `hoa.fee`, `listingAgent`, `listingOffice`, `mlsName`/`mlsNumber`, `listingType` and `status`. [sourced] [RentCast schema](https://developers.rentcast.io/reference/property-listings-schema); [2024-09 changelog](https://developers.rentcast.io/changelog/api-release-2024-09)
- **No description field found.** I found no description, remarks or photo field in any snippet. That is absence of evidence, not proof. [sourced] (same pages; snippets were truncated)
- **RentCast's data source:** it doesn't pull listings "directly from the MLS." [sourced] [RentCast listings](https://developers.rentcast.io/reference/property-listings). It probably lacks agent remarks, since MLS licenses usually restrict them. [inference]
- **Accuracy evidence:**
  - The RAVE study (IEEE Access, 2025) reached micro-F1 of 97.92% on annotated real-estate listings, and found that giving the model a schema of only relevant attributes improved accuracy. [sourced] [RAVE](https://library.kab.ac.ug/Record/doaj-art-a386687d2d45489c8fb75e474b65af18/Description)
  - Ads "emphasize favorable attributes and omit unfavorable ones systematically." [sourced] [Propmodo on the Oslo GPT study](https://propmodo.com/?p=181592). So "not mentioned" ≠ "no." [inference]
- **Pick:**
  - Make one live `/listings/sale` call now and inspect the JSON.
  - If text exists: extract a fixed schema (roof year, fenced yard, HOA yes/no, garage, pool, updated kitchen). Return three states (`yes` / `no` / `not mentioned`) with a quoted evidence span.
  - If no text exists: use RentCast's structured property-record features (pool, garage and similar; field list unverified) [inference]. Tell Ali in the README that description extraction needs a feed with remarks. Don't fake it. [inference]

### 11. Crime

- **FBI Crime Data Explorer:** the API is at `api.usa.gov/crime/fbi/sapi`, with a key from api.data.gov. [sourced] [jacobkap/fbi docs](https://rdrr.io/github/jacobkap/fbi/man/get_api_key.html). Data is per reporting agency, not per neighborhood. [inference]
- **Fair housing:** HUD's April 2026 letter says discussing crime prevalence doesn't by itself violate the Fair Housing Act. [sourced] [HUD DCL](https://www.hud.gov/sites/default/files/hudclips/documents/AS-Trainor's-DCL-on-Neighborhood-Crime-Data-and-School-Quality.pdf). Courts have treated coded comments about crime as evidence of steering. [sourced] [NAR FAQ](https://www.nar.realtor/fair-housing/faqs-on-steering-crime-and-schools). Zillow runs a fair-housing classifier on generated text (ANALYSIS.md).
- **Recommendation:** no crime filter, ranking or score. When a user asks for a "safe neighborhood," say the app doesn't rate neighborhood safety. Offer the city's police crime map or the FBI CDE agency page, and continue with the other criteria. [inference]

## What this means for homefit

Ship these, ordered by value per hour of effort:

1. **FEMA flood zone.** About 2 hours. One keyless point query per listing, cached, with a plain-English label from the zone table in §4. It is the strongest "watch out" line. [inference]
2. **Drive time to the user's place.** About 3 hours, including geocoding.
   - Geocode with Mapbox and echo the place back as a chip.
   - Make one Mapbox Matrix call per result set, with N listings → 1 destination, so roughly 25 elements per search.
   - Hard-filter when the user states a limit ("under 40 min"); otherwise rank.
   - Fall back to ORS when Mapbox fails, labelled "no traffic."
   - Add a "Transit in Google Maps" link on each card. [inference]
3. **Full monthly cost.** About 3 hours. FRED rate (daily cache), ACS county tax rate (preloaded once), static state insurance table, PMI rule, and RentCast `hoa.fee`. It answers "what would my monthly payment be?" with an itemized breakdown. [inference]
4. **Nearby amenities and busy-road proximity.** About 3 hours. One batched Overpass query per search, cached, with backoff on 429. It produces concrete distances ("Caltrain 0.9 mi", "90 m from I-280") and resolves "near Caltrain." [inference]
5. **If time allows: NRI wildfire rating and nearest schools.** About 2 hours each. NRI uses a tract-CSV join, with the tract from the Census geocoder. Schools use an NCES point query with no ratings. [inference]
6. **Cut and explain in the README:** transit routing (OTP or Google), GreatSchools ratings (licensing), Walk Score (branding and key wait), BTS noise rasters (size), First Street (no public price), crime (fair-housing risk for little value). Explaining these is itself a signal of judgment. [inference]
7. **Showing "couldn't verify" honestly.**
   - Every enrichment returns `{value, source, as_of, status}`, where `status` is `verified | estimated | unavailable | not_applicable`. Put this in `structuredContent` so the model can say it too. [inference]
   - Cards show only facts with status `verified` or `estimated`. When a criterion the user asked for is `unavailable`, show a grey chip: "Flood zone: couldn't verify (FEMA didn't respond)". Never drop it silently. [inference]
   - Never hard-filter on an `unavailable` value. Rank the listing lower and say why ("3 homes not checked for flood zone"). [inference]
   - Label estimates as such: "≈$4,180/mo est. (state-average insurance)". Show the data year for stale sources ("NCES 2023-24", "FEMA NRI 2023"). [inference]
   - Treat "not mentioned in listing" as a third state, distinct from "no", for extracted facts. [inference]
8. **Budget calls up front.** Cache every enrichment by listing ID for 24 hours, so a refinement like "cheaper" re-ranks without re-querying. RentCast's free tier is small, and Overpass and FEMA punish bursts. [inference]

## Open questions and limits

- **Fetching was blocked.** Direct fetches of vendor pages failed because of the session's network allowlist; only github.com loaded. All other citations are search-result snippets. Before the README quotes any price or limit, re-check Mapbox and Google pricing, ORS quotas, the Walk Score terms and the RentCast schema.
- **RentCast description text:** unconfirmed. This decides whether feature 10 exists at all. One live API call settles it.
- **Mapbox:** unconfirmed whether signup requires a credit card, and the per-request coordinate caps for Matrix (25 / 10) are from memory.
- **Google Routes:** unconfirmed whether the Routes API terms carry the same "no non-Google map" clause as Directions.
- **ACS table IDs** (B25103, B25077) and the **Census geocoder's tract output** are from memory and need a test call.
- **NRI after Dec 15, 2025:** the tract-CSV URL may have moved when FEMA consolidated its tools.
- **NCES:** I didn't confirm the newest year of school-location data.
- **Latency:** not measured for any service. FEMA's ArcGIS server needs a timeout and a cache.
- **Not covered:** FBI CDE coverage gaps by agency, and the TomTom free-tier figures; both are unverified.
