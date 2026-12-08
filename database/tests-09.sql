-- Tests for the phase B read rules (09-read-rules.sql).
-- Run in Supabase > SQL Editor, in an empty query tab, AFTER 08-read-functions.sql
-- and 09-read-rules.sql. It changes nothing: everything is undone at the end (the
-- last line, "rollback"). Same reading as the other test files: the editor only shows
-- the last result, so a clean finish (no error) means every check passed; a broken
-- check stops the run with an error starting "FAIL".
-- It uses its own test people and records, so your real data is not in the way.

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
-- The call must be refused for lack of privilege: SQLSTATE 42501 and nothing else.
create function pg_temp.refused_42501(label text, statement text) returns void language plpgsql as $$
begin
  begin execute statement;
  exception when insufficient_privilege then raise notice 'PASS (42501): %', label; return;
  end;
  raise exception 'FAIL: "%" was allowed but must be refused', label;
end $$;
-- The call must be refused by a rule (any error from the row rules or guards).
create function pg_temp.refused(label text, statement text) returns void language plpgsql as $$
begin
  begin execute statement; exception when others then raise notice 'PASS (refused): %', label; return; end;
  raise exception 'FAIL: "%" was allowed but must be refused', label;
end $$;

-- Five test people: a sender, a carrier, a second sender and a second carrier who
-- are NOT on the test delivery, and an admin.
insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000c0001', '{"name": "Rule test sender", "role": "sender"}'),
  ('00000000-0000-4000-8000-0000000c0002', '{"name": "Rule test carrier", "role": "carrier"}'),
  ('00000000-0000-4000-8000-0000000c0003', '{"name": "Rule test other sender", "role": "sender"}'),
  ('00000000-0000-4000-8000-0000000c0004', '{"name": "Rule test other carrier", "role": "carrier"}'),
  ('00000000-0000-4000-8000-0000000c0005', '{"name": "Rule test admin", "role": "sender"}');
update profiles set is_admin = true where id = '00000000-0000-4000-8000-0000000c0005';

-- Test records, written as the database owner (no row guards in the way).
insert into journeys (id, carrier_id, carrier_name, origin, destination, departure, vehicle_type, spare_kg, status) values
  ('ru-trip', '00000000-0000-4000-8000-0000000c0002', 'Rule test carrier', 'Islamabad', 'Lahore', '2099-01-01T08:00', 'Car', 10, 'Open'),
  ('ru-trip2', '00000000-0000-4000-8000-0000000c0004', 'Rule test other carrier', 'Islamabad', 'Lahore', '2099-01-01T09:00', 'Car', 10, 'Open');
insert into shipments (id, sender_id, sender_name, origin, destination, weight_kg, item_type, deadline, status, matching_ms, rejected_journey_ids, ai_flag) values
  ('ru-p1', '00000000-0000-4000-8000-0000000c0001', 'Rule test sender', 'Islamabad', 'Lahore', 2.5, 'Small parcel', '2099-02-01T08:00', 'Delivered', 2, '{}', null),
  ('ru-p2', '00000000-0000-4000-8000-0000000c0003', 'Rule test other sender', 'Islamabad', 'Lahore', 3, 'Small parcel', '2099-02-01T08:00', 'Matched', 1, '{}', null);
insert into deliveries (id, shipment_id, journey_id, price, sender_accepted, carrier_accepted, status, escrow) values
  ('ru-d1', 'ru-p1', 'ru-trip', 425, true, true, 'Delivered', 'Released'),
  ('ru-d2', 'ru-p2', 'ru-trip2', 470, true, true, 'Awaiting pickup', 'Held');
insert into ratings (id, delivery_id, rater_id, rater_role, rater_name, rated_name, stars, comment) values
  ('ru-r1', 'ru-d1', '00000000-0000-4000-8000-0000000c0001', 'sender', 'Rule test sender', 'Rule test carrier', 4, 'Sender comment'),
  ('ru-r2', 'ru-d1', '00000000-0000-4000-8000-0000000c0002', 'carrier', 'Rule test carrier', 'Rule test sender', 5, 'Carrier comment');

-- ---- Signed-out visitors ---------------------------------------------------------
set local role anon;
select pg_temp.refused_42501('signed-out: deliveries', 'select * from public.deliveries');
select pg_temp.refused_42501('signed-out: ratings', 'select * from public.ratings');
reset role;

-- ---- The sender on ru-d1 ----------------------------------------------------------
select pg_temp.as_user('00000000-0000-4000-8000-0000000c0001');
set local role authenticated;
select pg_temp.check('sender: reads their delivery', (select count(*) from public.deliveries where id = 'ru-d1') = 1);
select pg_temp.check('sender: does not read another sender''s delivery', (select count(*) from public.deliveries where id = 'ru-d2') = 0);
select pg_temp.check('sender: reads both ratings (stars and comments) on their delivery',
  (select count(*) from public.ratings where id in ('ru-r1', 'ru-r2') and comment is not null) = 2);
reset role;

-- ---- The carrier on ru-d1 ---------------------------------------------------------
select pg_temp.as_user('00000000-0000-4000-8000-0000000c0002');
set local role authenticated;
select pg_temp.check('carrier: reads their delivery', (select count(*) from public.deliveries where id = 'ru-d1') = 1);
select pg_temp.check('carrier: does not read another carrier''s delivery', (select count(*) from public.deliveries where id = 'ru-d2') = 0);
select pg_temp.check('carrier: reads both ratings (stars and comments) on their delivery',
  (select count(*) from public.ratings where id in ('ru-r1', 'ru-r2') and comment is not null) = 2);
reset role;

-- ---- Signed-in accounts that are not on ru-d1 -------------------------------------
select pg_temp.as_user('00000000-0000-4000-8000-0000000c0003');
set local role authenticated;
select pg_temp.check('other sender: does not read ru-d1', (select count(*) from public.deliveries where id = 'ru-d1') = 0);
select pg_temp.check('other sender: reads their own delivery ru-d2', (select count(*) from public.deliveries where id = 'ru-d2') = 1);
select pg_temp.check('other sender: reads no rating or comment from ru-d1', (select count(*) from public.ratings where delivery_id = 'ru-d1') = 0);
reset role;
select pg_temp.as_user('00000000-0000-4000-8000-0000000c0004');
set local role authenticated;
select pg_temp.check('other carrier: does not read ru-d1', (select count(*) from public.deliveries where id = 'ru-d1') = 0);
select pg_temp.check('other carrier: reads no rating or comment from ru-d1', (select count(*) from public.ratings where delivery_id = 'ru-d1') = 0);

-- The summaries still work for an account that can no longer read the rows.
select pg_temp.check('other carrier: trip_space still counts the booked kg on a trip they do not carry',
  (select booked_kg from public.trip_space() where journey_id = 'ru-trip') = 2.5);
select pg_temp.check('other carrier: carrier_ratings still gives the average (no comments)',
  (select average from public.carrier_ratings() where carrier_id = '00000000-0000-4000-8000-0000000c0002') = 4.0);
select pg_temp.check('other carrier: dashboard_totals still works',
  (select (public.dashboard_totals() ->> 'shipments')::int from (select 1) x) >= 2);
reset role;

-- ---- The admin --------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-4000-8000-0000000c0005');
set local role authenticated;
select pg_temp.check('admin: reads every delivery', (select count(*) from public.deliveries where id in ('ru-d1', 'ru-d2')) = 2);
select pg_temp.check('admin: reads every rating with its comment',
  (select count(*) from public.ratings where id in ('ru-r1', 'ru-r2') and comment is not null) = 2);
reset role;

-- ---- Writing still works for the people on a delivery ------------------------------
-- A sender starts a delivery and can read it straight back.
select pg_temp.as_user('00000000-0000-4000-8000-0000000c0003');
set local role authenticated;
insert into public.shipments (id, sender_id, sender_name, origin, destination, weight_kg, item_type, deadline, status)
  values ('ru-p3', '00000000-0000-4000-8000-0000000c0003', 'Rule test other sender', 'Islamabad', 'Lahore', 1, 'Small parcel', '2099-02-01T08:00', 'Carriers found');
insert into public.deliveries (id, shipment_id, journey_id, price, sender_accepted, carrier_accepted, status, escrow)
  values ('ru-d3', 'ru-p3', 'ru-trip', 290, false, false, 'Awaiting acceptance', 'Not paid yet');
select pg_temp.check('sender: a delivery they just created can be read back', (select count(*) from public.deliveries where id = 'ru-d3') = 1);
reset role;
select pg_temp.as_user('00000000-0000-4000-8000-0000000c0004');
set local role authenticated;
select pg_temp.check('an account not on that delivery does not read it', (select count(*) from public.deliveries where id = 'ru-d3') = 0);
reset role;
-- The carrier on ru-d1 can still rate (the rating is read back by both people only).
select pg_temp.as_user('00000000-0000-4000-8000-0000000c0003');
set local role authenticated;
select pg_temp.refused('an account not on a delivery cannot rate it',
  $q$ insert into public.ratings (id, delivery_id, rater_id, rater_role, rater_name, rated_name, stars)
      values ('ru-r9', 'ru-d1', '00000000-0000-4000-8000-0000000c0003', 'sender', 'Rule test other sender', 'Rule test carrier', 1) $q$);
reset role;

rollback;
