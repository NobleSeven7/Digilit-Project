-- Phase B of the read-access plan: who may READ deliveries and ratings.
--
-- Until now any signed-in account could read every delivery and every rating
-- (including the rating comments). After this file:
--   * a delivery can be read only by the sender and the carrier on it, and the admin;
--   * a rating (stars and comment) can be read only by the sender and the carrier on
--     the delivery it belongs to, and the admin;
--   * a signed-out visitor still reads nothing (unchanged).
-- Parcels (shipments) and trips (journeys) are NOT changed here: they stay readable
-- by every signed-in account until phase C.
--
-- The numbers everyone needs still work, because the four phase A functions
-- (08-read-functions.sql) run with the database's own rights and give out only
-- totals: trip_space() for matching capacity, carrier_ratings() for the carrier
-- averages, dashboard_totals() for the Dashboard, waiting_parcels() for Carry.
-- RUN 08-read-functions.sql FIRST. Without it, matching capacity, carrier
-- averages and the Dashboard numbers would be worked out from the rows an account
-- can still read, which are only its own.
--
-- Safe to run twice. To go back: 09-undo-read-rules.sql.
-- takes_part_in(delivery) and is_admin() already exist (02-sign-in-and-rules.sql).

drop policy if exists "Signed-in people see deliveries" on deliveries;
drop policy if exists "People on the delivery or admin see it" on deliveries;
create policy "People on the delivery or admin see it" on deliveries for select to authenticated
  using (public.takes_part_in(id) or public.is_admin());

drop policy if exists "Signed-in people see ratings" on ratings;
drop policy if exists "People on the delivery or admin see its ratings" on ratings;
create policy "People on the delivery or admin see its ratings" on ratings for select to authenticated
  using (public.takes_part_in(delivery_id) or public.is_admin());
