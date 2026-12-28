import { DISCOVERY_STORAGE_KEY } from "@pocket/shared";
import Storage from "expo-sqlite/kv-store";
import { expect, it } from "vitest";
import { forgetHeld } from "./device-record";
import { keepTried, triedNow } from "./tried";

it("a gesture sends its own slip away, never another that goes with it", () => {
  Storage.setItemSync(DISCOVERY_STORAGE_KEY, "{}");
  forgetHeld();
  expect(triedNow({ key: "discovery" })).toBe(false);
  keepTried("month");
  expect(triedNow({ key: "discovery" })).toBe(true);
  expect(triedNow({ key: "transfer" })).toBe(false);
});
