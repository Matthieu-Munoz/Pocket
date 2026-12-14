import type { Device, Id, IsoDate, MeResponse } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  backupFileName,
  dataHomeBody,
  homePhones,
  mustBeOnline,
  PHONE_SEEN_WITHIN_MS,
  phoneReady,
  stepLabel,
  stillOff,
  turnOffFromBrowser,
  unconfirmedSince,
  unsentCard,
  unsentDeleteTitle,
  webModeScreen,
} from "./logic";

const POCKET = "01939a00-0000-7000-8000-000000000001";
const WEB = "01939a00-0000-7000-8000-0000000000a1";
const PIXEL8 = "01939a00-0000-7000-8000-0000000000b1" as Id;
const PIXEL6 = "01939a00-0000-7000-8000-0000000000b2";
const OLD = "01939a00-0000-7000-8000-0000000000b3";

const device = (
  id: string,
  platform: Device["platform"],
  label: string,
  lastSeenAt: string,
  revokedAt: string | null = null,
): Device =>
  ({
    id,
    platform,
    label,
    lastSeenAt,
    createdAt: "2026-12-01T10:00:00.000Z",
    revokedAt,
    publicKey: "A".repeat(43),
  }) as Device;

function meWith(
  pocket: Partial<MeResponse["pocket"]>,
  devices: Device[] = [],
): MeResponse {
  return {
    user: { id: POCKET, name: "Camille", email: "c@x.fr", pictureUrl: null },
    pocket: {
      id: POCKET,
      syncMode: "cloud",
      homeDevice: null,
      keyEpoch: 1,
      pendingKeyEpoch: null,
      ...pocket,
    },
    devices,
    deviceId: WEB,
  } as MeResponse;
}

describe("webModeScreen", () => {
  it("cloud: the app as usual", () => {
    expect(webModeScreen(meWith({}).pocket)).toBe("normal");
  });

  it("local: a browser is never the home, so always the data-home screen", () => {
    const pocket = meWith({
      syncMode: "local",
      homeDevice: {
        id: PIXEL8,
        platform: "android",
        label: "Pixel 8",
        lastSeenAt: "2026-12-11T10:00:00.000Z",
      },
    }).pocket;
    expect(webModeScreen(pocket)).toBe("dataHome");
  });
});

describe("homePhones", () => {
  it("lists only live Android phones, the most recently seen first", () => {
    const me = meWith({}, [
      device(WEB, "web", "Firefox sur Mac", "2026-12-13T10:00:00.000Z"),
      device(PIXEL6, "android", "Pixel 6", "2026-11-03T10:00:00.000Z"),
      device(PIXEL8, "android", "Pixel 8", "2026-12-13T09:00:00.000Z"),
      device(
        OLD,
        "android",
        "Vieux",
        "2026-12-13T09:30:00.000Z",
        "2026-12-12T00:00:00.000Z",
      ),
    ]);
    expect(homePhones(me).map((d) => d.label)).toEqual(["Pixel 8", "Pixel 6"]);
  });
});

describe("phoneReady", () => {
  const now = Date.parse("2026-12-13T10:00:00.000Z");
  it("a phone seen within the server's hour of resolution is taken as online", () => {
    const seen = new Date(now - PHONE_SEEN_WITHIN_MS + 1000).toISOString();
    expect(phoneReady({ lastSeenAt: seen }, now)).toBe(true);
  });
  it("one seen longer ago must open Pocket first", () => {
    const seen = new Date(now - PHONE_SEEN_WITHIN_MS - 1000).toISOString();
    expect(phoneReady({ lastSeenAt: seen }, now)).toBe(false);
  });
});

describe("copy", () => {
  it("the backup's file name carries the day", () => {
    expect(backupFileName("2026-12-11" as IsoDate)).toBe(
      "pocket-2026-12-11.pocket",
    );
  });

  it("the steps and notes name the phone", () => {
    expect(stepLabel(2)).toBe("Étape 2 sur 3");
    expect(mustBeOnline("Pixel 6")).toBe(
      "Pixel 6 doit être en ligne et à jour. Ouvre Pocket dessus, puis réessaie.",
    );
    expect(stillOff("Pixel 8")).toBe(
      "La synchronisation est toujours désactivée sur Pixel 8.",
    );
    expect(dataHomeBody("Pixel 8", "vu il y a 2 jours")).toBe(
      "Ton Pocket est sur ton téléphone Pixel 8 (vu il y a 2 jours). La synchronisation est désactivée, donc cet appareil ne peut pas les voir.",
    );
  });

  it("the unsent card counts the changes, French typography included", () => {
    expect(unsentCard(3, "Pixel 8")).toBe(
      "3 modifications n’ont pas pu être envoyées : la synchronisation a été désactivée sur Pixel 8.",
    );
    expect(unsentCard(1, "Pixel 8")).toBe(
      "1 modification n’a pas pu être envoyée : la synchronisation a été désactivée sur Pixel 8.",
    );
    expect(unsentDeleteTitle(3)).toBe("Supprimer ces 3 modifications ?");
    expect(unsentDeleteTitle(1)).toBe("Supprimer cette modification ?");
  });
});

describe("turning sync off from this browser (never the home)", () => {
  it("nothing is pushed just to be deleted: the server copy goes, then this browser keeps its own changes since five minutes before the phone was last seen as unsent", async () => {
    const calls: string[] = [];
    const kept = await turnOffFromBrowser({
      api: {
        pocketSyncMode: async ({ body }) => {
          calls.push(
            `sync-mode ${body.mode} ${body.mode === "local" ? body.homeDeviceId : ""}`,
          );
          return {} as never;
        },
      },
      phone: { id: PIXEL8, lastSeenAt: "2026-12-13T10:30:00.000Z" },
      keepOwnUnsent: async (since) => {
        calls.push(`keep since ${new Date(since).toISOString()}`);
        return 2;
      },
    });
    expect(kept).toBe(2);
    expect(calls).toEqual([
      `sync-mode local ${PIXEL8}`,
      "keep since 2026-12-13T10:25:00.000Z",
    ]);
  });

  it("the server refusing: nothing is kept back", async () => {
    const calls: string[] = [];
    await expect(
      turnOffFromBrowser({
        api: {
          pocketSyncMode: async () => {
            throw new Error("refused");
          },
        },
        phone: { id: PIXEL8, lastSeenAt: "2026-12-13T10:30:00.000Z" },
        keepOwnUnsent: async () => {
          calls.push("keep");
          return 0;
        },
      }),
    ).rejects.toThrow("refused");
    expect(calls).toEqual([]);
  });

  it("the margin", () => {
    expect(unconfirmedSince({ lastSeenAt: "2026-12-13T10:30:00.000Z" })).toBe(
      Date.parse("2026-12-13T10:25:00.000Z"),
    );
  });
});
