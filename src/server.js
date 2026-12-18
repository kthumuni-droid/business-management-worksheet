import express from "express";
import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { applySecurity, requireRole, verifyPassword } from "../security.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
fs.mkdirSync(path.join(rootDir, "db"), { recursive: true });

const app = express();
const db = new Database(path.join(rootDir, "db", "tracker.sqlite"));
db.pragma("foreign_keys = ON");
app.use(express.json({ limit: "1mb" }));
applySecurity(app);

db.exec(`
  CREATE TABLE IF NOT EXISTS inventory (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'General',
    qty_in REAL NOT NULL DEFAULT 0,
    unit_cost REAL NOT NULL DEFAULT 0,
    sell_price REAL NOT NULL DEFAULT 0,
    qty_sold REAL NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS sales (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    item_id INTEGER,
    customer_id INTEGER,
    qty REAL NOT NULL,
    total_kes REAL NOT NULL,
    cash_kes REAL NOT NULL DEFAULT 0,
    cash_usd REAL NOT NULL DEFAULT 0,
    payment_mode TEXT NOT NULL,
    mpesa_ref TEXT,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(item_id) REFERENCES inventory(id),
    FOREIGN KEY(customer_id) REFERENCES customers(id)
  );
  CREATE TABLE IF NOT EXISTS expenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    description TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Other',
    amount REAL NOT NULL,
    expense_date TEXT NOT NULL,
    vendor TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor TEXT NOT NULL,
    role TEXT NOT NULL,
    action TEXT NOT NULL,
    entity TEXT NOT NULL,
    entity_id TEXT,
    details_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('owner','cashier'))
  );
  CREATE UNIQUE INDEX IF NOT EXISTS ux_sales_mpesa_ref
    ON sales(UPPER(TRIM(mpesa_ref)))
    WHERE mpesa_ref IS NOT NULL AND TRIM(mpesa_ref) <> '';
`);

const addColumn = (table, name, definition) => {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!columns.some((column) => column.name === name)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`);
  }
};
addColumn("sales", "customer_id", "INTEGER");
addColumn("sales", "cash_kes", "REAL NOT NULL DEFAULT 0");
addColumn("sales", "cash_usd", "REAL NOT NULL DEFAULT 0");

const starterInventory = [
  ["Printed Notebook", "Stationery", 0, 0, 0],
  ["Ballpoint Pen", "Stationery", 0, 0, 0],
  ["A4 Paper", "Stationery", 0, 0, 0],
  ["Stapler", "Office Supply", 0, 0, 0],
  ["File Folder", "Office Supply", 0, 0, 0],
];
if (db.prepare("SELECT COUNT(*) AS count FROM inventory").get().count === 0) {
  const insert = db.prepare("INSERT INTO inventory (name,category,qty_in,unit_cost,sell_price) VALUES (?,?,?,?,?)");
  db.transaction(() => starterInventory.forEach((row) => insert.run(...row)))();
}

for (const [key, value] of Object.entries({
  business_name: "My Business",
  owner_name: "",
  currency: "KES",
  usd_rate: "130",
  low_stock_threshold: "3",
})) {
  db.prepare("INSERT OR IGNORE INTO settings (key,value) VALUES (?,?)").run(key, value);
}

app.post("/api/login", (req, res) => {
  const username = String(req.body?.username || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  if (!username || !password) return res.status(400).json({ error: "Username and password are required." });
  const user = db.prepare("SELECT id, username, password_hash, role FROM users WHERE LOWER(username) = ?").get(username);
  if (!user || !verifyPassword(password, user.password_hash)) return res.status(401).json({ error: "Invalid credentials." });
  res.setSessionUser({ id: user.id, username: user.username, role: user.role });
  res.json({ user: { id: user.id, username: user.username, role: user.role } });
});

app.post("/api/logout", (req, res) => {
  res.clearSessionUser();
  res.json({ ok: true });
});

app.get("/api/session", (req, res) => res.json({ user: req.session?.user || null }));

const logAudit = (req, action, entity, entityId, details) => {
  const user = req.session?.user;
  db.prepare(
    "INSERT INTO audit_log (actor,role,action,entity,entity_id,details_json) VALUES (?,?,?,?,?,?)"
  ).run(user?.username || "system", user?.role || "public", action, entity, entityId == null ? null : String(entityId), JSON.stringify(details));
};

const number = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};
const positiveNumber = (value) => {
  const parsed = number(value);
  return parsed >= 0 ? parsed : null;
};

app.get("/api/settings", (req, res) => {
  const rows = db.prepare("SELECT key,value FROM settings").all();
  res.json(Object.fromEntries(rows.map((row) => [row.key, row.value])));
});

app.put("/api/settings", requireRole("owner", "cashier"), (req, res) => {
  const allowed = ["business_name", "owner_name", "currency", "usd_rate", "low_stock_threshold"];
  const transaction = db.transaction(() => {
    const upsert = db.prepare("INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value");
    for (const key of allowed) {
      if (Object.prototype.hasOwnProperty.call(req.body, key)) upsert.run(key, String(req.body[key]));
    }
  });
  transaction();
  logAudit(req, "UPDATE", "settings", null, req.body);
  res.json({ ok: true });
});

app.get("/api/inventory", (req, res) => {
  res.json(db.prepare("SELECT * FROM inventory ORDER BY id").all());
});

app.post("/api/inventory", requireRole("owner", "cashier"), (req, res) => {
  const name = String(req.body.name || "").trim();
  const category = String(req.body.category || "General").trim();
  const qtyIn = positiveNumber(req.body.qty_in);
  const unitCost = positiveNumber(req.body.unit_cost);
  const sellPrice = positiveNumber(req.body.sell_price);
  if (!name || qtyIn === null || unitCost === null || sellPrice === null) {
    return res.status(400).json({ error: "Name and valid numeric values are required." });
  }
  const duplicate = db.prepare("SELECT id FROM inventory WHERE LOWER(TRIM(name))=?").get(name.toLowerCase());
  if (duplicate) return res.status(409).json({ error: "An inventory item with this name already exists." });
  const info = db.prepare(
    "INSERT INTO inventory (name,category,qty_in,unit_cost,sell_price,qty_sold,notes) VALUES (?,?,?,?,?,0,?)"
  ).run(name, category, qtyIn, unitCost, sellPrice, String(req.body.notes || "").trim());
  logAudit(req, "CREATE", "inventory", info.lastInsertRowid, req.body);
  res.status(201).json(db.prepare("SELECT * FROM inventory WHERE id=?").get(info.lastInsertRowid));
});

app.put("/api/inventory/:id", requireRole("owner", "cashier"), (req, res) => {
  const id = number(req.params.id);
  const existing = db.prepare("SELECT * FROM inventory WHERE id=?").get(id);
  if (!existing) return res.status(404).json({ error: "Inventory item not found." });
  const name = String(req.body.name ?? existing.name).trim();
  const qtyIn = positiveNumber(req.body.qty_in ?? existing.qty_in);
  const unitCost = positiveNumber(req.body.unit_cost ?? existing.unit_cost);
  const sellPrice = positiveNumber(req.body.sell_price ?? existing.sell_price);
  if (!name || qtyIn === null || unitCost === null || sellPrice === null) return res.status(400).json({ error: "Invalid inventory values." });
  const duplicate = db.prepare("SELECT id FROM inventory WHERE LOWER(TRIM(name))=? AND id<>?").get(name.toLowerCase(), id);
  if (duplicate) return res.status(409).json({ error: "An inventory item with this name already exists." });
  db.prepare(
    "UPDATE inventory SET name=?,category=?,qty_in=?,unit_cost=?,sell_price=?,notes=? WHERE id=?"
  ).run(name, String(req.body.category ?? existing.category).trim(), qtyIn, unitCost, sellPrice, String(req.body.notes ?? existing.notes).trim(), id);
  logAudit(req, "UPDATE", "inventory", id, req.body);
  res.json(db.prepare("SELECT * FROM inventory WHERE id=?").get(id));
});

app.delete("/api/inventory/:id", requireRole("owner"), (req, res) => {
  const id = number(req.params.id);
  const sales = db.prepare("SELECT COUNT(*) AS count FROM sales WHERE item_id=?").get(id);
  if (sales.count) return res.status(409).json({ error: "This item has sales and cannot be deleted." });
  const info = db.prepare("DELETE FROM inventory WHERE id=?").run(id);
  if (!info.changes) return res.status(404).json({ error: "Inventory item not found." });
  logAudit(req, "DELETE", "inventory", id, {});
  res.json({ ok: true });
});

app.get("/api/customers", (req, res) => res.json(db.prepare("SELECT * FROM customers ORDER BY name").all()));

app.post("/api/customers", requireRole("owner", "cashier"), (req, res) => {
  const name = String(req.body.name || "").trim();
  if (!name) return res.status(400).json({ error: "Customer name is required." });
  const phone = String(req.body.phone || "").trim();
  const email = String(req.body.email || "").trim();
  if (phone) {
    const duplicate = db.prepare("SELECT id FROM customers WHERE phone=?").get(phone);
    if (duplicate) return res.status(409).json({ error: "A customer with this phone number already exists." });
  }
  const info = db.prepare(
    "INSERT INTO customers (name,phone,email,address,notes) VALUES (?,?,?,?,?)"
  ).run(name, phone, email, String(req.body.address || "").trim(), String(req.body.notes || "").trim());
  logAudit(req, "CREATE", "customer", info.lastInsertRowid, req.body);
  res.status(201).json(db.prepare("SELECT * FROM customers WHERE id=?").get(info.lastInsertRowid));
});

app.put("/api/customers/:id", requireRole("owner", "cashier"), (req, res) => {
  const id = number(req.params.id);
  const existing = db.prepare("SELECT * FROM customers WHERE id=?").get(id);
  if (!existing) return res.status(404).json({ error: "Customer not found." });
  const name = String(req.body.name ?? existing.name).trim();
  const phone = String(req.body.phone ?? existing.phone).trim();
  if (!name) return res.status(400).json({ error: "Customer name is required." });
  if (phone) {
    const duplicate = db.prepare("SELECT id FROM customers WHERE phone=? AND id<>?").get(phone, id);
    if (duplicate) return res.status(409).json({ error: "A customer with this phone number already exists." });
  }
  db.prepare("UPDATE customers SET name=?,phone=?,email=?,address=?,notes=? WHERE id=?").run(
    name, phone, String(req.body.email ?? existing.email).trim(),
    String(req.body.address ?? existing.address).trim(),
    String(req.body.notes ?? existing.notes).trim(), id
  );
  logAudit(req, "UPDATE", "customer", id, req.body);
  res.json(db.prepare("SELECT * FROM customers WHERE id=?").get(id));
});

app.delete("/api/customers/:id", requireRole("owner"), (req, res) => {
  const id = number(req.params.id);
  const sales = db.prepare("SELECT COUNT(*) AS count FROM sales WHERE customer_id=?").get(id);
  if (sales.count) return res.status(409).json({ error: "This customer has sales and cannot be deleted." });
  const info = db.prepare("DELETE FROM customers WHERE id=?").run(id);
  if (!info.changes) return res.status(404).json({ error: "Customer not found." });
  logAudit(req, "DELETE", "customer", id, {});
  res.json({ ok: true });
});

app.get("/api/sales", (req, res) => {
  const rows = db.prepare(`
    SELECT s.*, i.name AS item_name, i.category AS item_category, i.unit_cost,
           c.name AS customer_name
    FROM sales s
    LEFT JOIN inventory i ON i.id=s.item_id
    LEFT JOIN customers c ON c.id=s.customer_id
    ORDER BY s.created_at DESC, s.id DESC
  `).all();
  res.json(rows);
});

const createSaleTx = db.transaction((reqBody, actor) => {
  const itemId = number(reqBody.item_id);
  const qty = number(reqBody.qty);
  const item = db.prepare("SELECT * FROM inventory WHERE id=?").get(itemId);
  if (!item) throw Object.assign(new Error("Invalid inventory item."), { status: 400 });
  if (qty <= 0) throw Object.assign(new Error("Quantity must be greater than zero."), { status: 400 });
  const available = number(item.qty_in) - number(item.qty_sold);
  if (available < qty) throw Object.assign(new Error("Insufficient stock."), { status: 409 });
  const mpesaRef = String(reqBody.mpesa_ref || "").trim().toUpperCase() || null;
  if (mpesaRef) {
    const duplicate = db.prepare("SELECT id FROM sales WHERE UPPER(TRIM(mpesa_ref))=?").get(mpesaRef);
    if (duplicate) throw Object.assign(new Error(`Duplicate M-Pesa reference ${mpesaRef}.`), { status: 409 });
  }
  const totalKes = Number.isFinite(number(reqBody.total_kes)) ? number(reqBody.total_kes) : number(item.sell_price) * qty;
  const customerId = reqBody.customer_id ? number(reqBody.customer_id) : null;
  if (customerId) {
    if (!db.prepare("SELECT id FROM customers WHERE id=?").get(customerId)) throw Object.assign(new Error("Invalid customer."), { status: 400 });
  }
  const date = String(reqBody.created_at || "").trim();
  const info = db.prepare(`
    INSERT INTO sales (item_id,customer_id,qty,total_kes,cash_kes,cash_usd,payment_mode,mpesa_ref,created_by,created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?)
  `).run(itemId, customerId, qty, totalKes, number(reqBody.cash_kes), number(reqBody.cash_usd),
    String(reqBody.payment_mode || "Cash"), mpesaRef, actor, date || new Date().toISOString());
  db.prepare("UPDATE inventory SET qty_sold=qty_sold+? WHERE id=?").run(qty, itemId);
  return info.lastInsertRowid;
});

app.post("/api/sales", requireRole("owner", "cashier"), (req, res) => {
  try {
    const id = createSaleTx(req.body, req.session.user.username);
    logAudit(req, "CREATE", "sale", id, req.body);
    res.status(201).json(db.prepare("SELECT * FROM sales WHERE id=?").get(id));
  } catch (error) {
    res.status(error.status || 500).json({ error: error.status ? error.message : "Failed to save sale." });
  }
});

app.put("/api/sales/:id", requireRole("owner", "cashier"), (req, res) => {
  const id = number(req.params.id);
  const existing = db.prepare("SELECT * FROM sales WHERE id=?").get(id);
  if (!existing) return res.status(404).json({ error: "Sale not found." });
  try {
    const transaction = db.transaction(() => {
      const itemId = number(req.body.item_id);
      const qty = number(req.body.qty);
      const item = db.prepare("SELECT * FROM inventory WHERE id=?").get(itemId);
      if (!item) throw Object.assign(new Error("Invalid inventory item."), { status: 400 });
      if (qty <= 0) throw Object.assign(new Error("Quantity must be greater than zero."), { status: 400 });
      const mpesaRef = String(req.body.mpesa_ref || "").trim().toUpperCase() || null;
      if (mpesaRef) {
        const duplicate = db.prepare("SELECT id FROM sales WHERE UPPER(TRIM(mpesa_ref))=? AND id<>?").get(mpesaRef, id);
        if (duplicate) throw Object.assign(new Error(`Duplicate M-Pesa reference ${mpesaRef}.`), { status: 409 });
      }
      db.prepare("UPDATE inventory SET qty_sold=MAX(0,qty_sold-?) WHERE id=?").run(number(existing.qty), existing.item_id);
      const available = number(item.qty_in) - number(db.prepare("SELECT qty_sold FROM inventory WHERE id=?").get(itemId).qty_sold);
      if (available < qty) throw Object.assign(new Error("Insufficient stock."), { status: 409 });
      const customerId = req.body.customer_id ? number(req.body.customer_id) : null;
      if (customerId && !db.prepare("SELECT id FROM customers WHERE id=?").get(customerId)) {
        throw Object.assign(new Error("Invalid customer."), { status: 400 });
      }
      db.prepare("UPDATE inventory SET qty_sold=qty_sold+? WHERE id=?").run(qty, itemId);
      db.prepare(`
        UPDATE sales SET item_id=?,customer_id=?,qty=?,total_kes=?,cash_kes=?,cash_usd=?,
        payment_mode=?,mpesa_ref=?,created_at=? WHERE id=?
      `).run(itemId, customerId, qty, number(req.body.total_kes), number(req.body.cash_kes),
        number(req.body.cash_usd), String(req.body.payment_mode || "Cash"), mpesaRef,
        String(req.body.created_at || existing.created_at).trim(), id);
    });
    transaction();
    logAudit(req, "UPDATE", "sale", id, req.body);
    res.json(db.prepare("SELECT * FROM sales WHERE id=?").get(id));
  } catch (error) {
    res.status(error.status || 500).json({ error: error.status ? error.message : "Failed to update sale." });
  }
});

app.delete("/api/sales/:id", requireRole("owner"), (req, res) => {
  const id = number(req.params.id);
  const transaction = db.transaction(() => {
    const sale = db.prepare("SELECT * FROM sales WHERE id=?").get(id);
    if (!sale) return false;
    db.prepare("UPDATE inventory SET qty_sold=MAX(0,qty_sold-?) WHERE id=?").run(number(sale.qty), sale.item_id);
    db.prepare("DELETE FROM sales WHERE id=?").run(id);
    return true;
  });
  if (!transaction()) return res.status(404).json({ error: "Sale not found." });
  logAudit(req, "DELETE", "sale", id, {});
  res.json({ ok: true });
});

app.get("/api/expenses", (req, res) => res.json(db.prepare("SELECT * FROM expenses ORDER BY expense_date DESC,id DESC").all()));

app.post("/api/expenses", requireRole("owner", "cashier"), (req, res) => {
  const description = String(req.body.description || "").trim();
  const amount = positiveNumber(req.body.amount);
  const expenseDate = String(req.body.expense_date || "").trim();
  if (!description || amount === null || amount <= 0 || !expenseDate) return res.status(400).json({ error: "Description, date, and amount are required." });
  const info = db.prepare(
    "INSERT INTO expenses (description,category,amount,expense_date,vendor,notes) VALUES (?,?,?,?,?,?)"
  ).run(description, String(req.body.category || "Other").trim(), amount, expenseDate,
    String(req.body.vendor || "").trim(), String(req.body.notes || "").trim());
  logAudit(req, "CREATE", "expense", info.lastInsertRowid, req.body);
  res.status(201).json(db.prepare("SELECT * FROM expenses WHERE id=?").get(info.lastInsertRowid));
});

app.put("/api/expenses/:id", requireRole("owner", "cashier"), (req, res) => {
  const id = number(req.params.id);
  const existing = db.prepare("SELECT * FROM expenses WHERE id=?").get(id);
  if (!existing) return res.status(404).json({ error: "Expense not found." });
  const description = String(req.body.description ?? existing.description).trim();
  const amount = positiveNumber(req.body.amount ?? existing.amount);
  if (!description || amount === null || amount <= 0) return res.status(400).json({ error: "Invalid expense values." });
  db.prepare("UPDATE expenses SET description=?,category=?,amount=?,expense_date=?,vendor=?,notes=? WHERE id=?").run(
    description, String(req.body.category ?? existing.category).trim(), amount,
    String(req.body.expense_date ?? existing.expense_date).trim(),
    String(req.body.vendor ?? existing.vendor).trim(),
    String(req.body.notes ?? existing.notes).trim(), id
  );
  logAudit(req, "UPDATE", "expense", id, req.body);
  res.json(db.prepare("SELECT * FROM expenses WHERE id=?").get(id));
});

app.delete("/api/expenses/:id", requireRole("owner"), (req, res) => {
  const id = number(req.params.id);
  const info = db.prepare("DELETE FROM expenses WHERE id=?").run(id);
  if (!info.changes) return res.status(404).json({ error: "Expense not found." });
  logAudit(req, "DELETE", "expense", id, {});
  res.json({ ok: true });
});

app.get("/api/overview", (req, res) => {
  const settings = Object.fromEntries(db.prepare("SELECT key,value FROM settings").all().map((row) => [row.key, row.value]));
  const revenue = db.prepare("SELECT COALESCE(SUM(total_kes),0) AS value FROM sales").get().value;
  const expenses = db.prepare("SELECT COALESCE(SUM(amount),0) AS value FROM expenses").get().value;
  const inventory = db.prepare("SELECT * FROM inventory").all();
  const lowThreshold = number(settings.low_stock_threshold, 3);
  const stockValue = inventory.reduce((sum, item) => sum + Math.max(0, number(item.qty_in) - number(item.qty_sold)) * number(item.unit_cost), 0);
  const lowStock = inventory.filter((item) => number(item.qty_in) - number(item.qty_sold) <= lowThreshold).length;
  const cogs = inventory.reduce((sum, item) => sum + number(item.qty_sold) * number(item.unit_cost), 0);
  const customers = db.prepare("SELECT COUNT(*) AS count FROM customers").get().count;
  const recent = db.prepare(`
    SELECT s.*, i.name AS item_name, c.name AS customer_name
    FROM sales s LEFT JOIN inventory i ON i.id=s.item_id LEFT JOIN customers c ON c.id=s.customer_id
    ORDER BY s.created_at DESC,s.id DESC LIMIT 8
  `).all();
  const monthly = db.prepare(`
    SELECT substr(created_at,1,7) AS month, COALESCE(SUM(total_kes),0) AS revenue
    FROM sales GROUP BY substr(created_at,1,7) ORDER BY month DESC LIMIT 6
  `).all().reverse();
  res.json({
    revenue, expenses, profit: revenue - expenses - cogs, stockValue, lowStock, customers,
    salesCount: db.prepare("SELECT COUNT(*) AS count FROM sales").get().count,
    recent, monthly,
  });
});

app.use(express.static(rootDir));

const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`http://localhost:${port}`));
