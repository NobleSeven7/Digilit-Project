-- RaastaShare backend: fixes from the full code review of 2 Dec 2026
-- (Critical and High findings that live in the database).
-- Run once in Supabase > SQL Editor, then run tests.sql to check the rules.
--
--   1. A new request can no longer arrive already "accepted" by the other side,
--      and must fit the trip (same route, open, vehicle takes the item).
--   2. A frozen / disputed delivery stays frozen: only the admin moves it on.
--   3. When both people have accepted, the DATABASE books it (Awaiting pickup,
--      Held in escrow). Two accepts at the same moment no longer get stuck.
--   4. Only the sender can delete a request, and only while it awaits acceptance.
--   5. tidy_up also frees parcels left as "Matched" when their request expires.
--   6. A trip must name a vehicle the app knows.

-- ---- 1, 2, 3. guard_delivery -------------------------------------------------
create or replace function public.guard_delivery() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  is_sender boolean;
  is_carrier boolean;
  parcel public.shipments;
  trip public.journeys;
begin
  if coalesce(current_setting('raastashare.server_change', true), '') = 'on' or public.is_admin()
     or auth.uid() is null then
    return new;
  end if;
  select s.sender_id = auth.uid(), j.carrier_id = auth.uid() into is_sender, is_carrier
  from public.shipments s, public.journeys j
  where s.id = new.shipment_id and j.id = new.journey_id;

  if tg_op = 'UPDATE' then
    -- new: a disputed or frozen delivery is only moved on by the admin.
    if old.status = 'Disputed' or old.escrow = 'Frozen' then
      raise exception 'This delivery is frozen. Only the admin can change it';
    end if;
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
    if new.status is distinct from old.status and new.status in ('In transit', 'Delivered', 'Cancelled', 'Refunded') then
      raise exception 'Pickup, delivery, cancelling and refunds are done by the server';
    end if;
    if new.escrow is distinct from old.escrow and new.escrow in ('Released to carrier', 'Refunded to sender') then
      raise exception 'Only the admin or a correct delivery code moves the money';
    end if;
    -- new: the database books the delivery as soon as both people have accepted.
    if old.status = 'Awaiting acceptance' and new.sender_accepted and new.carrier_accepted
       and new.status = 'Awaiting acceptance' then
      new.status := 'Awaiting pickup';
      new.escrow := 'Held in escrow';
    end if;
    if new.status = 'Awaiting pickup' and old.status is distinct from 'Awaiting pickup'
       and not (new.sender_accepted and new.carrier_accepted) then
      raise exception 'Both people must accept first';
    end if;
  else
    if new.status <> 'Awaiting acceptance' or new.escrow <> 'Not paid yet' then
      raise exception 'A new request starts as awaiting acceptance';
    end if;
    -- new: nobody accepts for the other person, and nobody starts already agreed.
    if new.sender_accepted and not coalesce(is_sender, false) then
      raise exception 'Only the sender can accept for the sender';
    end if;
    if new.carrier_accepted and not coalesce(is_carrier, false) then
      raise exception 'Only the carrier can accept for the carrier';
    end if;
    if new.sender_accepted and new.carrier_accepted then
      raise exception 'A new request cannot start with both people already accepted';
    end if;
    if new.wrong_attempts <> 0 or new.wrong_pickup_attempts <> 0 then
      raise exception 'Wrong-code counts are kept by the server';
    end if;
    select * into parcel from public.shipments where id = new.shipment_id;
    select * into trip from public.journeys where id = new.journey_id;
    if new.price is distinct from 200 + 60 * parcel.weight_kg then
      raise exception 'The price must be PKR 200 plus PKR 60 per kg';
    end if;
    if parcel.ai_flag = 'pending' then
      raise exception 'This parcel is waiting for the admin to check the item';
    end if;
    -- new: the trip must really suit the parcel.
    if trip.status <> 'Open' or trip.origin <> parcel.origin or trip.destination <> parcel.destination
       or not public.vehicle_takes(trip.vehicle_type, parcel.item_type, parcel.weight_kg, parcel.origin, parcel.destination)
       or trip.spare_kg < parcel.weight_kg then
      raise exception 'This trip does not suit this parcel';
    end if;
  end if;
  return new;
end;
$$;

-- ---- 4. Who may delete a delivery -------------------------------------------
drop policy if exists "People on the delivery or admin remove it" on deliveries;
drop policy if exists "Sender withdraws a waiting request, admin removes any" on deliveries;
create policy "Sender withdraws a waiting request, admin removes any" on deliveries for delete to authenticated
  using (public.is_admin() or (public.sends(id) and status = 'Awaiting acceptance'));

-- ---- 5. tidy_up frees "Matched" parcels --------------------------------------
create or replace function public.tidy_up() returns void
language plpgsql security definer set search_path = '' as $$
declare
  late record;
begin
  perform set_config('raastashare.server_change', 'on', true);
  -- 1. Requests whose carrier left before both accepted: declined, and that
  --    carrier is not offered again.
  for late in
    select d.id, d.shipment_id, d.journey_id
    from public.deliveries d join public.journeys j on j.id = d.journey_id
    where d.status = 'Awaiting acceptance' and public.pk_time(j.departure) <= now()
  loop
    update public.deliveries set status = 'Declined by carrier', expired = true where id = late.id;
    update public.shipments
    set rejected_journey_ids = array_append(rejected_journey_ids, late.journey_id)
    where id = late.shipment_id and not (late.journey_id = any (rejected_journey_ids));
    -- new: a parcel left "Matched" by this request is freed too, unless it has
    -- another request still alive.
    update public.shipments
    set status = case when public.another_trip_fits(id) then 'Carriers found' else 'Unmatched – Retrying' end
    where id = late.shipment_id
      and (status in ('Carriers found', 'Unmatched – Retrying')
           or (status = 'Matched' and not exists (
                 select 1 from public.deliveries d2
                 where d2.shipment_id = shipments.id
                   and d2.status in ('Awaiting acceptance', 'Awaiting pickup', 'In transit', 'Delivered', 'Disputed'))));
  end loop;
  -- 2. "Carriers found" whose carriers have all left: back to retrying.
  update public.shipments set status = 'Unmatched – Retrying'
  where status = 'Carriers found' and not public.another_trip_fits(id)
    and not exists (select 1 from public.deliveries d where d.shipment_id = shipments.id
                    and d.status not in ('Declined by carrier'));
  -- 3. Still unmatched after 2 hours: flagged for the admin.
  update public.shipments set status = 'Flagged for admin review'
  where status = 'Unmatched – Retrying' and created_at < now() - interval '2 hours';
end;
$$;
revoke all on function public.tidy_up() from public, anon, authenticated;

-- ---- 6. Only known vehicles ---------------------------------------------------
-- "not valid" keeps any old row as it is and checks every new or changed one.
alter table journeys drop constraint if exists journeys_vehicle_is_known;
alter table journeys add constraint journeys_vehicle_is_known
  check (vehicle_type in ('Motorbike', 'Car', 'Bus traveller (luggage)', 'Van / Pickup')) not valid;
