-- Last delivery result for each greeting rule ({ at, outcome }), shown in the dashboard so admins can see
-- why a welcome, goodbye or DM did not arrive. Holds no member data.
alter table prism_greetings.rules
  add column if not exists last_delivery jsonb
  check (last_delivery is null or jsonb_typeof(last_delivery) = 'object');
