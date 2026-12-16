import type { Cents, MonthKey } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  addedToPlanMessage,
  againstPlan,
  boughtMessage,
  transferDoneMessage,
} from "./home-copy";
import { listOf } from "./home-device";

const plain = (s: string) => s.replace(/[  ]/g, " ");
const c = (n: number) => n as Cents;
const m = (s: string) => s as MonthKey;

describe("Home's own sentences (09-content § Home)", () => {
  it("a bill against the plan; nothing while it is the plan's", () => {
    expect(plain(againstPlan(c(7120), c(6800)))).toBe(
      "3,20 € de plus que prévu",
    );
    expect(plain(againstPlan(c(6400), c(6800)))).toBe("4 € de moins que prévu");
    expect(againstPlan(c(6800), c(6800))).toBe("");
    expect(againstPlan(null, c(6800))).toBe("");
  });
  it("a transfer done, out of a pot or into it", () => {
    expect(plain(transferDoneMessage(c(18000), { account: undefined }))).toBe(
      "180 € sur ton compte courant",
    );
    expect(plain(transferDoneMessage(c(12640), { pot: "Voyage" }))).toBe(
      "126,40 € dans la poche Voyage",
    );
  });
  it("added to the plan, and bought", () => {
    expect(addedToPlanMessage(m("2026-12"), m("2026-12"))).toBe(
      "Ajouté au plan",
    );
    expect(addedToPlanMessage(m("2027-01"), m("2026-12"))).toBe(
      "Ajouté au plan de janvier",
    );
    expect(addedToPlanMessage(m("2027-04"), m("2027-03"))).toBe(
      "Ajouté au plan d’avril",
    );
    expect(plain(boughtMessage(c(12000)))).toBe("120 € hors plan");
  });
});

it("what the browser keeps is a list of ids, each once", () => {
  expect(listOf("")).toEqual([]);
  expect(listOf("figure  colour figure")).toEqual(["figure", "colour"]);
});
