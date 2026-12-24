// Confirms the key of a Pocket from before key proofs (security round, SD2).
// Run by the operator, on the server:
//
//   node --env-file-if-exists=../../.env scripts/confirm-key.ts list <pocketId>
//   node --env-file-if-exists=../../.env scripts/confirm-key.ts list all-unconfirmed
//   node --env-file-if-exists=../../.env scripts/confirm-key.ts set <pocketId> <deviceId>
//   node --env-file-if-exists=../../.env scripts/confirm-key.ts replace <pocketId> <deviceId>
//
// `list` shows the recovery envelope's writer and each device with the start
// of the key verifier it claims; `set` makes one device's claim the Pocket's
// key, only when it has none. Until then the Pocket syncs, but its words,
// its key and its data home can't change. `replace` puts another device's
// claim in place of the key on record: a wrong `set`, or an owner whose
// phone can't take its budget back by itself. Both ask to type the claim
// when it isn't the envelope writer's. Nothing printed is a secret: a
// verifier opens nothing.
import { registerHooks } from "node:module";
import { createInterface } from "node:readline";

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
const { confirmClaim, listClaims, previewClaim, shownLabel } = await import(
  "../src/server/keys/confirm-key"
);
type PocketId = Parameters<typeof confirmClaim>[2];

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const [command, pocketId = "", deviceId = ""] = process.argv.slice(2);
const listing =
  command === "list" && (pocketId === "all-unconfirmed" || UUID.test(pocketId));
const choosing =
  (command === "set" || command === "replace") &&
  UUID.test(pocketId) &&
  UUID.test(deviceId);
if (!listing && !choosing) {
  console.error(
    "usage: confirm-key.ts list <pocketId|all-unconfirmed>\n       confirm-key.ts set <pocketId> <deviceId>\n       confirm-key.ts replace <pocketId> <deviceId>",
  );
  process.exit(2);
}
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}

/** The line typed on the terminal; empty once the input ends. */
async function typeLine(question: string): Promise<string> {
  const lines = createInterface({ input: process.stdin });
  process.stdout.write(question);
  try {
    for await (const line of lines) return line;
    return "";
  } finally {
    lines.close();
  }
}

const db = createDb(url, { max: 1 });
try {
  if (command === "set" || command === "replace") {
    const ids = [pocketId as PocketId, deviceId as PocketId] as const;
    const seen = await previewClaim(db, command, ...ids);
    let refusal: string | null = seen.ok ? null : seen.reason;
    if (seen.ok) {
      let typed: string | null = null;
      if (seen.ask !== null) {
        console.log(seen.ask);
        typed = await typeLine(`Type ${seen.claim} to go on: `);
        console.log("");
      }
      const done = await confirmClaim(db, command, ...ids, {
        claim: seen.claim,
        typed,
      });
      if (done.ok) console.log(`done: ${pocketId} has key ${done.claim}`);
      else refusal = done.reason;
    }
    if (refusal !== null) {
      console.error(`nothing changed: ${refusal}`);
      process.exitCode = 1;
    }
  } else {
    const found = await listClaims(db, pocketId as PocketId);
    for (const pocket of found) {
      console.log(
        `\nPocket ${pocket.id}  sync ${pocket.syncMode}  key ${pocket.key ?? "not confirmed"}`,
      );
      console.log(
        pocket.envelope
          ? `  recovery envelope written by ${pocket.envelope.writtenBy ?? "a device not on record"} on ${pocket.envelope.at.toISOString()}`
          : "  no recovery envelope",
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
        : `
None of this proves whose a device is: it chooses its own name, any signed-in
device can claim a key and write rows, and several devices sharing a claim may
all be one person's, the owner's or not. Ask the owner when each device was
added and which one made the recovery words, and compare with the creation
dates and the envelope's writer.`,
    );
  }
} finally {
  await db.$client.end();
}
