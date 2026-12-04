create table if not exists prism_embeds.presets (
  guild_id text not null check (guild_id ~ '^[1-9][0-9]{0,19}$'),
  id uuid not null,
  name text not null check (char_length(name) between 1 and 60),
  template jsonb not null check (jsonb_typeof(template) = 'object'),
  primary key (guild_id, id)
);

create unique index if not exists prism_embed_presets_unique_name
  on prism_embeds.presets (guild_id, lower(name));

alter table prism_embeds.presets enable row level security;
revoke all on table prism_embeds.presets from public, anon, authenticated, service_role;
