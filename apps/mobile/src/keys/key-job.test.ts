import type { ApiClient } from "@pocket/shared";
import { expect, it } from "vitest";
import { KeyJobStoppedError } from "@/data/local-store/controller";
import { startKeyJob } from "./key-job";

function world() {
  const items = new Map<string, string>();
  let generation = 1;
  let open = true;
  let answer = () => {};
  const api = {
    me: () =>
      new Promise((done) => {
        answer = () => done({ id: "me" });
      }),
  } as unknown as ApiClient;
  const start = () =>
    startKeyJob({ generation: () => generation, keysOpen: () => open }, api, {
      getItemAsync: async (k) => items.get(k) ?? null,
      setItemAsync: async (k, v) => void items.set(k, v),
      deleteItemAsync: async (k) => void items.delete(k),
    });
  return {
    items,
    start,
    answer: () => answer(),
    close: () => {
      open = false;
    },
    reopen: () => {
      open = true;
    },
    signOut: () => {
      generation++;
      open = true;
    },
  };
}

it("goes on while the budget is there", async () => {
  const w = world();
  const job = w.start();
  const asked = job.api.me();
  await Promise.resolve();
  w.answer();
  expect(await asked).toEqual({ id: "me" });
  await job.secure.setItemAsync("a", "1");
  expect(w.items.get("a")).toBe("1");
});

it("an answer that comes after a sign-out is lost, and nothing is kept or asked any more", async () => {
  const w = world();
  const job = w.start();
  const asked = job.api.me();
  await Promise.resolve();
  w.signOut();
  w.answer();
  await expect(asked).rejects.toBeInstanceOf(KeyJobStoppedError);
  await expect(job.secure.setItemAsync("a", "1")).rejects.toBeInstanceOf(
    KeyJobStoppedError,
  );
  expect(w.items.size).toBe(0);
  expect(job.active()).toBe(false);
  // The next budget's work is its own.
  expect(w.start().active()).toBe(true);
});

it("none starts while a sign-out runs; one that gave up lets the work go on", () => {
  const w = world();
  const job = w.start();
  w.close();
  expect(() => w.start()).toThrow(KeyJobStoppedError);
  expect(job.active()).toBe(false);
  w.reopen();
  expect(job.active()).toBe(true);
});
