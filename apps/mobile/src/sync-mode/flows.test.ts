import {
  ApiError,
  base64urlToBytes,
  bytesToBase64url,
  dataKeyFromWords,
  ERROR_MESSAGES,
  envelopeForWords,
  type Id,
  type LocalRecord,
  newPhrase,
  type SealedRecordWire,
  webCryptoProvider,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  type FlowApi,
  keepThisPhone,
  startFresh,
  turnSyncOff,
  turnSyncOn,
} from "./flows";

const provider = webCryptoProvider(globalThis.crypto);
const POCKET = "0190a000-0000-7000-8000-000000000001" as Id;
const ME = "0190a000-0000-7000-8000-0000000000d1" as Id;
const OTHER = "0190a000-0000-7000-8000-0000000000d2" as Id;
const KEY = new Uint8Array(32).map((_, i) => i + 1);

const record = (n: number): LocalRecord =>
  ({
    kind: "tag",
    id: `0190a000-0000-7000-8000-${String(n).padStart(12, "0")}`,
    v: 1,
    hlc: `1765620000000-${String(n).padStart(4, "0")}-${ME}`,
    deletedAt: null,
    data: { name: `Tag ${n}` },
  }) as unknown as LocalRecord;

/** A relay played in memory: the mode, the envelope and the records, and every call in order. */
function relay(
  opts: {
    mode?: "cloud" | "local";
    home?: Id | null;
    envelope?: string;
    epoch?: number;
  } = {},
) {
  const calls: string[] = [];
  const state = {
    mode: opts.mode ?? "local",
    home: (opts.home === undefined ? ME : opts.home) as Id | null,
    envelope: opts.envelope ?? null,
    pushed: [] as SealedRecordWire[],
    epoch: opts.epoch ?? 1,
  };
  const api: FlowApi = {
    async pocketSyncMode({ body }) {
      calls.push(`sync-mode ${body.mode}`);
      if (body.mode === "cloud") {
        if (state.mode === "local" && state.home !== ME) {
          throw new ApiError(409, "conflict", "refused");
        }
        state.mode = "cloud";
        state.home = null;
        return { keyEpoch: state.epoch } as never;
      } else {
        state.mode = "local";
        state.home = body.homeDeviceId as Id;
        state.envelope = null;
        state.pushed = [];
        return {
          keyEpoch: state.epoch,
          homeDevice: { id: state.home, pulledSeq: 7 },
        } as never;
      }
    },
    async pocketHome() {
      calls.push("home");
      if (state.mode !== "local") throw new ApiError(409, "conflict", "no");
      state.home = ME;
      return { keyEpoch: state.epoch } as never;
    },
    async keysEnvelopeGet() {
      calls.push("envelope get");
      return {
        envelope: state.envelope
          ? {
              kind: "recovery",
              epoch: 1,
              blob: state.envelope,
              createdAt: "2026-12-13T10:00:00.000Z",
            }
          : null,
      } as never;
    },
    async keysEnvelopePut({ body }) {
      calls.push("envelope put");
      if (state.mode !== "cloud") throw new ApiError(409, "sync_off", "off");
      if (state.envelope && !body.replaces) {
        throw new ApiError(409, "conflict", "there");
      }
      state.envelope = body.blob;
      return {} as never;
    },
    async syncPush({ body }) {
      calls.push(`push ${body.records.length}`);
      if (state.mode !== "cloud") throw new ApiError(409, "sync_off", "off");
      state.pushed.push(...body.records);
      return { seq: state.pushed.length, superseded: [] } as never;
    },
  };
  return { api, calls, state };
}

function onDeps(
  r: ReturnType<typeof relay>,
  records: LocalRecord[],
  kept: string[] | null = null,
) {
  const marks: string[] = [];
  let words = kept;
  let epoch = 1;
  const progress: number[] = [];
  return {
    marks,
    progress,
    words: () => words,
    deps: {
      api: r.api,
      provider,
      pocketId: POCKET,
      key: async () => ({ dataKey: KEY, epoch }),
      adoptEpoch: async (next: number) => {
        if (next !== epoch) marks.push(`epoch ${next}`);
        epoch = next;
      },
      words: async () => words,
      keepWords: async (w: string[]) => {
        marks.push("keep words");
        words = w;
      },
      records: async () => records,
      setUploading: async (on: boolean) => {
        marks.push(`uploading ${on}`);
      },
      setSyncMode: async (mode: "cloud" | "local") => {
        marks.push(`mode ${mode}`);
      },
      onProgress: (f: number) => progress.push(f),
      batchSize: 2,
    },
  };
}

describe("turnSyncOn (design §8.2, the plan's order)", () => {
  it("the mode first, then the envelope, then every record; this phone's mode last", async () => {
    const r = relay();
    const records = [1, 2, 3, 4, 5].map(record);
    const d = onDeps(r, records);
    const done = await turnSyncOn(d.deps);

    expect(r.calls).toEqual([
      "sync-mode cloud",
      "envelope get",
      "envelope put",
      "push 2",
      "push 2",
      "push 1",
    ]);
    expect(d.marks).toEqual([
      "uploading true",
      "keep words",
      "mode cloud",
      "uploading false",
    ]);
    expect(r.state.pushed).toHaveLength(5);
    expect(d.progress.at(-1)).toBe(1);
    // New words were made (none kept here): they open the envelope.
    expect(done.newWords).toHaveLength(12);
    const opened = await dataKeyFromWords(
      provider,
      done.newWords as string[],
      base64urlToBytes(r.state.envelope as string),
      1,
    );
    expect([...opened]).toEqual([...KEY]);
  });

  it("the server answers another epoch: the store goes to it before anything is sealed", async () => {
    const r = relay({ epoch: 3 });
    const d = onDeps(r, [record(1)]);
    await turnSyncOn(d.deps);
    expect(d.marks.slice(0, 3)).toEqual([
      "uploading true",
      "epoch 3",
      "keep words",
    ]);
    expect(r.state.pushed.map((row) => row.epoch)).toEqual([3]);
  });

  it("the words kept here wrap the key; none are made", async () => {
    const r = relay();
    const words = newPhrase(provider);
    const d = onDeps(r, [record(1)], words);
    const done = await turnSyncOn(d.deps);
    expect(done.newWords).toBeNull();
    expect(d.marks).not.toContain("keep words");
    const opened = await dataKeyFromWords(
      provider,
      words,
      base64urlToBytes(r.state.envelope as string),
      1,
    );
    expect([...opened]).toEqual([...KEY]);
  });

  it("run again after a kill: its own envelope isn't sent twice, the records go again", async () => {
    const words = newPhrase(provider);
    const envelope = bytesToBase64url(
      await envelopeForWords(provider, words, KEY, 1),
    );
    const r = relay({ mode: "cloud", home: null, envelope });
    const d = onDeps(r, [record(1), record(2)], words);
    await turnSyncOn(d.deps);
    expect(r.calls).toEqual(["sync-mode cloud", "envelope get", "push 2"]);
  });

  it("an envelope this phone's words don't open is another device's: stops, sends nothing", async () => {
    const other = bytesToBase64url(
      await envelopeForWords(
        provider,
        newPhrase(provider),
        new Uint8Array(32).fill(9),
        1,
      ),
    );
    const r = relay({ mode: "cloud", home: null, envelope: other });
    const d = onDeps(r, [record(1)], newPhrase(provider));
    await expect(turnSyncOn(d.deps)).rejects.toThrow(/another/);
    expect(r.state.pushed).toHaveLength(0);
    expect(d.marks).not.toContain("mode cloud");
    // The upload mark goes: the phone reads 'notHome' next, not the upload again.
    expect(d.marks.at(-1)).toBe("uploading false");
  });

  it("the server refuses the mode: no upload mark is left behind", async () => {
    // Another phone is the home now: this one isn't allowed to turn sync on.
    const r = relay({ mode: "local", home: OTHER });
    const d = onDeps(r, [record(1)]);
    await expect(turnSyncOn(d.deps)).rejects.toThrow(ApiError);
    expect(d.marks).toEqual(["uploading true", "uploading false"]);
    expect(r.calls).toEqual(["sync-mode cloud"]);
  });

  it("offline at the mode: the mark stays (the request may have landed); the next launch resumes", async () => {
    const r = relay();
    Object.assign(r.api, {
      pocketSyncMode: async () => {
        throw new ApiError(0, "network", "offline");
      },
    });
    const d = onDeps(r, [record(1)]);
    await expect(turnSyncOn(d.deps)).rejects.toThrow(ApiError);
    expect(d.marks).toEqual(["uploading true"]);
  });

  // Only Pocket's own answer says that it refused.
  it.each([
    ["no answer", () => new TypeError("Network request failed")],
    ["a 503", () => new ApiError(503, "server", "Réessaie.")],
    ["a 500", () => new ApiError(500, "server", "Réessaie.")],
    [
      "a page's 403",
      () => new ApiError(403, "forbidden", ERROR_MESSAGES.network),
    ],
    [
      "a page's 409",
      () => new ApiError(409, "conflict", ERROR_MESSAGES.network),
    ],
    [
      "a code Pocket doesn't have",
      () => new ApiError(403, "blocked" as never, "Blocked"),
    ],
  ])(
    "%s to the request: the mark stays, it may have landed",
    async (_what, make) => {
      const r = relay();
      const error = make();
      const pocketSyncMode = async () => {
        throw error;
      };
      const d = onDeps({ ...r, api: { ...r.api, pocketSyncMode } }, [
        record(1),
      ]);
      await expect(turnSyncOn(d.deps)).rejects.toBe(error);
      expect(d.marks).toEqual(["uploading true"]);
    },
  );

  it("Pocket's own refusal lifts the mark", async () => {
    const r = relay();
    const pocketSyncMode = async () => {
      throw new ApiError(403, "forbidden", "Non.");
    };
    const d = onDeps({ ...r, api: { ...r.api, pocketSyncMode } }, [record(1)]);
    await expect(turnSyncOn(d.deps)).rejects.toThrow(ApiError);
    expect(d.marks).toEqual(["uploading true", "uploading false"]);
  });
});

describe("turnSyncOff (design §8.3)", () => {
  const off = (
    r: ReturnType<typeof relay>,
    home: Id,
    marks: string[],
    sent = true,
  ) =>
    turnSyncOff({
      api: r.api,
      home: { id: home, lastSeenAt: "2026-12-13T10:30:00.000Z" },
      deviceId: ME,
      proof: "p",
      adoptEpoch: async (epoch) => {
        marks.push(`epoch ${epoch}`);
      },
      sendFirst: async () => {
        marks.push("send");
        return sent;
      },
      setSyncMode: async (mode) => {
        marks.push(`mode ${mode}`);
      },
      stop: async () => {
        marks.push("stop");
      },
      keepOwnUnsent: async (home) => {
        marks.push(`keep past ${home.pulledSeq}`);
        return 1;
      },
    });

  it("this phone as the home: sent and caught up first, then the server, then its own mode", async () => {
    const r = relay({ mode: "cloud", home: null });
    const marks: string[] = [];
    expect(await off(r, ME, marks)).toBe("done");
    expect(marks).toEqual(["send", "mode local", "epoch 1"]);
    expect(r.state).toMatchObject({ mode: "local", home: ME });
  });

  it("not sent or not caught up: the server isn't asked", async () => {
    const r = relay({ mode: "cloud", home: null });
    expect(await off(r, ME, [], false)).toBe("notCaughtUp");
    expect(r.calls).toEqual([]);
  });

  it("another phone as the home: nothing shows it pulled what this phone sent, so this phone's changes since it was last seen stay here as unsent, and this phone stops syncing", async () => {
    const r = relay({ mode: "cloud", home: null });
    const marks: string[] = [];
    expect(await off(r, OTHER, marks)).toBe("done");
    // Nothing is pushed just to be deleted: the server copy goes, then this
    // phone stops (its old copy never syncs again) and keeps its own
    // changes pushed past what the home had pulled (the server's answer).
    expect(r.calls).toEqual(["sync-mode local"]);
    expect(marks).toEqual(["stop", "keep past 7"]);
    expect(r.state).toMatchObject({ mode: "local", home: OTHER });
  });
});

describe("turnSyncOff refused for its home (409)", () => {
  for (const [code, said] of [
    ["home_not_caught_up", "homeNotCaughtUp"],
    ["home_stopped", "homeStopped"],
  ] as const) {
    it(`${code}: the step says why; nothing changes here`, async () => {
      const r = relay({ mode: "cloud", home: null });
      Object.assign(r.api, {
        pocketSyncMode: async () => {
          throw new ApiError(409, code, "refused");
        },
      });
      const marks: string[] = [];
      const result = await turnSyncOff({
        api: r.api,
        home: { id: OTHER, lastSeenAt: "2026-12-13T10:30:00.000Z" },
        deviceId: ME,
        proof: "p",
        adoptEpoch: async () => {},
        sendFirst: async () => true,
        setSyncMode: async (mode) => {
          marks.push(`mode ${mode}`);
        },
        stop: async () => {
          marks.push("stop");
        },
        keepOwnUnsent: async () => 0,
      });
      expect(result).toBe(said);
      expect(marks).toEqual([]);
    });
  }

  it("another refusal still throws", async () => {
    const r = relay({ mode: "cloud", home: null });
    Object.assign(r.api, {
      pocketSyncMode: async () => {
        throw new ApiError(409, "conflict", "refused");
      },
    });
    await expect(
      turnSyncOff({
        api: r.api,
        home: { id: OTHER, lastSeenAt: "2026-12-13T10:30:00.000Z" },
        deviceId: ME,
        proof: "p",
        adoptEpoch: async () => {},
        sendFirst: async () => true,
        setSyncMode: async () => {},
        stop: async () => {},
        keepOwnUnsent: async () => 0,
      }),
    ).rejects.toThrow(ApiError);
  });
});

describe("startFresh (design §8.4, RECOMMENCER)", () => {
  it("this phone becomes the home, then a new key opens an empty store, sync off", async () => {
    const r = relay({ mode: "local", home: OTHER, epoch: 4 });
    const marks: string[] = [];
    let started: { dataKey: Uint8Array; epoch: number } | null = null;
    await startFresh({
      api: r.api,
      provider,
      pocketId: POCKET,
      deviceId: ME,
      startWithKey: async (entry, mode) => {
        marks.push(`start ${mode}`);
        started = entry;
      },
    });
    expect(r.calls).toEqual(["home"]);
    expect(r.state.home).toBe(ME);
    expect(marks).toEqual(["start local"]);
    expect(started).toMatchObject({ epoch: 4 });
    expect(
      (started as unknown as { dataKey: Uint8Array }).dataKey,
    ).toHaveLength(32);
  });
});

describe("keepThisPhone (the old phone's _Garder les données de cet appareil_)", () => {
  it("makes this phone the home again, then turns sync on with its own budget", async () => {
    const r = relay({ mode: "local", home: OTHER });
    const d = onDeps(r, [record(1)], newPhrase(provider));
    await keepThisPhone({ ...d.deps, mode: "local", deviceId: ME });
    expect(r.calls.slice(0, 2)).toEqual(["home", "sync-mode cloud"]);
    expect(r.state.pushed).toHaveLength(1);
    expect(d.marks.at(-2)).toBe("mode cloud");
  });

  it("sync on with the other phone's budget (it started fresh, then turned sync on): this phone becomes the home through sync off, which deletes that budget's copy, then turns sync on", async () => {
    const r = relay({ mode: "cloud", home: null, envelope: "theirs" });
    r.state.pushed.push({} as SealedRecordWire);
    const d = onDeps(r, [record(1)], newPhrase(provider));
    await keepThisPhone({ ...d.deps, mode: "cloud", deviceId: ME });
    expect(r.calls.slice(0, 2)).toEqual(["sync-mode local", "sync-mode cloud"]);
    expect(r.calls).not.toContain("home");
    // Only this phone's budget on the relay, under its own envelope.
    expect(r.state.pushed).toHaveLength(1);
    expect(r.state.envelope).not.toBe("theirs");
    expect(r.state.mode).toBe("cloud");
  });
});
