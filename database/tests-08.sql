-- Tests for the four read functions (08-read-functions.sql).
-- Run in Supabase > SQL Editor, in an empty query tab, AFTER 08-read-functions.sql.
-- It changes nothing: everything is undone at the end (the last line, "rollback").
-- Same reading as tests.sql: every check prints PASS, a broken rule stops the
-- run with an error starting "FAIL". It works on your real data too: it adds a
-- few records of its own and checks the CHANGE in each number, not the totals.

begin;

create function pg_temp.as_user(who uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', who::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated')::text, true);
end $$;
create function pg_temp.check(label text, ok boolean) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'FAIL: %', label; end if;
  raise notice 'PASS: %', label;
end $$;
-- The call must be refused (an error).
create function pg_temp.refused(label text, statement text) returns void language plpgsql as $$
begin
  begin execute statement; exception when others then raise notice 'PASS (refused): %', label; return; end;
  raise exception 'FAIL: "%" was allowed but must be refused', label;
end $$;
-- The call must be refused for lack of privilege: SQLSTATE 42501 and nothing
-- else (any other error would hide a real fault behind a pass).
create function pg_temp.refused_42501(label text, statement text) returns void language plpgsql as $$
begin
  begin execute statement;
  exception when insufficient_privilege then raise notice 'PASS (42501): %', label; return;
  end;
  raise exception 'FAIL: "%" was allowed but must be refused', label;
end $$;
-- The column names a query returns, sorted, as one text.
create function pg_temp.columns(statement text) returns text language plpgsql as $$
declare r jsonb;
begin
  execute format('select coalesce(jsonb_agg(f), ''[]'') from (%s) f', statement) into r;
  if jsonb_array_length(r) = 0 then return ''; end if;
  return (select string_agg(k, ',' order by k collate "C") from jsonb_object_keys(r -> 0) k);
end $$;
grant execute on all functions in schema pg_temp to authenticated;

insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000b0001', '{"name": "Read test sender", "role": "sender"}'),
  ('00000000-0000-4000-8000-0000000b0002', '{"name": "Read test carrier", "role": "carrier"}'),
  ('00000000-0000-4000-8000-0000000b0003', '{"name": "Read test other sender", "role": "sender"}');

-- Numbers before the test records exist (read as the carrier).
select pg_temp.as_user('00000000-0000-4000-8000-0000000b0002');
set local role authenticated;
create temp table t_before (totals jsonb);
grant all on t_before to authenticated;
insert into t_before select public.dashboard_totals();
reset role;
-- Back to "no signed-in person" for the next step (the database owner's writes).
select set_config('request.jwt.claims', '{}', true), set_config('request.jwt.claim.sub', '', true);

-- Test records, written as the database owner (no row guards in the way).
insert into journeys (id, carrier_id, carrier_name, origin, destination, departure, vehicle_type, spare_kg, status) values
  ('rt-trip', '00000000-0000-4000-8000-0000000b0002', 'Read test carrier', 'Islamabad', 'Lahore', '2099-01-01T08:00', 'Car', 10, 'Open');
insert into shipments (id, sender_id, sender_name, origin, destination, weight_kg, item_type, deadline, status, matching_ms, rejected_journey_ids, ai_flag) values
  ('rt-p1', '00000000-0000-4000-8000-0000000b0001', 'Read test sender', 'Islamabad', 'Lahore', 2.5, 'Small parcel', '2099-02-01T08:00', 'Delivered', 2, '{}', null),
  ('rt-p2', '00000000-0000-4000-8000-0000000b0003', 'Read test other sender', 'Islamabad', 'Lahore', 3, 'Small parcel', '2099-02-01T08:00', 'Carriers found', null, '{rt-trip}', null),
  -- rt-p3: the item check is still pending, so carriers must not see it
  ('rt-p3', '00000000-0000-4000-8000-0000000b0003', 'Read test other sender', 'Islamabad', 'Lahore', 1, 'Small parcel', '2099-02-01T08:00', 'Carriers found', null, '{}', 'pending');
insert into deliveries (id, shipment_id, journey_id, price, sender_accepted, carrier_accepted, status, escrow) values
  ('rt-d1', 'rt-p1', 'rt-trip', 425, true, true, 'Delivered', 'Released');
insert into ratings (id, delivery_id, rater_id, rater_role, rater_name, rated_name, stars, comment) values
  ('rt-r1', 'rt-d1', '00000000-0000-4000-8000-0000000b0001', 'sender', 'Read test sender', 'Read test carrier', 4, 'A private comment');

-- ---- Signed-out visitors ---------------------------------------------------------
-- No execute privilege for anon (through PUBLIC or directly), and yes for signed-in users.
select pg_temp.check('anon lacks EXECUTE on ' || f, not has_function_privilege('anon', 'public.' || f, 'execute'))
  from unnest(array['trip_space()', 'waiting_parcels()', 'carrier_ratings()', 'dashboard_totals()']) f;
select pg_temp.check('authenticated has EXECUTE on ' || f, has_function_privilege('authenticated', 'public.' || f, 'execute'))
  from unnest(array['trip_space()', 'waiting_parcels()', 'carrier_ratings()', 'dashboard_totals()']) f;
set local role anon;
select pg_temp.refused_42501('signed-out: trip_space', 'select * from public.trip_space()');
select pg_temp.refused_42501('signed-out: waiting_parcels', 'select * from public.waiting_parcels()');
select pg_temp.refused_42501('signed-out: carrier_ratings', 'select * from public.carrier_ratings()');
select pg_temp.refused_42501('signed-out: dashboard_totals', 'select public.dashboard_totals()');
reset role;

-- ---- A sender ---------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-4000-8000-0000000b0001');
set local role authenticated;
select pg_temp.check('sender: waiting_parcels is empty', (select count(*) from public.waiting_parcels()) = 0);
select pg_temp.check('sender: trip_space has two columns only', pg_temp.columns('select * from public.trip_space()') = 'booked_kg,journey_id');
select pg_temp.check('sender: trip_space shows 2.5 kg booked on the test trip',
  (select booked_kg from public.trip_space() where journey_id = 'rt-trip') = 2.5);
select pg_temp.check('sender: carrier_ratings has no comment or rater columns',
  pg_temp.columns('select * from public.carrier_ratings()') = 'average,carrier_id,n');
select pg_temp.check('sender: the test carrier has 4 from 1 rating',
  (select average = 4 and n = 1 from public.carrier_ratings() where carrier_id = '00000000-0000-4000-8000-0000000b0002'));
reset role;

-- ---- A carrier --------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-4000-8000-0000000b0002');
set local role authenticated;
select pg_temp.check('carrier: waiting_parcels returns only the allowed columns',
  pg_temp.columns('select * from public.waiting_parcels()') =
  'deadline,declined_trip_ids,destination,fee,id,item_type,origin,status,weight_kg');
select pg_temp.check('carrier: the parcel with a pending item check is hidden',
  not exists (select 1 from public.waiting_parcels() where id = 'rt-p3'));
select pg_temp.check('carrier: the waiting parcel shows with fee 200 + 90 x 3 = 470',
  (select fee = 470 from public.waiting_parcels() where id = 'rt-p2'));
select pg_temp.check('carrier: only their own declined trip is listed',
  (select declined_trip_ids = '{rt-trip}' from public.waiting_parcels() where id = 'rt-p2'));
select pg_temp.check('carrier: a delivered parcel is not offered as waiting',
  not exists (select 1 from public.waiting_parcels() where id = 'rt-p1'));
reset role;

-- ---- Another carrier does not see the first carrier's declined trip -------------------
select set_config('request.jwt.claims', '{}', true), set_config('request.jwt.claim.sub', '', true);
insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000b0004', '{"name": "Read test carrier two", "role": "carrier"}');
select pg_temp.as_user('00000000-0000-4000-8000-0000000b0004');
set local role authenticated;
select pg_temp.check('carrier two: sees the parcel but not the first carrier''s declined trip',
  (select declined_trip_ids = '{}' from public.waiting_parcels() where id = 'rt-p2'));
reset role;
select set_config('request.jwt.claims', '{}', true), set_config('request.jwt.claim.sub', '', true);

-- ---- The totals: how much each number moved because of the test records ---------------
select pg_temp.as_user('00000000-0000-4000-8000-0000000b0001');
set local role authenticated;
create temp table t_after (totals jsonb);
grant all on t_after to authenticated;
insert into t_after select public.dashboard_totals();
reset role;
select pg_temp.check('totals: 3 more parcels',
  ((select totals->>'shipments' from t_after)::int - (select totals->>'shipments' from t_before)::int) = 3);
select pg_temp.check('totals: 1 more match and 1 more delivered',
  ((select totals->>'matches' from t_after)::int - (select totals->>'matches' from t_before)::int) = 1
  and ((select totals->>'delivered' from t_after)::int - (select totals->>'delivered' from t_before)::int) = 1);
select pg_temp.check('totals: cost saved rose by 1335 - 425 = 910',
  ((select totals->>'cost_saved' from t_after)::numeric - (select totals->>'cost_saved' from t_before)::numeric) = 910);
select pg_temp.check('totals: the savings percentage is a whole number from 0 to 100',
  (select (totals->>'saved_percent')::numeric between 0 and 100
     and (totals->>'saved_percent')::numeric = round((totals->>'saved_percent')::numeric) from t_after));
select pg_temp.check('totals: the JSON holds only counts and sums (the expected keys, no names)',
  (select array(select k from jsonb_object_keys(totals) k order by k collate "C") from t_after) =
  array['avg_matching_ms','avg_utilisation_pct','by_status','cost_saved','delivered','matches','saved_percent','shipments','timed','utilisation_count']);

rollback;
