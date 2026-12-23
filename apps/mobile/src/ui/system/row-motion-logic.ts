// Which rows a list draws after a change, and how each came or goes
// (`RowMotion`): the new ones, the ones that stay, and the ones on their way
// out, kept where they were until their exit ends.

export type RowState = {
  readonly key: string;
  readonly present: boolean;
  /** How it first shows (`FoldView`'s entrance). */
  readonly entrance: "still" | "opens" | "fades";
  /** Whether its last change, in or out, is the person's own. */
  readonly own: boolean;
};

export type RowsState = {
  /** What the rows are of: another month's are other rows. */
  readonly scope: string;
  readonly rows: readonly RowState[];
};

export function rowsAtRest(keys: readonly string[], scope: string): RowsState {
  return {
    scope,
    rows: keys.map((key) => ({
      key,
      present: true,
      entrance: "still",
      own: false,
    })),
  };
}

/** The state after a render; the same object when the rows are the same. */
export function rowsAfter(
  state: RowsState,
  keys: readonly string[],
  scope: string,
  own: boolean,
): RowsState {
  if (state.scope !== scope) return rowsAtRest(keys, scope);
  const present = state.rows.filter((r) => r.present);
  if (
    present.length === keys.length &&
    present.every((r, i) => r.key === keys[i])
  )
    return state;
  const before = new Map(state.rows.map((r) => [r.key, r]));
  const now = new Set(keys);
  // Each row on its way out goes back after the row it followed.
  const after = new Map<string | null, RowState[]>();
  let last: string | null = null;
  for (const row of state.rows) {
    if (now.has(row.key)) {
      last = row.key;
      continue;
    }
    const leaving = row.present ? { ...row, present: false, own } : row;
    after.set(last, [...(after.get(last) ?? []), leaving]);
  }
  const rows = [...(after.get(null) ?? [])];
  for (const key of keys) {
    const known = before.get(key);
    rows.push(
      known
        ? known.present
          ? known
          : { ...known, present: true, own }
        : { key, present: true, entrance: own ? "opens" : "fades", own },
      ...(after.get(key) ?? []),
    );
  }
  return { scope, rows };
}

/** Without `key`, whose exit has ended; unless it came back meanwhile. */
export function withoutRow(state: RowsState, key: string): RowsState {
  if (!state.rows.some((r) => r.key === key && !r.present)) return state;
  return {
    ...state,
    rows: state.rows.filter((r) => r.key !== key || r.present),
  };
}
