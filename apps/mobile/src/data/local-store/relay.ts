// The relay's two routes for the sync runner (design §5.4): sealed rows
// travel as base64url (no padding), the store keeps bytes.
import {
  type ApiClient,
  base64urlToBytes,
  bytesToBase64url,
  pushSealed,
  type SealedRecordWire,
  type SealedRow,
} from "@pocket/shared";
import type { RelayApi } from "./sync-runner";

const toWire = (r: SealedRow): SealedRecordWire => ({
  slot: bytesToBase64url(r.slot),
  epoch: r.epoch,
  hlc: r.hlc,
  blob: bytesToBase64url(r.blob),
});

const fromWire = (r: SealedRecordWire): SealedRow => ({
  slot: base64urlToBytes(r.slot),
  epoch: r.epoch,
  hlc: r.hlc,
  blob: base64urlToBytes(r.blob),
});

export function relayApiOf(
  api: Pick<ApiClient, "syncPull" | "syncPush">,
): RelayApi {
  return {
    async pull(after, receipt) {
      const page = await api.syncPull({
        query: { after, ...(receipt ? { receipt } : {}) },
      });
      return {
        records: page.records.map(fromWire),
        seq: page.seq,
        receipt: page.receipt,
        replay: page.replay,
        more: page.more,
        ...(page.head === undefined ? {} : { head: page.head }),
      };
    },
    async confirmPull(after, receipt) {
      // The next pull will still start at this cursor if new rows arrived.
      await api.syncPull({ query: { after, ...(receipt ? { receipt } : {}) } });
    },
    async push(rows, proof, active, receipt) {
      const answer = await pushSealed(
        api,
        rows.map(toWire),
        proof,
        active,
        receipt,
      );
      return {
        seq: answer.seq,
        receipt: answer.receipt,
        superseded: answer.superseded.map((s) => ({
          slot: base64urlToBytes(s.slot),
          hlc: s.hlc,
        })),
      };
    },
  };
}
