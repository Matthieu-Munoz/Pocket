import { deviceVersion } from "@pocket/db/device-version";
import { z } from "zod";
import { type DB, Rejected } from "./access";
export const dates = z
  .object({ from: z.iso.date(), to: z.iso.date() })
  .refine(
    ({ from, to }) =>
      from <= to && Date.parse(to) - Date.parse(from) < 366 * 86400000,
  );
const directory = z.object({
  q: z.string().trim().max(254).default(""),
  state: z.enum(["all", "active", "pending", "suspended"]).default("all"),
  before: z.uuid().optional(),
});
export async function list(db: DB, input: unknown) {
  const { q, state, before } = directory.parse(input);
  return db`select * from admin.people where
 (${before ?? null}::uuid is null or id<${before ?? null}::uuid)
 and (${q}='' or position(lower(${q}) in lower(email))>0 or position(lower(${q}) in lower(name))>0 or id::text=${q})
 and (${state}='all' or (${state}='active' and suspended_at is null and deletion_requested_at is null)
 or (${state}='pending' and deletion_requested_at is not null) or (${state}='suspended' and suspended_at is not null))
 order by id desc limit 26`;
}
export async function profile(db: DB, id: string, actor: string) {
  z.uuid().parse(id);
  return db.begin(async (tx) => {
    const [user] = await tx`select * from admin.people where id=${id}`;
    if (!user) throw new Rejected(404);
    const devices =
      await tx`select * from admin.devices where user_id=${id} order by last_seen_at desc`;
    for (const device of devices)
      device.app_version = deviceVersion(device.platform, device.app_version);
    const connections =
      await tx`select * from admin.connections where user_id=${id} order by last_seen_at desc`;
    const storage =
      await tx`select sync_mode,bytes::float8 from admin.storage where user_id=${id}`;
    const events =
      await tx`select id,at,action,reason,outcome,target from admin.audit where target=${id} and action<>'profile' order by id desc limit 25`;
    await tx`insert into admin.audit(actor,action,target) values (${actor},'profile',${id})`;
    return { user, devices, connections, storage, events };
  });
}
export async function metrics(db: DB, input: unknown) {
  const { from, to } = dates.parse(input);
  return db`with calendar as (select generate_series(${from}::timestamp,${to}::timestamp,interval '1 day')::date as day),
 counts as (select day,sum(attempts) filter(where kind='signup') as signups,
 sum(attempts) filter(where kind in ('push','pull')) as attempts,
 sum(failures) filter(where kind in ('push','pull')) as failures,
 sum(duration_ms) filter(where kind in ('push','pull')) as duration from admin.counters where day between ${from} and ${to} group by day)
 select c.day::text as day,d.accounts,d.active7,d.active30,d.devices,d.bytes::float8,
 (case when d.day is not null then coalesce(n.signups,0) else n.signups end)::int as signups,
 n.attempts::int,n.failures::int,n.duration::float8,coalesce(p.total,0) as purges
 from calendar c left join admin.daily d using(day) left join counts n using(day)
 left join admin.purges p using(day) order by c.day`;
}
export async function overview(db: DB, input: unknown) {
  const [[summary], [policy], days, versions, recent, jobs] = await Promise.all(
    [
      db`select accounts,active7,active30,devices,cloud,pockets,bytes::float8,pending,overdue from admin.summary`,
      db`select mode,capacity,revision,public_enabled from admin.policy`,
      metrics(db, input),
      db`select platform,coalesce(app_version,'Non renseignée') as version,count(*)::int as total from admin.devices where revoked_at is null group by 1,2 order by 3 desc`,
      db`select * from admin.people order by created_at desc limit 5`,
      db`select name,completed_at,ok,value::float8 from admin.jobs`,
    ],
  );
  if (!policy) throw new Rejected(503);
  // Group unknown legacy labels together without exposing their text.
  const groups = new Map<
    string,
    { platform: string; version: string; total: number }
  >();
  for (const row of versions) {
    const version =
      deviceVersion(row.platform, row.version) ?? "Non renseignée";
    const key = `${row.platform}:${version}`;
    const group = groups.get(key);
    if (group) group.total += row.total;
    else groups.set(key, { platform: row.platform, version, total: row.total });
  }
  return {
    summary,
    policy,
    days,
    versions: [...groups.values()].sort((a, b) => b.total - a.total),
    recent,
    jobs,
    updated: new Date().toISOString(),
  };
}
const healthSchema = z.object({
  version: z.string(),
  status: z.string(),
  db: z.string(),
});
const options = () => ({
  cache: "no-store" as const,
  redirect: "error" as const,
  signal: AbortSignal.timeout(4500),
});

// No credentials or request headers cross the service boundary.
async function originProbe<T>(
  path: "health" | "app/release",
  schema: z.ZodType<T>,
) {
  try {
    const response = await fetch(`http://web:3000/api/${path}`, options());
    return { ok: response.ok, value: schema.parse(await response.json()) };
  } catch {
    return null;
  }
}
// Retain the origin's diagnostic values on a 503 without reporting
// availability when the HTTP response and the JSON disagree.
function serviceStatus(ok: boolean, health: z.infer<typeof healthSchema>) {
  return ok && health.status === "ok" && health.db === "ok" ? "ok" : "degraded";
}

async function publicProbe() {
  try {
    const response = await fetch("https://pocket-app.fr/api/health", options());
    if (response.headers.get("cf-mitigated") === "challenge") {
      await response.body?.cancel();
      return "challenge";
    }
    const health = healthSchema.parse(await response.json());
    return serviceStatus(response.ok, health);
  } catch {
    return "unknown";
  }
}
export async function system(db: DB) {
  const start = performance.now();
  const [h, publicStatus, release, [size], history] = await Promise.all([
    originProbe("health", healthSchema).then((response) => ({
      health: response
        ? {
            ...response.value,
            status: serviceStatus(response.ok, response.value),
          }
        : null,
      latency: Math.round(performance.now() - start),
    })),
    publicProbe(),
    originProbe(
      "app/release",
      z.object({
        versionName: z.string(),
        versionCode: z.number(),
        commit: z.string(),
        publishedAt: z.string(),
      }),
    ),
    db`select pg_database_size(current_database())::float8 as bytes`,
    db`select id,name,completed_at,ok from admin.job_history order by id desc limit 28`,
  ]);
  return {
    ...h,
    publicStatus,
    release: release?.ok ? release.value : null,
    size: size.bytes,
    history,
  };
}
