import type { IsoDate } from "@pocket/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EXPORT_PATHS, fetchExport, filenameOf } from "./export-run";

const today = "2026-12-10" as IsoDate;

describe("filenameOf", () => {
  it("reads the server's file name", () => {
    expect(
      filenameOf(
        'attachment; filename="pocket-export-2026-12-11.zip"',
        "csv",
        today,
      ),
    ).toBe("pocket-export-2026-12-11.zip");
  });

  it("falls back to today's name (patterns § Export)", () => {
    expect(filenameOf(null, "csv", today)).toBe("pocket-export-2026-12-10.zip");
    expect(filenameOf("attachment", "json", today)).toBe(
      "pocket-export-2026-12-10.json",
    );
  });
});

describe("fetchExport", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const ok = (body: string) =>
    new Response(body, {
      status: 200,
      headers: {
        "Content-Disposition":
          'attachment; filename="pocket-export-2026-12-10.json"',
      },
    });

  it("asks the export route and answers the file and its name", async () => {
    const fetch = vi.fn(async () => ok("{}"));
    const onSlow = vi.fn();
    const done = await fetchExport("json", today, { fetch, onSlow });
    expect(fetch).toHaveBeenCalledWith(EXPORT_PATHS.json, expect.anything());
    expect(EXPORT_PATHS).toEqual({
      csv: "/api/export.zip",
      json: "/api/export.json",
    });
    expect(done.filename).toBe("pocket-export-2026-12-10.json");
    expect(await done.blob.text()).toBe("{}");
    expect(onSlow).not.toHaveBeenCalled();
  });

  it("says _Préparation de l’export…_ only past 2 s", async () => {
    let answer: (res: Response) => void = () => {};
    const fetch = vi.fn(
      () => new Promise<Response>((resolve) => (answer = resolve)),
    );
    const onSlow = vi.fn();
    const pending = fetchExport("csv", today, { fetch, onSlow });
    await vi.advanceTimersByTimeAsync(1999);
    expect(onSlow).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(onSlow).toHaveBeenCalledTimes(1);
    answer(ok("zip"));
    await pending;
  });

  it("fails on an error answer or no answer, and stops the timer", async () => {
    const onSlow = vi.fn();
    await expect(
      fetchExport("csv", today, {
        fetch: async () => new Response("", { status: 500 }),
        onSlow,
      }),
    ).rejects.toThrow();
    await expect(
      fetchExport("json", today, {
        fetch: async () => {
          throw new TypeError("offline");
        },
        onSlow,
      }),
    ).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(5000);
    expect(onSlow).not.toHaveBeenCalled();
  });
});
