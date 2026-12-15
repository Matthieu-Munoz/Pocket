import { Head, Html, Main, NextScript } from "next/document";
import { FONT_VARIABLES } from "@/app/fonts";

/** The 500 page's document (500.tsx), as the root layout draws the site's. */
export default function PagesDocument() {
  return (
    <Html lang="fr" className={FONT_VARIABLES}>
      <Head>
        <meta name="color-scheme" content="light dark" />
      </Head>
      <body className="min-h-dvh">
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
