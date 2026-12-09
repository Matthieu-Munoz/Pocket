// Before /add renders: an edit of a transaction Add can't open is an HTTP
// 404 (add.md § Routes). Pages stream their shell with a 200 under Cache
// Components, so a notFound() in the page comes too late for the status;
// this check runs before the response starts (Next's loading.js § Status
// codes). It reads one row straight from the database: `@/server` modules
// are `server-only`, which Proxy can't import.
import { createDb, type Db, schema, sql } from "@pocket/db";
import { idSchema } from "@pocket/shared";
import { type NextRequest, NextResponse } from "next/server";

export const config = { matcher: "/add" };

const globalForProxy = globalThis as unknown as { proxyDb?: Db };

function db(): Db {
  globalForProxy.proxyDb ??= createDb(String(process.env.DATABASE_URL));
  return globalForProxy.proxyDb;
}

/** A live transaction Add edits (not an adjustment: add.md § Edit mode). */
async function editable(id: string): Promise<boolean> {
  const t = schema.transactions;
  const [row] = await db()
    .select({ type: t.type })
    .from(t)
    .where(sql`${t.id} = ${id} and ${t.deletedAt} is null`);
  return row !== undefined && row.type !== "adjustment";
}

export async function proxy(request: NextRequest) {
  const edit = request.nextUrl.searchParams.getAll("edit")[0];
  if (edit === undefined) return NextResponse.next();
  if (idSchema.safeParse(edit).success && (await editable(edit))) {
    return NextResponse.next();
  }
  // No route answers there: the app's not-found page, with a 404.
  return NextResponse.rewrite(new URL("/add/introuvable", request.url));
}
