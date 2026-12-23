// Gathers what every probed screen attached into one report, the findings
// that repeat across modes on one line.
import { mkdirSync, writeFileSync } from "node:fs";
import { cpus, loadavg } from "node:os";
import path from "node:path";
import type { Reporter, TestCase, TestResult } from "@playwright/test/reporter";
import type { Recorded } from "./kit";
import type { ProbeAnimation, ProbeEvent } from "./recorder";

const DIR = path.join(__dirname, "../../node_modules/.cache/motion-probe");

type Finding = {
  flag:
    | "SNAP"
    | "STRAY"
    | "MISUSE"
    | "REDUCED"
    | "REPLAY"
    | "SWAP"
    | "COLOR"
    | "SCROLL";
  screen: string;
  name: string;
  modes: string[];
  line: string;
};

const COLOUR =
  /^(opacity|color|backgroundColor|fill|stroke|boxShadow|outlineColor|border\w*Color|fontVariationSettings|filter|textDecorationColor|caretColor)$/;

const TOKENS: Record<string, number> = {
  "spatial-fast": 221,
  "spatial-default": 325,
  "spatial-slow": 449,
  "effects-fast": 107,
  "effects-default": 165,
  "effects-slow": 234,
  "standard-spatial-fast": 137,
  "standard-spatial-default": 193,
  "standard-spatial-slow": 296,
};
/** A transition turned back midway: the browser shortens it by itself. */
const turnedBack = (a: ProbeAnimation) =>
  a.what === "transition" &&
  a.durationToken === "none" &&
  a.easingToken
    .split("|")
    .some((e) => a.duration < (TOKENS[e.replace(/-fallback$/, "")] ?? 0));

function animationFlags(a: ProbeAnimation): string[] {
  if (a.infinite || a.duration === 0 || turnedBack(a)) return [];
  if (a.el.includes("::view-transition") && a.durationToken !== "none")
    return [];
  const out: string[] = [];
  const look = `${a.el} ${a.prop} ${a.duration} ms ${a.easing} (${a.durationToken} / ${a.easingToken})`;
  if (a.durationToken === "none" || a.easingToken === "none")
    out.push(`STRAY|${look}`);
  else {
    const same = a.durationToken
      .split("|")
      .some((d) =>
        a.easingToken.split("|").some((e) => e.replace(/-fallback$/, "") === d),
      );
    if (!same) out.push(`MISUSE|mixed tokens: ${look}`);
    const props = a.prop.split(",");
    const spatial = /spatial/.test(a.durationToken);
    if (spatial && props.every((p) => COLOUR.test(p)))
      out.push(`MISUSE|a spatial token on colour or opacity: ${look}`);
    if (/effects/.test(a.durationToken) && props.some((p) => !COLOUR.test(p)))
      if (a.moves) out.push(`MISUSE|an effects token on movement: ${look}`);
  }
  return out;
}

/** More than this many changes together are reported as one. */
const MANY = 6;
const area = (e: ProbeEvent) => {
  const [w, h] = (e.box.split("@")[0] ?? "").split("×").map(Number);
  return (w ?? 0) * (h ?? 0);
};

const shown = (e: ProbeEvent) =>
  `${e.kind.toUpperCase()} at ${e.t} ms (frame ${e.frame}, ${e.dt} ms long): ${e.el} ${e.box} “${e.text}”: ${e.detail}${e.others ? ` (+${e.others} alike)` : ""} · in ${e.where || "body"}`;

export default class ProbeReporter implements Reporter {
  private recorded: Recorded[] = [];
  private broken: string[] = [];
  private begun = Date.now();

  onTestEnd(test: TestCase, result: TestResult) {
    const body = result.attachments.find((a) => a.name === "probe")?.body;
    if (body) this.recorded.push(...JSON.parse(body.toString()));
    if (result.status !== "passed" && result.status !== "skipped")
      this.broken.push(
        `${test.title}: ${result.error?.message?.split("\n")[0]}`,
      );
  }

  onEnd() {
    const findings = new Map<string, Finding>();
    const add = (
      r: Recorded,
      flag: Finding["flag"],
      key: string,
      line: string,
    ) => {
      const k = `${flag}|${r.screen}|${r.name}|${key}`;
      const mode = `${r.mode.size} ${r.mode.motion}`;
      const known = findings.get(k);
      if (known) {
        if (!known.modes.includes(mode)) known.modes.push(mode);
      } else
        findings.set(k, {
          flag,
          screen: r.screen,
          name: r.name,
          modes: [mode],
          line,
        });
    };
    const strays = new Map<string, { line: string; at: Set<string> }>();
    for (const r of this.recorded) {
      const reduced = r.mode.motion === "reduced";
      // Under reduced motion a box takes its new place at once: right.
      // A text that changes frame after frame is a figure counting.
      const swaps = new Map<string, number>();
      for (const e of r.events)
        if (e.kind === "swap") swaps.set(e.el, (swaps.get(e.el) ?? 0) + 1);
      const events = r.events.filter(
        (e) =>
          !(reduced && (e.kind === "move" || e.kind === "resize")) &&
          !(e.kind === "swap" && (swaps.get(e.el) ?? 0) > 5),
      );
      // A screen or a pane replaced in one frame is one finding.
      const clusters: ProbeEvent[][] = [];
      for (const e of events) {
        const last = clusters.at(-1);
        if (last && e.frame - (last.at(-1)?.frame ?? 0) <= 1) last.push(e);
        else clusters.push([e]);
      }
      for (const c of clusters.filter((c) => c.length > MANY)) {
        const n = (kind: string) => c.filter((e) => e.kind === kind).length;
        const top = c
          .filter((e) => !/^(body|html)/.test(e.el))
          .sort((a, b) => area(b) - area(a))
          .slice(0, 4);
        add(
          r,
          "SNAP",
          "many",
          `${c.length} elements at once at ${c[0].t} ms: ${[
            "appear",
            "vanish",
            "swap",
            "move",
            "resize",
            "color",
          ]
            .filter(n)
            .map((k) => `${n(k)} ${k}`)
            .join(
              ", ",
            )}. Largest:${top.map((e) => `\n    - ${shown(e)}`).join("")}`,
        );
      }
      for (const e of clusters.filter((c) => c.length <= MANY).flat()) {
        const key = `${e.kind}|${e.el}|${e.kind === "color" ? e.detail : ""}`;
        add(
          r,
          e.kind === "swap" ? "SWAP" : e.kind === "color" ? "COLOR" : "SNAP",
          key,
          shown(e),
        );
      }
      // The page or a list put elsewhere in one frame.
      for (const s of r.scrolls)
        if (Math.abs(s.by) > 24 && s.frames < 3 !== reduced)
          add(
            r,
            "SCROLL",
            s.el,
            `${s.el} scrolled ${s.by} px in ${s.frames} frame${s.frames > 1 ? "s" : ""}`,
          );
      for (const a of r.animations) {
        for (const flag of animationFlags(a)) {
          const [kind, line] = flag.split("|", 2) as [string, string];
          const known = strays.get(`${kind} ${line}`) ?? {
            line: `${kind} ${line}`,
            at: new Set<string>(),
          };
          known.at.add(
            `${r.screen}: ${r.name} (${r.mode.size} ${r.mode.motion})`,
          );
          strays.set(`${kind} ${line}`, known);
        }
        if (reduced && a.moves && !a.infinite && a.duration > 0)
          add(
            r,
            "REDUCED",
            `${a.el}${a.prop}`,
            `${a.el} ${a.what} ${a.prop} ${a.duration} ms`,
          );
        if (r.quiet && /pocket-(rise|step-in)/.test(a.what))
          add(r, "REPLAY", a.el, `${a.what} on ${a.el}`);
      }
      if (reduced)
        for (const g of r.glides)
          add(
            r,
            "REDUCED",
            `glide${g.el}`,
            `glides ${g.travel} over ${g.frames} frames: ${g.el} · in ${g.where}`,
          );
    }
    const missed = this.recorded.filter((r) => r.failed);
    const done = this.recorded.filter((r) => !r.failed);
    const lines = [
      "# Motion probe",
      "",
      `${done.length} interactions recorded, ${missed.length} not driven, ${findings.size} flags, ${strays.size} token flags, in ${Math.round((Date.now() - this.begun) / 1000)} s. Load average at the end: ${loadavg()[0].toFixed(0)} on ${cpus().length} cores.`,
      "",
    ];
    const byName = new Map<string, Finding[]>();
    for (const f of findings.values()) {
      const k = `${f.screen}: ${f.name}`;
      byName.set(k, [...(byName.get(k) ?? []), f]);
    }
    for (const [name, list] of [...byName].sort()) {
      lines.push(`## ${name}`);
      for (const f of list)
        lines.push(`- **${f.flag}** [${f.modes.join(", ")}] ${f.line}`);
      lines.push("");
    }
    lines.push("## Tokens", "");
    for (const s of strays.values())
      lines.push(
        `- ${s.line}\n  - ${[...s.at].slice(0, 4).join("; ")}${s.at.size > 4 ? `; and ${s.at.size - 4} more` : ""}`,
      );
    lines.push("", "## Not driven", "");
    for (const r of missed)
      lines.push(
        `- ${r.screen}: ${r.name} (${r.mode.size} ${r.mode.motion}): ${r.failed}`,
      );
    for (const b of this.broken) lines.push(`- the test failed: ${b}`);
    const idle = done.filter((r) => r.idle);
    if (idle.length > 0) lines.push("", "## Nothing changed (PROBE_CHECK)", "");
    for (const r of idle)
      lines.push(
        `- ${r.screen}: ${r.name} (${r.mode.size} ${r.mode.motion}): ${r.events.length} events, ${r.animations.length} animations`,
      );
    lines.push("", "## Clean", "");
    const flagged = new Set([...byName.keys()]);
    for (const n of [
      ...new Set(done.map((r) => `${r.screen}: ${r.name}`)),
    ].sort())
      if (!flagged.has(n)) lines.push(`- ${n}`);
    mkdirSync(DIR, { recursive: true });
    writeFileSync(path.join(DIR, "report.md"), `${lines.join("\n")}\n`);
    writeFileSync(
      path.join(DIR, "report.json"),
      JSON.stringify(this.recorded, null, 1),
    );
    process.stdout.write(
      `\nmotion probe: ${done.length} interactions, ${missed.length} not driven, ${findings.size} flags, ${strays.size} token flags\n  ${path.join(DIR, "report.md")}\n`,
    );
  }
}
