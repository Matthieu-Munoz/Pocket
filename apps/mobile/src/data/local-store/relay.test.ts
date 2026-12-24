import type { SyncPullResponse, SyncPushRequest } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { relayApiOf } from "./relay";
import { row } from "./test-support";

describe("the relay over the API client", () => {
  it("sends rows as base64url and reads pages back as bytes", async () => {
    const sent: SyncPushRequest[] = [];
    let page: SyncPullResponse = { records: [], seq: 0, more: false };
    const relay = relayApiOf({
      syncPush: async ({ body }) => {
        sent.push(body as SyncPushRequest);
        return {
          seq: 7,
          superseded: [{ slot: body.records[0]?.slot ?? "", hlc: "h" }],
        };
      },
      syncPull: async (args) => {
        expect(args?.query).toEqual({ after: 3 });
        return page;
      },
    });
    const a = row(1);
    const answer = await relay.push([a], "proof");
    expect(sent[0]?.proof).toBe("proof");
    expect(sent[0]?.records[0]).toEqual({
      slot: "oAAAAAAAAAAAAAAAAAAAAQ",
      epoch: 1,
      hlc: a.hlc,
      blob: expect.stringMatching(/^[A-Za-z0-9_-]+$/),
    });
    expect(answer.seq).toBe(7);
    expect([...(answer.superseded[0]?.slot ?? [])]).toEqual([...a.slot]);

    page = { records: sent[0]?.records ?? [], seq: 9, more: true };
    const pulled = await relay.pull(3);
    expect(pulled.seq).toBe(9);
    expect(pulled.more).toBe(true);
    expect([...(pulled.records[0]?.blob ?? [])]).toEqual([...a.blob]);
    expect([...(pulled.records[0]?.slot ?? [])]).toEqual([...a.slot]);
    expect(pulled.records[0]?.hlc).toBe(a.hlc);
    expect(pulled.head).toBeUndefined();

    // The relay's newest seq, when it says it (the first sync's bar).
    page = { records: [], seq: 9, more: true, head: 40 };
    expect((await relay.pull(3)).head).toBe(40);
  });
});
