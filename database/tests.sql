-- RaastaShare backend: tests for the database rules.
-- Run in Supabase > SQL Editor, in an empty query tab, after any change to
-- the database files. It changes nothing: everything happens inside one
-- transaction that is undone at the end (the last line, "rollback").
--
-- How to read the result:
--   * Every check prints a line starting "PASS".
--   * If a rule is broken, the run stops with an error starting "FAIL",
--     which names the check. Nothing is kept either way.
--
-- It makes three test accounts (a sender and two carriers), then tries what
-- the app allows and what it must refuse, as those people.

begin;

-- ---- Test helpers -------------------------------------------------------------

-- Act as one of the test accounts, the way a signed-in browser would.
create function pg_temp.as_user(who uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', who::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated')::text, true);
end $$;

-- The statement must be refused: an error, or no row changed.
create function pg_temp.refused(label text, statement text) returns void language plpgsql as $$
declare
  changed int;
begin
  begin
    execute statement;
    get diagnostics changed = row_count;
  exception when others then
    raise notice 'PASS (refused): %', label;
    return;
  end;
  if changed = 0 then
    raise notice 'PASS (refused): %', label;
    return;
  end if;
  raise exception 'FAIL: "%" was allowed but must be refused', label;
end $$;

-- The statement must work and change at least one row.
create function pg_temp.allowed(label text, statement text) returns void language plpgsql as $$
declare
  changed int;
begin
  execute statement;
  get diagnostics changed = row_count;
  if changed = 0 then raise exception 'FAIL: "%" changed nothing', label; end if;
  raise notice 'PASS (allowed): %', label;
exception when others then
  if sqlerrm like 'FAIL:%' then raise; end if;
  raise exception 'FAIL: "%" was refused: %', label, sqlerrm;
end $$;

create function pg_temp.check(label text, ok boolean) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'FAIL: %', label; end if;
  raise notice 'PASS: %', label;
end $$;

-- Times in the form the app saves ("2026-11-29T08:00"), counted from now.
create function pg_temp.at(days int) returns text language sql as $$
  select to_char((now() at time zone 'Asia/Karachi') + make_interval(days => days), 'YYYY-MM-DD"T"HH24:MI')
$$;

grant execute on all functions in schema pg_temp to authenticated;

-- ---- Test accounts (their profiles are made by the sign-up trigger) ----------------

insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-4000-8000-00000000a001', '{"name": "Rules test sender", "role": "sender"}'),
  ('00000000-0000-4000-8000-00000000a002', '{"name": "Rules test carrier", "role": "carrier"}'),
  ('00000000-0000-4000-8000-00000000a003', '{"name": "Rules test carrier two", "role": "carrier"}');

set local role authenticated;

-- ---- Posting trips and parcels (audit finding 3 and 4) ---------------------------------

select pg_temp.as_user('00000000-0000-4000-8000-00000000a002');
select pg_temp.allowed('a carrier posts a trip in their own name', format($q$
  insert into journeys (id, carrier_name, origin, destination, departure, vehicle_type, spare_kg)
  values ('t-trip', 'Rules test carrier', 'Islamabad', 'Lahore', %L, 'Car', 10) $q$, pg_temp.at(1)));
select pg_temp.refused('a carrier posts a trip in someone else''s name', format($q$
  insert into journeys (id, carrier_name, origin, destination, departure, vehicle_type, spare_kg)
  values ('t-fake', 'Rules test sender', 'Islamabad', 'Lahore', %L, 'Car', 10) $q$, pg_temp.at(1)));
select pg_temp.refused('a trip with a departure that is not a date',
  $q$ insert into journeys (id, carrier_name, origin, destination, departure, vehicle_type, spare_kg)
      values ('t-bad', 'Rules test carrier', 'Islamabad', 'Lahore', 'tomorrow', 'Car', 10) $q$);
select pg_temp.refused('a trip on a day that does not exist',
  $q$ insert into journeys (id, carrier_name, origin, destination, departure, vehicle_type, spare_kg)
      values ('t-bad2', 'Rules test carrier', 'Islamabad', 'Lahore', '2026-13-40T08:00', 'Car', 10) $q$);
select pg_temp.refused('a carrier renames their trip',
  $q$ update journeys set carrier_name = 'Rules test carrier two' where id = 't-trip' $q$);

select pg_temp.as_user('00000000-0000-4000-8000-00000000a003');
select pg_temp.allowed('a second carrier posts a motorbike trip', format($q$
  insert into journeys (id, carrier_name, origin, destination, departure, vehicle_type, spare_kg)
  values ('t-bike', 'Rules test carrier two', 'Islamabad', 'Lahore', %L, 'Motorbike', 8) $q$, pg_temp.at(1)));

select pg_temp.as_user('00000000-0000-4000-8000-00000000a001');
select pg_temp.allowed('a sender posts a parcel in their own name', format($q$
  insert into shipments (id, sender_name, origin, destination, weight_kg, item_type, deadline, status)
  values ('t-parcel', 'Rules test sender', 'Islamabad', 'Lahore', 5, 'Small parcel', %L, 'Carriers found') $q$, pg_temp.at(3)));
select pg_temp.allowed('a sender posts a parcel the item check flagged', format($q$
  insert into shipments (id, sender_name, origin, destination, weight_kg, item_type, deadline, status, ai_flag)
  values ('t-flagged', 'Rules test sender', 'Islamabad', 'Lahore', 2, 'Small parcel', %L, 'Carriers found', 'pending') $q$, pg_temp.at(3)));
select pg_temp.refused('a sender posts a parcel in someone else''s name', format($q$
  insert into shipments (id, sender_name, origin, destination, weight_kg, item_type, deadline, status)
  values ('t-fake-parcel', 'Rules test carrier', 'Islamabad', 'Lahore', 5, 'Small parcel', %L, 'Carriers found') $q$, pg_temp.at(3)));

-- ---- Changing parcels (finding 1) --------------------------------------------------------

select pg_temp.refused('a sender clears the item check flag on their own parcel',
  $q$ update shipments set ai_flag = 'allowed' where id = 't-flagged' $q$);
select pg_temp.refused('a sender changes the weight after posting',
  $q$ update shipments set weight_kg = 1 where id = 't-parcel' $q$);

select pg_temp.as_user('00000000-0000-4000-8000-00000000a002');
select pg_temp.refused('a carrier changes the weight of someone else''s parcel',
  $q$ update shipments set weight_kg = 1 where id = 't-parcel' $q$);
select pg_temp.refused('a carrier marks someone else''s parcel delivered',
  $q$ update shipments set status = 'Delivered' where id = 't-parcel' $q$);
select pg_temp.allowed('a carrier''s new trip moves a waiting parcel to "Carriers found"',
  $q$ update shipments set status = 'Carriers found' where id = 't-parcel' $q$);

-- ---- Requests and the price (findings 2 and 6) -------------------------------------------

select pg_temp.as_user('00000000-0000-4000-8000-00000000a001');
select pg_temp.refused('a request with the wrong price',
  $q$ insert into deliveries (id, shipment_id, journey_id, price, sender_accepted, status, escrow)
      values ('t-cheap', 't-parcel', 't-trip', 1, true, 'Awaiting acceptance', 'Not paid yet') $q$);
select pg_temp.refused('a request for a parcel still waiting for the admin''s item check',
  $q$ insert into deliveries (id, shipment_id, journey_id, price, sender_accepted, status, escrow)
      values ('t-flag-request', 't-flagged', 't-trip', 320, true, 'Awaiting acceptance', 'Not paid yet') $q$);
select pg_temp.allowed('the sender requests a carrier at the real price (Islamabad to Lahore is the middle band: PKR 200 + 90 x 5 kg = 650)',
  $q$ insert into deliveries (id, shipment_id, journey_id, price, sender_accepted, status, escrow)
      values ('t-delivery', 't-parcel', 't-trip', 650, true, 'Awaiting acceptance', 'Not paid yet') $q$);

select pg_temp.as_user('00000000-0000-4000-8000-00000000a003');
select pg_temp.refused('a second live request for the same parcel',
  $q$ insert into deliveries (id, shipment_id, journey_id, price, carrier_accepted, status, escrow)
      values ('t-second', 't-parcel', 't-bike', 650, true, 'Awaiting acceptance', 'Not paid yet') $q$);

select pg_temp.as_user('00000000-0000-4000-8000-00000000a002');
select pg_temp.refused('the carrier accepts for the sender',
  $q$ update deliveries set sender_accepted = false where id = 't-delivery' $q$);
select pg_temp.allowed('the carrier accepts: the delivery is booked',
  $q$ update deliveries set carrier_accepted = true, status = 'Awaiting pickup', escrow = 'Held in escrow'
      where id = 't-delivery' $q$);
select pg_temp.check('the carrier cannot read the codes',
  not exists (select 1 from delivery_codes where delivery_id = 't-delivery'));

select pg_temp.as_user('00000000-0000-4000-8000-00000000a001');
select pg_temp.check('the sender can read the two codes, and they are different 4-digit numbers',
  (select pickup_otp ~ '^[1-9][0-9]{3}$' and delivery_otp ~ '^[1-9][0-9]{3}$' and pickup_otp <> delivery_otp
   from delivery_codes where delivery_id = 't-delivery'));
select pg_temp.refused('the sender lowers the price after both accepted',
  $q$ update deliveries set price = 1 where id = 't-delivery' $q$);
select pg_temp.refused('the sender moves the delivery to another trip',
  $q$ update deliveries set journey_id = 't-bike' where id = 't-delivery' $q$);
select pg_temp.refused('the sender marks the delivery delivered without a code',
  $q$ update deliveries set status = 'Delivered' where id = 't-delivery' $q$);
select pg_temp.refused('the sender releases the money',
  $q$ update deliveries set escrow = 'Released to carrier' where id = 't-delivery' $q$);
select pg_temp.refused('the sender marks the delivery refunded',
  $q$ update deliveries set status = 'Refunded' where id = 't-delivery' $q$);

-- ---- Review fixes of 2 Dec 2026 (database/07-review-fixes.sql) -------------------------------

select pg_temp.as_user('00000000-0000-4000-8000-00000000a002');
select pg_temp.refused('a trip with a vehicle the app does not know', format($q$
  insert into journeys (id, carrier_name, origin, destination, departure, vehicle_type, spare_kg)
  values ('t-x', 'Rules test carrier', 'Islamabad', 'Lahore', %L, 'Rocket', 10) $q$, pg_temp.at(1)));

select pg_temp.as_user('00000000-0000-4000-8000-00000000a001');
select pg_temp.allowed('a sender posts two more parcels', format($q$
  insert into shipments (id, sender_name, origin, destination, weight_kg, item_type, deadline, status)
  values ('t-parcel2', 'Rules test sender', 'Islamabad', 'Lahore', 3, 'Small parcel', %L, 'Carriers found'),
         ('t-parcel3', 'Rules test sender', 'Islamabad', 'Lahore', 4, 'Small parcel', %L, 'Carriers found') $q$,
  pg_temp.at(3), pg_temp.at(3)));
select pg_temp.refused('a request that starts with both people already accepted',
  $q$ insert into deliveries (id, shipment_id, journey_id, price, sender_accepted, carrier_accepted, status, escrow)
      values ('t-both', 't-parcel3', 't-trip', 440, true, true, 'Awaiting acceptance', 'Not paid yet') $q$);
select pg_temp.allowed('a sender posts a parcel on another route', format($q$
  insert into shipments (id, sender_name, origin, destination, weight_kg, item_type, deadline, status)
  values ('t-parcel4', 'Rules test sender', 'Lahore', 'Multan', 2, 'Small parcel', %L, 'Carriers found') $q$, pg_temp.at(3)));
select pg_temp.refused('a request for a trip on another route',
  $q$ insert into deliveries (id, shipment_id, journey_id, price, sender_accepted, status, escrow)
      values ('t-route', 't-parcel4', 't-trip', 380, true, 'Awaiting acceptance', 'Not paid yet') $q$);
select pg_temp.allowed('the sender requests a carrier for parcel 2',
  $q$ insert into deliveries (id, shipment_id, journey_id, price, sender_accepted, status, escrow)
      values ('t-d2', 't-parcel2', 't-trip', 470, true, 'Awaiting acceptance', 'Not paid yet') $q$);

select pg_temp.as_user('00000000-0000-4000-8000-00000000a002');
select pg_temp.refused('a carrier starts a request with the sender already accepted',
  $q$ insert into deliveries (id, shipment_id, journey_id, price, sender_accepted, status, escrow)
      values ('t-d3', 't-parcel3', 't-trip', 440, true, 'Awaiting acceptance', 'Not paid yet') $q$);
select pg_temp.allowed('the carrier sends only their own accept',
  $q$ update deliveries set carrier_accepted = true where id = 't-d2' $q$);
select pg_temp.check('the database books it once both have accepted',
  (select status = 'Awaiting pickup' and escrow = 'Held in escrow' from deliveries where id = 't-d2'));
select pg_temp.refused('the carrier deletes a booked delivery',
  $q$ delete from deliveries where id = 't-d2' $q$);

select pg_temp.as_user('00000000-0000-4000-8000-00000000a001');
select pg_temp.allowed('the sender reports a problem: the delivery is frozen',
  $q$ update deliveries set status = 'Disputed', escrow = 'Frozen', dispute_reason = 'test' where id = 't-d2' $q$);
select pg_temp.refused('the sender moves a frozen delivery back to awaiting pickup',
  $q$ update deliveries set status = 'Awaiting pickup' where id = 't-d2' $q$);
select pg_temp.refused('the sender unfreezes the money',
  $q$ update deliveries set escrow = 'Held in escrow' where id = 't-d2' $q$);
select pg_temp.refused('the sender deletes a frozen delivery',
  $q$ delete from deliveries where id = 't-d2' $q$);

-- (Entering a code switches on a server-only flag for the rest of the run,
-- so the checks of who may do what stay above this line.)

-- ---- Entering the codes --------------------------------------------------------------------

-- The test reads the codes as the sender, who would read them out loud.
create temporary table t_codes on commit drop as
  select pickup_otp, delivery_otp from delivery_codes where delivery_id = 't-delivery';

select pg_temp.as_user('00000000-0000-4000-8000-00000000a001');
select pg_temp.check('only the carrier can enter a code',
  public.enter_code('t-delivery', 'pickup', (select pickup_otp from t_codes)) ? 'error');

select pg_temp.as_user('00000000-0000-4000-8000-00000000a002');
select pg_temp.check('a wrong pickup code is refused and counted',
  public.enter_code('t-delivery', 'pickup', '0000') ->> 'outcome' = 'wrong');
select pg_temp.check('the right pickup code starts the trip',
  public.enter_code('t-delivery', 'pickup', (select pickup_otp from t_codes)) ->> 'outcome' = 'ok');
select pg_temp.check('the delivery is now in transit',
  (select status = 'In transit' from deliveries where id = 't-delivery'));
select pg_temp.check('the right delivery code finishes it',
  public.enter_code('t-delivery', 'delivery', (select delivery_otp from t_codes)) ->> 'outcome' = 'ok');
select pg_temp.check('the money is released to the carrier, at the agreed price',
  (select status = 'Delivered' and escrow = 'Released to carrier' and price = 650
   from deliveries where id = 't-delivery'));

-- ---- "Does another carrier fit?" uses the vehicle rule (finding 5) ---------------------------

select pg_temp.check('a motorbike does not take a bulky item',
  not public.vehicle_takes('Motorbike', 'Bulky item', 5, 'Islamabad', 'Lahore'));
select pg_temp.check('a motorbike takes at most 10 kg',
  not public.vehicle_takes('Motorbike', 'Small parcel', 11, 'Islamabad', 'Lahore'));
select pg_temp.check('a bus traveller takes 15 kg of documents',
  public.vehicle_takes('Bus traveller (luggage)', 'Documents', 15, 'Lahore', 'Multan'));
select pg_temp.check('a car takes perishables on a short trip (Lahore to Islamabad)',
  public.vehicle_takes('Car', 'Perishables', 5, 'Lahore', 'Islamabad'));
select pg_temp.check('a car does not take perishables on a long trip (Lahore to Karachi)',
  not public.vehicle_takes('Car', 'Perishables', 5, 'Lahore', 'Karachi'));
select pg_temp.check('a van takes a bulky item',
  public.vehicle_takes('Van / Pickup', 'Bulky item', 100, 'Karachi', 'Quetta'));

-- ---- Codes (finding 11) -----------------------------------------------------------------------

reset role;
select pg_temp.check('500 new codes are all 4-digit numbers from 1000 to 9999',
  (select bool_and(c::int between 1000 and 9999) from (select public.new_code() as c from generate_series(1, 500)) x));

-- Undo everything this test made.
rollback;
