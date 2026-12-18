const state = {
  inventory: [],
  customers: [],
  sales: [],
  expenses: [],
  settings: {},
  overview: null,
  session: null,
  modal: null,
};

const $ = (id) => document.getElementById(id);
const iconPaths = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  box: '<path d="M21 8l-9-5-9 5 9 5 9-5Z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>',
  cart: '<circle cx="9" cy="20" r="1"/><circle cx="19" cy="20" r="1"/><path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.8a2 2 0 0 0 2-1.6L21 8H6"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  receipt: '<path d="M4 2v20l3-2 2 2 3-2 3 2 2-2 3 2V2l-3 2-2-2-3 2-3-2-2 2-3-2Z"/><path d="M8 9h8M8 13h8"/>',
  chart: '<path d="M3 3v18h18"/><path d="M7 16l4-5 4 3 5-7"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-1.42 1.42-.06-.06a1.7 1.7 0 0 0-1.88-.34 1.7 1.7 0 0 0-1.04 1.56V20h-2v-.48A1.7 1.7 0 0 0 12.36 18a1.7 1.7 0 0 0-1.88.34l-.06.06-1.42-1.42.06-.06A1.7 1.7 0 0 0 9.4 15a1.7 1.7 0 0 0-1.56-1.04H7.36v-2h.48A1.7 1.7 0 0 0 9.4 10.92a1.7 1.7 0 0 0-.34-1.88l-.06-.06 1.42-1.42.06.06A1.7 1.7 0 0 0 12.36 7a1.7 1.7 0 0 0 1.04-1.56V5h2v.44A1.7 1.7 0 0 0 16.44 7a1.7 1.7 0 0 0 1.88-.34l.06-.06 1.42 1.42-.06.06A1.7 1.7 0 0 0 19.4 10a1.7 1.7 0 0 0 1.56 1.04h.44v2H21A1.7 1.7 0 0 0 19.4 15Z"/>',
  chevron: '<path d="M9 18l6-6-6-6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 21h14"/>',
  close: '<path d="M18 6L6 18M6 6l12 12"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  trash: '<path d="M3 6h18M8 6V3h8v3M19 6l-1 15H6L5 6M10 11v6M14 11v6"/>',
};

function hydrateIcons(root = document) {
  root.querySelectorAll("[data-icon]").forEach((element) => {
    const name = element.dataset.icon;
    if (iconPaths[name]) element.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${iconPaths[name]}</svg>`;
  });
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;",
  })[char]);
}

const number = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};
const money = (value) => `${state.settings.currency === "USD" ? "$" : "KSh"} ${number(value).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dateLabel = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("en-KE", { day: "2-digit", month: "short", year: "numeric" });
};

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
  });
  let data = {};
  try { data = await response.json(); } catch (_) {}
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}

function toast(message, type = "") {
  const element = document.createElement("div");
  element.className = `toast ${type}`;
  element.textContent = message;
  $("toastStack").appendChild(element);
  window.setTimeout(() => element.remove(), 3200);
}

async function loadAll() {
  try {
    $("saveStatus").textContent = "Loading";
    const [inventory, customers, sales, expenses, settings, overview, session] = await Promise.all([
      api("/api/inventory"),
      api("/api/customers"),
      api("/api/sales"),
      api("/api/expenses"),
      api("/api/settings"),
      api("/api/overview"),
      api("/api/session"),
    ]);
    Object.assign(state, { inventory, customers, sales, expenses, settings, overview, session });
    updateAccount();
    renderAll();
    $("saveStatus").textContent = "Live";
  } catch (error) {
    $("saveStatus").textContent = "Offline";
    toast(error.message, "error");
  }
}

function updateAccount() {
  if (state.session.user) {
    const name = state.session.user.username;
    $("accountName").textContent = name;
    $("accountRole").textContent = `${state.session.user.role} account`;
    $("accountAvatar").textContent = name.slice(0, 2).toUpperCase();
  } else {
    $("accountName").textContent = "Sign in";
    $("accountRole").textContent = "Local account";
    $("accountAvatar").textContent = "BM";
  }
}

function kpiCard(label, value, meta, icon, iconClass = "") {
  return `<article class="kpi-card">
    <div class="kpi-top"><span class="kpi-label">${escapeHtml(label)}</span><span class="kpi-icon ${iconClass}" data-icon="${icon}"></span></div>
    <strong class="kpi-value">${value}</strong><small class="kpi-meta">${escapeHtml(meta)}</small>
  </article>`;
}

function renderDashboard() {
  const overview = state.overview;
  if (!overview) return;
  const max = Math.max(...overview.monthly.map((row) => number(row.revenue)), 1);
  const chart = overview.monthly.length
    ? `<div class="chart">${overview.monthly.map((row) => {
        const height = Math.max(4, number(row.revenue) / max * 150);
        return `<div class="chart-column" title="${escapeHtml(row.month)}: ${money(row.revenue)}"><div class="chart-bar" style="height:${height}px"></div><span>${escapeHtml(row.month.slice(5) || row.month)}</span></div>`;
      }).join("")}</div>`
    : `<div class="chart-empty">No sales trend data yet.</div>`;
  const recent = overview.recent.length
    ? `<div class="activity-list">${overview.recent.map((sale) => `
      <div class="activity-row">
        <span class="activity-icon" data-icon="cart"></span>
        <span class="activity-copy"><strong>${escapeHtml(sale.item_name || "Sale")}</strong><small>${escapeHtml(sale.customer_name || "Walk-in customer")} · ${dateLabel(sale.created_at)}</small></span>
        <strong>${money(sale.total_kes)}</strong>
      </div>`).join("")}</div>`
    : `<div class="empty-state"><div><div class="empty-icon" data-icon="cart"></div><h3>No sales yet</h3><p>Record your first transaction to start tracking revenue.</p><button class="button primary" type="button" data-add="sale">Add sale</button></div></div>`;
  $("dashboardContent").innerHTML = `
    <div class="kpi-grid">
      ${kpiCard("Total revenue", money(overview.revenue), `${overview.salesCount} sales recorded`, "cart")}
      ${kpiCard("Total expenses", money(overview.expenses), "Across all categories", "receipt", "amber")}
      ${kpiCard("Net position", money(overview.profit), "Revenue less expenses and COGS", "chart", "blue")}
      ${kpiCard("Inventory value", money(overview.stockValue), `${overview.lowStock} low-stock item(s)`, "box")}
    </div>
    <div class="dashboard-grid">
      <article class="panel"><div class="panel-header"><h2>Sales trend</h2><button class="text-button" type="button" data-page-link="reports">View report</button></div><div class="panel-body">${chart}</div></article>
      <article class="panel"><div class="panel-header"><h2>Recent activity</h2><button class="text-button" type="button" data-page-link="sales">View all</button></div>${recent}</article>
    </div>`;
  hydrateIcons();
}

function stockStatus(item) {
  const available = number(item.qty_in) - number(item.qty_sold);
  const threshold = number(state.settings.low_stock_threshold || 3);
  if (available <= 0) return ["out", "Out of stock"];
  if (available <= threshold) return ["low", "Low stock"];
  return ["", "Available"];
}

function renderInventory() {
  const search = ($("inventorySearch")?.value || "").toLowerCase();
  const category = $("inventoryCategory")?.value || "";
  const status = $("inventoryStatus")?.value || "";
  const categories = [...new Set(state.inventory.map((item) => item.category).filter(Boolean))].sort();
  const categorySelect = $("inventoryCategory");
  if (categorySelect) {
    categorySelect.innerHTML = `<option value="">All categories</option>${categories.map((value) => `<option ${value === category ? "selected" : ""}>${escapeHtml(value)}</option>`).join("")}`;
  }
  let items = state.inventory.filter((item) => {
    const matchesSearch = `${item.name} ${item.category} ${item.notes}`.toLowerCase().includes(search);
    const matchesCategory = !category || item.category === category;
    const stock = stockStatus(item);
    const matchesStatus = !status ||
      (status === "out" && stock[0] === "out") ||
      (status === "low" && stock[0] === "low") ||
      (status === "available" && stock[0] === "");
    return matchesSearch && matchesCategory && matchesStatus;
  });
  if (!items.length) {
    $("inventoryContent").innerHTML = `<div class="table-panel"><div class="empty-state"><div><div class="empty-icon" data-icon="box"></div><h3>${state.inventory.length ? "No matching items" : "Add your first item"}</h3><p>${state.inventory.length ? "Try a different search or filter." : "Set up products or services to begin tracking stock and sales."}</p><button class="button primary" type="button" data-add="inventory">Add item</button></div></div></div>`;
  } else {
    $("inventoryContent").innerHTML = `<div class="table-panel"><div class="table-scroll"><table>
      <thead><tr><th>Item</th><th>Category</th><th>Qty in</th><th>Sold</th><th>Available</th><th>Unit cost</th><th>Selling price</th><th>Stock value</th><th>Status</th><th></th></tr></thead>
      <tbody>${items.map((item) => {
        const available = number(item.qty_in) - number(item.qty_sold);
        const [statusClass, statusLabel] = stockStatus(item);
        return `<tr>
          <td><div class="customer-cell"><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.notes || "No notes")}</small></div></td>
          <td>${escapeHtml(item.category)}</td><td>${number(item.qty_in).toLocaleString()}</td><td>${number(item.qty_sold).toLocaleString()}</td>
          <td>${number(available).toLocaleString()}</td><td>${money(item.unit_cost)}</td><td>${money(item.sell_price)}</td>
          <td>${money(Math.max(0, available) * number(item.unit_cost))}</td>
          <td><span class="stock-status ${statusClass}">${statusLabel}</span></td>
          <td><div class="table-actions"><button class="icon-button" type="button" data-edit="inventory" data-id="${item.id}" aria-label="Edit ${escapeHtml(item.name)}" data-icon="edit"></button><button class="icon-button" type="button" data-delete="inventory" data-id="${item.id}" aria-label="Delete ${escapeHtml(item.name)}" data-icon="trash"></button></div></td>
        </tr>`;
      }).join("")}</tbody></table></div></div>`;
  }
  hydrateIcons();
}

function renderSales() {
  if (!state.sales.length) {
    $("salesContent").innerHTML = `<div class="table-panel"><div class="empty-state"><div><div class="empty-icon" data-icon="cart"></div><h3>No sales recorded</h3><p>Add a transaction to update inventory and revenue.</p><button class="button primary" type="button" data-add="sale">Add sale</button></div></div></div>`;
  } else {
    $("salesContent").innerHTML = `<div class="table-panel"><div class="table-scroll"><table>
      <thead><tr><th>Date</th><th>Customer</th><th>Item</th><th>Qty</th><th>Payment</th><th>Reference</th><th>Total</th><th></th></tr></thead>
      <tbody>${state.sales.map((sale) => `<tr>
        <td>${dateLabel(sale.created_at)}</td><td>${escapeHtml(sale.customer_name || "Walk-in")}</td><td>${escapeHtml(sale.item_name || "Unknown item")}</td>
        <td>${number(sale.qty).toLocaleString()}</td><td>${escapeHtml(sale.payment_mode)}</td><td>${escapeHtml(sale.mpesa_ref || "—")}</td>
        <td class="amount">${money(sale.total_kes)}</td>
        <td><div class="table-actions"><button class="icon-button" type="button" data-edit="sale" data-id="${sale.id}" aria-label="Edit sale" data-icon="edit"></button><button class="icon-button" type="button" data-delete="sale" data-id="${sale.id}" aria-label="Delete sale" data-icon="trash"></button></div></td>
      </tr>`).join("")}</tbody></table></div></div>`;
  }
  hydrateIcons();
}

function renderCustomers() {
  if (!state.customers.length) {
    $("customersContent").innerHTML = `<div class="table-panel"><div class="empty-state"><div><div class="empty-icon" data-icon="users"></div><h3>No customers yet</h3><p>Add customer details for easier sales tracking and follow-up.</p><button class="button primary" type="button" data-add="customer">Add customer</button></div></div></div>`;
  } else {
    $("customersContent").innerHTML = `<div class="table-panel"><div class="table-scroll"><table>
      <thead><tr><th>Name</th><th>Phone</th><th>Email</th><th>Address</th><th>Notes</th><th></th></tr></thead>
      <tbody>${state.customers.map((customer) => `<tr>
        <td><strong>${escapeHtml(customer.name)}</strong></td><td>${escapeHtml(customer.phone || "—")}</td><td>${escapeHtml(customer.email || "—")}</td>
        <td>${escapeHtml(customer.address || "—")}</td><td>${escapeHtml(customer.notes || "—")}</td>
        <td><div class="table-actions"><button class="icon-button" type="button" data-edit="customer" data-id="${customer.id}" aria-label="Edit ${escapeHtml(customer.name)}" data-icon="edit"></button><button class="icon-button" type="button" data-delete="customer" data-id="${customer.id}" aria-label="Delete ${escapeHtml(customer.name)}" data-icon="trash"></button></div></td>
      </tr>`).join("")}</tbody></table></div></div>`;
  }
  hydrateIcons();
}

function renderExpenses() {
  if (!state.expenses.length) {
    $("expensesContent").innerHTML = `<div class="table-panel"><div class="empty-state"><div><div class="empty-icon" data-icon="receipt"></div><h3>No expenses recorded</h3><p>Track operating costs to calculate a useful net position.</p><button class="button primary" type="button" data-add="expense">Add expense</button></div></div></div>`;
  } else {
    const total = state.expenses.reduce((sum, expense) => sum + number(expense.amount), 0);
    $("expensesContent").innerHTML = `<div class="table-panel"><div class="panel-header"><h2>Expense register</h2><strong>${money(total)}</strong></div><div class="table-scroll"><table>
      <thead><tr><th>Date</th><th>Description</th><th>Category</th><th>Vendor</th><th>Amount</th><th></th></tr></thead>
      <tbody>${state.expenses.map((expense) => `<tr>
        <td>${dateLabel(expense.expense_date)}</td><td><strong>${escapeHtml(expense.description)}</strong></td><td>${escapeHtml(expense.category)}</td>
        <td>${escapeHtml(expense.vendor || "—")}</td><td class="amount">${money(expense.amount)}</td>
        <td><div class="table-actions"><button class="icon-button" type="button" data-edit="expense" data-id="${expense.id}" aria-label="Edit expense" data-icon="edit"></button><button class="icon-button" type="button" data-delete="expense" data-id="${expense.id}" aria-label="Delete expense" data-icon="trash"></button></div></td>
      </tr>`).join("")}</tbody></table></div></div>`;
  }
  hydrateIcons();
}

function renderReports() {
  const overview = state.overview;
  if (!overview) return;
  const categoryTotals = state.expenses.reduce((acc, expense) => {
    acc[expense.category] = (acc[expense.category] || 0) + number(expense.amount);
    return acc;
  }, {});
  $("reportsContent").innerHTML = `
    <div class="report-grid">
      <article class="report-card"><span>Gross revenue</span><strong>${money(overview.revenue)}</strong></article>
      <article class="report-card"><span>Total expenses</span><strong>${money(overview.expenses)}</strong></article>
      <article class="report-card"><span>Net position</span><strong>${money(overview.profit)}</strong></article>
    </div>
    <div class="dashboard-grid">
      <article class="panel"><div class="panel-header"><h2>Expense breakdown</h2></div><div class="panel-body">${Object.entries(categoryTotals).length
        ? Object.entries(categoryTotals).map(([category, amount]) => `<div class="settings-summary-row"><span>${escapeHtml(category)}</span><strong>${money(amount)}</strong></div>`).join("")
        : `<p class="kpi-meta">No expenses to report.</p>`}</div></article>
      <article class="panel"><div class="panel-header"><h2>Business summary</h2></div><div class="panel-body">
        <div class="settings-summary-row"><span>Customers</span><strong>${overview.customers}</strong></div>
        <div class="settings-summary-row"><span>Sales</span><strong>${overview.salesCount}</strong></div>
        <div class="settings-summary-row"><span>Inventory value</span><strong>${money(overview.stockValue)}</strong></div>
        <div class="settings-summary-row"><span>Low-stock items</span><strong>${overview.lowStock}</strong></div>
      </div></article>
    </div>`;
}

function renderSettings() {
  const settings = state.settings;
  $("settingsContent").innerHTML = `<div class="settings-grid">
    <article class="panel"><div class="panel-header"><h2>Business details</h2></div><div class="panel-body">
      <form class="settings-form" id="settingsForm">
        <label class="form-field">Business name<input name="business_name" value="${escapeHtml(settings.business_name || "")}" required /></label>
        <label class="form-field">Owner / manager<input name="owner_name" value="${escapeHtml(settings.owner_name || "")}" /></label>
        <label class="form-field">Reporting currency<select name="currency"><option ${settings.currency === "KES" ? "selected" : ""}>KES</option><option ${settings.currency === "USD" ? "selected" : ""}>USD</option></select></label>
        <label class="form-field">USD exchange rate<input name="usd_rate" type="number" min="0" step="0.01" value="${escapeHtml(settings.usd_rate || "130")}" /></label>
        <label class="form-field full">Low-stock threshold<input name="low_stock_threshold" type="number" min="0" step="1" value="${escapeHtml(settings.low_stock_threshold || "3")}" /></label>
        <div class="form-field full"><button class="button primary" type="submit">Save settings</button></div>
      </form>
    </div></article>
    <article class="panel"><div class="panel-header"><h2>Data status</h2></div><div class="panel-body settings-summary">
      <div class="settings-summary-row"><span>Inventory records</span><strong>${state.inventory.length}</strong></div>
      <div class="settings-summary-row"><span>Customers</span><strong>${state.customers.length}</strong></div>
      <div class="settings-summary-row"><span>Sales</span><strong>${state.sales.length}</strong></div>
      <div class="settings-summary-row"><span>Expenses</span><strong>${state.expenses.length}</strong></div>
    </div></article>
  </div>`;
  $("settingsForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await api("/api/settings", { method: "PUT", body: JSON.stringify(Object.fromEntries(form)) });
      await loadAll();
      toast("Settings saved.");
    } catch (error) {
      toast(error.message, "error");
    }
  });
}

function renderAll() {
  renderDashboard();
  renderInventory();
  renderSales();
  renderCustomers();
  renderExpenses();
  renderReports();
  renderSettings();
  hydrateIcons();
}

function openModal(type, record = null) {
  if (!state.session.user) {
    $("loginModal").showModal();
    return;
  }
  state.modal = { type, record };
  const titles = {
    inventory: record ? "Edit inventory item" : "Add inventory item",
    customer: record ? "Edit customer" : "Add customer",
    sale: record ? "Edit sale" : "Add sale",
    expense: record ? "Edit expense" : "Add expense",
  };
  $("modalEyebrow").textContent = record ? "UPDATE RECORD" : "NEW RECORD";
  $("modalTitle").textContent = titles[type];
  $("modalSubmit").textContent = record ? "Save changes" : "Save record";
  const fields = modalFields(type, record);
  $("modalBody").innerHTML = fields;
  $("modalBody").className = "modal-body";
  $("crudModal").showModal();
  hydrateIcons();
}

function modalFields(type, record) {
  if (type === "inventory") {
    const item = record || {};
    return `
      <label class="form-field full">Item / product / service name<input name="name" value="${escapeHtml(item.name || "")}" required /></label>
      <label class="form-field">Category<input name="category" value="${escapeHtml(item.category || "General")}" required /></label>
      <label class="form-field">Quantity in<input name="qty_in" type="number" min="0" step="0.01" value="${escapeHtml(item.qty_in ?? 0)}" required /></label>
      <label class="form-field">Unit cost (KES)<input name="unit_cost" type="number" min="0" step="0.01" value="${escapeHtml(item.unit_cost ?? 0)}" required /></label>
      <label class="form-field">Selling price (KES)<input name="sell_price" type="number" min="0" step="0.01" value="${escapeHtml(item.sell_price ?? 0)}" required /></label>
      <label class="form-field full">Notes<textarea name="notes">${escapeHtml(item.notes || "")}</textarea></label>`;
  }
  if (type === "customer") {
    const customer = record || {};
    return `
      <label class="form-field full">Customer name<input name="name" value="${escapeHtml(customer.name || "")}" required /></label>
      <label class="form-field">Phone number<input name="phone" type="tel" value="${escapeHtml(customer.phone || "")}" /></label>
      <label class="form-field">Email<input name="email" type="email" value="${escapeHtml(customer.email || "")}" /></label>
      <label class="form-field full">Address<input name="address" value="${escapeHtml(customer.address || "")}" /></label>
      <label class="form-field full">Notes<textarea name="notes">${escapeHtml(customer.notes || "")}</textarea></label>`;
  }
  if (type === "expense") {
    const expense = record || {};
    const date = expense.expense_date || new Date().toISOString().slice(0, 10);
    return `
      <label class="form-field full">Description<input name="description" value="${escapeHtml(expense.description || "")}" required /></label>
      <label class="form-field">Category<select name="category">${["Other","Rent","Utilities","Supplies","Transport","Salaries","Marketing","Maintenance"].map((category) => `<option ${expense.category === category ? "selected" : ""}>${category}</option>`).join("")}</select></label>
      <label class="form-field">Amount (KES)<input name="amount" type="number" min="0.01" step="0.01" value="${escapeHtml(expense.amount || "")}" required /></label>
      <label class="form-field">Expense date<input name="expense_date" type="date" value="${escapeHtml(date)}" required /></label>
      <label class="form-field">Vendor<input name="vendor" value="${escapeHtml(expense.vendor || "")}" /></label>
      <label class="form-field full">Notes<textarea name="notes">${escapeHtml(expense.notes || "")}</textarea></label>`;
  }
  const sale = record || {};
  const defaultItem = number(sale.item_id || state.inventory[0]?.id);
  const itemOptions = state.inventory.map((item) => `<option value="${item.id}" ${defaultItem === item.id ? "selected" : ""}>${escapeHtml(item.name)}</option>`).join("");
  const defaultDate = String(sale.created_at || new Date().toISOString()).slice(0, 10);
  const modes = ["Cash", "M-Pesa", "Bank", "Credit"];
  return `
    <label class="form-field">Date<input name="created_at" type="date" value="${escapeHtml(defaultDate)}" required /></label>
    <label class="form-field">Item<select name="item_id" required ${itemOptions ? "" : "disabled"}><option value="">Select item</option>${itemOptions}</select></label>
    <label class="form-field">Customer<select name="customer_id"><option value="">Walk-in customer</option>${state.customers.map((customer) => `<option value="${customer.id}" ${number(sale.customer_id) === customer.id ? "selected" : ""}>${escapeHtml(customer.name)}</option>`).join("")}</select></label>
    <label class="form-field">Quantity<input name="qty" type="number" min="0.01" step="0.01" value="${escapeHtml(sale.qty || 1)}" required /></label>
    <label class="form-field">Payment mode<select name="payment_mode">${modes.map((mode) => `<option ${sale.payment_mode === mode ? "selected" : ""}>${mode}</option>`).join("")}</select></label>
    <label class="form-field">M-Pesa / reference<input name="mpesa_ref" value="${escapeHtml(sale.mpesa_ref || "")}" /></label>
    <label class="form-field">Cash (KES)<input name="cash_kes" type="number" min="0" step="0.01" value="${escapeHtml(sale.cash_kes || 0)}" /></label>
    <label class="form-field">Cash (USD)<input name="cash_usd" type="number" min="0" step="0.01" value="${escapeHtml(sale.cash_usd || 0)}" /></label>
    <label class="form-field full">Total (KES)<input name="total_kes" type="number" min="0" step="0.01" value="${escapeHtml(sale.total_kes || "")}" required /></label>`;
}

async function submitModal(event) {
  event.preventDefault();
  if (!state.modal) return;
  const form = new FormData(event.currentTarget);
  const data = Object.fromEntries(form);
  ["qty_in", "unit_cost", "sell_price", "qty", "cash_kes", "cash_usd", "total_kes", "amount"].forEach((key) => {
    if (Object.prototype.hasOwnProperty.call(data, key)) data[key] = number(data[key]);
  });
  if (state.modal.type === "sale" && data.created_at) data.created_at = `${data.created_at}T12:00:00.000Z`;
  const type = state.modal.type;
  const record = state.modal.record;
  const endpoints = {
    inventory: "/api/inventory",
    customer: "/api/customers",
    sale: "/api/sales",
    expense: "/api/expenses",
  };
  const method = record ? "PUT" : "POST";
  const path = record ? `${endpoints[type]}/${record.id}` : endpoints[type];
  try {
    await api(path, { method, body: JSON.stringify(data) });
    $("crudModal").close();
    toast(`${type === "inventory" ? "Item" : type[0].toUpperCase() + type.slice(1)} ${record ? "updated" : "saved"}.`);
    await loadAll();
  } catch (error) {
    toast(error.message, "error");
  }
}

async function deleteRecord(type, id) {
  const labels = { inventory: "inventory item", customer: "customer", sale: "sale", expense: "expense" };
  if (!confirm(`Delete this ${labels[type]}? This action cannot be undone.`)) return;
  if (!state.session.user) {
    $("loginModal").showModal();
    return;
  }
  const endpoints = { inventory: "/api/inventory", customer: "/api/customers", sale: "/api/sales", expense: "/api/expenses" };
  try {
    await api(`${endpoints[type]}/${id}`, { method: "DELETE" });
    toast(`${labels[type][0].toUpperCase() + labels[type].slice(1)} deleted.`);
    await loadAll();
  } catch (error) {
    toast(error.message, "error");
  }
}

function navigate(page) {
  document.querySelectorAll(".page").forEach((element) => element.classList.toggle("active", element.id === `page-${page}`));
  document.querySelectorAll(".nav-item[data-page]").forEach((element) => element.classList.toggle("active", element.dataset.page === page));
  $("sidebar").classList.remove("open");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function exportCsv() {
  const rows = [["Date", "Item", "Customer", "Quantity", "Payment", "Reference", "Total KES"]];
  state.sales.forEach((sale) => rows.push([sale.created_at, sale.item_name, sale.customer_name || "Walk-in", sale.qty, sale.payment_mode, sale.mpesa_ref || "", sale.total_kes]));
  const csv = rows.map((row) => row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "ledgerly-sales-report.csv";
  anchor.click();
  URL.revokeObjectURL(url);
  toast("Sales report exported.");
}

function bindEvents() {
  document.querySelectorAll(".nav-item[data-page]").forEach((button) => button.addEventListener("click", () => navigate(button.dataset.page)));
  document.querySelectorAll("[data-add]").forEach((button) => button.addEventListener("click", () => openModal(button.dataset.add)));
  $("mobileMenu").addEventListener("click", () => $("sidebar").classList.toggle("open"));
  $("modalClose").addEventListener("click", () => $("crudModal").close());
  $("modalCancel").addEventListener("click", () => $("crudModal").close());
  $("crudForm").addEventListener("submit", submitModal);
  $("loginClose").addEventListener("click", () => $("loginModal").close());
  $("accountBtn").addEventListener("click", async () => {
    if (state.session?.user) {
      if (confirm(`Sign out ${state.session.user.username}?`)) {
        await api("/api/logout", { method: "POST" });
        await loadAll();
        toast("Signed out.");
      }
    } else {
      $("loginModal").showModal();
    }
  });
  $("loginForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    $("loginError").textContent = "";
    try {
      const data = await api("/api/login", { method: "POST", body: JSON.stringify({
        username: $("loginUsername").value,
        password: $("loginPassword").value,
      }) });
      state.session = { user: data.user };
      updateAccount();
      $("loginPassword").value = "";
      $("loginModal").close();
      toast("Signed in successfully.");
    } catch (error) {
      $("loginError").textContent = error.message;
    }
  });
  $("notificationBtn").addEventListener("click", () => toast(state.overview?.lowStock ? `${state.overview.lowStock} item(s) need stock attention.` : "No new notifications."));
  $("exportReportBtn").addEventListener("click", exportCsv);
  $("printReportBtn").addEventListener("click", () => window.print());
  $("inventorySearch").addEventListener("input", renderInventory);
  $("inventoryCategory").addEventListener("change", renderInventory);
  $("inventoryStatus").addEventListener("change", renderInventory);
  $("globalSearch").addEventListener("input", (event) => {
    if (document.getElementById("page-inventory").classList.contains("active")) {
      $("inventorySearch").value = event.target.value;
      renderInventory();
    }
  });
  document.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      $("globalSearch").focus();
    }
  });
  document.addEventListener("click", (event) => {
    const add = event.target.closest("[data-add]");
    if (add) openModal(add.dataset.add);
    const pageLink = event.target.closest("[data-page-link]");
    if (pageLink) navigate(pageLink.dataset.pageLink);
    const edit = event.target.closest("[data-edit]");
    if (edit) {
      const type = edit.dataset.edit;
      const collection = type === "inventory" ? state.inventory : type === "customer" ? state.customers : type === "sale" ? state.sales : state.expenses;
      openModal(type, collection.find((record) => record.id === number(edit.dataset.id)));
    }
    const remove = event.target.closest("[data-delete]");
    if (remove) deleteRecord(remove.dataset.delete, number(remove.dataset.id));
  });
}

hydrateIcons();
bindEvents();
loadAll();
