-- Local test data for the phase A comparison: every delivery status, fractional
-- weights and prices, a fee above the PKR 1,000 courier estimate, parcels with
-- and without matching times, waiting parcels (one with a pending item check),
-- declined trips, and ratings. Run as the database owner (no signed-in person),
-- so the row guards are not in the way.
insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-4000-8000-000000000001', '{"name": "Sender One", "role": "sender"}'),
  ('00000000-0000-4000-8000-000000000002', '{"name": "Sender Two", "role": "sender"}'),
  ('00000000-0000-4000-8000-000000000011', '{"name": "Carrier One", "role": "carrier"}'),
  ('00000000-0000-4000-8000-000000000012', '{"name": "Carrier Two", "role": "carrier"}'),
  ('00000000-0000-4000-8000-0000000000aa', '{"name": "Admin Person", "role": "sender"}');
update profiles set is_admin = true where name = 'Admin Person';

insert into journeys (id, carrier_id, carrier_name, origin, destination, departure, vehicle_type, spare_kg, status) values
  ('j1', '00000000-0000-4000-8000-000000000011', 'Carrier One', 'Islamabad', 'Lahore', '2099-01-01T08:00', 'Car', 10, 'Open'),
  ('j2', '00000000-0000-4000-8000-000000000012', 'Carrier Two', 'Islamabad', 'Lahore', '2099-01-01T09:00', 'Van / Pickup', 20, 'Open'),
  ('j3', '00000000-0000-4000-8000-000000000012', 'Carrier Two', 'Lahore', 'Multan', '2099-01-02T09:00', 'Motorbike', 8, 'Open'),
  ('j4', '00000000-0000-4000-8000-000000000011', 'Carrier One', 'Lahore', 'Multan', '2099-01-03T09:00', 'Car', 15, 'Open');

insert into shipments (id, sender_id, sender_name, origin, destination, weight_kg, item_type, deadline, status, matching_ms, rejected_journey_ids, ai_flag) values
  ('p1', '00000000-0000-4000-8000-000000000001', 'Sender One', 'Islamabad', 'Lahore', 2.5, 'Small parcel', '2099-02-01T08:00', 'Delivered', 0.4, '{}', null),
  ('p2', '00000000-0000-4000-8000-000000000001', 'Sender One', 'Islamabad', 'Lahore', 15, 'Bulky item', '2099-02-01T08:00', 'Delivered', 2.8, '{}', null),
  ('p3', '00000000-0000-4000-8000-000000000002', 'Sender Two', 'Lahore', 'Multan', 3.25, 'Documents', '2099-02-01T08:00', 'Delivered', 15, '{}', null),
  ('p4', '00000000-0000-4000-8000-000000000002', 'Sender Two', 'Islamabad', 'Lahore', 4, 'Small parcel', '2099-02-01T08:00', 'Disputed', null, '{}', null),
  ('p5', '00000000-0000-4000-8000-000000000001', 'Sender One', 'Islamabad', 'Lahore', 1, 'Documents', '2099-02-01T08:00', 'Matched', 1.1, '{}', null),
  ('p6', '00000000-0000-4000-8000-000000000001', 'Sender One', 'Lahore', 'Multan', 6, 'Small parcel', '2099-02-01T08:00', 'Matched', 0.9, '{}', null),
  ('p7', '00000000-0000-4000-8000-000000000002', 'Sender Two', 'Islamabad', 'Lahore', 2, 'Small parcel', '2099-02-01T08:00', 'Matched', null, '{}', null),
  ('p8', '00000000-0000-4000-8000-000000000002', 'Sender Two', 'Islamabad', 'Lahore', 5, 'Small parcel', '2099-02-01T08:00', 'Cancelled', 3, '{}', null),
  ('p9', '00000000-0000-4000-8000-000000000001', 'Sender One', 'Islamabad', 'Lahore', 3, 'Small parcel', '2099-02-01T08:00', 'Carriers found', 0.5, '{j1}', null),
  ('p10', '00000000-0000-4000-8000-000000000002', 'Sender Two', 'Lahore', 'Multan', 7, 'Fragile item', '2099-02-01T08:00', 'Unmatched – Retrying', null, '{j3,j1}', null),
  ('p11', '00000000-0000-4000-8000-000000000001', 'Sender One', 'Islamabad', 'Lahore', 2, 'Documents', '2099-02-01T08:00', 'Flagged for admin review', null, '{}', null),
  ('p12', '00000000-0000-4000-8000-000000000002', 'Sender Two', 'Islamabad', 'Lahore', 1, 'Small parcel', '2099-02-01T08:00', 'Carriers found', 0.7, '{}', 'pending'),
  ('p13', '00000000-0000-4000-8000-000000000001', 'Sender One', 'Islamabad', 'Lahore', 2, 'Small parcel', '2099-02-01T08:00', 'Cancelled', null, '{}', null);

-- One delivery per status. p13 has two (a declined one and a refunded one).
insert into deliveries (id, shipment_id, journey_id, price, sender_accepted, carrier_accepted, status, escrow) values
  ('d1', 'p1', 'j1', 350, true, true, 'Delivered', 'Released'),
  ('d2', 'p2', 'j2', 1100, true, true, 'Delivered', 'Released'),
  ('d3', 'p3', 'j3', 395, true, true, 'Delivered', 'Released'),
  ('d4', 'p4', 'j2', 440, true, true, 'Disputed', 'Frozen'),
  ('d5', 'p5', 'j1', 260, true, true, 'Awaiting pickup', 'Held'),
  ('d6', 'p6', 'j3', 560, true, true, 'In transit', 'Held'),
  ('d7', 'p7', 'j2', 320, true, false, 'Awaiting acceptance', 'Not paid'),
  ('d8', 'p8', 'j1', 500, true, true, 'Cancelled', 'Refunded'),
  ('d9', 'p13', 'j1', 320, true, false, 'Declined by carrier', 'Not paid'),
  ('d10', 'p13', 'j2', 320, true, true, 'Refunded', 'Refunded');

insert into ratings (id, delivery_id, rater_id, rater_role, rater_name, rated_name, stars, comment) values
  ('r1', 'd1', '00000000-0000-4000-8000-000000000001', 'sender', 'Sender One', 'Carrier One', 5, 'Fast'),
  ('r2', 'd2', '00000000-0000-4000-8000-000000000001', 'sender', 'Sender One', 'Carrier Two', 4, 'Late'),
  ('r3', 'd3', '00000000-0000-4000-8000-000000000002', 'sender', 'Sender Two', 'Carrier Two', 4, null),
  ('r4', 'd1', '00000000-0000-4000-8000-000000000011', 'carrier', 'Carrier One', 'Sender One', 2, 'Private comment'),
  ('r5', 'd2', '00000000-0000-4000-8000-000000000012', 'carrier', 'Carrier Two', 'Sender One', 3, null);
