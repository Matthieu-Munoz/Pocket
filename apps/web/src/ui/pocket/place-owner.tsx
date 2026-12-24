"use client";

import { useEffect } from "react";
import { useLocalPocketId } from "@/local/react";
import { ownPlaces } from "./return-place";

/** What this tab keeps to come back to is of the Pocket it shows. */
export function PlaceOwner() {
  const pocketId = useLocalPocketId();
  useEffect(() => {
    if (pocketId) ownPlaces(pocketId);
  }, [pocketId]);
  return null;
}
