// The relay's `Date` header, kept for the sync runner's clock check (R5).
import type { FetchLike } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { datedFetch } from "./relay-date";

const answer =
  (date: string | null): FetchLike =>
  async () => ({
    status: 200,
    ok: true,
    headers: { get: (name: string) => (name === "date" ? date : null) },
    text: async () => "{}",
  });

describe("datedFetch", () => {
  it("keeps the last answer's Date and when it came, on the monotonic clock", async () => {
    let mono = 100;
    const dated = datedFetch(
      answer("Sun, 13 Dec 2026 10:00:00 GMT"),
      () => mono,
    );
    expect(dated.last()).toBeNull();
    mono = 250;
    const res = await dated.fetch("/api/sync/pull", {
      method: "GET",
      headers: {},
    });
    expect(res.status).toBe(200);
    expect(dated.last()).toEqual({
      date: "Sun, 13 Dec 2026 10:00:00 GMT",
      receivedAtMs: 250,
    });
  });

  it("an answer without a Date keeps the one before", async () => {
    let date: string | null = "Sun, 13 Dec 2026 10:00:00 GMT";
    const dated = datedFetch(
      async (url, init) => answer(date)(url, init),
      () => 1,
    );
    await dated.fetch("/a", { method: "GET", headers: {} });
    date = null;
    await dated.fetch("/b", { method: "GET", headers: {} });
    expect(dated.last()?.date).toBe("Sun, 13 Dec 2026 10:00:00 GMT");
    for (const bad of [
      "invalid",
      "Tue, 31 Feb 2027 11:00:00 GMT",
      "2027-03-15",
    ]) {
      date = bad;
      await dated.fetch("/c", { method: "GET", headers: {} });
      expect(dated.last()?.date).toBe("Sun, 13 Dec 2026 10:00:00 GMT");
    }
  });
});
