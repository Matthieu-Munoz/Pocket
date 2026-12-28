import { FIRST_SETUP_STEP, firstRunRedirect } from "@/app/setup/first-run";
import { isTourLater, isTourSeen } from "@/ui/discover/device-store";

/**
 * Where a Pocket whose setup hasn't begun goes in this browser, read as it is
 * asked: the tour, then Premiers pas; null once _Plus tard_ was pressed in
 * this session.
 */
export const firstRunHref = (
  device = { tour: isTourSeen(), later: isTourLater() },
) =>
  device.later
    ? null
    : firstRunRedirect({ step: FIRST_SETUP_STEP, doneAt: null }, device);
