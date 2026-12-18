# Ledgerly

**Ledgerly** is a responsive business management workspace for Kenyan small businesses. It brings inventory, sales, customers, expenses, reports, and business settings together in one fast, SQLite-backed web application.

## Workspace

- **Dashboard** - Revenue, expenses, net position, inventory value, stock alerts, sales trends, and recent activity
- **Inventory** - Products and services, quantities, costs, selling prices, stock value, categories, and stock status
- **Sales** - Customer, item, quantity, payment mode, M-Pesa reference, totals, and stock-safe transactions
- **Customers** - Names, phone numbers, email addresses, addresses, and notes
- **Expenses** - Categories, vendors, dates, amounts, and expense totals
- **Reports** - Revenue, expenses, inventory, customers, CSV export, and printable PDF reports
- **Settings** - Business name, owner details, reporting period, currency, exchange rate, and low-stock threshold

Ledgerly includes owner and cashier sessions, role-based server checks, HMAC-signed HTTP-only cookies, duplicate M-Pesa reference protection, and a responsive layout for desktop, tablet, and mobile.

## Tech stack

- Node.js and Express 5
- SQLite with `better-sqlite3`
- Vanilla HTML, CSS, and JavaScript
- HTTP-only, signed session cookies

## Run locally

```bash
npm install
npm run seed:users
npm start
```

Open `http://localhost:3000`.

Set a long random session secret before deploying:

```env
SESSION_SECRET=replace-with-a-long-random-secret
PORT=3000
```

The seed script creates owner and cashier accounts. Temporary passwords are printed unless explicit credentials are supplied:

```bash
OWNER_PASSWORD='choose-a-password' CASHIER_PASSWORD='choose-a-password' npm run seed:users
```

## Data and transactions

SQLite data is stored in `db/tracker.sqlite`, which is excluded from Git. The server creates the required tables and starter inventory automatically.

Sales are processed atomically:

- Stock quantities cannot fall below zero
- M-Pesa references cannot be reused
- Inventory and sales totals remain in sync
- Owners and cashiers receive server-side access checks

## Interface structure

The browser application is organized around six main pages:

| Page | Primary purpose |
| --- | --- |
| Dashboard | View overall business health and recent activity |
| Inventory | Maintain products, services, costs, prices, and stock |
| Sales | Record transactions and monitor payment details |
| Customers | Store customer contact information and notes |
| Expenses | Track money going out of the business |
| Reports | Reconcile and export business performance |

Business settings are available from the sidebar account area.

## API overview

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/api/login` | Public | Start an owner or cashier session |
| POST | `/api/logout` | Session | End the current session |
| GET | `/api/session` | Public | Return current session state |
| GET/PUT | `/api/settings` | Public read / staff write | Manage business settings |
| GET/POST/PUT/DELETE | `/api/inventory/:id` | Public read / staff write | Manage inventory |
| GET/POST/PUT/DELETE | `/api/customers/:id` | Public read / staff write | Manage customers |
| GET/POST/PUT/DELETE | `/api/sales/:id` | Public read / staff write | Manage sales |
| GET/POST/PUT/DELETE | `/api/expenses/:id` | Public read / staff write | Manage expenses |
| GET | `/api/overview` | Public | Return dashboard totals and trends |

## First-use checklist

1. Start the server and open `http://localhost:3000`.
2. Sign in with a seeded owner or cashier account.
3. Enter the business name, owner details, reporting period, and exchange rate.
4. Replace starter inventory with real products or services.
5. Enter opening quantities, unit costs, and selling prices.
6. Record sales and select the correct payment mode.
7. Use the dashboard or reports view for reconciliation.
8. Export CSV or print/save PDF reports when needed.

## Development

```bash
npm test
npm start
```

`npm test` runs JavaScript syntax checks. There is no separate build step; Express serves the application directly.

## Attribution

Ledgerly preserves and expands the inventory, sales, payment, tax, export, backup, and reconciliation concepts of the original **Business Management Worksheet** project.
