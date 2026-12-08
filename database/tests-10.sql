-- Tests for the route prices (10-distance-prices.sql). Run in Supabase > SQL Editor
-- AFTER 10-distance-prices.sql. It changes nothing; every check prints PASS, a
-- broken one stops with an error starting "FAIL".
create function pg_temp.check(label text, ok boolean) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'FAIL: %', label; end if;
  raise notice 'PASS: %', label;
end $$;

select pg_temp.check('Islamabad-Peshawar (2.5 h) is short: 60 per kg, courier 1,000',
  public.fee_per_kg('Islamabad', 'Peshawar') = 60 and public.courier_fee('Islamabad', 'Peshawar') = 1000);
select pg_temp.check('Lahore-Islamabad (4.5 h, either direction) is medium: 90 per kg, courier 1,335',
  public.fee_per_kg('Lahore', 'Islamabad') = 90 and public.courier_fee('Lahore', 'Islamabad') = 1335);
select pg_temp.check('Peshawar-Multan (exactly 8 h) is medium',
  public.fee_per_kg('Peshawar', 'Multan') = 90);
select pg_temp.check('Islamabad-Karachi (16 h) is long: 140 per kg, courier 1,800',
  public.fee_per_kg('Islamabad', 'Karachi') = 140 and public.courier_fee('Islamabad', 'Karachi') = 1800);
select pg_temp.check('an unknown pair counts as medium',
  public.fee_per_kg('A', 'B') = 90 and public.courier_fee('A', 'B') = 1335);
select pg_temp.check('a 5 kg parcel costs 650 Islamabad-Lahore and 900 Islamabad-Karachi',
  200 + 5 * public.fee_per_kg('Islamabad', 'Lahore') = 650 and 200 + 5 * public.fee_per_kg('Islamabad', 'Karachi') = 900);
