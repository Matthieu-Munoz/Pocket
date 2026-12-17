import { strict as assert } from "node:assert";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
export const dir = "docs/design/motion";
export const read = (file) => readFileSync(file, "utf8");
const json = (file) => JSON.parse(read(join(dir, file)));
const many = (folder) =>
  readdirSync(join(dir, folder))
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => json(`${folder}/${f}`));
export const platforms = ["web", "android"];
export const curves = {
  fast: "spatial-fast",
  medium: "spatial-default",
  slow: "spatial-slow",
  base: "standard-spatial-fast",
  standard: "standard-spatial-default",
  sheet: "standard-spatial-slow",
  fx: "effects-fast",
  fade: "effects-default",
  slowFx: "effects-slow",
  exit: "exit",
};
export function load() {
  const groups = [
    ...many("specimens").sort((a, b) => a.order - b.order),
    json("flows.json"),
  ];
  const areas = json("areas.json");
  assert.deepEqual(
    readdirSync(join(dir, "interactions"))
      .filter((f) => f.endsWith(".json"))
      .sort(),
    Object.keys(areas)
      .map((id) => id + ".json")
      .sort(),
    "register each interaction file in areas.json",
  );
  return {
    groups,
    areas,
    samples: groups.flatMap((g) => g.items),
    rows: Object.keys(areas).flatMap((k) => {
      const rows = json(`interactions/${k}.json`);
      assert(
        rows.length && rows.every((r) => r.id.startsWith(k + ".")),
        "wrong or empty area " + k,
      );
      return rows;
    }),
    components: json("components.json"),
    legacy: json("coverage/legacy.json"),
    schema: json("schema.json"),
    tokens: json("../tokens.json"),
    principles: read(`${dir}/principles.md`),
  };
}
const hints = {
  money:
    "Speak the final amount once. Hide decorative columns. Keep the existing pause for computed speech.",
  form: "Keep the target, field value and error association stable. Announce validation through existing channels.",
  navigation:
    "Keep history and scroll anchors. Restore focus on cancellation and return. Respect Back and Escape.",
  action:
    "Preserve the accessible name, touch target and keyboard or TalkBack equivalent. Announce state once.",
};
export function resolve(a, id) {
  const r = typeof id === "string" ? a.rows.find((x) => x.id === id) : id;
  const spec = a.samples.find((x) => x.id === r.preview);
  const area = r.id.split(".")[0],
    section = a.areas[area];
  // Detail is a navigation example. A screen can own the transition directly.
  const components =
    r.components ?? (spec.id === "detail" ? [] : spec.components);
  const ownership = platforms.map((k) => `${k} · ${r[k]}`).join(" / ");
  const progress = platforms
    .map((k) => `${k} · ${r.implementation[k] ?? "n/a"}`)
    .join(" / ");
  const owners = {},
    tests = new Set(section.tests);
  for (const k of platforms) {
    if (r[k] === "n/a") continue;
    const references = components
      .map((c) => a.components[c])
      .filter((c) => c.owners[k]);
    owners[k] = [
      ...new Set(
        [
          r.owners?.[k],
          ...references.map((c) => c.owners[k]),
          area === "controls" && (references.length || r.owners?.[k])
            ? null
            : section.owners[k],
        ].filter(Boolean),
      ),
    ];
    for (const ref of references)
      for (const test of ref.tests ?? []) tests.add(test);
  }
  const still = platforms.every((k) => ["none", "n/a"].includes(r[k]));
  const native = platforms.every((k) => ["native", "n/a"].includes(r[k]));
  const inherited = platforms.every((k) => ["inherited", "n/a"].includes(r[k]));
  const access =
    r.access ??
    (components.includes("ResultStrip") ||
    ["balance", "amount", "quiet", "bar", "paymentFlow"].includes(spec.id)
      ? hints.money
      : r.origin === "navigation" ||
          ["sheet", "menu", "dialog", "detail"].includes(spec.id)
        ? hints.navigation
        : ["field", "keypad", "validate", "search"].includes(spec.id)
          ? hints.form
          : hints.action);
  const interrupt =
    r.interrupt ??
    (native
      ? "The platform handles cancellation. Restore the trigger, with no synthetic completion."
      : still
        ? "Keep the final state. Do not start a timeline."
        : "Retarget from the painted state. Cancel obsolete callbacks. Never block input or duplicate a write.");
  return {
    ...r,
    screen: section.title,
    components,
    guide: r.guide ?? section.guide,
    owners,
    tests: [...tests],
    ownership,
    progress,
    access,
    interrupt,
    status: r.status ?? spec.status,
    response:
      r.context ??
      (still
        ? r.outcome
        : native
          ? `Preserve native presentation and cancellation. ${r.outcome}`
          : inherited
            ? `Use the parent transition only. ${r.outcome}`
            : spec.proposal),
    reduced:
      r.reduced ??
      (still
        ? `Remain still. ${r.outcome}`
        : native
          ? "Follow the system preference. No additional travel or overlay."
          : inherited
            ? "Follow the parent reduced behavior with no second effect."
            : spec.reduced),
    haptic:
      r.android === "n/a"
        ? "none"
        : (r.haptic ??
          (native ? "native" : still || inherited ? "none" : spec.haptic)),
  };
}
const haptics = new Set([
  "none",
  "native",
  "VIRTUAL_KEY",
  "KEYBOARD_TAP",
  "LONG_PRESS",
  "CONFIRM",
  "REJECT",
  "TOGGLE_ON",
  "TOGGLE_OFF",
  "SEGMENT_TICK",
]);
const nonempty = (v) => typeof v === "string" && v.trim().length > 0;
const checkHaptic = (v, id) =>
  assert(
    v?.split(" / ").every((s) => haptics.has(s)),
    `${id} unknown haptic ${v}`,
  );
function indexed(list) {
  const ids = new Set();
  for (const { id } of list) {
    assert(!ids.has(id), `duplicate ${id}`);
    ids.add(id);
  }
  return ids;
}
function links() {
  const docs = new Map();
  return (path) => {
    assert(nonempty(path) && !path.includes(".."), `invalid path ${path}`);
    const [file, anchor] = path.split("#");
    assert(existsSync(file), `missing reference ${file}`);
    if (!anchor) return;
    if (!docs.has(file))
      docs.set(
        file,
        read(file)
          .split("\n")
          .filter((l) => l.startsWith("#"))
          .map((l) =>
            l
              .replace(/^#+ /, "")
              .toLowerCase()
              .replace(/[^a-z0-9 -]/g, "")
              .replaceAll(" ", "-"),
          ),
      );
    assert(docs.get(file).includes(anchor), `missing anchor ${path}`);
  };
}
export function validate(a) {
  const sampleIds = indexed(a.samples),
    ids = indexed(a.rows),
    link = links();
  const { properties: fields, required } = a.schema.items;
  const status = fields.status.enum,
    mode = a.schema.$defs.mode.enum;
  for (const [key, set] of Object.entries({
    interactions: ids,
    specimens: sampleIds,
    components: new Set(Object.keys(a.components)),
    areas: new Set(Object.keys(a.areas)),
  })) {
    for (const id of a.legacy[key])
      assert(set.has(id), `lost ${id} (retire in place)`);
  }
  for (const v of [...Object.values(a.components), ...Object.values(a.areas)]) {
    link(`docs/design/${v.guide}`);
    assert(Object.keys(v.owners).length, "missing owners");
    for (const path of [...Object.values(v.owners), ...(v.tests ?? [])])
      link(path);
  }
  for (const s of a.samples) {
    assert(
      /^[a-z][a-zA-Z0-9-]*$/.test(s.id) &&
        [s.title, s.trigger, s.proposal, s.reduced].every(nonempty) &&
        s.states?.length >= 2 &&
        s.components?.length,
      `incomplete ${s.id}`,
    );
    assert(
      status.includes(s.status) && ["w", "a", ""].includes(s.scope),
      `status/scope ${s.id}`,
    );
    assert(
      [...Object.keys(curves), "spin", "drop"].includes(s.curve),
      `token ${s.id}`,
    );
    checkHaptic(s.haptic, s.id);
    for (const c of s.components) assert(a.components[c], `missing ${c}`);
    if (s.flow) {
      assert(s.sequence?.length);
      for (const id of s.sequence)
        assert(
          a.samples.some(
            (t) => t.id === id && !t.flow && t.status === "approved",
          ),
          `invalid step ${id}`,
        );
    }
    if (s.status === "approved")
      assert(
        a.rows.some((r) => r.preview === s.id) ||
          a.samples.some(
            (flow) =>
              flow.flow &&
              flow.status === "approved" &&
              flow.sequence?.includes(s.id) &&
              a.rows.some((r) => r.preview === flow.id),
          ),
        `orphan ${s.id}`,
      );
  }
  for (const r of a.rows) {
    const label = `invalid interaction ${r.id}`;
    assert(
      required.every((k) => Object.hasOwn(r, k)),
      label,
    );
    for (const [key, v] of Object.entries(r)) {
      const field = fields[key];
      assert(field, `${label} field ${key}`);
      if (field.type === "string") assert(nonempty(v), `${label} ${key}`);
      if (field.enum) assert(field.enum.includes(v), `${label} ${key}`);
    }
    assert(
      new RegExp(fields.id.pattern).test(r.id) &&
        a.areas[r.id.split(".")[0]] &&
        sampleIds.has(r.preview),
      label,
    );
    const s = a.samples.find((x) => x.id === r.preview);
    assert(
      s.status === "approved" || r.status === s.status,
      `${label} unapproved preview`,
    );
    if (r.guide) link(`docs/design/${r.guide}`);
    if (r.components)
      assert(
        r.components.length && r.components.every((c) => a.components[c]),
        label,
      );
    if (r.haptic) checkHaptic(r.haptic, r.id);
    if (r.status === "retired")
      assert(r.gap && (!r.replacement || ids.has(r.replacement)), label);
    assert(r.web !== "n/a" || r.android !== "n/a", label);
    assert(
      Object.keys(r.implementation).every((k) => platforms.includes(k)),
      label,
    );
    for (const k of platforms) {
      assert(
        mode.includes(r[k]) &&
          (!(s.scope && s.scope !== k[0]) || r[k] === "n/a"),
        `${label} platform ${k}`,
      );
      const state = r.implementation[k];
      if (r[k] === "n/a") {
        assert(!state, label);
        continue;
      }
      if (r.owners?.[k]) link(r.owners[k]);
      assert(
        fields.implementation.additionalProperties.enum.includes(state) &&
          resolve(a, r).owners[k].length,
        `${label} implementation ${k}`,
      );
      if (state === "partial" || state === "missing")
        assert(nonempty(r.gap), `${label} gap`);
      if (state === "verified") {
        const proof = r.evidence?.[k];
        for (const key of [
          "test",
          "visual",
          "reduced",
          ...(k === "android" ? ["device"] : []),
        ]) {
          assert(nonempty(proof?.[key]), `${label} needs ${key}`);
          link(proof[key]);
        }
      }
    }
  }
  const { motion: m, size } = a.tokens;
  const ms = (t) => Number.parseInt(t.$value, 10);
  assert.equal(size.pressDepth.$value, "3dp");
  assert.equal(ms(m.budget.arrival), 400);
  assert.equal(ms(m.budget.balance), 700);
  assert.equal(m.stagger.cap.$value, 8);
  assert.equal(ms(m.stagger.list), 20);
  assert.equal(ms(m.stagger.digit), 30);
  assert.equal(ms(m.stagger.menu), 15);
  for (const [group, values] of [
    [
      m.web,
      {
        exit: 150,
        spatialFast: 221,
        spatialDefault: 325,
        spatialSlow: 449,
        effectsFast: 107,
        effectsDefault: 165,
        effectsSlow: 234,
      },
    ],
    [
      m.webStandard,
      { spatialFast: 137, spatialDefault: 193, spatialSlow: 296 },
    ],
  ]) {
    for (const [k, n] of Object.entries(values))
      assert.equal(group[k].$value.duration, `${n}ms`, `${k} budget`);
  }
  assert(
    Number.parseInt(m.webStandard.spatialDefault.$value.duration, 10) +
      ms(m.stagger.list) * (m.stagger.cap.$value - 1) <=
      ms(m.budget.arrival),
  );
  assert(
    Number.parseInt(m.web.spatialDefault.$value.duration, 10) +
      Number.parseInt(m.web.exit.$value.duration, 10) +
      ms(m.stagger.digit) * 7 <=
      ms(m.budget.balance),
  );
}
