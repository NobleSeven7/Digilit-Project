-- RaastaShare backend, part 6: fixes from the code audit (29 Nov 2026).
-- Run in Supabase > SQL Editor, in an empty query tab, AFTER
-- 05-upgrades.sql. Safe to run again.
--
-- Why this file exists: the app's Supabase key is public on purpose, so a
-- signed-in person can skip the app's screens and send changes straight to
-- the database. These rules make the database refuse what the screens
-- already never do. Nothing changes for people using the app normally.
--
-- What it does, in plain words (numbers are the audit's):
--   1. Parcels: only the admin can clear the "possibly prohibited" flag, and
--      after a parcel is posted only its status (and the list of carriers
--      who said no) can change. The route, weight, item and names stay.
--   2. Deliveries: the price, the parcel and the trip of a request can never
--      change, and a new request must have the real price (200 + 60 per kg).
--      A parcel still waiting for the admin's check cannot get a request.
--   3. Names: a trip or parcel must carry the name of the account adding it,
--      and the name on a trip cannot be changed later.
--   4. Dates: a departure or deadline must be a real date and time, so one
--      bad value can no longer stop the 5-minute tidy-up for everyone.
--   5. "Does another carrier fit?" now also checks the vehicle rule (which
--      items each vehicle takes and its weight limit), like the app does.
--   6. A parcel can have only one live request at a time.
--  11. Pickup and delivery codes come from a secure random source.
--
-- If step 4 fails with "is violated by some row", a trip or parcel already
-- has a broken date. Ask in the project thread before changing it.

-- ---- 3. Names must match the account ------------------------------------

drop policy if exists "Carriers add their own trips" on journeys;
create policy "Carriers add their own trips" on journeys for insert to authenticated
  with check (carrier_id = auth.uid() and public.my_role() = 'carrier'
              and carrier_name = public.my_name());

drop policy if exists "Senders add their own parcels" on shipments;
create policy "Senders add their own parcels" on shipments for insert to authenticated
  with check (sender_id = auth.uid() and public.my_role() = 'sender'
              and sender_name = public.my_name());

create or replace function public.guard_journey() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(current_setting('raastashare.server_change', true), '') = 'on' or public.is_admin()
     or auth.uid() is null then
    return new;
  end if;
  if new.carrier_id is distinct from old.carrier_id or new.carrier_name is distinct from old.carrier_name then
    raise exception 'The carrier on a trip cannot be changed';
  end if;
  return new;
end;
$$;
drop trigger if exists guard_journey on journeys;
create trigger guard_journey before update on journeys
  for each row execute function public.guard_journey();

-- ---- 1. Parcels: what may change after posting ------------------------------

create or replace function public.guard_shipment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(current_setting('raastashare.server_change', true), '') = 'on' or public.is_admin()
     or auth.uid() is null then
    return new;
  end if;
  if new.ai_flag is distinct from old.ai_flag or new.ai_check is distinct from old.ai_check then
    raise exception 'Only the admin can change the item check on a parcel';
  end if;
  -- Everything except the status, the carriers who said no, and the app's
  -- small extra notes stays as it was posted.
  if (to_jsonb(new) - 'status' - 'rejected_journey_ids' - 'extra')
     is distinct from (to_jsonb(old) - 'status' - 'rejected_journey_ids' - 'extra') then
    raise exception 'A posted parcel cannot be changed, only its status';
  end if;
  -- Delivered and Cancelled are set by the server or the admin.
  if new.status is distinct from old.status and new.status not in
     ('Carriers found', 'Unmatched – Retrying', 'Flagged for admin review', 'Matched', 'Disputed') then
    raise exception 'That parcel status is set by the server';
  end if;
  return new;
end;
$$;
drop trigger if exists guard_shipment on shipments;
create trigger guard_shipment before update on shipments
  for each row execute function public.guard_shipment();

-- ---- 2. Deliveries: the deal cannot change ----------------------------------
-- The same as 05-upgrades.sql, plus the lines marked "new".

create or replace function public.guard_delivery() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  is_sender boolean;
  is_carrier boolean;
  parcel public.shipments;
begin
  if coalesce(current_setting('raastashare.server_change', true), '') = 'on' or public.is_admin()
     or auth.uid() is null then
    return new;
  end if;
  select s.sender_id = auth.uid(), j.carrier_id = auth.uid() into is_sender, is_carrier
  from public.shipments s, public.journeys j
  where s.id = new.shipment_id and j.id = new.journey_id;

  if tg_op = 'UPDATE' then
    -- new: the deal both people agreed to stays the same.
    if new.price is distinct from old.price or new.shipment_id is distinct from old.shipment_id
       or new.journey_id is distinct from old.journey_id then
      raise exception 'The price, parcel and trip of a delivery cannot be changed';
    end if;
    if new.sender_accepted is distinct from old.sender_accepted and not coalesce(is_sender, false) then
      raise exception 'Only the sender can accept for the sender';
    end if;
    if new.carrier_accepted is distinct from old.carrier_accepted and not coalesce(is_carrier, false) then
      raise exception 'Only the carrier can accept for the carrier';
    end if;
    if new.wrong_attempts is distinct from old.wrong_attempts
       or new.wrong_pickup_attempts is distinct from old.wrong_pickup_attempts then
      raise exception 'Wrong-code counts are kept by the server';
    end if;
    -- new: 'Refunded' added; only the admin refunds.
    if new.status is distinct from old.status and new.status in ('In transit', 'Delivered', 'Cancelled', 'Refunded') then
      raise exception 'Pickup, delivery, cancelling and refunds are done by the server';
    end if;
    if new.escrow is distinct from old.escrow and new.escrow in ('Released to carrier', 'Refunded to sender') then
      raise exception 'Only the admin or a correct delivery code moves the money';
    end if;
    if new.status = 'Awaiting pickup' and old.status is distinct from 'Awaiting pickup'
       and not (new.sender_accepted and new.carrier_accepted) then
      raise exception 'Both people must accept first';
    end if;
  else
    if new.status <> 'Awaiting acceptance' or new.escrow <> 'Not paid yet' then
      raise exception 'A new request starts as awaiting acceptance';
    end if;
    -- new: the real price, and no request while the admin still has to check the item.
    select * into parcel from public.shipments where id = new.shipment_id;
    if new.price is distinct from 200 + 60 * parcel.weight_kg then
      raise exception 'The price must be PKR 200 plus PKR 60 per kg';
    end if;
    if parcel.ai_flag = 'pending' then
      raise exception 'This parcel is waiting for the admin to check the item';
    end if;
  end if;
  return new;
end;
$$;

-- ---- 4. Dates must be real dates ---------------------------------------------
-- The app saves times as "2026-11-19T08:00". Only that form is accepted, and
-- it must be a real date (pk_time in 03-codes-and-timers.sql reads it), so a
-- bad value is refused when it is saved instead of breaking the tidy-up.

alter table journeys drop constraint if exists journeys_departure_is_a_time;
alter table journeys add constraint journeys_departure_is_a_time
  check (departure ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$' and public.pk_time(departure) is not null);
alter table shipments drop constraint if exists shipments_deadline_is_a_time;
alter table shipments add constraint shipments_deadline_is_a_time
  check (deadline ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$' and public.pk_time(deadline) is not null);

-- ---- 5. "Does another carrier fit?" with the vehicle rule --------------------
-- Keep in step with checkCompatibility in src/lib/matching.js and VEHICLES /
-- TRIP_HOURS in src/data/constants.js: if one changes, change the other.

create or replace function public.vehicle_takes(vehicle text, item text, kg numeric, origin text, destination text)
returns boolean
language sql immutable set search_path = '' as $$
  select case vehicle
    when 'Motorbike' then item in ('Documents', 'Small parcel') and kg <= 10
    when 'Bus traveller (luggage)' then item in ('Documents', 'Small parcel') and kg <= 15
    when 'Car' then item in ('Documents', 'Small parcel', 'Fragile item')
      -- A car carries perishables only on trips under 6 hours.
      or (item = 'Perishables' and (least(origin, destination) || '|' || greatest(origin, destination)) in (
        'Islamabad|Rawalpindi', 'Islamabad|Lahore', 'Islamabad|Peshawar', 'Lahore|Rawalpindi',
        'Peshawar|Rawalpindi', 'Faisalabad|Islamabad', 'Faisalabad|Rawalpindi', 'Faisalabad|Lahore',
        'Lahore|Multan', 'Faisalabad|Multan'))
    when 'Van / Pickup' then item in ('Documents', 'Small parcel', 'Fragile item', 'Perishables', 'Bulky item')
    else false
  end;
$$;

create or replace function public.another_trip_fits(parcel text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.shipments s
    join public.journeys j on j.origin = s.origin and j.destination = s.destination
    where s.id = parcel
      and j.status = 'Open'
      and public.pk_time(j.departure) > now()
      and public.pk_time(j.departure) < public.pk_time(s.deadline)
      and not (j.id = any (s.rejected_journey_ids))
      and public.vehicle_takes(j.vehicle_type, s.item_type, s.weight_kg, s.origin, s.destination)
      and j.spare_kg - coalesce((
        select sum(s2.weight_kg) from public.deliveries d2 join public.shipments s2 on s2.id = d2.shipment_id
        where d2.journey_id = j.id
          and d2.status in ('Awaiting pickup', 'In transit', 'Delivered', 'Disputed')), 0) >= s.weight_kg
  );
$$;

-- ---- 6. One live request per parcel ----------------------------------------------
-- If this fails with "could not create unique index", a parcel already has
-- two live requests. Ask in the project thread before changing it.

create unique index if not exists one_live_request_per_parcel on deliveries (shipment_id)
  where status in ('Awaiting acceptance', 'Awaiting pickup', 'In transit', 'Delivered', 'Disputed');

-- ---- 11. Codes from a secure random source -----------------------------------------
-- gen_random_bytes comes with Supabase (the pgcrypto extension).

create extension if not exists pgcrypto with schema extensions;
create or replace function public.new_code() returns text
language sql volatile set search_path = '' as $$
  select (1000 + ('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint % 9000)::text;
$$;
