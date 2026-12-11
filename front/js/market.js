// Торговые ряды: фильтры, карточки товаров и купцов, летопись.
const state = {
  q: "",
  cats: new Set(CATEGORIES.map((c) => c.id)),
  priceMin: null, priceMax: null,
  qtyMin: null, qtyMax: null,
  mode: "goods"
};

function marketNpcs() {
  if (typeof NPCs !== "undefined" && Array.isArray(NPCs)) return NPCs;
  try {
    const raw = localStorage.getItem("konstantinopol.npcs");
    if (raw) { const a = JSON.parse(raw); if (Array.isArray(a)) return a; }
  } catch (e) {}
  return [];
}

function allLots() {
  const base = (typeof loadLots === "function") ? loadLots() : [];
  return base.concat(window.AUTO_NPCS ? AUTO_NPCS.lots() : []);
}

function lotPrice(lot) { return lot.imperial ? imperialStateNow().price : lot.price; }
function num(v) { const n = parseFloat(v); return Number.isFinite(n) ? n : null; }

function passLot(lot) {
  if (!state.cats.has(lot.cat)) return false;
  const p = lotPrice(lot);
  if (state.priceMin !== null && p < state.priceMin) return false;
  if (state.priceMax !== null && p > state.priceMax) return false;
  if (state.qtyMin !== null && lot.quantity < state.qtyMin) return false;
  if (state.qtyMax !== null && lot.quantity > state.qtyMax) return false;
  if (state.q && !(lot.product + " " + lot.seller).toLowerCase().includes(state.q)) return false;
  return true;
}

function factRow(label, value, extra) {
  const row = document.createElement("div");
  row.className = "good-fact";
  const l = document.createElement("span");
  l.className = "label";
  l.textContent = label;
  const v = document.createElement("span");
  v.className = "value";
  if (typeof value === "string") v.textContent = value; else v.append(value);
  if (extra) v.append(extra);
  row.append(l, v);
  return row;
}

function goodCard(lot) {
  const cat = categoryById(lot.cat) || CATEGORIES[0];
  const card = document.createElement("article");
  card.className = "good-card";
  card.style.setProperty("--cat", cat.color);

  const head = document.createElement("header");
  head.className = "good-head";
  const ic = document.createElement("span");
  ic.className = "good-icon";
  ic.innerHTML = icon(cat.id);
  const t = document.createElement("h3");
  t.textContent = lot.product;
  head.append(ic, t);

  const seller = document.createElement("p");
  seller.className = "good-seller";
  seller.textContent = lot.seller;

  const facts = document.createElement("div");
  facts.className = "good-facts";
  facts.append(factRow("Количество", lot.quantity + " " + lot.unit));
  const price = document.createElement("span");
  price.className = "good-price";
  if (lot.imperial) price.setAttribute("data-imperial-price", "");
  else price.textContent = formatDucats(lot.price);
  facts.append(factRow("Цена", price));
  facts.append(factRow("Срок", formatDate(lot.expiresAt), expiryStamp(daysLeft(lot.expiresAt))));
  card.append(head, seller, facts);

  if (lot.imperial) {
    const badge = document.createElement("span");
    badge.className = "good-badge";
    badge.textContent = "казна · реальное время";
    const timer = document.createElement("span");
    timer.className = "good-timer";
    timer.setAttribute("data-imperial-timer", "");
    card.append(badge, timer);
  }

  if (canManageLot(lot)) {
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "good-remove";
    remove.textContent = "Снять с торга";
    remove.addEventListener("click", () => {
      if (!confirm("Снять лот «" + lot.product + "» с торга?")) return;
      removeLot(lot.id);
    });
    card.append(remove);
  }
  return card;
}

function sellerCard(s) {
  const card = document.createElement("article");
  card.className = "good-card seller-card";
  card.style.setProperty("--cat", s.imperial ? "var(--gold)" : "var(--green)");

  const head = document.createElement("header");
  head.className = "good-head";
  const t = document.createElement("h3");
  t.textContent = s.name;
  head.append(t);

  const role = document.createElement("p");
  role.className = "good-seller";
  role.textContent = s.role + " · " + s.location;

  const facts = document.createElement("div");
  facts.className = "good-facts";
  facts.append(factRow("Лотов на ряду", String(s.lots.length)));

  if (s.lots.length) {
    const prices = s.lots.map(lotPrice);
    facts.append(factRow("Цены", formatDucats(Math.min.apply(null, prices)) + " — " + formatDucats(Math.max.apply(null, prices))));
    const cats = document.createElement("span");
    cats.className = "seller-cats";
    Array.from(new Set(s.lots.map((l) => l.cat))).forEach((id) => {
      const sp = document.createElement("span");
      sp.innerHTML = icon(id);
      const c = categoryById(id);
      sp.title = c ? c.name : id;
      cats.append(sp);
    });
    facts.append(factRow("Типы", cats));
  } else {
    facts.append(factRow("Товары", "пока не выставлены"));
  }

  card.append(head, role, facts);
  if (s.imperial) {
    const b = document.createElement("span");
    b.className = "good-badge";
    b.textContent = "главный НПС · неизменяем";
    card.append(b);
  }
  return card;
}

function sellersFrom(passing) {
  const map = new Map();
  const add = (name, meta) => {
    if (!map.has(name)) map.set(name, {
      name,
      role: (meta && meta.role) || "купец",
      location: (meta && meta.location) || "ряд не указан",
      imperial: !!(meta && meta.imperial),
      lots: []
    });
    return map.get(name);
  };
  add(IMPERIAL_NPC.name, IMPERIAL_NPC);
  marketNpcs().forEach((n) => add(n.name, n));
  if (window.AUTO_NPCS) AUTO_NPCS.sellers().forEach((s) => add(s.name, { role: "продавец", location: s.row }));
  passing.forEach((l) => add(l.seller, null).lots.push(l));

  let list = Array.from(map.values());
  if (state.q) list = list.filter((s) => s.name.toLowerCase().includes(state.q));
  if (state.cats.size !== CATEGORIES.length) list = list.filter((s) => s.lots.length > 0);
  return list;
}

function applyFilters() {
  const grid = document.querySelector("#market-grid");
  const empty = document.querySelector("#market-empty");
  if (!grid) return;
  const passing = allLots().filter(passLot);
  grid.innerHTML = "";
  let count = 0;
  if (state.mode === "goods") passing.forEach((l) => { grid.append(goodCard(l)); count++; });
  else sellersFrom(passing).forEach((s) => { grid.append(sellerCard(s)); count++; });
  if (empty) empty.hidden = count > 0;
  if (typeof imperialTickRender === "function") imperialTickRender();
}

function renderChronicle() {
  const ul = document.querySelector("#chronicle");
  if (!ul || !window.AUTO_NPCS) return;
  ul.innerHTML = "";
  AUTO_NPCS.chronicle().slice(0, 12).forEach((e) => {
    const li = document.createElement("li");
    const t = document.createElement("time");
    t.textContent = new Date(e.at).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
    const s = document.createElement("span");
    s.textContent = e.text;
    li.append(t, s);
    ul.append(li);
  });
}

function renderFilterCats() {
  const box = document.querySelector("#filter-cats");
  if (!box) return;
  box.innerHTML = "";
  CATEGORIES.forEach((c) => {
    const label = document.createElement("label");
    label.className = "filter-cat";
    label.style.setProperty("--cat", c.color);
    const ic = document.createElement("span");
    ic.innerHTML = icon(c.id);
    const name = document.createElement("span");
    name.textContent = c.name;
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = true;
    cb.dataset.cat = c.id;
    cb.addEventListener("change", () => {
      if (cb.checked) state.cats.add(c.id); else state.cats.delete(c.id);
      applyFilters();
    });
    label.append(ic, name, cb);
    box.append(label);
  });
}

function initMarket() {
  if (!document.querySelector("#market-grid")) return;
  renderFilterCats();

  const form = document.querySelector("#market-search");
  const input = form ? form.querySelector("input") : null;
  if (form) form.addEventListener("submit", (e) => { e.preventDefault(); state.q = input.value.trim().toLowerCase(); applyFilters(); });
  if (input) input.addEventListener("input", () => { state.q = input.value.trim().toLowerCase(); applyFilters(); });

  [["price-min", "priceMin"], ["price-max", "priceMax"], ["qty-min", "qtyMin"], ["qty-max", "qtyMax"]].forEach(([id, key]) => {
    const el = document.querySelector("#" + id);
    if (el) el.addEventListener("input", () => { state[key] = num(el.value); applyFilters(); });
  });

  const mg = document.querySelector("#mode-goods");
  const ms = document.querySelector("#mode-sellers");
  if (mg) mg.addEventListener("click", () => { state.mode = "goods"; mg.classList.add("active"); if (ms) ms.classList.remove("active"); applyFilters(); });
  if (ms) ms.addEventListener("click", () => { state.mode = "sellers"; ms.classList.add("active"); if (mg) mg.classList.remove("active"); applyFilters(); });

  const reset = document.querySelector("#filter-reset");
  if (reset) reset.addEventListener("click", () => {
    state.q = "";
    state.cats = new Set(CATEGORIES.map((c) => c.id));
    state.priceMin = state.priceMax = state.qtyMin = state.qtyMax = null;
    state.mode = "goods";
    if (input) input.value = "";
    ["price-min", "price-max", "qty-min", "qty-max"].forEach((id) => { const el = document.querySelector("#" + id); if (el) el.value = ""; });
    document.querySelectorAll("#filter-cats input").forEach((cb) => { cb.checked = true; });
    if (mg) mg.classList.add("active");
    if (ms) ms.classList.remove("active");
    applyFilters();
  });

  window.addEventListener("imperial-minute", applyFilters);
  window.addEventListener("auto-npcs-changed", () => { applyFilters(); renderChronicle(); });
  window.addEventListener("market-db-cleared", () => { applyFilters(); renderChronicle(); });
  window.addEventListener("lots-changed", applyFilters);

  renderChronicle();
  applyFilters();
}

document.addEventListener("DOMContentLoaded", initMarket);