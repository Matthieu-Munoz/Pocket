// A passkey in software, for the tests: ES256, user verified, no attestation.
import {
  createHash,
  generateKeyPairSync,
  type KeyObject,
  randomBytes,
  sign,
} from "node:crypto";
import { isoCBOR } from "@simplewebauthn/server/helpers";
import type { Config } from "./access";

const sha256 = (data: Uint8Array | string) =>
  createHash("sha256").update(data).digest();

export class SoftwarePasskey {
  readonly id = randomBytes(32).toString("base64url");
  private readonly privateKey: KeyObject;
  private readonly cose: Uint8Array;
  private counter = 0;
  private readonly cfg: Pick<Config, "ADMIN_ORIGIN" | "WEBAUTHN_RP_ID">;

  constructor(cfg: Pick<Config, "ADMIN_ORIGIN" | "WEBAUTHN_RP_ID">) {
    this.cfg = cfg;
    const pair = generateKeyPairSync("ec", { namedCurve: "P-256" });
    this.privateKey = pair.privateKey;
    const { x, y } = pair.publicKey.export({ format: "jwk" });
    this.cose = isoCBOR.encode(
      new Map<number, number | Uint8Array>([
        [1, 2],
        [3, -7],
        [-1, 1],
        [-2, new Uint8Array(Buffer.from(x as string, "base64url"))],
        [-3, new Uint8Array(Buffer.from(y as string, "base64url"))],
      ]),
    );
  }

  private clientData(type: string, challenge: string) {
    return Buffer.from(
      JSON.stringify({
        type,
        challenge,
        origin: this.cfg.ADMIN_ORIGIN,
        crossOrigin: false,
      }),
    );
  }

  private authData(attested: boolean) {
    const count = Buffer.alloc(4);
    count.writeUInt32BE(++this.counter);
    const id = Buffer.from(this.id, "base64url");
    const length = Buffer.alloc(2);
    length.writeUInt16BE(id.length);
    return Buffer.concat([
      sha256(this.cfg.WEBAUTHN_RP_ID),
      // User present and verified, and the new key when it registers.
      Buffer.from([attested ? 0x45 : 0x05]),
      count,
      ...(attested ? [Buffer.alloc(16), length, id, this.cose] : []),
    ]);
  }

  private answer(response: Record<string, string>) {
    return {
      id: this.id,
      rawId: this.id,
      type: "public-key",
      clientExtensionResults: {},
      response,
    };
  }

  register(challenge: string) {
    const attestation = isoCBOR.encode(
      new Map<string, unknown>([
        ["fmt", "none"],
        ["attStmt", new Map()],
        ["authData", new Uint8Array(this.authData(true))],
      ]) as Parameters<typeof isoCBOR.encode>[0],
    );
    return this.answer({
      clientDataJSON: this.clientData("webauthn.create", challenge).toString(
        "base64url",
      ),
      attestationObject: Buffer.from(attestation).toString("base64url"),
    });
  }

  authenticate(challenge: string) {
    const data = this.authData(false);
    const client = this.clientData("webauthn.get", challenge);
    return this.answer({
      clientDataJSON: client.toString("base64url"),
      authenticatorData: data.toString("base64url"),
      signature: sign(
        "sha256",
        Buffer.concat([data, sha256(client)]),
        this.privateKey,
      ).toString("base64url"),
    });
  }
}
