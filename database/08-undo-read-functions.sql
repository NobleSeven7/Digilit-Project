-- Undo for 08-read-functions.sql: removes the four functions.
-- Safe to run when they are not there. Nothing else depends on them in the
-- database; the app falls back to working the numbers out itself.
-- Run the undo AFTER the app has been rolled back (or is happy to fall back).
drop function if exists public.trip_space();
drop function if exists public.waiting_parcels();
drop function if exists public.carrier_ratings();
drop function if exists public.dashboard_totals();
