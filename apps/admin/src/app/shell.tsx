"use client";
import {
  Activity,
  CalendarDays,
  ChartNoAxesCombined,
  Check,
  ChevronRight,
  Cloud,
  Fingerprint,
  History,
  KeyRound,
  LayoutDashboard,
  LockKeyhole,
  LogOut,
  Menu,
  Package,
  RefreshCw,
  Settings2,
  ShieldCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Command } from "../commands";
import type { Overview } from "../contracts";
import {
  api,
  authorize,
  date,
  message,
  paris,
  period,
  unlock,
  usePage,
} from "./client";
import {
  Details,
  Directory,
  Events,
  Preferences,
  Registration,
} from "./management";
import { Report, Services } from "./reports";

const navigation = [
  ["Vue d’ensemble", LayoutDashboard],
  ["Utilisateurs", Users],
  ["Inscriptions", UserPlus],
  ["Utilisation", ChartNoAxesCombined],
  ["Synchronisation", Cloud],
  ["Versions", Package],
  ["Système", Activity],
  ["Journal", History],
  ["Paramètres", Settings2],
] as const;
export type Ask = (
  command: Command,
  label: string,
  description: string,
) => void;
function Brand() {
  return (
    <div className="brand">
      <svg aria-hidden="true" viewBox="0 0 32 32" width="36" height="36">
        <rect width="32" height="32" rx="8" fill="var(--color-primary)" />
        <rect x="6" y="6" width="20" height="4" rx="2" fill="#ffe255" />
        <path
          d="M7 12H25Q26 12 26 13V18A10 10 0 0 1 6 18V13Q6 12 7 12"
          fill="var(--color-on-primary)"
        />
      </svg>
      Pocket <small>Admin</small>
    </div>
  );
}
type Auth = { active: boolean; enrolled: boolean; remaining: number };
export function Shell() {
  const [auth, setAuth] = useState<Auth>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    const lock = () => setAuth({ active: false, enrolled: true, remaining: 0 });
    window.addEventListener("locked", lock);
    api<Auth>("auth/state")
      .then((v) => {
        if (live) setAuth(v);
      })
      .catch(() => {
        if (live)
          setError(
            "Connexion sécurisée indisponible. Rechargez la page pour vous identifier.",
          );
      });
    return () => {
      live = false;
      window.removeEventListener("locked", lock);
    };
  }, []);
  useEffect(() => {
    if (!auth?.active) return;
    const timer = setTimeout(
      () => window.dispatchEvent(new Event("locked")),
      auth.remaining,
    );
    return () => clearTimeout(timer);
  }, [auth]);
  if (auth?.active) return <Dashboard />;
  return (
    <main className="gate">
      <div className="lockbox">
        <Brand />
        <div className="seal">
          <Fingerprint size={42} />
        </div>
        <h1>
          {auth && !auth.enrolled ? "Configurer l’accès" : "Espace privé"}
        </h1>
        <p>
          {auth?.enrolled
            ? "Utilisez votre clé d’accès Dashlane pour ouvrir le tableau de bord."
            : auth
              ? "Saisissez le code d’activation temporaire, puis enregistrez une clé d’accès dans Dashlane."
              : "Vérification de votre accès…"}
        </p>
        {auth && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const code = String(
                new FormData(e.currentTarget).get("code") ?? "",
              ).trim();
              setBusy(true);
              setError("");
              try {
                await unlock(code || undefined);
                setAuth(await api<Auth>("auth/state"));
              } catch (e) {
                setError(message(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            {!auth.enrolled && (
              <input
                name="code"
                aria-label="Code d’activation"
                type="password"
                autoComplete="off"
                placeholder="Code d’activation"
                required
              />
            )}
            <button className="primary" type="submit" disabled={busy}>
              <KeyRound size={18} />
              {busy
                ? "Vérification…"
                : auth.enrolled
                  ? "Déverrouiller"
                  : "Créer ma clé d’accès"}
            </button>
          </form>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="foot">
          <LockKeyhole size={15} />
          admin.pocket-app.fr
        </div>
      </div>
    </main>
  );
}
function Dashboard() {
  const [tab, setTab] = useState(0),
    [person, setPerson] = useState(""),
    [mobile, setMobile] = useState(false);
  const [rev, bump] = useState(0),
    [range, setRange] = useState(period(30)),
    [days, setDays] = useState("30");
  const [confirm, setConfirm] = useState<{
      command: Command;
      label: string;
      description: string;
    }>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [success, setSuccess] = useState("");
  const modal = useRef<HTMLDialogElement>(null);
  const { data, error: failure } = usePage<Overview>(
    `overview?${new URLSearchParams(range)}`,
    rev,
  );
  const show = (index: number, id = "") => {
    setTab(index);
    setMobile(false);
    setPerson(id);
    window.scrollTo(0, 0);
  };
  const open = (id: string) => show(1, id);
  const ask: Ask = (command, label, description) => {
    setConfirm({ command, label, description });
    setError("");
    modal.current?.showModal();
  };
  useEffect(() => {
    if (!success) return;
    const t = setTimeout(() => setSuccess(""), 4000);
    return () => clearTimeout(t);
  }, [success]);
  useEffect(() => {
    // Lock visible data even when the owner leaves an idle browser open.
    let timeout: ReturnType<typeof setTimeout>;
    const reset = () => {
      clearTimeout(timeout);
      timeout = setTimeout(
        () => window.dispatchEvent(new Event("locked")),
        30 * 60000,
      );
    };
    const check = () => {
      if (document.visibilityState === "visible")
        api<Auth>("auth/state")
          .then((s) => {
            if (!s.active) window.dispatchEvent(new Event("locked"));
          })
          .catch(() => window.dispatchEvent(new Event("locked")));
    };
    reset();
    window.addEventListener("admin-response", reset);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener("admin-response", reset);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  const mainTitle = person ? "Fiche utilisateur" : navigation[tab][0];
  return (
    <div className="frame">
      {mobile && (
        <button
          type="button"
          className="backdrop"
          onClick={() => setMobile(false)}
          aria-label="Fermer"
        />
      )}
      <aside className={mobile ? "shown" : ""}>
        <Brand />
        <nav aria-label="Sections">
          {navigation.map(([name, Icon], index) => (
            <div key={name}>
              {index === 0 || index === 3 || index === 6 ? (
                <h3>
                  {index === 0
                    ? "Pilotage"
                    : index === 3
                      ? "Activité"
                      : "Administration"}
                </h3>
              ) : null}
              <button
                type="button"
                aria-current={tab === index ? "page" : undefined}
                onClick={() => show(index)}
              >
                <Icon size={19} />
                {name}
              </button>
            </div>
          ))}
        </nav>
        <div className="bottom">
          <ShieldCheck size={19} />
          <span>
            Propriétaire<small>Accès privé</small>
          </span>
          <button
            type="button"
            title="Déconnexion"
            aria-label="Déconnexion"
            onClick={async () => {
              try {
                await api("auth/logout", {});
                window.location.replace("/cdn-cgi/access/logout");
              } catch {
                window.location.reload();
              }
            }}
          >
            <LogOut size={18} />
          </button>
        </div>
      </aside>
      <main className="workspace">
        <header>
          <div className="row">
            <button
              type="button"
              className="hamburger"
              aria-label="Navigation"
              onClick={() => setMobile(!mobile)}
            >
              {mobile ? <X /> : <Menu />}
            </button>
            <h1>{mainTitle}</h1>
          </div>
          <div className="tools">
            {[0, 2, 3, 4].includes(tab) && (
              <label className="picker">
                <CalendarDays size={16} />
                <select
                  aria-label="Période"
                  value={days}
                  onChange={(e) => {
                    setDays(e.target.value);
                    if (e.target.value)
                      setRange(period(Number(e.target.value)));
                  }}
                >
                  {[7, 30, 90].map((n) => (
                    <option key={n} value={n}>
                      {n} derniers jours
                    </option>
                  ))}
                  <option value="">Personnalisée</option>
                </select>
              </label>
            )}
            <button
              type="button"
              className="icon"
              aria-label="Actualiser"
              title="Actualiser"
              onClick={() => {
                if (days) setRange(period(Number(days)));
                bump((r) => r + 1);
              }}
            >
              <RefreshCw size={17} />
            </button>
          </div>
        </header>
        {!days && [0, 2, 3, 4].includes(tab) && (
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const from = String(f.get("from")),
                to = String(f.get("to"));
              if (
                from <= to &&
                Date.parse(to) - Date.parse(from) < 366 * 86400000
              )
                setRange({ from, to });
              else setSuccess("Choisissez une période de 1 à 366 jours.");
            }}
          >
            <input
              aria-label="Du"
              type="date"
              name="from"
              defaultValue={range.from}
              max={paris()}
              required
            />
            <input
              aria-label="Au"
              type="date"
              name="to"
              defaultValue={range.to}
              max={paris()}
              required
            />
            <button type="submit" className="primary">
              Appliquer
            </button>
          </form>
        )}
        {failure ? (
          <p role="alert">{failure}</p>
        ) : !data ? (
          <p role="status">Chargement…</p>
        ) : (
          <>
            {[0, 3, 4].includes(tab) && (
              <Report overview={data} tab={tab} open={open} go={show} />
            )}
            {tab === 1 &&
              (person ? (
                <>
                  <button
                    className="link"
                    type="button"
                    onClick={() => show(1)}
                  >
                    Utilisateurs <ChevronRight size={16} /> Retour à la liste
                  </button>
                  <Details id={person} revision={rev} ask={ask} />
                </>
              ) : (
                <Directory key={rev} revision={rev} open={open} />
              ))}
            {tab === 2 && (
              <Registration
                key={rev}
                overview={data}
                revision={rev}
                ask={ask}
              />
            )}
            {(tab === 5 || tab === 6) && (
              <Services overview={data} version={tab === 5} revision={rev} />
            )}
            {tab === 7 && <Events revision={rev} open={open} />}
            {tab === 8 && <Preferences revision={rev} ask={ask} />}
            <footer>Actualisé le {date(data.updated)} · Heure de Paris</footer>
          </>
        )}
      </main>
      {success && (
        <div className="toast" role="status">
          <Check size={18} />
          {success}
        </div>
      )}
      <dialog
        ref={modal}
        aria-labelledby="confirm-title"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        {confirm && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError("");
              try {
                await authorize(confirm.command);
                modal.current?.close();
                setConfirm(undefined);
                bump((x) => x + 1);
                setSuccess("Modification enregistrée.");
              } catch (e) {
                setError(message(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            <KeyRound />
            <h2 id="confirm-title">{confirm.label}</h2>
            <p>{confirm.description}</p>
            <p>Confirmez cette action avec votre clé d’accès.</p>
            {error && <p role="alert">{error}</p>}
            <div className="row">
              <button
                type="button"
                disabled={busy}
                onClick={() => modal.current?.close()}
              >
                Annuler
              </button>
              <button type="submit" className="primary" disabled={busy}>
                {busy ? "Vérification…" : "Confirmer"}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </div>
  );
}
