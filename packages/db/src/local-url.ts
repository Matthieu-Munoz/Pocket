const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** True when `url` names one database server, on this machine. */
export function isLocalDatabase(url: string): boolean {
  const host = URL.parse(url)?.hostname.toLowerCase();
  return host !== undefined && LOCAL_HOSTS.has(host);
}
