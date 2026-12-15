import {
  ArrowRight,
  ChartNoAxesCombined,
  Cloud,
  Database,
  Monitor,
  Smartphone,
  UserPlus,
  Users,
} from "lucide-react";
import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Day, Overview, SystemInfo } from "../contracts";
import { date, number, size, usePage } from "./client";

const labels = {
  accounts: "Comptes",
  signups: "Inscriptions",
  active7: "Actifs sur 7 jours",
  active30: "Actifs sur 30 jours",
  devices: "Appareils",
  attempts: "Synchronisations",
  failures: "Échecs",
  bytes: "Stockage",
  purges: "Suppressions effectuées",
};
type Field = keyof typeof labels;
function Chart({ days, initial }: { days: Day[]; initial: Field }) {
  const [field, choose] = useState<Field>(initial);
  const has = days.some((d) => d[field] !== null);
  const fmt = (n: number) => (field === "bytes" ? size(n) : number(n));
  return (
    <section className="chart">
      <div className="spread">
        <h2>Évolution</h2>
        <select
          aria-label="Indicateur"
          value={field}
          onChange={(e) => choose(e.target.value as Field)}
        >
          {Object.entries(labels).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>
      <div className="plot">
        {has ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={days}
              margin={{ top: 12, right: 4, bottom: 0, left: 0 }}
            >
              <CartesianGrid
                vertical={false}
                stroke="var(--hair)"
                strokeDasharray="3 4"
              />
              <XAxis
                dataKey="day"
                tickFormatter={(v) => date(v, true)}
                axisLine={false}
                tickLine={false}
                minTickGap={30}
                tickMargin={10}
              />
              <YAxis
                width={field === "bytes" ? 70 : 36}
                tickFormatter={fmt}
                axisLine={false}
                tickLine={false}
                allowDecimals={false}
              />
              <Tooltip
                cursor={{ fill: "var(--color-surface-container)" }}
                contentStyle={{
                  background: "var(--panel)",
                  borderRadius: 12,
                  border: "1px solid var(--hair)",
                }}
                labelFormatter={(v) => date(String(v), true)}
                formatter={(v) => fmt(Number(v))}
              />
              <Bar
                dataKey={field}
                name={labels[field]}
                fill="var(--color-primary)"
                radius={[5, 5, 0, 0]}
                maxBarSize={38}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <p>Aucune mesure sur cette période.</p>
        )}
      </div>
      <details>
        <summary>
          Valeurs par jour · les tirets indiquent les données manquantes
        </summary>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>{labels[field]}</th>
              </tr>
            </thead>
            <tbody>
              {days.map((d) => {
                const n = d[field];
                return (
                  <tr key={d.day}>
                    <td>{d.day}</td>
                    <td>{n === null ? "—" : fmt(n)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
function Platforms({ overview: o }: { overview: Overview }) {
  return (
    <section>
      <h2>Appareils enregistrés</h2>
      {(["android", "web"] as const).map((platform) => {
        const n = o.versions
          .filter((v) => v.platform === platform)
          .reduce((sum, v) => sum + v.total, 0);
        return (
          <div key={platform} className="platform">
            <div className="spread">
              <span className="row">
                {platform === "android" ? (
                  <Smartphone size={17} />
                ) : (
                  <Monitor size={17} />
                )}
                {platform === "android" ? "Android" : "Web"}
              </span>
              <b>{number(n)}</b>
            </div>
            <progress value={n} max={o.summary.devices || 1} />
          </div>
        );
      })}
      <p>Les appareils retirés sont exclus.</p>
    </section>
  );
}
export function Report({
  overview: o,
  tab,
  open,
  go,
}: {
  overview: Overview;
  tab: number;
  open: (id: string) => void;
  go: (tab: number) => void;
}) {
  const { summary: s, days, policy } = o;
  const attempts = days.reduce((a, d) => a + (d.attempts ?? 0), 0),
    failures = days.reduce((a, d) => a + (d.failures ?? 0), 0);
  const total = days.reduce((a, d) => a + (d.signups ?? 0), 0);
  const registered = days.some((d) => d.signups !== null);
  const incomplete = days.some((d) => d.signups === null);
  const common = [
    {
      title: "Comptes",
      value: s.accounts,
      desc: "Total actuel",
      icon: Users,
    },
    {
      title: "Actifs sur 7 jours",
      value: s.active7,
      desc: "Vus par le serveur",
      icon: ChartNoAxesCombined,
    },
    {
      title: "Inscriptions",
      value: registered ? total : "—",
      desc: incomplete ? "Période incomplète" : "Sur la période",
      icon: UserPlus,
    },
    {
      title: "Stockage",
      value: size(s.bytes),
      desc: "Données chiffrées",
      icon: Database,
    },
  ];
  const stats =
    tab === 4
      ? [
          {
            title: "Cloud",
            value: s.cloud,
            desc: `Sur ${s.pockets} espaces`,
            icon: Cloud,
          },
          {
            title: "Requêtes",
            value: attempts || "—",
            desc: "Envois et lectures",
            icon: ChartNoAxesCombined,
          },
          {
            title: "Échecs",
            value: attempts ? failures : "—",
            desc: attempts
              ? `${number((failures / attempts) * 100)} % des requêtes`
              : "Aucune mesure",
            icon: Cloud,
          },
          common[3],
        ]
      : tab === 3
        ? [
            common[1],
            {
              title: "Actifs sur 30 jours",
              value: s.active30,
              desc: "Vus par le serveur",
              icon: Users,
            },
            common[2],
            {
              title: "Appareils",
              value: s.devices,
              desc: "Non retirés",
              icon: Smartphone,
            },
          ]
        : common;
  const issues: string[] = [];
  if (policy.capacity === 0 || s.accounts >= policy.capacity * 0.9)
    issues.push("Capacité d’inscription bientôt atteinte");
  if (s.overdue) issues.push(`${s.overdue} suppression(s) en retard`);
  if (failures) issues.push(`${failures} échec(s) de synchronisation`);
  for (const [name, state] of Object.entries(jobStates(o)))
    if (state !== "À jour") issues.push(`${name} · ${state}`);
  return (
    <>
      <div className="stats">
        {stats.map(({ title, value, icon: Icon, desc }) => (
          <section key={title}>
            <div className="row">
              <Icon size={18} />
              {title}
            </div>
            <strong>{typeof value === "number" ? number(value) : value}</strong>
            <small>{desc}</small>
          </section>
        ))}
      </div>
      <div className="split">
        <Chart
          key={tab}
          days={days}
          initial={tab === 4 ? "attempts" : tab === 3 ? "active7" : "accounts"}
        />
        {tab === 0 ? (
          <section>
            <h2>À surveiller</h2>
            {issues.length ? (
              issues.map((i) => (
                <p className="notice" key={i}>
                  {i}
                </p>
              ))
            ) : (
              <p>Aucun signalement en cours.</p>
            )}
            <button type="button" className="link" onClick={() => go(6)}>
              État du système <ArrowRight size={16} />
            </button>
          </section>
        ) : (
          <Platforms overview={o} />
        )}
      </div>
      {tab === 0 && (
        <div className="split">
          <section>
            <div className="spread">
              <h2>Dernières inscriptions</h2>
              <button type="button" className="link" onClick={() => go(1)}>
                Tout voir <ArrowRight size={16} />
              </button>
            </div>
            {o.recent.map((p) => (
              <button
                type="button"
                key={p.id}
                className="person"
                onClick={() => open(p.id)}
              >
                <span className="avatar">
                  {(p.name || p.email)[0].toUpperCase()}
                </span>
                <span>
                  {p.name || p.email}
                  <small>{p.email}</small>
                </span>
                <time>{date(p.created_at, true)}</time>
              </button>
            ))}
            {!o.recent.length && <p>Aucun compte pour le moment.</p>}
          </section>
          <Platforms overview={o} />
        </div>
      )}
      {tab === 3 && (
        <section>
          <h2>Activité observée</h2>
          <p>
            Un compte est actif si au moins un appareil non retiré a contacté le
            serveur dans les 7 ou 30 derniers jours. La dernière visite est
            actualisée environ une fois par heure. L’activité hors ligne reste
            privée.
          </p>
        </section>
      )}
      {tab === 4 && (
        <section>
          <h2>Fiabilité du relais</h2>
          <p>
            Temps moyen des requêtes mesurées ·{" "}
            {attempts
              ? `${number(
                  days.reduce((a, d) => a + (d.duration ?? 0), 0) / attempts,
                )} ms`
              : "Inconnu"}
          </p>
          <p>
            Seuls les envois et lectures du relais sont comptés. Un échec peut
            correspondre à un refus ou à une interruption. Le serveur ne voit
            aucun montant ni aucune catégorie.
          </p>
        </section>
      )}
    </>
  );
}
const jobNames = {
  backup: "Sauvegarde",
  snapshot: "Agrégation",
  purge: "Suppression des comptes",
  disk: "Espace disque",
};
function jobStates(o: Overview) {
  return Object.fromEntries(
    Object.entries(jobNames).map(([key, title]) => {
      const j = o.jobs.find((j) => j.name === key);
      return [
        title,
        !j
          ? "Inconnu"
          : !j.ok
            ? "Échec"
            : Date.now() - Date.parse(j.completed_at) > 36 * 3600000
              ? "En retard"
              : "À jour",
      ];
    }),
  );
}
export function Lines({ items }: { items: Record<string, string | number> }) {
  return (
    <dl>
      {Object.entries(items).map(([label, v]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}
export function Services({
  overview: o,
  version,
  revision,
}: {
  overview: Overview;
  version: boolean;
  revision: number;
}) {
  const { data: s, error } = usePage<SystemInfo>("system", revision);
  if (!s) return <p>{error ?? "Vérification en cours…"}</p>;
  const r = s.release;
  const states = jobStates(o);
  const disk = o.jobs.find((j) => j.name === "disk");
  if (version)
    return (
      <>
        <section>
          <h2>En production</h2>
          <Lines
            items={{
              Web: s.health?.version ?? "Inconnu",
              "APK Android": r
                ? `${r.versionName} (${r.versionCode})`
                : "Indisponible",
              Publication: date(r?.publishedAt ?? null),
              "Révision Android": r?.commit ?? "Inconnue",
            }}
          />
        </section>
        <section>
          <h2>Versions observées</h2>
          {o.versions.map((v) => (
            <div className="spread item" key={v.platform + v.version}>
              <span>
                {v.platform} · {v.version}
              </span>
              <b>{v.total}</b>
            </div>
          ))}
          <p>
            Les versions sont déclarées par les appareils. Une mise à jour hors
            ligne reste invisible.
          </p>
        </section>
      </>
    );
  return (
    <>
      <section>
        <h2>Services</h2>
        <Lines
          items={{
            "API Pocket · réseau privé":
              s.health?.status === "ok"
                ? "Disponible"
                : s.health
                  ? "Dégradée"
                  : "Injoignable",
            "Tunnel · accès public": {
              ok: "Joignable",
              degraded: "Dégradé",
              challenge: "Vérification Cloudflare requise",
              unknown: "Non vérifié",
            }[s.publicStatus],
            "Durée de la sonde interne": `${s.latency} ms`,
            PostgreSQL: s.health?.db ?? "Inconnu",
            "Taille de la base": size(s.size),
            "Espace libre sur le VPS":
              disk?.value != null ? size(disk.value) : "Inconnu",
            Capacité: `${o.summary.accounts} / ${o.policy.capacity}`,
          }}
        />
        <p>
          La sonde interne vérifie Pocket sur le réseau privé. Si Cloudflare
          demande une vérification, la disponibilité publique reste inconnue.
        </p>
      </section>
      <section>
        <h2>Tâches planifiées</h2>
        {Object.entries(jobNames).map(([key, title]) => (
          <div className="spread item" key={key}>
            <span>
              {title}
              <small>
                {date(o.jobs.find((j) => j.name === key)?.completed_at ?? null)}
              </small>
            </span>
            <b>{states[title]}</b>
          </div>
        ))}
        <p>Une tâche quotidienne est en retard après 36 heures.</p>
        <details>
          <summary>Historique des 28 derniers contrôles</summary>
          {s.history.map((job) => (
            <div key={job.id} className="spread item">
              <span>
                {jobNames[job.name as keyof typeof jobNames] ?? job.name}
                <small>{date(job.completed_at)}</small>
              </span>
              <b>{job.ok ? "Réussi" : "Échec"}</b>
            </div>
          ))}
        </details>
      </section>
    </>
  );
}
