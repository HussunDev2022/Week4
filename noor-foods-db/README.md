# Noor Foods database

A practice Postgres database for the Edversity Forward Deployed Engineer program.

Noor Foods is a made-up online grocery shop in Pakistan. Customers order rice, flour, tea and other groceries, riders deliver them, customers pay and some leave a review. The database holds two and a half years of that business, from June 2023 to 31 December 2025: 20,000 customers and 200,000 orders.

Every name, phone number and email address is invented.

## What you need

- [Docker Desktop](https://www.docker.com/products/docker-desktop/), running
- This repository on your computer

## Get it running

1. Clone this repository. In GitHub Desktop, choose **File → Clone repository → URL** and paste `https://github.com/shahhassan24/noor-foods-db`. Or, in a terminal:

   ```bash
   cd ~/projects
   git clone https://github.com/shahhassan24/noor-foods-db.git
   ```

2. Start the database from inside the folder:

   ```bash
   cd ~/projects/noor-foods-db
   docker compose up -d --wait
   ```

   The first start downloads Postgres 18 and builds the data, which takes about a minute. The command finishes when the database is ready. After that, starting it again takes a few seconds.

3. Connect to it from [DBeaver](https://dbeaver.io/download/). Choose **Database → New Database Connection**, pick **PostgreSQL**, and fill in:

   | Field | Value |
   | --- | --- |
   | Host | `localhost` |
   | Port | `5433` |
   | Database | `noor_foods` |
   | Username | `postgres` |
   | Password | `postgres` |

   Click **Test Connection** (the first time, let DBeaver download the PostgreSQL driver), then **Finish**.

4. Open a SQL editor on the connection (**SQL Editor → New SQL script**), type a query and press **Ctrl+Enter** (**Cmd+Enter** on a Mac):

   ```sql
   SELECT count(*) FROM orders;
   ```

   You should see `200000`.

## Everyday commands

Run these from the `noor-foods-db` folder.

| To | Run |
| --- | --- |
| Stop the database (your data is kept) | `docker compose stop` |
| Start it again | `docker compose start` |
| Throw away every change and rebuild the original data | `docker compose down -v`, then `docker compose up -d --wait` |

## Connection details

| Setting | Value |
| --- | --- |
| Host | `localhost` |
| Port | `5433` |
| Database | `noor_foods` |
| User | `postgres` |
| Password | `postgres` |

As a URL: `postgresql://postgres:postgres@localhost:5433/noor_foods`

The port is `5433`, not the usual `5432`, so this database doesn't clash with another Postgres on your computer. The password is only for practice on your own machine; never use it for anything real.

## The tables

| Table | Rows | What it holds |
| --- | ---: | --- |
| `cities` | 13 | Cities Noor Foods delivers to, or plans to |
| `customers` | 20,000 | People who signed up. `referred_by` points to the customer who invited them |
| `categories` | 11 | Product categories |
| `suppliers` | 14 | Companies the shop buys from |
| `products` | 60 | What the shop sells. `attributes` is JSONB: brand, size and details that vary by product |
| `riders` | 121 | Delivery riders, each in one city |
| `discount_codes` | 7 | Codes for a percentage off an order |
| `orders` | 200,000 | One row per order |
| `order_items` | 605,589 | The products in each order and the price paid at the time |
| `payments` | 185,485 | One payment for each delivered order |
| `reviews` | 23,238 | Product reviews. `details` is JSONB: photos, tags and delivery feedback |

How they connect:

- A **customer** lives in a **city** and places **orders**.
- An **order** has one or more **order items**, each for one **product**. Orders and products have a many-to-many relationship, and `order_items` is the table that links them.
- A **product** belongs to a **category** and comes from a **supplier**.
- A delivered **order** has a **rider** and one **payment**, and may have a **review**.

To see a table's columns, keys and rules in DBeaver, expand it in the Database Navigator, or double-click it and open the **Properties** tab. The **ER Diagram** tab draws how the tables connect.

## Things worth knowing

- **Times are in Pakistan time** (`Asia/Karachi`).
- **Money is in rupees.** `products.unit_price` is today's price; `order_items.unit_price` is what the customer paid. Prices went up in January and July 2025, so the two often differ.
- **The last day is busy.** Orders placed on 31 December 2025 may still be `pending`, `confirmed` or `out_for_delivery`. Every earlier order is `delivered` or `cancelled`.
- **Some rows have nothing on the other side**, which is useful for practising outer joins: Sukkur and Gwadar have no customers, 540 customers have never ordered, four products added in December 2025 haven't been ordered, the Frozen food category has no products, Sialkot Packaging supplies nothing, and the `RAMZAN26` code has never been used.
- **There are deliberately no extra indexes.** Postgres indexes primary keys and `UNIQUE` columns automatically, but nothing else, so a query such as "all orders for customer 4242" reads the whole `orders` table. That's on purpose: you'll add the index and measure the difference yourself.
- **The data is the same for everyone.** It is generated from formulas, not random numbers, so your row counts and query results match your classmates' and the course's.

## How it's built

The `db/` folder holds two SQL files, which Postgres runs the first time the container starts with an empty volume:

- `01-schema.sql` creates the tables, keys and rules.
- `02-seed.sql` fills them with data.

## Licence

[MIT](LICENSE). Use it for anything, including your own teaching.
