// node --test scripts/stress/core.test.ts
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  centsFromText,
  differences,
  findNode,
  judge,
  parseUi,
  pick,
  rng,
  STRESS_BASE_CENTS,
  stressCents,
  stressIndex,
  typedAmount,
  WEIGHTS,
} from "./core.ts";

describe("the plan", () => {
  it("is the same for the same seed, and uses every action", () => {
    const a = rng(42);
    const b = rng(42);
    const first = Array.from({ length: 500 }, () => pick(a));
    assert.deepEqual(
      first,
      Array.from({ length: 500 }, () => pick(b)),
    );
    assert.deepEqual([...new Set(first)].sort(), Object.keys(WEIGHTS).sort());
  });
});

describe("the amounts", () => {
  it("name each write and read back", () => {
    assert.equal(stressCents(0), STRESS_BASE_CENTS);
    assert.equal(stressCents(7), 432_107);
    assert.equal(stressIndex(432_107), 7);
    assert.equal(stressIndex(1_200), null);
    assert.equal(typedAmount(432_107), "4321,07");
    assert.throws(() => stressCents(10_000));
  });

  it("read from the apps' text, narrow spaces and minus sign included", () => {
    assert.equal(centsFromText("4 321,07 €"), 432_107);
    assert.equal(centsFromText("Reste 785,65 € à dépenser"), 78_565);
    assert.equal(centsFromText("−12,00 €"), -1_200);
    assert.equal(centsFromText("rien"), null);
  });
});

describe("the screen", () => {
  const xml = `<?xml version='1.0' encoding='UTF-8' standalone='yes' ?><hierarchy rotation="0">
<node index="0" text="" class="android.widget.FrameLayout" content-desc="" clickable="false" focused="false" bounds="[0,0][1080,2400]">
<node index="1" text="Enregistrer" class="android.widget.Button" content-desc="" clickable="true" focused="false" bounds="[40,2000][1040,2140]" />
<node index="2" text="4321,07" class="android.widget.EditText" content-desc="Montant" clickable="true" focused="true" bounds="[40,300][1040,420]" />
<node index="3" text="L&apos;Épicerie &amp; co" class="android.widget.TextView" content-desc="" clickable="false" focused="false" bounds="[0,500][10,510]" />
</node></hierarchy>`;

  it("finds a node by text or description, with its centre", () => {
    const nodes = parseUi(xml);
    assert.equal(nodes.length, 4);
    const save = findNode(nodes, "Enregistrer");
    assert.deepEqual(save?.bounds, [40, 2000, 1040, 2140]);
    assert.equal(findNode(nodes, "Montant")?.focused, true);
    assert.equal(
      findNode(nodes, /Épicerie & co/)?.cls,
      "android.widget.TextView",
    );
    assert.equal(findNode(nodes, "Absent"), null);
  });
});

describe("the verdict", () => {
  it("passes when every saved write landed once and unknown ones at most once", () => {
    const v = judge(
      [
        { n: 0, cents: stressCents(0), seen: "saved" },
        { n: 1, cents: stressCents(1), seen: "unknown" },
        { n: 2, cents: stressCents(2), seen: "unknown" },
      ],
      [stressCents(0), stressCents(1), 1_200],
    );
    assert.equal(v.ok, true);
    assert.equal(v.landed, 2);
    assert.equal(v.unknownLanded, 1);
    assert.equal(v.unknownMissing, 1);
  });

  it("fails on a lost write, a doubled one, or one the run never made", () => {
    const v = judge(
      [
        { n: 0, cents: stressCents(0), seen: "saved" },
        { n: 1, cents: stressCents(1), seen: "unknown" },
      ],
      [stressCents(1), stressCents(1), stressCents(9)],
    );
    assert.equal(v.ok, false);
    assert.deepEqual(v.lost, [0]);
    assert.deepEqual(v.doubled, [1]);
    assert.deepEqual(v.strangers, [9]);
  });

  it("fails on a write the app refused that landed all the same", () => {
    const v = judge(
      [{ n: 0, cents: stressCents(0), seen: "refused" }],
      [stressCents(0)],
    );
    assert.equal(v.ok, false);
    assert.deepEqual(v.ghosts, [0]);
    assert.equal(
      judge([{ n: 0, cents: stressCents(0), seen: "refused" }], []).ok,
      true,
    );
  });

  it("lists the figures that differ, to the cent", () => {
    assert.deepEqual(
      differences(
        { "leftToSpend 2026-12": 78_565, "account a": 100 },
        { "leftToSpend 2026-12": 78_564, "account b": 5 },
      ),
      [
        { name: "account a", truth: 100, seen: null },
        { name: "account b", truth: null, seen: 5 },
        { name: "leftToSpend 2026-12", truth: 78_565, seen: 78_564 },
      ],
    );
  });
});
