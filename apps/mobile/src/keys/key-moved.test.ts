// A phone left open with nothing to send, against the server's own routes:
// one light request says whether the Pocket has another key.
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { otherPhone } from "@/test/other-phone";
import { firstPhone } from "@/test/phone";
import { type Server, startServer } from "@/test/server";

let server: Server;
beforeAll(async () => {
  server = await startServer();
});
afterAll(() => server?.stop());
beforeEach(() => server.calm());

it("the same key: one GET me; another device's change of key: seen", async () => {
  const { account, app, key, words } = await firstPhone(server);
  const other = await otherPhone(server, account, key, words);
  await other.sync();
  const from = server.log.length;
  expect(await app.keys.keyMoved()).toBe(false);
  expect(server.log.slice(from)).toEqual(["me 200"]);
  await other.changeKey();
  expect(await app.keys.keyMoved()).toBe(true);
});

it("a phone whose sync is off asks nothing", async () => {
  const { account, app, key, words } = await firstPhone(server);
  const other = await otherPhone(server, account, key, words);
  await other.sync();
  await other.turnOff();
  await app.mode.followMode();
  const from = server.log.length;
  expect(await app.keys.keyMoved()).toBe(false);
  expect(server.log.slice(from)).toEqual([]);
});
