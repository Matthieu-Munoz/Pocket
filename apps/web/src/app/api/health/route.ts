import { sql } from "@pocket/db";
import type { Health } from "@pocket/shared";
import { serviceRoute } from "@/server/api";
import { getDb } from "@/server/db";
import { env } from "@/server/env";
import { sessionPool } from "@/server/pools";

/** 200 with the database up, 503 `degraded` when it doesn't answer. */
export const GET = serviceRoute(
  async () => {
    let db: Health["db"] = "ok";
    try {
      await sessionPool(getDb()).execute(sql`select 1`);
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
  },
  { legacyReadOnly: "public" },
);
