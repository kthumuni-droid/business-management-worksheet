import crypto from "crypto";
import Database from "better-sqlite3";
import fs from "fs";

fs.mkdirSync("db", { recursive: true });
const db = new Database("db/tracker.sqlite");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('owner','cashier'))
  )
`);

function makePasswordHash(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  return `${salt}:${crypto.scryptSync(password, salt, 64).toString("hex")}`;
}

const insert = db.prepare(
  "INSERT OR IGNORE INTO users (username, password_hash, role) VALUES (?, ?, ?)"
);

if (process.env.OWNER_PASSWORD && process.env.CASHIER_PASSWORD) {
  insert.run("owner", makePasswordHash(process.env.OWNER_PASSWORD), "owner");
  insert.run("cashier", makePasswordHash(process.env.CASHIER_PASSWORD), "cashier");
  console.log("Seeded owner & cashier users.");
} else {
  const ownerPassword = crypto.randomBytes(12).toString("base64url");
  const cashierPassword = crypto.randomBytes(12).toString("base64url");
  insert.run("owner", makePasswordHash(ownerPassword), "owner");
  insert.run("cashier", makePasswordHash(cashierPassword), "cashier");
  console.log(`Seeded owner and cashier users.\nOwner password: ${ownerPassword}\nCashier password: ${cashierPassword}`);
}
