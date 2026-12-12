/**
 * Street tiles under the widget's pin map: OpenStreetMap's standard raster
 * layer, which needs no key. Its tile usage policy
 * (https://operations.osmfoundation.org/policies/tiles/) asks for the
 * attribution on the map itself, a browser Referer, and no bulk or offline
 * fetching, so the widget loads only the tiles in view and shows the credit
 * in the corner. The server lists this host in the widget's CSP so a host
 * like ChatGPT lets the images load; if they still fail, the widget falls
 * back to the plain pin map.
 */
export const TILE_HOST = "https://tile.openstreetmap.org";
export const TILE_ATTRIBUTION = "© OpenStreetMap contributors";
