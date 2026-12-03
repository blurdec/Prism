create table prism_status.member_worker_health (
  singleton boolean primary key check (singleton),
  connected boolean not null,
  received_at timestamptz not null
);
alter table prism_status.member_worker_health enable row level security;
revoke all on table prism_status.member_worker_health from public, anon, authenticated, service_role;
