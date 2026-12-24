// The account state that outlives a restore (security round, SD9): what a
// dump would undo if it were only in the database. Suspensions, deletion
// requests and their cancellations, removed devices, key epochs, the data home
// and the copies that stopped are written to a file outside the database
// (`scripts/account-state.ts export`) and applied to a restored one before the
// purge and before web starts (`apply`).
//
// The file holds ids, dates, epochs, modes and key verifiers (a SHA-256 of a
// proof, §SD1): no address, no label, nothing of the budget.
//
// Runs under plain Node: no `server-only`, no `@/` path. Both ways read which
// tables and columns exist first: the export runs before a deploy's
// migration, and a restored dump may be older than the code.
import { type Db, sql } from "@pocket/db";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export type UserState = {
  id: string;
  suspendedAt: string | null;
  /** Null: none, or cancelled. */
  deletionRequestedAt: string | null;
};
export type PocketState = {
  id: string;
  keyEpoch: number;
  /** Hex; null in a Pocket without one. */
  keyVerifier: string | null;
  syncMode: "cloud" | "local";
  homeDeviceId: string | null;
};
export type DeviceState = {
  id: string;
  revokedAt: string | null;
  stoppedAt: string | null;
  /** Hex or null; absent when the database had no such column. */
  homeKeyVerifier?: string | null;
};
/** Every user, Pocket and device the database held at `exportedAt`. */
export type AccountState = {
  version: 1;
  /** The database's clock. */
  exportedAt: string;
  users: UserState[];
  pockets: PocketState[];
  devices: DeviceState[];
};

/** The columns of a table; empty when it doesn't exist. */
async function columnsOf(
  tx: Tx,
  table: string,
  schemaName = "public",
): Promise<Set<string>> {
  const rows = await tx.execute<{ name: string }>(
    sql`select column_name as name from information_schema.columns
      where table_schema = ${schemaName} and table_name = ${table}`,
  );
  return new Set(rows.map((r) => r.name));
}

/** A timestamptz as ISO text, microseconds kept. */
const iso = (column: string) => sql.raw(`to_json(${column}) #>> '{}'`);

/** The state as the database holds it, in one snapshot; null before accounts existed. */
export async function readAccountState(db: Db): Promise<AccountState | null> {
  return db.transaction((tx) => readState(tx), {
    isolationLevel: "repeatable read",
    accessMode: "read only",
  });
}

async function readState(tx: Tx): Promise<AccountState | null> {
  if ((await columnsOf(tx, "users")).size === 0) return null;
  const [clock] = await tx.execute<{ now: string }>(
    sql`select ${iso("now()")} as now`,
  );
  if (!clock) throw new Error("account-state: no clock");
  const suspensions = await columnsOf(tx, "suspensions", "admin");
  const pocketColumns = await columnsOf(tx, "pockets");
  const deviceColumns = await columnsOf(tx, "devices");
  const users = await tx.execute<UserState>(
    suspensions.size > 0
      ? sql`select u.id, ${iso("s.since")} as "suspendedAt",
          ${iso("u.deletion_requested_at")} as "deletionRequestedAt"
          from public.users u left join admin.suspensions s on s.user_id = u.id
          order by u.id`
      : sql`select u.id, null as "suspendedAt",
          ${iso("u.deletion_requested_at")} as "deletionRequestedAt"
          from public.users u order by u.id`,
  );
  const verifier = pocketColumns.has("key_verifier")
    ? sql`encode(key_verifier, 'hex')`
    : sql`null`;
  const pockets = await tx.execute<PocketState>(
    sql`select id, key_epoch as "keyEpoch", ${verifier} as "keyVerifier",
      sync_mode::text as "syncMode", home_device_id as "homeDeviceId"
      from public.pockets order by id`,
  );
  const homeVerifier = deviceColumns.has("home_key_verifier")
    ? sql`, encode(home_key_verifier, 'hex') as "homeKeyVerifier"`
    : sql``;
  const devices = await tx.execute<DeviceState>(
    sql`select id, ${iso("revoked_at")} as "revokedAt",
      ${iso("stopped_at")} as "stoppedAt"${homeVerifier}
      from public.devices order by id`,
  );
  return {
    version: 1,
    exportedAt: clock.now,
    users: [...users],
    pockets: [...pockets],
    devices: [...devices],
  };
}

// ---- the file ----

export function formatAccountState(state: AccountState): string {
  return `${JSON.stringify(state)}\n`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const HEX = /^[0-9a-f]{64}$/;
const isId = (v: unknown) => typeof v === "string" && UUID.test(v);
const isDate = (v: unknown) =>
  typeof v === "string" &&
  /^\d{4}-\d\d-\d\dT/.test(v) &&
  !Number.isNaN(Date.parse(v));
const orNull = (check: (v: unknown) => boolean) => (v: unknown) =>
  v === null || check(v);
const isHex = (v: unknown) => typeof v === "string" && HEX.test(v);

type Checks = Record<string, (v: unknown) => boolean>;
const USER: Checks = {
  id: isId,
  suspendedAt: orNull(isDate),
  deletionRequestedAt: orNull(isDate),
};
const POCKET: Checks = {
  id: isId,
  keyEpoch: (v) => Number.isInteger(v) && (v as number) >= 0,
  keyVerifier: orNull(isHex),
  syncMode: (v) => v === "cloud" || v === "local",
  homeDeviceId: orNull(isId),
};
const DEVICE: Checks = {
  id: isId,
  revokedAt: orNull(isDate),
  stoppedAt: orNull(isDate),
  homeKeyVerifier: (v) => v === undefined || orNull(isHex)(v),
};

function rowsOf(value: unknown, checks: Checks, what: string): void {
  if (!Array.isArray(value)) throw new Error(`Account state: no ${what}`);
  for (const [index, row] of value.entries()) {
    const record = (row ?? {}) as Record<string, unknown>;
    for (const [key, check] of Object.entries(checks)) {
      if (!check(record[key])) {
        throw new Error(
          `Account state: ${what}[${index}].${key} is unreadable`,
        );
      }
    }
  }
}

/** Reads `formatAccountState`'s text back. Throws on anything it wouldn't write. */
export function parseAccountState(text: string): AccountState {
  const state = JSON.parse(text) as AccountState;
  if (state?.version !== 1 || !isDate(state.exportedAt)) {
    throw new Error("Account state: not a version 1 file");
  }
  rowsOf(state.users, USER, "users");
  rowsOf(state.pockets, POCKET, "pockets");
  rowsOf(state.devices, DEVICE, "devices");
  return state;
}

// ---- a database older than the file ----

/**
 * What `next` has lost since `previous`, in counts: an epoch only grows, a
 * removed device stays removed, and a user leaves only through the purge,
 * which journals them (`purged`). Anything here means the database was put
 * back to an earlier state and `apply` hasn't run: exporting it would lose the
 * newer state.
 */
export function losses(
  previous: AccountState,
  next: AccountState,
  purged: ReadonlySet<string>,
): { users: number; epochs: number; devices: number } {
  const users = new Set(next.users.map((u) => u.id));
  const pockets = new Map(next.pockets.map((p) => [p.id, p]));
  const devices = new Map(next.devices.map((d) => [d.id, d]));
  return {
    users: previous.users.filter((u) => !users.has(u.id) && !purged.has(u.id))
      .length,
    epochs: previous.pockets.filter(
      (p) => (pockets.get(p.id)?.keyEpoch ?? p.keyEpoch) < p.keyEpoch,
    ).length,
    devices: previous.devices.filter(
      (d) => d.revokedAt !== null && devices.get(d.id)?.revokedAt === null,
    ).length,
  };
}

/**
 * `state`, with what it doesn't list taken from `earlier` files (the newest
 * first). A restore loses the accounts and devices made after its dump, and
 * the file written after it no longer lists them; another dump may.
 */
export function withEarlier(
  state: AccountState,
  earlier: readonly AccountState[],
): AccountState {
  const merge = <T extends { id: string }>(lists: T[][]): T[] => {
    const byId = new Map<string, T>();
    for (const row of lists.flat()) {
      if (!byId.has(row.id)) byId.set(row.id, row);
    }
    return [...byId.values()];
  };
  const all = [state, ...earlier];
  return {
    ...state,
    users: merge(all.map((s) => s.users)),
    pockets: merge(all.map((s) => s.pockets)),
    devices: merge(all.map((s) => s.devices)),
  };
}

/** The purged users' ids the database knows (`deletion_journal`). */
export async function readPurgedIds(db: Db): Promise<Set<string>> {
  const rows = await db.execute<{ id: string }>(
    sql`select user_id as id from public.deletion_journal`,
  );
  return new Set(rows.map((r) => r.id));
}

// ---- after a restore ----

export type ApplyCounts = {
  sessions: number;
  requestsRestored: number;
  requestsCancelled: number;
  suspended: number;
  devicesRemoved: number;
  copiesStopped: number;
  /** Pockets moved to a later epoch: a device with that key sends the budget again. */
  epochsRaised: number;
  /** Pockets whose sync went off again, the server copy deleted. */
  syncTurnedOff: number;
  /** Of those, the ones whose home isn't in the dump: the phone becomes it again. */
  homesMissing: number;
  /** Suspensions of the dump the file doesn't have: lifted since, for the operator to check. */
  suspensionsToCheck: number;
};

/** A verifier (hex) as bytea, null kept. */
const bytea = (hex: string | null) =>
  hex === null ? sql`null::bytea` : sql`decode(${hex}, 'hex')`;

/**
 * Applies `state` to a restored database, in one transaction. It only moves
 * forward: what the database already has beyond the file stays. Run twice, the
 * second changes nothing. Every session goes: each device signs in again.
 */
export async function applyAccountState(
  db: Db,
  state: AccountState,
): Promise<ApplyCounts> {
  return db.transaction(async (tx) => {
    const counts: ApplyCounts = {
      sessions: 0,
      requestsRestored: 0,
      requestsCancelled: 0,
      suspended: 0,
      devicesRemoved: 0,
      copiesStopped: 0,
      epochsRaised: 0,
      syncTurnedOff: 0,
      homesMissing: 0,
      suspensionsToCheck: 0,
    };
    const has = async (table: string, schemaName?: string) =>
      (await columnsOf(tx, table, schemaName)).size > 0;
    const affected = async (query: ReturnType<typeof sql>) =>
      (await tx.execute(query)).count;

    for (const table of ["sessions", "challenges", "enrollment"]) {
      if (await has(table, "admin")) {
        await tx.execute(sql.raw(`delete from admin.${table}`));
      }
    }
    // A dump from before accounts: no session, and nothing below either.
    if (!(await has("sessions"))) return counts;
    counts.sessions = await affected(sql`delete from public.sessions`);
    await tx.execute(sql`delete from public.pairings`);

    // Deletion requests, and their cancellations. A row written after the
    // file (the dump is the later one, for this user) keeps its own.
    const users = JSON.stringify(state.users);
    const listed = sql`jsonb_to_recordset(${users}::text::jsonb) as j(id uuid, "suspendedAt" timestamptz, "deletionRequestedAt" timestamptz)`;
    const older = sql`u.updated_at <= ${state.exportedAt}::text::timestamptz`;
    counts.requestsRestored = await affected(
      sql`update public.users u set deletion_requested_at = j."deletionRequestedAt"
        from ${listed} where j.id = u.id and ${older}
        and j."deletionRequestedAt" is not null
        and u.deletion_requested_at is distinct from j."deletionRequestedAt"`,
    );
    counts.requestsCancelled = await affected(
      sql`update public.users u set deletion_requested_at = null
        from ${listed} where j.id = u.id and ${older}
        and j."deletionRequestedAt" is null
        and u.deletion_requested_at is not null`,
    );

    if (await has("suspensions", "admin")) {
      counts.suspended = await affected(
        sql`insert into admin.suspensions(user_id, since)
          select u.id, j."suspendedAt" from ${listed}
          join public.users u on u.id = j.id
          where j."suspendedAt" is not null
          on conflict (user_id) do nothing`,
      );
      const [extra] = await tx.execute<{ n: number }>(
        sql`select count(*)::int as n from admin.suspensions s
          join ${listed} on j.id = s.user_id where j."suspendedAt" is null`,
      );
      counts.suspensionsToCheck = extra?.n ?? 0;
    }

    await applyDevices(tx, state.devices, counts);
    await applyPockets(tx, state.pockets, counts);
    return counts;
  });
}

async function applyDevices(
  tx: Tx,
  states: DeviceState[],
  counts: ApplyCounts,
): Promise<void> {
  const deviceColumns = await columnsOf(tx, "devices");
  const parts = await columnsOf(tx, "sync_parts");
  const pocketColumns = await columnsOf(tx, "pockets");
  const listed = sql`jsonb_to_recordset(${JSON.stringify(states)}::text::jsonb) as j(id uuid, "revokedAt" timestamptz, "stoppedAt" timestamptz, "homeKeyVerifier" text)`;

  counts.devicesRemoved = (
    await tx.execute(
      sql`update public.devices d set revoked_at = j."revokedAt" from ${listed}
        where j.id = d.id and j."revokedAt" is not null and d.revoked_at is null`,
    )
  ).count;
  if (parts.size > 0) {
    await tx.execute(
      sql`delete from public.sync_parts p using public.devices d
        where d.id = p.device_id and d.revoked_at is not null`,
    );
  }
  // A rotation ends with the device that began it (SD3).
  if (pocketColumns.has("pending_key_device_id")) {
    const ended = await tx.execute<{ id: string; epoch: number }>(
      sql`update public.pockets p set pending_key_epoch = null,
        pending_key_verifier = null, pending_key_device_id = null
        from public.devices d
        where d.id = p.pending_key_device_id and d.revoked_at is not null
        returning p.id, p.key_epoch as epoch`,
    );
    for (const { id, epoch } of ended) {
      await deleteEpochs(tx, id, sql`epoch > ${epoch}`);
    }
  }
  if (deviceColumns.has("stopped_at")) {
    counts.copiesStopped = (
      await tx.execute(
        sql`update public.devices d set stopped_at = j."stoppedAt" from ${listed}
          where j.id = d.id and j."stoppedAt" is not null and d.stopped_at is null`,
      )
    ).count;
  }
  const known = states.filter((d) => d.homeKeyVerifier !== undefined);
  if (deviceColumns.has("home_key_verifier") && known.length > 0) {
    await tx.execute(
      sql`update public.devices d
        set home_key_verifier = decode(j."homeKeyVerifier", 'hex')
        from jsonb_to_recordset(${JSON.stringify(known)}::text::jsonb) as j(id uuid, "homeKeyVerifier" text)
        where j.id = d.id
        and encode(d.home_key_verifier, 'hex') is distinct from j."homeKeyVerifier"`,
    );
  }
}

/** Deletes a Pocket's records and envelopes of the epochs `which` names. */
async function deleteEpochs(
  tx: Tx,
  pocketId: string,
  which: ReturnType<typeof sql>,
): Promise<void> {
  await tx.execute(
    sql`delete from public.sync_records where pocket_id = ${pocketId} and ${which}`,
  );
  await tx.execute(
    sql`delete from public.key_envelopes where pocket_id = ${pocketId} and ${which}`,
  );
}

type PocketRow = {
  id: string;
  epoch: number;
  verifier: string | null;
  pending: number | null;
  pendingVerifier: string | null;
  mode: "cloud" | "local";
  home: string | null;
};

async function applyPockets(
  tx: Tx,
  states: PocketState[],
  counts: ApplyCounts,
): Promise<void> {
  const columns = await columnsOf(tx, "pockets");
  const proofs = columns.has("key_verifier");
  const parts = (await columnsOf(tx, "sync_parts")).size > 0;
  const receipts = (await columnsOf(tx, "devices")).has("pull_receipt");
  const rows = await tx.execute<PocketRow>(
    sql`select id, key_epoch as epoch, pending_key_epoch as pending,
      ${proofs ? sql`encode(key_verifier, 'hex')` : sql`null`} as verifier,
      ${proofs ? sql`encode(pending_key_verifier, 'hex')` : sql`null`} as "pendingVerifier",
      sync_mode::text as mode, home_device_id as home
      from public.pockets for update`,
  );
  const held = new Map(rows.map((r) => [r.id, r]));
  for (const wanted of states) {
    const pocket = held.get(wanted.id);
    if (!pocket) continue;
    const sameEpochOtherKey =
      wanted.keyEpoch === pocket.epoch &&
      wanted.keyVerifier !== null &&
      pocket.verifier !== null &&
      wanted.keyVerifier !== pocket.verifier;
    if (wanted.keyEpoch > pocket.epoch || (proofs && sameEpochOtherKey)) {
      await raiseEpoch(tx, pocket, wanted, { proofs, parts, receipts });
      counts.epochsRaised++;
    } else if (
      proofs &&
      wanted.keyEpoch === pocket.epoch &&
      pocket.verifier === null &&
      wanted.keyVerifier !== null
    ) {
      await tx.execute(
        sql`update public.pockets set key_verifier = ${bytea(wanted.keyVerifier)}
          where id = ${pocket.id}`,
      );
    }
    if (
      wanted.syncMode === "local" &&
      (pocket.mode !== "local" || pocket.home !== wanted.homeDeviceId)
    ) {
      if (!(await turnSyncOff(tx, pocket, wanted, { proofs, parts }))) {
        counts.homesMissing++;
      }
      counts.syncTurnedOff++;
    }
  }
}

/**
 * The file's epoch and key verifier become the Pocket's; everything sealed
 * under another key goes. The next key's rows stay only when the dump was
 * taken during the very rotation that made it current. Each device pulls from
 * the start and a device holding the key sends what the server lacks.
 */
async function raiseEpoch(
  tx: Tx,
  pocket: PocketRow,
  wanted: PocketState,
  has: { proofs: boolean; parts: boolean; receipts: boolean },
): Promise<void> {
  const pendingIsNext =
    pocket.pending === wanted.keyEpoch &&
    pocket.pendingVerifier !== null &&
    pocket.pendingVerifier === wanted.keyVerifier;
  await tx.execute(
    has.proofs
      ? sql`update public.pockets set key_epoch = ${wanted.keyEpoch},
          key_verifier = ${bytea(wanted.keyVerifier)}, pending_key_epoch = null,
          pending_key_verifier = null, pending_key_device_id = null
          where id = ${pocket.id}`
      : sql`update public.pockets set key_epoch = ${wanted.keyEpoch},
          pending_key_epoch = null where id = ${pocket.id}`,
  );
  await deleteEpochs(
    tx,
    pocket.id,
    pendingIsNext ? sql`epoch <> ${wanted.keyEpoch}` : sql`true`,
  );
  if (has.parts) {
    await tx.execute(
      sql`delete from public.sync_parts where pocket_id = ${pocket.id}`,
    );
  }
  if (has.receipts) {
    await tx.execute(
      sql`update public.devices set pull_receipt = null, pulled_seq = 0
        where pocket_id = ${pocket.id}`,
    );
  }
}

/**
 * Sync off again, with the file's home: the server copy goes (as
 * `setSyncMode`). Answers false when the dump doesn't have that device, or it
 * was removed: the Pocket then has no home until a phone becomes it.
 */
async function turnSyncOff(
  tx: Tx,
  pocket: PocketRow,
  wanted: PocketState,
  has: { proofs: boolean; parts: boolean },
): Promise<boolean> {
  const [home] =
    wanted.homeDeviceId === null
      ? []
      : await tx.execute<{ id: string }>(
          sql`select id from public.devices where id = ${wanted.homeDeviceId}
            and pocket_id = ${pocket.id} and revoked_at is null`,
        );
  const pending = has.proofs
    ? sql`, pending_key_verifier = null, pending_key_device_id = null`
    : sql``;
  await tx.execute(
    sql`update public.pockets set sync_mode = 'local',
      home_device_id = ${home?.id ?? null}::uuid, pending_key_epoch = null${pending},
      last_seq = greatest(last_seq, 1) where id = ${pocket.id}`,
  );
  if (home) {
    await tx.execute(
      sql`update public.devices set stopped_at = null where id = ${home.id}`,
    );
  }
  await deleteEpochs(tx, pocket.id, sql`true`);
  if (has.parts) {
    await tx.execute(
      sql`delete from public.sync_parts where pocket_id = ${pocket.id}`,
    );
  }
  return home !== undefined;
}
