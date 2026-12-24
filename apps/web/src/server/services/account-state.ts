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
//
// Each export gives the file and the database the same new mark (`Mark`). The
// database keeps it in the comment of its `users` table, which a dump carries:
// a restored database has an earlier mark, or none, and other table numbers.
// Only the database the file was written from exports over it or is purged.
import { randomUUID } from "node:crypto";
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
  /** Hex; null in a Pocket without one; absent when the database had no such column. */
  keyVerifier?: string | null;
  syncMode: "cloud" | "local";
  homeDeviceId: string | null;
};
export type DeviceState = {
  id: string;
  revokedAt: string | null;
  stoppedAt: string | null;
  /** Hex or null; absent when the database had no such column. */
  homeKeyVerifier?: string | null;
  /**
   * The home's epoch, any integer; absent as `homeKeyVerifier`. The two are a
   * pair: an epoch with a null verifier is a home that hasn't shown its key
   * yet, both null one whose way back ended.
   */
  homeKeyEpoch?: number | null;
};
/** What ties the file to the database it was written from. */
export type Mark = {
  /** Only goes up, from one export to the next. */
  count: number;
  id: string;
};
/** The columns a database may not have yet, or no longer (a rollback). */
type LaterField = "keyVerifier" | "homeKeyVerifier" | "homeKeyEpoch";
/** Every user, Pocket and device the database held at `exportedAt`. */
export type AccountState = {
  version: 1;
  /** The database's clock. */
  exportedAt: string;
  /** Null in a database never exported. */
  mark: Mark | null;
  /** The cluster, the database and its tables, by number: a restore makes new ones. */
  source: string;
  /** Written by `apply`: the database it moved forward, not exported since. */
  applied?: true;
  /** Read from an earlier file, the database having no such column (`carryOver`). */
  carried?: LaterField[];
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

const MARK = /^account state (\d+) ([0-9a-f-]{36})$/;

/** `readAccountState` inside a transaction. */
export async function readState(tx: Tx): Promise<AccountState | null> {
  if ((await columnsOf(tx, "users")).size === 0) return null;
  const [clock] = await tx.execute<{
    now: string;
    source: string;
    comment: string | null;
  }>(
    sql`select ${iso("now()")} as now,
      concat_ws('/', (select system_identifier from pg_control_system()),
        (select oid from pg_database where datname = current_database()),
        'public.users'::regclass::oid, 'public.pockets'::regclass::oid,
        'public.devices'::regclass::oid) as source,
      obj_description('public.users'::regclass, 'pg_class') as comment`,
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
    ? sql`, encode(key_verifier, 'hex') as "keyVerifier"`
    : sql``;
  const pockets = await tx.execute<PocketState>(
    sql`select id, key_epoch as "keyEpoch", sync_mode::text as "syncMode", home_device_id as "homeDeviceId"${verifier}
      from public.pockets order by id`,
  );
  const homeVerifier = deviceColumns.has("home_key_verifier")
    ? sql`, encode(home_key_verifier, 'hex') as "homeKeyVerifier"`
    : sql``;
  const homeEpoch = deviceColumns.has("home_key_epoch")
    ? sql`, home_key_epoch as "homeKeyEpoch"`
    : sql``;
  const devices = await tx.execute<DeviceState>(
    sql`select id, ${iso("revoked_at")} as "revokedAt",
      ${iso("stopped_at")} as "stoppedAt"${homeVerifier}${homeEpoch}
      from public.devices order by id`,
  );
  const [, count, id] = MARK.exec(clock.comment ?? "") ?? [];
  return {
    version: 1,
    exportedAt: clock.now,
    mark: count && id ? { count: Number(count), id } : null,
    source: clock.source,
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

const isCount = (v: unknown) => Number.isSafeInteger(v) && (v as number) >= 0;
const orAbsent = (check: (v: unknown) => boolean) => (v: unknown) =>
  v === undefined || check(v);

type Checks = Record<string, (v: unknown) => boolean>;
const USER: Checks = {
  id: isId,
  suspendedAt: orNull(isDate),
  deletionRequestedAt: orNull(isDate),
};
const POCKET: Checks = {
  id: isId,
  keyEpoch: isCount,
  keyVerifier: orAbsent(orNull(isHex)),
  syncMode: (v) => v === "cloud" || v === "local",
  homeDeviceId: orNull(isId),
};
const DEVICE: Checks = {
  id: isId,
  revokedAt: orNull(isDate),
  stoppedAt: orNull(isDate),
  homeKeyVerifier: orAbsent(orNull(isHex)),
  homeKeyEpoch: orAbsent(orNull(Number.isSafeInteger)),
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
  if (
    !isCount(state.mark?.count) ||
    !isId(state.mark?.id) ||
    typeof state.source !== "string"
  ) {
    throw new Error("Account state: no mark");
  }
  rowsOf(state.users, USER, "users");
  rowsOf(state.pockets, POCKET, "pockets");
  rowsOf(state.devices, DEVICE, "devices");
  return state;
}

// ---- the file and its database ----

/** Whether `held` is the database `file` was written from, not put back since. */
export function isSource(file: AccountState, held: AccountState): boolean {
  return (
    file.mark !== null &&
    held.mark !== null &&
    file.mark.id === held.mark.id &&
    file.mark.count === held.mark.count &&
    file.source === held.source
  );
}

/**
 * Why `held` is neither exported over `file` nor purged, and what to do; null
 * when it is the database that file was written from.
 */
export async function mismatch(
  db: Db,
  file: AccountState,
  held: AccountState,
  purged: ReadonlySet<string>,
): Promise<string | null> {
  const { requests, ...lost } = losses(file, held, purged);
  const kept = Object.values(lost).every((n) => n === 0);
  if (isSource(file, held) && kept) {
    if (requests === 0) return null;
    const list = lateRequests(file, held)
      .map((u) => `${u.id} ${u.deletionRequestedAt}`)
      .join(", ");
    return `it lacks ${requests} deletion request(s) dated before it: ${list}. Check each one with its account; when they are right, run account-state.sh export --replace.`;
  }
  // Moved forward by `apply`, not yet under the live name.
  const [, oid = ""] = file.source.split("/");
  const [waiting] =
    file.applied && !isSource(file, held)
      ? await db.execute<{ name: string }>(
          sql`select datname as name from pg_database
            where oid::text = ${oid} and datname <> current_database()`,
        )
      : [];
  if (waiting) {
    return `${waiting.name} is the restored database, ready and waiting to take this one's name: swap the names (deploy/README.md, section 5), don't drop it.`;
  }
  return `the database is not the one it was written from (${JSON.stringify({ requests, ...lost })}). After a restore, run account-state.sh begin-restore, then apply (deploy/README.md, section 5).`;
}

/** The next export's mark: above every one given before, whatever is lost. */
export function nextMark(...before: (AccountState | null)[]): Mark {
  const counts = before.map((s) => (s?.mark?.count ?? 0) + 1);
  return { count: Math.max(Date.now(), ...counts), id: randomUUID() };
}

/** Gives the database `mark`. The caller has the file's next text on disk first. */
export async function writeMark(tx: Tx, mark: Mark): Promise<void> {
  const text = `account state ${mark.count} ${mark.id}`;
  if (!MARK.test(text)) throw new Error("account-state: bad mark");
  await tx.execute(sql.raw(`comment on table public.users is '${text}'`));
}

/**
 * The verifiers `state`'s database has no column for (put back to a dump from
 * before them), as `previous` had them: the file keeps them until the
 * migration makes the columns again (`fillCarried`). A Pocket's stays only at
 * the same epoch and mode: the older code doesn't say when its key changes.
 */
export function carryOver(previous: AccountState, state: AccountState): void {
  const carried = new Set(state.carried);
  const pockets = new Map(previous.pockets.map((p) => [p.id, p]));
  for (const p of state.pockets) {
    const before = pockets.get(p.id);
    if (p.keyVerifier !== undefined) continue;
    if (
      before?.keyVerifier &&
      before.keyEpoch === p.keyEpoch &&
      before.syncMode === p.syncMode
    ) {
      p.keyVerifier = before.keyVerifier;
      carried.add("keyVerifier");
    }
  }
  const devices = new Map(previous.devices.map((d) => [d.id, d]));
  for (const d of state.devices) {
    const before = devices.get(d.id);
    if (!before) continue;
    if (
      d.homeKeyVerifier === undefined &&
      before.homeKeyVerifier !== undefined
    ) {
      d.homeKeyVerifier = before.homeKeyVerifier;
      carried.add("homeKeyVerifier");
    }
    if (
      d.homeKeyEpoch === undefined &&
      before.homeKeyEpoch !== undefined &&
      d.homeKeyVerifier === before.homeKeyVerifier
    ) {
      d.homeKeyEpoch = before.homeKeyEpoch;
      carried.add("homeKeyEpoch");
    }
  }
  if (carried.size > 0) state.carried = [...carried];
}

/**
 * With no readable `previous`, an empty verifier may be one a rollback lost:
 * left out of the file, so that no restore takes it for a cleared one.
 */
export function leaveOutUnknown(state: AccountState): void {
  for (const d of state.devices) {
    if (d.homeKeyVerifier !== null || typeof d.homeKeyEpoch === "number") {
      continue;
    }
    delete d.homeKeyVerifier;
    delete d.homeKeyEpoch;
  }
}

/**
 * Puts what `previous` carried into the columns made again since, where they
 * are still empty; `state` (read in the same transaction) follows.
 */
export async function fillCarried(
  tx: Tx,
  previous: AccountState,
  state: AccountState,
): Promise<void> {
  const carried = new Set(previous.carried);
  if (carried.size === 0) return;
  const pockets = new Map(previous.pockets.map((p) => [p.id, p]));
  for (const p of state.pockets) {
    const before = pockets.get(p.id);
    if (
      carried.has("keyVerifier") &&
      p.keyVerifier === null &&
      before?.keyVerifier &&
      before.keyEpoch === p.keyEpoch &&
      before.syncMode === p.syncMode
    ) {
      await tx.execute(
        sql`update public.pockets set key_verifier = ${bytea(before.keyVerifier)}
          where id = ${p.id}`,
      );
      p.keyVerifier = before.keyVerifier;
    }
  }
  const devices = new Map(previous.devices.map((d) => [d.id, d]));
  for (const d of state.devices) {
    const before = devices.get(d.id);
    if (!before) continue;
    if (
      carried.has("homeKeyVerifier") &&
      before.homeKeyVerifier &&
      d.homeKeyVerifier === null &&
      typeof d.homeKeyEpoch !== "number"
    ) {
      await tx.execute(
        sql`update public.devices
          set home_key_verifier = ${bytea(before.homeKeyVerifier)}
          where id = ${d.id}`,
      );
      d.homeKeyVerifier = before.homeKeyVerifier;
    }
    if (
      carried.has("homeKeyEpoch") &&
      d.homeKeyEpoch === null &&
      typeof before.homeKeyEpoch === "number" &&
      d.homeKeyVerifier === before.homeKeyVerifier
    ) {
      await tx.execute(
        sql`update public.devices set home_key_epoch = ${before.homeKeyEpoch}
          where id = ${d.id}`,
      );
      d.homeKeyEpoch = before.homeKeyEpoch;
    }
  }
}

export type Losses = {
  users: number;
  epochs: number;
  devices: number;
  /** Deletion requests the file should have had: dated well before it. */
  requests: number;
};

/**
 * A request is dated when its transaction starts: one made while an export
 * runs can be a moment older than the file that lacks it. An hour is far more
 * than that, and far less than the 30 days after which a request counts.
 */
const REQUEST_MARGIN_MS = 60 * 60 * 1000;

/** The users of `next` whose request `previous` should have had. */
function lateRequests(previous: AccountState, next: AccountState): UserState[] {
  const known = new Map(
    previous.users.map((u) => [u.id, u.deletionRequestedAt]),
  );
  const newest = Date.parse(previous.exportedAt) - REQUEST_MARGIN_MS;
  return next.users.filter(
    ({ id, deletionRequestedAt: at }) =>
      at !== null && at !== known.get(id) && Date.parse(at) < newest,
  );
}

/**
 * What `next` has lost since `previous`, in counts: an epoch only grows, a
 * removed device stays removed, and a user leaves only through the purge,
 * which journals them (`purged`). Beside `isSource`, for rows put back without
 * their tables: anything here also stops the export.
 */
export function losses(
  previous: AccountState,
  next: AccountState,
  purged: ReadonlySet<string>,
): Losses {
  const users = new Set(next.users.map((u) => u.id));
  const pockets = new Map(next.pockets.map((p) => [p.id, p]));
  const devices = new Map(next.devices.map((d) => [d.id, d]));
  return {
    requests: lateRequests(previous, next).length,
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
 * `files` (the newest first), each with only what no newer one lists. A
 * restore loses the accounts and devices made after its dump, and the file
 * written after it no longer lists them; another dump may. Each part keeps its
 * own file's date and mark, which `applyAccountState` compares.
 */
export function newestOfEach(files: readonly AccountState[]): AccountState[] {
  const seen = new Set<string>();
  const unseen = <T extends { id: string }>(kind: string, rows: T[]): T[] =>
    rows.filter(({ id }) => {
      const key = `${kind} ${id}`;
      return !seen.has(key) && seen.add(key);
    });
  return files.map((f) => ({
    ...f,
    users: unseen("user", f.users),
    pockets: unseen("pocket", f.pockets),
    devices: unseen("device", f.devices),
  }));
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
  /** Pockets whose sync is on again: their devices send the budget again. */
  syncTurnedOn: number;
  /** Pockets with sync off whose home isn't in the dump, or was removed: a phone becomes it again. */
  homesMissing: number;
  /** Suspensions of the dump the file doesn't have: lifted since, for the operator to check. */
  suspensionsToCheck: number;
};

/** A verifier (hex) as bytea, null kept. */
const bytea = (hex: string | null) =>
  hex === null ? sql`null::bytea` : sql`decode(${hex}, 'hex')`;

/**
 * Applies files (`newestOfEach`) to a restored database, in one transaction
 * with what `then` does. It only moves forward: a file's requests,
 * suspensions, stopped copies and modes count when the dump is the older of
 * the two by its mark, and what the database has beyond them stays. Removed
 * devices and higher epochs always count. Run twice, the second changes
 * nothing. Every session goes: each device signs in again.
 */
export async function applyAccountState(
  db: Db,
  files: readonly AccountState[],
  then: (tx: Tx) => Promise<void> = async () => {},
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
      syncTurnedOn: 0,
      homesMissing: 0,
      suspensionsToCheck: 0,
    };
    for (const table of ["sessions", "challenges", "enrollment"]) {
      if ((await columnsOf(tx, table, "admin")).size > 0) {
        await tx.execute(sql.raw(`delete from admin.${table}`));
      }
    }
    const held = await readState(tx);
    // A dump from before accounts: no session, and nothing below either.
    if (!held) return counts;
    counts.sessions = (
      await tx.execute(sql`delete from public.sessions`)
    ).count;
    await tx.execute(sql`delete from public.pairings`);
    for (const file of files) {
      const older =
        !held.mark || !file.mark || held.mark.count < file.mark.count;
      if (older) await applyUsers(tx, file, counts);
      await applyDevices(tx, file.devices, older, counts);
      await applyPockets(tx, file.pockets, older, counts);
    }
    // A home that was removed keeps nothing.
    counts.homesMissing += (
      await tx.execute(
        sql`update public.pockets p set home_device_id = null
          from public.devices d where d.id = p.home_device_id
          and p.sync_mode = 'local' and d.revoked_at is not null`,
      )
    ).count;
    await then(tx);
    return counts;
  });
}

/** Deletion requests, their cancellations, and suspensions. */
async function applyUsers(
  tx: Tx,
  file: AccountState,
  counts: ApplyCounts,
): Promise<void> {
  const users = JSON.stringify(file.users);
  const listed = sql`jsonb_to_recordset(${users}::text::jsonb) as j(id uuid, "suspendedAt" timestamptz, "deletionRequestedAt" timestamptz)`;
  // A row written after the file (by hand, since the restore) keeps its own.
  const older = sql`u.updated_at <= ${file.exportedAt}::text::timestamptz`;
  counts.requestsRestored += (
    await tx.execute(
      sql`update public.users u set deletion_requested_at = j."deletionRequestedAt"
        from ${listed} where j.id = u.id and ${older}
        and j."deletionRequestedAt" is not null
        and u.deletion_requested_at is distinct from j."deletionRequestedAt"`,
    )
  ).count;
  counts.requestsCancelled += (
    await tx.execute(
      sql`update public.users u set deletion_requested_at = null
        from ${listed} where j.id = u.id and ${older}
        and j."deletionRequestedAt" is null
        and u.deletion_requested_at is not null`,
    )
  ).count;
  if ((await columnsOf(tx, "suspensions", "admin")).size === 0) return;
  counts.suspended += (
    await tx.execute(
      sql`insert into admin.suspensions(user_id, since)
        select u.id, j."suspendedAt" from ${listed}
        join public.users u on u.id = j.id
        where j."suspendedAt" is not null
        on conflict (user_id) do nothing`,
    )
  ).count;
  const [extra] = await tx.execute<{ n: number }>(
    sql`select count(*)::int as n from admin.suspensions s
      join ${listed} on j.id = s.user_id where j."suspendedAt" is null`,
  );
  counts.suspensionsToCheck += extra?.n ?? 0;
}

async function applyDevices(
  tx: Tx,
  states: DeviceState[],
  older: boolean,
  counts: ApplyCounts,
): Promise<void> {
  const deviceColumns = await columnsOf(tx, "devices");
  const parts = await columnsOf(tx, "sync_parts");
  const pocketColumns = await columnsOf(tx, "pockets");
  const listed = sql`jsonb_to_recordset(${JSON.stringify(states)}::text::jsonb) as j(id uuid, "revokedAt" timestamptz, "stoppedAt" timestamptz)`;

  counts.devicesRemoved += (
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
  if (!older) return;
  if (deviceColumns.has("stopped_at")) {
    // Both ways: a copy may have started again since the dump (SD5).
    const stopped = await tx.execute<{ stopped: boolean }>(
      sql`update public.devices d set stopped_at = j."stoppedAt" from ${listed}
        where j.id = d.id and (j."stoppedAt" is null) <> (d.stopped_at is null)
        returning d.stopped_at is not null as stopped`,
    );
    counts.copiesStopped += stopped.filter((r) => r.stopped).length;
  }
  if (!deviceColumns.has("home_key_verifier")) return;
  // The pair as in the file, cleared ones included. Picked here: SQL would
  // read an absent property, which says nothing, as a null too.
  const pairs = states.flatMap((d) =>
    d.homeKeyVerifier === undefined
      ? []
      : [
          {
            id: d.id,
            verifier: d.homeKeyVerifier,
            epoch: d.homeKeyEpoch ?? null,
            // No epoch column at the export: the same key keeps the one it has.
            keep: d.homeKeyEpoch === undefined && d.homeKeyVerifier !== null,
          },
        ],
  );
  const epoch = deviceColumns.has("home_key_epoch")
    ? sql`, home_key_epoch = case
        when j.keep and encode(d.home_key_verifier, 'hex') = j.verifier then d.home_key_epoch
        else j.epoch
      end`
    : sql``;
  await tx.execute(
    sql`update public.devices d
      set home_key_verifier = decode(j.verifier, 'hex')${epoch}
      from jsonb_to_recordset(${JSON.stringify(pairs)}::text::jsonb) as j(id uuid, verifier text, epoch int, keep boolean)
      where j.id = d.id`,
  );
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
  older: boolean,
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
      older &&
      wanted.keyEpoch === pocket.epoch &&
      typeof wanted.keyVerifier === "string" &&
      pocket.verifier !== null &&
      wanted.keyVerifier !== pocket.verifier;
    if (wanted.keyEpoch > pocket.epoch || (proofs && sameEpochOtherKey)) {
      await raiseEpoch(tx, pocket, wanted, { proofs, parts, receipts });
      counts.epochsRaised++;
    } else if (
      proofs &&
      wanted.keyEpoch === pocket.epoch &&
      pocket.verifier === null &&
      typeof wanted.keyVerifier === "string"
    ) {
      await tx.execute(
        sql`update public.pockets set key_verifier = ${bytea(wanted.keyVerifier)}
          where id = ${pocket.id}`,
      );
    }
    // The mode is the file's, unless the database is ahead of it.
    if (!older || pocket.epoch > wanted.keyEpoch) continue;
    if (
      wanted.syncMode === "local" &&
      (pocket.mode !== "local" || pocket.home !== wanted.homeDeviceId)
    ) {
      if (!(await turnSyncOff(tx, pocket, wanted, { proofs, parts }))) {
        counts.homesMissing++;
      }
      if (pocket.mode !== "local") counts.syncTurnedOff++;
    } else if (wanted.syncMode === "cloud" && pocket.mode === "local") {
      await turnSyncOn(tx, pocket, receipts);
      counts.syncTurnedOn++;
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
          key_verifier = ${bytea(wanted.keyVerifier ?? null)}, pending_key_epoch = null,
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
  if (has.receipts) await pullFromStart(tx, pocket.id);
}

/** Its devices pull from the start, and send again what the server lacks. */
async function pullFromStart(tx: Tx, pocketId: string): Promise<void> {
  await tx.execute(
    sql`update public.devices set pull_receipt = null, pulled_seq = 0
      where pocket_id = ${pocketId}`,
  );
}

/**
 * Sync on again: no home, the epoch, the verifier and the stopped marks
 * already the file's. The server holds nothing yet, so the devices send all.
 */
async function turnSyncOn(
  tx: Tx,
  pocket: PocketRow,
  receipts: boolean,
): Promise<void> {
  await tx.execute(
    sql`update public.pockets set sync_mode = 'cloud', home_device_id = null
      where id = ${pocket.id}`,
  );
  await deleteEpochs(tx, pocket.id, sql`true`);
  if (receipts) await pullFromStart(tx, pocket.id);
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
