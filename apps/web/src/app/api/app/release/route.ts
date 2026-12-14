// GET /api/app/release: the published APK's release record, for the Android
// app's update check. 404 when none is published (or it doesn't parse).
import { apiRoutes } from "@pocket/shared";
import { notFound, serviceRoute } from "@/server/api";
import { readRelease } from "@/server/services/release";

export const GET = serviceRoute(
  async () => {
    const release = await readRelease();
    if (!release) throw notFound();
    // Each publish replaces the record in place: never serve a stale one.
    return Response.json(apiRoutes.appRelease.response.parse(release), {
      headers: { "Cache-Control": "no-store" },
    });
  },
  { legacyReadOnly: "public" },
);
