// GET /pocket.apk: the Android app, public like every route (no login for now).
// The APK holds no secrets. HEAD has its own handler: the same headers, and
// the file stays closed.
import { connection } from "next/server";
import { APK_FILE, apkResponse } from "@/server/apk";

export async function GET() {
  await connection(); // the file changes without a redeploy: read it per request
  return apkResponse(APK_FILE, "GET");
}

export async function HEAD() {
  await connection();
  return apkResponse(APK_FILE, "HEAD");
}
