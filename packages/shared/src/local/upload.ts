import type { ApiClient } from "../api/client";
import { ApiError } from "../api/errors";
import {
  BLOB_MAX_BYTES,
  base64urlBytes,
  MAX_PARTS,
  PART_BYTES,
  type SealedRecordWire,
  type SyncPushResponse,
} from "../api/relay";
import { base64urlToBytes, bytesToBase64url } from "../crypto/bytes";
import { envelopeTag } from "../keys/envelope-tag";

/** `proof`: of the key that sealed the records (`PocketKeys.proof`).
 *
 * Only a complete, verified record can release the original outbox entry.
 * Restart at part zero after any interruption, even a lost final response. */
export async function pushSealed(
  api: Pick<ApiClient, "syncPush">,
  records: SealedRecordWire[],
  proof: string,
  active?: () => boolean,
  receipt?: string,
): Promise<SyncPushResponse> {
  const checkpoint = { proof, ...(receipt ? { receipt } : {}) };
  const row = records[0];
  if (!row || base64urlBytes(row.blob) <= BLOB_MAX_BYTES)
    return api.syncPush({ body: { records, ...checkpoint } });
  const count = Math.ceil(base64urlBytes(row.blob) / PART_BYTES);
  if (count > MAX_PARTS || records.length !== 1)
    throw new ApiError(413, "too_large", "Record exceeds recovery limit");
  const digest = envelopeTag(row.blob);
  const bytes = base64urlToBytes(row.blob);
  for (let index = 0; index < count; index++) {
    if (active && !active()) throw new Error("Sync stopped");
    const blob = bytesToBase64url(
      bytes.subarray(index * PART_BYTES, (index + 1) * PART_BYTES),
    );
    const reply = await api.syncPush({
      body: {
        records: [],
        ...checkpoint,
        part: { ...row, blob, digest, index, count },
      },
    });
    if (
      index === count - 1 &&
      reply.verified === digest &&
      reply.staged === undefined
    )
      return reply;
    if (reply.staged !== index || reply.verified !== undefined) break;
  }
  throw new ApiError(502, "bad_response", "Incomplete sealed upload");
}
