# Business Management Worksheet

A professional, responsive inventory and sales worksheet for Kenyan small businesses.

## Features

- Editable inventory and sales registers
- Stock, VAT, gross margin, profit, and low-stock calculations
- Cash, USD, M-Pesa, PIN, message reference, and bank payment tracking
- Duplicate M-Pesa reference protection
- Owner/cashier signed sessions
- SQLite-backed sales API
- CSV export, JSON backup/restore, blank-sheet mode, and print/PDF output

## Run locally

```bash
npm install
npm run seed:users
npm start
```

Open `http://localhost:3000`.

Create a `.env` file with at least:

```env
SESSION_SECRET=replace-with-a-long-random-secret
PORT=3000
```

The seed script creates `owner` and `cashier` accounts. It prints generated passwords unless
`OWNER_PASSWORD` and `CASHIER_PASSWORD` are supplied through environment variables.
