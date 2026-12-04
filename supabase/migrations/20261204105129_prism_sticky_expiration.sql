alter table prism_community.sticky_messages
  add column if not exists expires_at timestamptz;
