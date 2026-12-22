// The screens' writes on the local store (plan, Task WT1): a command's
// refusal reads as the API's error did (status, code, French message), so
// the screens keep their error handling; a command no tab could take is not
// applied, one whose leader left may have been.
import {
  ApiError,
  type CommandInput,
  type CommandOutcome,
  ERROR_MESSAGES,
  type Id,
  mayHaveLanded,
} from "@pocket/shared";
import { describe, expect, it, vi } from "vitest";
import { localApi, runOrThrow } from "./run";
import { LeaderLostError, NoLeaderError } from "./tabs";

const ID = "0193a5b2-7c00-7000-8000-000000000001" as Id;

function storeAnswering(outcome: CommandOutcome<unknown> | Error) {
  const run = vi.fn(async (_command: CommandInput) => {
    if (outcome instanceof Error) throw outcome;
    return outcome;
  });
  return { run: run as never, calls: run };
}

describe("runOrThrow", () => {
  it("returns the command's result", async () => {
    const store = storeAnswering({
      writes: [],
      result: { ok: true },
      notes: [],
    });
    await expect(
      runOrThrow(store, { type: "transaction.delete", id: ID }),
    ).resolves.toEqual({ ok: true });
  });

  it("throws a refusal as the API's error, which never may have landed", async () => {
    const store = storeAnswering({
      error: "not_found",
      message: ERROR_MESSAGES.not_found,
    });
    const error = await runOrThrow(store, {
      type: "transaction.delete",
      id: ID,
    }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 404,
      code: "not_found",
      message: ERROR_MESSAGES.not_found,
    });
    expect(mayHaveLanded(error)).toBe(false);
  });

  it("a command no tab took is not applied; one whose leader left may be", async () => {
    const none = await runOrThrow(storeAnswering(new NoLeaderError()), {
      type: "transaction.delete",
      id: ID,
    }).catch((e: unknown) => e);
    expect(mayHaveLanded(none)).toBe(false);
    const lost = await runOrThrow(storeAnswering(new LeaderLostError()), {
      type: "transaction.delete",
      id: ID,
    }).catch((e: unknown) => e);
    expect(mayHaveLanded(lost)).toBe(true);
  });
});

describe("localApi", () => {
  it("maps the API's calls to commands", async () => {
    const store = storeAnswering({
      writes: [],
      result: { ok: true },
      notes: [],
    });
    const api = localApi(store);
    const body = {
      type: "expense" as const,
      amount: 100,
      date: "2026-12-10",
      accountId: ID,
    };
    await api.transactionsUpsert({ params: { id: ID }, body });
    await api.transactionsDelete({ params: { id: ID } });
    await api.transactionsRestore({ params: { id: ID } });
    await api.lineOverridesPut({
      params: { id: ID, month: "2026-12" },
      body: { amount: 0 },
    });
    await api.lineOverridesDelete({ params: { id: ID, month: "2026-12" } });
    const payment = {
      lineId: ID,
      month: "2026-12",
      amount: 6800,
      accountId: ID,
      date: body.date,
    };
    await api.dueValidate({ body: payment });
    await api.dueSkip({ body: { lineId: ID, month: "2026-12" } });
    expect(store.calls.mock.calls.map(([c]) => c)).toEqual([
      { type: "transaction.upsert", id: ID, body },
      { type: "transaction.delete", id: ID },
      { type: "transaction.restore", id: ID },
      {
        type: "lineOverride.put",
        lineId: ID,
        month: "2026-12",
        body: { amount: 0 },
      },
      { type: "lineOverride.delete", lineId: ID, month: "2026-12" },
      { type: "due.validate", pendingOnly: true, body: payment },
      {
        type: "due.skip",
        pendingOnly: true,
        body: { lineId: ID, month: "2026-12" },
      },
    ]);
  });
});
