// Tiny adb helpers for the finish round's Android capture (android-shots.mjs).
import { execFileSync } from "node:child_process";

export const SERIAL = "emulator-5554";
export const adb = (...args) =>
  execFileSync("adb", ["-s", SERIAL, ...args], {
    encoding: "utf8",
    maxBuffer: 64 << 20,
  });
/** A command's raw bytes (a PNG). */
export const adbBytes = (...args) =>
  execFileSync("adb", ["-s", SERIAL, ...args], { maxBuffer: 64 << 20 });
export const sh = (cmd) => adb("shell", cmd);
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const unescapeXml = (s) =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#10;/g, "\n")
    .replace(/&amp;/g, "&");

export function dump() {
  for (let i = 0; i < 4; i++) {
    try {
      sh("uiautomator dump /sdcard/finish-ui.xml >/dev/null");
      const xml = adb("exec-out", "cat", "/sdcard/finish-ui.xml");
      const nodes = [];
      for (const m of xml.matchAll(/<node\b([^>]*)\/?>/g)) {
        const a = {};
        for (const [, k, v] of m[1].matchAll(/([\w-]+)="([^"]*)"/g))
          a[k] = unescapeXml(v);
        const b = /\[(\d+),(\d+)\]\[(\d+),(\d+)\]/.exec(a.bounds ?? "");
        if (!b) continue;
        nodes.push({
          text: a.text ?? "",
          desc: a["content-desc"] ?? "",
          cls: a.class ?? "",
          clickable: a.clickable === "true",
          scrollable: a.scrollable === "true",
          bounds: b.slice(1).map(Number),
        });
      }
      return nodes;
    } catch {}
  }
  return [];
}

export function find(nodes, label, { clickable = false } = {}) {
  const hit = (s) => (typeof label === "string" ? s === label : label.test(s));
  return (
    nodes.find(
      (n) => (hit(n.text) || hit(n.desc)) && (!clickable || n.clickable),
    ) ?? null
  );
}

export const center = (n) => [
  Math.round((n.bounds[0] + n.bounds[2]) / 2),
  Math.round((n.bounds[1] + n.bounds[3]) / 2),
];

export async function tap(label, opts = {}) {
  const until = Date.now() + (opts.wait ?? 6000);
  while (Date.now() < until) {
    const nodes = dump();
    const n = find(nodes, label, opts);
    if (n) {
      const [x, y] = center(n);
      sh(`input tap ${x} ${y}`);
      await sleep(opts.after ?? 1200);
      return true;
    }
    await sleep(500);
  }
  console.log(`  ! not found: ${label}`);
  return false;
}

export const back = async () => {
  sh("input keyevent KEYCODE_BACK");
  await sleep(1000);
};
export const swipe = async (x1, y1, x2, y2, ms = 400) => {
  sh(`input swipe ${x1} ${y1} ${x2} ${y2} ${ms}`);
  await sleep(900);
};
