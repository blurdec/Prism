begin;

create schema prism_status;
revoke all on schema prism_status from public, anon, authenticated, service_role;

create table prism_status.gateway_snapshot (
  singleton boolean primary key check (singleton),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  received_at timestamptz not null
);

alter table prism_status.gateway_snapshot enable row level security;
revoke all on table prism_status.gateway_snapshot from public, anon, authenticated, service_role;

commit;
