import { describe, expect, it } from "vitest";
import type { Device } from "../api/devices";
import { ApiError } from "../api/errors";
import {
  base64urlToBytes,
  bytesToBase64url,
  bytesToHex,
} from "../crypto/bytes";
import { finishPairing, parsePairingQr } from "../crypto/pairing";
import { node } from "../crypto/test-helpers";
import type { Handover } from "../crypto/types";
import type { Id } from "../domain/primitives";
import {
  answerPairing,
  isPocketCode,
  labelForCode,
  openPairing,
  type PairingApi,
  pollPairing,
} from "./pairing-flow";

const PAIRING_ID = "0193c7a2-5a1b-7c3d-8e4f-123456789abc" as Id;
const ORIGIN = "https://pocket.example";

/** The relay's pairings in memory: created, approved once, read once. */
function fakeRelay() {
  const pairings = new Map<string, { payload: string | null }>();
  const api: PairingApi = {
    async pairingsCreate() {
      pairings.set(PAIRING_ID, { payload: null });
      return { id: PAIRING_ID, expiresAt: "2026-12-13T10:05:00.000Z" };
    },
    async pairingsApprove({ params, body }) {
      const p = pairings.get(params.id);
      if (!p) throw new ApiError(404, "not_found", "gone");
      if (p.payload) throw new ApiError(409, "conflict", "twice");
      p.payload = body.payload;
      return { ok: true as const };
    },
    async pairingsPoll({ params }) {
      const p = pairings.get(params.id);
      if (!p) throw new ApiError(404, "not_found", "gone");
      if (!p.payload) {
        return {
          status: "waiting" as const,
          expiresAt: "2026-12-13T10:05:00.000Z",
        };
      }
      pairings.delete(params.id);
      return { status: "approved" as const, payload: p.payload };
    },
  };
  return { api, pairings };
}

const handover = (): Handover => ({
  dataKey: new Uint8Array(32).fill(7),
  epoch: 2,
  roster: [],
});

describe("pairing a new device", () => {
  it("shows a code carrying the device's own public key, then gets the key once approved", async () => {
    const { api } = fakeRelay();
    const pair = await node.x25519.generate();
    const started = await openPairing(node, api, ORIGIN, pair);
    const code = parsePairingQr(started.qr);
    expect(code.pairingId).toBe(PAIRING_ID);
    expect(bytesToHex(code.publicKey)).toBe(bytesToHex(pair.publicKey));
    // An address on the server that made it, the code's parts after the #.
    expect(started.qr.startsWith(`${ORIGIN}/appareil#v1:${PAIRING_ID}:`)).toBe(
      true,
    );
    expect(started.qr.length).toBeLessThan(160);

    expect(await pollPairing(node, api, started)).toEqual({
      status: "waiting",
    });
    await answerPairing(node, api, started.qr, handover());
    const done = await pollPairing(node, api, started);
    expect(done.status).toBe("approved");
    if (done.status !== "approved") return;
    expect(done.handover.epoch).toBe(2);
    expect(bytesToHex(done.handover.dataKey)).toBe(
      bytesToHex(handover().dataKey),
    );
    // Read once: then gone.
    expect(await pollPairing(node, api, started)).toEqual({ status: "gone" });
  });

  it("refuses an answer made without the code's secret (a server's own key)", async () => {
    const { api, pairings } = fakeRelay();
    const started = await openPairing(node, api, ORIGIN);
    const forged = await node.x25519.generate();
    pairings.set(PAIRING_ID, {
      payload: bytesToBase64url(
        new Uint8Array([...forged.publicKey, ...new Uint8Array(80)]),
      ),
    });
    await expect(pollPairing(node, api, started)).rejects.toMatchObject({
      reason: "tampered",
    });
  });

  it("says gone when the code expired", async () => {
    const { api, pairings } = fakeRelay();
    const started = await openPairing(node, api, ORIGIN);
    pairings.clear();
    expect(await pollPairing(node, api, started)).toEqual({ status: "gone" });
    await expect(
      answerPairing(node, api, started.qr, handover()),
    ).rejects.toMatchObject({ status: 404 });
  });

  // Phase 7, R2: the pairing expiring while the approving phone scans.
  it("expired between the scan and Ajouter: the answer is refused (404), nothing sealed reaches anyone", async () => {
    const { api, pairings } = fakeRelay();
    const started = await openPairing(node, api, ORIGIN);
    // Scanned and read: a Pocket code, then the pairing expires.
    expect(isPocketCode(started.qr)).toBe(true);
    pairings.delete(PAIRING_ID);
    await expect(
      answerPairing(node, api, started.qr, handover()),
    ).rejects.toMatchObject({ status: 404 });
    expect(pairings.size).toBe(0);
    expect(await pollPairing(node, api, started)).toEqual({ status: "gone" });
  });

  it("expired after Ajouter, before the new device read it: gone; a new code opens a new pairing the old answer can't open", async () => {
    const { api, pairings } = fakeRelay();
    const first = await openPairing(node, api, ORIGIN);
    await answerPairing(node, api, first.qr, handover());
    const stale = pairings.get(PAIRING_ID)?.payload as string;
    pairings.delete(PAIRING_ID);
    expect(await pollPairing(node, api, first)).toEqual({ status: "gone" });
    const second = await openPairing(node, api, ORIGIN);
    expect(second.qr).not.toBe(first.qr);
    // The relay put back the stale answer: it doesn't open with the new secret.
    pairings.set(PAIRING_ID, { payload: stale });
    await expect(pollPairing(node, api, second)).rejects.toMatchObject({
      reason: "tampered",
    });
  });

  it("Ajouter tapped twice: the second is refused (409), the new device reads one answer", async () => {
    const { api } = fakeRelay();
    const started = await openPairing(node, api, ORIGIN);
    await answerPairing(node, api, started.qr, handover());
    await expect(
      answerPairing(node, api, started.qr, handover()),
    ).rejects.toMatchObject({ status: 409 });
    expect((await pollPairing(node, api, started)).status).toBe("approved");
    expect(await pollPairing(node, api, started)).toEqual({ status: "gone" });
  });

  it("the handover opens with finishPairing too", async () => {
    const { api, pairings } = fakeRelay();
    const started = await openPairing(node, api, ORIGIN);
    await answerPairing(node, api, started.qr, handover());
    const payload = pairings.get(PAIRING_ID)?.payload as string;
    const bytes = base64urlToBytes(payload);
    const opened = await finishPairing(node, started, {
      ephemeralPublicKey: bytes.slice(0, 32),
      sealed: bytes.slice(32),
    });
    expect(opened.epoch).toBe(2);
  });
});

describe("reading a scanned code", () => {
  it("knows a Pocket code from anything else", async () => {
    const { api } = fakeRelay();
    const started = await openPairing(node, api, ORIGIN);
    expect(isPocketCode(started.qr)).toBe(true);
    expect(isPocketCode("https://example.com")).toBe(false);
    expect(isPocketCode("pocket:pair:v1:nope")).toBe(false);
  });

  it("names the new device by the public key it registered, never by a guess", async () => {
    const { api } = fakeRelay();
    const pair = await node.x25519.generate();
    const started = await openPairing(node, api, ORIGIN, pair);
    const device = (over: Partial<Device>): Device => ({
      id: "00000000-0000-7000-8000-000000000001" as Id,
      platform: "web",
      label: "Firefox sur Mac",
      publicKey: bytesToBase64url(new Uint8Array(32)),
      appVersion: null,
      createdAt: "2026-12-13T09:00:00.000Z",
      lastSeenAt: "2026-12-13T09:00:00.000Z",
      revokedAt: null,
      ...over,
    });
    const me = "00000000-0000-7000-8000-0000000000ff" as Id;
    const devices = [
      device({ id: me, label: "Pixel 8", platform: "android" }),
      device({
        id: "00000000-0000-7000-8000-000000000002" as Id,
        label: "Chrome sur Windows",
        createdAt: "2026-12-13T09:58:00.000Z",
      }),
      device({
        label: "Firefox sur Mac",
        publicKey: bytesToBase64url(pair.publicKey),
      }),
    ];
    expect(labelForCode(started.qr, devices, me)).toBe("Firefox sur Mac");
    const other = await openPairing(node, api, ORIGIN);
    // A code from a pair no device registered: no name, not the newest one.
    expect(labelForCode(other.qr, devices, me)).toBeNull();
    expect(labelForCode(other.qr, [devices[0] as Device], me)).toBeNull();
  });
});
