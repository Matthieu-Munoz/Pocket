// A change of key and the launches after it, through the real route handlers:
// this browser's store (its tabs' own, in an IndexedDB in memory), what it
// keeps between steps, and what the server has on record at each one.
import { type Db, schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  type ApiClient,
  ApiError,
  apiRoutes,
  base64urlToBytes,
  bytesToBase64url,
  type CommandInput,
  dataKeyFromWords,
  ERROR_MESSAGES,
  envelopeForWords,
  type Id,
  type IsoDate,
  keyProofOf,
  newPhrase,
  type RotationState,
  type RotationStep,
  savedRotationAction,
  startRotation,
  webCryptoProvider,
} from "@pocket/shared";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { LocalStoreHandle } from "@/local";
import type { TabStore } from "@/local/tabs";
import { createTestAccount } from "@/server/auth/testing";
import { confirmClaim, listClaims } from "@/server/keys/confirm-key";
import { resetRelayRate } from "@/server/relay/rate";
import {
  addDevice,
  call,
  hlcAt,
  type LaneRoute,
  type TestDevice,
  verifier,
} from "@/server/relay/testing";

const provider = webCryptoProvider(globalThis.crypto);
// Words are stretched for real in each test: slow beside a build.
vi.setConfig({ testTimeout: 120_000 });

const TODAY = "2026-12-10" as IsoDate;
const OLD = { dataKey: new Uint8Array(32).fill(3), epoch: 1 };

const state = vi.hoisted(() => ({
  db: undefined as Db | undefined,
  shared: null as object | null,
  idb: null as IDBFactory | null,
  /** The browser whose calls `api` makes. */
  device: null as null | { bearer: Record<string, string> },
  /** Before a call goes to its handler, or in its place. */
  before: null as null | ((key: string, body: unknown) => Promise<void> | void),
  /** After its handler answered. */
  after: null as null | ((key: string, body: unknown) => Promise<void> | void),
}));
// One for every page: its error classes are compared across them.
vi.mock("@pocket/shared", async (importOriginal) => {
  state.shared ??= await importOriginal();
  return state.shared;
});
vi.mock("@/server/db", () => ({ getDb: () => state.db }));
vi.mock("@/local/idb", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/local/idb")>()),
  defaultIndexedDb: () => state.idb,
}));

type Args = { query?: object; body?: unknown };
const routes = new Proxy({} as ApiClient, {
  get:
    (_, key: LaneRoute) =>
    async ({ query, body }: Args = {}) => {
      await state.before?.(key, body);
      const text = Object.entries(query ?? {}).flatMap(([k, v]) =>
        v === undefined ? [] : [[k, String(v)]],
      );
      const res = await call(key, {
        headers: state.device?.bearer,
        body,
        ...(text.length ? { query: Object.fromEntries(text) } : {}),
      });
      if (res.status >= 400) {
        const { code, message } = (
          res.body as { error: { code: never; message: string } }
        ).error;
        throw new ApiError(res.status, code, message);
      }
      await state.after?.(key, body);
      return apiRoutes[key].response.parse(res.body);
    },
});
vi.mock("@/lib/api", () => ({
  api: routes,
  apiErrorMessage: (error: Error) => error.message,
}));

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
  state.db = t.db;
  vi.spyOn(console, "info").mockImplementation(() => {});
});
afterAll(async () => {
  await t?.drop();
});

function memoryStorage(): Storage {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: (k) => items.get(k) ?? null,
    key: (i) => [...items.keys()][i] ?? null,
    removeItem: (k) => void items.delete(k),
    setItem: (k, v) => void items.set(k, v),
  };
}

const tabs: { close(): Promise<void> }[] = [];
beforeEach(() => {
  state.idb = new IDBFactory();
  state.before = null;
  state.after = null;
  vi.stubGlobal("localStorage", memoryStorage());
  vi.stubGlobal("sessionStorage", memoryStorage());
  vi.stubGlobal("window", { dispatchEvent: () => true });
});
afterEach(async () => {
  for (const tab of tabs.splice(0)) await tab.close();
  vi.unstubAllGlobals();
  resetRelayRate();
});

async function until(check: () => boolean, what: string): Promise<void> {
  const deadline = Date.now() + 5_000;
  while (!check()) {
    if (Date.now() > deadline) throw new Error(`timed out: ${what}`);
    await new Promise((r) => setTimeout(r, 5));
  }
}

/** The page's modules, as a tab opened anew loads them: nothing in memory. */
async function page() {
  vi.resetModules();
  const [
    rotation,
    rotationKey,
    launch,
    key,
    vault,
    tabsModule,
    remember,
    client,
    info,
  ] = await Promise.all([
    import("./rotation"),
    import("./rotation-key"),
    import("./launch"),
    import("@/local/key"),
    import("./vault"),
    import("@/local/tabs"),
    import("./remember"),
    import("@/lib/api"),
    import("@/local/store-info"),
  ]);
  return {
    ...rotation,
    ...rotationKey,
    ...launch,
    ...key,
    ...vault,
    ...tabsModule,
    ...remember,
    ...client,
    ...info,
  };
}
type Page = Awaited<ReturnType<typeof page>>;

/** The tab's store as the screens get it (`useStore`). */
function handleOf(tab: TabStore): LocalStoreHandle {
  return new Proxy(tab as unknown as LocalStoreHandle, {
    get: (_, name: string) => {
      if (name in tab.snapshot)
        return tab.snapshot[name as keyof typeof tab.snapshot];
      const member = tab[name as keyof typeof tab] as unknown;
      return typeof member === "function" ? member.bind(tab) : member;
    },
  });
}

async function world({ words = newPhrase(provider) } = {}) {
  const owner = await createTestAccount(t.db, {
    device: { platform: "web", label: "Firefox" },
  });
  const browser = {
    deviceId: owner.deviceId as Id,
    bearer: owner.bearer,
  } as TestDevice;
  state.device = browser;
  const { pocketId } = owner;
  const oldProof = await keyProofOf(provider, OLD.dataKey);
  await routes.keysEnvelopePut({
    body: {
      kind: "recovery",
      epoch: 1,
      blob: bytesToBase64url(
        await envelopeForWords(provider, words, OLD.dataKey, 1),
      ),
      proof: oldProof,
    },
  });

  const pocket = async () => {
    const [row] = await t.db
      .select()
      .from(schema.pockets)
      .where(sql`${schema.pockets.id} = ${pocketId}`);
    if (!row) throw new Error("no pocket");
    return row;
  };
  /** The verifier of the key this browser last showed. */
  const claim = async () => {
    const [row] = await t.db
      .select()
      .from(schema.devices)
      .where(sql`${schema.devices.id} = ${browser.deviceId}`);
    return row?.keyVerifier && bytesToBase64url(row.keyVerifier);
  };
  const unconfirm = () =>
    t.db
      .update(schema.pockets)
      .set({ keyVerifier: null })
      .where(sql`${schema.pockets.id} = ${pocketId}`);
  /** Opens the tab's store, and waits for its first sync's end. */
  const open = async (p: Page) => {
    const tab = p.TabStore.start({
      pocketId,
      deviceId: browser.deviceId,
      indexedDB: state.idb as IDBFactory,
      keyRange: IDBKeyRange,
      client: routes,
      pinnedToday: TODAY,
      triggers: () => () => {},
    });
    tabs.push(tab);
    await until(() => tab.snapshot.phase !== "opening", "opened");
    return tab;
  };
  const envelopeDeps = (p: Page) => ({
    provider,
    api: routes,
    vault: p.phraseVault(),
    keys: new p.KeyStore(),
    storage: localStorage,
    changed: () => {},
  });
  const launchDeps = (p: Page, tab: TabStore, said: string[] = []) => ({
    pocketId,
    envelope: envelopeDeps(p),
    store: () => handleOf(tab),
    refused: false,
    say: (message: string) => said.push(message),
  });
  const launch = async (p: Page, tab: TabStore, said: string[] = []) =>
    p.runLaunch(launchDeps(p, tab, said));
  /** The budget these words open, or null. */
  const opens = async (typed: readonly string[]) => {
    const { envelope } = await routes.keysEnvelopeGet();
    if (!envelope) return null;
    return dataKeyFromWords(
      provider,
      typed,
      base64urlToBytes(envelope.blob),
      envelope.epoch,
    ).catch(() => null);
  };
  return {
    owner,
    browser,
    pocketId,
    words,
    oldProof,
    pocket,
    claim,
    unconfirm,
    open,
    launch,
    launchDeps,
    envelopeDeps,
    opens,
  };
}
type World = Awaited<ReturnType<typeof world>>;

/** A tab with the old key, an expense in its store, all of it sent. */
async function opened(w: World, { remember = true, held = w.words } = {}) {
  const p = await page();
  p.noteRemember(w.pocketId, remember);
  if (held)
    await p.phraseVault().keep(w.pocketId, held, { remember, noted: true });
  const tab = await w.open(p);
  await tab.unlock(OLD, { remember });
  await until(() => tab.snapshot.phase === "ready", "ready");
  await until(() => tab.snapshot.sync?.pulled === true, "pulled");
  await tab.run(account(ACCOUNT, "Compte courant"));
  await tab.pushNow();
  await until(() => tab.snapshot.sync?.state === "idle", "synced");
  return { p, tab };
}

const ACCOUNT = "0193a5b2-7c00-7000-8000-00000000ac01" as Id;
const account = (id: Id, name: string): CommandInput => ({
  type: "account.create",
  body: {
    id,
    name,
    kind: "current",
    startingBalance: 0,
    startingDate: "2026-12-01" as IsoDate,
  },
});

const rotateFrom = (w: World, p: Page, tab: TabStore, from: RotationState) =>
  p.runWebRotation({
    pocketId: w.pocketId,
    from,
    read: () => handleOf(tab),
    store: () => handleOf(tab),
    doneNote: null,
  });

const accounts = (tab: TabStore) =>
  tab.snapshot.state?.all("account").map((a) => a.id) ?? [];

/** The rotation up to `stop`, its commit's answer or its switch never seen, then the tab closed. */
async function stoppedAt(w: World, stop: "commit" | "switch") {
  const { p, tab } = await opened(w);
  const from = startRotation(provider, { pocketId: w.pocketId, epoch: 1 });
  if (stop === "commit") {
    state.after = (key, body) => {
      if (
        key === "keysRotate" &&
        (body as { phase: string }).phase === "commit"
      )
        throw new ApiError(0, "network", "Serveur injoignable");
    };
  } else {
    vi.spyOn(tab, "switchKey").mockRejectedValue(new Error("tab closed"));
  }
  await expect(rotateFrom(w, p, tab, from)).rejects.toThrow();
  state.after = null;
  await tab.close();
  const step = JSON.parse(
    localStorage.getItem(`pocket.rotation.${w.pocketId}`) ?? "{}",
  ).step as RotationStep;
  expect(step).toBe(stop);
  return { from, proof: await keyProofOf(provider, from.dataKey) };
}

describe.each(["commit", "switch"] as const)(
  "a change of key the server took and this browser left at its %s",
  (stop) => {
    it("shows the relay the key that opens the rows, and ends on it", async () => {
      const w = await world();
      const { proof, from } = await stoppedAt(w, stop);
      expect((await w.pocket()).keyEpoch).toBe(2);
      await w.unconfirm();
      const old = { epoch: 1, proof: w.oldProof };
      await expect(routes.devicesKey({ body: old })).rejects.toMatchObject({
        status: 409,
        code: "epoch_stale",
      });
      expect(await w.claim()).toBe(verifier(w.oldProof));

      const p = await page();
      const saved = await p.savedRotation(w.pocketId);
      if (!saved) throw new Error("no saved rotation");
      expect(
        await savedRotationAction(
          { provider, api: routes, pocketId: w.pocketId },
          saved,
          old,
        ),
      ).toBe("resume");
      expect(await w.claim()).toBe(verifier(proof));

      const tab = await w.open(p);
      // A sync before the switch doesn't show the old one again.
      await tab.pushNow();
      expect(await w.claim()).toBe(verifier(proof));
      const switchKey = vi.spyOn(tab, "switchKey");
      await rotateFrom(w, p, tab, saved);
      expect(switchKey.mock.calls[0]?.[0]).toMatchObject({
        epoch: 2,
        dataKey: from.dataKey,
      });
      expect(await p.savedRotation(w.pocketId)).toBeNull();
      expect(await w.claim()).toBe(verifier(proof));
    });

    it("at the next opening, ends on that key; the operator then confirms it", async () => {
      const w = await world();
      const { proof } = await stoppedAt(w, stop);
      await w.unconfirm();

      const p = await page();
      const tab = await w.open(p);
      const said: string[] = [];
      expect(await w.launch(p, tab, said)).toEqual({ stale: undefined });
      expect(said).toEqual([]);
      expect(await p.savedRotation(w.pocketId)).toBeNull();
      expect(await tab.heldKey()).toEqual({ epoch: 2, proof });
      expect(accounts(tab)).toContain(ACCOUNT);
      await tab.pushNow();
      expect(tab.snapshot.sync?.quarantine).toBe(0);
      expect(await w.claim()).toBe(verifier(proof));

      const [found] = await listClaims(t.db, w.pocketId);
      const listed = found?.devices.find((d) => d.id === w.browser.deviceId);
      if (!listed?.claim) throw new Error("no claim listed");
      expect(
        await confirmClaim(t.db, "set", w.pocketId, w.browser.deviceId, {
          claim: listed.claim,
          typed: listed.claim,
        }),
      ).toMatchObject({ ok: true });
      const { keyVerifier } = await w.pocket();
      expect(keyVerifier && bytesToBase64url(keyVerifier)).toBe(
        verifier(proof),
      );
      // Its later openings show that key too.
      await tab.close();
      const later = await page();
      const again = await w.open(later);
      expect(await w.launch(later, again)).toEqual({ stale: null });
      await again.pushNow();
      expect(await w.claim()).toBe(verifier(proof));
      expect(await w.opens(w.words)).toEqual(
        (await new later.KeyStore().recall(w.pocketId))?.dataKey,
      );
    });

    it("offline at the next opening, the budget opens and nothing is lost; online again, it ends", async () => {
      const w = await world();
      const { proof } = await stoppedAt(w, stop);
      state.before = () => {
        throw new ApiError(0, "network", "Serveur injoignable");
      };
      const p = await page();
      const tab = await w.open(p);
      expect(tab.snapshot.phase).toBe("ready");
      expect(accounts(tab)).toContain(ACCOUNT);
      await expect(w.launch(p, tab)).rejects.toMatchObject({ code: "network" });
      expect((await p.savedRotation(w.pocketId))?.step).toBe(stop);
      state.before = null;
      await w.launch(p, tab);
      expect(await tab.heldKey()).toEqual({ epoch: 2, proof });
    });
  },
);

describe("a change of key that makes new words", () => {
  const begun = (w: World) =>
    startRotation(provider, { pocketId: w.pocketId, epoch: 1 });

  it.each([true, false])(
    "waits for them to be noted before its commit, the old key and words still good (Se souvenir: %s)",
    async (remember) => {
      const w = await world();
      const { p, tab } = await opened(w, { remember, held: null as never });
      await expect(rotateFrom(w, p, tab, begun(w))).rejects.toMatchObject({
        name: "WordsToNoteError",
      });
      expect((await w.pocket()).keyEpoch).toBe(1);
      expect(await w.opens(w.words)).toEqual(OLD.dataKey);
      expect(p.wordsWait(w.pocketId)).toBe(true);
      const made = await p.phraseVault().read(w.pocketId);
      expect(made).toMatchObject({ noted: false });

      // Asked again before they are noted: still the same words, no commit.
      expect(await w.launch(p, tab)).toEqual({ stale: null });
      expect((await p.phraseVault().read(w.pocketId))?.words).toEqual(
        made?.words,
      );
      expect((await w.pocket()).keyEpoch).toBe(1);

      await p.phraseVault().markNoted(w.pocketId);
      expect(await w.launch(p, tab)).toEqual({ stale: undefined });
      const { keyEpoch } = await w.pocket();
      expect(keyEpoch).toBe(2);
      expect(await w.opens(made?.words ?? [])).toEqual(
        (await tab.dataKey())?.dataKey,
      );
      expect(p.wordsWait(w.pocketId)).toBe(false);
      expect(accounts(tab)).toContain(ACCOUNT);
    },
  );

  it("what another tab writes while the words wait goes up before the commit", async () => {
    const w = await world();
    const { p, tab } = await opened(w, { held: null as never });
    await expect(rotateFrom(w, p, tab, begun(w))).rejects.toThrow();
    const other = await w.open(await page());
    const second = "0193a5b2-7c00-7000-8000-00000000ac02" as Id;
    await other.run(account(second, "Livret"));
    await until(() => accounts(tab).includes(second), "seen here");
    await p.phraseVault().markNoted(w.pocketId);
    await w.launch(p, tab);
    expect(accounts(tab)).toEqual(expect.arrayContaining([ACCOUNT, second]));
    await until(() => other.snapshot.phase === "ready", "the other follows");
    expect(accounts(other)).toContain(second);
    const rows = await t.db
      .select()
      .from(schema.syncRecords)
      .where(sql`${schema.syncRecords.pocketId} = ${w.pocketId}`);
    expect(new Set(rows.map((r) => r.epoch))).toEqual(new Set([2]));
  });

  it("a row nobody can read and an edit made in another tab as it goes on: this browser keeps the row, the edit is under the new key", async () => {
    const w = await world();
    const slot = bytesToBase64url(new Uint8Array(16).fill(9));
    const blob = bytesToBase64url(new Uint8Array(96).fill(7));
    const phone = await addDevice(t.db, w.owner, "android", "Pixel 8");
    const pushed = await call("syncPush", {
      headers: phone.bearer,
      body: {
        records: [
          {
            slot,
            epoch: 1,
            hlc: hlcAt(Date.now() - 1_000, phone.deviceId),
            blob,
          },
        ],
        proof: w.oldProof,
      },
    });
    expect(pushed.status).toBe(200);
    const { p, tab } = await opened(w);
    const other = await w.open(await page());
    const third = "0193a5b2-7c00-7000-8000-00000000ac04" as Id;
    let written = false;
    state.after = async (key) => {
      if (key !== "keysEnvelopePut" || written) return;
      written = true;
      await other.run(account(third, "Livret"));
    };
    await rotateFrom(w, p, tab, begun(w));
    expect(written).toBe(true);
    expect((await w.pocket()).keyEpoch).toBe(2);
    await until(() => accounts(tab).includes(third), "the edit here");
    await until(() => accounts(other).includes(third), "and there");
    await tab.pushNow();
    expect(tab.snapshot.sync?.unsent).toBe(0);
    // Kept here as it came, under the key it is of.
    const aside = await tab.quarantined();
    expect(aside.map((r) => [r.epoch, bytesToBase64url(r.blob)])).toEqual([
      [1, blob],
    ]);
    expect(tab.snapshot.sync?.quarantine).toBe(1);
  });

  it("closed while they wait: remembered, it goes on once they are noted; not remembered, it starts again from the old key", async () => {
    for (const remember of [true, false]) {
      state.idb = new IDBFactory();
      localStorage.clear();
      const w = await world();
      const first = await opened(w, { remember, held: null as never });
      await expect(
        rotateFrom(w, first.p, first.tab, begun(w)),
      ).rejects.toThrow();
      const made = (await first.p.phraseVault().read(w.pocketId))?.words ?? [];
      if (!remember) {
        // Beside the tab that holds its key, another one leaves it alone.
        expect(await (await page()).lostRotation(w.pocketId)).toBeNull();
        // The browser closes that tab: its lock goes, the note stays.
        const item = `pocket.rotation.${w.pocketId}`;
        const note = localStorage.getItem(item) as string;
        await first.p.saveRotation(w.pocketId, null);
        localStorage.setItem(item, note);
      }
      await first.tab.close();

      const p = await page();
      const tab = await w.open(p);
      if (!remember) {
        expect(tab.snapshot.phase).toBe("locked");
        // The words the person has are the old ones: they open it.
        expect(await w.opens(w.words)).toEqual(OLD.dataKey);
        await tab.unlock(OLD, { remember: false });
        await until(() => tab.snapshot.phase === "ready", "unlocked");
      }
      expect(await w.launch(p, tab)).toEqual({ stale: null });
      const now = (await p.phraseVault().read(w.pocketId))?.words ?? [];
      if (remember) expect(now).toEqual(made);
      else expect(now).toHaveLength(12);
      expect((await w.pocket()).keyEpoch).toBe(1);
      await p.phraseVault().markNoted(w.pocketId);
      await w.launch(p, tab);
      expect((await w.pocket()).keyEpoch).toBe(2);
      expect(await w.opens(now)).toEqual((await tab.dataKey())?.dataKey);
    }
  });

  /** The words a change of key made on `p`'s page, waiting; `note` is _C’est noté_ under them. */
  const waiting = async () => {
    const w = await world();
    const { p, tab } = await opened(w, { held: null as never });
    await expect(rotateFrom(w, p, tab, begun(w))).rejects.toThrow();
    const made = (await p.phraseVault().read(w.pocketId))?.words ?? [];
    const note = () => p.takeRotationWords(w.launchDeps(p, tab), made);
    const { readHere } = await import("./use-phrase");
    /** What Réglages and the sign-out read. */
    const here = () => readHere(w.pocketId);
    return { w, p, tab, made, note, here };
  };
  const cut = () => {
    throw new ApiError(0, "network", "");
  };
  const isCommit = (key: string, body: unknown) =>
    key === "keysRotate" && (body as { phase: string }).phase === "commit";

  it("noted with the server silent: the old ones are said to count until the launch that ends it", async () => {
    const { w, p, tab, made, note, here } = await waiting();
    state.before = cut;
    expect(await note()).toBe(
      "Tes nouveaux mots n’ont pas encore remplacé les anciens. Garde les deux.",
    );
    expect(await here()).toMatchObject({ noted: true, waits: "unchanged" });
    state.before = null;
    expect(await w.opens(w.words)).toEqual(OLD.dataKey);
    await tab.run(
      account("0193a5b2-7c00-7000-8000-00000000ac05" as Id, "Livret"),
    );
    const said: string[] = [];
    expect(await w.launch(p, tab, said)).toEqual({ stale: undefined });
    expect(said).toEqual(["Tes nouveaux mots remplacent les anciens."]);
    expect((await here())?.waits).toBeUndefined();
    expect(await w.opens(made)).not.toBeNull();
    expect(await w.opens(w.words)).toBeNull();
  });

  it("its envelope lands late, after a cut: nothing counts before the commit, and it goes on", async () => {
    const { w, made, note, here } = await waiting();
    let late: unknown;
    state.before = (key, body) => {
      if (key !== "keysEnvelopePut") return;
      late = body;
      cut();
    };
    expect(await note()).toMatch(
      /^Tes nouveaux mots n’ont pas encore remplacé/,
    );
    state.before = null;
    await routes.keysEnvelopePut({ body: late as never });
    expect(await w.opens(w.words)).toEqual(OLD.dataKey);
    expect(await here()).toMatchObject({ waits: "unchanged" });
    expect(await note()).toBeNull();
    expect(await w.opens(made)).not.toBeNull();
    expect((await here())?.waits).toBeUndefined();
  });

  it("its commit lands late, after a cut: nobody says which ones count until it is known", async () => {
    const { w, p, tab, made, note, here } = await waiting();
    let late: unknown;
    state.before = (key, body) => {
      if (!isCommit(key, body)) return;
      late = body;
      cut();
    };
    expect(await note()).toMatch(/^Pocket ne sait pas encore/);
    expect(await here()).toMatchObject({ noted: true, waits: "unsure" });
    state.before = null;
    expect(await w.opens(w.words)).toEqual(OLD.dataKey);
    await routes.keysRotate({ body: late as never });
    expect(await here()).toMatchObject({ waits: "unsure" });
    expect(await w.opens(w.words)).toBeNull();
    const said: string[] = [];
    await w.launch(p, tab, said);
    expect(said).toEqual(["Tes nouveaux mots remplacent les anciens."]);
    expect((await here())?.waits).toBeUndefined();
    expect(await w.opens(made)).toEqual((await tab.dataKey())?.dataKey);
  });

  it("another browser's change of key took its place: its words are said not to count, and never read as noted", async () => {
    const { w, p, note, here } = await waiting();
    const other = await addDevice(t.db, w.owner, "web", "Chrome");
    const begin = await call("keysRotate", {
      headers: other.bearer,
      body: {
        phase: "begin",
        epoch: 2,
        proof: w.oldProof,
        next: verifier(await keyProofOf(provider, new Uint8Array(32).fill(9))),
      },
    });
    expect(begin.status).toBe(200);
    expect(await note()).toBe(
      "Ces mots ne remplacent pas les anciens\u00a0: un autre appareil change aussi la clé. Garde les anciens, et les mots que l’autre appareil te montre.",
    );
    expect(await here()).toMatchObject({ doubted: true });
    expect((await here())?.waits).toBeUndefined();
    expect(p.wordsWait(w.pocketId)).toBe(false);
    expect(await w.opens(w.words)).toEqual(OLD.dataKey);
  });

  it.each(
    (["begin", "upload", "envelope"] as const).flatMap((step) =>
      [false, true].flatMap((noted) =>
        [false, true].map((edited) => [step, noted, edited] as const),
      ),
    ),
  )(
    "another device changes the key first, this one waiting at its %s (its words noted: %s; an edit not sent: %s): it is to be added again, the edit with it, and its words are never asked for again",
    async (step, noted, edited) => {
      const first = await waiting();
      const { w } = first;
      const saved = await first.p.savedRotation(w.pocketId);
      if (!saved) throw new Error("nothing saved");
      await first.p.saveRotation(w.pocketId, { ...saved, step });
      if (noted) await first.p.phraseVault().markNoted(w.pocketId);
      await first.tab.close();

      const other = await addDevice(t.db, w.owner, "android", "Pixel 8");
      const theirs = { dataKey: new Uint8Array(32).fill(9), epoch: 2 };
      const theirWords = newPhrase(provider);
      const proof = await keyProofOf(provider, theirs.dataKey);
      for (const [key, body] of [
        [
          "keysRotate",
          {
            phase: "begin",
            epoch: 2,
            proof: w.oldProof,
            next: verifier(proof),
          },
        ],
        [
          "keysEnvelopePut",
          {
            kind: "recovery",
            epoch: 2,
            blob: bytesToBase64url(
              await envelopeForWords(provider, theirWords, theirs.dataKey, 2),
            ),
            proof,
          },
        ],
        ["keysRotate", { phase: "commit", epoch: 2, proof }],
      ] as const)
        expect((await call(key, { headers: other.bearer, body })).status).toBe(
          200,
        );

      const edit = "0193a5b2-7c00-7000-8000-00000000ac06" as Id;
      const said: string[] = [];
      let p = first.p;
      let tab = first.tab;
      for (let opening = 0; opening < 3; opening++) {
        p = await page();
        tab = await w.open(p);
        await until(() => tab.snapshot.phase === "ready", "ready");
        if (opening === 0 && edited) await tab.run(account(edit, "Livret"));
        const { stale } = await w.launch(p, tab, said);
        expect(stale?.pocket.keyEpoch).toBe(2);
        expect(accounts(tab).includes(edit)).toBe(edited);
        expect(await p.savedRotation(w.pocketId)).toBeNull();
        expect(p.rotationWords(w.pocketId)).toBeNull();
        expect(await p.phraseVault().read(w.pocketId)).toMatchObject({
          doubted: true,
        });
        if (opening < 2) await tab.close();
      }
      // Said once.
      expect(said).toEqual([
        expect.stringMatching(/^Ces mots ne remplacent pas les anciens/),
      ]);

      await p.moveWebStore({
        pocketId: w.pocketId,
        key: theirs,
        remember: true,
        opened: theirWords,
        read: () => handleOf(tab),
      });
      await until(() => tab.snapshot.phase === "ready", "added again");
      expect(await w.launch(p, tab)).toEqual({ stale: null });
      expect(accounts(tab)).toEqual(
        expect.arrayContaining(edited ? [ACCOUNT, edit] : [ACCOUNT]),
      );
      await tab.pushNow();
      await until(() => tab.snapshot.sync?.state === "idle", "sent");
      expect(tab.snapshot.sync?.unsent).toBe(0);
      expect((await tab.heldKey())?.epoch).toBe(2);
      expect(await p.savedRotation(w.pocketId)).toBeNull();
      // Neither its own words nor any other are asked for.
      expect(await p.phraseVault().read(w.pocketId)).toBeNull();
      expect(await w.opens(theirWords)).toEqual(theirs.dataKey);
    },
  );

  it("its own commit landed unheard while its words still read as waiting: it is its own, and goes on", async () => {
    const { w, p, tab, made, note } = await waiting();
    const saved = await p.savedRotation(w.pocketId);
    if (!saved) throw new Error("nothing saved");
    state.after = (key, body) => {
      if (isCommit(key, body)) cut();
    };
    expect(await note()).toMatch(/^Pocket ne sait pas encore/);
    state.after = null;
    await p.saveRotation(w.pocketId, saved);
    await p.phraseVault().keep(w.pocketId, made, { remember: true });
    await tab.close();
    const next = await page();
    const again = await w.open(next);
    await until(() => again.snapshot.phase === "ready", "ready");
    expect(await w.launch(next, again)).toEqual({ stale: undefined });
    expect((await again.heldKey())?.epoch).toBe(2);
    expect(await w.opens(made)).toEqual((await again.dataKey())?.dataKey);
    expect(await next.phraseVault().read(w.pocketId)).toEqual({
      words: made,
      noted: false,
    });
  });

  it("a device removed as lost can do nothing more while the words wait", async () => {
    const w = await world();
    const { p, tab } = await opened(w, { held: null as never });
    const lost = await addDevice(t.db, w.owner, "android", "Pixel 6");
    await call("devicesRevoke", {
      headers: w.browser.bearer,
      id: lost.deviceId,
    });
    await expect(rotateFrom(w, p, tab, begun(w))).rejects.toThrow();
    for (const [key, options] of [
      ["syncPull", { query: { after: "0" } }],
      ["keysEnvelopeGet", {}],
      ["me", {}],
    ] as const) {
      const res = await call(key, { headers: lost.bearer, ...options });
      expect(res.status).toBe(401);
    }
  });
});

describe("a rotation the server gives no word on", () => {
  it.each([
    [503, "internal"],
    [429, "rate_limited"],
    [0, "network"],
  ] as const)(
    "its commit answered %s: kept, no other key asked for, then it ends",
    async (status, code) => {
      const w = await world();
      const { p, tab } = await opened(w);
      state.before = (key, body) => {
        if (
          key === "keysRotate" &&
          (body as { phase: string }).phase === "commit"
        )
          throw new ApiError(status, code as never, "");
      };
      await expect(
        rotateFrom(
          w,
          p,
          tab,
          startRotation(provider, { pocketId: w.pocketId, epoch: 1 }),
        ),
      ).rejects.toMatchObject({ status });
      await tab.close();
      const next = await page();
      const again = await w.open(next);
      // No word: it throws, and the gate asks again. Never a stale key.
      await expect(w.launch(next, again)).rejects.toMatchObject({ status });
      expect((await next.savedRotation(w.pocketId))?.step).toBe("commit");
      expect(again.snapshot.phase).toBe("ready");
      expect((await again.heldKey())?.epoch).toBe(1);
      state.before = null;
      expect(await w.launch(next, again)).toEqual({ stale: undefined });
      expect((await again.heldKey())?.epoch).toBe(2);
      expect((await w.pocket()).keyEpoch).toBe(2);
    },
  );
});

describe("a change of key Pocket puts off", () => {
  it.each(["sync_off", "key_unconfirmed"] as const)(
    "%s: kept as it was, not concluded, and it ends at a later try",
    async (code) => {
      const w = await world();
      const { p, tab } = await opened(w);
      const from = startRotation(provider, { pocketId: w.pocketId, epoch: 1 });
      state.before = (key) => {
        if (key === "keysRotate")
          throw new ApiError(409, code, ERROR_MESSAGES[code]);
      };
      await expect(rotateFrom(w, p, tab, from)).rejects.toMatchObject({ code });
      const said: string[] = [];
      await expect(w.launch(p, tab, said)).rejects.toMatchObject({ code });
      expect(said).toEqual(code === "sync_off" ? [ERROR_MESSAGES[code]] : []);
      expect((await p.savedRotation(w.pocketId))?.epoch).toBe(2);
      state.before = null;
      expect(await w.launch(p, tab)).toEqual({ stale: undefined });
      expect((await w.pocket()).keyEpoch).toBe(2);
    },
  );
});

describe("a Pocket whose key isn't confirmed", () => {
  it("makes no words, for a change of key or of words, and says so", async () => {
    const w = await world();
    const { p, tab } = await opened(w, { held: null as never });
    await w.unconfirm();
    await expect(
      rotateFrom(
        w,
        p,
        tab,
        startRotation(provider, { pocketId: w.pocketId, epoch: 1 }),
      ),
    ).rejects.toMatchObject({ code: "key_unconfirmed" });
    expect(await p.phraseVault().read(w.pocketId)).toBeNull();
    const { proposeWords } = await import("./new-words");
    await expect(
      proposeWords(w.envelopeDeps(p), w.pocketId),
    ).rejects.toMatchObject({ code: "key_unconfirmed" });
    expect(await p.phraseVault().next(w.pocketId)).toBeNull();
    expect(await p.phraseVault().read(w.pocketId)).toBeNull();
    expect(await w.opens(w.words)).toEqual(OLD.dataKey);
  });
});

describe("changing the words", () => {
  /** New words shown on `p`'s page; the ones in use are `w.words`, noted. */
  const shown = async (remember = true) => {
    const w = await world();
    const { p, tab } = await opened(w, { remember });
    const words = await import("./new-words");
    const d = { ...w.envelopeDeps(p), keys: { recall: () => tab.dataKey() } };
    expect(await words.proposeWords(d, w.pocketId)).toBeNull();
    const made = (await p.phraseVault().next(w.pocketId))?.words ?? [];
    expect(made).toHaveLength(12);
    const note = () => words.takeNewWords(d, w.pocketId, made);
    return { w, p, tab, d, words, made, note };
  };
  const cut = () => {
    throw new ApiError(0, "network", "");
  };
  /** The words in use here, and which ones open the budget. */
  const now = async (w: World, p: Page, made: string[]) => ({
    old: (await w.opens(w.words)) !== null,
    made: (await w.opens(made)) !== null,
    kept: (await p.phraseVault().read(w.pocketId))?.words,
  });

  it.each([true, false])(
    "shown, they change nothing until they are noted; then they replace the old ones (Se souvenir: %s)",
    async (remember) => {
      const { w, p, d, words, made, note } = await shown(remember);
      expect(await now(w, p, made)).toEqual({
        old: true,
        made: false,
        kept: w.words,
      });
      // Left, then asked for again: the same ones.
      expect(await words.proposeWords(d, w.pocketId)).toBeNull();
      expect((await p.phraseVault().next(w.pocketId))?.words).toEqual(made);
      await note();
      expect(await now(w, p, made)).toEqual({
        old: false,
        made: true,
        kept: made,
      });
      expect(await p.phraseVault().read(w.pocketId)).toEqual({
        words: made,
        noted: true,
      });
      expect(await p.phraseVault().next(w.pocketId)).toBeNull();
    },
  );

  it.each([true, false])(
    "the tab closed while they show: the old ones open the budget, and no launch sends the new ones (Se souvenir: %s)",
    async (remember) => {
      const { w, tab, made } = await shown(remember);
      await tab.close();
      const next = await page();
      const again = await w.open(next);
      if (!remember) await again.unlock(OLD, { remember });
      const said: string[] = [];
      expect(await w.launch(next, again, said)).toEqual({ stale: null });
      expect(said).toEqual([]);
      expect(await now(w, next, made)).toEqual({
        old: true,
        made: false,
        kept: remember ? w.words : undefined,
      });
    },
  );

  it.each([
    ["before", true],
    ["before", false],
    ["after", true],
    ["after", false],
  ] as const)(
    "the tab closed %s the server took them: the next opening ends it (Se souvenir: %s)",
    async (when, remember) => {
      const { w, tab, made, note } = await shown(remember);
      let gone = false;
      state[when] = (key) => {
        if (key === "keysEnvelopePut") gone = true;
        // Nothing answers a closed tab.
        if (gone) cut();
      };
      state.before ??= () => {
        if (gone) cut();
      };
      await expect(note()).rejects.toMatchObject({ unchanged: false });
      state.before = null;
      state.after = null;
      await tab.close();
      const next = await page();
      const again = await w.open(next);
      if (!remember) {
        // The words went with the tab: those noted, or the old ones, open it.
        const { old, made: taken } = await now(w, next, made);
        expect([old, taken]).toEqual([when === "before", when === "after"]);
        return;
      }
      const said: string[] = [];
      expect(await w.launch(next, again, said)).toEqual({ stale: null });
      expect(said).toEqual(["Tes nouveaux mots remplacent les anciens."]);
      expect(await now(w, next, made)).toEqual({
        old: false,
        made: true,
        kept: made,
      });
    },
  );

  it("an upload the server refuses: the old ones still count, and the same new ones go on the next try", async () => {
    const { w, p, words, made, note } = await shown();
    state.before = (key) => {
      if (key === "keysEnvelopePut")
        throw new ApiError(422, "invalid", "La requête est invalide");
    };
    const error = await note().catch((e: unknown) => e);
    expect(error).toMatchObject({ unchanged: true });
    expect(words.newWordsMessage(error)).toBe(
      "Tes nouveaux mots n’ont pas encore remplacé les anciens. Garde les deux. Réessaie.",
    );
    expect(await now(w, p, made)).toEqual({
      old: true,
      made: false,
      kept: w.words,
    });
    expect(await p.phraseVault().next(w.pocketId)).toMatchObject({
      words: made,
      sent: false,
    });
    state.before = null;
    await note();
    expect(await now(w, p, made)).toMatchObject({ made: true, kept: made });
  });

  it("its answer lost: the server's envelope says they are in place", async () => {
    const { w, p, made, note } = await shown();
    state.after = (key) => {
      if (key === "keysEnvelopePut") cut();
    };
    await note();
    expect(await now(w, p, made)).toMatchObject({ made: true, kept: made });
  });

  it("offline: nothing was sent, and that is sure; offline after a lost answer, it isn't", async () => {
    const { w, words, made, p, note } = await shown();
    state.before = cut;
    await expect(note()).rejects.toMatchObject({ unchanged: true });
    state.before = null;
    let sent = false;
    state.after = (key) => {
      if (key === "keysEnvelopePut") sent = true;
      if (sent) cut();
    };
    const error = await note().catch((e: unknown) => e);
    expect(words.newWordsMessage(error)).toBe(
      "Pocket ne sait pas encore si tes mots ont changé. Garde les anciens et les nouveaux.",
    );
    state.after = null;
    state.before = cut;
    await expect(note()).rejects.toMatchObject({ unchanged: false });
    state.before = null;
    await note();
    expect(await now(w, p, made)).toMatchObject({ made: true, kept: made });
  });

  it.each([
    [0, "network"],
    [503, "internal"],
    [429, "rate_limited"],
  ] as const)(
    "an upload that lands late, after a %s: nobody said the old ones count, and it is told at the next look",
    async (status, code) => {
      const { w, p, d, words, made, note } = await shown();
      let late: unknown;
      state.before = (key, body) => {
        if (key !== "keysEnvelopePut") return;
        late = body;
        throw new ApiError(status, code, "");
      };
      const error = await note().catch((e: unknown) => e);
      expect(words.newWordsMessage(error)).toMatch(
        /^Pocket ne sait pas encore/,
      );
      const { readHere } = await import("./use-phrase");
      expect(await readHere(w.pocketId)).toMatchObject({ waits: "unsure" });
      // A later refusal proves nothing about the first one.
      state.before = (key) => {
        if (key === "keysEnvelopePut")
          throw new ApiError(422, "invalid", "La requête est invalide");
      };
      await expect(note()).rejects.toMatchObject({ unchanged: false });
      state.before = null;
      await routes.keysEnvelopePut({ body: late as never });
      expect(await words.settleNewWords(d, w.pocketId)).toBe(
        "Tes nouveaux mots remplacent les anciens.",
      );
      expect(await now(w, p, made)).toMatchObject({ made: true, kept: made });
    },
  );

  it("two tabs: noted in both, they are put in place once", async () => {
    const { w, p, made, note } = await shown();
    let puts = 0;
    state.before = (key) => {
      if (key === "keysEnvelopePut") puts++;
    };
    const other = await page();
    const tab = await w.open(other);
    const { takeNewWords } = await import("./new-words");
    const d = {
      ...w.envelopeDeps(other),
      keys: { recall: () => tab.dataKey() },
    };
    expect((await other.phraseVault().next(w.pocketId))?.words).toEqual(made);
    await note();
    await takeNewWords(d, w.pocketId, made);
    expect(puts).toBe(1);
    expect(await now(w, p, made)).toMatchObject({ made: true, kept: made });
  });

  it("two tabs of a browser not remembered, each with its own: the first noted count, the other is told", async () => {
    const { w, made, note } = await shown(false);
    const other = await page();
    const tab = await w.open(other);
    await tab.unlock(OLD, { remember: false });
    const { proposeWords, takeNewWords } = await import("./new-words");
    const d = {
      ...w.envelopeDeps(other),
      keys: { recall: () => tab.dataKey() },
    };
    await proposeWords(d, w.pocketId);
    const theirs = (await other.phraseVault().next(w.pocketId))?.words ?? [];
    expect(theirs).not.toEqual(made);
    await note();
    await expect(takeNewWords(d, w.pocketId, theirs)).rejects.toMatchObject({
      code: "conflict",
    });
    expect(await other.phraseVault().next(w.pocketId)).toBeNull();
    expect(await w.opens(made)).toEqual(OLD.dataKey);
  });

  it.each(["epoch_stale", "key_refused"] as const)(
    "the key changed elsewhere (%s): this browser is to be added again, and the new ones wait for nothing",
    async (code) => {
      const { w, p, d, words, made, note } = await shown();
      state.before = (key) => {
        if (key === "keysEnvelopePut")
          throw new ApiError(409, code, "La requête est invalide");
      };
      const error = await note().catch((e: unknown) => e);
      expect(error).toMatchObject({ code });
      const add =
        "La clé de ton budget a changé sur un autre appareil. Ajoute à nouveau ce navigateur.";
      expect(words.newWordsMessage(error)).toBe(add);
      expect(await p.phraseVault().next(w.pocketId)).toBeNull();
      expect(await p.phraseVault().read(w.pocketId)).toMatchObject({
        words: w.words,
        doubted: true,
      });
      expect(await w.opens(made)).toBeNull();
      state.before = (key) => {
        if (key === "devicesKey")
          throw new ApiError(409, code, "La requête est invalide");
      };
      expect(await words.startNewWords(d, w.pocketId)).toEqual({ say: add });
    },
  );

  it.each([409, 400, 403])(
    "a %s that isn't Pocket's own proves nothing: nobody says which ones count, and the new ones stay",
    async (status) => {
      const { w, p, words, made, note } = await shown();
      state.before = (key) => {
        if (key === "keysEnvelopePut")
          throw new ApiError(
            status,
            status === 409 ? "conflict" : "server",
            ERROR_MESSAGES.network,
          );
      };
      const error = await note().catch((e: unknown) => e);
      expect(error).toMatchObject({ unchanged: false });
      expect(words.newWordsMessage(error)).toMatch(/^Pocket ne sait pas/);
      expect(await p.phraseVault().next(w.pocketId)).toMatchObject({
        words: made,
        sent: true,
      });
    },
  );

  it("sent without an answer: the launch asks again until it is settled", async () => {
    const { w, p, tab, made, note } = await shown();
    state.before = (key) => {
      if (key === "keysEnvelopePut") cut();
    };
    await expect(note()).rejects.toMatchObject({ unchanged: false });
    expect(await w.launch(p, tab)).toEqual({ stale: null, again: true });
    state.before = null;
    expect(await w.launch(p, tab)).toEqual({ stale: null });
    expect(await now(w, p, made)).toMatchObject({ made: true, kept: made });
  });

  it("never over an envelope older than this browser's key", async () => {
    const w = await world();
    const { p } = await opened(w);
    const { proposeWords } = await import("./new-words");
    const keys = { recall: async () => ({ ...OLD, epoch: 2 }) };
    await expect(
      proposeWords({ ...w.envelopeDeps(p), keys }, w.pocketId),
    ).rejects.toMatchObject({ name: "OlderServerKeyError" });
    expect(await p.phraseVault().next(w.pocketId)).toBeNull();
  });

  it("signing out takes them too", async () => {
    const { w, p } = await shown();
    await p.phraseVault().signOut(w.pocketId);
    expect(await (await page()).phraseVault().next(w.pocketId)).toBeNull();
  });
});

describe("a browser the turn-off stopped, added again", () => {
  /** Its old copy gone or kept, the Pocket's key comes (from a phone or the 12 words). */
  const stopped = async (old: "deleted" | "kept") => {
    const w = await world();
    const first = await opened(w, { remember: false });
    await first.tab.close();
    await t.db
      .update(schema.devices)
      .set({ stoppedAt: new Date() })
      .where(sql`${schema.devices.id} = ${w.browser.deviceId}`);
    if (old === "deleted") state.idb = new IDBFactory();
    return w;
  };
  const stoppedAt = async (w: World) =>
    (
      await t.db
        .select()
        .from(schema.devices)
        .where(sql`${schema.devices.id} = ${w.browser.deviceId}`)
    )[0]?.stoppedAt;
  const add = (p: Page, w: World, tab: TabStore, opened?: string[]) =>
    p.unlockWebStore({
      pocketId: w.pocketId,
      key: OLD,
      remember: true,
      opened,
      unlock: (key, options) => tab.unlock(key, options),
      letGo: async () => false,
    });

  it.each([true, false])(
    "says so with the key before it asks for a row (with the words: %s)",
    async (typed) => {
      const w = await stopped("deleted");
      const asked: string[] = [];
      state.before = (key, body) => {
        if (key.startsWith("sync") || key === "devicesKey")
          asked.push(key + ((body as { restart?: true })?.restart ? "!" : ""));
      };
      const p = await page();
      const tab = await w.open(p);
      await add(p, w, tab, typed ? w.words : undefined);
      await until(() => tab.snapshot.sync?.pulled === true, "pulled");
      expect(asked.slice(0, 2)).toEqual(["devicesKey!", "syncPull"]);
      expect(accounts(tab)).toEqual([ACCOUNT]);
      expect(await stoppedAt(w)).toBeNull();
    },
  );

  it.each(["devicesKey", "syncPull"] as const)(
    "its tab closed at %s, asked or answered: not read as a budget until the next one has it all",
    async (at) => {
      for (const when of ["before", "after"] as const) {
        const w = await stopped("deleted");
        state[when] = (key) => {
          if (key === at) throw new ApiError(0, "network", "");
        };
        const p = await page();
        const tab = await w.open(p);
        await add(p, w, tab);
        await until(() => tab.snapshot.sync?.state === "offline", "cut");
        expect(p.firstPullDone(tab.snapshot.sync)).toBe(false);
        // An edit made meanwhile doesn't keep it stopped.
        await tab
          .run(account("0193a5b2-7c00-7000-8000-00000000ac05" as Id, "PEL"))
          .catch(() => {});
        await tab.close();
        state[when] = null;
        const next = await page();
        const again = await w.open(next);
        await until(() => again.snapshot.sync?.pulled === true, "pulled");
        expect(accounts(again)).toContain(ACCOUNT);
        expect(await stoppedAt(w)).toBeNull();
      }
    },
  );

  it("its old copy kept: it stays stopped, and nothing of it goes up", async () => {
    const w = await stopped("kept");
    const p = await page();
    const tab = await w.open(p);
    await add(p, w, tab);
    await until(() => tab.snapshot.sync?.state === "off", "refused");
    expect(accounts(tab)).toEqual([ACCOUNT]);
    expect(await stoppedAt(w)).not.toBeNull();
  });
});

describe("a browser whose copy is under a key nothing here holds", () => {
  /** Another device made the Pocket a new key while this one, forgetful, was closed with an edit it hadn't sent. */
  async function left() {
    const w = await world();
    const first = await opened(w, { remember: false });
    state.before = (key) => {
      if (key === "syncPush") throw new ApiError(0, "network", "offline");
    };
    const second = "0193a5b2-7c00-7000-8000-00000000ac03" as Id;
    await first.tab.run(account(second, "Livret"));
    await first.tab.close();
    state.before = null;
    // The other device: the same Pocket, its own browser storage.
    const mine = {
      idb: state.idb,
      local: localStorage,
      session: sessionStorage,
    };
    const other = await addDevice(t.db, w.owner, "web", "Chrome");
    state.device = other;
    state.idb = new IDBFactory();
    vi.stubGlobal("localStorage", memoryStorage());
    vi.stubGlobal("sessionStorage", memoryStorage());
    const { p, tab } = await opened(w);
    await rotateFrom(
      w,
      p,
      tab,
      startRotation(provider, { pocketId: w.pocketId, epoch: 1 }),
    );
    const key = await tab.dataKey();
    if (!key) throw new Error("no new key");
    await tab.close();
    state.device = w.browser;
    state.idb = mine.idb;
    vi.stubGlobal("localStorage", mine.local);
    vi.stubGlobal("sessionStorage", mine.session);
    return { w, key, second };
  }

  it("asks with what can't be carried over; kept, nothing changes; let go, it pulls the budget again", async () => {
    const { w, key, second } = await left();
    const p = await page();
    const tab = await w.open(p);
    expect(tab.snapshot.phase).toBe("locked");
    const asked: number[] = [];
    const openWith = (go: boolean) =>
      p.unlockWebStore({
        pocketId: w.pocketId,
        key,
        remember: true,
        unlock: (k, options) => tab.unlock(k, options),
        letGo: async (unsent) => {
          asked.push(unsent);
          return go;
        },
      });
    await expect(openWith(false)).rejects.toMatchObject({
      name: "OtherStoreKeyError",
    });
    expect(tab.snapshot.phase).toBe("locked");
    // Kept: the key it is under still opens it, the edit there.
    await tab.close();
    const again = await page();
    const same = await w.open(again);
    await same.unlock(OLD, { remember: false });
    await until(() => same.snapshot.phase === "ready", "the old key's");
    expect(accounts(same)).toContain(second);
    await same.close();

    const last = await page();
    const lastTab = await w.open(last);
    await last.unlockWebStore({
      pocketId: w.pocketId,
      key,
      remember: true,
      unlock: (k, options) => lastTab.unlock(k, options),
      letGo: async (unsent) => {
        asked.push(unsent);
        return true;
      },
    });
    await until(() => lastTab.snapshot.sync?.pulled === true, "pulled");
    expect(accounts(lastTab)).toEqual([ACCOUNT]);
    expect(asked).toEqual([1, 1]);
    expect(lastTab.snapshot.sync?.quarantine).toBe(0);
  });
});
