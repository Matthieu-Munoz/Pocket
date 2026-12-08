// Tags (roadmap §2.2 `tags`; phase 2 plan, Decisions: tags). Names are unique
// case-insensitively and keep the first spelling used; transactions create
// them (services/transactions.ts).
import "server-only";
import { schema, sql } from "@pocket/db";
import type { Tag } from "@pocket/shared";
import type { DbOrTx } from "@/server/api";

const { tags, transactionTags } = schema;

/**
 * Every tag, last used first (the newest link to a transaction), then the
 * unused ones; ties by name. Add's recent tags are the first ones.
 */
export async function listTags(db: DbOrTx): Promise<Tag[]> {
  const lastUse = sql`(select max(${transactionTags.createdAt}) from ${transactionTags} where ${transactionTags.tagId} = ${tags.id})`;
  return db
    .select()
    .from(tags)
    .orderBy(
      sql`${lastUse} desc nulls last`,
      sql`lower(${tags.name})`,
      tags.name,
    );
}
