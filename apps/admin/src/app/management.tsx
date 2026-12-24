import {
  type ColumnDef,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { ArrowRight, KeyRound, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { Command } from "../commands";
import type {
  Approval,
  Audit,
  Key,
  Overview,
  Person,
  Policy,
  Profile,
} from "../contracts";
import { api, date, message, size, usePage } from "./client";
import { Lines } from "./reports";
import type { Ask } from "./shell";

const status = (p: Person) =>
  [
    p.suspended_at ? "Suspendu" : "",
    p.deletion_requested_at ? "Suppression en cours" : "",
  ]
    .filter(Boolean)
    .join(" · ") || "Actif";
function DirectoryTable({
  people,
  open,
}: {
  people: Person[];
  open: (id: string) => void;
}) {
  const columns = useMemo<ColumnDef<Person>[]>(
    () => [
      {
        header: "Utilisateur",
        accessorKey: "email",
        cell: ({ row: { original: p } }) => (
          <button type="button" className="link" onClick={() => open(p.id)}>
            <span>
              {p.name || "Sans nom"}
              <small>{p.email}</small>
            </span>
          </button>
        ),
      },
      {
        header: "Inscription",
        accessorKey: "created_at",
        cell: ({ row }) => date(row.original.created_at, true),
      },
      {
        header: "Dernière visite",
        accessorKey: "seen_at",
        cell: ({ row }) => date(row.original.seen_at),
      },
      {
        header: "État",
        id: "state",
        cell: ({ row }) => (
          <span className="badge">{status(row.original)}</span>
        ),
      },
    ],
    [open],
  );
  const table = useReactTable({
    data: people,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });
  return (
    <div className="scroll">
      <table>
        <thead>
          {table.getHeaderGroups().map((g) => (
            <tr key={g.id}>
              {g.headers.map((h) => (
                <th key={h.id}>
                  {flexRender(h.column.columnDef.header, h.getContext())}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.map((r) => (
            <tr key={r.id}>
              {r.getVisibleCells().map((c) => (
                <td key={c.id}>
                  {flexRender(c.column.columnDef.cell, c.getContext())}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!people.length && <p>Aucun utilisateur trouvé.</p>}
    </div>
  );
}
function Pagination({
  pages,
  move,
  next,
}: {
  pages: string[];
  move: (pages: string[]) => void;
  next?: string;
}) {
  return (
    <div className="spread pager">
      <button
        type="button"
        disabled={!pages.length}
        onClick={() => move(pages.slice(0, -1))}
      >
        Précédent
      </button>
      <small>Page {pages.length + 1}</small>
      <button
        type="button"
        disabled={!next}
        onClick={() => next && move([...pages, next])}
      >
        Suivant
      </button>
    </div>
  );
}
export function Directory({
  revision,
  open,
}: {
  revision: number;
  open: (id: string) => void;
}) {
  const [q, setQ] = useState(""),
    [state, setState] = useState("all"),
    [pages, move] = useState<string[]>([]),
    [people, set] = useState<Person[]>(),
    [error, fail] = useState("");
  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => {
      fail("");
      set(undefined);
      api<Person[]>("users", { search: { q, state, before: pages.at(-1) } })
        .then((data) => {
          if (current) set(data);
        })
        .catch((e) => {
          if (current) fail(message(e));
        });
    }, 200);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [q, state, pages]);
  return (
    <section key={revision}>
      <div className="spread">
        <label className="picker">
          <Search size={17} />
          <input
            aria-label="Rechercher"
            placeholder="Nom, e-mail ou identifiant"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              move([]);
            }}
          />
        </label>
        <select
          aria-label="État"
          value={state}
          onChange={(e) => {
            setState(e.target.value);
            move([]);
          }}
        >
          <option value="all">Tous les états</option>
          <option value="active">Actifs</option>
          <option value="suspended">Suspendus</option>
          <option value="pending">Suppression en cours</option>
        </select>
      </div>
      {people ? (
        <>
          <DirectoryTable people={people.slice(0, 25)} open={open} />
          <Pagination
            pages={pages}
            move={move}
            next={people.length > 25 ? people[24].id : undefined}
          />
        </>
      ) : (
        <p>{error || "Recherche…"}</p>
      )}
    </section>
  );
}
const actions: Record<string, string> = {
  suspend: "Suspendre",
  restore: "Rétablir l’accès",
  request_delete: "Programmer la suppression",
  cancel_delete: "Annuler la suppression",
  end_all: "Fermer toutes les sessions",
  end_session: "Fermer la session",
  profile: "Consultation du compte",
  search: "Recherche d’utilisateurs",
  overview: "Consultation de la vue d’ensemble",
  login: "Connexion",
  enroll: "Première clé",
  add_key: "Autorisation d’ajout de clé",
  extra: "Nouvelle clé",
  remove_key: "Retrait de clé",
  "approval.add": "Ajout à la liste",
  "approval.remove": "Retrait de la liste",
  authentication: "Authentification",
  refusals_limit: "Limite de refus atteinte",
  account: "Action sur un compte",
  approval: "Gestion des invitations",
  registration: "Politique d’inscription",
};
const modes = { closed: "Fermées", invite: "Sur invitation", open: "Ouvertes" };
const reasonLabel: Record<string, string> = {
  support: "Assistance",
  security: "Sécurité",
  verified_request: "Demande vérifiée",
};
function logLabel(action: string) {
  const [, mode, limit] = action.split(".");
  return (
    actions[action] ??
    (mode
      ? `Inscriptions · ${modes[mode as Policy["mode"]]} · ${limit}`
      : action)
  );
}
function Log({ rows, open }: { rows: Audit[]; open?: (id: string) => void }) {
  return rows.length ? (
    rows.map((r) => (
      <div className="item spread" key={r.id}>
        <span>
          {logLabel(r.action)}
          {r.outcome !== "ok" ? " · Refusé" : ""}
          <small>
            {date(r.at)}
            {r.reason ? ` · ${reasonLabel[r.reason]}` : ""}
          </small>
        </span>
        {open && r.target && (
          <button
            type="button"
            className="link"
            onClick={() => open(r.target as string)}
          >
            Compte <ArrowRight size={16} />
          </button>
        )}
      </div>
    ))
  ) : (
    <p>Aucune opération enregistrée.</p>
  );
}
type Account = Extract<Command, { type: "account" }>;
export function Details({
  id,
  revision,
  ask,
}: {
  id: string;
  revision: number;
  ask: Ask;
}) {
  const { data: d, error } = usePage<Profile>(`users/${id}`, revision);
  const [reason, setReason] = useState<Account["reason"]>("support");
  const [note, setNote] = useState("");
  if (!d) return <p>{error ?? "Chargement…"}</p>;
  const p = d.user;
  const act = (op: Account["op"], session?: string) =>
    ask(
      { type: "account", id, op, reason, session },
      actions[op],
      p.email +
        " · " +
        reasonLabel[reason] +
        ". " +
        (op === "request_delete"
          ? "Toutes les sessions seront fermées. Suppression du compte et de la copie chiffrée dans 30 jours."
          : op === "suspend"
            ? "Toutes les sessions seront fermées et les connexions bloquées."
            : "Les données locales resteront sur les appareils."),
    );
  const due = p.deletion_requested_at
    ? new Date(
        Date.parse(p.deletion_requested_at) + 30 * 86400000,
      ).toISOString()
    : null;
  const diagnostic = [
    `État · ${status(p)}`,
    ...d.storage.map((s) => `${s.sync_mode} · ${size(s.bytes)}`),
    ...d.devices.map((v) =>
      [
        v.platform,
        v.app_version ?? "?",
        date(v.last_seen_at),
        v.revoked_at
          ? "Retiré"
          : v.stopped_at
            ? "Arrêté"
            : v.caught_up === null
              ? "Local"
              : v.caught_up
                ? "À jour"
                : "En attente",
      ].join(" · "),
    ),
  ].join("\n");
  return (
    <>
      <section>
        <h2>
          {p.name} · {p.email}
        </h2>
        <Lines
          items={{
            Identifiant: id,
            État: status(p),
            Création: date(p.created_at),
            Connexion: date(p.last_sign_in_at),
            "Dernière visite": date(p.seen_at),
            Stockage:
              d.storage
                .map((s) => `${s.sync_mode} · ${size(s.bytes)}`)
                .join(", ") || "Inconnu",
            ...(due ? { "Suppression prévue": date(due) } : {}),
          }}
        />
      </section>
      <div className="split">
        <section>
          <div className="spread">
            <h2>Appareils et synchronisation</h2>
            <button
              type="button"
              onClick={() =>
                navigator.clipboard.writeText(diagnostic).then(
                  () => setNote("Diagnostic copié sans identité."),
                  () => setNote("Copie indisponible."),
                )
              }
            >
              Copier le diagnostic
            </button>
          </div>
          {note && <p role="status">{note}</p>}
          {d.devices.map((v) => (
            <div className="item spread" key={v.id}>
              <span>
                {v.platform} · {v.app_version ?? "Version inconnue"}
                <small>{date(v.last_seen_at)}</small>
              </span>
              <b>
                {v.revoked_at
                  ? "Retiré"
                  : v.stopped_at
                    ? "Arrêté"
                    : v.caught_up === null
                      ? "Local"
                      : v.caught_up
                        ? "À jour"
                        : "En attente"}
              </b>
            </div>
          ))}
          {!d.devices.length && <p>Aucun appareil.</p>}
        </section>
        <section>
          <h2>Sessions en cours</h2>
          {d.connections.map((c) => (
            <div className="item spread" key={c.id}>
              <span>
                {c.client} · {c.device_id?.slice(-6) ?? "Non associé"}
                <small>Expiration le {date(c.expires_at)}</small>
              </span>
              <button type="button" onClick={() => act("end_session", c.id)}>
                Fermer
              </button>
            </div>
          ))}
          {d.connections.length ? (
            <button type="button" onClick={() => act("end_all")}>
              Tout déconnecter
            </button>
          ) : (
            <p>Aucune session.</p>
          )}
        </section>
      </div>
      <section>
        <h2>Gestion du compte</h2>
        <p>
          Vérifiez l’identité du demandeur avant toute intervention sur la
          suppression. Les copies locales restent sur les appareils.
        </p>
        <div className="row">
          <label>
            Motif{" "}
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value as Account["reason"])}
            >
              {Object.entries(reasonLabel).map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={() => act(p.suspended_at ? "restore" : "suspend")}
          >
            {actions[p.suspended_at ? "restore" : "suspend"]}
          </button>
          <button
            type="button"
            className="danger"
            disabled={
              reason !== "verified_request" ||
              !!(due && Date.parse(due) < Date.now())
            }
            onClick={() => act(due ? "cancel_delete" : "request_delete")}
          >
            {actions[due ? "cancel_delete" : "request_delete"]}
          </button>
        </div>
      </section>
      <section>
        <h2>Historique administratif</h2>
        <Log rows={d.events} />
      </section>
    </>
  );
}
export function Registration({
  overview: o,
  revision,
  ask,
}: {
  overview: Overview;
  revision: number;
  ask: Ask;
}) {
  const { data, error } = usePage<Approval[]>("approvals", revision);
  const p = o.policy;
  const [mode, set] = useState(p.mode);
  return (
    <>
      <section>
        <h2>Accès à Pocket</h2>
        <p>
          {o.summary.accounts} comptes sur {p.capacity} places, dont{" "}
          {o.summary.pending} en attente de suppression. Sur la période
          sélectionnée, {o.days.reduce((n, d) => n + d.purges, 0)} suppressions
          effectuées ({o.days[0]?.day} – {o.days.at(-1)?.day}).
        </p>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            const capacity = Number(
              new FormData(e.currentTarget).get("capacity"),
            );
            ask(
              { type: "registration", mode, capacity, revision: p.revision },
              "Modifier les inscriptions",
              modes[mode] +
                " · " +
                capacity +
                " places. Les comptes existants conservent leur accès.",
            );
          }}
        >
          <label>
            Inscriptions{" "}
            <select
              value={mode}
              onChange={(e) => set(e.target.value as Policy["mode"])}
            >
              {Object.entries(modes).map(([v, label]) => (
                <option
                  key={v}
                  value={v}
                  disabled={v === "open" && !p.public_enabled}
                >
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Capacité{" "}
            <input
              type="number"
              min={0}
              max={10000000}
              required
              name="capacity"
              defaultValue={p.capacity}
            />
          </label>
          <button className="primary" type="submit">
            Enregistrer
          </button>
        </form>
        {!p.public_enabled && (
          <p>L’ouverture au public doit d’abord être activée sur le serveur.</p>
        )}
      </section>
      <section>
        <h2>Adresses autorisées</h2>
        <p>Autorise la création d’un compte. Aucun e-mail n’est envoyé.</p>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            const email = String(new FormData(e.currentTarget).get("email"))
              .trim()
              .toLowerCase();
            ask(
              { type: "approval", allow: true, email },
              "Autoriser cette adresse",
              email,
            );
          }}
        >
          <input
            type="email"
            placeholder="nom@exemple.fr"
            name="email"
            aria-label="Adresse e-mail"
            required
          />
          <button type="submit" className="primary">
            Ajouter
          </button>
        </form>
        {error && <p role="alert">{error}</p>}
        {data?.map((a) => (
          <div key={a.email} className="item spread">
            <span>
              {a.email}
              <small>{date(a.added_at)}</small>
            </span>
            <button
              type="button"
              onClick={() =>
                ask(
                  { type: "approval", allow: false, email: a.email },
                  "Retirer cette autorisation",
                  `${a.email} · Les comptes existants conservent leur accès.`,
                )
              }
            >
              Retirer
            </button>
          </div>
        ))}
      </section>
    </>
  );
}
export function Events({
  revision,
  open,
}: {
  revision: number;
  open: (id: string) => void;
}) {
  const [pages, move] = useState<string[]>([]);
  const { data, error } = usePage<Audit[]>(
    `audit${pages.length ? `?before=${pages.at(-1)}` : ""}`,
    revision,
  );
  return (
    <section>
      <h2>Opérations du propriétaire</h2>
      {data ? (
        <>
          <Log rows={data.slice(0, 50)} open={open} />
          <Pagination
            pages={pages}
            move={move}
            next={data.length > 50 ? data[49].id : undefined}
          />
        </>
      ) : (
        <p>{error ?? "Chargement…"}</p>
      )}
    </section>
  );
}
export function Preferences({ revision, ask }: { revision: number; ask: Ask }) {
  const { data, error } = usePage<Key[]>("auth/keys", revision);
  return (
    <>
      <section>
        <h2>Clés d’accès</h2>
        <p>
          Conservez une seconde clé sur un autre appareil pour retrouver votre
          accès.
        </p>
        {error && <p role="alert">{error}</p>}
        {data?.map((k, i) => (
          <div className="item spread" key={k.id}>
            <span>
              Clé {i + 1} · {k.id.slice(-6)}
              <small>{date(k.created_at)}</small>
            </span>
            <button
              disabled={data.length <= 1}
              type="button"
              onClick={() =>
                ask(
                  { type: "remove_key", id: k.id },
                  "Retirer cette clé",
                  k.id.slice(-6) +
                    " · Toutes les sessions administratives seront fermées.",
                )
              }
            >
              Retirer
            </button>
          </div>
        ))}
        <button
          type="button"
          className="primary"
          onClick={() =>
            ask(
              { type: "add_key" },
              "Ajouter une clé",
              "Vérifiez votre clé actuelle puis enregistrez la nouvelle.",
            )
          }
        >
          <KeyRound size={17} />
          Ajouter une clé
        </button>
      </section>
      <section>
        <h2>Préférences et accès</h2>
        <Lines
          items={{
            Langue: "Français",
            "Fuseau horaire": "Europe/Paris",
            Apparence: "Système",
            Vérification: "Code e-mail et clé d’accès",
            Inactivité: "30 minutes",
            "Durée maximale": "8 heures",
          }}
        />
      </section>
    </>
  );
}
