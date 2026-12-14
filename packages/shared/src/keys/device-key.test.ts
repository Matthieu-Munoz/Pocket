import { describe, expect, it } from "vitest";
import { node } from "../crypto/test-helpers";
import { newDeviceKey, openDeviceKey } from "./device-key";

describe("device key", () => {
  it("opens the kept bytes again as the same pair", async () => {
    const made = await newDeviceKey(node);
    expect(made.pkcs8).toHaveLength(48);
    const again = await openDeviceKey(node, made.pkcs8);
    expect(again.publicKey).toEqual(made.publicKey);
    // Both halves agree with a peer: the kept private key is the registered one's.
    const peer = await node.x25519.generate();
    expect(await node.x25519.shared(again.privateKey, peer.publicKey)).toEqual(
      await node.x25519.shared(peer.privateKey, made.publicKey),
    );
  });

  it("makes a new pair each time", async () => {
    const a = await newDeviceKey(node);
    const b = await newDeviceKey(node);
    expect(a.publicKey).not.toEqual(b.publicKey);
  });
});
