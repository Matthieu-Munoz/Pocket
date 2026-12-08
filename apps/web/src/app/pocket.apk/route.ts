// GET /pocket.apk: the Android app, public like every route (no login for now).
// The APK holds no secrets.
import { connection } from "next/server";
import { apkResponse } from "@/server/apk";

export async function GET() {
  await connection(); // the file changes without a redeploy: read it per request
  return apkResponse();
}
