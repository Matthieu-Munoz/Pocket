"use client";

import { useEffect, useRef } from "react";
import { cx } from "@/ui/system/cx";
import { googleButtonWidth, newNonce } from "./sign-in-flow";

/** The slice of Google Identity Services' `google.accounts.id` the page uses. */
type GoogleId = {
  initialize(config: {
    client_id: string;
    callback: (response: { credential?: string }) => void;
    nonce: string;
  }): void;
  renderButton(
    parent: HTMLElement,
    options: {
      type: "standard";
      theme: "outline";
      size: "large";
      text: "continue_with";
      shape: "pill";
      logo_alignment: "left";
      width: number;
      locale: string;
    },
  ): void;
};

type WithGoogle = { google?: { accounts?: { id?: GoogleId } } };

export const GSI_SRC = "https://accounts.google.com/gsi/client";

let loading: Promise<GoogleId> | null = null;

/** Loads Google's script once per page; a failure lets the next try load it again. */
function loadGoogle(): Promise<GoogleId> {
  const ready = () => (window as WithGoogle).google?.accounts?.id;
  const loaded = ready();
  if (loaded) return Promise.resolve(loaded);
  loading ??= new Promise<GoogleId>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = GSI_SRC;
    script.async = true;
    script.onload = () => {
      const id = ready();
      if (id) resolve(id);
      else reject(new Error("Google Identity Services didn't start"));
    };
    script.onerror = () => {
      script.remove();
      reject(new Error("Google Identity Services didn't load"));
    };
    document.head.append(script);
  }).catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
}

/**
 * _Continuer avec Google_: Google's own button (sign-in.md § Web layout:
 * white, outlined, the G, in both themes), drawn by Google Identity Services
 * in its popup mode. `onCredential` gets the ID token and the nonce it was
 * asked with; `onUnavailable` runs when Google's script can't load.
 */
export function GoogleButton({
  clientId,
  disabled,
  onCredential,
  onUnavailable,
}: {
  clientId: string;
  disabled: boolean;
  onCredential: (idToken: string, nonce: string) => void;
  onUnavailable: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  // The latest handlers, so the button is drawn once per client id.
  const handlers = useRef({ onCredential, onUnavailable });
  handlers.current = { onCredential, onUnavailable };

  useEffect(() => {
    let live = true;
    const nonce = newNonce();
    loadGoogle().then(
      (id) => {
        const parent = box.current;
        if (!live || !parent) return;
        id.initialize({
          client_id: clientId,
          nonce,
          callback: ({ credential }) => {
            if (credential) handlers.current.onCredential(credential, nonce);
          },
        });
        id.renderButton(parent, {
          type: "standard",
          theme: "outline",
          size: "large",
          text: "continue_with",
          shape: "pill",
          logo_alignment: "left",
          width: googleButtonWidth(parent.clientWidth),
          locale: "fr",
        });
      },
      () => {
        if (live) handlers.current.onUnavailable();
      },
    );
    return () => {
      live = false;
    };
  }, [clientId]);

  return (
    <div
      ref={box}
      data-google-button=""
      aria-busy={disabled || undefined}
      className={cx(
        // Google's large button is 44 px tall: the space is kept while it loads.
        "flex min-h-11 w-full justify-center",
        disabled && "pointer-events-none opacity-38",
      )}
    />
  );
}
