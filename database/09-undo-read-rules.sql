-- Undo for 09-read-rules.sql: puts the earlier read rules back, so any signed-in
-- account can read every delivery and rating again. Safe to run twice.
-- (If the app has already been updated to need phase B, nothing breaks: the
-- app works the same with the wider rule.)

drop policy if exists "People on the delivery or admin see it" on deliveries;
drop policy if exists "Signed-in people see deliveries" on deliveries;
create policy "Signed-in people see deliveries" on deliveries for select to authenticated
  using (true);

drop policy if exists "People on the delivery or admin see its ratings" on ratings;
drop policy if exists "Signed-in people see ratings" on ratings;
create policy "Signed-in people see ratings" on ratings for select to authenticated
  using (true);
