"use client";

import { IconButton } from "@/ui/system/icon-button";

/**
 * The × at the top end of a pocket that leaves a reading (_Tout afficher_,
 * _Revenir à la vue d’ensemble_; findings ledger RC11): the kit's icon
 * button, with its state layer, tooltip and 48dp target, in the pocket's own
 * ink (on-brand on the brand pocket, ink on a future one).
 */
export function PocketClose({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <IconButton
      icon="close"
      label={label}
      onClick={onClick}
      className="absolute! end-1 top-1 z-1 text-current!"
    />
  );
}
