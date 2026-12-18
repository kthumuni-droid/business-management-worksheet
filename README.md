# Business Management Worksheet

A complete, responsive inventory and sales workspace for Kenyan small businesses. It is ready to use in a browser and includes inventory control, sales entry, payment reconciliation, tax calculations, exports, backups, printing, and signed user sessions.

## Workspace features

- **Inventory register:** Add, edit, and remove products or services; track quantity in, quantity sold, unit cost, selling price, available stock, stock value, notes, and stock status.
- **Sales register:** Record dates, quantities, payment modes, references, KES cash, USD cash, tax, profit, balances, and totals.
- **Payment tracking:** Monitor cash in KES, cash in USD, M-Pesa/PIN/message totals, bank payments, and total received KES equivalent.
- **Automatic calculations:** Available stock, stock value, VAT, taxable amount, sales, profit, gross margin, exchange-rate conversion, and over/short reconciliation.
- **Payment safety:** Duplicate M-Pesa reference checks are enforced by both the worksheet and SQLite-backed sales API.
- **Signed sessions:** Owner and cashier roles are supported through secure signed, HTTP-only session cookies.
- **Data controls:** Browser autosave, CSV export, JSON backup and restore, blank-sheet mode, and print/save-as-PDF output.
- **Responsive workspace:** Desktop, tablet, and mobile layouts plus All, Inventory, Sales, and Summary views.

## Financial fields

| Field | Calculation |
| --- | --- |
| Available stock | Quantity in - Quantity sold |
| Stock value | Available stock x unit cost |
| Total sales | Quantity x selling price |
| Taxable amount | Total sales when VAT is enabled |
| Tax | Taxable amount x selected tax rate |
| Profit | (Selling price - unit cost) x quantity |
| KES equivalent | Cash KES + (Cash USD x USD exchange rate) + non-cash received amount |
| Balance/change | Received amount - total sales |
| Gross margin | (Sales - cost of goods sold) / sales x 100 |

## Starting inventory

The sheet starts with these common stationery items. Opening quantities and values are zero; enter the business's current stock and prices when setup is complete.

| Item | Category | Opening quantity | Opening value |
| --- | --- | ---: | ---: |
| Printed Notebook | Stationery | 0 | 0 |
| Ballpoint Pen | Stationery | 0 | 0 |
| A4 Paper | Stationery | 0 | 0 |
| Stapler | Office Supply | 0 | 0 |
| File Folder | Office Supply | 0 | 0 |

## Run locally

```bash
npm install
npm run seed:users
npm start
```

Open `http://localhost:3000`.

Set a secret before using the server outside local development:

```env
SESSION_SECRET=replace-with-a-long-random-secret
PORT=3000
```

The seed script creates `owner` and `cashier` accounts. It prints generated passwords unless `OWNER_PASSWORD` and `CASHIER_PASSWORD` are supplied through environment variables.

## SQLite data

The server creates `db/tracker.sqlite` automatically. It stores inventory, sales, users, and audit records. Sales entries are protected by an atomic transaction that checks stock and M-Pesa reference duplicates.

Available API endpoints:

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/api/login` | Public | Start an owner or cashier session |
| POST | `/api/logout` | Session | End the current session |
| GET | `/api/session` | Public | Return the current session |
| GET | `/api/inventory` | Owner/cashier | List inventory |
| POST | `/api/sales` | Owner/cashier | Create a stock-safe, audited sale |

## First-use checklist

1. Start the server and open `http://localhost:3000`.
2. Enter the business name, manager or owner name, reporting period, and USD exchange rate.
3. Replace the starter products or add actual items.
4. Enter opening quantities, unit costs, and selling prices.
5. Record sales and select the correct payment mode.
6. Use the Summary view or print/save a PDF for reconciliation.
7. Export CSV or create a JSON backup before closing the worksheet.

## M-Pesa note

The in-browser STK interface is a demo and does not collect or transmit real money. Totals update locally. A live STK Push integration requires Daraja credentials and a secure HTTPS callback backend that matches the generated checkout request, validates payment notifications, updates sales, and prevents duplicates.
