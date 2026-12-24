// Confirms the key of a Pocket from before key proofs (security round, SD2).
// Run by the operator, on the server:
//
//   node --env-file-if-exists=../../.env scripts/confirm-key.ts list <pocketId>
//   node --env-file-if-exists=../../.env scripts/confirm-key.ts list all-unconfirmed
//   node --env-file-if-exists=../../.env scripts/confirm-key.ts set <pocketId> <deviceId>
//
// `list` shows each device with the start of the key verifier it claims;
// `set` makes one device's claim the Pocket's key, only when it has none.
// Until then the Pocket syncs, but its words, its key and its data home
// can't change. Nothing printed is a secret: a verifier opens nothing.
import { registerHooks } from "node:module";

// Plain Node with type stripping resolves only full paths; the workspace
// packages use extensionless imports (bundler style). Retry with `.ts` and
// `/index.ts`, as scripts/e2e.ts does.
registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      const relative = specifier.startsWith(".") || specifier.startsWith("/");
      const code = (error as { code?: string }).code;
      if (
        !relative ||
        (code !== "ERR_MODULE_NOT_FOUND" &&
          code !== "ERR_UNSUPPORTED_DIR_IMPORT")
      ) {
        throw error;
      }
      for (const suffix of [".ts", "/index.ts"]) {
        try {
          return nextResolve(`${specifier}${suffix}`, context);
        } catch {}
      }
      throw error;
    }
  },
});

const { createDb } = await import("@pocket/db");
const { confirmClaim, listClaims, shownLabel } = await import(
  "../src/server/keys/confirm-key"
);
type PocketId = Parameters<typeof confirmClaim>[1];

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const [command, pocketId = "", deviceId = ""] = process.argv.slice(2);
const listing =
  command === "list" && (pocketId === "all-unconfirmed" || UUID.test(pocketId));
const setting = command === "set" && UUID.test(pocketId) && UUID.test(deviceId);
if (!listing && !setting) {
  console.error(
    "usage: confirm-key.ts list <pocketId|all-unconfirmed>\n       confirm-key.ts set <pocketId> <deviceId>",
  );
  process.exit(2);
}
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}

const db = createDb(url, { max: 1 });
try {
  if (setting) {
    const done = await confirmClaim(
      db,
      pocketId as PocketId,
      deviceId as PocketId,
    );
    if (done.ok) console.log(`confirmed: ${pocketId} has key ${done.claim}`);
    else {
      console.error(`nothing changed: ${done.reason}`);
      process.exitCode = 1;
    }
  } else {
    const found = await listClaims(db, pocketId as PocketId);
    for (const pocket of found) {
      console.log(
        `\nPocket ${pocket.id}  sync ${pocket.syncMode}  key ${pocket.confirmed ? "confirmed" : "not confirmed"}`,
      );
      for (const d of pocket.devices) {
        console.log(
          `  ${d.id}  ${d.platform}  ${d.state}  key ${d.claim ?? "none"}  rows ${d.rows}  created ${d.createdAt.toISOString()}  seen ${d.lastSeenAt.toISOString()}  ${shownLabel(d.label)}`,
        );
      }
    }
    console.log(
      found.length === 0
        ? "No such Pocket."
        : "\nEach device chooses its own name, and any signed-in device can claim a key: a name proves nothing. Compare the creation dates with when each device was really added, and the claims with each other. The owner's devices share one.",
    );
  }
} finally {
  await db.$client.end();
}
