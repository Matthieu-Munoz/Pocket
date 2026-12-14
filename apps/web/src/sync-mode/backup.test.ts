import {
  envelopeForWords,
  hexToBytes,
  type Id,
  type LocalRecord,
  newPhrase,
  openFileWithRecoveryKey,
  phraseEntropy,
  readFileHeader,
  recoveryKeyOf,
  webCryptoProvider,
} from "@pocket/shared";
import { CRYPTO_VECTORS } from "@pocket/shared/crypto/vectors";
import { describe, expect, it } from "vitest";
import { BACKUP_FORMAT, backupBody, sealBackup } from "./backup";

const p = webCryptoProvider(globalThis.crypto);
const POCKET = CRYPTO_VECTORS.pocketId as Id;

const record = (id: string, deletedAt: string | null = null): LocalRecord =>
  ({
    kind: "tag",
    id,
    v: 1,
    hlc: "1765620000000-0000-01939a00-0000-7000-8000-0000000000a1",
    deletedAt,
    data: deletedAt ? null : { id, name: "Courses" },
  }) as unknown as LocalRecord;

describe("the web's backup file", () => {
  it("holds every record, tombstones included, under the epoch's key and envelope", async () => {
    const dataKey = hexToBytes(CRYPTO_VECTORS.dataKey);
    const words = newPhrase(p);
    const envelope = await envelopeForWords(p, words, dataKey, 3);
    const records = [
      record("01939a00-0000-7000-8000-000000000101"),
      record(
        "01939a00-0000-7000-8000-000000000102",
        "2026-12-01T00:00:00.000Z",
      ),
    ];
    const file = await sealBackup(p, {
      pocketId: POCKET,
      key: { dataKey, epoch: 3 },
      envelope,
      records,
      madeAt: "2026-12-13T10:00:00.000Z",
    });

    const header = readFileHeader(file);
    expect(header.pocketId).toBe(POCKET);
    expect(header.epoch).toBe(3);

    // The 12 words alone open it (a new phone's restore).
    const opened = await openFileWithRecoveryKey(
      p,
      await recoveryKeyOf(p, phraseEntropy(words)),
      file,
    );
    const body = JSON.parse(new TextDecoder().decode(opened.plain));
    expect(body.format).toBe(BACKUP_FORMAT);
    expect(body.v).toBe(1);
    expect(body.pocketId).toBe(POCKET);
    expect(body.records).toEqual(records);
  });

  it("the body is JSON with the format, the Pocket and the records", () => {
    const body = backupBody(POCKET, [], "2026-12-13T10:00:00.000Z");
    expect(JSON.parse(new TextDecoder().decode(body))).toEqual({
      format: BACKUP_FORMAT,
      v: 1,
      pocketId: POCKET,
      madeAt: "2026-12-13T10:00:00.000Z",
      records: [],
    });
  });
});
