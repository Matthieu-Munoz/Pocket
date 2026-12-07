import { sql } from "@pocket/db";
import type { Health } from "@pocket/shared";
import { connection } from "next/server";
import { getDb } from "@/server/db";
import { env } from "@/server/env";

export async function GET() {
  await connection(); // always run at request time

  let db: Health["db"] = "ok";
  try {
    await getDb().execute(sql`select 1`);
  } catch {
    db = "down";
  }

  const body: Health = {
    status: db === "ok" ? "ok" : "degraded",
    db,
    version: env.APP_VERSION,
    time: new Date().toISOString(),
  };
  return Response.json(body, { status: db === "ok" ? 200 : 503 });
}
