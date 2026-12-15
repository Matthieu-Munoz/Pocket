import { describe, expect, it } from "vitest";
import type { Device } from "../api/devices";
import type { Id, IsoDate } from "../domain/primitives";
import {
  browserLabel,
  deviceRows,
  rosterFrom,
  seenMeta,
  tellApart,
} from "./devices";

const key = "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8";
const device = (over: Partial<Device>): Device => ({
  id: "00000000-0000-7000-8000-000000000001" as Id,
  platform: "android",
  label: "Pixel 8",
  publicKey: key,
  appVersion: null,
  createdAt: "2026-11-01T10:00:00.000Z",
  lastSeenAt: "2026-12-13T10:00:00.000Z",
  revokedAt: null,
  ...over,
});

describe("seenMeta", () => {
  const today = "2026-12-13" as IsoDate;
  it("says today, yesterday, a few days ago, then the date (Paris time)", () => {
    expect(seenMeta("2026-12-13T08:00:00.000Z", today).text).toBe(
      "Vu aujourd’hui",
    );
    // 23:30 UTC on the 12th is the 13th in Paris.
    expect(seenMeta("2026-12-12T23:30:00.000Z", today).text).toBe(
      "Vu aujourd’hui",
    );
    expect(seenMeta("2026-12-12T10:00:00.000Z", today).text).toBe("Vu hier");
    expect(seenMeta("2026-12-11T10:00:00.000Z", today).text).toBe(
      "Vu il y a 2 jours",
    );
    expect(seenMeta("2026-12-07T10:00:00.000Z", today).text).toBe(
      "Vu il y a 6 jours",
    );
    expect(seenMeta("2026-11-03T10:00:00.000Z", today)).toEqual({
      text: "Vu le 3 nov.",
      spoken: "vu le 3 novembre",
    });
    expect(seenMeta("2026-11-01T10:00:00.000Z", today).text).toBe(
      "Vu le 1er nov.",
    );
  });
});

describe("deviceRows", () => {
  it("puts this device first, then the others by last seen, without the revoked", () => {
    const rows = deviceRows(
      [
        device({
          id: "00000000-0000-7000-8000-00000000000a" as Id,
          label: "Pixel 6",
          lastSeenAt: "2026-11-03T10:00:00.000Z",
        }),
        device({
          id: "00000000-0000-7000-8000-00000000000b" as Id,
          label: "Firefox sur Mac",
          platform: "web",
        }),
        device({
          id: "00000000-0000-7000-8000-00000000000c" as Id,
          label: "Pixel 8",
        }),
        device({
          id: "00000000-0000-7000-8000-00000000000d" as Id,
          label: "Vieux",
          revokedAt: "2026-12-01T10:00:00.000Z",
        }),
      ],
      "00000000-0000-7000-8000-00000000000c" as Id,
      "2026-12-13" as IsoDate,
    );
    expect(rows.map((r) => [r.label, r.meta, r.icon, r.isThis])).toEqual([
      ["Pixel 8", "Cet appareil", "smartphone", true],
      ["Firefox sur Mac", "Vu aujourd’hui", "computer", false],
      ["Pixel 6", "Vu le 3 nov.", "smartphone", false],
    ]);
    expect(rows[0]?.spoken).toBe("Pixel 8, cet appareil.");
    expect(rows[2]?.spoken).toBe("Pixel 6, vu le 3 novembre.");
  });
});

describe("rosterFrom", () => {
  it("hands over the live devices with their raw public keys", () => {
    const roster = rosterFrom([
      device({}),
      device({
        id: "00000000-0000-7000-8000-00000000000d" as Id,
        revokedAt: "2026-12-01T10:00:00.000Z",
      }),
    ]);
    expect(roster).toHaveLength(1);
    expect(roster[0]?.publicKey).toHaveLength(32);
    expect(roster[0]?.label).toBe("Pixel 8");
  });
});

describe("browserLabel", () => {
  it("names the browser and the system", () => {
    expect(
      browserLabel(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 14.1; rv:133.0) Gecko/20100101 Firefox/133.0",
      ),
    ).toBe("Firefox sur Mac");
    expect(
      browserLabel(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      ),
    ).toBe("Chrome sur Windows");
    expect(
      browserLabel(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
      ),
    ).toBe("Safari sur Mac");
    expect(
      browserLabel(
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
      ),
    ).toBe("Edge sur Linux");
    expect(browserLabel("")).toBe("Navigateur");
  });
});

describe("tellApart (G-18)", () => {
  const A = "00000000-0000-7000-8000-00000000000a" as Id;
  const B = "00000000-0000-7000-8000-00000000000b" as Id;
  const C = "00000000-0000-7000-8000-00000000000c" as Id;
  const sameName = (id: Id, over: Partial<Device>): Device => ({
    id,
    platform: "web",
    label: "Chrome sur Windows",
    publicKey: "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8",
    appVersion: null,
    createdAt: "2026-12-12T10:00:00.000Z",
    lastSeenAt: "2026-12-13T10:00:00.000Z",
    revokedAt: null,
    ...over,
  });
  const rowsOf = (devices: Device[]) =>
    tellApart(deviceRows(devices, A, "2026-12-13" as IsoDate), devices);

  it("adds the day each was added to devices of one name, this one included", () => {
    const rows = rowsOf([
      sameName(A, { createdAt: "2026-12-01T10:00:00.000Z" }),
      // 23:30 UTC on the 11th is the 12th in Paris.
      sameName(B, {
        createdAt: "2026-12-11T23:30:00.000Z",
        lastSeenAt: "2026-12-13T11:00:00.000Z",
      }),
      sameName(C, { label: "Pixel 8", platform: "android" }),
    ]);
    expect(rows.map((r) => [r.id, r.meta, r.spoken])).toEqual([
      [
        A,
        "Cet appareil · ajouté le 1er déc.",
        "Chrome sur Windows, cet appareil, ajouté le 1er décembre.",
      ],
      [
        B,
        "Vu aujourd’hui · ajouté le 12 déc.",
        "Chrome sur Windows, vu aujourd’hui, ajouté le 12 décembre.",
      ],
      // A name held by one device keeps its meta.
      [C, "Vu aujourd’hui", "Pixel 8, vu aujourd’hui."],
    ]);
  });

  it("a removed device's name doesn't count", () => {
    const rows = rowsOf([
      sameName(A, {}),
      sameName(B, { revokedAt: "2026-12-13T09:00:00.000Z" }),
    ]);
    expect(rows.map((r) => r.meta)).toEqual(["Cet appareil"]);
  });
});
