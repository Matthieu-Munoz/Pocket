export type Person = {
  id: string;
  name: string;
  email: string;
  created_at: string;
  last_sign_in_at: string;
  seen_at: string | null;
  deletion_requested_at: string | null;
  suspended_at: string | null;
};
export type Policy = {
  mode: "invite" | "closed" | "open";
  capacity: number;
  public_enabled: boolean;
  revision: number;
};
export type Day = {
  day: string;
  accounts: number | null;
  active7: number | null;
  active30: number | null;
  devices: number | null;
  bytes: number | null;
  signups: number | null;
  attempts: number | null;
  failures: number | null;
  duration: number | null;
  purges: number;
};
export type Overview = {
  summary: {
    accounts: number;
    active7: number;
    active30: number;
    devices: number;
    pockets: number;
    cloud: number;
    bytes: number;
    pending: number;
    overdue: number;
  };
  days: Day[];
  versions: { platform: string; version: string; total: number }[];
  recent: Person[];
  jobs: {
    name: string;
    completed_at: string;
    ok: boolean;
    value: number | null;
  }[];
  policy: Policy;
  updated: string;
};
export type Profile = {
  user: Person;
  devices: {
    id: string;
    platform: string;
    app_version: string | null;
    last_seen_at: string;
    revoked_at: string | null;
    stopped_at: string | null;
    caught_up: boolean | null;
  }[];
  connections: {
    id: string;
    client: string;
    device_id: string | null;
    last_seen_at: string;
    expires_at: string;
  }[];
  storage: { sync_mode: string; bytes: number }[];
  events: Audit[];
};
export type Audit = {
  id: string;
  at: string;
  action: string;
  reason: string | null;
  outcome: string;
  target: string | null;
};
export type SystemInfo = {
  publicStatus: "ok" | "degraded" | "challenge" | "unknown";
  history: { id: string; name: string; completed_at: string; ok: boolean }[];
  health: { version: string; status: string; db: string } | null;
  release: {
    versionName: string;
    versionCode: number;
    commit: string;
    publishedAt: string;
  } | null;
  latency: number;
  size: number;
};
export type Key = { id: string; created_at: string };
export type Approval = { email: string; added_at: string };
