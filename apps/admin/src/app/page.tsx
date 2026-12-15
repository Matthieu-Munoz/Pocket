import { connection } from "next/server";
import { Shell } from "./shell";
export default async function Page() {
  await connection();
  return <Shell />;
}
