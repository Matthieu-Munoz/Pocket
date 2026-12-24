import assert from "node:assert/strict";
import test from "node:test";
import { candidates, droppedIds, receiptIds, replaceHint } from "./impact.mjs";

test("a new receipt keeps the file's earlier IDs, in order, once", () => {
  assert.deepEqual(
    receiptIds({ ids: ["home.reveal", "controls.button.press"] }, [
      "controls.button.press",
      "home.bars.open",
    ]),
    ["home.reveal", "controls.button.press", "home.bars.open"],
  );
  assert.deepEqual(receiptIds(undefined, ["home.reveal"]), ["home.reveal"]);
  assert.deepEqual(receiptIds({ baseline: true }, ["home.reveal"]), [
    "home.reveal",
  ]);
});

test("--replace drops the earlier IDs on purpose", () => {
  assert.deepEqual(
    receiptIds({ ids: ["home.reveal"] }, ["home.bars.open"], {
      replace: true,
    }),
    ["home.bars.open"],
  );
});

test("an ID a file had at the base and lost since is flagged", () => {
  const before = {
    "a.tsx": { ids: ["home.reveal", "home.bars.open"] },
    "b.tsx": { ids: ["plan.sheet"] },
    "gone.tsx": { ids: ["close.slip"] },
    "base.tsx": { baseline: true },
  };
  const after = {
    "a.tsx": { ids: ["home.bars.open"] },
    "b.tsx": { ids: ["plan.sheet", "plan.row"] },
    "base.tsx": { ids: ["controls.button.press"] },
  };
  assert.deepEqual(droppedIds(before, after), {
    "a.tsx": ["home.reveal"],
  });
  assert.deepEqual(droppedIds({}, after), {});
});

test("merged IDs that clash with a native or none decision ask for --replace", () => {
  const rows = {
    "controls.sheet.open": { web: "native", android: "native" },
    "home.reveal": { web: "transition", android: "spring" },
  };
  const rowOf = (id) => rows[id];
  assert.match(
    replaceHint(
      "apps/web/src/ui/a.tsx",
      { decision: "native", ids: ["controls.sheet.open"] },
      { ids: ["home.reveal"] },
      rowOf,
    ),
    /apps\/web\/src\/ui\/a\.tsx keeps home\.reveal from its earlier receipt.*native.*--replace/,
  );
  // Given in this receipt: assess reports it, no hint.
  assert.equal(
    replaceHint(
      "apps/web/src/ui/a.tsx",
      { decision: "native", ids: ["home.reveal"] },
      undefined,
      rowOf,
    ),
    null,
  );
  // --replace, or a decision that takes any ID: no hint.
  assert.equal(
    replaceHint(
      "apps/web/src/ui/a.tsx",
      { decision: "native", ids: ["controls.sheet.open"], replace: true },
      { ids: ["home.reveal"] },
      rowOf,
    ),
    null,
  );
  assert.equal(
    replaceHint(
      "apps/web/src/ui/a.tsx",
      { decision: "reuse", ids: ["controls.sheet.open"] },
      { ids: ["home.reveal"] },
      rowOf,
    ),
    null,
  );
});

test("the drag that closes a sheet is a motion surface", () => {
  assert.ok(candidates().includes("apps/web/src/ui/pocket/use-drag-down.ts"));
});
