import { describe, expect, it } from "vitest";
import type { Id } from "../domain/primitives";
import {
  base64urlToBytes,
  bytesToBase64url,
  bytesToHex,
  concatBytes,
  hexToBytes,
} from "./bytes";
import {
  approvePairing,
  decodePairingAnswer,
  encodePairingAnswer,
  finishPairing,
  openPairingPayload,
  pairingKeyOf,
  pairingUrl,
  parsePairingQr,
  sealPairingPayload,
  startPairing,
} from "./pairing";
import { PAIRING_PATH } from "./pairing-path";
import { fixedRandom, flip, node as p } from "./test-helpers";
import { CryptoError, type Handover, type PairingStarted } from "./types";
import { CRYPTO_VECTORS as V } from "./vectors";

const pairingId = V.pairing.pairingId as Id;
const handover: Handover = {
  dataKey: hexToBytes(V.dataKey),
  epoch: 3,
  roster: [
    {
      deviceId: V.deviceId as Id,
      platform: "android",
      label: "Pixel 8 de Matthieu",
      publicKey: hexToBytes(V.pairing.approverPublicKey),
    },
    {
      deviceId: "0193a5b2-7c00-7000-8000-0000000000d2" as Id,
      platform: "web",
      label: "Navigateur Firefox",
      publicKey: hexToBytes(V.pairing.newDevicePublicKey),
    },
  ],
};

async function reason(promise: Promise<unknown>): Promise<string | null> {
  return promise.then(
    () => null,
    (e: unknown) => {
      expect(e).toBeInstanceOf(CryptoError);
      return (e as CryptoError).reason;
    },
  );
}

/** The vectors' new device, as startPairing would make it. */
async function vectorStarted(): Promise<PairingStarted> {
  const { publicKey, privateKey } = await p.x25519.importPrivateKey(
    hexToBytes(V.pairing.newDevicePkcs8),
  );
  return {
    pairingId,
    qr: V.pairing.qr,
    secret: hexToBytes(V.pairing.secret),
    privateKey,
    publicKey,
  };
}

describe("pairing", () => {
  it("startPairing's QR is pocket:pair:v1:<pairingId>:<base64url publicKey>:<base64url S>, under 120 characters", async () => {
    const started = await startPairing(p, pairingId);
    expect(started.pairingId).toBe(pairingId);
    expect(started.secret).toHaveLength(16);
    expect(started.publicKey).toHaveLength(32);
    expect(started.qr).toBe(
      `pocket:pair:v1:${pairingId}:${bytesToBase64url(started.publicKey)}:${bytesToBase64url(started.secret)}`,
    );
    expect(started.qr.length).toBeLessThan(120);
    expect(started.qr).toHaveLength(V.pairing.qr.length);
    const parsed = parsePairingQr(started.qr);
    expect(parsed.pairingId).toBe(pairingId);
    expect(parsed.publicKey).toEqual(started.publicKey);
    expect(parsed.secret).toEqual(started.secret);
    // A fresh key pair and S each time.
    const again = await startPairing(p, pairingId);
    expect(again.secret).not.toEqual(started.secret);
    expect(again.publicKey).not.toEqual(started.publicKey);
  });

  it("parsePairingQr reads the vectors' QR and refuses anything else", () => {
    const qr = parsePairingQr(V.pairing.qr);
    expect(qr.pairingId).toBe(pairingId);
    expect(bytesToHex(qr.publicKey)).toBe(V.pairing.newDevicePublicKey);
    expect(bytesToHex(qr.secret)).toBe(V.pairing.secret);
    const parts = V.pairing.qr.split(":");
    const head = parts.slice(0, 4).join(":");
    const publicKey = parts[4] as string;
    const secret = parts[5] as string;
    for (const bad of [
      "",
      "https://pocket.example/pair",
      V.pairing.qr.replace("v1", "v2"),
      V.pairing.qr.replace(pairingId, "not-an-id"),
      `${head}:${publicKey.slice(1)}:${secret}`,
      `${head}:${publicKey}:${secret.slice(1)}`,
      `${V.pairing.qr}:extra`,
    ]) {
      expect(() => parsePairingQr(bad), bad).toThrow(CryptoError);
    }
  });

  it("the code as an address: its parts after # on the server that made it, read back the same", () => {
    const qr = parsePairingQr(V.pairing.qr);
    const rest = V.pairing.qr.slice("pocket:pair:".length);
    expect(PAIRING_PATH).toBe("/appareil");
    expect(pairingUrl("https://pocket.example", qr)).toBe(
      `https://pocket.example/appareil#${rest}`,
    );
    expect(pairingUrl("https://pocket.example/", qr)).toBe(
      `https://pocket.example/appareil#${rest}`,
    );
    for (const origin of [
      "https://pocket.example",
      "https://pocket.example:8443",
      "HTTPS://Pocket.Example",
      "http://localhost:3000",
      "http://127.0.0.1:3000",
      "http://10.0.2.2:3077",
      "http://192.168.1.20:3000",
      "http://172.16.0.4",
      "http://172.31.255.4",
      "http://[::1]:3000",
    ]) {
      expect(parsePairingQr(pairingUrl(origin, qr)), origin).toEqual(qr);
    }
    // The public page's button, and the old text.
    expect(parsePairingQr(`pocket://appareil#${rest}`)).toEqual(qr);
    expect(parsePairingQr(V.pairing.qr)).toEqual(qr);
  });

  it("refuses an address that isn't exactly a pairing code's", () => {
    const rest = V.pairing.qr.slice("pocket:pair:".length);
    const [, id, publicKey, secret] = rest.split(":") as [
      string,
      string,
      string,
      string,
    ];
    const at = "https://pocket.example";
    for (const bad of [
      `${at}/#${rest}`,
      `${at}/ajouter#${rest}`,
      `${at}/appareil/x#${rest}`,
      `${at}/Appareil#${rest}`,
      `${at}/appareil`,
      `${at}/appareil#`,
      `${at}/appareil?${rest}`,
      `${at}/appareil?code=${rest}`,
      `${at}/appareil?x=1#${rest}`,
      `${at}/appareil#v1:${id}:${publicKey}`,
      `${at}/appareil#v1:${id}::${secret}`,
      `${at}/appareil#${id}:${publicKey}:${secret}`,
      `${at}/appareil#v2:${id}:${publicKey}:${secret}`,
      `${at}/appareil#${rest}:extra`,
      `${at}/appareil#${rest}#`,
      `https:///appareil#${rest}`,
      `https://me@pocket.example/appareil#${rest}`,
      `ftp://pocket.example/appareil#${rest}`,
      `pocket://ajouter#${rest}`,
      `pocket://appareil?${rest}`,
      // http only where a server runs in development.
      `http://pocket.example/appareil#${rest}`,
      `http://8.8.8.8/appareil#${rest}`,
      `http://172.32.0.1/appareil#${rest}`,
      `http://localhost.evil.example/appareil#${rest}`,
      `http://10.0.0.1.evil.example/appareil#${rest}`,
      `http://192.168.1.999999/appareil#${rest}`,
    ]) {
      expect(() => parsePairingQr(bad), bad).toThrow(
        expect.objectContaining({ reason: "format" }),
      );
    }
  });

  it("the vectors' keys and S give the vectors' pairing key and sealed answer", async () => {
    const started = await vectorStarted();
    const approver = await p.x25519.importPrivateKey(
      hexToBytes(V.pairing.approverPkcs8),
    );
    const key = await pairingKeyOf(
      p,
      approver.privateKey,
      started.publicKey,
      started.secret,
    );
    expect(bytesToHex(key)).toBe(V.pairing.pairingKey);
    expect(
      bytesToHex(
        await pairingKeyOf(
          p,
          started.privateKey,
          approver.publicKey,
          started.secret,
        ),
      ),
    ).toBe(V.pairing.pairingKey);
    const sealed = await sealPairingPayload(
      fixedRandom(p, V.pairing.nonce),
      key,
      pairingId,
      hexToBytes(V.dataKey),
    );
    expect(bytesToHex(sealed)).toBe(V.pairing.sealed);
    expect(
      bytesToHex(await openPairingPayload(p, key, pairingId, sealed)),
    ).toBe(V.dataKey);
    // Bound to its pairing.
    const other = "0193a5b2-7c00-7000-8000-0000000000ab" as Id;
    expect(await reason(openPairingPayload(p, key, other, sealed))).toBe(
      "tampered",
    );
  });

  it("approve then finish gives the same handover", async () => {
    const started = await startPairing(p, pairingId);
    const answer = await approvePairing(p, started.qr, handover);
    expect(answer.ephemeralPublicKey).toHaveLength(32);
    expect(await finishPairing(p, started, answer)).toEqual(handover);
    // The vectors' new device too, and through the relay's one payload.
    const vector = await vectorStarted();
    const payload = encodePairingAnswer(
      await approvePairing(p, vector.qr, handover),
    );
    expect(
      await finishPairing(p, vector, decodePairingAnswer(payload)),
    ).toEqual(handover);
  });

  it("the sealed handover starts with the data key, as the vector's", async () => {
    const started = await vectorStarted();
    const approver = await p.x25519.importPrivateKey(
      hexToBytes(V.pairing.approverPkcs8),
    );
    const answer = await approvePairing(
      fixedRandom(p, V.pairing.nonce),
      V.pairing.qr,
      handover,
      approver,
    );
    expect(bytesToHex(answer.ephemeralPublicKey)).toBe(
      V.pairing.approverPublicKey,
    );
    const key = hexToBytes(V.pairing.pairingKey);
    const plain = await openPairingPayload(p, key, pairingId, answer.sealed);
    expect(bytesToHex(plain.slice(0, 32))).toBe(V.dataKey);
    expect(bytesToHex(answer.sealed.slice(0, 12))).toBe(V.pairing.nonce);
    expect(await finishPairing(p, started, answer)).toEqual(handover);
  });

  it("an answer made without S (a server substituting its key) throws tampered", async () => {
    const started = await startPairing(p, pairingId);
    const { publicKey } = parsePairingQr(started.qr);
    // The server knows the pairing id and, at worst, the public key; not S.
    const forged = `pocket:pair:v1:${pairingId}:${bytesToBase64url(publicKey)}:${bytesToBase64url(p.randomBytes(16))}`;
    const answer = await approvePairing(p, forged, handover);
    expect(await reason(finishPairing(p, started, answer))).toBe("tampered");
  });

  it("a changed byte, another pairing, or another new device throws tampered", async () => {
    const started = await startPairing(p, pairingId);
    const answer = await approvePairing(p, started.qr, handover);
    expect(
      await reason(
        finishPairing(p, started, {
          ...answer,
          sealed: flip(answer.sealed, 30),
        }),
      ),
    ).toBe("tampered");
    const swapped = await approvePairing(
      p,
      started.qr,
      handover,
      await p.x25519.generate(),
    );
    expect(
      await reason(
        finishPairing(p, started, {
          ...answer,
          ephemeralPublicKey: swapped.ephemeralPublicKey,
        }),
      ),
    ).toBe("tampered");
    const elsewhere = {
      ...started,
      pairingId: "0193a5b2-7c00-7000-8000-0000000000ab" as Id,
    };
    expect(await reason(finishPairing(p, elsewhere, answer))).toBe("tampered");
    const otherDevice = await startPairing(p, pairingId);
    expect(
      await reason(
        finishPairing(p, { ...otherDevice, secret: started.secret }, answer),
      ),
    ).toBe("tampered");
  });

  it("a payload of the wrong size is a format error; a bad handover is refused", async () => {
    expect(() => decodePairingAnswer(new Uint8Array(59))).toThrow(CryptoError);
    const started = await startPairing(p, pairingId);
    const { secret, publicKey } = parsePairingQr(started.qr);
    const eph = await p.x25519.generate();
    const key = await pairingKeyOf(p, eph.privateKey, publicKey, secret);
    const answer = async (plain: Uint8Array) => ({
      ephemeralPublicKey: eph.publicKey,
      sealed: await sealPairingPayload(p, key, pairingId, plain),
    });
    const json = (o: unknown) => new TextEncoder().encode(JSON.stringify(o));
    const dk = hexToBytes(V.dataKey);
    for (const plain of [
      dk.slice(0, 31),
      dk,
      concatBytes(dk, json({ epoch: 0, roster: [] })),
      concatBytes(dk, json({ epoch: 1, roster: [{ deviceId: "x" }] })),
      concatBytes(dk, new TextEncoder().encode("{nope")),
    ]) {
      expect(await reason(finishPairing(p, started, await answer(plain)))).toBe(
        "format",
      );
    }
    const ok = await finishPairing(
      p,
      started,
      await answer(concatBytes(dk, json({ epoch: 1, roster: [] }))),
    );
    expect(ok).toEqual({ dataKey: dk, epoch: 1, roster: [] });
    expect(base64urlToBytes(bytesToBase64url(dk))).toEqual(dk);
  });

  it("approvePairing refuses to seal a handover finishPairing would refuse (Phase 7, S3: encodeHandover's roster)", async () => {
    const started = await startPairing(p, pairingId);
    const device = handover.roster[0];
    if (!device) throw new Error("the test handover has a device");
    const bad: Handover[] = [
      { ...handover, epoch: 0 },
      { ...handover, epoch: 1.5 },
      { ...handover, roster: [{ ...device, deviceId: "x" as Id }] },
      { ...handover, roster: [{ ...device, publicKey: new Uint8Array(31) }] },
      { ...handover, roster: [{ ...device, label: "" }] },
      {
        ...handover,
        roster: [
          { ...device, platform: "ios" as Handover["roster"][0]["platform"] },
        ],
      },
    ];
    for (const h of bad) {
      expect(await reason(approvePairing(p, started.qr, h))).toBe("format");
    }
    expect(
      await finishPairing(
        p,
        started,
        await approvePairing(p, started.qr, handover),
      ),
    ).toEqual(handover);
  });
});
