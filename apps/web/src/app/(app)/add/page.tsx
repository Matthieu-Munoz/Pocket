import type { Metadata } from "next";
import { AddFromAddress } from "./add-from-address";

export const metadata: Metadata = { title: "Ajouter" };

/**
 * `/add` loaded directly (a link opened in a new tab, a reload): Add as a
 * page. A soft navigation shows it as a dialog over the current page
 * instead (`@modal/(.)add`).
 */
export default function AddPage() {
  return <AddFromAddress container="page" />;
}
