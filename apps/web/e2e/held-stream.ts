// A page's stream held halfway (ledger G-27): a proxy in front of the app's
// server that sends a document's prerendered shell at once and keeps the
// part Next streams per request (the browser's key, the pages under it)
// until the spec lets it go, as a slow server or network would.
import { createServer, request } from "node:http";
import type { AddressInfo } from "node:net";

/** Where the streamed part of a document starts: React's first late segment. */
const STREAMED = '<div hidden id="S:';

export type HeldStream = {
  /** The app's origin through the proxy (another port, so another store). */
  url: string;
  /** Holds the next documents; the returned function lets their rest through. */
  hold(): () => void;
  close(): Promise<void>;
};

export async function heldStream(target: string): Promise<HeldStream> {
  const { hostname, port } = new URL(target);
  let released: Promise<void> = Promise.resolve();
  const server = createServer((from, to) => {
    const document = from.headers["sec-fetch-dest"] === "document";
    const up = request(
      {
        hostname,
        port,
        path: from.url,
        method: from.method,
        // As plain text, so the document can be cut where its stream starts.
        headers: document
          ? { ...from.headers, "accept-encoding": "identity" }
          : from.headers,
      },
      async (answer) => {
        to.writeHead(answer.statusCode ?? 502, answer.headers);
        if (!document) {
          answer.pipe(to);
          return;
        }
        const wait = released;
        let held = false;
        // Byte for byte: latin1 keeps the cut away from no character.
        let tail = "";
        for await (const chunk of answer) {
          if (held) {
            to.write(chunk);
            continue;
          }
          const text = tail + (chunk as Buffer).toString("latin1");
          const at = text.indexOf(STREAMED);
          if (at === -1) {
            // The marker may straddle two chunks: its length stays back.
            const keep = Math.max(0, text.length - STREAMED.length);
            to.write(text.slice(0, keep), "latin1");
            tail = text.slice(keep);
            continue;
          }
          to.write(text.slice(0, at), "latin1");
          held = true;
          await wait;
          to.write(text.slice(at), "latin1");
        }
        if (!held) to.write(tail, "latin1");
        to.end();
      },
    );
    up.on("error", () => to.destroy());
    to.on("close", () => up.destroy());
    from.pipe(up);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    url: `http://localhost:${(server.address() as AddressInfo).port}`,
    hold() {
      let release = () => {};
      released = new Promise((resolve) => {
        release = resolve;
      });
      return release;
    },
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}
