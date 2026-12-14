// Who the legacy tables belong to (design §11.3: `GET legacy/export.json` is
// the owner's only). The legacy tables hold one budget and no user: its owner
// is the account whose email is `POCKET_LEGACY_OWNER`, or, unset, the first
// address of `POCKET_SIGNUP_ALLOWLIST` (the owner's, in this project, design
// §16.18), and who owns their Pocket. Nobody else ever reads or writes them.
import "server-only";
import { type Db, schema, sql } from "@pocket/db";
import type { ApiErrorBody } from "@pocket/shared";
import type { Viewer } from "@/server/auth/viewer";

const { pocketMembers, users } = schema;

/** The legacy owner's email, lower case; null when neither variable names one. */
export function legacyOwnerEmail(): string | null {
  const explicit = process.env.POCKET_LEGACY_OWNER?.trim().toLowerCase();
  if (explicit) return explicit;
  const first = (process.env.POCKET_SIGNUP_ALLOWLIST ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .find((e) => e !== "");
  return first ?? null;
}

/** Whether the viewer is the legacy tables' owner. */
export async function isLegacyOwner(db: Db, viewer: Viewer): Promise<boolean> {
  const owner = legacyOwnerEmail();
  if (!owner) return false;
  const [row] = await db
    .select({ email: users.email, role: pocketMembers.role })
    .from(users)
    .innerJoin(pocketMembers, sql`${pocketMembers.userId} = ${users.id}`)
    .where(
      sql`${users.id} = ${viewer.userId} and ${pocketMembers.pocketId} = ${viewer.pocketId}`,
    );
  return row?.role === "owner" && row.email.trim().toLowerCase() === owner;
}

/** Developer-only (roadmap §2.5): no screen shows it. */
const NOT_OWNER_MESSAGE = "The legacy data is its owner's only";

/** 403 `forbidden`: a signed-in user who isn't the legacy owner. */
export function notLegacyOwner(): Response {
  const body: ApiErrorBody = {
    error: { code: "forbidden", message: NOT_OWNER_MESSAGE },
  };
  return Response.json(body, { status: 403 });
}
