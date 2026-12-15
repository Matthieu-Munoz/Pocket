// The specs' connection to their database survives one that never answers
// (ledger E-1: `add.spec.ts` waited 15 s on it, once).
import { connect, createServer, type Socket } from "node:net";
import { sql } from "@pocket/db";
import { openDb } from "./db";
import { expect, test } from "./fixtures";

test("a first connection that never answers is given up, the next one serves", async ({
  server: _,
}) => {
  const target = new URL(process.env.DATABASE_URL ?? "");
  const sockets: Socket[] = [];
  let connections = 0;
  // In front of Postgres: the first connection is taken and left silent.
  const front = createServer((socket) => {
    sockets.push(socket);
    if (connections++ === 0) return;
    const up = connect(Number(target.port), target.hostname);
    sockets.push(up);
    for (const s of [socket, up]) s.on("error", () => {});
    socket.pipe(up).pipe(socket);
  });
  await new Promise<void>((resolve) => front.listen(0, "127.0.0.1", resolve));
  const address = front.address();
  const url = new URL(target);
  url.hostname = "127.0.0.1";
  url.port = String(typeof address === "object" ? address?.port : "");
  try {
    const db = await openDb(url.toString());
    const rows = await db.execute<{ one: number }>(sql`select 1 as one`);
    expect([...rows]).toEqual([{ one: 1 }]);
    expect(connections).toBeGreaterThan(1);
    await db.$client.end();
  } finally {
    for (const socket of sockets) socket.destroy();
    front.close();
  }
});
