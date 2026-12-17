//Нпс для рынка
const AUTO_KEY = "konstantinopol.auto";
const SPAWN_MS = 10 * 60000;
const TRADE_MS = 60000;
const POOR_BALANCE = 25;

const GIVEN = ["Иоанн", "Константин", "Михаил", "Феодор", "Никифор", "Василий", "Лев", "Роман",
  "Мануил", "Андроник", "Прокопий", "Никита", "Стефан", "Фотий", "Иоаким", "Елевферий",
  "Георгий", "Дмитрий", "Алексей", "Григорий", "Акакий", "Феоктист", "Захария", "Исаак",
  "Анна", "Феодора", "Ирина", "Мария", "Евдокия", "Зоя", "Пульхерия", "Евфросиния",
  "Кассия", "Антонина", "Домника", "Верина", "Анастасия", "София", "Елена", "Олимпиада"];
const FAMILY = ["Дука", "Комнин", "Ангел", "Ватац", "Ласкарис", "Палеолог", "Кантакузин",
  "Фока", "Склир", "Вриенний", "Аргир", "Куркуас", "Малеин", "Музалон", "Апокавк",
  "Синадин", "Филантропин", "Рауль", "Хониат", "Маниак", "Стратиотик", "Критопул", "Диоген"];
const ORIGINS = ["Фракии", "Халкидона", "Никеи", "Никомидии", "Фессалоники", "Крита",
  "Родоса", "Эфеса", "Амастрии", "Трапезунда"];
const ROWS = {
  food: "Зерновой ряд", luxury: "Шёлковый ряд", materials: "Сырьевой амбар",
  industry: "Ремесленные мастерские", weapons: "Оружейная палата"
};

let auto = loadAuto();
let autoDirty = false;

function loadAuto() {
  try {
    const raw = localStorage.getItem(AUTO_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (s && Array.isArray(s.npcs)) {
        if (!Array.isArray(s.chronicle)) s.chronicle = [];
        if (typeof s.lastSlot !== "number") s.lastSlot = null;
        if (typeof s.lastTick !== "number") s.lastTick = 0;
        return s;
      }
    }
  } catch (e) {}
  return { lastSlot: null, lastTick: 0, npcs: [], chronicle: [] };
}
function saveAuto() { try { localStorage.setItem(AUTO_KEY, JSON.stringify(auto)); } catch (e) {} }
function ri(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
function rf(a, b) { return a + Math.random() * (b - a); }
function r2(n) { return Math.round(n * 100) / 100; }
function pick(arr) { return arr[ri(0, arr.length - 1)]; }
function chronicle(at, text) { auto.chronicle.unshift({ at: at, text: text }); auto.chronicle = auto.chronicle.slice(0, 80); }
function personName() { return pick(GIVEN) + " " + pick(FAMILY); }
function makePowerBalance() {
  const power = ri(0, 1000);
  return { power: power, balance: Math.max(0, Math.min(100, r2(power / 10 * rf(0.7, 1.3)))) };
}
function dateIn(days) { return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10); }
function npcLotsForDb() {
  return auto.npcs.filter((n) => n.kind === "seller")
    .flatMap((s) => s.lots.map((l) => Object.assign({}, l, { ownerKey: "npc:" + s.id, kind: "npc" })));
}

function npcLotPrice(l) { return l.imperial ? imperialStateNow().price : Number(l.price) || 0; }
function imperialSellerEntry() {
  const lots = (typeof marketLots === "function" ? marketLots() : [])
    .filter((l) => l.imperial && Number(l.quantity) > 0 && daysLeft(l.expiresAt) > 0);
  if (!lots.length) return null;
  return { id: "imperial", kind: "imperial", name: lots[0].seller,
    row: "Казённый амбар у Золотого Рога", balance: 0, revenue: 0, lots: lots };
}
function imperialSpend(lot, kg) {
  const lots = typeof loadLots === "function" ? loadLots() : [];
  const t = lots.find((x) => x.id === lot.id);
  if (t) {
    t.quantity = Math.max(0, Math.round((Number(t.quantity) - kg) * 100) / 100);
    if (typeof saveLots === "function") saveLots(lots);
  }
}

function spawnPair(at) {
  const p1 = makePowerBalance(), p2 = makePowerBalance();
  const seller = {
    id: "S-" + at + "-1", kind: "seller", name: personName(),
    power: p1.power, balance: p1.balance,
    spawnAt: at, dieAt: at + ri(30, 60) * 60000, lots: [], revenue: 0
  };
  const nLots = ri(1, 3);
  for (let i = 0; i < nLots; i++) {
    const g = pick(GOODS);
    seller.lots.push({
      id: seller.id + "-L" + i, product: g.name, cat: g.cat,
      quantity: ri(30, 400), unit: "кг",
      price: r2(g.price * rf(0.7, 1.3)),
      expiresAt: dateIn(ri(4, 25)),
      supply: ri(20, 90), demand: ri(20, 90),
      seller: seller.name, sellerId: seller.id
    });
  }
  seller.row = (ROWS[seller.lots[0].cat] || "Торговый ряд") + ", место " + ri(1, 24);

  const buyer = {
    id: "B-" + at + "-2", kind: "buyer", name: personName(),
    power: p2.power, balance: p2.balance,
    spawnAt: at, dieAt: at + ri(30, 60) * 60000,
    wishlist: [], spent: 0, boughtKg: 0, origin: "из " + pick(ORIGINS)
  };
  const nW = ri(1, 3);
  const used = {};
  for (let i = 0; i < nW; i++) {
    const g = pick(GOODS);
    if (used[g.name]) continue;
    used[g.name] = 1;
    buyer.wishlist.push({ product: g.name, cat: g.cat, kg: ri(5, 80) });
  }

  auto.npcs.push(seller, buyer);
  chronicle(at, seller.name + " открыл ряд: " + seller.lots.map((l) => l.product).join(", ") + ".");
  chronicle(at, buyer.name + " (" + buyer.origin + ") вышел на торг с " + buyer.balance.toFixed(2) + " дукатами.");
  if (window.API) API.npcLots(seller.lots.map((l) => Object.assign({}, l, { ownerKey: "npc:" + seller.id, kind: "npc" })));
  autoDirty = true;
}

function reap(now) {
  const dead = auto.npcs.filter((n) => n.dieAt <= now);
  dead.forEach((n) => chronicle(now, n.name + " покинул ряды (торговал " + Math.round((now - n.spawnAt) / 60000) + " мин)."));
  if (dead.length) {
    autoDirty = true;
    const keys = dead.filter((n) => n.kind === "seller").map((n) => "npc:" + n.id);
    if (keys.length && window.API) API.npcLeave(keys);
  }
  auto.npcs = auto.npcs.filter((n) => n.dieAt > now);
}
function lotFresh(l) { return Math.max(0, Math.min(1, daysLeft(l.expiresAt) / 25)); }
function humanSellersForTrade() {
  return (window.TRADE && typeof TRADE.humanSellers === "function") ? TRADE.humanSellers() : [];
}

function trade(b, s, l, kg, now, why) {
  kg = Math.min(kg, l.quantity);
  if (kg <= 0) return;
  const unitPrice = npcLotPrice(l);
  if (unitPrice <= 0) return;
  let cost = r2(kg * unitPrice);
  if (cost > b.balance) {
    kg = Math.floor(b.balance / unitPrice);
    if (kg <= 0) return;
    cost = r2(kg * unitPrice);
  }
  l.quantity -= kg;
  b.balance = r2(b.balance - cost);
  b.spent = r2(b.spent + cost);
  b.boughtKg += kg;
  s.balance = Math.min(100, r2(s.balance + cost));
  s.revenue = r2(s.revenue + cost);
  chronicle(now, b.name + " купил у " + s.name + " " + kg + " " + (l.unit || "кг") +
    " «" + l.product + "» за " + cost.toFixed(2) + " дук. (" + why + ").");
  if (l.imperial) imperialSpend(l, kg);
  else if (l.ownerKey && window.TRADE) TRADE.commitSale(l, kg, cost, b.name);
  if (window.API && API.isOn()) {
    API.npcTrade({
        lotId: l.id, qty: kg, cost: cost,
        buyerName: b.name, sellerName: s.name, buyerKey: "npc:" + b.id
    }).catch(e => console.warn("Зеркало НПС-сделки не принято:", e.message));
  } else if (window.API) {
      console.warn("API недоступен, зеркало НПС-сделки не отправлено");
  }
  autoDirty = true;
}

function buyerAttempt(b, now) {
  const sellers = auto.npcs
    .filter((n) => n.kind === "seller" && n.dieAt > now && n.lots.some((l) => l.quantity > 0))
    .concat(humanSellersForTrade());
  const imp = imperialSellerEntry();
  if (imp) sellers.push(imp);
  if (!sellers.length) return;

  if (b.balance < POOR_BALANCE) {
    let best = null;
    sellers.forEach((s) => s.lots.forEach((l) => {
      const p = npcLotPrice(l);
      if (l.quantity > 0 && p > 0 && p <= b.balance && (!best || p < best.price)) best = { s: s, lot: l, price: p };
    }));
    if (!best) return;
    trade(b, best.s, best.lot, Math.max(1, Math.floor(b.balance / best.price)), now, "по дешёвой цене");
    return;
  }

  let best = null;
  sellers.forEach((s) => {
    let need = 0, got = 0, cost = 0, fresh = 0, types = 0;
    b.wishlist.forEach((w) => {
      need += w.kg;
      const l = s.lots.find((x) => x.product === w.product && x.quantity > 0)
        || s.lots.find((x) => x.cat === w.cat && x.quantity > 0);
      if (l) { const take = Math.min(w.kg, l.quantity); got += take; cost += take * npcLotPrice(l); fresh += lotFresh(l); types++; }
    });
    if (!need || !got || cost > b.balance) return;
    const score = 0.45 * (got / need) + 0.25 * (fresh / types) + 0.2 * (1 - cost / b.balance)
      + 0.1 * (types === b.wishlist.length ? 1 : 0);
    if (!best || score > best.score) {
      best = {
        s: s, score: score,
        plan: b.wishlist.map((w) => {
          const l = s.lots.find((x) => x.product === w.product && x.quantity > 0)
            || s.lots.find((x) => x.cat === w.cat && x.quantity > 0);
          return l ? { lot: l, kg: Math.min(w.kg, l.quantity) } : null;
        }).filter(Boolean)
      };
    }
  });

  if (!best) {
    let cheap = null;
    sellers.forEach((s) => s.lots.forEach((l) => {
      const p = npcLotPrice(l);
      if (l.quantity > 0 && p > 0 && p <= b.balance && (!cheap || p < cheap.price)) cheap = { s: s, lot: l, price: p };
    }));
    if (cheap) trade(b, cheap.s, cheap.lot, Math.max(1, Math.floor(b.balance / cheap.price)), now, "по нужде");
    return;
  }
  best.plan.forEach((p) => trade(b, best.s, p.lot, p.kg, now, "одним двором"));
}
function tradeStep(now) {
  auto.npcs.filter((n) => n.kind === "buyer" && n.dieAt > now).forEach((b) => {
    if (Math.random() < 0.7) buyerAttempt(b, now);
  });
}
function engineTick(now) {
  const slot = Math.floor(now / SPAWN_MS);
  if (auto.lastSlot === null) auto.lastSlot = slot - 1;
  if (slot - auto.lastSlot > 2) auto.lastSlot = slot - 2;
  for (let s = auto.lastSlot + 1; s <= slot; s++) spawnPair(s * SPAWN_MS);
  auto.lastSlot = slot;
  reap(now);
  if (!auto.lastTick) auto.lastTick = now;
  let steps = Math.min(60, Math.floor((now - auto.lastTick) / TRADE_MS));
  while (steps-- > 0) { auto.lastTick += TRADE_MS; tradeStep(auto.lastTick); }
  saveAuto();
  if (autoDirty) {
    autoDirty = false;
    renderAutoNow();
    window.dispatchEvent(new CustomEvent("auto-npcs-changed"));
  }
}

function renderAutoNow() {
  const box = document.querySelector("#auto-now");
  if (!box) return;
  const now = Date.now();
  box.innerHTML = "";
  const alive = auto.npcs.filter((n) => n.dieAt > now);
  if (!alive.length) {
    const p = document.createElement("p");
    p.className = "search-empty-text";
    p.textContent = "Пока тихо: следующая пара выйдет на торг в ближайший десятиминутный слот.";
    box.append(p);
    return;
  }
  alive.forEach((n) => {
    const card = document.createElement("article"); card.className = "npc-card";
    const name = document.createElement("h3"); name.className = "npc-name"; name.textContent = n.name;
    const role = document.createElement("p"); role.className = "npc-role";
    role.textContent = n.kind === "seller" ? "продавец" : "покупатель";
    const loc = document.createElement("p"); loc.className = "npc-loc";
    loc.textContent = (n.row || n.origin || "ряд не указан") + " · уйдёт через " +
      Math.max(1, Math.round((n.dieAt - now) / 60000)) + " мин";
    const extra = document.createElement("p"); extra.className = "npc-price";
    extra.textContent = n.kind === "seller"
      ? "лотов: " + n.lots.filter((l) => l.quantity > 0).length + " · выручка " + n.revenue.toFixed(2) + " дук."
      : "баланс " + n.balance.toFixed(2) + " дук. · куплено " + n.boughtKg + " кг";
    card.append(name, role, loc, extra);
    box.append(card);
  });
}
function initAuto() {
  engineTick(Date.now());
  renderAutoNow();
  setInterval(() => engineTick(Date.now()), 15000);
  window.addEventListener("db-synced", () => { if (window.API) API.npcLots(npcLotsForDb()); });
}

window.AUTO_NPCS = {
  all: () => auto.npcs,
  sellers: () => auto.npcs.filter((n) => n.kind === "seller"),
  buyers: () => auto.npcs.filter((n) => n.kind === "buyer"),
  lots: () => auto.npcs.filter((n) => n.kind === "seller").flatMap((s) => s.lots),
  chronicle: () => auto.chronicle
};
window.AUTO_DEBUG = {
  state: () => auto,
  spawn: () => {
    spawnPair(Date.now()); saveAuto(); renderAutoNow();
    window.dispatchEvent(new CustomEvent("auto-npcs-changed"));
  },
  reset: () => {
    auto = { lastSlot: null, lastTick: 0, npcs: [], chronicle: [] };
    saveAuto(); engineTick(Date.now()); renderAutoNow();
    window.dispatchEvent(new CustomEvent("auto-npcs-changed"));
  }
};
document.addEventListener("DOMContentLoaded", initAuto);