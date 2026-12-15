import "./globals.css";
import type { ReactNode } from "react";
export const metadata = {
  title: "Pocket · Administration",
  robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
