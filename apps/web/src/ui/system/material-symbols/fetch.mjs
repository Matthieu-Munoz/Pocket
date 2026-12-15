// Fetches the Material Symbols Rounded subset the web app uses (ICON_NAMES,
// with Pocket's axes) from Google Fonts into this folder, so the site serves
// the font itself and no page reaches Google (Phase 7, ledger S6). Run it
// again after adding a glyph to icon-names.ts:
//
//   node --experimental-strip-types apps/web/src/ui/system/material-symbols/fetch.mjs
import { writeFileSync } from "node:fs";
import { materialSymbolsHref } from "../icon-names.ts";

// Google answers WOFF2 to a browser that reads it.
const BROWSER =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

const href = materialSymbolsHref();
const css = await (
  await fetch(href, { headers: { "User-Agent": BROWSER } })
).text();
const url = /src:\s*url\(([^)]+)\)\s*format\('woff2'\)/.exec(css)?.[1];
if (!url) throw new Error(`no woff2 in Google's answer:\n${css}`);
const font = Buffer.from(await (await fetch(url)).arrayBuffer());
const here = new URL(".", import.meta.url);
writeFileSync(new URL("material-symbols-rounded.woff2", here), font);
writeFileSync(
  new URL("subset.json", here),
  `${JSON.stringify({ href }, null, 2)}\n`,
);
console.log(`material-symbols-rounded.woff2: ${font.length} bytes`);
