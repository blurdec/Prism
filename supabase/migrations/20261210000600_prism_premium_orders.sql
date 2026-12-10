-- Prism Premium paid by PromptPay: a member creates an order, pays the QR, uploads the slip, and a Prism owner
-- approves it in the dashboard, which extends the server's Premium. The slip image is erased once reviewed.
create table if not exists prism_community.premium_orders (
  id uuid primary key default gen_random_uuid(),
  guild_id text not null references prism.guilds (guild_id) on delete cascade,
  user_id text not null,
  plan text not null check (plan in ('monthly', 'yearly')),
  days integer not null check (days between 1 and 400),
  amount_satang integer not null check (amount_satang between 100 and 10000000),
  status text not null default 'awaiting_slip' check (status in ('awaiting_slip', 'review', 'approved', 'rejected', 'expired')),
  slip bytea check (slip is null or octet_length(slip) <= 3000000),
  slip_type text check (slip_type is null or slip_type in ('image/png', 'image/jpeg', 'image/webp')),
  created_at timestamptz not null default now(),
  slip_at timestamptz,
  reviewed_by text,
  reviewed_at timestamptz,
  note text check (note is null or length(note) <= 300)
);
create index if not exists premium_orders_guild_idx on prism_community.premium_orders (guild_id, created_at desc);
create index if not exists premium_orders_review_idx on prism_community.premium_orders (status, slip_at) where status = 'review';
-- One open amount at a time, so the satang in each QR amount tells payments apart.
create unique index if not exists premium_orders_open_amount_idx on prism_community.premium_orders (amount_satang)
  where status in ('awaiting_slip', 'review');

alter table prism_community.premium_orders enable row level security;
revoke all on prism_community.premium_orders from public, anon, authenticated;
