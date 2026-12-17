//Бдха
const API_BASE = "/api";
const PURCHASES_PREFIX = "konstantinopol.purchases.";
const WALLET_PREFIX = "konstantinopol.wallet.";
const ADMIN_PASS_KEY = "konstantinopol.adminPass";
let API_ON = false;

function apiOwnerKey() {
  const s = loadSession();
  return s ? s.roleKey + ":" + (s.login || s.name || "") : null;
}
function walletBalance() {
  const k = apiOwnerKey();
  if (!k) return 0;
  const raw = localStorage.getItem(WALLET_PREFIX + k);
  if (raw !== null) return Number(raw) || 0;
  return loadLedger().reduce((s, e) => s + (Number(e.sum) || 0), 0);
}
function loadPurchases() {
  const k = apiOwnerKey();
  if (!k) return [];
  try { const a = JSON.parse(localStorage.getItem(PURCHASES_PREFIX + k) || "[]"); return Array.isArray(a) ? a : []; }
  catch (e) { return []; }
}

function headerLatin1(s) { return unescape(encodeURIComponent(s)); }

function adminPassGet() {
  try { return sessionStorage.getItem(ADMIN_PASS_KEY) || ""; } catch (e) { return ""; }
}
function adminPassSet(pass) {
  try { sessionStorage.setItem(ADMIN_PASS_KEY, pass); } catch (e) {}
}
function adminPassClear() {
  try { sessionStorage.removeItem(ADMIN_PASS_KEY); } catch (e) {}
}

async function apiCall(path, opts) {
  const headers = Object.assign({ "Content-Type": "application/json" }, (opts && opts.headers) || {});
  const k = apiOwnerKey();
  if (k) headers["X-Owner-Key"] = headerLatin1(k);
  if (path.indexOf("/admin/") === 0 && path !== "/admin/login") {
    const p = adminPassGet();
    if (p) headers["X-Admin-Pass"] = headerLatin1(p);
  }
  const res = await fetch(API_BASE + path, Object.assign({}, opts, { headers: headers }));
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || ("HTTP " + res.status));
  return data;
}

function applyState(st) {
  if (!st) return;
  if (Array.isArray(st.lots)) localStorage.setItem(LOTS_KEY, JSON.stringify(st.lots));
  const k = apiOwnerKey();
  if (k) {
    if (Array.isArray(st.ledger)) localStorage.setItem(LEDGER_PREFIX + k, JSON.stringify(st.ledger));
    if (Array.isArray(st.purchases)) localStorage.setItem(PURCHASES_PREFIX + k, JSON.stringify(st.purchases));
    if (typeof st.wallet === "number") localStorage.setItem(WALLET_PREFIX + k, JSON.stringify(st.wallet));
  }
  if (Array.isArray(st.chronicle)) localStorage.setItem("konstantinopol.chronicle", JSON.stringify(st.chronicle));
  window.dispatchEvent(new CustomEvent("lots-changed"));
  window.dispatchEvent(new CustomEvent("db-synced"));
}

async function apiSync() {
  try {
    applyState(await apiCall("/state"));
    API_ON = true;
  } catch (e) {
    console.error("apiSync не смог синхронизироваться:", e);
    API_ON = false;
  }
  return API_ON;
}

async function apiBuy(lotId, qty) {
  if (!API_ON) return { error: "Сервер рынка недоступен: покупки работают только с базой данных." };
  if (!apiOwnerKey()) return { error: "Войдите на рынок, чтобы покупать." };
  try {
    applyState(await apiCall("/buy", { method: "POST", body: JSON.stringify({ lotId: lotId, qty: qty }) }));
    return { ok: true };
  } catch (e) { return { error: e.message }; }
}
function apiMirror(path, body) {
  if (!API_ON) return;
  apiCall(path, { method: "POST", body: JSON.stringify(body) })
    .catch((e) => console.warn("Зеркало " + path + " не принято сервером:", e.message));
}

window.API = {
  sync: apiSync,
  buy: apiBuy,
  isOn: () => API_ON,
  postLot: (lot) => apiMirror("/lots", lot),
  patchLot: (id, patch) => { if (API_ON) apiCall("/lots/" + id, { method: "PATCH", body: JSON.stringify(patch) }).catch(() => {}); },
  deleteLot: (id) => { if (API_ON) apiCall("/lots/" + id, { method: "DELETE" }).catch(() => {}); },
  npcLots: (lots) => apiMirror("/npc/lots", { lots: lots }),
  npcTrade: (t) => apiMirror("/npc/trade", t),
  npcLeave: (keys) => apiMirror("/npc/leave", { keys: keys })
};

async function apiRegister(acc) {
  if (!API_ON) return { error: "Сервер недоступен: регистрация временно в этом браузере." };
  try {
    return { account: await apiCall("/register", { method: "POST", body: JSON.stringify(acc) }) };
  } catch (e) { return { error: e.message }; }
}
async function apiLogin(roleKey, login, pass) {
  if (!API_ON) return { error: "Сервер недоступен: вход временно из локальных записей." };
  try {
    return { account: await apiCall("/login", { method: "POST", body: JSON.stringify({ roleKey: roleKey, login: login, pass: pass }) }) };
  } catch (e) { return { error: e.message }; }
}
async function apiImportLocalAccounts() {
  const list = typeof loadAccounts === "function" ? loadAccounts() : [];
  if (!API_ON || !list.length) return 0;
  try {
    const r = await apiCall("/accounts/import", { method: "POST", body: JSON.stringify({ accounts: list }) });
    return r.count || 0;
  } catch (e) { return 0; }
}
window.API.register = apiRegister;
window.API.login = apiLogin;
window.API.importLocalAccounts = apiImportLocalAccounts;

async function apiAdminLogin(pass) {
  if (!API_ON) return { error: "Сервер недоступен." };
  try {
    const r = await apiCall("/admin/login", { method: "POST", body: JSON.stringify({ pass: pass }) });
    adminPassSet(pass);
    return { ok: true, raw: r };
  } catch (e) { return { error: e.message }; }
}
async function apiAdminAccounts() {
  if (!API_ON) return { error: "Сервер недоступен: список участников берётся из базы." };
  try {
    return await apiCall("/admin/accounts");
  } catch (e) {
    if (/401|пароль/i.test(e.message)) adminPassClear();
    return { error: e.message };
  }
}
async function apiAdminBalance(targetKey, delta) {
  if (!API_ON) return { error: "Сервер недоступен: деньги меняются только в базе." };
  try {
    const r = await apiCall("/admin/balance", {
      method: "POST",
      body: JSON.stringify({ targetKey: targetKey, delta: delta })
    });
    return { ok: true, ownerKey: r.ownerKey, balance: r.balance };
  } catch (e) {
    if (/401|пароль/i.test(e.message)) adminPassClear();
    return { error: e.message };
  }
}
window.API.adminLogin = apiAdminLogin;
window.API.adminAccounts = apiAdminAccounts;
window.API.adminBalance = apiAdminBalance;
window.API.adminPassGet = adminPassGet;
window.API.adminPassClear = adminPassClear;

document.addEventListener("DOMContentLoaded", () => { apiSync(); });
[300, 1000, 3000, 7000].forEach((ms) => setTimeout(() => { if (!API_ON) apiSync(); }, ms));
setInterval(() => { if (!API_ON) apiSync(); }, 10000);