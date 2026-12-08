// GET /pocket.apk: the Android app, public like the login page. The path has an
// extension, so proxy.ts doesn't send it to /login; the APK holds no secrets and
// the app still needs the password.
import { connection } from "next/server";
import { apkResponse } from "@/server/apk";

export async function GET() {
  await connection(); // the file changes without a redeploy: read it per request
  return apkResponse();
}
