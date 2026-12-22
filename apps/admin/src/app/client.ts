import {
  startAuthentication,
  startRegistration,
} from "@simplewebauthn/browser";
import { useEffect, useState } from "react";
import { type Command, pathFor } from "../commands";

type RequestOptions = Parameters<typeof startAuthentication>[0]["optionsJSON"];
type CreateOptions = Parameters<typeof startRegistration>[0]["optionsJSON"];
type Ceremony<T> = { id: string; options: T };
export async function api<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(`/api/admin/${path}`, {
    cache: "no-store",
    redirect: "error",
    ...(body === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
  });
  if (!r.ok) {
    if (r.status === 401) window.dispatchEvent(new Event("locked"));
    throw new Error(
      r.status === 403
        ? "Accès refusé. Vérifiez votre identité et réessayez."
        : r.status === 409
          ? "La situation a changé. Actualisez la page."
          : r.status === 400
            ? "Vérifiez les informations saisies."
            : "Service indisponible. Réessayez dans un instant.",
    );
  }
  window.dispatchEvent(new Event("admin-response"));
  return r.json();
}
async function enroll(
  ceremony: Ceremony<CreateOptions>,
  operation: "enroll" | "extra",
) {
  const response = await startRegistration({ optionsJSON: ceremony.options });
  await api("auth/finish", { operation, proof: { id: ceremony.id, response } });
}
export async function unlock(code?: string) {
  if (code) return enroll(await api("auth/begin", { code }), "enroll");
  const { id, options } = await api<Ceremony<RequestOptions>>("auth/begin", {});
  await api("auth/finish", {
    operation: "login",
    proof: {
      id,
      response: await startAuthentication({ optionsJSON: options }),
    },
  });
}
export async function authorize(command: Command) {
  const { id, options } = await api<Ceremony<RequestOptions>>("auth/begin", {
    command,
  });
  const response = await startAuthentication({ optionsJSON: options });
  const result = await api<{ extra?: Ceremony<CreateOptions> }>(
    pathFor(command),
    { command, proof: { id, response } },
  );
  if (result.extra) await enroll(result.extra, "extra");
  if (command.type === "remove_key") window.dispatchEvent(new Event("locked"));
}
export function message(e: unknown) {
  return e instanceof Error && e.name === "Error"
    ? e.message
    : "Vérification interrompue. Réessayez ou rechargez la page.";
}
export function date(d: string | null, short = false) {
  return d
    ? new Date(d).toLocaleString("fr-FR", {
        timeZone: "Europe/Paris",
        day: "numeric",
        month: "short",
        ...(short
          ? {}
          : { year: "numeric", hour: "2-digit", minute: "2-digit" }),
      })
    : "Inconnu";
}
export const number = (n: number) =>
  n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
export function size(bytes: number) {
  const i =
    bytes > 0 ? Math.min(4, Math.floor(Math.log(bytes) / Math.log(1024))) : 0;
  return `${number(bytes / 1024 ** i)} ${["o", "Ko", "Mo", "Go", "To"][i]}`;
}
export const paris = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" }).format(
    new Date(),
  );
export function period(n: number) {
  const to = paris();
  return {
    from: new Date(Date.parse(to) - (n - 1) * 86400000)
      .toISOString()
      .slice(0, 10),
    to,
  };
}
export function usePage<T>(
  path: string,
  revision: number,
): { data?: T; error?: string } {
  const [result, set] = useState<{ key: string; data?: T; error?: string }>();
  const key = `${path}|${revision}`;
  useEffect(() => {
    let current = true;
    api<T>(path)
      .then((data) => {
        if (current) set({ key, data });
      })
      .catch((e) => {
        if (current) set({ key, error: message(e) });
      });
    return () => {
      current = false;
    };
  }, [path, key]);
  return result?.key === key ? result : {};
}

export function failureSummary(failures: number, attempts: number) {
  if (!attempts) return "Aucune mesure";
  const percent = (100 * failures) / attempts;
  if (percent > 0 && percent < 0.1) return "< 0,1 % des requêtes";
  if (percent > 99.9 && percent < 100) return "> 99,9 % des requêtes";
  return `${number(percent)} % des requêtes`;
}
