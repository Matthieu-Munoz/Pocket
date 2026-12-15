import type { AppProps } from "next/app";
import "@/app/globals.css";
// The fonts' rules: the document (_document.tsx) only names their classes.
import "@/app/fonts";

/** Only the 500 page is a page here (500.tsx): the site is in `app/`. */
export default function PagesApp({ Component, pageProps }: AppProps) {
  return <Component {...pageProps} />;
}
