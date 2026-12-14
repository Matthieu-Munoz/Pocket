// An HTML page in Android's print dialog on the paper it asks for: the local
// `PocketPrint` module (android/…/PocketPrintModule.kt). expo-print gives the
// dialog no paper, so it would start on the phone's default (Letter on an
// en-US phone); the recovery kit is A4. Absent on the web and in unit tests.
import { requireOptionalNativeModule } from "expo";

export type PrintedPage = { html: string; jobName: string; paper: "A4" };

type Native = {
  printPage(html: string, jobName: string, paper: string): Promise<void>;
};

const native = requireOptionalNativeModule<Native>("PocketPrint");

/** Opens the print dialog on `page`; rejects when the phone can't print. */
export async function printPage(page: PrintedPage): Promise<void> {
  if (!native) throw new Error("PocketPrint: not on this platform");
  await native.printPage(page.html, page.jobName, page.paper);
}
