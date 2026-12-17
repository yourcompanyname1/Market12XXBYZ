//Торговля продавца
function tradeOwnerKey() {
  const s = loadSession();
  return s ? s.roleKey + ":" + (s.login || s.name || "") : null;
}
function tradeIsSeller() {
  const s = typeof loadSession === "function" ? loadSession() : null;
  return !!(s && USERS[s.roleKey] && USERS[s.roleKey].role === "продавец");
}
function tradeAllLots() { return typeof loadLots === "function" ? loadLots() : []; }
function tradeSaveLots(lots) { if (typeof saveLots === "function") saveLots(lots); }
function tradeMyLots() {
  const key = tradeOwnerKey();
  if (!key) return [];
  return tradeAllLots().filter((l) => l.ownerKey === key);
}
function tradeDispatch() { window.dispatchEvent(new CustomEvent("lots-changed")); }
function tradeLedgerAdd(ownerKey, text, sum) {
  if (!ownerKey) return;
  if (window.API && API.isOn()) return;   // сервер сам напишет свиток, sync его подтянет
  try {
    const key = LEDGER_PREFIX + ownerKey;
    const raw = localStorage.getItem(key);
    const entries = raw ? JSON.parse(raw) : [];
    const list = Array.isArray(entries) ? entries : [];
    list.unshift({
      date: new Date().toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric" }),
      text: text, sum: sum
    });
    localStorage.setItem(key, JSON.stringify(list));
  } catch (e) {}
}
function goodByName(name) { return GOODS.find((g) => g.name === name) || null; }
function tradeUnitFor(name) { return GOOD_UNITS[name] || "кг"; }

function tradeCreateLot(data) {
  if (!tradeIsSeller()) return { error: "Выставлять товары может только продавец." };
  const s = loadSession();
  const product = String(data.product || "").trim();
  const cat = String(data.cat || "").trim();
  const unit = String(data.unit || "кг").trim();
  const quantity = Number(data.quantity);
  const price = Number(data.price);
  const expiresAt = String(data.expiresAt || "").trim();

  if (!product) return { error: "Укажите название товара." };
  if (!categoryById(cat)) return { error: "Выберите правильный тип товара." };
  if (!Number.isFinite(quantity) || quantity <= 0) return { error: "Количество должно быть больше нуля." };
  if (!Number.isFinite(price) || price <= 0) return { error: "Цена должна быть больше нуля." };
  if (!expiresAt || daysLeft(expiresAt) <= 0) return { error: "Срок годности должен быть в будущем." };

  const lot = {
    id: "H-" + Date.now(),
    product: product, cat: cat,
    quantity: Math.round(quantity * 100) / 100,
    unit: unit,
    price: Math.round(price * 100) / 100,
    pricePer: "за " + unit,
    expiresAt: expiresAt,
    supply: 60, demand: 40,
    seller: s.name,
    ownerKey: tradeOwnerKey(),
    human: true,
    createdAt: Date.now()
  };
  const lots = tradeAllLots();
  lots.push(lot);
  tradeSaveLots(lots);
  if (window.API) API.postLot(lot);
  tradeLedgerAdd(lot.ownerKey, "Выставлен лот «" + lot.product + "» (" + lot.quantity + " " + lot.unit + ")", 0);
  tradeDispatch();
  return { lot: lot };
}
function tradeUpdateLot(id, patch) {
  const key = tradeOwnerKey();
  if (!key) return { error: "Нужно войти как продавец." };
  const lots = tradeAllLots();
  const lot = lots.find((l) => l.id === id && l.ownerKey === key);
  if (!lot) return { error: "Лот не найден или не принадлежит вам." };

  if (patch.price !== undefined) {
    const p = Number(patch.price);
    if (!Number.isFinite(p) || p <= 0) return { error: "Цена должна быть больше нуля." };
    lot.price = Math.round(p * 100) / 100;
  }
  if (patch.quantity !== undefined) {
    const q = Number(patch.quantity);
    if (!Number.isFinite(q) || q < 0) return { error: "Количество не может быть отрицательным." };
    lot.quantity = Math.round(q * 100) / 100;
  }
  if (patch.expiresAt !== undefined) {
    if (!patch.expiresAt || daysLeft(patch.expiresAt) <= 0) return { error: "Срок годности должен быть в будущем." };
    lot.expiresAt = patch.expiresAt;
  }
  tradeSaveLots(lots);
  if (window.API) API.patchLot(id, { price: lot.price, quantity: lot.quantity, expiresAt: lot.expiresAt });
  tradeDispatch();
  return { lot: lot };
}
function tradeRemoveLot(id) {
  const key = tradeOwnerKey();
  if (!key) return { error: "Нужно войти как продавец." };
  const lots = tradeAllLots();
  const lot = lots.find((l) => l.id === id && l.ownerKey === key);
  if (!lot) return { error: "Лот не найден или не принадлежит вам." };
  tradeSaveLots(lots.filter((l) => l.id !== id));
  if (window.API) API.deleteLot(id);
  tradeLedgerAdd(key, "Снят с торга лот «" + lot.product + "» (остаток " + lot.quantity + " " + lot.unit + ")", 0);
  tradeDispatch();
  return { ok: true };
}
function tradeCommitSale(lot, amount, cost, buyerName) {
  if (!lot || !lot.ownerKey) return;
  const lots = tradeAllLots();
  const target = lots.find((l) => l.id === lot.id);
  if (target) {
    target.quantity = Math.max(0, Math.round((Number(target.quantity) - amount) * 100) / 100);
    tradeSaveLots(lots);
  }
  tradeLedgerAdd(lot.ownerKey, "Продажа «" + lot.product + "»: " + amount + " " + (lot.unit || "кг") + " покупателю " + buyerName, cost);
  tradeDispatch();
}
function tradeHumanSellers() {
  const map = new Map();
  tradeAllLots().forEach((l) => {
    if (!l.ownerKey || !l.human) return;
    if (Number(l.quantity) <= 0) return;
    if (daysLeft(l.expiresAt) <= 0) return;
    if (!map.has(l.ownerKey)) {
      map.set(l.ownerKey, { id: l.ownerKey, kind: "human", name: l.seller, row: "ряд продавца", balance: 0, revenue: 0, lots: [] });
    }
    map.get(l.ownerKey).lots.push(l);
  });
  return Array.from(map.values());
}

function tradeInitForm() {
  const form = document.querySelector("#lot-form");
  if (!form || form.dataset.bound) return;
  form.dataset.bound = "1";

  const product = form.querySelector("#lot-product");
  const catOut = form.querySelector("#lot-cat-view");
  const unitOut = form.querySelector("#lot-unit-view");
  const price = form.querySelector("#lot-price");
  const expires = form.querySelector("#lot-expires");
  const error = form.querySelector("#lot-form-error");

  if (product && product.tagName === "SELECT" && !product.options.length) {
    CATEGORIES.forEach((c) => {
      const group = document.createElement("optgroup");
      group.label = c.name;
      GOODS.filter((g) => g.cat === c.id).forEach((g) => {
        const o = document.createElement("option");
        o.value = g.name; o.textContent = g.name;
        group.append(o);
      });
      if (group.children.length) product.append(group);
    });
  }

  const sync = () => {
    const g = goodByName(product ? product.value : "");
    const c = g ? categoryById(g.cat) : null;
    if (catOut) catOut.textContent = c ? c.name : "—";
    if (unitOut) unitOut.textContent = g ? tradeUnitFor(g.name) : "—";
    if (price && g && !price.dataset.touched) price.value = g.price;
  };
  if (product) product.addEventListener("change", sync);
  if (price) price.addEventListener("input", () => { price.dataset.touched = "1"; });
  if (expires && !expires.value) expires.value = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
  sync();

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const g = goodByName(product ? product.value : "");
    if (!g) { if (error) { error.hidden = false; error.textContent = "Выберите товар из списка."; } return; }
    const qtyEl = form.querySelector("#lot-qty");
    const result = tradeCreateLot({
      product: g.name, cat: g.cat, unit: tradeUnitFor(g.name),
      quantity: qtyEl ? qtyEl.value : "",
      price: price ? price.value : "",
      expiresAt: expires ? expires.value : ""
    });
    if (result.error) { if (error) { error.hidden = false; error.textContent = result.error; } return; }
    if (error) error.hidden = true;
    form.reset();
    if (price) price.removeAttribute("data-touched");
    if (expires) expires.value = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
    sync();
    tradeRenderProfile();
  });
}

function tradeRenderProfile() {
  const panel = document.querySelector("#seller-panel");
  if (panel) panel.hidden = !tradeIsSeller();          // первым делом
  try { tradeInitForm(); } catch (e) { console.error("Форма лота:", e); }

  const box = document.querySelector("#p-lots");
  const note = document.querySelector("#p-lots-note");
  if (!box) return;
  box.innerHTML = "";
  if (!tradeIsSeller()) {
    if (note) { note.hidden = false; note.textContent = "Лоты может выставлять только продавец."; }
    return;
  }
  const mine = tradeMyLots();
  if (!mine.length) {
    if (note) { note.hidden = false; note.textContent = "Лотов нет: выберите товар в форме выше и выставьте первый лот."; }
    return;
  }
  if (note) note.hidden = true;

  mine.forEach((lot) => {
    const card = document.createElement("article");
    card.className = "lot lot--corner my-lot";
    const head = document.createElement("header"); head.className = "lot-head";
    const title = document.createElement("h2"); title.textContent = lot.product;
    const id = document.createElement("span"); id.className = "lot-id"; id.textContent = "лот № " + lot.id;
    head.append(title, id);

    const facts = document.createElement("div"); facts.className = "lot-facts";
    facts.append(
      makeFact("Остаток", lot.quantity + " " + lot.unit),
      makeFact("Цена", formatDucats(lot.price) + " за " + lot.unit),
      makeFact("Срок годности", formatDate(lot.expiresAt), expiryStamp(daysLeft(lot.expiresAt))),
      makeFact("Продавец", lot.seller)
    );

    const tools = document.createElement("div"); tools.className = "lot-tools";
    const price = document.createElement("input");
    price.type = "number"; price.min = "0.01"; price.step = "0.01"; price.value = lot.price;
    price.setAttribute("aria-label", "Новая цена");
    const qty = document.createElement("input");
    qty.type = "number"; qty.min = "0"; qty.step = "1"; qty.value = lot.quantity;
    qty.setAttribute("aria-label", "Новое количество");
    const save = document.createElement("button");
    save.type = "button"; save.className = "admin-btn"; save.textContent = "Сохранить";
    const remove = document.createElement("button");
    remove.type = "button"; remove.className = "admin-btn admin-btn--danger"; remove.textContent = "Снять с торга";

    save.addEventListener("click", () => {
      const r = tradeUpdateLot(lot.id, { price: price.value, quantity: qty.value });
      if (r.error) alert(r.error);
    });
    remove.addEventListener("click", () => {
      if (!confirm("Снять лот «" + lot.product + "» с торга?")) return;
      tradeRemoveLot(lot.id);
    });

    tools.append(price, qty, save, remove);
    card.append(head, facts, tools);
    box.append(card);
  });
}

function initTrade() {
  tradeRenderProfile();
  window.addEventListener("lots-changed", () => {
    if (typeof fillProfile === "function") fillProfile();
    else tradeRenderProfile();
  });
}

window.TRADE = {
  isSeller: tradeIsSeller,
  ownerKey: tradeOwnerKey,
  myLots: tradeMyLots,
  createLot: tradeCreateLot,
  updateLot: tradeUpdateLot,
  removeLot: tradeRemoveLot,
  commitSale: tradeCommitSale,
  humanSellers: tradeHumanSellers,
  renderProfile: tradeRenderProfile
};
document.addEventListener("DOMContentLoaded", initTrade);