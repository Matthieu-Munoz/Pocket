import { beforeEach, describe, expect, it, vi } from "vitest";

const startActivityAsync = vi.fn();
vi.mock("expo-intent-launcher", () => ({
  startActivityAsync: (...args: unknown[]) => startActivityAsync(...args),
}));

const { openExportFile, openTypes } = await import("./open-export");

const URI = "content://downloads/pocket-export.json";

describe("openTypes", () => {
  it("offers a JSON export to text viewers next", () => {
    expect(openTypes("application/json")).toEqual([
      "application/json",
      "text/plain",
    ]);
  });

  it("keeps a zip export to its own type", () => {
    expect(openTypes("application/zip")).toEqual(["application/zip"]);
  });
});

describe("openExportFile", () => {
  // Braces: a function returned from beforeEach is run as its teardown.
  beforeEach(() => {
    startActivityAsync.mockReset();
  });

  it("opens with read permission on the content URI", async () => {
    startActivityAsync.mockResolvedValue({ resultCode: 0 });
    await openExportFile(URI, "application/zip");
    expect(startActivityAsync).toHaveBeenCalledTimes(1);
    expect(startActivityAsync).toHaveBeenCalledWith(
      "android.intent.action.VIEW",
      { data: URI, type: "application/zip", flags: 1 },
    );
  });

  it("retries a JSON export as text when no app takes JSON", async () => {
    startActivityAsync
      .mockRejectedValueOnce(new Error("No Activity found"))
      .mockResolvedValueOnce({ resultCode: 0 });
    await openExportFile(URI, "application/json");
    expect(startActivityAsync.mock.calls.map((c) => c[1].type)).toEqual([
      "application/json",
      "text/plain",
    ]);
  });

  it("does nothing when no app opens it", async () => {
    startActivityAsync.mockImplementation(async () => {
      throw new Error("No Activity found");
    });
    // Resolves: a rejection would fail the test.
    expect(await openExportFile(URI, "application/json")).toBeUndefined();
    expect(startActivityAsync).toHaveBeenCalledTimes(2);
  });
});
