import assert from "node:assert/strict";

import test from "node:test";
import { load, resolve, validate } from "./catalog.mjs";
import { generate } from "./generate.mjs";
import { assess } from "./impact.mjs";

test("year month headings stay descriptive and cell links retain navigation", () => {
  const c = load();
  const heading = resolve(c, "ahead.month.select-a-year-grid-month-heading");
  assert.equal(heading.web, "none");
  assert.equal(heading.android, "n/a");
  assert.equal(heading.preview, "year");
  assert.equal(
    resolve(c, "ahead.year.open-a-real-or-planned-cell-with-enter").web,
    "custom",
  );
});

test("migration and deterministic standalone builds", () => {
  const a = load();
  validate(a);
  assert.ok(a.samples.length >= 75);
  assert.ok(a.rows.length > 296);
  assert.equal(a.samples.filter((x) => x.flow).length, 4);
  assert.equal(
    a.rows.filter((x) => x.preview === "detail" && x.context).length >= 34,
    true,
  );
  assert.deepEqual(generate(a), generate(load()));
  assert.equal(resolve(a, "add.expense.save-suggestion").preview, "quickFlow");
  assert.equal(a.samples.find((s) => s.id === "visibility").status, "study");
});
for (const [name, mutate] of Object.entries({
  duplicate: (a) => a.rows.push(a.rows[0]),
  dangling: (a) => (a.rows[0].preview = "gone"),
  reduced: (a) => (a.samples[0].reduced = ""),
  platform: (a) => (a.rows[0].web = ""),
  token: (a) => (a.samples[0].curve = "made-up"),
  haptic: (a) => (a.samples[0].haptic = "vibration"),
  evidence: (a) => (a.rows[0].implementation.web = "verified"),
  component: (a) => (a.samples[0].components = ["Gone"]),
  budget: (a) => (a.tokens.motion.stagger.list.$value = "75ms"),
  lost: (a) => a.rows.splice(2, 1),
  study: (a) => (a.rows[0].preview = "visibility"),
})) {
  test(`reject ${name}`, () => {
    const a = load();
    mutate(a);
    assert.throws(() => validate(a));
  });
}
test("evidence binds the file contents and requires a real decision", () => {
  const a = load(),
    path = "apps/mobile/src/ui/add/AddScreen.tsx";
  const row = a.rows.find((x) => x.id === "add.expense.save-suggestion");
  const receipt = {
    ids: [row.id],
    decision: "reuse",
    reason: "Preserve submit behavior",
    evidence: "AddScreen.sync.test.tsx and reduced replay",
  };
  assert.throws(() => assess(a, path, "x", null));
  assert.throws(() => assess(a, path, "x", { ...receipt, digest: "stale" }));
  assert.throws(() =>
    assess(a, path, "x", { ...receipt, digest: "x", ids: ["unknown"] }),
  );
  assert.throws(() =>
    assess(a, path, "x", { ...receipt, digest: "x", reason: "" }),
  );
  assert.doesNotThrow(() => assess(a, path, "x", { ...receipt, digest: "x" }));
});

test("raw timings and direct vibration fail without flagging tokenized motion", async () => {
  const { risk } = await import("./impact.mjs");
  for (const s of [
    "transition: color 190ms;",
    "duration: 201",
    "navigator.vibrate(4)",
    "withSpring(x, { damping: 1 })",
    "duration-200",
    "animation: in .3s ease",
    "animate-spin duration-[200ms]",
  ])
    assert(risk(s).length, s);
  assert.deepEqual(
    risk(
      "withSpring(\n value,\n token\n)\nanimation: in var(--duration-effects-fast) var(--delay, 0ms);",
    ),
    [],
  );
});
test("preview tokens come from the source", () => {
  const a = load();
  a.tokens.motion.offset.sharedAxis.$value = "44dp";
  assert.match(generate(a)["docs/design/motion-library.html"], /"axis":44/);
});

test("cancellation lifts the face without a reward or second cue", () => {
  const row = resolve(load(), "controls.button.cancel");
  assert.equal(row.haptic, "none");
  assert.match(row.response, /No release gleam/);
  assert.match(row.reduced, /instantly/);
});

test("context links to the affected component or screen rather than unrelated sample owners", () => {
  const a = load();
  const result = resolve(a, "controls.result.update");
  assert(!result.owners.web.some((path) => path.endsWith("button.tsx")));
  const detail = resolve(a, "activity.detail.inspect-a-transaction");
  assert.deepEqual(detail.components, ["TransactionRow"]);
  assert(!detail.owners.android.some((path) => path.includes("AccountRow")));
});
test("month calculation uses the large loader and keeps Compose ownership", () => {
  const row = resolve(load(), "close.loading");
  assert.equal(row.preview, "loader");
  assert.equal(row.android, "native");
  assert(row.owners.web.includes("apps/web/src/ui/close/close-loading.tsx"));
});

test("Comptes shares Home's saved slip and inline bar, keeping detail for accounts and pots", () => {
  const catalogue = load();
  const entry = (id) => resolve(catalogue, `accounts.${id}`);
  for (const [id, preview] of [
    ["ink.cest-fait", "slip"],
    ["loan.open-in-place", "lineOpen"],
    ["line.read-a-day", "readDay"],
    ["pot.change-the-monthly-amount", "laterLevel"],
  ]) {
    const row = entry(id);
    assert.equal(row.preview, preview);
    assert.equal(row.status, "approved");
    assert.equal(row.haptic, preview === "slip" ? "CONFIRM" : "none");
    assert.match(row.reduced, /immediate|at once|instant|final height/i);
  }
  const detail = entry("detail.open-an-account-savings-pocket-or-loan");
  assert.equal(detail.android, "native");
  assert.doesNotMatch(detail.action, /loan/);
  assert.equal(
    catalogue.samples.find((s) => s.id === "laterLevel").durationMs,
    250,
  );
});

test("ink still belongs to the approved payment flow and cannot become an orphan", () => {
  const catalogue = load();
  validate(catalogue);
  const payment = catalogue.samples.find((s) => s.id === "paymentFlow");
  payment.sequence = payment.sequence.filter((id) => id !== "ink");
  assert.throws(() => validate(catalogue), /orphan ink/);
});

test("Add has a direct emoji action on both platforms and Android month fields open the month list", () => {
  const c = load();
  const emoji = resolve(c, "add.picker.click-the-emoji-on-a-suggestion");
  assert.equal(emoji.android, "custom");
  assert.equal(emoji.web, "custom");
  assert.equal(
    resolve(c, "controls.months.choose-a-form-month").preview,
    "months",
  );
});

test("Plan preview belongs to desktop and never writes or moves in reduced mode", () => {
  const catalogue = load();
  const live = resolve(catalogue, "plan.margin.preview");
  assert.equal(live.android, "n/a");
  assert.equal(live.status, "approved");
  assert.match(live.reduced, /immediate/i);
  assert.equal(
    resolve(catalogue, "plan.radio.change-this-month-or-all-months").preview,
    "segment",
  );
  assert.equal(
    resolve(catalogue, "plan.save.save-a-line-or-group").preview,
    "planSave",
  );
});

test("the changed-month link keeps the existing after-close destination on both platforms", () => {
  const { owners } = resolve(load(), "close.detail.view-changes-after-closing");
  assert.ok(owners.web.includes("apps/web/src/ui/bars/month-header.tsx"));
  assert.ok(owners.android.includes("apps/mobile/src/ui/plan/PlanScreen.tsx"));
});

test("Activité totals, direct editing, saving and undo follow the locked screen", () => {
  const catalogue = load();
  const keep = resolve(catalogue, "activity.duplicate.keep");
  assert.equal(keep.preview, "snack");
  assert.equal(keep.haptic, "none");
  assert.match(keep.outcome, /Annuler/);
  const pocket = resolve(catalogue, "activity.pocket.filter");
  assert.equal(pocket.preview, "activityTotal");
  assert.match(pocket.reduced, /immediate/i);
  assert.match(
    resolve(catalogue, "activity.detail.inspect-a-transaction").outcome,
    /form/,
  );
  assert.match(
    resolve(catalogue, "activity.transaction.edit").outcome,
    /Annuler/,
  );
  assert.equal(
    resolve(catalogue, "activity.detail.open-faire-le-point").status,
    "retired",
  );
});

test("Both forecast readers track months and rows expand locally", () => {
  const c = load();
  for (const [id, sample] of Object.entries({
    "pocket.read": "readMonth",
    "lines.read": "monthMarker",
    "detail.open-a-coming-month": "lineOpen",
    "detail.open-a-subscription": "lineOpen",
    "amount.change-a-subscription": "trialCost",
  })) {
    const item = resolve(c, `ahead.${id}`);
    assert.equal(item.preview, sample);
    assert.equal(item.status, "approved");
    assert.equal(item.android, "custom");
  }
  assert.equal(
    resolve(c, "ahead.year.navigate-vue-annee-with-arrow-keys").status,
    "retired",
  );
});

test("D14: Rapports, Clôture and Point follow their locks on web and Android", () => {
  const c = load();
  for (const id of [
    "reports.chart.open-the-report",
    "reports.chart.select-a-month",
    "reports.month.change-the-breakdown-month",
    "reports.detail.choose-a-group-bar-or-hors-plan",
  ]) {
    const r = resolve(c, id);
    assert.equal(r.status, "approved", id);
    assert.equal(r.web, "custom", id);
    assert.equal(r.android, "custom", id);
    assert.ok(r.reduced && r.access && r.interrupt && r.context, id);
  }
  assert.equal(resolve(c, "reports.chart.select-a-month").preview, "readMonth");
  assert.equal(
    resolve(c, "reports.month.change-the-breakdown-month").preview,
    "bar",
  );
  assert.equal(
    resolve(c, "reports.detail.choose-a-group-bar-or-hors-plan").preview,
    "lineOpen",
  );
  // The old chart's two IDs retired with the chart itself (x-web-reports),
  // replaced by the reader.
  for (const id of [
    "reports.segment.switch-between-six-and-twelve-months",
    "reports.chart.hover-or-focus-a-month",
  ]) {
    const r = resolve(c, id);
    assert.equal(r.status, "retired", id);
    assert.equal(r.replacement, "reports.chart.select-a-month", id);
    assert.match(r.gap, /retire.*reports\.chart\.select-a-month/s, id);
  }
  const stroke = c.samples.find((s) => s.id === "pocketClose");
  assert.equal(stroke?.status, "approved");
  for (const id of [
    "close.close.cloturer-the-budget-month",
    "check-in.finish.terminer-the-weekly-review",
  ])
    assert.equal(resolve(c, id).preview, "pocketClose", id);
  assert.equal(
    resolve(c, "close.step.continue-or-return-through-the-review").preview,
    "slip",
  );
  assert.equal(
    resolve(c, "close.radio.choose-what-happens-to-the-leftover").preview,
    "laterLevel",
  );
  assert.equal(
    resolve(c, "check-in.chip.assign-a-line-to-an-unplanned-transaction")
      .preview,
    "planSave",
  );
  const reveal = resolve(c, "home.lines.reveal-above-the-dock");
  assert.equal(reveal.preview, "lineOpen");
  assert.equal(reveal.status, "approved");
  assert.match(reveal.reduced, /at once/);
  assert.match(resolve(c, "home.lines.open").context, /reveal-above-the-dock/);
});

test("D14.3: the check-in's count follows the engine, not min(amount, line left)", async () => {
  // Imprévus 440 €, Pharmacie 20 € hors plan (Imprévus 420 € left). Ranging
  // it in Courses (78 € left) frees Imprévus' 20 € and uses Courses' 20 €:
  // Reste à dépenser doesn't move; with Courses dépassé it drops by 20 €.
  const { readFileSync } = await import("node:fs");
  const row = resolve(
    load(),
    "check-in.chip.assign-a-line-to-an-unplanned-transaction",
  );
  assert.doesNotMatch(row.outcome, /counts up/);
  assert.match(row.outcome, /new value/);
  for (const [where, text] of [
    ["context", row.context],
    [
      "weekly-check-in.md",
      readFileSync("docs/design/screens/weekly-check-in.md", "utf8"),
    ],
    [
      "reports-close-redesign.md",
      readFileSync(
        "docs/design/motion/references/reports-close-redesign.md",
        "utf8",
      ),
    ],
  ]) {
    assert.doesNotMatch(
      text,
      /counts (_Reste à dépenser_ and the amount per day )?up by what that line still had/,
      where,
    );
    assert.match(text, /engine/, where);
    assert.match(text, /catchesUnplanned/, where);
    assert.match(text, /no surprises line/, where);
    assert.match(text, /down/, where);
  }
});
