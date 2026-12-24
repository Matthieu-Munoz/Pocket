import { colors } from "@pocket/tokens";
import type { MetadataRoute } from "next";

/**
 * Pocket installed from the browser (SY-67): its own window, on Accueil. The
 * icons are the app's (`icon.svg`), as pictures; the full-bleed one is for a
 * system that cuts its own shape.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Pocket",
    short_name: "Pocket",
    description: "Ton budget personnel",
    lang: "fr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: colors.light.surface,
    theme_color: colors.light.surface,
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
