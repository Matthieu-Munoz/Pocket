import { describe, it } from "vitest";

describe("stores converge", () => {
  it.todo(
    "S3: 2–3 devices, random commands, random delivery with duplicates and drops, then full sync: identical records and figures",
  );
  it.todo(
    "S3: a 60-day-offline device's edit of a purged transaction doesn't resurrect it",
  );
  it.todo(
    "S3: a device's own pending write survives a pull of an older version",
  );
});
