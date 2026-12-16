import { expect, it } from "vitest";
import { listOf } from "./home-device";

it("what the browser keeps is a list of ids, each once", () => {
  expect(listOf("")).toEqual([]);
  expect(listOf("figure  colour figure")).toEqual(["figure", "colour"]);
});
