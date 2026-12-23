import { RowFades } from "@/ui/system/row-fades";

type Before = ReturnType<RowFades["getSnapshotBeforeUpdate"]>;

/**
 * Activité's list in RowFades. A write is the person's own change to the
 * rows only in the list they were looking at: when the filter or the search
 * goes with it (_Refaire aujourd'hui_), the rows that come are another list's,
 * and fade in as on any filter instead of all opening at once.
 */
export class ListFades extends RowFades {
  declare readonly props: RowFades["props"] & {
    /** What the list shows of its month: the filter and the search. */
    query: string;
  };

  override getSnapshotBeforeUpdate(prev: ListFades["props"]): Before {
    const before = super.getSnapshotBeforeUpdate(prev);
    return before && prev.query !== this.props.query
      ? { ...before, own: null }
      : before;
  }
}
