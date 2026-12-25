import {
  ApiError,
  type Device,
  type Id,
  type IsoDate,
  type MeResponse,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  backupFileName,
  beforeModeRead,
  browserScreen,
  SYNC_MODE_COPY as C,
  dataHomeBody,
  homePhones,
  mustBeOnline,
  PHONE_SEEN_WITHIN_MS,
  pendingKeep,
  phoneBehind,
  phoneReady,
  phonesAfterPush,
  readTurnedOffHere,
  recoverTurnOff,
  stepLabel,
  stillOff,
  type TurnedOffHere,
  turnedOffKey,
  turnOffFromBrowser,
  turnOffFromTab,
  turnOffNote,
  turnOffWriter,
  unsentCard,
  unsentDeleteTitle,
  unsentMayMiss,
  webModeScreen,
  writeTurnedOffHere,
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
  more: Partial<Device> = {},
): Device =>
  ({
    id,
    platform,
    label,
    lastSeenAt,
    createdAt: "2026-12-01T10:00:00.000Z",
    revokedAt,
    publicKey: "A".repeat(43),
    stoppedAt: null,
    caughtUp: true,
    ...more,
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

  it("leaves out a phone whose copy froze when sync went off; lists one that isn't caught up, to be disabled", () => {
    const me = meWith({}, [
      device(PIXEL8, "android", "Pixel 8", "2026-12-13T09:00:00.000Z", null, {
        caughtUp: false,
      }),
      device(PIXEL6, "android", "Pixel 6", "2026-12-13T09:30:00.000Z", null, {
        stoppedAt: "2026-12-10T09:00:00.000Z",
      }),
    ]);
    const phones = homePhones(me);
    expect(phones.map((d) => d.label)).toEqual(["Pixel 8"]);
    expect(phoneBehind(phones[0] as Device)).toBe(true);
    // An older server says nothing: caught up.
    expect(phoneBehind({})).toBe(false);
    expect(C.notCaughtUpMeta).toBe(
      "Pas à jour : ouvre Pocket sur ce téléphone.",
    );
  });
});

describe("phonesAfterPush (G-30)", () => {
  const me = meWith({}, [
    device(PIXEL8, "android", "Pixel 8", "2026-12-13T09:00:00.000Z", null, {
      caughtUp: false,
    }),
  ]);

  it("reads the phones only once this browser's own changes are sent", async () => {
    const order: string[] = [];
    const read = await phonesAfterPush({
      push: async () => {
        order.push("push");
        await Promise.resolve();
        order.push("sent");
        return 0;
      },
      me: async () => {
        order.push("me");
        return me;
      },
    });
    expect(order).toEqual(["push", "sent", "me"]);
    expect(read.phones.map(phoneBehind)).toEqual([true]);
    expect(read.pocketId).toBe(me.pocket.id);
  });

  it("lists them all the same when the push fails: the server still checks at step 3", async () => {
    const read = await phonesAfterPush({
      push: () => Promise.reject(new Error("offline")),
      me: async () => me,
    });
    expect(read.phones).toHaveLength(1);
  });
});

describe("browserScreen", () => {
  const stopped = (syncMode: "cloud" | "local") =>
    meWith(
      syncMode === "local"
        ? {
            syncMode,
            homeDevice: {
              id: PIXEL8,
              platform: "android",
              label: "Pixel 8",
              lastSeenAt: "2026-12-11T10:00:00.000Z",
            },
          }
        : {},
      [
        device(
          WEB,
          "web",
          "Firefox sur Mac",
          "2026-12-13T10:00:00.000Z",
          null,
          {
            stoppedAt: "2026-12-12T10:00:00.000Z",
          },
        ),
      ],
    );

  it("sync off: the data-home screen", () => {
    expect(browserScreen(stopped("local"), { pulled: true })).toBe("dataHome");
  });

  it("sync back on and this browser stopped: its old copy never resumes", () => {
    expect(browserScreen(stopped("cloud"), { pulled: true })).toBe("stopped");
  });

  it("a new copy (pairing again, not pulled to the end yet, or read before it): the app, while the server clears the mark", () => {
    expect(browserScreen(stopped("cloud"), { pulled: false })).toBe("normal");
    expect(browserScreen(meWith({}), { pulled: true })).toBe("normal");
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
    // The phone that kept the budget was removed: none to name.
    expect(stillOff(null)).toBe("La synchronisation est toujours désactivée.");
    expect(dataHomeBody(null, "")).toBe(
      "La synchronisation est désactivée, et le téléphone qui gardait ton budget n’est plus dans ton Pocket.",
    );
    expect(dataHomeBody("Pixel 8", "vu il y a 2 jours")).toBe(
      "Tes données sont sur ton téléphone Pixel 8 (vu il y a 2 jours). La synchronisation y est désactivée\u00a0: cet appareil ne peut pas les voir.",
    );
  });

  it("the unsent card counts the changes, French typography included", () => {
    expect(unsentCard(3, "Pixel 8")).toBe(
      "3 modifications n’ont pas pu être envoyées : la synchronisation a été désactivée sur Pixel 8.",
    );
    expect(unsentCard(1, "Pixel 8")).toBe(
      "1 modification n’a pas pu être envoyée : la synchronisation a été désactivée sur Pixel 8.",
    );
    // Sync back on, nothing names the phone it was turned off from (G-19).
    expect(unsentCard(3, null)).toBe(
      "3 modifications n’ont pas pu être envoyées.",
    );
    expect(unsentCard(1, null)).toBe("1 modification n’a pas pu être envoyée.");
    // 0 takes the singular, verb and participle too (09-content § Numbers).
    expect(unsentCard(0, null)).toBe("0 modification n’a pas pu être envoyée.");
  });

  it("the other unsent sentences agree with the count, 0 and 1 in the singular", () => {
    const N = "\u202f";
    expect(unsentMayMiss(2, "Pixel 8")).toBe(
      "2 modifications n’ont peut-être pas atteint Pixel 8.",
    );
    expect(unsentMayMiss(1, "Pixel 8")).toBe(
      "1 modification n’a peut-être pas atteint Pixel 8.",
    );
    expect(unsentMayMiss(0, "Pixel 8")).toBe(
      "0 modification n’a peut-être pas atteint Pixel 8.",
    );
    expect(unsentDeleteTitle(3)).toBe(`Supprimer ces 3 modifications${N}?`);
    expect(unsentDeleteTitle(1)).toBe(`Supprimer cette modification${N}?`);
    expect(unsentDeleteTitle(3)).toBe("Supprimer ces 3 modifications ?");
    expect(unsentDeleteTitle(1)).toBe("Supprimer cette modification ?");
  });

  it("turned off from this browser, the card says only what is known", () => {
    expect(unsentMayMiss(2, "Pixel 8")).toBe(
      "2 modifications n’ont peut-être pas atteint Pixel 8.",
    );
    expect(unsentMayMiss(1, "Pixel 8")).toBe(
      "1 modification n’a peut-être pas atteint Pixel 8.",
    );
  });

  it("the stopped browser", () => {
    expect(C.stoppedTitle).toBe("La synchronisation est de nouveau activée.");
    expect(C.addThisBrowser).toBe("Ajouter ce navigateur");
  });
});

describe("turning sync off from this browser (never the home)", () => {
  const POCKET_ID = POCKET as Id;
  function memory() {
    const items = new Map<string, string>();
    return {
      getItem: (k: string) => items.get(k) ?? null,
      setItem: (k: string, v: string) => void items.set(k, v),
      removeItem: (k: string) => void items.delete(k),
    };
  }

  it("nothing is pushed just to be deleted: the server copy goes, then this browser keeps its own changes pushed past what the phone had pulled; a mark covers the keep until it is done", async () => {
    const calls: string[] = [];
    const marks: (TurnedOffHere | null)[] = [];
    const kept = await turnOffFromBrowser({
      api: {
        pocketSyncMode: async ({ body }) => {
          calls.push(
            `sync-mode ${body.mode} ${body.mode === "local" ? body.homeDeviceId : ""} ${body.proof}`,
          );
          return {
            homeDevice: { id: PIXEL8, label: "Pixel 8", pulledSeq: 41 },
          } as never;
        },
      },
      phone: { id: PIXEL8, label: "Pixel 8" },
      proof: "held",
      keepOwnUnsent: async (home) => {
        calls.push(`keep past ${home.pulledSeq}`);
        return 2;
      },
      mark: (m) => marks.push(m),
    });
    expect(kept).toBe(2);
    expect(calls).toEqual([`sync-mode local ${PIXEL8} held`, "keep past 41"]);
    const base = { homeId: PIXEL8, homeLabel: "Pixel 8" };
    expect(marks).toEqual([
      { ...base, pulledSeq: null, kept: false },
      { ...base, pulledSeq: 41, kept: false },
      { ...base, pulledSeq: 41, kept: true },
    ]);
  });

  it("the server refusing: nothing is kept back, and the mark goes", async () => {
    const calls: string[] = [];
    const marks: (TurnedOffHere | null)[] = [];
    await expect(
      turnOffFromBrowser({
        api: {
          pocketSyncMode: async () => {
            throw new ApiError(409, "home_not_caught_up", "refused");
          },
        },
        phone: { id: PIXEL8, label: "Pixel 8" },
        keepOwnUnsent: async () => {
          calls.push("keep");
          return 0;
        },
        mark: (m) => marks.push(m),
      }),
    ).rejects.toThrow("refused");
    expect(calls).toEqual([]);
    expect(marks.at(-1)).toBeNull();
  });

  it.each([
    new ApiError(0, "network", "lost reply"),
    new ApiError(200, "bad_response", "truncated"),
    new ApiError(502, "server", "gateway"),
    new ApiError(408, "timeout", "timeout"),
    new Error("interrupted"),
  ])("recovers a committed request after %s", async (error) => {
    const storage = memory();
    const local = meWith({
      syncMode: "local",
      homeDevice: {
        id: PIXEL8,
        platform: "android",
        label: "Pixel 8",
        lastSeenAt: "2026-12-11T10:00:00.000Z",
        pulledSeq: 9,
      },
    });
    let mode = meWith({});
    const kept: number[] = [];
    const deps = {
      phone: { id: PIXEL8, label: "Pixel 8" },
      keepOwnUnsent: async ({ pulledSeq }: { pulledSeq: number }) =>
        kept.push(pulledSeq),
      mark: (m: TurnedOffHere | null) =>
        writeTurnedOffHere(storage, POCKET_ID, m),
    };
    await expect(
      turnOffFromBrowser({
        ...deps,
        api: {
          pocketSyncMode: async () => {
            mode = local;
            throw error;
          },
        },
      }),
    ).rejects.toBe(error);
    expect(kept).toEqual([]);
    const mark = readTurnedOffHere(storage, POCKET_ID);
    expect(pendingKeep(mark, mode)).toEqual({ pulledSeq: 9 });
    expect(pendingKeep(mark, meWith({}))).toBeNull();
    expect(
      pendingKeep(
        mark,
        meWith({}, [
          device(WEB, "web", "Web", "2026-12-13T10:00:00.000Z", null, {
            stoppedAt: "2026-12-12T10:00:00.000Z",
          }),
        ]),
      ),
    ).toEqual({ pulledSeq: 0 });
    expect(readTurnedOffHere(storage, OLD as Id)).toBeNull();
    await turnOffFromBrowser({
      ...deps,
      api: { pocketSyncMode: async () => local.pocket },
    });
    expect(kept).toEqual([9]);
    expect(pendingKeep(readTurnedOffHere(storage, POCKET_ID), mode)).toBeNull();
  });

  it("keeps the previous interrupted request through a refused retry and ignores a late refusal", async () => {
    const storage = memory();
    const previous: TurnedOffHere = {
      homeId: PIXEL8,
      homeLabel: "Phone",
      pulledSeq: null,
      kept: false,
    };
    writeTurnedOffHere(storage, POCKET_ID, previous);
    const refused = new ApiError(409, "home_stopped", "refused");
    const retry = (call: () => Promise<never>) =>
      turnOffFromBrowser({
        phone: { id: PIXEL6 as Id, label: "Other" },
        api: { pocketSyncMode: call },
        mark: turnOffWriter(storage, POCKET_ID),
        keepOwnUnsent: async () => 0,
      });
    await expect(
      retry(async () => {
        throw refused;
      }),
    ).rejects.toBe(refused);
    expect(readTurnedOffHere(storage, POCKET_ID)).toEqual(previous);

    const other = { ...previous, homeId: PIXEL6 as Id, homeLabel: "Other" };
    await expect(
      retry(async () => {
        turnOffWriter(storage, POCKET_ID)(other);
        throw refused;
      }),
    ).rejects.toBe(refused);
    expect(readTurnedOffHere(storage, POCKET_ID)).toEqual(other);
  });

  it("keeps a still active tab's marker when another request loses its answer", async () => {
    const storage = memory();
    const mark: TurnedOffHere = {
      homeId: PIXEL8,
      homeLabel: "Phone",
      pulledSeq: null,
      kept: false,
    };
    const first = turnOffWriter(storage, POCKET_ID);
    first(mark);
    const second = turnOffWriter(storage, POCKET_ID);
    second(mark);
    second({ ...mark, interrupted: true });
    const raw = storage.getItem(turnedOffKey(POCKET_ID));
    await recoverTurnOff(
      storage,
      meWith({}, [device(WEB, "web", "Web", "2026-12-13T10:00:00.000Z")]),
      raw,
      async () => 0,
    );
    expect(readTurnedOffHere(storage, POCKET_ID)).toEqual(mark);
    first({ ...mark, pulledSeq: 42 });
    expect(readTurnedOffHere(storage, POCKET_ID)?.pulledSeq).toBe(42);
  });

  it("checks the writer lock before a normal mode read can clear an abandoned marker", async () => {
    const storage = memory();
    const cloud = meWith({}, [
      device(WEB, "web", "Web", "2026-12-13T10:00:00.000Z"),
    ]);
    const key = turnedOffKey(POCKET_ID);
    let held = false;
    const locks = {
      async request(
        name: string,
        options: LockOptions,
        run: (lock: unknown) => unknown,
      ) {
        expect(name).toBe(key);
        expect(options.ifAvailable).toBe(true);
        if (held) return run(null);
        held = true;
        try {
          return await run({ name });
        } finally {
          held = false;
        }
      },
    } as LockManager;
    let active = "";
    let calls = 0;
    const turnOff = (): Promise<number | null> =>
      turnOffFromTab(
        storage,
        POCKET_ID,
        {
          phone: { id: PIXEL8, label: "Phone" },
          keepOwnUnsent: async () => 0,
          api: {
            pocketSyncMode: async () => {
              calls++;
              active = storage.getItem(key) ?? "";
              expect(JSON.parse(active).locked).toBe(true);
              expect(
                await beforeModeRead(storage, POCKET_ID, locks),
              ).toBeNull();
              await expect(turnOff()).rejects.toThrow("already in progress");
              expect(storage.getItem(key)).toBe(active);
              throw new ApiError(409, "home_stopped", "refused");
            },
          },
        },
        locks,
      );
    await expect(turnOff()).rejects.toThrow("refused");
    expect(calls).toBe(1);
    expect(storage.getItem(key)).toBeNull();

    // A tab closing before the POST leaves this value and releases its lock.
    storage.setItem(key, active);
    const before = await beforeModeRead(storage, POCKET_ID, locks);
    const neverKeep = async () => {
      throw new Error("unexpected keep");
    };
    await recoverTurnOff(storage, cloud, active, neverKeep);
    expect(storage.getItem(key)).not.toBeNull();
    await recoverTurnOff(storage, cloud, before, neverKeep);
    expect(storage.getItem(key)).toBeNull();
  });

  it("only a fresh normal mode read can clear an interrupted request without keeping", async () => {
    const storage = memory();
    const cloud = meWith({}, [
      device(WEB, "web", "Web", "2026-12-13T10:00:00.000Z"),
    ]);
    const mark: TurnedOffHere = {
      homeId: PIXEL8,
      homeLabel: "Phone",
      pulledSeq: null,
      kept: false,
      interrupted: true,
    };
    turnOffWriter(storage, POCKET_ID)(mark);
    const current = storage.getItem(turnedOffKey(POCKET_ID));
    const neverKeep = async () => {
      throw new Error("unexpected keep");
    };
    await recoverTurnOff(storage, cloud, null, neverKeep);
    expect(readTurnedOffHere(storage, POCKET_ID)).toEqual(mark);
    await recoverTurnOff(storage, cloud, current, neverKeep);
    expect(readTurnedOffHere(storage, POCKET_ID)).toBeNull();
  });

  it("a failed keep stays pending and an older completion cannot settle another tab's request", async () => {
    const storage = memory();
    const local = meWith({ syncMode: "local" });
    const mark: TurnedOffHere = {
      homeId: PIXEL8,
      homeLabel: "Phone",
      pulledSeq: 5,
      kept: false,
    };
    writeTurnedOffHere(storage, POCKET_ID, mark);
    await expect(
      recoverTurnOff(storage, local, null, async () => {
        throw new Error("leader left");
      }),
    ).rejects.toThrow("leader left");
    expect(readTurnedOffHere(storage, POCKET_ID)).toEqual(mark);
    const next = { ...mark, pulledSeq: 2 };
    const keeps: number[] = [];
    await recoverTurnOff(storage, local, null, async ({ pulledSeq }) => {
      writeTurnedOffHere(storage, POCKET_ID, next);
      return keeps.push(pulledSeq);
    });
    expect(readTurnedOffHere(storage, POCKET_ID)).toEqual(next);
    for (let i = 0; i < 2; i++)
      await recoverTurnOff(storage, local, null, async ({ pulledSeq }) =>
        keeps.push(pulledSeq),
      );
    expect(keeps).toEqual([5, 2]);
    expect(readTurnedOffHere(storage, POCKET_ID)).toEqual({
      ...next,
      kept: true,
    });
  });

  it("the keep failing after the server said yes: sync is off all the same; the mark stays, not kept, for the gate to run it again", async () => {
    const marks: (TurnedOffHere | null)[] = [];
    await expect(
      turnOffFromBrowser({
        api: {
          pocketSyncMode: async () =>
            ({ homeDevice: { id: PIXEL8, pulledSeq: 5 } }) as never,
        },
        phone: { id: PIXEL8, label: "Pixel 8" },
        keepOwnUnsent: async () => {
          throw new Error("no leader");
        },
        mark: (m) => marks.push(m),
      }),
    ).resolves.toBeNull();
    expect(marks.at(-1)).toMatchObject({ pulledSeq: 5, kept: false });
  });

  it("a refusal names the phone: not caught up", () => {
    const behind = new ApiError(409, "home_not_caught_up", "…");
    expect(turnOffNote(behind, "Pixel 8")).toBe(
      "Pixel 8 n’est pas à jour. Ouvre Pocket sur ce téléphone, puis réessaie.",
    );
    expect(turnOffNote(new Error("x"), "Pixel 8")).toBeNull();
  });

  it("the mark is kept per Pocket in the browser's storage", () => {
    const storage = memory();
    expect(readTurnedOffHere(storage, POCKET_ID)).toBeNull();
    const mark: TurnedOffHere = {
      homeId: PIXEL8,
      homeLabel: "Pixel 8",
      pulledSeq: 3,
      kept: false,
    };
    writeTurnedOffHere(storage, POCKET_ID, mark);
    expect(readTurnedOffHere(storage, POCKET_ID)).toEqual(mark);
    writeTurnedOffHere(storage, POCKET_ID, null);
    expect(readTurnedOffHere(storage, POCKET_ID)).toBeNull();
    storage.setItem(`pocket.turnedOffHere.${POCKET_ID}`, "{nope");
    expect(readTurnedOffHere(storage, POCKET_ID)).toBeNull();
  });

  it("a keep left undone runs again once sync is off here (or this browser stopped), with the position the server answered or now says", () => {
    const local = meWith({
      syncMode: "local",
      homeDevice: {
        id: PIXEL8,
        platform: "android",
        label: "Pixel 8",
        lastSeenAt: "2026-12-11T10:00:00.000Z",
        pulledSeq: 9,
      },
    });
    const mark: TurnedOffHere = {
      homeId: PIXEL8,
      homeLabel: "Pixel 8",
      pulledSeq: null,
      kept: false,
    };
    expect(pendingKeep(null, local)).toBeNull();
    expect(pendingKeep({ ...mark, kept: true }, local)).toBeNull();
    expect(pendingKeep(mark, local)).toEqual({ pulledSeq: 9 });
    expect(pendingKeep({ ...mark, pulledSeq: 4 }, local)).toEqual({
      pulledSeq: 4,
    });
    // Another home since: every change pushed counts.
    expect(pendingKeep({ ...mark, homeId: PIXEL6 as Id }, local)).toEqual({
      pulledSeq: 0,
    });
    // Sync still on here: the turn-off never went through.
    expect(pendingKeep(mark, meWith({}))).toBeNull();
  });
});
