# Noor Foods API

The API creates the `orders` table in the configured PostgreSQL database when
the application starts. Set `DATABASE_URL` in `.env` if the database is not
available at the default URL.

The table includes an integer `id`, `customer_name`, `status` (defaulting to
`pending`), a decimal `total`, and a timezone-aware `created_at` timestamp.