/**
 * Street tiles for the widget tests, served from memory. The widget asks
 * OpenStreetMap for tiles; tests must not, so every page these helpers open
 * answers tile requests with one flat 256 px PNG and never reaches the network.
 */
import { deflateSync } from "node:zlib";
import type { Browser, Page } from "playwright";
import { TILE_HOST } from "../../src/core/map-tiles.js";

function crc32(buf: Buffer): number {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** A 256 x 256 grayscale PNG in the light gray of a street map's background. */
export const TILE_PNG: Buffer = (() => {
  const size = 256;
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 0; // grayscale
  const rows = Buffer.alloc(size * (size + 1), 0xe8);
  for (let y = 0; y < size; y++) rows[y * (size + 1)] = 0; // filter byte per row
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
})();

/** Answers the page's tile requests from memory. With `fail`, aborts them, as a blocked or offline host would. */
export async function stubTiles(p: Page, fail = false): Promise<void> {
  await p.route(`${TILE_HOST}/**`, (route) => (fail ? route.abort() : route.fulfill({ status: 200, contentType: "image/png", body: TILE_PNG })));
}

/** Every page this browser opens gets stubbed tiles. */
export function withStubTiles(browser: Browser): Browser {
  const open = browser.newPage.bind(browser);
  browser.newPage = async (...args: Parameters<Browser["newPage"]>) => {
    const p = await open(...args);
    await stubTiles(p);
    return p;
  };
  return browser;
}
