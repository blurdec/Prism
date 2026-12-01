export type PublicServer = { key: string; name: string };

export function approvedGuildIds(value: string | undefined): string[] {
  return [...new Set(value?.split(",").map((id) => id.trim()).filter((id) =>
    /^[1-9][0-9]{0,19}$/.test(id) && (id.length < 20 || id <= "18446744073709551615")
  ))];
}

export function resolveServer<T extends PublicServer>(servers: readonly T[], requested: unknown): T | undefined {
  if (requested === undefined) return servers[0];
  return typeof requested === "string" ? servers.find((server) => server.key === requested) : undefined;
}
