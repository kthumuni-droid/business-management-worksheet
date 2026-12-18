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
app.use(express.json({ limit: "1mb" }));
applySecurity(app);

db.exec(`
  PRAGMA foreign_keys = ON;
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
  CREATE TABLE IF NOT EXISTS sales (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    item_id INTEGER,
    qty REAL NOT NULL,
    total_kes REAL NOT NULL,
    payment_mode TEXT NOT NULL,
    mpesa_ref TEXT,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(item_id) REFERENCES inventory(id)
  );
  CREATE UNIQUE INDEX IF NOT EXISTS ux_sales_mpesa_ref
    ON sales(UPPER(TRIM(mpesa_ref)))
    WHERE mpesa_ref IS NOT NULL AND TRIM(mpesa_ref) <> '';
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
`);

app.post("/api/login", (req, res) => {
  const username = String(req.body?.username || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  if (!username || !password) {
    return res.status(400).json({ error: "Username and password are required." });
  }

  const user = db
    .prepare("SELECT id, username, password_hash, role FROM users WHERE LOWER(username) = ?")
    .get(username);

  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: "Invalid credentials." });
  }

  res.setSessionUser({ id: user.id, username: user.username, role: user.role });
  res.json({ user: { id: user.id, username: user.username, role: user.role } });
});

app.post("/api/logout", (req, res) => {
  res.clearSessionUser();
  res.json({ ok: true });
});

app.get("/api/session", (req, res) => {
  res.json({ user: req.session?.user || null });
});

const logAudit = (actor, role, action, entityId, details) => {
  db.prepare(
    "INSERT INTO audit_log (actor,role,action,entity,entity_id,details_json) VALUES (?,?,?,?,?,?)"
  ).run(actor || "unknown", role || "unknown", action, "sale", entityId == null ? null : String(entityId), JSON.stringify(details));
};

const createSaleTx = db.transaction(({ itemId, qty, totalKes, paymentMode, mpesaRef }) => {
  if (mpesaRef) {
    const existing = db.prepare(
      "SELECT id,created_at,created_by FROM sales WHERE UPPER(TRIM(mpesa_ref))=?"
    ).get(mpesaRef);
    if (existing) {
      const err = new Error("DUP");
      err.code = "DUP";
      err.existing = existing;
      throw err;
    }
  }
  const item = db.prepare("SELECT qty_in,qty_sold FROM inventory WHERE id=?").get(itemId);
  if (!item) {
    const err = new Error("INVALID_ITEM");
    err.code = "INVALID_ITEM";
    throw err;
  }
  if (Number(item.qty_in) - Number(item.qty_sold) < qty) {
    const err = new Error("INSUFFICIENT_STOCK");
    err.code = "INSUFFICIENT_STOCK";
    throw err;
  }
  const info = db.prepare(
    "INSERT INTO sales (item_id,qty,total_kes,payment_mode,mpesa_ref,created_by) VALUES (?,?,?,?,?,?)"
  ).run(itemId, qty, totalKes, paymentMode, mpesaRef, "cashier");
  db.prepare("UPDATE inventory SET qty_sold=qty_sold+? WHERE id=?").run(qty, itemId);
  return info.lastInsertRowid;
});

app.get("/api/inventory", requireRole("owner", "cashier"), (req, res) => {
  res.json(db.prepare("SELECT * FROM inventory ORDER BY id").all());
});

app.post("/api/sales", requireRole("owner", "cashier"), (req, res) => {
  const itemId = Number(req.body.item_id);
  const qty = Number(req.body.qty);
  const totalKes = Number(req.body.total_kes);
  const paymentMode = String(req.body.payment_mode || "cash").trim();
  const mpesaRef = String(req.body.mpesa_ref || "").trim().toUpperCase() || null;
  const actor = req.session?.user?.username || "unknown";
  const role = req.session?.user?.role || "unknown";
  if (!Number.isInteger(itemId) || qty <= 0 || !Number.isFinite(totalKes)) {
    return res.status(400).json({ error: "Invalid sale." });
  }
  try {
    const id = createSaleTx({ itemId, qty, totalKes, paymentMode, mpesaRef });
    logAudit(actor, role, "CREATE", id, { itemId, qty, totalKes, paymentMode, mpesaRef });
    res.status(201).json({ id, mpesa_ref: mpesaRef });
  } catch (err) {
    if (err?.code === "DUP" || /UNIQUE constraint failed/i.test(err?.message || "")) {
      const existing = err.existing ?? (mpesaRef
        ? db.prepare("SELECT id,created_at,created_by FROM sales WHERE UPPER(TRIM(mpesa_ref))=?").get(mpesaRef)
        : null);
      logAudit(actor, role, "BLOCK_DUPLICATE", existing?.id ?? null, { mpesaRef, existing });
      return res.status(409).json({ code: "DUPLICATE_MPESA_REF", error: `Duplicate M-Pesa code ${mpesaRef}.`, existing_sale: existing ?? null });
    }
    if (err?.code === "INVALID_ITEM") return res.status(400).json({ error: "Invalid inventory item." });
    if (err?.code === "INSUFFICIENT_STOCK") return res.status(409).json({ error: "Insufficient stock." });
    console.error(err);
    res.status(500).json({ error: "Failed to save sale." });
  }
});

app.use(express.static(rootDir));

const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`http://localhost:${port}`));
