-- Noor Foods: tables, keys and rules.
--
-- Noor Foods is a made-up online grocery shop in Pakistan. Customers order
-- groceries, riders deliver them, customers pay and sometimes leave a review.
--
-- On purpose, the only indexes are the ones Postgres makes for primary keys and
-- UNIQUE columns. Foreign key columns such as orders.customer_id have no index,
-- so you can see a slow query and then make it fast yourself.

CREATE TABLE cities (
    city_id   integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name      text NOT NULL UNIQUE,
    province  text NOT NULL CHECK (province IN (
                  'Punjab', 'Sindh', 'Khyber Pakhtunkhwa', 'Balochistan',
                  'Islamabad Capital Territory', 'Gilgit-Baltistan', 'Azad Kashmir'))
);

CREATE TABLE customers (
    customer_id   integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    full_name     text NOT NULL,
    email         text NOT NULL UNIQUE,
    phone         text,                                   -- NULL when the customer didn't give one
    city_id       integer NOT NULL REFERENCES cities (city_id),
    referred_by   integer REFERENCES customers (customer_id) ON DELETE SET NULL,
    signed_up_at  timestamptz NOT NULL,
    is_active     boolean NOT NULL DEFAULT true
);

CREATE TABLE categories (
    category_id  integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name         text NOT NULL UNIQUE
);

CREATE TABLE suppliers (
    supplier_id  integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name         text NOT NULL UNIQUE,
    city_id      integer NOT NULL REFERENCES cities (city_id),
    phone        text NOT NULL
);

CREATE TABLE products (
    product_id       integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sku              text NOT NULL UNIQUE,
    name             text NOT NULL,
    category_id      integer NOT NULL REFERENCES categories (category_id),
    supplier_id      integer NOT NULL REFERENCES suppliers (supplier_id),
    unit_price       numeric(10, 2) NOT NULL CHECK (unit_price > 0),   -- rupees, today's price
    stock_quantity   integer NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
    is_discontinued  boolean NOT NULL DEFAULT false,
    attributes       jsonb NOT NULL DEFAULT '{}',                      -- brand, size and details that vary by product
    added_on         date NOT NULL
);

CREATE TABLE riders (
    rider_id   integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    full_name  text NOT NULL,
    city_id    integer NOT NULL REFERENCES cities (city_id),
    vehicle    text NOT NULL CHECK (vehicle IN ('bike', 'van')),
    hired_on   date NOT NULL
);

CREATE TABLE discount_codes (
    code         text PRIMARY KEY,
    percent_off  integer NOT NULL CHECK (percent_off BETWEEN 1 AND 50),
    valid_from   date NOT NULL,
    valid_to     date NOT NULL,
    CHECK (valid_to >= valid_from)
);

CREATE TABLE orders (
    order_id       integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    customer_id    integer NOT NULL REFERENCES customers (customer_id),
    ordered_at     timestamptz NOT NULL,
    status         text NOT NULL CHECK (status IN (
                       'pending', 'confirmed', 'out_for_delivery', 'delivered', 'cancelled')),
    rider_id       integer REFERENCES riders (rider_id) ON DELETE SET NULL,   -- NULL until a rider is assigned
    discount_code  text REFERENCES discount_codes (code),
    delivery_fee   numeric(10, 2) NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0),
    delivered_at   timestamptz,
    CHECK ((status = 'delivered') = (delivered_at IS NOT NULL)),
    CHECK (delivered_at > ordered_at)
);

-- One row per product in an order. This table links orders and products,
-- which have a many-to-many relationship.
CREATE TABLE order_items (
    order_id    integer NOT NULL REFERENCES orders (order_id) ON DELETE CASCADE,
    product_id  integer NOT NULL REFERENCES products (product_id),
    quantity    integer NOT NULL CHECK (quantity > 0),
    unit_price  numeric(10, 2) NOT NULL CHECK (unit_price > 0),   -- the price when the order was placed
    PRIMARY KEY (order_id, product_id)
);

CREATE TABLE payments (
    payment_id  integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id    integer NOT NULL UNIQUE REFERENCES orders (order_id) ON DELETE CASCADE,
    method      text NOT NULL CHECK (method IN ('cash', 'card', 'jazzcash', 'easypaisa')),
    amount      numeric(10, 2) NOT NULL CHECK (amount >= 0),
    paid_at     timestamptz NOT NULL
);

CREATE TABLE reviews (
    review_id   integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id    integer NOT NULL REFERENCES orders (order_id) ON DELETE CASCADE,
    product_id  integer NOT NULL REFERENCES products (product_id),
    rating      integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
    body        text,
    details     jsonb NOT NULL DEFAULT '{}',                       -- photos, tags and delivery feedback
    created_at  timestamptz NOT NULL,
    UNIQUE (order_id, product_id)
);

COMMENT ON TABLE cities IS 'Cities Noor Foods delivers to, or plans to.';
COMMENT ON TABLE customers IS 'People who have signed up. referred_by points to the customer who invited them.';
COMMENT ON TABLE categories IS 'Product categories.';
COMMENT ON TABLE suppliers IS 'Companies Noor Foods buys its products from.';
COMMENT ON TABLE products IS 'What the shop sells. unit_price is today''s price in rupees.';
COMMENT ON TABLE riders IS 'Delivery riders. Each works in one city.';
COMMENT ON TABLE discount_codes IS 'Codes a customer can use for a percentage off an order.';
COMMENT ON TABLE orders IS 'One row per order. The products in it are in order_items.';
COMMENT ON TABLE order_items IS 'The products in each order, with the price paid at the time.';
COMMENT ON TABLE payments IS 'One payment per delivered order.';
COMMENT ON TABLE reviews IS 'Reviews of a product from a delivered order.';
