import "server-only";
import postgres from "postgres";
import { previewLeaderboard } from "./preview";
import { approvedGuildIds, resolveServer, type PublicServer } from "./selection";
import type { Leaderboard, Standings } from "./types";

let connection: ReturnType<typeof postgres> | undefined;

function database(url: string) {
  if (connection) return connection;
  const parsed = new URL(url);
  if (!["postgres:", "postgresql:"].includes(parsed.protocol) || !parsed.hostname) {
    throw new Error("Invalid leaderboard database configuration");
  }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
  connection = postgres(url, {
    prepare: false,
    fetch_types: false,
    max: 2,
    max_pipeline: 1,
    idle_timeout: 15,
    connect_timeout: 5,
    queue_timeout: 5,
    query_timeout: 5,
    ...(!local && { ssl: { rejectUnauthorized: true } }),
  });
  return connection;
}

export async function readLeaderboard(requested: unknown): Promise<Leaderboard> {
  const url = process.env.SUPABASE_DATABASE_URL?.trim();
  if (!url) return previewLeaderboard(requested);

  const approved = approvedGuildIds(process.env.PRISM_PUBLIC_LEADERBOARD_GUILDS);
  if (approved.length === 0) return { state: "closed" };

  try {
    const sql = database(url);
    const serverRows = await sql<{ position: number; name: string }[]>`
      select allowed.position::int as position, left(guild.name, 100) as name
      from unnest(${approved}::text[]) with ordinality as allowed(guild_id, position)
      join neon.guilds guild on guild.guild_id = allowed.guild_id::neon.snowflake
      order by allowed.position
    `;

    const servers = serverRows.map(({ position, name }): PublicServer => ({ key: `server-${position}`, name }));
    if (servers.length === 0) return { state: "closed" };

    const selected = resolveServer(servers, requested);
    if (!selected) return { state: "invalid", servers, preview: false };

    const position = serverRows[servers.indexOf(selected)]?.position;
    const guildId = position === undefined ? undefined : approved[position - 1];
    if (!guildId) return { state: "invalid", servers, preview: false };

    const [standings] = await sql<Standings[]>`
      select
        coalesce((
          select jsonb_agg(jsonb_build_object('credits', ranked.total::text)
            order by ranked.total desc, ranked.user_id)
          from (
            select w.balance::numeric + w.bank_balance as total, w.user_id
            from neon.wallets w
            where w.guild_id = guild.guild_id and (w.balance > 0 or w.bank_balance > 0)
            order by total desc, w.user_id
            limit 10
          ) ranked
        ), '[]'::jsonb) as credits,
        coalesce((
          select jsonb_agg(jsonb_build_object('level', ranked.level, 'xp', ranked.xp::text)
            order by ranked.level desc, ranked.xp desc, ranked.user_id)
          from (
            select member.level, member.xp, member.user_id
            from neon.member_levels member
            where member.guild_id = guild.guild_id and (member.xp > 0 or member.level > 0)
            order by member.level desc, member.xp desc, member.user_id
            limit 10
          ) ranked
        ), '[]'::jsonb) as levels,
        coalesce((
          select jsonb_agg(jsonb_build_object('minutes', ranked.voice_minutes::text)
            order by ranked.voice_minutes desc, ranked.user_id)
          from (
            select member.voice_minutes, member.user_id
            from neon.member_levels member
            where member.guild_id = guild.guild_id and member.voice_minutes > 0
            order by member.voice_minutes desc, member.user_id
            limit 10
          ) ranked
        ), '[]'::jsonb) as voice,
        coalesce((
          select jsonb_agg(jsonb_build_object('name', left(discovered.name, 100),
            'rarity', discovered.rarity, 'count', discovered.copies::text)
            order by discovered.rarity desc, discovered.copies desc, discovered.name, discovered.card_id)
          from (
            select card.card_id, card.name, card.rarity, count(*) as copies
            from neon.user_cards owned
            join neon.cards card on card.card_id = owned.card_id
            where owned.guild_id = guild.guild_id
              and (card.guild_id is null or card.guild_id = guild.guild_id)
              and card.rarity in ('legendary', 'neon_mythic')
            group by card.card_id, card.name, card.rarity
            order by card.rarity desc, copies desc, card.name, card.card_id
            limit 10
          ) discovered
        ), '[]'::jsonb) as cards
      from neon.guilds guild
      where guild.guild_id = ${guildId}::neon.snowflake
    `;

    if (!standings) return { state: "invalid", servers: servers.filter(({ key }) => key !== selected.key), preview: false };
    return { state: "public", servers, server: selected, standings };
  } catch {
    return { state: "unavailable" };
  }
}
