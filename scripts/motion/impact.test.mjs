import assert from "node:assert/strict";
import test from "node:test";
import { droppedIds, receiptIds } from "./impact.mjs";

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
