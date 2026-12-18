import { existsSync, writeFileSync } from "node:fs";
import { load, read, resolve, validate } from "./catalog.mjs";
import { generate } from "./generate.mjs";
import { impact } from "./impact.mjs";

const [task, ...args] = process.argv.slice(2);
const option = (k) =>
  args.includes(`--${k}`) ? args[args.indexOf(`--${k}`) + 1] : undefined;
const normalize = (text) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
function main() {
  const a = load();
  validate(a);
  if (task === "find") {
    const terms = normalize(args.join(" ")).split(" ");
    const match = (text) => terms.every((t) => normalize(text).includes(t));
    const exact = a.rows.find((r) => r.id === args.join(" "));
    const rows = (exact ? [exact] : a.rows)
      .map((r) => resolve(a, r))
      .filter((r) =>
        match(
          [
            r.id,
            r.screen,
            r.preview,
            r.action,
            r.response,
            r.components.join(" "),
            Object.values(r.owners).flat().join(" "),
          ].join(" "),
        ),
      );
    const samples = exact
      ? []
      : a.samples.filter((s) =>
          match([s.id, s.title, s.curve, s.components.join(" ")].join(" ")),
        );
    for (const s of samples)
      console.log(
        s.id +
          " · " +
          s.status +
          " · " +
          s.title +
          " · docs/design/motion-library.html#sample-" +
          s.id,
      );
    for (const r of rows)
      console.log(
        r.id +
          " · " +
          r.status +
          " · " +
          r.preview +
          " · " +
          r.action +
          "\n  " +
          r.ownership +
          " · " +
          r.progress +
          "\n  " +
          r.response +
          "\n  Access — " +
          r.access +
          "\n  Interrupt — " +
          r.interrupt +
          (r.gap ? "\n  Gap — " + r.gap : "") +
          "\n  Reduced — " +
          r.reduced +
          " · Android — " +
          r.haptic +
          "\n  " +
          Object.values(r.owners).flat().join(" ") +
          "\n  docs/design/motion-library.html#interaction-" +
          r.id,
      );
    if (!rows.length && !samples.length)
      throw Error(
        "No matching entry. Check the screen and extend the catalogue before implementing.",
      );
    return;
  }
  if (task === "impact" || task === "record") {
    let record;
    if (task === "record") {
      const start = args.indexOf("--");
      if (start < 0 || start === args.length - 1)
        throw Error(
          "Use --ids id,... --decision reuse|extend|unchanged|native|none --reason text --evidence text [--replace] -- path ...",
        );
      record = {
        decision: option("decision"),
        ids: option("ids")?.split(","),
        reason: option("reason"),
        evidence: option("evidence"),
        area: option("area"),
        replace: args.slice(0, start).includes("--replace"),
        files: args.slice(start + 1),
      };
    }
    const lines = impact(a, {
      base: option("base"),
      record,
      check: args.includes("--require-evidence"),
    });
    console.log(
      record
        ? "Recorded " +
            record.files.length +
            " reviewed files. Run pnpm motion:check."
        : lines.join("\n") || "No affected UI surfaces.",
    );
    return;
  }
  if (!["check", "build"].includes(task)) throw Error("Unknown motion command");
  for (const [path, text] of Object.entries(generate(a))) {
    if (task === "build") writeFileSync(path, text);
    else if (!existsSync(path) || read(path) !== text)
      throw Error(`${path} is stale. Run pnpm motion:build.`);
  }
  if (task === "check") impact(a, { check: true });
  console.log(
    "Motion " +
      task +
      " passed · " +
      a.samples.filter((s) => !s.flow).length +
      " samples · " +
      a.groups.at(-1).items.length +
      " flows · " +
      a.rows.length +
      " interactions · " +
      Object.keys(a.areas).length +
      " areas · " +
      Object.keys(a.components).length +
      " components",
  );
}
try {
  main();
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
