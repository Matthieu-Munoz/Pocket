"use client";

import { ApiError, type User } from "@pocket/shared";
import { useRouter } from "next/navigation";
import { type ComponentProps, useEffect, useState } from "react";
import { signInHref } from "@/app/connexion/next-path";
import { api } from "@/lib/api";
import { Reveal } from "@/ui/system/reveal";
import { ACCOUNT_COPY as C } from "./account-copy";
import { SignOutDialog, useLateDialog } from "./account-section";
import { Bone } from "./bone";
import { ListRow } from "./list-row";

const loadDelete = () => import("./delete-account-dialog");

/** _Supprimer ton compte ?_, fetched as its row shows. */
function DeleteAccountDialog(
  props: ComponentProps<
    Awaited<ReturnType<typeof loadDelete>>["DeleteAccountDialog"]
  >,
) {
  const late = useLateDialog(loadDelete, props);
  return late ? (
    <late.is.DeleteAccountDialog {...props} open={late.open} />
  ) : null;
}

type Action = "signOut" | "signOutEverywhere" | "delete";

/**
 * The body of Réglages' _Compte Google_ (settings.md § Compte Google), the
 * last section: the signed-in account (from `GET auth/session`), then _Se déconnecter_,
 * _Se déconnecter partout_ and _Supprimer mon compte_ with their dialogs.
 * The sign-out dialog counts the changes this browser's store hasn't sent
 * when it opens, and again before the session ends.
 */
export function AccountSection() {
  const [user, setUser] = useState<User | null>(null);
  const [open, setOpen] = useState<Action | null>(null);

  useEffect(() => {
    let live = true;
    api.authSession().then(
      (session) => {
        if (live) setUser(session.user);
      },
      (error: unknown) => {
        // The session ended since the page opened: sign in again, then back.
        if (live && error instanceof ApiError && error.status === 401) {
          window.location.assign(signInHref("/settings", { expired: true }));
        }
      },
    );
    return () => {
      live = false;
    };
  }, []);

  const router = useRouter();
  const close = () => setOpen(null);
  const showWords = () => {
    close();
    router.push("/phrase");
  };
  return (
    <>
      <AccountView user={user} onAction={setOpen} />
      <SignOutDialog
        open={open === "signOut" || open === "signOutEverywhere"}
        everywhere={open === "signOutEverywhere"}
        onClose={close}
        onShowWords={showWords}
      />
      <DeleteAccountDialog
        open={open === "delete"}
        onClose={close}
        onShowWords={showWords}
      />
    </>
  );
}

/** The account's picture, name and address, then its three actions. */
export function AccountView({
  user,
  onAction,
}: {
  /** Null while `GET auth/session` answers. */
  user: User | null;
  onAction: (action: Action) => void;
}) {
  return (
    <div className="flex flex-col">
      <div
        className="flex min-h-14 items-center gap-4 px-4 py-3"
        aria-busy={user === null || undefined}
      >
        <Reveal
          show
          fade
          swap={user ? "account" : "wait"}
          className="flex min-w-0 items-center gap-4"
        >
          {user ? (
            <>
              <Avatar user={user} />
              <div className="flex min-w-0 flex-col">
                <p className="text-body-large text-on-surface">{user.name}</p>
                <p className="break-all text-body-medium text-on-surface-variant">
                  {user.email}
                </p>
              </div>
            </>
          ) : (
            <div
              aria-hidden
              data-skeleton=""
              className="flex min-w-0 items-center gap-4"
            >
              <div className="size-10 shrink-0 rounded-full bg-surface-container-high" />
              <div className="flex min-w-0 flex-col">
                <p className="text-body-large">
                  <Bone>{"0".repeat(8)}</Bone>
                </p>
                {/* As long as most addresses: two lines where they take two. */}
                <p className="break-all text-body-medium">
                  <Bone>{"0".repeat(16)}</Bone>
                </p>
              </div>
            </div>
          )}
        </Reveal>
      </div>
      <div className="flex flex-col">
        <ListRow
          icon="logout"
          writes
          aria-haspopup="dialog"
          onClick={() => onAction("signOut")}
        >
          {C.signOut}
        </ListRow>
        <ListRow
          icon="devices"
          writes
          aria-haspopup="dialog"
          onClick={() => onAction("signOutEverywhere")}
        >
          {C.signOutEverywhere}
        </ListRow>
        <ListRow
          icon="person_remove"
          writes
          aria-haspopup="dialog"
          onClick={() => onAction("delete")}
        >
          {C.deleteAccount}
        </ListRow>
      </div>
    </div>
  );
}

/** Google's picture, or the name's initial on a neutral disc. */
function Avatar({ user }: { user: User }) {
  if (user.pictureUrl) {
    return (
      // biome-ignore lint/performance/noImgElement: Google's own picture URL; next/image would proxy it through the server.
      <img
        src={user.pictureUrl}
        alt=""
        width={40}
        height={40}
        referrerPolicy="no-referrer"
        className="size-10 shrink-0 rounded-full bg-surface-container-high"
      />
    );
  }
  return (
    <span
      aria-hidden
      className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary-container text-title-medium text-on-secondary-container"
    >
      {user.name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}
