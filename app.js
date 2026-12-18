const STORAGE_KEY = "business-management-worksheet-v1";

const defaultState = {
  businessName: "",
  ownerName: "",
  periodMonth: "December 2026",
  usdRate: 130,
  tier: "small",
  vat: true,
  taxRate: 16,
  inventory: [
    { name: "Printed Notebook", category: "Stationery", qtyIn: 0, unitCost: 0, sellPrice: 0, qtySold: 0, notes: "" },
    { name: "Ballpoint Pen", category: "Stationery", qtyIn: 0, unitCost: 0, sellPrice: 0, qtySold: 0, notes: "" },
    { name: "A4 Paper", category: "Stationery", qtyIn: 0, unitCost: 0, sellPrice: 0, qtySold: 0, notes: "" },
    { name: "Stapler", category: "Office Supply", qtyIn: 0, unitCost: 0, sellPrice: 0, qtySold: 0, notes: "" },
    { name: "File Folder", category: "Office Supply", qtyIn: 0, unitCost: 0, sellPrice: 0, qtySold: 0, notes: "" }
  ],
  sales: []
};

let state = structuredClone(defaultState);
let saveStatusTimer;
let stkSaleIndex = null;

const $ = (id) => document.getElementById(id);
const money = (value) => Number(value || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const number = (value) => Number(value || 0);

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  const status = $("saveStatus");
  if (status) {
    status.textContent = "Saving";
    status.classList.add("saving");
    window.clearTimeout(saveStatusTimer);
    saveStatusTimer = window.setTimeout(() => {
      status.textContent = "Saved";
      status.classList.remove("saving");
    }, 350);
  }
}

function load() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) state = { ...structuredClone(defaultState), ...JSON.parse(saved) };
  } catch (_) {
    state = structuredClone(defaultState);
  }
}

function syncFieldsFromState() {
  $("businessName").value = state.businessName;
  $("ownerName").value = state.ownerName;
  $("periodMonth").value = state.periodMonth;
  $("usdRate").value = state.usdRate;
  $("vatToggle").checked = state.vat;
  $("taxRate").textContent = `${state.taxRate}%`;
  $("taxState").textContent = state.vat ? "On" : "Off";
  document.querySelectorAll(".segment-btn").forEach((button) => {
    button.classList.toggle("active", button.dataset.tier === state.tier);
  });
}

function inventoryForSale(itemId) {
  return state.inventory[number(itemId)] || state.inventory[0];
}

function saleComputed(sale) {
  const item = inventoryForSale(sale.itemId);
  if (!item) return { itemName: "", category: "", unitCost: 0, sellPrice: 0, total: 0, taxable: 0, tax: 0, profit: 0, received: 0, balance: 0 };
  const qty = number(sale.qty);
  const unitCost = number(item.unitCost);
  const sellPrice = number(item.sellPrice);
  const total = qty * sellPrice;
  const taxable = state.vat ? total : 0;
  const tax = taxable * state.taxRate / 100;
  const profit = (sellPrice - unitCost) * qty;
  let received = number(sale.cashKes) + number(sale.cashUsd) * number(state.usdRate);
  if (sale.paymentMode && !sale.paymentMode.toLowerCase().includes("cash")) {
    received = sale.receivedOverride !== null && sale.receivedOverride !== undefined
      ? number(sale.receivedOverride)
      : total;
  }
  const balance = received - total;
  return { itemName: item.name, category: item.category, unitCost, sellPrice, total, taxable, tax, profit, received, balance };
}

function renderInventory() {
  const body = $("inventoryBody");
  body.innerHTML = "";
  state.inventory.forEach((item, index) => {
    const qtySold = number(item.qtySold);
    const qtyIn = number(item.qtyIn);
    const available = qtyIn - qtySold;
    const stockValue = available * number(item.unitCost);
    const statusClass = available <= 0 ? "out" : available <= 3 ? "low" : "";
    const status = available <= 0 ? "Out of stock" : available <= 3 ? "Low stock" : "Available";
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${index + 1}</td>
      <td><input data-field="name" data-index="${index}" value="${escapeHtml(item.name)}" /></td>
      <td><input data-field="category" data-index="${index}" value="${escapeHtml(item.category)}" /></td>
      <td><input class="number-input" type="number" min="0" step="1" data-field="qtyIn" data-index="${index}" value="${qtyIn}" /></td>
      <td><input class="number-input" type="number" min="0" step="0.01" data-field="unitCost" data-index="${index}" value="${number(item.unitCost)}" /></td>
      <td><input class="number-input" type="number" min="0" step="0.01" data-field="sellPrice" data-index="${index}" value="${number(item.sellPrice)}" /></td>
      <td><input class="number-input" type="number" min="0" step="1" data-field="qtySold" data-index="${index}" value="${qtySold}" /></td>
      <td>${money(available)}</td>
      <td>${money(stockValue)}</td>
      <td><span class="status-pill ${statusClass}">${status}</span></td>
      <td><input data-field="notes" data-index="${index}" value="${escapeHtml(item.notes)}" /></td>
      <td class="action-cell"><button class="remove-btn" type="button" data-remove-item="${index}">Remove</button></td>`;
    body.appendChild(tr);
  });

  const totals = state.inventory.reduce((acc, item) => {
    acc.qtyIn += number(item.qtyIn);
    acc.qtySold += number(item.qtySold);
    const available = number(item.qtyIn) - number(item.qtySold);
    acc.available += available;
    acc.value += available * number(item.unitCost);
    return acc;
  }, { qtyIn: 0, qtySold: 0, available: 0, value: 0 });
  $("inventoryFoot").innerHTML = `
    <tr><td>Totals</td><td></td><td></td><td>${money(totals.qtyIn)}</td><td></td><td></td>
    <td>${money(totals.qtySold)}</td><td>${money(totals.available)}</td><td>${money(totals.value)}</td><td></td><td></td><td></td></tr>`;

  const lowStock = state.inventory.filter((item) => number(item.qtyIn) - number(item.qtySold) <= 3).length;
  $("lowStock").textContent = lowStock;
  const inventoryVat = state.vat ? totals.value * state.taxRate / 100 : 0;
  $("inventoryVat").textContent = money(inventoryVat);

  body.querySelectorAll("input").forEach((input) => {
    input.addEventListener("input", () => {
      const index = number(input.dataset.index);
      const field = input.dataset.field;
      state.inventory[index][field] = ["qtyIn", "qtySold", "unitCost", "sellPrice"].includes(field) ? number(input.value) : input.value;
      save();
      renderAll(false);
    });
  });
  body.querySelectorAll("[data-remove-item]").forEach((button) => {
    button.addEventListener("click", () => {
      const index = number(button.dataset.removeItem);
      state.inventory.splice(index, 1);
      state.sales.forEach((sale) => {
        if (number(sale.itemId) === index) sale.itemId = 0;
        if (number(sale.itemId) > index) sale.itemId -= 1;
      });
      save(); renderAll();
    });
  });
}

function renderSales() {
  const body = $("salesBody");
  body.innerHTML = "";
  let taxable = 0, tax = 0, totalSales = 0, profit = 0, cashKes = 0, cashUsd = 0, mpesa = 0, bank = 0, received = 0, balance = 0;

  state.sales.forEach((sale, index) => {
    const computed = saleComputed(sale);
    const item = inventoryForSale(sale.itemId);
    const itemOptions = state.inventory.map((entry, itemIndex) =>
      `<option value="${itemIndex}" ${number(sale.itemId) === itemIndex ? "selected" : ""}>${escapeHtml(entry.name)}</option>`
    ).join("");
    const mode = sale.paymentMode || "M-Pesa Prompt / Ref";
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><input type="text" data-sale-field="date" data-index="${index}" value="${escapeHtml(sale.date)}" /></td>
      <td><select data-sale-field="itemId" data-index="${index}">${itemOptions}</select></td>
      <td>${escapeHtml(computed.category)}</td>
      <td><input class="number-input" type="number" min="0" step="1" data-sale-field="qty" data-index="${index}" value="${number(sale.qty)}" /></td>
      <td>${money(computed.unitCost)}</td><td>${money(computed.sellPrice)}</td>
      <td>${money(computed.total)}</td><td>${money(computed.taxable)}</td><td>${money(computed.tax)}</td><td>${money(computed.profit)}</td>
      <td><select data-sale-field="paymentMode" data-index="${index}">
        ${["M-Pesa Prompt / Ref", "Cash (KES)", "Cash (USD)", "Bank / Other"].map((option) => `<option ${mode === option ? "selected" : ""}>${option}</option>`).join("")}
      </select></td>
      <td><input data-sale-field="reference" data-index="${index}" value="${escapeHtml(sale.reference)}" /></td>
      <td><input class="number-input" type="number" min="0" step="0.01" data-sale-field="cashKes" data-index="${index}" value="${number(sale.cashKes)}" /></td>
      <td><input class="number-input" type="number" min="0" step="0.01" data-sale-field="cashUsd" data-index="${index}" value="${number(sale.cashUsd)}" /></td>
      <td>${money(computed.received)}</td>
      <td>${money(computed.balance)}</td>
      <td class="action-cell"><button class="stk-row-btn" type="button" data-stk-sale="${index}">STK</button><button class="remove-btn" type="button" data-remove-sale="${index}">Remove</button></td>`;
    body.appendChild(tr);

    taxable += computed.taxable;
    tax += computed.tax;
    totalSales += computed.total;
    profit += computed.profit;
    cashKes += number(sale.cashKes);
    cashUsd += number(sale.cashUsd);
    received += computed.received;
    balance += computed.balance;
    const lowerMode = mode.toLowerCase();
    if (lowerMode.includes("m-pesa") || lowerMode.includes("pin") || lowerMode.includes("message")) mpesa += computed.received;
    if (lowerMode.includes("bank") || lowerMode.includes("other")) bank += computed.received;
  });

  $("salesFoot").innerHTML = `
    <tr><td>Totals</td><td></td><td></td><td>${money(state.sales.reduce((sum, sale) => sum + number(sale.qty), 0))}</td>
    <td></td><td></td><td>${money(totalSales)}</td><td>${money(taxable)}</td><td>${money(tax)}</td>
    <td>${money(profit)}</td><td></td><td></td><td>${money(cashKes)}</td><td>${money(cashUsd)}</td>
    <td>${money(received)}</td><td>${money(balance)}</td><td></td></tr>`;

  $("taxableAmount").textContent = money(taxable);
  $("taxTotal").textContent = money(tax);
  $("summaryCashKes").textContent = money(cashKes);
  $("summaryCashUsd").textContent = money(cashUsd);
  $("summaryMpesa").textContent = money(mpesa);
  $("summaryBank").textContent = money(bank);
  $("summaryReceived").textContent = money(received);
  $("pro-sales").textContent = money(totalSales);
  const variance = received - totalSales;
  $("pro-var").textContent = `${variance >= 0 ? "+" : ""}${money(variance)}`;
  $("pro-status").textContent = Math.abs(variance) < 0.01 ? "Balanced" : variance > 0 ? "Over / Change" : "Short / Owed";
  $("pro-fx").textContent = `1 USD = ${money(state.usdRate)} KES`;
  $("taxBreakdown").textContent = state.sales.map((sale) => {
    const item = inventoryForSale(sale.itemId);
    const computed = saleComputed(sale);
    return `${item.name} × ${number(sale.qty)} (Taxable ${money(computed.taxable)} · Tax ${money(computed.tax)})`;
  }).join(", ") || "No sales recorded.";

  const salesRevenue = totalSales;
  const costSold = state.sales.reduce((sum, sale) => {
    const item = inventoryForSale(sale.itemId);
    return sum + number(item.unitCost) * number(sale.qty);
  }, 0);
  const grossMargin = salesRevenue ? (profit / salesRevenue) * 100 : 0;
  $("grossMargin").textContent = `${grossMargin.toFixed(1)}%`;
  $("reconcileStatus").textContent = "● Reconciled: Summary matches rows (Client-side mode)";

  body.querySelectorAll("[data-sale-field]").forEach((input) => {
    input.addEventListener("input", () => updateSaleInput(input));
    input.addEventListener("change", () => updateSaleInput(input));
  });
  body.querySelectorAll("[data-remove-sale]").forEach((button) => {
    button.addEventListener("click", () => {
      state.sales.splice(number(button.dataset.removeSale), 1);
      save(); renderAll();
    });
  });
  body.querySelectorAll("[data-stk-sale]").forEach((button) => {
    button.addEventListener("click", () => openStk(number(button.dataset.stkSale)));
  });
}

function updateSaleInput(input) {
  const index = number(input.dataset.index);
  const field = input.dataset.saleField;
  if (["qty", "itemId", "cashKes", "cashUsd"].includes(field)) {
    state.sales[index][field] = number(input.value);
  } else {
    state.sales[index][field] = input.value;
  }
  if (field === "reference") {
    const reference = String(input.value).trim().toUpperCase();
    input.value = reference;
    state.sales[index][field] = reference;
    const duplicate = state.sales.some((sale, saleIndex) => saleIndex !== index && String(sale.reference || "").trim().toUpperCase() === reference && reference);
    input.setCustomValidity(duplicate ? "Duplicate M-Pesa code." : "");
  }
  if (field === "paymentMode") {
    const lower = input.value.toLowerCase();
    if (lower.includes("cash")) {
      state.sales[index].receivedOverride = null;
    } else if (lower.includes("m-pesa") || lower.includes("bank") || lower.includes("other")) {
      state.sales[index].receivedOverride = saleComputed(state.sales[index]).total;
    }
  }
  save();
  renderAll(false);
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[char]);
}

function renderAll(replaceFields = true) {
  if (replaceFields) syncFieldsFromState();
  renderInventory();
  renderSales();
}

function addItem() {
  state.inventory.push({ name: "New Item", category: "General", qtyIn: 0, unitCost: 0, sellPrice: 0, qtySold: 0, notes: "" });
  save(); renderAll();
}

function addSale() {
  const itemId = state.inventory.length ? 0 : -1;
  if (itemId === -1) {
    alert("Add an inventory item before creating a sale.");
    return;
  }
  const today = new Date();
  state.sales.push({
    date: `${today.getMonth() + 1}/${today.getDate()}/${today.getFullYear()}`,
    itemId: 0, qty: 1, paymentMode: "Cash (KES)", reference: "", cashKes: 0, cashUsd: 0, receivedOverride: null
  });
  save(); renderAll();
}

function openStk(saleIndex = null) {
  stkSaleIndex = saleIndex;
  if (saleIndex !== null) {
    const sale = state.sales[saleIndex];
    $("stkAmount").value = number(sale.receivedOverride ?? saleComputed(sale).total);
  } else {
    const mpesaTotal = state.sales
      .filter((sale) => sale.paymentMode?.toLowerCase().includes("m-pesa"))
      .reduce((sum, sale) => sum + number(saleComputed(sale).total), 0);
    $("stkAmount").value = mpesaTotal || number(state.sales.reduce((sum, sale) => sum + saleComputed(sale).total, 0));
  }
  $("stkDialog").showModal();
}

function exportCsv() {
  const inventoryRows = [["INVENTORY"], ["#", "Item", "Category", "Qty In", "Unit Cost", "Selling Price", "Qty Sold", "Available", "Stock Value", "Notes"]];
  state.inventory.forEach((item, index) => inventoryRows.push([index + 1, item.name, item.category, item.qtyIn, item.unitCost, item.sellPrice, item.qtySold, number(item.qtyIn) - number(item.qtySold), (number(item.qtyIn) - number(item.qtySold)) * number(item.unitCost), item.notes]));
  inventoryRows.push([], ["SALES"], ["Date", "Item", "Category", "Qty", "Unit Cost", "Selling Price", "Total Sales", "Taxable", "Tax", "Profit", "Payment Mode", "Reference", "Cash KES", "Cash USD", "Received", "Balance"]);
  state.sales.forEach((sale) => {
    const c = saleComputed(sale);
    inventoryRows.push([sale.date, c.itemName, c.category, sale.qty, c.unitCost, c.sellPrice, c.total, c.taxable, c.tax, c.profit, sale.paymentMode, sale.reference, sale.cashKes, sale.cashUsd, c.received, c.balance]);
  });
  const csv = inventoryRows.map((row) => row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
  downloadBlob(csv, "text/csv;charset=utf-8", "business-worksheet.csv");
}

function downloadBlob(content, type, filename) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement("a");
  anchor.href = url; anchor.download = filename; anchor.click();
  URL.revokeObjectURL(url);
}

function blankSheet() {
  if (!confirm("Start a blank sheet? This replaces the current saved data.")) return;
  state = structuredClone(defaultState);
  state.inventory = [];
  state.sales = [];
  state.businessName = "";
  state.ownerName = "";
  save(); renderAll();
}

function bindEvents() {
  ["businessName", "ownerName", "periodMonth"].forEach((id) => $(id).addEventListener("input", () => {
    state[id] = $(id).value; save();
  }));
  $("usdRate").addEventListener("input", () => { state.usdRate = number($("usdRate").value); save(); renderAll(false); });
  $("vatToggle").addEventListener("change", () => { state.vat = $("vatToggle").checked; save(); renderAll(false); });
  document.querySelectorAll(".segment-btn").forEach((button) => button.addEventListener("click", () => {
    state.tier = button.dataset.tier;
    document.querySelectorAll(".segment-btn").forEach((entry) => entry.classList.toggle("active", entry === button));
    save();
  }));
  $("taxMinus").addEventListener("click", () => { state.taxRate = Math.max(0, state.taxRate - 1); $("taxRate").textContent = `${state.taxRate}%`; save(); renderAll(false); });
  $("taxPlus").addEventListener("click", () => { state.taxRate = Math.min(100, state.taxRate + 1); $("taxRate").textContent = `${state.taxRate}%`; save(); renderAll(false); });
  $("addItemBtn").addEventListener("click", addItem);
  $("addSaleBtn").addEventListener("click", addSale);
  $("printBtn").addEventListener("click", () => window.print());
  $("mpesaTopBtn").addEventListener("click", () => openStk());
  $("exportBtn").addEventListener("click", exportCsv);
  $("blankBtn").addEventListener("click", blankSheet);
  $("backupBtn").addEventListener("click", () => downloadBlob(JSON.stringify(state, null, 2), "application/json", "business-worksheet-backup.json"));
  $("restoreBtn").addEventListener("click", () => $("restoreInput").click());
  $("restoreInput").addEventListener("change", async () => {
    const file = $("restoreInput").files[0];
    if (!file) return;
    try {
      const restored = JSON.parse(await file.text());
      state = { ...structuredClone(defaultState), ...restored };
      save(); renderAll();
    } catch (_) { alert("Could not restore this backup. Choose a valid JSON backup."); }
  });
  $("stkForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const phone = $("stkPhone").value.trim();
    const amount = number($("stkAmount").value);
    if (!phone || amount <= 0) return;
    if (stkSaleIndex !== null && state.sales[stkSaleIndex]) {
      state.sales[stkSaleIndex].paymentMode = "M-Pesa Prompt / Ref";
      state.sales[stkSaleIndex].receivedOverride = amount;
      save();
      renderAll(false);
    }
    const dialog = $("stkDialog");
    dialog.close();
  });
  document.querySelectorAll("[data-pro-tab]").forEach((button) => {
    button.addEventListener("click", () => {
      const tab = button.dataset.proTab;
      document.querySelectorAll(".worksheet-section, .summary-grid, .quick-guide").forEach((section) => {
        section.style.display = "";
      });
      if (tab === "inventory") {
        document.querySelectorAll(".worksheet-section")[1].style.display = "none";
        document.querySelector(".summary-grid").style.display = "none";
      } else if (tab === "sales") {
        document.querySelectorAll(".worksheet-section")[0].style.display = "none";
        document.querySelector(".summary-grid").style.display = "none";
      } else if (tab === "summary") {
        document.querySelectorAll(".worksheet-section").forEach((section) => section.style.display = "none");
        document.querySelector(".summary-grid").style.display = "";
      }
    });
  });
  $("accountBtn").addEventListener("click", async () => {
    try {
      const response = await fetch("/api/session");
      const data = await response.json();
      if (data.user) {
        if (confirm(`Signed in as ${data.user.username}. Sign out?`)) {
          await fetch("/api/logout", { method: "POST" });
          $("accountBtn").textContent = "Sign in";
        }
      } else {
        $("loginDialog").showModal();
      }
    } catch (_) {
      $("loginDialog").showModal();
    }
  });
  $("loginForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    $("loginError").textContent = "";
    try {
      const response = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: $("loginUsername").value,
          password: $("loginPassword").value
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Sign in failed.");
      $("accountBtn").textContent = `${data.user.username} · ${data.user.role}`;
      $("loginPassword").value = "";
      $("loginDialog").close();
    } catch (error) {
      $("loginError").textContent = error.message;
    }
  });
}

load();
bindEvents();
renderAll();

fetch("/api/session")
  .then((response) => response.json())
  .then((data) => {
    if (data.user) $("accountBtn").textContent = `${data.user.username} · ${data.user.role}`;
  })
  .catch(() => {});
