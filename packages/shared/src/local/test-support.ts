// Test support for the store's tests (store-core lane): a crypto provider and
// record sealing that follow `crypto/vectors.ts` byte for byte, an in-memory
// `PersistenceAdapter`, a relay that keeps the newest version per slot, and a
// few command rules. Never imported by app code (the index doesn't export it).
//
// The crypto lane (Tasks C1–C3) and the command lanes run beside this one:
// `testProvider` and `withFallback` use their real functions once they are
// implemented and fall back to the ones here while they still throw
// `not implemented`; `local/test-support.test.ts` checks both against the
// vectors. This module must not import `crypto/envelope` or `commands/run`:
// the tests mock those two with the helpers below.
import { ERROR_MESSAGES } from "../api/errors";
import {
  type Command,
  type CommandContext,
  type CommandInput,
  type CommandOutcome,
  commandSchema,
  type RecordWrite,
} from "../commands/types";
import { webCryptoProvider } from "../crypto/provider";
import {
  CryptoError,
  type CryptoProvider,
  type KeyHandle,
  type PocketKeys,
  type SealContext,
} from "../crypto/types";
import { CRYPTO_VECTORS } from "../crypto/vectors";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { exampleIds as X } from "../fixtures/example-world";
import { compareHlc } from "./hlc";
import { idFor } from "./ids";
import type { DataOf } from "./records";
import type {
  LocalRecord,
  LocalState,
  PersistenceAdapter,
  QuarantinedRow,
  RecordKind,
  SealedRow,
  SealedSnapshot,
  StoreCommit,
  StoredState,
  StoreMeta,
} from "./types";

export const TEST_POCKET_ID = CRYPTO_VECTORS.pocketId as Id;

export const bytes = (hex: string): Uint8Array =>
  Uint8Array.from(hex.match(/../g) ?? [], (h) => Number.parseInt(h, 16));
export const toHex = (b: Uint8Array): string =>
  Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const utf8 = (s: string) => new TextEncoder().encode(s);

const isNotImplemented = (e: unknown) =>
  e instanceof Error && e.message === "not implemented";

// --- crypto -----------------------------------------------------------------

/** WebCrypto (Node's global) behind `CryptoProvider`, as Task C1 specifies it, without X25519. */
export function fallbackProvider(
  random?: (n: number) => Uint8Array,
): CryptoProvider {
  const subtle = globalThis.crypto.subtle;
  const handle = (k: CryptoKey) => k as unknown as KeyHandle;
  const key = (h: KeyHandle) => h as unknown as CryptoKey;
  const unused = (): never => {
    throw new Error("x25519: not in the store's tests");
  };
  return {
    randomBytes: (n) =>
      random ? random(n) : globalThis.crypto.getRandomValues(new Uint8Array(n)),
    async importKey(raw, use) {
      if (use === "aes-gcm") {
        return handle(
          await subtle.importKey("raw", raw, { name: "AES-GCM" }, false, [
            "encrypt",
            "decrypt",
          ]),
        );
      }
      if (use === "hmac") {
        return handle(
          await subtle.importKey(
            "raw",
            raw,
            { name: "HMAC", hash: "SHA-256" },
            false,
            ["sign"],
          ),
        );
      }
      return handle(
        await subtle.importKey("raw", raw, { name: "HKDF" }, false, [
          "deriveBits",
        ]),
      );
    },
    async aesGcmSeal(k, nonce, aad, plain) {
      return new Uint8Array(
        await subtle.encrypt(
          { name: "AES-GCM", iv: nonce, additionalData: aad },
          key(k),
          plain,
        ),
      );
    },
    async aesGcmOpen(k, nonce, aad, sealed) {
      try {
        return new Uint8Array(
          await subtle.decrypt(
            { name: "AES-GCM", iv: nonce, additionalData: aad },
            key(k),
            sealed,
          ),
        );
      } catch {
        throw new CryptoError("tampered");
      }
    },
    async hmacSha256(k, data) {
      return new Uint8Array(await subtle.sign("HMAC", key(k), data));
    },
    async hkdfSha256(ikm, info, length) {
      const base = await subtle.importKey("raw", ikm, "HKDF", false, [
        "deriveBits",
      ]);
      return new Uint8Array(
        await subtle.deriveBits(
          {
            name: "HKDF",
            hash: "SHA-256",
            salt: new Uint8Array(32),
            info: utf8(info),
          },
          base,
          length * 8,
        ),
      );
    },
    x25519: {
      generate: unused,
      importPrivateKey: unused,
      shared: unused,
    },
  };
}

/** The crypto lane's `webCryptoProvider` once it exists, else `fallbackProvider`; `random` fixes the nonces. */
export function testProvider(
  random?: (n: number) => Uint8Array,
): CryptoProvider {
  let real: CryptoProvider;
  try {
    real = webCryptoProvider(globalThis.crypto);
  } catch (e) {
    if (isNotImplemented(e)) return fallbackProvider(random);
    throw e;
  }
  if (!random) return real;
  const fixed: CryptoProvider = Object.create(real);
  fixed.randomBytes = random;
  return fixed;
}

const NONCE = 12;

function padded(json: string): Uint8Array {
  const body = utf8(json);
  const out = new Uint8Array(Math.ceil((4 + body.length) / 64) * 64);
  new DataView(out.buffer).setUint32(0, body.length);
  out.set(body, 4);
  return out;
}

function unpadded(plain: Uint8Array): string {
  if (plain.length < 4 || plain.length % 64 !== 0) {
    throw new CryptoError("format");
  }
  const length = new DataView(
    plain.buffer,
    plain.byteOffset,
    plain.byteLength,
  ).getUint32(0);
  if (4 + length > plain.length) throw new CryptoError("format");
  if (plain.subarray(4 + length).some((b) => b !== 0)) {
    throw new CryptoError("format");
  }
  return new TextDecoder("utf-8", { fatal: true }).decode(
    plain.subarray(4, 4 + length),
  );
}

const recordAad = (pocketId: Id, keys: PocketKeys, ctx: SealContext) =>
  utf8(`pocket/v1|${pocketId}|${toHex(ctx.slot)}|${keys.epoch}|${ctx.hlc}`);

/** `crypto/envelope.ts` as Task C1 specifies it (vectors.ts's layout). */
export const fallbackEnvelope = {
  async deriveKeys(
    p: CryptoProvider,
    dataKey: Uint8Array,
    epoch: number,
  ): Promise<PocketKeys> {
    return {
      epoch,
      record: await p.importKey(
        await p.hkdfSha256(dataKey, "pocket/record/v1", 32),
        "aes-gcm",
      ),
      slot: await p.importKey(
        await p.hkdfSha256(dataKey, "pocket/slot/v1", 32),
        "hmac",
      ),
    };
  },
  async slotOf(
    p: CryptoProvider,
    keys: PocketKeys,
    kind: RecordKind,
    id: Id,
  ): Promise<Uint8Array> {
    return (await p.hmacSha256(keys.slot, utf8(`${kind}:${id}`))).slice(0, 16);
  },
  async sealRecord(
    p: CryptoProvider,
    keys: PocketKeys,
    ctx: SealContext,
    record: LocalRecord,
  ): Promise<Uint8Array> {
    const nonce = p.randomBytes(NONCE);
    const sealed = await p.aesGcmSeal(
      keys.record,
      nonce,
      recordAad(ctx.pocketId, keys, ctx),
      padded(JSON.stringify(record)),
    );
    const blob = new Uint8Array(NONCE + sealed.length);
    blob.set(nonce, 0);
    blob.set(sealed, NONCE);
    return blob;
  },
  async openRecord(
    p: CryptoProvider,
    keys: PocketKeys,
    ctx: SealContext,
    blob: Uint8Array,
  ): Promise<unknown> {
    if (blob.length < NONCE + 16) throw new CryptoError("format");
    const plain = await p.aesGcmOpen(
      keys.record,
      blob.slice(0, NONCE),
      recordAad(ctx.pocketId, keys, ctx),
      blob.slice(NONCE),
    );
    try {
      return JSON.parse(unpadded(plain));
    } catch (e) {
      if (e instanceof CryptoError) throw e;
      throw new CryptoError("format");
    }
  },
};

type Envelope = typeof fallbackEnvelope;

/** For `vi.mock("../crypto/envelope")`: each real function, or the fallback while it throws `not implemented`. */
export function withFallback<M extends Envelope>(real: M): M {
  const wrap =
    <F extends (...args: never[]) => Promise<unknown>>(r: F, f: F) =>
    async (...args: Parameters<F>) => {
      try {
        return await r(...args);
      } catch (e) {
        if (isNotImplemented(e)) return f(...args);
        throw e;
      }
    };
  return {
    ...real,
    deriveKeys: wrap(real.deriveKeys, fallbackEnvelope.deriveKeys),
    slotOf: wrap(real.slotOf, fallbackEnvelope.slotOf),
    sealRecord: wrap(real.sealRecord, fallbackEnvelope.sealRecord),
    openRecord: wrap(real.openRecord, fallbackEnvelope.openRecord),
  };
}

/** A record sealed as a relay would hand it over. */
export async function sealedRow(
  env: Pick<Envelope, "slotOf" | "sealRecord">,
  p: CryptoProvider,
  keys: PocketKeys,
  record: LocalRecord,
  pocketId: Id = TEST_POCKET_ID,
): Promise<SealedRow> {
  const slot = await env.slotOf(p, keys, record.kind, record.id);
  return {
    slot,
    epoch: keys.epoch,
    hlc: record.hlc,
    blob: await env.sealRecord(
      p,
      keys,
      { pocketId, slot, hlc: record.hlc },
      record,
    ),
  };
}

// --- storage ----------------------------------------------------------------

/** The platform adapter's contract in memory: a journal with seqs, one row per slot everywhere. */
export class MemoryAdapter implements PersistenceAdapter {
  journal = new Map<string, { seq: number; row: SealedRow }>();
  journalSeq = 0;
  snapshot: SealedSnapshot | null = null;
  outbox = new Map<string, SealedRow>();
  quarantine = new Map<string, QuarantinedRow>();
  cursor = 0;
  meta: StoreMeta | null = null;
  /** The next commits that throw, as a disk failing or the app killed mid-write. */
  failCommits = 0;
  commits: StoreCommit[] = [];
  snapshotWrites = 0;
  journalReads: number[] = [];
  wipes = 0;

  async open(): Promise<StoredState> {
    return {
      snapshot: this.snapshot,
      rows: this.rowsAfter(this.snapshot?.journalSeq ?? 0),
      journalSeq: this.journalSeq,
      outbox: [...this.outbox.values()],
      quarantine: [...this.quarantine.values()],
      cursor: this.cursor,
      meta: this.meta && { ...this.meta },
    };
  }

  async readJournal(afterSeq: number): Promise<SealedRow[]> {
    this.journalReads.push(afterSeq);
    return this.rowsAfter(afterSeq);
  }

  async writeSnapshot(snapshot: SealedSnapshot): Promise<void> {
    this.snapshotWrites++;
    this.snapshot = snapshot;
  }

  async commit(tx: StoreCommit): Promise<void> {
    if (this.failCommits > 0) {
      this.failCommits--;
      throw new Error("adapter: commit failed");
    }
    this.commits.push(tx);
    for (const row of tx.put ?? []) {
      this.journal.set(toHex(row.slot), { seq: ++this.journalSeq, row });
    }
    for (const row of tx.outboxPut ?? []) this.outbox.set(toHex(row.slot), row);
    for (const slot of tx.outboxDelete ?? []) this.outbox.delete(toHex(slot));
    for (const row of tx.quarantinePut ?? []) {
      this.quarantine.set(toHex(row.slot), row);
    }
    for (const slot of tx.quarantineDelete ?? []) {
      this.quarantine.delete(toHex(slot));
    }
    if (tx.cursor !== undefined) this.cursor = tx.cursor;
    if (tx.meta) this.meta = { ...(this.meta as StoreMeta), ...tx.meta };
  }

  async wipe(): Promise<void> {
    this.wipes++;
    this.journal.clear();
    this.journalSeq = 0;
    this.snapshot = null;
    this.outbox.clear();
    this.quarantine.clear();
    this.cursor = 0;
    this.meta = null;
  }

  private rowsAfter(seq: number): SealedRow[] {
    return [...this.journal.values()]
      .filter((j) => j.seq > seq)
      .sort((a, b) => a.seq - b.seq)
      .map((j) => j.row);
  }
}

/** The relay's rule (design §7.2): the newest clock per slot, a `seq` for each version kept. */
export class TestRelay {
  seq = 0;
  slots = new Map<string, { seq: number; row: SealedRow }>();

  push(rows: readonly SealedRow[]): { slot: Uint8Array; hlc: string }[] {
    const superseded: { slot: Uint8Array; hlc: string }[] = [];
    for (const row of rows) {
      const hex = toHex(row.slot);
      const held = this.slots.get(hex);
      if (held && compareHlc(held.row.hlc, row.hlc) >= 0) {
        if (held.row.hlc !== row.hlc) {
          superseded.push({ slot: row.slot, hlc: held.row.hlc });
        }
        continue;
      }
      this.slots.set(hex, { seq: ++this.seq, row });
    }
    return superseded;
  }

  pull(after: number, limit: number): { rows: SealedRow[]; cursor: number } {
    const rows = [...this.slots.values()]
      .filter((s) => s.seq > after)
      .sort((a, b) => a.seq - b.seq)
      .slice(0, limit);
    return {
      rows: rows.map((s) => s.row),
      cursor: rows.at(-1)?.seq ?? after,
    };
  }
}

// --- commands ---------------------------------------------------------------

/** The test rules' fixed choices in the example world. */
export const TEST_ACCOUNT = X.accounts.compteCourant;
export const TEST_LINE = X.lines.courses;
export const AUTOMATIC_LINE = X.lines.netflix;
export const AUTOMATIC_MONTHS = ["2026-12", "2027-01"] as MonthKey[];

type Rule = (
  state: LocalState,
  command: Command,
  ctx: CommandContext,
) => CommandOutcome<unknown>;

const notFound = {
  error: "not_found",
  message: ERROR_MESSAGES.not_found,
} as const;

/**
 * A few command rules as the store sees them (records in, writes out),
 * shaped like the real ones: an upsert with tags by name (`idFor("tag")`),
 * a soft delete, a restore, a month override (`idFor("lineOverride")`) and
 * the automatic entries (`idFor("transaction")`, zero clock).
 */
export const TEST_RULES: Partial<Record<Command["type"], Rule>> = {
  "transaction.upsert": (state, command, ctx) => {
    if (command.type !== "transaction.upsert") throw new Error("rule");
    const { id, body } = command;
    const writes: RecordWrite[] = [];
    const tagIds = body.tags.map((name) => {
      const tagId = idFor("tag", [name]);
      if (!state.get("tag", tagId)) {
        writes.push({
          kind: "tag",
          id: tagId,
          data: { id: tagId, createdAt: ctx.now, updatedAt: ctx.now, name },
        });
      }
      return tagId;
    });
    const before = state.record("transaction", id);
    const data: DataOf<"transaction"> = {
      id,
      createdAt: before?.data?.createdAt ?? ctx.now,
      updatedAt: ctx.now,
      type: body.type,
      amount: body.amount,
      date: body.date,
      countsFor: body.countsFor,
      accountId: body.accountId,
      potId: body.potId,
      toAccountId: body.toAccountId,
      toPotId: body.toPotId,
      lineId: body.lineId,
      description: body.description,
      name: body.name,
      emoji: body.emoji,
      paidFromPotId: body.paidFromPotId,
      tags: tagIds,
      beforePocket: false,
      source: before?.data?.source ?? "manual",
      occurrenceMonth: before?.data?.occurrenceMonth ?? null,
      deletedAt: null,
      clientOpId: body.clientOpId ?? null,
    };
    writes.push({ kind: "transaction", id, data });
    return { writes, result: data, notes: [] };
  },
  "transaction.delete": (state, command) => {
    if (command.type !== "transaction.delete") throw new Error("rule");
    if (!state.get("transaction", command.id)) return notFound;
    return {
      writes: [{ kind: "transaction", id: command.id, data: null }],
      result: { id: command.id },
      notes: [],
    };
  },
  "transaction.restore": (state, command, ctx) => {
    if (command.type !== "transaction.restore") throw new Error("rule");
    const r = state.record("transaction", command.id);
    if (!r?.data || r.deletedAt === null) return notFound;
    const data = { ...r.data, deletedAt: null, updatedAt: ctx.now };
    return {
      writes: [{ kind: "transaction", id: command.id, data }],
      result: data,
      notes: [],
    };
  },
  "lineOverride.put": (state, command, ctx) => {
    if (command.type !== "lineOverride.put") throw new Error("rule");
    const id = idFor("lineOverride", [command.lineId, command.month]);
    const before = state.get("lineOverride", id);
    const data = {
      id,
      createdAt: before?.createdAt ?? ctx.now,
      updatedAt: ctx.now,
      lineId: command.lineId,
      month: command.month,
      amount: command.body.amount,
    };
    return {
      writes: [{ kind: "lineOverride", id, data }],
      result: data,
      notes: [],
    };
  },
  "lineOverride.delete": (state, command) => {
    if (command.type !== "lineOverride.delete") throw new Error("rule");
    const id = idFor("lineOverride", [command.lineId, command.month]);
    if (!state.get("lineOverride", id)) return notFound;
    return {
      writes: [{ kind: "lineOverride", id, data: null }],
      result: null,
      notes: [],
    };
  },
  "automatic.materialize": (state, _command, ctx) => {
    const writes: RecordWrite[] = [];
    for (const month of AUTOMATIC_MONTHS) {
      const id = idFor("transaction", [AUTOMATIC_LINE, month]);
      if (state.record("transaction", id)) continue; // live or deleted
      writes.push({
        kind: "transaction",
        id,
        zeroClock: true,
        data: {
          id,
          createdAt: ctx.now,
          updatedAt: ctx.now,
          type: "expense",
          amount: 1349,
          date: `${month}-15` as IsoDate,
          countsFor: null,
          accountId: TEST_ACCOUNT,
          potId: null,
          toAccountId: null,
          toPotId: null,
          lineId: AUTOMATIC_LINE,
          description: null,
          name: null,
          emoji: null,
          paidFromPotId: null,
          tags: [],
          beforePocket: false,
          source: "automatic",
          occurrenceMonth: month,
          deletedAt: null,
          clientOpId: null,
        },
      });
    }
    return { writes, result: { written: writes.length }, notes: [] };
  },
};

type RunModule = {
  runCommand: (
    state: LocalState,
    command: never,
    ctx: CommandContext,
  ) => CommandOutcome<unknown>;
};

/** For `vi.mock("../commands/run")`: the test rules above, the real ones for every other command. */
export function withTestRules<M extends RunModule>(real: M): M {
  const runCommand = (
    state: LocalState,
    command: CommandInput,
    ctx: CommandContext,
  ): CommandOutcome<unknown> => {
    const parsed = commandSchema.safeParse(command);
    const rule = parsed.success ? TEST_RULES[parsed.data.type] : undefined;
    if (!parsed.success || !rule) {
      return real.runCommand(state, command as never, ctx);
    }
    return rule(state, parsed.data, ctx);
  };
  return { ...real, runCommand };
}

/** A transaction upsert in décembre on the test account and line. */
export function expense(
  id: Id,
  amount: number,
  extra: { date?: IsoDate; tags?: string[]; lineId?: Id | null } = {},
): Extract<CommandInput, { type: "transaction.upsert" }> {
  return {
    type: "transaction.upsert",
    id,
    body: {
      type: "expense",
      amount,
      date: extra.date ?? ("2026-12-12" as IsoDate),
      accountId: TEST_ACCOUNT,
      lineId: extra.lineId === undefined ? TEST_LINE : extra.lineId,
      tags: extra.tags ?? [],
    },
  };
}
