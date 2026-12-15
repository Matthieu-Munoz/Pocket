import type { Device, Id, IsoDate } from "@pocket/shared";
import { deviceRows } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { tellApart } from "./same-name";

const A = "00000000-0000-7000-8000-00000000000a" as Id;
const B = "00000000-0000-7000-8000-00000000000b" as Id;
const C = "00000000-0000-7000-8000-00000000000c" as Id;
const device = (id: Id, over: Partial<Device>): Device => ({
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

describe("tellApart (G-18)", () => {
  it("adds the day each was added to devices of one name, this one included", () => {
    const rows = rowsOf([
      device(A, { createdAt: "2026-12-01T10:00:00.000Z" }),
      // 23:30 UTC on the 11th is the 12th in Paris.
      device(B, {
        createdAt: "2026-12-11T23:30:00.000Z",
        lastSeenAt: "2026-12-13T11:00:00.000Z",
      }),
      device(C, { label: "Pixel 8", platform: "android" }),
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
      device(A, {}),
      device(B, { revokedAt: "2026-12-13T09:00:00.000Z" }),
    ]);
    expect(rows.map((r) => r.meta)).toEqual(["Cet appareil"]);
  });
});
