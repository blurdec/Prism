-- Card trading and the Forms builder. Both tables are private: RLS is on, no policies, and no API role can read.
-- Prism reaches them only through the server-side database connection.

-- ---------- Card trades ----------
-- One offer from a proposer to a target: one card given, optionally one card wanted and/or Shards the target pays.
-- Only the target can accept; either side can decline. Accepting moves cards and Shards in one transaction.
create table if not exists prism.card_trades (
  id bigint generated always as identity primary key,
  guild_id text not null references prism.guilds (guild_id),
  proposer_id text not null check (proposer_id ~ '^[0-9]{17,20}$'),
  target_id text not null check (target_id ~ '^[0-9]{17,20}$' and target_id <> proposer_id),
  give_card_id text not null references prism.cards (card_id),
  want_card_id text references prism.cards (card_id),
  shards bigint not null default 0 check (shards >= 0 and shards <= 1000000),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled', 'expired')),
  idempotency_key text not null check (idempotency_key ~ '^[a-z0-9:_-]{8,120}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  decided_at timestamptz,
  decided_by text check (decided_by is null or decided_by ~ '^[0-9]{17,20}$'),
  unique (guild_id, idempotency_key)
);
create index if not exists prism_card_trades_open_idx on prism.card_trades (guild_id, proposer_id) where status = 'pending';
create index if not exists prism_card_trades_give_card_idx on prism.card_trades (give_card_id);
create index if not exists prism_card_trades_want_card_idx on prism.card_trades (want_card_id) where want_card_id is not null;

alter table prism.card_trades enable row level security;
revoke all on table prism.card_trades from public, anon, authenticated;

-- ---------- Form submissions ----------
-- Form definitions live in prism.guilds.settings_json (module "forms"). Each submission is stored here and
-- posted to the form's review channel; staff approve or deny once.
create table if not exists prism_community.form_submissions (
  id bigint generated always as identity primary key,
  guild_id text not null references prism.guilds (guild_id),
  form_id text not null check (form_id ~ '^[a-z0-9]{8}$'),
  user_id text not null check (user_id ~ '^[0-9]{17,20}$'),
  answers jsonb not null check (jsonb_typeof(answers) = 'array' and jsonb_array_length(answers) between 1 and 5),
  status text not null default 'pending' check (status in ('pending', 'approved', 'denied')),
  interaction_id text not null check (interaction_id ~ '^[0-9]{17,20}$'),
  review_channel_id text check (review_channel_id is null or review_channel_id ~ '^[0-9]{17,20}$'),
  review_message_id text check (review_message_id is null or review_message_id ~ '^[0-9]{17,20}$'),
  reviewed_by text check (reviewed_by is null or reviewed_by ~ '^[0-9]{17,20}$'),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (guild_id, interaction_id)
);
create index if not exists prism_form_submissions_list_idx on prism_community.form_submissions (guild_id, form_id, id desc);
create index if not exists prism_form_submissions_member_idx on prism_community.form_submissions (guild_id, form_id, user_id, created_at desc);

alter table prism_community.form_submissions enable row level security;
revoke all on table prism_community.form_submissions from public, anon, authenticated, service_role;
