// A retried create is idempotent (phase 2 plan, Decisions): a client that
// resends `POST accounts|pots|groups|lines` with an id it chose gets the
// stored row back with 200 instead of a 500. The row is looked up first, so a
// retry has no side effects (sort orders, the default account); two creates
// at once still race to the insert, and the loser's primary-key violation
// (23505 on `<table>_pkey`) is answered with the winner's row.
import "server-only";
import type { Id } from "@pocket/shared";

export type Created<T> = { row: T; created: boolean };

/** True for a duplicate key on `constraint`, wherever drizzle wrapped the driver's error. */
export function isUniqueViolation(error: unknown, constraint: string): boolean {
  for (
    let e = error;
    e && typeof e === "object";
    e = (e as { cause?: unknown }).cause
  ) {
    const { code, constraint_name } = e as {
      code?: unknown;
      constraint_name?: unknown;
    };
    if (code === "23505") return constraint_name === constraint;
  }
  return false;
}

export async function createOnce<T>(opts: {
  /** The client's id; without one every create is new. */
  id: Id | undefined;
  /**
   * The table name, for its `<table>_pkey` constraint (or several, for a
   * create that inserts the client's ids into more than one table).
   */
  table: string | readonly string[];
  find: (id: Id) => Promise<T | undefined>;
  create: () => Promise<T>;
}): Promise<Created<T>> {
  const { id } = opts;
  if (id !== undefined) {
    const stored = await opts.find(id);
    if (stored) return { row: stored, created: false };
  }
  try {
    return { row: await opts.create(), created: true };
  } catch (error) {
    const tables = typeof opts.table === "string" ? [opts.table] : opts.table;
    if (
      id === undefined ||
      !tables.some((table) => isUniqueViolation(error, `${table}_pkey`))
    ) {
      throw error;
    }
    const stored = await opts.find(id);
    if (!stored) throw error;
    return { row: stored, created: false };
  }
}
