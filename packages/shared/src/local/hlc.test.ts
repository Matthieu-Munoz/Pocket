import { describe, it } from "vitest";

describe("the hybrid logical clock", () => {
  it.todo("S1: hlcNow never goes backwards when the wall clock does");
  it.todo("S1: counter overflow rolls the millis");
  it.todo("S1: hlcReceive absorbs a later remote");
  it.todo(
    "S1: hlcZero sorts below every real clock; ties go to the higher device id",
  );
});
