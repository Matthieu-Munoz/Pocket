// The Android crypto provider (local-first spike 1, Task C3): Hermes has no
// Web Crypto, so react-native-quick-crypto's `install()` puts its own global
// `crypto` (WebCrypto `subtle` and a CSPRNG `getRandomValues`) in place, and
// the shared `webCryptoProvider` runs over it: crypto has one implementation,
// tested in Node, run everywhere. Installed on import, by `@/data/crypto`,
// which the root layout imports first, so `newId()` and every crypto call
// find it. Where the engine has no TextDecoder, a strict UTF-8 one over
// QuickCrypto's Buffer takes its place (the shared code decodes records).
import {
  type CryptoProvider,
  type WebCrypto,
  webCryptoProvider,
} from "@pocket/shared";
import { install } from "react-native-quick-crypto";

type BufferLike = {
  from(
    buffer: ArrayBufferLike,
    byteOffset?: number,
    length?: number,
  ): { toString(encoding: "utf8"): string };
  from(text: string, encoding: "utf8"): Uint8Array;
};
type Globals = { TextDecoder?: unknown; Buffer?: BufferLike };

/** A WHATWG-shaped UTF-8 TextDecoder over Buffer; `fatal` throws on a malformed sequence. */
export function utf8TextDecoder(buffer: BufferLike) {
  return class TextDecoder {
    readonly encoding = "utf-8";
    readonly fatal: boolean;
    constructor(_label = "utf-8", options: { fatal?: boolean } = {}) {
      this.fatal = options.fatal === true;
    }
    decode(input?: ArrayBuffer | ArrayBufferView): string {
      if (input === undefined) return "";
      const view = ArrayBuffer.isView(input)
        ? new Uint8Array(input.buffer, input.byteOffset, input.byteLength)
        : new Uint8Array(input);
      const text = buffer
        .from(view.buffer, view.byteOffset, view.byteLength)
        .toString("utf8");
      if (this.fatal) {
        // A malformed sequence decodes to U+FFFD, which doesn't encode back.
        const back = buffer.from(text, "utf8");
        if (back.length !== view.length || back.some((b, i) => b !== view[i])) {
          throw new TypeError("The encoded data was not valid utf-8");
        }
      }
      return text;
    }
  };
}

/** Installs QuickCrypto's global, then a TextDecoder if the engine has none. */
export function installCrypto(
  quickInstall: () => void = install,
  target: Globals = globalThis as Globals,
): "native" | "polyfill" {
  quickInstall();
  if (typeof target.TextDecoder === "function") return "native";
  if (!target.Buffer) throw new Error("crypto: no Buffer to decode UTF-8");
  target.TextDecoder = utf8TextDecoder(target.Buffer);
  return "polyfill";
}

/** Whether this engine's TextDecoder is its own (logged by the self-test). */
export const textDecoder = installCrypto();

let provider: CryptoProvider | null = null;

/** The one provider, over the installed global `crypto`. */
export function cryptoProvider(): CryptoProvider {
  provider ??= webCryptoProvider(
    (globalThis as unknown as { crypto: WebCrypto }).crypto,
  );
  return provider;
}
