import { expect, it, vi } from "vitest";
import { late } from "./late-dialog";

it("fetches a dialog once, and again after a failed try", async () => {
  const load = vi
    .fn<() => Promise<string>>()
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValue("module");
  const dialog = late(load);
  await expect(dialog.fetch()).rejects.toThrow("offline");
  expect(dialog.now).toBeNull();
  await Promise.all([dialog.fetch(), dialog.fetch()]);
  expect(dialog.now).toBe("module");
  expect(load).toHaveBeenCalledTimes(2);
});
