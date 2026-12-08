"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/ui/system/button";
import { IconButton } from "@/ui/system/icon-button";
import { TextField } from "@/ui/system/text-field";
import { loginFailure, validatePassword } from "./login-state";
import { safeNextPath } from "./next-path";

const EXPIRED = "Ta session a expiré. Reconnecte-toi.";

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNextPath(params.get("next"));
  const expired = params.get("expired") === "1";

  const field = useRef<HTMLInputElement>(null);
  const formErrorId = useId();
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [lockedUntil, setLockedUntil] = useState<number | null>(null);
  // Bumped to select the field once it is editable again (wrong password).
  const [selectRequest, setSelectRequest] = useState(0);

  useEffect(() => {
    if (selectRequest === 0) return;
    field.current?.focus();
    field.current?.select();
  }, [selectRequest]);

  // Too many attempts: the button comes back when Retry-After has passed.
  useEffect(() => {
    if (lockedUntil === null) return;
    const timer = setTimeout(
      () => setLockedUntil(null),
      Math.max(0, lockedUntil - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [lockedUntil]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || lockedUntil !== null) return;
    const invalid = validatePassword(password);
    if (invalid) {
      setFieldError(invalid);
      field.current?.focus();
      return;
    }
    setSubmitting(true);
    setFieldError(null);
    setFormError(null);
    try {
      await api.authLogin({ body: { password, client: "web" } });
      // Stay in the submitting state while the next page loads.
      router.replace(next);
    } catch (error) {
      const failure = loginFailure(error, Date.now());
      setSubmitting(false);
      if ("formError" in failure) {
        setFormError(failure.formError);
      } else {
        setFieldError(failure.fieldError);
        if ("lockedUntil" in failure) setLockedUntil(failure.lockedUntil);
        else setSelectRequest((n) => n + 1);
      }
    }
  }

  return (
    <form onSubmit={submit} noValidate className="mt-10 flex w-full flex-col">
      {expired ? (
        <p className="mb-4 text-body-medium text-on-surface-variant">
          {EXPIRED}
        </p>
      ) : null}
      <TextField
        ref={field}
        label="Mot de passe"
        name="password"
        type={visible ? "text" : "password"}
        autoComplete="current-password"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        // Focus starts in the field (screens/login.md § Web keyboard).
        autoFocus
        readOnly={submitting}
        value={password}
        onChange={(event) => {
          setPassword(event.target.value);
          if (fieldError && lockedUntil === null) setFieldError(null);
        }}
        errorText={fieldError}
        errorLive="assertive"
        trailing={
          <IconButton
            icon={visible ? "visibility_off" : "visibility"}
            label={
              visible ? "Masquer le mot de passe" : "Afficher le mot de passe"
            }
            noTooltip
            onClick={() => setVisible((v) => !v)}
          />
        }
      />
      <Button
        type="submit"
        fullWidth
        className="mt-6"
        loading={submitting}
        disabled={lockedUntil !== null}
        aria-describedby={formError ? formErrorId : undefined}
      >
        {formError ? "Réessayer" : "Se connecter"}
      </Button>
      <p
        id={formErrorId}
        aria-live="assertive"
        className="mt-2 min-h-4 px-4 text-center text-body-small text-on-surface-variant"
      >
        {formError}
      </p>
    </form>
  );
}
