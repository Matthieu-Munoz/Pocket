import { redirect } from "next/navigation";
import { DEVICES_HREF } from "@/ui/settings/settings-view";

/** /devices, the devices' old page: _Appareils_ is a section of Réglages (devices.md). */
export function GET() {
  redirect(DEVICES_HREF);
}
