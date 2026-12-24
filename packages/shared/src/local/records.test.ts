import { describe, expect, it } from "vitest";
import type { Id } from "../domain/primitives";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import {
  DEVICE_PLATFORMS,
  deviceRecordSchema,
  hlcSchema,
  metaRecordSchema,
  parseRecord,
  RECORD_VERSION,
  recordSchemas,
  recordVersionsKey,
  transactionRecordSchema,
} from "./records";
import { RECORD_KINDS } from "./types";

const DEVICE = "0193a5b2-7c00-7000-8000-0000000000d1" as Id;
const HLC = `1765400000000-0001-${DEVICE}`;
const at = "2026-12-10T08:00:00.000Z";

const loyer = () => {
  const line = W.lines.find((l) => l.id === X.lines.loyer);
  if (!line) throw new Error("no Loyer");
  return line;
};
const lineRecord = (over: Record<string, unknown> = {}) => ({
  kind: "line",
  id: X.lines.loyer,
  v: 1,
  hlc: HLC,
  deletedAt: null,
  data: loyer(),
  ...over,
});

describe("record kinds", () => {
  it("are the 14 domain tables' (transaction_tags folded, sync_ops gone), the roster, meta and the first month's start", () => {
    expect(RECORD_KINDS).toEqual([
      "settings",
      "monthStartRule",
      "account",
      "pot",
      "group",
      "line",
      "lineOverride",
      "transaction",
      "tag",
      "pendingTransfer",
      "carriedEntry",
      "monthClose",
      "closedMonthEdit",
      "checkIn",
      "device",
      "meta",
      "firstMonth",
      "unplannedKept",
    ]);
    expect(Object.keys(recordSchemas)).toEqual([...RECORD_KINDS]);
    expect(Object.keys(RECORD_VERSION)).toEqual([...RECORD_KINDS]);
  });

  it("start at version 1, as one key for the snapshot", () => {
    expect(Object.values(RECORD_VERSION).every((v) => v === 1)).toBe(true);
    expect(recordVersionsKey()).toBe(
      `${RECORD_KINDS.map((k) => `${k}:1`).join(",")},checks:2`,
    );
  });
});

describe("hlcSchema", () => {
  it.each([
    ["a real clock", HLC, true],
    ["the zero clock", `0000000000000-0000-${DEVICE}`, true],
    ["a hex counter", `1765400000000-00ff-${DEVICE}`, true],
    ["a device id that isn't a UUID", "1765400000000-0001-dev1", false],
    ["short millis", `176540000000-0001-${DEVICE}`, false],
    ["an upper-case counter", `1765400000000-00FF-${DEVICE}`, false],
  ])("%s", (_name, hlc, ok) => {
    expect(hlcSchema.safeParse(hlc).success).toBe(ok);
  });

  it("compares as a string: later millis, then counter, then device", () => {
    const clocks = [
      `1765400000001-0000-${DEVICE}`,
      `1765400000000-0002-${DEVICE}`,
      `0000000000000-0000-${DEVICE}`,
      `1765400000000-0002-0193a5b2-7c00-7000-8000-0000000000d2`,
    ];
    expect([...clocks].sort()).toEqual([
      clocks[2],
      clocks[1],
      clocks[3],
      clocks[0],
    ]);
  });
});

describe("recordSchemas", () => {
  it("parse every row of the example world as its kind (tags as ids)", () => {
    const tagId = new Map(W.tags.map((t) => [t.name, t.id]));
    const cases: [keyof typeof recordSchemas, unknown[]][] = [
      ["settings", [W.settings]],
      [
        "monthStartRule",
        W.rules.map((r) => ({
          ...r,
          id: DEVICE,
          createdAt: at,
          updatedAt: at,
        })),
      ],
      ["account", W.accounts],
      ["pot", W.pots],
      ["group", W.groups],
      ["line", W.lines],
      ["lineOverride", W.overrides],
      [
        "transaction",
        W.transactions.map((t) => ({
          ...t,
          tags: t.tags.map((n) => tagId.get(n)),
        })),
      ],
      ["tag", W.tags],
      ["pendingTransfer", W.pendingTransfers],
      ["carriedEntry", W.carried],
      ["monthClose", W.closes],
    ];
    for (const [kind, rows] of cases) {
      for (const row of rows) {
        expect(recordSchemas[kind].safeParse(row).error?.issues ?? []).toEqual(
          [],
        );
      }
    }
  });

  it("a transaction's tags are tag ids, [] by default", () => {
    const tx = W.transactions.find((t) => t.id === X.transactions.sortiesResto);
    if (!tx) throw new Error("no Resto");
    expect(
      transactionRecordSchema.safeParse({
        ...tx,
        tags: [X.tags.anniversaireLea],
      }).success,
    ).toBe(true);
    expect(transactionRecordSchema.safeParse(tx).success).toBe(false); // names
    const { tags: _names, ...untagged } = tx;
    expect(transactionRecordSchema.parse(untagged).tags).toEqual([]);
  });

  it("a close gets lateChangesIn {} by default", () => {
    const close = W.closes[0];
    if (!close) throw new Error("no close");
    const { lateChangesIn: _gone, ...old } = close;
    expect(recordSchemas.monthClose.parse(old).lateChangesIn).toEqual({});
  });

  it("a close from before D14 has no split; a pot choice may carry its share", () => {
    const close = W.closes[0];
    if (!close) throw new Error("no close");
    const parsed = recordSchemas.monthClose.parse(close);
    expect(parsed.leftoverSplit ?? null).toBeNull();
    expect(
      recordSchemas.monthClose.parse({
        ...close,
        leftoverChoice: { kind: "pot", potId: DEVICE, amount: 8000 },
        leftoverSplit: { pot: 8000, nextMonth: 4640 },
      }).leftoverSplit,
    ).toEqual({ pot: 8000, nextMonth: 4640 });
  });

  it("an unplannedKept is a transaction id (D14)", () => {
    const row = {
      id: DEVICE,
      transactionId: X.transactions.pharmacie,
      createdAt: at,
      updatedAt: at,
    };
    expect(recordSchemas.unplannedKept.parse(row)).toEqual(row);
    expect(
      recordSchemas.unplannedKept.safeParse({ ...row, transactionId: "x" })
        .success,
    ).toBe(false);
  });

  it("a roster device: platform, label, X25519 public key", () => {
    const device = {
      id: DEVICE,
      platform: "android",
      label: "Pixel 8",
      publicKey: "Q0ecmWI0FATR0b9csNCMwCsDLB2Iqv-g0YbG1Eym-xk",
      revokedAt: null,
      createdAt: at,
      updatedAt: at,
    };
    expect(deviceRecordSchema.safeParse(device).success).toBe(true);
    expect(DEVICE_PLATFORMS).toEqual(["android", "web"]);
    for (const bad of [
      { platform: "ios" },
      { label: " " },
      { publicKey: "Q0ecmWI0FATR0b9csNCMwCsDLB2Iqv+g0YbG1Eym/xk" },
      { publicKey: "Q0ecmWI0FATR0b9csNCMwCsDLB2Iqv-g0YbG1Eym-x" },
    ]) {
      expect(deviceRecordSchema.safeParse({ ...device, ...bad }).success).toBe(
        false,
      );
    }
  });

  it("the meta record names its Pocket and first device", () => {
    expect(
      metaRecordSchema.safeParse({
        id: DEVICE,
        pocketId: X.settings,
        createdByDeviceId: DEVICE,
        createdAt: at,
        updatedAt: at,
      }).success,
    ).toBe(true);
    expect(
      metaRecordSchema.safeParse({ id: DEVICE, createdAt: at, updatedAt: at })
        .success,
    ).toBe(false);
  });
});

describe("parseRecord", () => {
  it("parses a live record, defaults applied", () => {
    const { weekDay: _w, ...withoutDay } = loyer();
    const r = parseRecord(lineRecord({ data: withoutDay }));
    expect(r.ok).toBe(true);
    if (r.ok && r.record.kind === "line") {
      expect(r.record.data?.weekDay).toBeNull();
      expect(r.record.hlc).toBe(HLC);
    }
  });

  it("parses a tombstone, with its data or without (after 30 days)", () => {
    expect(parseRecord(lineRecord({ deletedAt: at })).ok).toBe(true);
    const wiped = parseRecord(lineRecord({ deletedAt: at, data: null }));
    expect(wiped).toEqual({
      ok: true,
      record: {
        kind: "line",
        id: X.lines.loyer,
        v: 1,
        hlc: HLC,
        deletedAt: at,
        data: null,
      },
    });
  });

  it.each([
    ["a kind this app doesn't know", { kind: "budget" }],
    ["a version newer than this app's", { v: 2 }],
  ])("quarantines %s as version", (_name, over) => {
    expect(parseRecord(lineRecord(over))).toEqual({
      ok: false,
      reason: "version",
    });
  });

  it.each([
    ["not an object", null],
    ["no clock", lineRecord({ hlc: undefined })],
    ["a bad clock", lineRecord({ hlc: "yesterday" })],
    ["version 0", lineRecord({ v: 0 })],
    [
      "data failing its schema",
      lineRecord({ data: { ...loyer(), amount: 0 } }),
    ],
    ["data of another id", lineRecord({ id: X.lines.netflix })],
    ["a live record without data", lineRecord({ data: null })],
    [
      "a line that starts in no year",
      lineRecord({ data: { ...loyer(), startMonth: "0000-01" } }),
    ],
    [
      "a line that ends after 2199",
      lineRecord({ data: { ...loyer(), endMonth: "2200-01" } }),
    ],
    [
      "a line paid in more than 120 times",
      lineRecord({
        data: { ...loyer(), instalmentCount: 121, instalmentTotal: 121_000 },
      }),
    ],
  ])("quarantines %s as schema", (_name, input) => {
    expect(parseRecord(input)).toEqual({ ok: false, reason: "schema" });
  });
});
