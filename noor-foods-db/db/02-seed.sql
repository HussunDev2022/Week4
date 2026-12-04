-- Noor Foods: the data.
--
-- Small lookup tables are written out by hand. Customers, orders and the rest
-- are generated from formulas, so everyone who loads this database gets exactly
-- the same rows. The data runs from June 2023 to 31 December 2025.

SET timezone TO 'Asia/Karachi';

-- Show times in Pakistan time for everyone who connects to this database
DO $$
BEGIN
    EXECUTE format('ALTER DATABASE %I SET timezone TO %L', current_database(), 'Asia/Karachi');
END
$$;

-- A repeatable "random" number between 0 and 1 for row n. Changing salt gives
-- a different, unrelated number for the same row.
CREATE FUNCTION pg_temp.r(n bigint, salt integer) RETURNS double precision
LANGUAGE sql IMMUTABLE AS $$
    SELECT ('x' || substr(md5(n::text || ':' || salt::text), 1, 8))::bit(32)::bigint / 4294967296.0
$$;

-- Cities. weight is each city's share of customers and riders (0 means none yet).
CREATE TEMP TABLE city_seed (city_id integer, name text, province text, weight integer);
INSERT INTO city_seed VALUES
    (1, 'Karachi', 'Sindh', 28),
    (2, 'Lahore', 'Punjab', 22),
    (3, 'Islamabad', 'Islamabad Capital Territory', 9),
    (4, 'Rawalpindi', 'Punjab', 8),
    (5, 'Faisalabad', 'Punjab', 7),
    (6, 'Multan', 'Punjab', 6),
    (7, 'Peshawar', 'Khyber Pakhtunkhwa', 6),
    (8, 'Hyderabad', 'Sindh', 5),
    (9, 'Quetta', 'Balochistan', 3),
    (10, 'Sialkot', 'Punjab', 3),
    (11, 'Gujranwala', 'Punjab', 3),
    (12, 'Sukkur', 'Sindh', 0),
    (13, 'Gwadar', 'Balochistan', 0);

INSERT INTO cities (city_id, name, province) OVERRIDING SYSTEM VALUE
SELECT city_id, name, province FROM city_seed ORDER BY city_id;

-- Each city's slice of the range 0-100, used to pick a city by weight
CREATE TEMP TABLE city_range AS
SELECT city_id,
       sum(weight) OVER (ORDER BY city_id) - weight AS lo,
       sum(weight) OVER (ORDER BY city_id) AS hi
FROM city_seed
WHERE weight > 0;

CREATE TEMP TABLE first_names (i integer, name text);
INSERT INTO first_names
SELECT ordinality, name
FROM unnest(ARRAY[
    'Ali', 'Ahmed', 'Hamza', 'Bilal', 'Usman', 'Hassan', 'Zain', 'Saad', 'Faisal', 'Imran',
    'Omar', 'Talha', 'Danish', 'Kamran', 'Asad', 'Junaid', 'Waqas', 'Farhan', 'Shahid', 'Tariq',
    'Ayesha', 'Fatima', 'Zainab', 'Sana', 'Hira', 'Maryam', 'Amna', 'Mahnoor', 'Iqra', 'Rabia',
    'Sadia', 'Nida', 'Saba', 'Mehwish', 'Khadija', 'Noor', 'Areeba', 'Bushra', 'Laiba', 'Huma'
]) WITH ORDINALITY AS t (name, ordinality);

CREATE TEMP TABLE last_names (i integer, name text);
INSERT INTO last_names
SELECT ordinality, name
FROM unnest(ARRAY[
    'Khan', 'Ahmed', 'Ali', 'Hussain', 'Malik', 'Sheikh', 'Qureshi', 'Butt', 'Chaudhry', 'Raza',
    'Siddiqui', 'Abbasi', 'Mirza', 'Baig', 'Shah', 'Iqbal', 'Javed', 'Akhtar', 'Aslam', 'Farooq',
    'Haider', 'Rehman', 'Saleem', 'Anwar', 'Nawaz', 'Mughal', 'Rana', 'Bhatti', 'Memon', 'Baloch'
]) WITH ORDINALITY AS t (name, ordinality);

-- Customers: 20,000, numbered in the order they signed up
INSERT INTO customers (customer_id, full_name, email, phone, city_id, referred_by, signed_up_at, is_active)
OVERRIDING SYSTEM VALUE
SELECT n,
       f.name || ' ' || l.name,
       lower(f.name) || '.' || lower(l.name) || '.' || n || '@example.com',
       CASE WHEN pg_temp.r(n, 4) < 0.06 THEN NULL
            ELSE '03' || lpad(floor(pg_temp.r(n, 5) * 1000000000)::bigint::text, 9, '0') END,
       c.city_id,
       CASE WHEN n > 1 AND pg_temp.r(n, 7) < 0.15 THEN 1 + floor(pg_temp.r(n, 8) * (n - 1))::integer END,
       timestamptz '2023-06-01 09:00' + (n - 1 + pg_temp.r(n, 6)) / 20000.0 * (timestamptz '2025-12-20 21:00' - timestamptz '2023-06-01 09:00'),
       pg_temp.r(n, 9) >= 0.04
FROM generate_series(1, 20000) AS n
JOIN first_names AS f ON f.i = 1 + floor(pg_temp.r(n, 2) * 40)::integer
JOIN last_names AS l ON l.i = 1 + floor(pg_temp.r(n, 3) * 30)::integer
JOIN city_range AS c ON pg_temp.r(n, 1) * 100 >= c.lo AND pg_temp.r(n, 1) * 100 < c.hi
ORDER BY n;

INSERT INTO categories (category_id, name) OVERRIDING SYSTEM VALUE VALUES
    (1, 'Rice'),
    (2, 'Flour'),
    (3, 'Cooking oil'),
    (4, 'Spices'),
    (5, 'Lentils'),
    (6, 'Tea'),
    (7, 'Dairy'),
    (8, 'Snacks'),
    (9, 'Beverages'),
    (10, 'Household'),
    (11, 'Frozen food');

INSERT INTO suppliers (supplier_id, name, city_id, phone) OVERRIDING SYSTEM VALUE VALUES
    (1, 'Indus Rice Mills', 12, '071-5550101'),
    (2, 'Punjab Flour Co.', 5, '041-5550102'),
    (3, 'Mehran Oils', 1, '021-5550103'),
    (4, 'Karachi Spice Traders', 1, '021-5550104'),
    (5, 'Multan Grain House', 6, '061-5550105'),
    (6, 'Lahori Chai House', 2, '042-5550106'),
    (7, 'Desi Dairy Farms', 2, '042-5550107'),
    (8, 'Pindi Milk Co.', 4, '051-5550108'),
    (9, 'Crunch Foods', 2, '042-5550109'),
    (10, 'Peshawar Dry Fruits', 7, '091-5550110'),
    (11, 'Chashma Drinks', 3, '051-5550111'),
    (12, 'Safai Products', 1, '021-5550112'),
    (13, 'Gujranwala Plastics', 11, '055-5550113'),
    (14, 'Sialkot Packaging', 10, '052-5550114');

-- Products. The last four were added in December 2025 and haven't been ordered yet.
CREATE TEMP TABLE product_seed (
    product_id integer, sku text, name text, category_id integer, supplier_id integer,
    unit_price numeric, stock_quantity integer, is_discontinued boolean,
    brand text, size text, extra jsonb, added_on date
);
INSERT INTO product_seed VALUES
    (1,  'RIC-001', 'Sunehri sella basmati rice 5 kg', 1, 1, 2450, 340, false, 'Sunehri', '5 kg', '{"grain": "sella", "aged_months": 12}', '2023-05-01'),
    (2,  'RIC-002', 'Sunehri super kernel basmati rice 5 kg', 1, 1, 2750, 210, false, 'Sunehri', '5 kg', '{"grain": "super kernel", "aged_months": 18}', '2023-05-01'),
    (3,  'RIC-003', 'Kisan Gold broken rice 5 kg', 1, 1, 1350, 180, false, 'Kisan Gold', '5 kg', '{"grain": "broken"}', '2023-05-01'),
    (4,  'RIC-004', 'Sunehri brown basmati rice 1 kg', 1, 1, 690, 95, false, 'Sunehri', '1 kg', '{"grain": "brown", "organic": true}', '2023-05-01'),
    (5,  'RIC-005', 'Kisan Gold steam basmati rice 1 kg', 1, 1, 520, 0, true, 'Kisan Gold', '1 kg', '{"grain": "steam"}', '2023-05-01'),
    (6,  'FLR-001', 'Kisan Gold chakki atta 10 kg', 2, 2, 1580, 260, false, 'Kisan Gold', '10 kg', '{"type": "whole wheat"}', '2023-05-01'),
    (7,  'FLR-002', 'Kisan Gold chakki atta 5 kg', 2, 2, 820, 310, false, 'Kisan Gold', '5 kg', '{"type": "whole wheat"}', '2023-05-01'),
    (8,  'FLR-003', 'Noor Select fine atta 10 kg', 2, 2, 1490, 140, false, 'Noor Select', '10 kg', '{"type": "fine"}', '2023-05-01'),
    (9,  'FLR-004', 'Noor Select maida 1 kg', 2, 2, 210, 200, false, 'Noor Select', '1 kg', '{"type": "maida"}', '2023-05-01'),
    (10, 'FLR-005', 'Kisan Gold besan 1 kg', 2, 2, 380, 120, false, 'Kisan Gold', '1 kg', '{"made_from": "chickpeas"}', '2023-05-01'),
    (11, 'OIL-001', 'Mehran Valley cooking oil 5 litre', 3, 3, 2850, 150, false, 'Mehran Valley', '5 litre', '{"type": "canola blend"}', '2023-05-01'),
    (12, 'OIL-002', 'Mehran Valley cooking oil 1 litre', 3, 3, 590, 420, false, 'Mehran Valley', '1 litre', '{"type": "canola blend"}', '2023-05-01'),
    (13, 'OIL-003', 'Mehran Valley banaspati ghee 5 kg', 3, 3, 2700, 90, false, 'Mehran Valley', '5 kg', '{"type": "banaspati"}', '2023-05-01'),
    (14, 'OIL-004', 'Noor Select sunflower oil 3 litre', 3, 3, 1980, 75, false, 'Noor Select', '3 litre', '{"type": "sunflower"}', '2023-05-01'),
    (15, 'OIL-005', 'Noor Select olive oil 500 ml', 3, 3, 1650, 40, false, 'Noor Select', '500 ml', '{"type": "olive", "extra_virgin": true}', '2023-05-01'),
    (16, 'OIL-006', 'Desi pure desi ghee 1 kg', 3, 7, 2950, 60, false, 'Desi', '1 kg', '{"type": "desi ghee"}', '2023-05-01'),
    (17, 'SPC-001', 'Zaiqa red chilli powder 200 g', 4, 4, 260, 500, false, 'Zaiqa', '200 g', '{"heat": "hot"}', '2023-05-01'),
    (18, 'SPC-002', 'Zaiqa turmeric powder 200 g', 4, 4, 210, 480, false, 'Zaiqa', '200 g', '{}', '2023-05-01'),
    (19, 'SPC-003', 'Zaiqa coriander powder 200 g', 4, 4, 190, 450, false, 'Zaiqa', '200 g', '{}', '2023-05-01'),
    (20, 'SPC-004', 'Zaiqa garam masala 100 g', 4, 4, 240, 300, false, 'Zaiqa', '100 g', '{"heat": "medium"}', '2023-05-01'),
    (21, 'SPC-005', 'Zaiqa biryani masala 50 g', 4, 4, 120, 650, false, 'Zaiqa', '50 g', '{"heat": "medium", "serves": 6}', '2023-05-01'),
    (22, 'SPC-006', 'Zaiqa nihari masala 60 g', 4, 4, 130, 380, false, 'Zaiqa', '60 g', '{"heat": "hot", "serves": 6}', '2023-05-01'),
    (23, 'SPC-007', 'Zaiqa iodised salt 800 g', 4, 4, 70, 900, false, 'Zaiqa', '800 g', '{"iodised": true}', '2023-05-01'),
    (24, 'SPC-008', 'Zaiqa cumin seeds 100 g', 4, 4, 230, 260, false, 'Zaiqa', '100 g', '{"whole": true}', '2023-05-01'),
    (25, 'LNT-001', 'Noor Select masoor daal 1 kg', 5, 5, 420, 330, false, 'Noor Select', '1 kg', '{}', '2023-05-01'),
    (26, 'LNT-002', 'Noor Select moong daal 1 kg', 5, 5, 450, 280, false, 'Noor Select', '1 kg', '{}', '2023-05-01'),
    (27, 'LNT-003', 'Noor Select chana daal 1 kg', 5, 5, 340, 350, false, 'Noor Select', '1 kg', '{}', '2023-05-01'),
    (28, 'LNT-004', 'Noor Select white chickpeas 1 kg', 5, 5, 480, 220, false, 'Noor Select', '1 kg', '{}', '2023-05-01'),
    (29, 'LNT-005', 'Noor Select mash daal 1 kg', 5, 5, 560, 160, false, 'Noor Select', '1 kg', '{}', '2023-05-01'),
    (30, 'TEA-001', 'Lahori black tea 900 g', 6, 6, 1850, 210, false, 'Lahori', '900 g', '{"type": "black", "blend": "kenyan"}', '2023-05-01'),
    (31, 'TEA-002', 'Lahori black tea 450 g', 6, 6, 960, 340, false, 'Lahori', '450 g', '{"type": "black", "blend": "kenyan"}', '2023-05-01'),
    (32, 'TEA-003', 'Lahori green tea 30 bags', 6, 6, 380, 190, false, 'Lahori', '30 bags', '{"type": "green", "bags": 30}', '2023-05-01'),
    (33, 'TEA-004', 'Lahori kashmiri chai mix 200 g', 6, 6, 520, 0, true, 'Lahori', '200 g', '{"type": "kashmiri"}', '2023-05-01'),
    (34, 'DRY-001', 'Desi full cream milk 1 litre', 7, 7, 280, 600, false, 'Desi', '1 litre', '{"chilled": true, "shelf_life_days": 5}', '2023-05-01'),
    (35, 'DRY-002', 'Desi yogurt 1 kg', 7, 7, 320, 260, false, 'Desi', '1 kg', '{"chilled": true, "shelf_life_days": 7}', '2023-05-01'),
    (36, 'DRY-003', 'Pindi Milk UHT milk 1 litre', 7, 8, 300, 720, false, 'Pindi Milk', '1 litre', '{"chilled": false, "shelf_life_days": 120}', '2023-05-01'),
    (37, 'DRY-004', 'Pindi Milk butter 200 g', 7, 8, 520, 150, false, 'Pindi Milk', '200 g', '{"chilled": true, "salted": true}', '2023-05-01'),
    (38, 'DRY-005', 'Desi cheddar cheese 200 g', 7, 7, 780, 0, false, 'Desi', '200 g', '{"chilled": true}', '2023-05-01'),
    (39, 'DRY-006', 'Desi eggs 12 pack', 7, 7, 390, 300, false, 'Desi', '12 pack', '{"free_range": false}', '2023-05-01'),
    (40, 'SNK-001', 'Crunch salted chips 120 g', 8, 9, 150, 800, false, 'Crunch', '120 g', '{"flavour": "salted"}', '2023-05-01'),
    (41, 'SNK-002', 'Crunch masala chips 120 g', 8, 9, 150, 760, false, 'Crunch', '120 g', '{"flavour": "masala"}', '2023-05-01'),
    (42, 'SNK-003', 'Crunch nimco mix 400 g', 8, 9, 420, 240, false, 'Crunch', '400 g', '{"flavour": "spicy"}', '2023-05-01'),
    (43, 'SNK-004', 'Crunch chocolate biscuits family pack', 8, 9, 260, 410, false, 'Crunch', 'family pack', '{"flavour": "chocolate"}', '2023-05-01'),
    (44, 'SNK-005', 'Peshawar Dry Fruits almonds 500 g', 8, 10, 1950, 80, false, 'Peshawar Dry Fruits', '500 g', '{"origin": "Afghanistan"}', '2023-05-01'),
    (45, 'SNK-006', 'Peshawar Dry Fruits walnuts 500 g', 8, 10, 1700, 0, false, 'Peshawar Dry Fruits', '500 g', '{"origin": "Swat"}', '2023-05-01'),
    (46, 'SNK-007', 'Peshawar Dry Fruits dates 1 kg', 8, 10, 1100, 130, false, 'Peshawar Dry Fruits', '1 kg', '{"origin": "Khairpur"}', '2023-05-01'),
    (47, 'BEV-001', 'Chashma mineral water 1.5 litre', 9, 11, 110, 1500, false, 'Chashma', '1.5 litre', '{}', '2023-05-01'),
    (48, 'BEV-002', 'Chashma mineral water 6 x 1.5 litre', 9, 11, 630, 400, false, 'Chashma', '6 x 1.5 litre', '{"pack_of": 6}', '2023-05-01'),
    (49, 'BEV-003', 'Chashma mango juice 1 litre', 9, 11, 290, 350, false, 'Chashma', '1 litre', '{"flavour": "mango"}', '2023-05-01'),
    (50, 'BEV-004', 'Chashma lemon soda 6 x 345 ml', 9, 11, 720, 220, false, 'Chashma', '6 x 345 ml', '{"flavour": "lemon", "pack_of": 6}', '2023-05-01'),
    (51, 'BEV-005', 'Chashma rose syrup 800 ml', 9, 11, 520, 0, true, 'Chashma', '800 ml', '{"flavour": "rose"}', '2023-05-01'),
    (52, 'HSE-001', 'Safai dishwashing liquid 500 ml', 10, 12, 320, 380, false, 'Safai', '500 ml', '{"scent": "lemon"}', '2023-05-01'),
    (53, 'HSE-002', 'Safai laundry powder 1 kg', 10, 12, 450, 290, false, 'Safai', '1 kg', '{}', '2023-05-01'),
    (54, 'HSE-003', 'Safai floor cleaner 1 litre', 10, 12, 380, 240, false, 'Safai', '1 litre', '{"scent": "rose"}', '2023-05-01'),
    (55, 'HSE-004', 'Safai tissue box 3 pack', 10, 12, 450, 330, false, 'Safai', '3 pack', '{"pack_of": 3}', '2023-05-01'),
    (56, 'HSE-005', 'Gujranwala Plastics storage boxes 3 pack', 10, 13, 890, 70, false, 'Gujranwala Plastics', '3 pack', '{"pack_of": 3, "material": "plastic"}', '2023-05-01'),
    (57, 'RIC-006', 'Sunehri organic basmati rice 5 kg', 1, 1, 3400, 50, false, 'Sunehri', '5 kg', '{"grain": "basmati", "organic": true}', '2025-12-15'),
    (58, 'TEA-005', 'Lahori cardamom tea 450 g', 6, 6, 1150, 80, false, 'Lahori', '450 g', '{"type": "black", "flavour": "cardamom"}', '2025-12-15'),
    (59, 'SNK-008', 'Crunch baked chickpea snack 150 g', 8, 9, 220, 120, false, 'Crunch', '150 g', '{"flavour": "chaat", "baked": true}', '2025-12-15'),
    (60, 'BEV-006', 'Chashma sparkling water 500 ml', 9, 11, 140, 200, false, 'Chashma', '500 ml', '{"sparkling": true}', '2025-12-15');

INSERT INTO products (product_id, sku, name, category_id, supplier_id, unit_price, stock_quantity,
                      is_discontinued, attributes, added_on)
OVERRIDING SYSTEM VALUE
SELECT product_id, sku, name, category_id, supplier_id, unit_price, stock_quantity, is_discontinued,
       jsonb_build_object('brand', brand, 'size', size) || extra,
       added_on
FROM product_seed
ORDER BY product_id;

-- Riders: a few in every city that has customers, more in the big cities
INSERT INTO riders (rider_id, full_name, city_id, vehicle, hired_on) OVERRIDING SYSTEM VALUE
SELECT row_number() OVER (ORDER BY c.city_id, k),
       f.name || ' ' || l.name,
       c.city_id,
       CASE WHEN pg_temp.r(c.city_id * 100 + k, 12) < 0.85 THEN 'bike' ELSE 'van' END,
       date '2023-03-01' + floor(pg_temp.r(c.city_id * 100 + k, 13) * 900)::integer
FROM city_seed AS c
CROSS JOIN LATERAL generate_series(1, greatest(2, round(c.weight * 1.2)::integer)) AS k
JOIN first_names AS f ON f.i = 1 + floor(pg_temp.r(c.city_id * 100 + k, 10) * 20)::integer
JOIN last_names AS l ON l.i = 1 + floor(pg_temp.r(c.city_id * 100 + k, 11) * 30)::integer
WHERE c.weight > 0
ORDER BY c.city_id, k;

CREATE TEMP TABLE rider_pick AS
SELECT city_id, rider_id,
       row_number() OVER (PARTITION BY city_id ORDER BY rider_id) AS idx,
       count(*) OVER (PARTITION BY city_id) AS riders_in_city
FROM riders;

-- RAMZAN26 hasn't started yet, so no order uses it
INSERT INTO discount_codes (code, percent_off, valid_from, valid_to) VALUES
    ('WELCOME10', 10, '2023-06-01', '2026-12-31'),
    ('NOOR5', 5, '2024-01-01', '2025-12-31'),
    ('EID24', 20, '2024-04-08', '2024-04-14'),
    ('AZADI24', 14, '2024-08-10', '2024-08-16'),
    ('EID25', 20, '2025-03-28', '2025-04-03'),
    ('AZADI25', 14, '2025-08-10', '2025-08-16'),
    ('RAMZAN26', 20, '2026-02-18', '2026-03-19');

-- Orders: 200,000. Every 37th customer has never ordered.
CREATE TEMP TABLE order_seed AS
WITH picked AS (
    SELECT n,
           CASE WHEN c % 37 = 0 THEN c - 1 ELSE c END AS customer_id
    FROM (SELECT n, 1 + floor(pg_temp.r(n, 20) * 20000)::integer AS c
          FROM generate_series(1, 200000) AS n) AS t
),
timed AS (
    SELECT p.n, p.customer_id, cu.city_id,
           (cu.signed_up_at::date
               + 1 + floor(pg_temp.r(p.n, 21) * (date '2025-12-31' - cu.signed_up_at::date))::integer
               + make_interval(secs => 8 * 3600 + floor(pg_temp.r(p.n, 22) * 15 * 3600))
           )::timestamptz AS ordered_at
    FROM picked AS p
    JOIN customers AS cu ON cu.customer_id = p.customer_id
)
SELECT t.*,
       CASE
           WHEN t.ordered_at::date = date '2025-12-31' THEN
               CASE WHEN pg_temp.r(t.n, 23) < 0.25 THEN 'pending'
                    WHEN pg_temp.r(t.n, 23) < 0.45 THEN 'confirmed'
                    WHEN pg_temp.r(t.n, 23) < 0.65 THEN 'out_for_delivery'
                    WHEN pg_temp.r(t.n, 23) < 0.70 THEN 'cancelled'
                    ELSE 'delivered' END
           WHEN pg_temp.r(t.n, 23) < 0.07 THEN 'cancelled'
           ELSE 'delivered'
       END AS status,
       floor(pg_temp.r(t.n, 24) * 56)::integer AS first_slot,
       1 + floor(pg_temp.r(t.n, 25) ^ 1.4 * 6)::integer AS item_count,
       35 + floor(pg_temp.r(t.n, 26) ^ 2 * 150)::integer AS delivery_minutes
FROM timed AS t;

INSERT INTO orders (order_id, customer_id, ordered_at, status, rider_id, discount_code, delivery_fee, delivered_at)
OVERRIDING SYSTEM VALUE
SELECT row_number() OVER (ORDER BY o.ordered_at, o.n),
       o.customer_id,
       o.ordered_at,
       o.status,
       CASE WHEN o.status IN ('out_for_delivery', 'delivered') THEN rp.rider_id END,
       CASE
           WHEN o.ordered_at::date BETWEEN '2024-04-08' AND '2024-04-14' AND pg_temp.r(o.n, 28) < 0.5 THEN 'EID24'
           WHEN o.ordered_at::date BETWEEN '2025-03-28' AND '2025-04-03' AND pg_temp.r(o.n, 28) < 0.5 THEN 'EID25'
           WHEN o.ordered_at::date BETWEEN '2024-08-10' AND '2024-08-16' AND pg_temp.r(o.n, 28) < 0.4 THEN 'AZADI24'
           WHEN o.ordered_at::date BETWEEN '2025-08-10' AND '2025-08-16' AND pg_temp.r(o.n, 28) < 0.4 THEN 'AZADI25'
           WHEN pg_temp.r(o.n, 28) < 0.06 THEN 'WELCOME10'
           WHEN pg_temp.r(o.n, 28) < 0.10 AND o.ordered_at >= '2024-01-01' THEN 'NOOR5'
       END,
       0,
       CASE WHEN o.status = 'delivered' THEN o.ordered_at + make_interval(mins => o.delivery_minutes) END
FROM order_seed AS o
JOIN rider_pick AS rp
  ON rp.city_id = o.city_id
 AND rp.idx = 1 + floor(pg_temp.r(o.n, 27) * rp.riders_in_city)::integer
ORDER BY 1;

-- Map each generated order back to its final order_id
CREATE TEMP TABLE order_ids AS
SELECT n, row_number() OVER (ORDER BY ordered_at, n) AS order_id, first_slot, item_count, ordered_at, status
FROM order_seed;

-- Order items: 1 to 6 different products per order. Prices were lower before 2025.
INSERT INTO order_items (order_id, product_id, quantity, unit_price)
SELECT oi.order_id,
       p.product_id,
       1 + floor(pg_temp.r(oi.n * 10 + k, 30) ^ 2 * 5)::integer,
       round(p.unit_price * CASE WHEN oi.ordered_at < '2025-01-01' THEN 0.88
                                 WHEN oi.ordered_at < '2025-07-01' THEN 0.95
                                 ELSE 1 END)
FROM order_ids AS oi
CROSS JOIN LATERAL generate_series(0, oi.item_count - 1) AS k
JOIN products AS p ON p.product_id = 1 + (oi.first_slot + 7 * k) % 56
ORDER BY oi.order_id, p.product_id;

-- Delivery is free from Rs 2,500 after the discount, otherwise Rs 150
CREATE TEMP TABLE order_totals AS
SELECT o.order_id,
       sum(i.quantity * i.unit_price) AS subtotal,
       round(sum(i.quantity * i.unit_price) * (100 - coalesce(d.percent_off, 0)) / 100.0, 2) AS after_discount
FROM orders AS o
JOIN order_items AS i ON i.order_id = o.order_id
LEFT JOIN discount_codes AS d ON d.code = o.discount_code
GROUP BY o.order_id, d.percent_off;

UPDATE orders AS o
SET delivery_fee = CASE WHEN t.after_discount >= 2500 THEN 0 ELSE 150 END
FROM order_totals AS t
WHERE t.order_id = o.order_id;

-- Payments: one for each delivered order. Cash is paid to the rider on delivery.
INSERT INTO payments (payment_id, order_id, method, amount, paid_at) OVERRIDING SYSTEM VALUE
SELECT row_number() OVER (ORDER BY o.order_id),
       o.order_id,
       m.method,
       t.after_discount + o.delivery_fee,
       CASE WHEN m.method = 'cash' THEN o.delivered_at ELSE o.ordered_at + interval '1 minute' END
FROM orders AS o
JOIN order_totals AS t ON t.order_id = o.order_id
CROSS JOIN LATERAL (
    SELECT CASE WHEN pg_temp.r(o.order_id, 40) < 0.55 THEN 'cash'
                WHEN pg_temp.r(o.order_id, 40) < 0.73 THEN 'card'
                WHEN pg_temp.r(o.order_id, 40) < 0.88 THEN 'jazzcash'
                ELSE 'easypaisa' END AS method
) AS m
WHERE o.status = 'delivered'
ORDER BY o.order_id;

-- Reviews: about 1 in 8 delivered orders, for the first product in the order.
-- Late deliveries get lower ratings.
CREATE TEMP TABLE review_seed AS
SELECT o.order_id,
       1 + oi.first_slot % 56 AS product_id,
       o.delivered_at,
       extract(epoch FROM o.delivered_at - o.ordered_at) / 60 AS minutes,
       greatest(1, CASE WHEN pg_temp.r(o.order_id, 50) < 0.55 THEN 5
                        WHEN pg_temp.r(o.order_id, 50) < 0.80 THEN 4
                        WHEN pg_temp.r(o.order_id, 50) < 0.90 THEN 3
                        WHEN pg_temp.r(o.order_id, 50) < 0.95 THEN 2
                        ELSE 1 END
                   - CASE WHEN o.delivered_at - o.ordered_at > interval '2 hours' THEN 1 ELSE 0 END) AS rating
FROM orders AS o
JOIN order_ids AS oi ON oi.order_id = o.order_id
WHERE o.status = 'delivered'
  AND pg_temp.r(o.order_id, 49) < 0.125;

INSERT INTO reviews (review_id, order_id, product_id, rating, body, details, created_at) OVERRIDING SYSTEM VALUE
SELECT row_number() OVER (ORDER BY s.order_id),
       s.order_id,
       s.product_id,
       s.rating,
       CASE WHEN pg_temp.r(s.order_id, 51) < 0.10 THEN NULL
            ELSE (CASE s.rating
                      WHEN 5 THEN ARRAY['Excellent quality, will order again.', 'Fresh and well packed.', 'Exactly as described. Great value.', 'Best price I have found.']
                      WHEN 4 THEN ARRAY['Good quality, delivery was a bit slow.', 'Happy with it overall.', 'Nice, but the packaging could be better.']
                      WHEN 3 THEN ARRAY['It was okay.', 'Average quality for the price.', 'Fine, nothing special.']
                      WHEN 2 THEN ARRAY['Packet was damaged when it arrived.', 'Not as fresh as expected.', 'Delivery was very late.']
                      ELSE ARRAY['Wrong item delivered.', 'Expired product. Very disappointed.', 'Arrived late and the packet was open.']
                  END)[1 + floor(pg_temp.r(s.order_id, 52) * 3)::integer]
       END,
       jsonb_strip_nulls(jsonb_build_object(
           'photos', CASE WHEN pg_temp.r(s.order_id, 53) < 0.20 THEN
                         (SELECT jsonb_agg('https://img.noorfoods.example/reviews/' || s.order_id || '-' || i || '.jpg')
                          FROM generate_series(1, 1 + floor(pg_temp.r(s.order_id, 54) * 3)::integer) AS i) END,
           'tags', CASE WHEN pg_temp.r(s.order_id, 55) < 0.6 THEN
                       CASE WHEN s.rating >= 4 THEN jsonb_build_array('fresh', 'good value')
                            WHEN s.rating = 3 THEN jsonb_build_array('average')
                            ELSE jsonb_build_array('damaged', 'late') END END,
           'delivery', jsonb_build_object(
               'on_time', s.minutes <= 90,
               'rider_rating', CASE WHEN pg_temp.r(s.order_id, 56) < 0.7 THEN
                                   least(5, greatest(1, s.rating + floor(pg_temp.r(s.order_id, 57) * 2)::integer)) END)
       )),
       s.delivered_at + make_interval(hours => 1 + floor(pg_temp.r(s.order_id, 58) * 72)::integer)
FROM review_seed AS s
ORDER BY s.order_id;

-- New rows typed by hand get the next free ID in each table
SELECT setval(pg_get_serial_sequence('cities', 'city_id'), (SELECT max(city_id) FROM cities));
SELECT setval(pg_get_serial_sequence('customers', 'customer_id'), (SELECT max(customer_id) FROM customers));
SELECT setval(pg_get_serial_sequence('categories', 'category_id'), (SELECT max(category_id) FROM categories));
SELECT setval(pg_get_serial_sequence('suppliers', 'supplier_id'), (SELECT max(supplier_id) FROM suppliers));
SELECT setval(pg_get_serial_sequence('products', 'product_id'), (SELECT max(product_id) FROM products));
SELECT setval(pg_get_serial_sequence('riders', 'rider_id'), (SELECT max(rider_id) FROM riders));
SELECT setval(pg_get_serial_sequence('orders', 'order_id'), (SELECT max(order_id) FROM orders));
SELECT setval(pg_get_serial_sequence('payments', 'payment_id'), (SELECT max(payment_id) FROM payments));
SELECT setval(pg_get_serial_sequence('reviews', 'review_id'), (SELECT max(review_id) FROM reviews));

ANALYZE;
