import { describe, it } from "vitest";

describe("LocalStore", () => {
  it.todo(
    "S2: a command's writes are applied atomically, stamped, sealed and put in the outbox",
  );
  it.todo(
    "S2: a second write to the same record replaces its unsent outbox row",
  );
  it.todo(
    "S2: acknowledge with a superseded slot pulls the winner and adds the conflict note",
  );
  it.todo(
    "S2: applyPulled quarantines a blob failing to decrypt, its schema or with an unknown v; counted; cursor after the commit",
  );
  it.todo("S2: a pull cut mid-page resumes from the saved cursor");
  it.todo("S2: tombstone data wiped after 30 days, id, hlc and deletedAt kept");
  it.todo("S2: re-opened from the adapter, the store equals the store before");
  it.todo(
    "S2: the snapshot: written after 2 s idle, on background and after a pull; every fallback rebuilds from the journal",
  );
});
