import { describe, expect, it } from "vitest";
import type { Id } from "../domain/primitives";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { stateFromWorld } from "../fixtures/state-from-world";
import { COMMAND_HANDLERS, runCommand } from "./run";
import { COMMAND_TYPES, type CommandContext } from "./types";

let n = 0;
const ctx: CommandContext = {
  today: W.today,
  now: "2026-12-10T18:00:00.000Z",
  deviceId: "0193a5b2-7c00-7000-8000-0000000000d1" as Id,
  newId: () =>
    `0193a5b2-7c00-7000-8000-${(n++).toString(16).padStart(12, "0")}` as Id,
};
const state = stateFromWorld(W);

describe("runCommand", () => {
  it("has a rule for every command, and only those", () => {
    expect(Object.keys(COMMAND_HANDLERS).sort()).toEqual(
      [...COMMAND_TYPES].sort(),
    );
  });

  it("answers invalid with the first issue's French message", () => {
    expect(
      runCommand(
        state,
        {
          type: "transfer.update",
          id: X.pendingTransfers.resteNovembre,
          body: { amount: 0 },
        },
        ctx,
      ),
    ).toEqual({
      error: "invalid",
      message: "Le montant doit être supérieur à 0",
    });
  });

  it("hands a valid command to its rule", () => {
    const outcome = runCommand(
      state,
      { type: "month.reopen", month: "2026-11" },
      ctx,
    );
    expect(outcome).toMatchObject({
      result: { close: { month: "2026-11", reopenedAt: ctx.now } },
    });
  });

  it.todo("L1–L3, P1–P5: each command's own tests, in its file");
});
