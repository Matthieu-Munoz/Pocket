// Test helpers for the browser's store (never imported by app code): an
// in-memory relay with the server's rule.
import {
  ApiError,
  bytesToBase64url,
  type SealedRecordWire,
  type SealedRow,
  type SyncPullResponse,
  type SyncPushResponse,
} from "@pocket/shared";
import type { RelayClient } from "./sync";

/** The relay's rule: the newest clock per slot, a seq for each version kept. */
export class FakeRelay implements RelayClient {
  seq = 0;
  rows = new Map<string, { record: SealedRecordWire; seq: number }>();
  pushes: SealedRecordWire[][] = [];
  pageSize = 1000;
  /** Errors to throw before the next calls, in order (null: answer). */
  failPush: (Error | null)[] = [];
  failPull: (Error | null)[] = [];
  /** Pages say the Pocket's newest seq (`head`), as the relay does; false: an older relay. */
  sendsHead = true;
  /** Lose the answer after the push landed (the tab killed mid-push). */
  dropPushAnswer = 0;

  async syncPush({
    body,
  }: {
    body: { records: SealedRecordWire[] };
  }): Promise<SyncPushResponse> {
    const fail = this.failPush.shift();
    if (fail) throw fail;
    this.pushes.push(body.records);
    const superseded: SyncPushResponse["superseded"] = [];
    for (const record of body.records) {
      const held = this.rows.get(record.slot);
      if (held && held.record.hlc > record.hlc) {
        superseded.push({ slot: record.slot, hlc: held.record.hlc });
      } else if (!held || held.record.hlc < record.hlc) {
        this.rows.set(record.slot, { record, seq: ++this.seq });
      }
    }
    if (this.dropPushAnswer > 0) {
      this.dropPushAnswer--;
      throw new ApiError(0, "network", "Serveur injoignable");
    }
    return { seq: this.seq, superseded };
  }

  async syncPull(
    args?: Parameters<RelayClient["syncPull"]>[0],
  ): Promise<SyncPullResponse> {
    const query = args?.query;
    const fail = this.failPull.shift();
    if (fail) throw fail;
    const after = Number(query?.after ?? 0);
    const newer = [...this.rows.values()]
      .filter((r) => r.seq > after)
      .sort((a, b) => a.seq - b.seq);
    const page = newer.slice(0, this.pageSize);
    const more = newer.length > page.length;
    const last = page.at(-1);
    return {
      records: page.map((r) => r.record),
      seq: more && last ? last.seq : this.seq,
      more,
      ...(this.sendsHead ? { head: this.seq } : {}),
    };
  }

  async seed(rows: SealedRow[]) {
    for (const row of rows) {
      const record = {
        slot: bytesToBase64url(row.slot),
        epoch: row.epoch,
        hlc: row.hlc,
        blob: bytesToBase64url(row.blob),
      };
      this.rows.set(record.slot, { record, seq: ++this.seq });
    }
  }
}
