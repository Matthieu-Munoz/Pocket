import {
  ApiError,
  type CommandContext,
  type CommandInput,
  type CommandType,
  ERROR_MESSAGES,
  type Id,
  type IsoDate,
  type LocalState,
  runCommand,
} from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it } from "vitest";
import { ownChangeNow } from "../own-change";
import { type CommandRunner, createLocalApi, runOn } from "./local-api";

const ctx: CommandContext = {
  today: "2026-12-10" as IsoDate,
  now: "2026-12-10T08:00:00.000Z" as CommandContext["now"],
  deviceId: "01939a00-0000-7000-8000-00000000a001" as Id,
  newId: () => "01939a00-0000-7000-8000-0000000000ff" as Id,
};

/** A runner over a fixed state that records each command and runs its rule. */
function recorder(state: LocalState = stateFromWorld(W)) {
  const sent: CommandInput[] = [];
  const runner: CommandRunner = {
    state,
    run: async <T extends CommandType>(
      command: Extract<CommandInput, { type: T }>,
      options?: { beforeEmit?: () => void },
    ) => {
      sent.push(command);
      const outcome = runCommand<T>(state, command, ctx);
      // The store tells the screens of what was written, never of a refusal.
      if (!("error" in outcome)) options?.beforeEmit?.();
      return outcome;
    },
  };
  return { sent, runner, api: createLocalApi(() => runner) };
}

describe("createLocalApi", () => {
  it("runs each write as its command, with the route's arguments", async () => {
    const { sent, api } = recorder();
    await api.groupsArchive({ params: { id: X.groups.sorties } });
    await api.linesPatch({
      params: { id: X.lines.cadeaux },
      body: { amount: 15000 },
    });
    await api.lineOverridesPut({
      params: { id: X.lines.cadeaux, month: "2027-01" },
      body: { amount: 9000 },
    });
    await api.setupPatch({ body: { done: true } });
    await api.accountsMonthStart({
      params: { id: X.accounts.carteTitresRestaurant },
      body: { startDay: 2 },
    });
    await api.potsUnarchive({ params: { id: X.pots.voyage } }).catch(() => {});
    expect(sent).toEqual([
      { type: "group.archive", id: X.groups.sorties },
      { type: "line.patch", id: X.lines.cadeaux, body: { amount: 15000 } },
      {
        type: "lineOverride.put",
        lineId: X.lines.cadeaux,
        month: "2027-01",
        body: { amount: 9000 },
      },
      { type: "setup.patch", body: { done: true } },
      {
        type: "account.monthStart",
        id: X.accounts.carteTitresRestaurant,
        body: { startDay: 2 },
      },
      { type: "pot.unarchive", id: X.pots.voyage },
    ]);
  });

  it("answers what the route answered: the command's result", async () => {
    const { api } = recorder();
    const line = await api.linesPatch({
      params: { id: X.lines.cadeaux },
      body: { amount: 15000 },
    });
    expect(line).toMatchObject({ id: X.lines.cadeaux, amount: 15000 });
  });

  it("lists from the store: active rows, as the list routes", async () => {
    const { api, runner } = recorder();
    const { groups } = await api.groupsList();
    expect(groups.every((g) => g.archivedAt === null)).toBe(true);
    expect(groups.length).toBe(
      runner.state.all("group").filter((g) => g.archivedAt === null).length,
    );
    const { lines } = await api.linesList();
    expect(lines.some((l) => l.id === X.lines.cadeaux)).toBe(true);
    const { accounts } = await api.accountsList();
    expect(accounts.find((a) => a.id === X.accounts.livretA)?.balance).toBe(
      620000,
    );
    const { pots } = await api.potsList();
    expect(pots.some((p) => p.id === X.pots.voyage)).toBe(true);
  });

  it("a refusal throws the ApiError the route answered, with its French message", async () => {
    const { api } = recorder();
    const missing = "01939a00-0000-7000-8000-0000000000aa";
    const error = await api
      .linesArchive({ params: { id: missing } })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 404,
      code: "not_found",
      message: ERROR_MESSAGES.not_found,
    });
  });
});

describe("whose change it is", () => {
  it("a write's is the person's own as the screens hear of it, a refused one's isn't", async () => {
    const { api } = recorder();
    const missing = "01939a00-0000-7000-8000-0000000000aa";
    // The writes above are over.
    await new Promise((r) => setTimeout(r, 130));
    await api.linesArchive({ params: { id: missing } }).catch(() => {});
    expect(ownChangeNow()).toBe(false);
    await api.linesArchive({ params: { id: X.lines.cadeaux } });
    expect(ownChangeNow()).toBe(true);
  });
});

describe("runOn", () => {
  it("with no store open refuses without writing", async () => {
    await expect(
      runOn(null, { type: "group.archive", id: X.groups.sorties }),
    ).rejects.toBeInstanceOf(ApiError);
  });
});
