import type { NextRequest } from "next/server";
import {
  configSchema,
  cookieName,
  database,
  identity,
  Rejected,
} from "../../../../server/access";
import { dispatch, failure } from "../../../../server/handler";

export const dynamic = "force-dynamic";
async function route(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  try {
    const cfg = configSchema.safeParse(process.env);
    if (!cfg.success) throw new Rejected(503);
    const subject = await identity(req.headers, cfg.data);
    return await dispatch(
      req,
      (await context.params).path.join("/"),
      database(cfg.data),
      cfg.data,
      subject,
      req.cookies.get(cookieName)?.value ?? "",
    );
  } catch (e) {
    return failure(e);
  }
}

export { route as GET, route as POST };
