# Ledgerly Business Management Platform

Ledgerly is a responsive business management platform based on the original **Business Management Worksheet** project for Kenyan small businesses. The project preserves its inventory and sales tracking purpose while adding a modern dashboard, customer records, expense tracking, reports, and SQLite-backed persistence.

## Features

- Business dashboard with revenue, expenses, net position, inventory value, stock alerts, trends, and recent sales
- Inventory register with stock quantities, costs, prices, stock value, categories, and stock statuses
- Sales register with customer selection, payment modes, references, and stock-safe transactions
- Customer directory with contact details and notes
- Expense register with categories, vendors, dates, and totals
- Reports for revenue, expenses, inventory, and customer activity
- Business settings for name, owner, currency, exchange rate, and low-stock threshold
- Signed owner/cashier sessions and server-side role checks
- Duplicate M-Pesa reference protection
- CSV export and printable reports
- Responsive desktop, tablet, and mobile layouts

## Technology

- Node.js and Express 5
- SQLite through `better-sqlite3`
- Vanilla HTML, CSS, and JavaScript
- HMAC-signed HTTP-only session cookies

## Run locally

```bash
npm install
npm run seed:users
npm start
```

Open `http://localhost:3000`.

Set `SESSION_SECRET` before using the server outside local development:

```env
SESSION_SECRET=replace-with-a-long-random-secret
PORT=3000
```

`npm run seed:users` creates owner and cashier accounts and prints temporary credentials when explicit passwords are not supplied. For repeatable setup, provide `OWNER_PASSWORD` and `CASHIER_PASSWORD`:

```bash
OWNER_PASSWORD='choose-a-password' CASHIER_PASSWORD='choose-a-password' npm run seed:users
```

## Data storage

SQLite data is stored in `db/tracker.sqlite`, which is excluded from Git. The server automatically creates the required tables and starter inventory records. Sales update inventory quantities in transactions and cannot oversell stock or reuse an M-Pesa reference.

## API overview

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/api/login` | Public | Start a session |
| POST | `/api/logout` | Session | End a session |
| GET | `/api/session` | Public | Return session state |
| GET/PUT | `/api/settings` | Public read / owner or cashier write | Business settings |
| GET/POST/PUT/DELETE | `/api/inventory/:id` | Public read / owner or cashier write | Inventory records |
| GET/POST/PUT/DELETE | `/api/customers/:id` | Public read / owner or cashier write | Customer records |
| GET/POST/PUT/DELETE | `/api/sales/:id` | Public read / owner or cashier write | Sales records |
| GET/POST/PUT/DELETE | `/api/expenses/:id` | Public read / owner or cashier write | Expense records |
| GET | `/api/overview` | Public | Dashboard and report totals |

## Development

```bash
npm test
npm start
```

`npm test` performs JavaScript syntax checks. There is no separate build step because the application is served directly.

## Attribution

This transformation builds on the original repository's `Business Management Worksheet` implementation and preserves its inventory, sales, payment, tax, export, and printing concepts. Original project identity and attribution remain with the repository author.
