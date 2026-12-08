-- Undo for 10-distance-prices.sql: back to PKR 200 + PKR 60 per kg and the PKR 1,000 courier estimate.
-- Run it only after the old site is live again, or new requests will be refused.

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

create or replace function public.waiting_parcels()
returns table (id text, origin text, destination text, weight_kg numeric,
               item_type text, deadline text, status text,
               declined_trip_ids text[], fee numeric)
language sql stable security definer set search_path = '' as $$
  select s.id, s.origin, s.destination, s.weight_kg, s.item_type, s.deadline, s.status,
         array(select j.id from public.journeys j
               where j.carrier_id = auth.uid() and j.id = any (s.rejected_journey_ids)),
         200 + 60 * s.weight_kg
  from public.shipments s
  where auth.uid() is not null
    and (public.my_role() = 'carrier' or public.is_admin())
    and s.status in ('Carriers found', 'Unmatched – Retrying', 'Flagged for admin review')
    and s.ai_flag is distinct from 'pending'
$$;

create or replace function public.dashboard_totals() returns jsonb
language sql stable security definer set search_path = '' as $$
  with delivered as (
    select count(*) as n, coalesce(sum(greatest(0, 1000 - price)), 0) as saved
    from public.deliveries where status = 'Delivered'
  ), matches as (
    select s.weight_kg / j.spare_kg * 100 as use
    from public.deliveries d
    join public.shipments s on s.id = d.shipment_id
    join public.journeys j on j.id = d.journey_id
    where d.status not in ('Declined by carrier', 'Cancelled')
  ), timed as (
    select count(*) as n, avg(matching_ms) as average
    from public.shipments where matching_ms is not null
  )
  select jsonb_build_object(
    'shipments', (select count(*) from public.shipments),
    'by_status', coalesce((select jsonb_object_agg(status, n)
                           from (select status, count(*) as n from public.shipments group by status) t), '{}'::jsonb),
    'matches', (select count(*) from matches),
    'delivered', (select n from delivered),
    'cost_saved', (select saved from delivered),
    'saved_percent', (select case when n = 0 then 0 else round(100.0 * saved / (n * 1000)) end from delivered),
    'timed', (select n from timed),
    'avg_matching_ms', (select average from timed),
    'avg_utilisation_pct', (select avg(use) from matches),
    'utilisation_count', (select count(*) from matches)
  )
  where auth.uid() is not null
$$;

drop function if exists public.courier_fee(text, text);
drop function if exists public.fee_per_kg(text, text);
drop function if exists public.trip_hours(text, text);
