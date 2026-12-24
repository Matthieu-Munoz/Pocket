import { ApiError } from "../api/errors";
import type { SyncPullResponse } from "../api/relay";
import { bytesToHex } from "../crypto/bytes";
import { newPass, type PullPass } from "./replication";
import type { LocalStore } from "./store";
import type { SealedRow } from "./types";

type PullTarget = Pick<LocalStore, "applyPulled" | "meta" | "cursor"> &
  Partial<Pick<LocalStore, "pullFrom">>;

/** One pull across both clients. During repair, merge each authenticated page
 * but keep the old durable cursor AND receipt until the final commit. A crash
 * therefore replays from zero. Keep only slot clocks between pages. */
export class PullSession {
  after: number;
  receipt: string;
  private seen?: Map<string, string>;
  private pages = 0;
  private readonly pass: PullPass;
  private readonly store: PullTarget;
  constructor(store: PullTarget) {
    this.store = store;
    this.after = store.pullFrom ?? store.cursor;
    this.pass = newPass(this.after, this.after < store.cursor);
    this.receipt = store.meta.pullReceipt ?? "initial";
  }

  get repairing() {
    return !!this.seen;
  }

  async apply(
    page: Omit<SyncPullResponse, "records"> & { records: SealedRow[] },
  ) {
    const from = page.replay ? 0 : this.after;
    const { seq, more, head, records, receipt } = page;
    if (
      ++this.pages > 10000 ||
      (page.replay && (this.pages !== 1 || !receipt)) ||
      (this.receipt !== "initial" && !receipt) ||
      seq < from ||
      (more && seq === from) ||
      ((page.replay || this.seen) &&
        (head === undefined ||
          (more ? head <= seq || !records.length : head !== seq)))
    ) {
      throw new ApiError(502, "bad_response", "Invalid relay cursor");
    }
    if (page.replay) this.seen = new Map();
    if (this.seen)
      for (const row of records) this.seen.set(bytesToHex(row.slot), row.hlc);
    const interim = this.seen && more;
    this.pass.from = from;
    // Rows read again on the way to the cursor never move it back.
    const { cursor } = this.store;
    const to = this.seen ? seq : Math.max(seq, this.pass.recheck ? cursor : 0);
    await this.store.applyPulled(records, interim ? cursor : to, {
      pass: this.pass,
      complete: !more,
      ...(!interim && receipt ? { receipt } : {}),
      ...(this.seen && !more ? { reconcile: this.seen } : {}),
    });
    this.after = seq;
    if (receipt) this.receipt = receipt;
  }
}
