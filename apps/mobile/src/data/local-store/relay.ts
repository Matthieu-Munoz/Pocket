// The relay's two routes for the sync runner (design §5.4): sealed rows
// travel as base64url (no padding), the store keeps bytes.
import {
  type ApiClient,
  base64urlToBytes,
  bytesToBase64url,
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
    async pull(after) {
      const page = await api.syncPull({ query: { after } });
      return {
        records: page.records.map(fromWire),
        seq: page.seq,
        more: page.more,
        ...(page.head === undefined ? {} : { head: page.head }),
      };
    },
    async push(rows) {
      const answer = await api.syncPush({
        body: { records: rows.map(toWire) },
      });
      return {
        seq: answer.seq,
        superseded: answer.superseded.map((s) => ({
          slot: base64urlToBytes(s.slot),
          hlc: s.hlc,
        })),
      };
    },
  };
}
