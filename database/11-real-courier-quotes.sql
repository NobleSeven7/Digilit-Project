-- RaastaShare: real courier quotes for all three route bands (8 Dec 2026).
-- Run once in Supabase > SQL Editor. Changes ONLY the courier estimate used for
-- the Dashboard "saved" numbers; prices are not touched, so requests keep working
-- whether this runs before or after the site update. Then run tests-10.sql.
-- Cheapest (Economy 5 kg) quotes: Islamabad-Peshawar 1,335, Islamabad-Lahore 1,335,
-- Islamabad-Karachi 1,825. Undo: run the courier_fee part of 10-distance-prices.sql.
create or replace function public.courier_fee(a text, b text) returns numeric
language sql immutable set search_path = '' as $$
  select case when public.trip_hours(a, b) > 0 and public.trip_hours(a, b) < 3 then 1335
              when public.trip_hours(a, b) > 8 then 1825 else 1335 end
$$;
