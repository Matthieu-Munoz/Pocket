// The operator's side of an older Pocket's key (security round, SD2): what
// each of its devices claims, and setting the one chosen. The server never
// takes a claim by itself: any signed-in device can make one.
//
// Runs under plain Node in scripts/confirm-key.ts: no `server-only`, no `@/`
// paths.
import { type Db, schema, sql } from "@pocket/db";
import type { Id } from "@pocket/shared";

const { devices, keyEnvelopes, pockets, syncRecords } = schema;

export type DeviceClaim = {
  id: Id;
  platform: string;
  /** Chosen by the device, shown quoted (`shownLabel`). */
  label: string;
  createdAt: Date;
  lastSeenAt: Date;
  state: "live" | "stopped" | "removed";
  /** The first 8 hex digits of the claimed key's verifier; null without a claim. */
  claim: string | null;
  /** The home it may take the budget back as: its key's start and first epoch. */
  home: { key: string | null; epoch: number } | null;
  /** The relay's rows this device wrote last. */
  rows: number;
};
export type PocketClaims = {
  id: Id;
  syncMode: string;
  /** The first 8 hex digits of the key on record. */
  key: string | null;
  /** The current recovery envelope: which device wrote it (null: not known), and when. */
  envelope: { writtenBy: Id | null; at: Date } | null;
  devices: DeviceClaim[];
};

const claimOf = (verifier: Uint8Array | null) =>
  verifier && Buffer.from(verifier).toString("hex").slice(0, 8);

/** A label as plain ASCII between quotes: nothing in it moves the cursor or reorders the line. */
export const shownLabel = (label: string): string =>
  JSON.stringify(label).replace(
    /[^\x20-\x7e\u00a1-\u00ac\u00ae-\u017f\u2019]/g,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

async function envelopeOf(db: Db | Tx, pocketId: Id, epoch: number) {
  const [row] = await db
    .select({ writtenBy: keyEnvelopes.writtenBy, at: keyEnvelopes.createdAt })
    .from(keyEnvelopes)
    .where(
      sql`${keyEnvelopes.pocketId} = ${pocketId} and ${keyEnvelopes.kind} = 'recovery' and ${keyEnvelopes.epoch} = ${epoch}`,
    );
  return row ?? null;
}

/** One Pocket's claims, or every Pocket's whose key isn't confirmed. */
export async function listClaims(
  db: Db,
  which: Id | "all-unconfirmed",
): Promise<PocketClaims[]> {
  const rows = await db
    .select()
    .from(pockets)
    .where(
      which === "all-unconfirmed"
        ? sql`${pockets.keyVerifier} is null`
        : sql`${pockets.id} = ${which}`,
    )
    .orderBy(pockets.createdAt, pockets.id);
  const out: PocketClaims[] = [];
  for (const pocket of rows) {
    const found = await db
      .select({
        device: devices,
        rows: sql<number>`(select count(*)::int from ${syncRecords} where ${syncRecords.pocketId} = ${pocket.id} and ${syncRecords.deviceId} = ${devices.id})`,
      })
      .from(devices)
      .where(sql`${devices.pocketId} = ${pocket.id}`)
      .orderBy(devices.createdAt, devices.id);
    out.push({
      id: pocket.id,
      key: claimOf(pocket.keyVerifier),
      envelope: await envelopeOf(db, pocket.id, pocket.keyEpoch),
      syncMode: pocket.syncMode,
      devices: found.map(({ device, rows }) => ({
        id: device.id,
        platform: device.platform,
        label: device.label,
        createdAt: device.createdAt,
        lastSeenAt: device.lastSeenAt,
        state: device.revokedAt
          ? "removed"
          : device.stoppedAt
            ? "stopped"
            : "live",
        claim: claimOf(device.keyVerifier),
        home:
          device.homeKeyEpoch === null
            ? null
            : {
                key: claimOf(device.homeKeyVerifier),
                epoch: device.homeKeyEpoch,
              },
        rows,
      })),
    });
  }
  return out;
}

/**
 * `set`: the claim becomes the key of a Pocket that has none. `replace`: it
 * takes the place of a wrong `set`. `way-back`: the Pocket stays as it is,
 * and the device may take its own budget back from the app.
 */
export const COMMANDS = ["set", "replace", "way-back"] as const;
export type Command = (typeof COMMANDS)[number];

export type Refusal =
  | "no such Pocket"
  | "already confirmed: use replace"
  | "not confirmed yet: use set"
  | "sync is off: use way-back"
  | "only an Android device can be the data home"
  | "that key is already the Pocket's"
  | "no such device in this Pocket"
  | "the device was removed"
  | "the device has claimed no key";

export type Choice =
  | {
      ok: true;
      claim: string;
      /** Why the operator types the claim again before it is set; null: nothing to confirm. */
      ask: string | null;
    }
  | { ok: false; reason: Refusal };

async function choose(
  db: Db | Tx,
  command: Command,
  pocketId: Id,
  deviceId: Id,
  lock: boolean,
) {
  const no = (reason: Refusal) => ({ ok: false as const, reason });
  const read = db
    .select()
    .from(pockets)
    .where(sql`${pockets.id} = ${pocketId}`);
  const [pocket] = await (lock ? read.for("update") : read);
  if (!pocket) return no("no such Pocket");
  if (command === "set" && pocket.keyVerifier) {
    return no("already confirmed: use replace");
  }
  if (command === "replace" && !pocket.keyVerifier) {
    return no("not confirmed yet: use set");
  }
  if (command === "replace" && pocket.syncMode !== "cloud") {
    return no("sync is off: use way-back");
  }
  const [device] = await db
    .select()
    .from(devices)
    .where(
      sql`${devices.id} = ${deviceId} and ${devices.pocketId} = ${pocketId}`,
    );
  if (!device) return no("no such device in this Pocket");
  if (device.revokedAt) return no("the device was removed");
  if (command === "way-back" && device.platform !== "android") {
    return no("only an Android device can be the data home");
  }
  const verifier = device.keyVerifier;
  const claim = claimOf(verifier);
  if (!verifier || !claim) return no("the device has claimed no key");
  const hex = Buffer.from(verifier).toString("hex");
  if (
    pocket.keyVerifier &&
    Buffer.from(pocket.keyVerifier).toString("hex") === hex
  ) {
    return no("that key is already the Pocket's");
  }
  const envelope = await envelopeOf(db, pocketId, pocket.keyEpoch);
  const [writer] = envelope?.writtenBy
    ? await db
        .select({ claim: devices.keyVerifier })
        .from(devices)
        .where(sql`${devices.id} = ${envelope.writtenBy}`)
    : [];
  const writersOwn =
    writer?.claim && Buffer.from(writer.claim).toString("hex") === hex;
  const ask = {
    set: writersOwn
      ? null
      : "This isn't the key claimed by the device that wrote the recovery envelope.",
    replace:
      "Only to correct a wrong set: this replaces the key on record, and devices with the old one are refused from then on.",
    "way-back":
      "This lets the device take its own budget back in place of the one the Pocket has now. Nothing changes until its owner chooses to keep that phone's data in the app; the present budget's server copy is then deleted.",
  }[command];
  return { ok: true as const, claim, ask, pocket, verifier };
}

/** What `command` would do, for the operator to confirm. */
export async function previewClaim(
  db: Db,
  command: Command,
  pocketId: Id,
  deviceId: Id,
): Promise<Choice> {
  const found = await choose(db, command, pocketId, deviceId, false);
  return found.ok
    ? { ok: true, claim: found.claim, ask: found.ask }
    : { ok: false, reason: found.reason };
}

/**
 * Runs `command` for the key `deviceId` claims. `typed` is the claim as the
 * operator typed it, needed when the preview asks. Checked again with the
 * Pocket locked: a claim that changed since the preview changes nothing.
 *
 * `replace` keeps the epoch while a server copy is stored, since its rows
 * and its envelope are of that epoch, else raises it, so two keys never
 * share a number. A rotation under way ends, and what it stored goes. A
 * stopped mark on the chosen device goes, and homes that had the replaced
 * key can't take the Pocket back.
 *
 * `way-back` records the claim as the device's home key, before every other
 * home's: the server then takes « Garder les données de cet appareil » from
 * it, with sync on or off, as from any former home (pocket.ts).
 */
export async function confirmClaim(
  db: Db,
  command: Command,
  pocketId: Id,
  deviceId: Id,
  expected: { claim: string; typed: string | null },
): Promise<
  { ok: true; claim: string } | { ok: false; reason: Refusal | "not confirmed" }
> {
  return db.transaction(async (tx) => {
    const found = await choose(tx, command, pocketId, deviceId, true);
    if (!found.ok) return found;
    const { claim, ask, pocket, verifier } = found;
    if (
      claim !== expected.claim ||
      (ask !== null && expected.typed?.trim().toLowerCase() !== claim)
    ) {
      return { ok: false, reason: "not confirmed" };
    }
    if (command === "way-back") {
      await tx.execute(
        sql`update devices set home_key_verifier = key_verifier, home_key_epoch =
            least(${pocket.keyEpoch}::int, (select min(home_key_epoch) from devices where pocket_id = ${pocketId})) - 1
          where id = ${deviceId}`,
      );
      return { ok: true, claim };
    }
    const set: Partial<typeof pockets.$inferInsert> = { keyVerifier: verifier };
    if (command === "replace") {
      const pending = pocket.pendingKeyEpoch;
      if (pending !== null) {
        await tx.execute(
          sql`delete from sync_records where pocket_id = ${pocketId} and epoch = ${pending}`,
        );
        await tx.execute(
          sql`delete from key_envelopes where pocket_id = ${pocketId} and epoch = ${pending}`,
        );
        await tx.execute(
          sql`delete from sync_parts where pocket_id = ${pocketId}`,
        );
      }
      const [held] = await tx.execute<{ any: boolean }>(
        sql`select exists (select 1 from sync_records where pocket_id = ${pocketId})
          or exists (select 1 from key_envelopes where pocket_id = ${pocketId}) as any`,
      );
      Object.assign(set, {
        pendingKeyEpoch: null,
        pendingKeyVerifier: null,
        pendingKeyDeviceId: null,
        ...(held?.any ? {} : { keyEpoch: pocket.keyEpoch + 1 }),
      });
      await tx.execute(
        sql`update devices set home_key_verifier = null, home_key_epoch = null
          where pocket_id = ${pocketId} and home_key_verifier = (select key_verifier from pockets where id = ${pocketId})`,
      );
      await tx.execute(
        sql`update devices set stopped_at = null where id = ${deviceId}`,
      );
    }
    await tx.update(pockets).set(set).where(sql`${pockets.id} = ${pocketId}`);
    return { ok: true, claim };
  });
}
