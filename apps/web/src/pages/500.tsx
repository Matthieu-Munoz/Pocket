import Head from "next/head";
import { ServerErrorPage } from "@/ui/pocket/server-error";

/**
 * What the server sends when it fails before a page starts (ledger C-1;
 * Next's custom-error.md § 500 Page: only the Pages Router can name this
 * page). Built once, with no request's nonce, so the pages' policy refuses
 * its inline scripts: it works without them.
 */
export default function ServerError() {
  return (
    <>
      <Head>
        <title>Pocket</title>
      </Head>
      <ServerErrorPage />
    </>
  );
}
