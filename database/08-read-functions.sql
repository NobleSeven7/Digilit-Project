-- RaastaShare, phase A of the read-access plan: four read-only functions.
-- Run in Supabase > SQL Editor, in a NEW query tab (only this file in it),
-- AFTER 07-review-fixes.sql. Safe to run again.
--
-- Why: the app today reads every parcel, trip, delivery and rating in full just
-- to work out a few summaries. These functions give the summaries directly, with
-- no names in them, so a later phase (B) can close the wide reads.
--
-- THIS FILE CHANGES NO TABLE RULE. Everything that could be read before can
-- still be read; the functions only add new, narrower ways to read. Undo with
-- 08-undo-read-functions.sql.
--
-- Each function: read-only, runs with its owner's rights (so it can count rows
-- the caller may not read), is closed to signed-out visitors, and returns
-- nothing when there is no signed-in person.

-- ---- C1. Kilograms booked on each trip -------------------------------------
-- A delivery holds room on a trip once both people accepted, until delivered
-- (a disputed one keeps its room). Same list as bookedKg in src/lib/matching.js.
-- Returns two columns only. A trip with nothing booked has no row.
create or replace function public.trip_space()
returns table (journey_id text, booked_kg numeric)
language sql stable security definer set search_path = '' as $$
  select d.journey_id, sum(s.weight_kg)
  from public.deliveries d join public.shipments s on s.id = d.shipment_id
  where auth.uid() is not null
    and d.status in ('Awaiting pickup', 'In transit', 'Delivered', 'Disputed')
  group by d.journey_id
$$;

-- ---- C2. Parcels still waiting for a carrier ---------------------------------
-- Only for carriers and the admin. Only what the four matching rules and the
-- fee need: no sender name or id, no item-check text, no timings. A parcel
-- whose item check is still pending stays hidden. declined_trip_ids lists only
-- the caller's own trips that this parcel's sender already declined.
-- fee = PKR 200 + PKR 60 per kg (the same rule as the delivery guard).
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

-- ---- C3. Each carrier account's rating ---------------------------------------
-- Average (one decimal) and count of the ratings senders left, per carrier
-- account. No comments, no rater names. Only carriers with at least one rating.
create or replace function public.carrier_ratings()
returns table (carrier_id uuid, average numeric, n bigint)
language sql stable security definer set search_path = '' as $$
  select j.carrier_id, round(avg(r.stars), 1), count(*)
  from public.ratings r
  join public.deliveries d on d.id = r.delivery_id
  join public.journeys j on j.id = d.journey_id
  where auth.uid() is not null
    and r.rater_role = 'sender' and j.carrier_id is not null
  group by j.carrier_id
$$;

-- ---- C4. The Dashboard totals ---------------------------------------------------
-- Counts and sums only, as one JSON object.
--   saved_percent = cost_saved / (delivered x 1000) x 100, rounded to a whole
--     number (a half rounds up), 0 when nothing is delivered. cost_saved adds
--     max(0, 1000 - fee) over delivered deliveries (PKR 1,000 courier estimate).
--   avg_utilisation_pct = average over matches of parcel kg / the trip's posted
--     spare kg x 100 (not rounded here).
--   a "match" is a delivery that was not declined or cancelled.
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

-- ---- Who may call them --------------------------------------------------------
revoke all on function public.trip_space(), public.waiting_parcels(),
  public.carrier_ratings(), public.dashboard_totals() from public, anon;
grant execute on function public.trip_space(), public.waiting_parcels(),
  public.carrier_ratings(), public.dashboard_totals() to authenticated;
