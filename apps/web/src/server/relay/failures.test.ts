// A database failure while writing a blob (design §9.3: "the relay logs ids,
// sizes and codes only, never a blob"). Drizzle's error message lists the
// query's params, the blob's bytes among them, and a route rethrows what it
// doesn't answer, which Next logs whole. Triggers on this file's own database
// make every such write fail, as a dropped connection or a timeout would.
import { inspect } from "node:util";
import { type Db, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { ERROR_MESSAGES, type Id } from "@pocket/shared";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { createTestAccount, type TestAccount } from "@/server/auth/testing";
import { resetRelayRate } from "@/server/relay/rate";
import {
  addDevice,
  type CallResult,
  call,
  confirmKey,
  hlcAt,
  ok,
  PROOF,
  randomB64,
  type TestDevice,
} from "@/server/relay/testing";

const state = vi.hoisted(() => ({ db: undefined as Db | undefined }));
vi.mock("@/server/db", () => ({
  getDb: () => {
    if (!state.db) throw new Error("test database not ready");
    return state.db;
  },
}));

let t: TestDb;
const lines: string[] = [];
beforeAll(async () => {
  t = await createTestDb();
  state.db = t.db;
  await t.db.execute(sql`
    create function pocket_test_fail() returns trigger language plpgsql as $$
    begin raise exception 'forced failure'; end $$`);
  await t.db.execute(sql`
    create trigger fail_records before insert or update on sync_records
    for each row execute function pocket_test_fail()`);
  await t.db.execute(sql`
    create trigger fail_envelopes before insert or update on key_envelopes
    for each row execute function pocket_test_fail()`);
  await t.db.execute(sql`
    create trigger fail_pairings before update on pairings
    for each row execute function pocket_test_fail()`);
});
afterAll(async () => {
  await t?.drop();
});
afterEach(() => {
  resetRelayRate();
  vi.restoreAllMocks();
});

function spyOnConsole(): void {
  lines.length = 0;
  for (const level of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      lines.push(args.map((a) => inspect(a, { depth: 10 })).join(" "));
    });
  }
}

type World = { owner: TestAccount; phone: TestDevice; browser: TestDevice };

async function world(): Promise<World> {
  const owner = await createTestAccount(t.db, {
    client: "mobile",
    device: { platform: "android", label: "Pixel 8" },
  });
  const phone: TestDevice = {
    deviceId: owner.deviceId as Id,
    sessionId: owner.sessionId as Id,
    token: owner.token,
    bearer: owner.bearer,
    cookie: owner.cookie,
  };
  const browser = await addDevice(t.db, owner, "web", "Firefox sur Mac");
  await confirmKey(t.db, owner.pocketId);
  return { owner, phone, browser };
}

/**
 * What the route answered and what it threw on the way (the sanitized
 * relay error, inspected as Next would log it): the generic 500 (Phase 7,
 * serverError), and its log line.
 */
async function thrown(request: Promise<CallResult>): Promise<string> {
  const res = await request;
  expect(res.status).toBe(500);
  expect(res.body).toEqual({
    error: { code: "server", message: ERROR_MESSAGES.server },
  });
  return [inspect(res.body, { depth: 10 }), ...lines].join("\n");
}

/**
 * No params list, and the blob in none of its spellings: base64url, the
 * bytes as text (a Buffer in Drizzle's message) or as decimals (a Uint8Array).
 */
function expectNoBlob(text: string, blob: string): void {
  const bytes = Buffer.from(blob, "base64url");
  expect(text).not.toContain("params:");
  expect(text).not.toContain(blob.slice(0, 16));
  expect(text).not.toContain(bytes.subarray(0, 12).toString());
  expect(text).not.toContain([...bytes.subarray(0, 8)].join(","));
}

describe("a failed write never carries its blob into an error or a log", () => {
  it("POST sync/changes", async () => {
    spyOnConsole();
    const w = await world();
    const blob = randomB64(96);
    const record = {
      slot: randomB64(16),
      epoch: 1,
      hlc: hlcAt(Date.now() - 1_000, w.phone.deviceId),
      blob,
    };
    const error = await thrown(
      call("syncPush", {
        headers: w.phone.bearer,
        body: { records: [record], proof: PROOF },
      }),
    );
    expectNoBlob(error, blob);
    expect(error).toContain("RelayWriteError code=P0001");
    expectNoBlob(lines.join("\n"), blob);
  });

  it("PUT keys/envelope", async () => {
    spyOnConsole();
    const w = await world();
    const blob = randomB64(72);
    const error = await thrown(
      call("keysEnvelopePut", {
        headers: w.phone.bearer,
        body: { kind: "recovery", epoch: 1, blob, proof: PROOF },
      }),
    );
    expectNoBlob(error, blob);
    expect(error).toContain("RelayWriteError code=P0001");
    expectNoBlob(lines.join("\n"), blob);
  });

  it("PUT pairings/[id]", async () => {
    spyOnConsole();
    const w = await world();
    const created = ok(
      "pairingsCreate",
      await call("pairingsCreate", { headers: w.browser.cookie }),
    );
    const payload = randomB64(200);
    const error = await thrown(
      call("pairingsApprove", {
        headers: w.phone.bearer,
        id: created.id,
        body: { payload },
      }),
    );
    expectNoBlob(error, payload);
    expect(error).toContain("RelayWriteError code=P0001");
    expectNoBlob(lines.join("\n"), payload);
  });
});
