// Download the Fluent Emoji 3D images Pocket uses (quick add, Task K3) from
// microsoft/fluentui-emoji at a pinned commit, into an empty folder laid out
// like the repository: LICENSE, assets/<name>/metadata.json for every emoji,
// and the 3D PNG of each emoji in EXPENSE_EMOJI_SET. Only these files are
// fetched (about 6 MB), never the whole repository.
//
//   node scripts/emoji/fetch.mjs <out-dir>
//
// Then `scripts/emoji/build.mjs <out-dir>` makes the WebP files.
import { mkdir, readdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { EXPENSE_EMOJIS } from "../../packages/shared/src/domain/expense-emoji.ts";
import { FLUENT_COMMIT } from "./commit.mjs";

const RAW = `https://raw.githubusercontent.com/microsoft/fluentui-emoji/${FLUENT_COMMIT}`;
const TREE = `https://api.github.com/repos/microsoft/fluentui-emoji/git/trees/${FLUENT_COMMIT}?recursive=1`;

const out = process.argv[2];
if (!out) {
  console.error("usage: node scripts/emoji/fetch.mjs <out-dir>");
  process.exit(2);
}
await mkdir(out, { recursive: true });
if ((await readdir(out)).length > 0) {
  console.error(`${out} is not empty`);
  process.exit(2);
}

async function get(url, as = "buffer") {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url);
    if (res.ok)
      return as === "json" ? res.json() : Buffer.from(await res.arrayBuffer());
    if (attempt >= 3) throw new Error(`${res.status} ${url}`);
  }
}

async function save(path, body) {
  const file = join(out, path);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, body);
}

/** Runs `fn` over `items`, `n` at a time. */
async function pool(items, n, fn) {
  let next = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (next < items.length) await fn(items[next++]);
    }),
  );
}

await save("LICENSE", await get(`${RAW}/LICENSE`));
const tree = await get(TREE, "json");
if (tree.truncated) throw new Error("the tree listing is truncated");
const paths = tree.tree.map((t) => t.path);
const metas = paths.filter((p) => /^assets\/[^/]+\/metadata\.json$/.test(p));

const strip = (s) => s.replaceAll("️", "");
const wanted = new Map(EXPENSE_EMOJIS.map((e) => [strip(e), e]));
const folderOf = new Map();
await pool(metas, 16, async (p) => {
  const body = await get(`${RAW}/${encodeURI(p)}`);
  await save(p, body);
  const glyph = strip(JSON.parse(body.toString("utf8")).glyph ?? "");
  if (wanted.has(glyph)) folderOf.set(wanted.get(glyph), dirname(p));
});

const missing = EXPENSE_EMOJIS.filter((e) => !folderOf.has(e));
if (missing.length > 0)
  throw new Error(`no Fluent folder for ${missing.join(" ")}`);

// A person emoji keeps its skin-tone variants in sub-folders: take Default.
const pngs = EXPENSE_EMOJIS.map((e) => {
  const folder = folderOf.get(e);
  const png =
    paths.find((p) => p.startsWith(`${folder}/3D/`) && p.endsWith(".png")) ??
    paths.find(
      (p) => p.startsWith(`${folder}/Default/3D/`) && p.endsWith(".png"),
    );
  if (!png) throw new Error(`no 3D image for ${e} in ${folder}`);
  return png;
});
await pool(pngs, 8, async (p) => save(p, await get(`${RAW}/${encodeURI(p)}`)));
console.log(
  `${metas.length} metadata files, ${pngs.length} 3D images in ${out}`,
);
