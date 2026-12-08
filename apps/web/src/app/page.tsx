import { redirect } from "next/navigation";

// Home arrives in Phase 3; until then the app opens on the plan.
export default function Home() {
  redirect("/plan");
}
