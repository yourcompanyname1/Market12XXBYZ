// Справочники рынка.
const CATEGORIES = [
  { id: "luxury", name: "Роскошь", color: "var(--purple)", desc: "Товар для двора и богатых купцов: ткани, пряности, камни и благовония.", examples: "Шёлк · Шафран · Жемчуг · Янтарь" },
  { id: "food", name: "Продовольствие", color: "var(--green)", desc: "Ежедневный хлеб рынка: зерно, вино, рыба и соль.", examples: "Пшеница · Вино · Рыба · Соль" },
  { id: "materials", name: "Материалы и сырьё", color: "var(--blue)", desc: "То, из чего делают вещи: металлы, шерсть, кожа и лес.", examples: "Железо · Шерсть · Кожа · Древесина" },
  { id: "industry", name: "Промышленные товары", color: "var(--yellow)", desc: "Готовые изделия ремесленников: ткань, стекло, посуда, книги.", examples: "Ткань · Стекло · Посуда · Книги" },
  { id: "weapons", name: "Инструменты и оружие", color: "var(--red)", desc: "Орудия труда и защиты: от плуга до меча и доспеха.", examples: "Мечи · Копья · Доспехи · Инструменты" }
];

const GOODS = [
  { name: "Шёлк", cat: "luxury", origin: "Собственное производство и импорт", price: 120 },
  { name: "Шафран", cat: "luxury", origin: "Пряности с Востока", price: 90 },
  { name: "Пшеница", cat: "food", origin: "Фракия и Причерноморье", price: 4 },
  { name: "Вино", cat: "food", origin: "Местное и привозное греческое", price: 9 },
  { name: "Рыба", cat: "food", origin: "Свежая из Босфора", price: 6 },
  { name: "Соль", cat: "food", origin: "Соляные копи и выпарка", price: 3 },
  { name: "Железо", cat: "materials", origin: "Рудники Малой Азии", price: 14 },
  { name: "Шерсть", cat: "materials", origin: "Балканы и Анатолия", price: 8 },
  { name: "Стекло", cat: "industry", origin: "Византийские мастерские", price: 20 },
  { name: "Мечи", cat: "weapons", origin: "Оружейные ряды города", price: 45 }
];

// Меры и базовая единица для каждого товара.
const UNITS = ["штук", "кг", "мер", "пудов", "амфор", "рулонов", "ящиков", "унций", "коробов", "тонн"];
const GOOD_UNITS = {
  "Шёлк": "рулонов", "Шафран": "унций", "Пшеница": "мер", "Вино": "амфор", "Рыба": "коробов",
  "Соль": "мер", "Железо": "пудов", "Шерсть": "пудов", "Стекло": "ящиков", "Мечи": "штук"
};

function goodsByCategory(catId) { return GOODS.filter((g) => g.cat === catId); }
function goodByName(name) { return GOODS.find((g) => g.name === name); }

const WHEAT_LOT = {
  id: "W-104", product: "Пшеница", quantity: 80, unit: "мер", expiresAt: "2026-12-30",
  supply: 72, demand: 45, price: 4, pricePer: "за меру", seller: "Купец Астой · зерновой ряд, место 3"
};

// Роли и стартовые балансы.
const USERS = {
  "Эпарх": { role: "разработчик", balance: 0, seal: "D-001", row: "Скрипторий, стол 1" },
  "Легарий": { role: "администратор", balance: 0, seal: "A-002", row: "Палата мер и печатей" },
  "Астой": { role: "продавец", balance: 10, seal: "S-017", row: "Зерновой ряд, место 3" },
  "Федот": { role: "покупатель", balance: 0, seal: "B-042", row: "Гость рынка" }
};

const AUTH_MODES = {
  "Эпарх": { kind: "code" },
  "Легарий": { kind: "login" },
  "Астой": { kind: "tabs", license: true },
  "Федот": { kind: "tabs", license: false }
};

// Сессия.
const SESSION_KEY = "konstantinopol.session";

function loadSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (s && s.roleKey && USERS[s.roleKey]) return s;
  } catch (e) {}
  return null;
}

function saveSession(session) {
  try { localStorage.setItem(SESSION_KEY, JSON.stringify(session)); } catch (e) {}
}

function clearSession() {
  try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
  if (window.API) API.logout();
}

function currentProfile() {
  const s = loadSession();
  if (s) {
    const meta = USERS[s.roleKey];
    return {
      name: s.name, role: meta.role,
      balance: typeof s.balance === "number" ? s.balance : meta.balance,
      seal: meta.seal, row: meta.row, license: s.license || null, roleKey: s.roleKey
    };
  }
  return { name: "Гость", role: "не выбран", balance: 0, seal: "—", row: "—", license: null, roleKey: null };
}

// Деньги.
function formatMoney(n) { return Number(n).toLocaleString("ru-RU"); }

function ducatWord(n) {
  const abs = Math.abs(Number(n));
  if (!Number.isInteger(abs)) return "дуката";
  const d = abs % 10, h = abs % 100;
  if (d === 1 && h !== 11) return "дукат";
  if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return "дуката";
  return "дукатов";
}

function formatDucats(n) { return formatMoney(n) + " " + ducatWord(n); }

// Иконки категорий.
const PATHS = {
  luxury: '<path d="M7 3h10l4 6-9 12L3 9z"/><path d="M3 9h18"/><path d="M12 21L8.5 9l2-6"/><path d="M12 21l3.5-12-2-6"/>',
  food: '<path d="M12 21V9"/><path d="M12 9C12 6 10 4 7 4c0 3 2 5 5 5z"/><path d="M12 9c0-3 2-5 5-5 0 3-2 5-5 5z"/><path d="M12 15c0-3-2-5-5-5 0 3 2 5 5 5z"/><path d="M12 15c0-3 2-5 5-5 0 3-2 5-5 5z"/>',
  materials: '<path d="M7 8h10l4 7H3z"/><path d="M9 8l1-3h4l1 3"/><path d="M3 15v3h18v-3"/>',
  industry: '<path d="M9 3h6"/><path d="M10 3v3c-3 1-5 4-5 7 0 4 3 8 7 8s7-4 7-8c0-3-2-6-5-7V3"/><path d="M5 9H3.5"/><path d="M19 9h1.5"/>',
  weapons: '<path d="M12 3l7 3v6c0 5-3.5 8-7 9-3.5-1-7-4-7-9V6z"/><path d="M12 3v18"/>'
};

function icon(id) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (PATHS[id] || "") + '</svg>';
}

function categoryById(id) { return CATEGORIES.find((c) => c.id === id); }

// Даты.
function daysLeft(dateString) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((new Date(dateString + "T00:00:00") - today) / 86400000);
}

function formatDate(dateString) {
  return new Date(dateString + "T00:00:00").toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function isoDate(offsetDays) {
  return new Date(Date.now() + (offsetDays || 0) * 86400000).toISOString().slice(0, 10);
}

// Профиль на главной.
function renderGreeting() {
  const el = document.querySelector("#greeting");
  if (!el) return;
  const p = currentProfile();
  el.textContent = p.roleKey ? "Вы вошли как " + p.role + " — " + p.name : "Роль не выбрана";
}

function renderProfileBlock() {
  const nameEl = document.querySelector("#profile-name");
  if (!nameEl) return;
  const p = currentProfile();
  nameEl.textContent = p.name;
  document.querySelector("#profile-balance").textContent = formatMoney(p.balance);
  const unit = document.querySelector("#profile-balance-unit");
  if (unit) unit.textContent = ducatWord(p.balance);
  document.querySelector("#profile-role").textContent = p.role;
  const logout = document.querySelector("#logout-btn");
  if (logout) logout.hidden = !p.roleKey;
  document.querySelectorAll(".role").forEach((btn) => btn.classList.toggle("active", btn.dataset.name === p.roleKey));
  renderGreeting();
}

function initLogout() {
  const btn = document.querySelector("#logout-btn");
  if (!btn) return;
  btn.addEventListener("click", () => { clearSession(); renderProfileBlock(); });
}

// Окна входа и регистрации.
let authRoleKey = null;
let authMode = "register";
let authReturnFocus = null;

function authField(id, label, type) {
  return '<label class="auth-field"><span>' + label + '</span><input id="' + id + '" type="' + type + '" autocomplete="off"></label>';
}

const PHOTO_FIELD =
  '<div class="photo-field" aria-disabled="true" title="Загрузка фото появится позже">' +
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<circle cx="12" cy="8.2" r="3.6"/><path d="M4.5 20c.8-4 3.8-6 7.5-6s6.7 2 7.5 6"/></svg>' +
  '<span>Фото профиля · скоро</span></div>';

function renderAuth() {
  const body = document.querySelector("#auth-body");
  const cfg = AUTH_MODES[authRoleKey];
  let html = "";

  if (cfg.kind === "code") {
    html =
      '<form id="auth-form" class="auth-fields" novalidate>' +
      '<label class="auth-field"><input id="auth-code" type="password" aria-label="Ключ разработчика" autocomplete="off"></label>' +
      '<button type="submit" class="auth-submit">Продолжить</button></form>';
  } else {
    html += '<h2 class="auth-title">' + authRoleKey + ' · ' + USERS[authRoleKey].role + '</h2>';
    if (cfg.kind === "tabs") {
      html +=
        '<div class="auth-tabs" role="tablist">' +
        '<button type="button" data-mode="login" class="' + (authMode === "login" ? "active" : "") + '">Вход</button>' +
        '<button type="button" data-mode="register" class="' + (authMode === "register" ? "active" : "") + '">Регистрация</button></div>';
    }
    html += '<form id="auth-form" class="auth-fields" novalidate>';
    if (authMode === "register" && cfg.kind === "tabs") {
      html += authField("auth-name", "Имя", "text");
      html += authField("auth-login", "Логин", "text");
      html += authField("auth-pass", "Пароль", "password");
      if (cfg.license) html += authField("auth-license", "Номер лицензии на торговлю", "text");
      html += PHOTO_FIELD;
      html += '<button type="submit" class="auth-submit">Зарегистрироваться</button>';
    } else {
      html += authField("auth-login", "Логин", "text");
      html += authField("auth-pass", "Пароль", "password");
      html += '<button type="submit" class="auth-submit">Войти</button>';
    }
    html += '</form><p class="auth-demo">Запись хранится в этом браузере, пока свиток (БД) не подключён.</p>';
  }

  html += '<p class="search-note" id="auth-error" hidden></p>';
  body.innerHTML = html;

  body.querySelectorAll(".auth-tabs button").forEach((tab) => {
    tab.addEventListener("click", () => { authMode = tab.dataset.mode; renderAuth(); });
  });

  const form = body.querySelector("#auth-form");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    let ok = true;
    form.querySelectorAll("input").forEach((input) => {
      const empty = input.value.trim() === "";
      input.classList.toggle("invalid", empty);
      if (empty) ok = false;
    });
    if (!ok) return;

    const val = (id) => { const el = form.querySelector("#" + id); return el ? el.value.trim() : ""; };
    const errBox = body.querySelector("#auth-error");
    let session;

    if (window.API && API.online) {
      try {
        if (cfg.kind === "code") session = await API.auth("code", { Code: val("auth-code") });
        else if (authMode === "register" && cfg.kind === "tabs") {
          session = await API.auth("register", {
            RoleKey: authRoleKey, Name: val("auth-name"), Login: val("auth-login"),
            Password: val("auth-pass"), License: cfg.license ? val("auth-license") : ""
          });
        } else {
          session = await API.auth("login", { RoleKey: authRoleKey, Login: val("auth-login"), Password: val("auth-pass") });
        }
      } catch (err) {
        errBox.hidden = false;
        errBox.textContent = err.message;
        return;
      }
    } else if (cfg.kind === "code") {
      session = { roleKey: "Эпарх", name: "Эпарх", login: "eparch", license: null, balance: USERS["Эпарх"].balance };
    } else if (authMode === "register" && cfg.kind === "tabs") {
      session = {
        roleKey: authRoleKey, name: val("auth-name"), login: val("auth-login"),
        license: cfg.license ? val("auth-license") : null, balance: USERS[authRoleKey].balance
      };
    } else {
      session = { roleKey: authRoleKey, name: val("auth-login"), login: val("auth-login"), license: null, balance: USERS[authRoleKey].balance };
    }

    saveSession(session);
    closeAuth();
    renderProfileBlock();
    if (window.API && API.online) API.hydrate().then(renderProfileBlock);
  });

  const first = form.querySelector("input");
  if (first) first.focus();
}

function openAuth(roleKey, trigger) {
  authRoleKey = roleKey;
  authMode = AUTH_MODES[roleKey].kind === "tabs" ? "register" : "login";
  authReturnFocus = trigger || null;
  document.querySelector("#auth-overlay").hidden = false;
  refreshBodyLock();
  renderAuth();
}

function closeAuth() {
  document.querySelector("#auth-overlay").hidden = true;
  authRoleKey = null;
  if (authReturnFocus) authReturnFocus.focus();
  authReturnFocus = null;
  if (loadSession()) hideWelcome(true);
  refreshBodyLock();
}

function initAuth() {
  const overlay = document.querySelector("#auth-overlay");
  if (!overlay) return;
  document.querySelectorAll(".role").forEach((btn) => btn.addEventListener("click", () => openAuth(btn.dataset.name, btn)));
  document.querySelector("#auth-close").addEventListener("click", closeAuth);
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) closeAuth(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !overlay.hidden) closeAuth(); });
}

// Категории.
function renderCategories() {
  const box = document.querySelector("#categories");
  if (!box) return;
  CATEGORIES.forEach((c) => {
    const card = document.createElement("article");
    card.className = "cat";
    card.style.setProperty("--cat", c.color);
    const ic = document.createElement("span");
    ic.innerHTML = icon(c.id);
    const title = document.createElement("h3");
    title.textContent = c.name;
    const desc = document.createElement("p");
    desc.textContent = c.desc;
    const ex = document.createElement("p");
    ex.className = "examples";
    ex.textContent = c.examples;
    card.append(ic, title, desc, ex);
    box.append(card);
  });
}

// Конвейер.
function renderRibbon() {
  const track = document.querySelector("#ribbon-track");
  if (!track) return;
  GOODS.forEach((g) => {
    const cat = categoryById(g.cat);
    const seg = document.createElement("article");
    seg.className = "seg";
    seg.style.setProperty("--cat", cat.color);
    const chip = document.createElement("span");
    chip.className = "chip";
    chip.textContent = cat.name;
    const ic = document.createElement("span");
    ic.innerHTML = icon(cat.id);
    const title = document.createElement("h3");
    title.textContent = g.name;
    const origin = document.createElement("p");
    origin.textContent = g.origin;
    const price = document.createElement("span");
    price.className = "price";
    price.textContent = formatDucats(g.price);
    seg.append(chip, ic, title, origin, price);
    track.append(seg);
  });
}

function initRibbon() {
  const ribbon = document.querySelector("#ribbon");
  const win = document.querySelector("#ribbon-window");
  const track = document.querySelector("#ribbon-track");
  const prev = document.querySelector("#ribbon-prev");
  const next = document.querySelector("#ribbon-next");
  const slider = document.querySelector("#ribbon-slider");
  if (!ribbon || !win || !track || !prev || !next || !slider) return;

  let offset = 0, maxOffset = 0, step = 0;

  function measure() {
    const card = track.firstElementChild;
    if (!card) return;
    const cs = getComputedStyle(track);
    const gap = parseFloat(cs.columnGap || cs.gap) || 0;
    step = card.getBoundingClientRect().width + gap;
    maxOffset = Math.max(0, GOODS.length * step - gap - win.clientWidth);
    slider.max = Math.round(maxOffset);
    offset = Math.min(offset, maxOffset);
    move(offset, false);
  }

  function move(to, animate) {
    offset = Math.max(0, Math.min(maxOffset, to));
    track.classList.toggle("no-anim", !animate);
    track.style.transform = "translateX(" + -offset + "px)";
    slider.value = Math.round(offset);
    prev.disabled = offset <= 0.5;
    next.disabled = offset >= maxOffset - 0.5;
    slider.disabled = maxOffset === 0;
  }

  function stepBy(dir) { move((Math.round(offset / step) + dir) * step, true); }

  prev.addEventListener("click", () => stepBy(-1));
  next.addEventListener("click", () => stepBy(1));
  slider.addEventListener("input", (e) => move(Number(e.target.value), false));
  ribbon.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") { e.preventDefault(); stepBy(-1); }
    if (e.key === "ArrowRight") { e.preventDefault(); stepBy(1); }
  });
  window.addEventListener("resize", measure);
  window.addEventListener("load", measure);
  measure();
}

// Карточка лота.
function expiryStamp(days) {
  const s = document.createElement("span");
  s.className = "stamp";
  if (days <= 0) { s.classList.add("danger"); s.textContent = "просрочено"; }
  else if (days <= 3) { s.classList.add("danger"); s.textContent = "осталось " + days + " дн."; }
  else if (days <= 7) { s.classList.add("warning"); s.textContent = "осталось " + days + " дн."; }
  else { s.classList.add("ok"); s.textContent = "осталось " + days + " дн."; }
  return s;
}

function makeFact(label, value, extra) {
  const wrap = document.createElement("div");
  wrap.className = "fact";
  const l = document.createElement("span");
  l.className = "fact-label";
  l.textContent = label;
  const v = document.createElement("span");
  v.className = "fact-value";
  v.textContent = value;
  wrap.append(l, v);
  if (extra) v.append(extra);
  return wrap;
}

function makeMeter(label, value, kind) {
  const v = Math.max(1, Math.min(100, value));
  const meter = document.createElement("div");
  meter.className = "meter";
  const head = document.createElement("div");
  head.className = "meter-head";
  const name = document.createElement("span");
  name.textContent = label;
  const val = document.createElement("span");
  val.className = "meter-value";
  val.textContent = v + " / 100";
  head.append(name, val);
  const track = document.createElement("div");
  track.className = "meter-track";
  const fill = document.createElement("div");
  fill.className = "meter-fill " + kind;
  fill.style.width = v + "%";
  track.append(fill);
  meter.append(head, track);
  return meter;
}

function renderLot(lot, target) {
  const root = typeof target === "string" ? document.querySelector(target) : (target || document.querySelector("#lot-card"));
  if (!root) return;
  root.classList.add("lot");
  root.innerHTML = "";

  const head = document.createElement("header");
  head.className = "lot-head";
  const title = document.createElement("h2");
  title.textContent = lot.product;
  const id = document.createElement("span");
  id.className = "lot-id";
  id.textContent = "лот № " + lot.id;
  head.append(title, id);

  const grid = document.createElement("div");
  grid.className = "lot-grid";
  const facts = document.createElement("div");
  facts.className = "lot-facts";
  facts.append(
    makeFact("Количество", lot.quantity + " " + lot.unit),
    makeFact("Срок годности", formatDate(lot.expiresAt), expiryStamp(daysLeft(lot.expiresAt))),
    makeFact("Цена", (formatDucats(lot.price) + " " + (lot.pricePer || "")).trim()),
    makeFact("Продавец", lot.seller)
  );
  const meters = document.createElement("div");
  meters.className = "lot-meters";
  meters.append(makeMeter("Предложение", lot.supply, "supply"), makeMeter("Спрос", lot.demand, "demand"));
  grid.append(facts, meters);
  root.append(head, grid);
}

// Ручные участники.
const NPC_DB_KEY = "konstantinopol.npcs";
let NPCs = loadNPCs();

function loadNPCs() {
  try {
    const raw = localStorage.getItem(NPC_DB_KEY);
    if (raw) { const a = JSON.parse(raw); if (Array.isArray(a)) return a; }
  } catch (e) {}
  return [];
}

function saveNPCs() {
  try { localStorage.setItem(NPC_DB_KEY, JSON.stringify(NPCs)); } catch (e) {}
}

function addNPC(name, role, location) {
  const npc = {
    id: "npc-" + Date.now(),
    name: (name || "").trim(),
    role: (role || "").trim() || "Гость рынка",
    location: (location || "").trim() || "Не указано",
    imperial: false
  };
  if (!npc.name) return null;
  NPCs.push(npc);
  saveNPCs();
  if (window.API) API.createNpc(npc);
  return npc;
}

// Казённая цена: хеш текущей минуты, одинаков во всех вкладках.
const IMPERIAL_NPC = { id: "imperial-000", name: "Генерал Рябцев", role: "Императорское правительство", location: "Казённый амбар у Золотого Рога", imperial: true };
const IMPERIAL_TRADE = { product: "Пшеница", unit: "тонну", min: 0.8, max: 1.2, stepMs: 60000 };

function imperialMinuteIndex(now) { return Math.floor((now || Date.now()) / IMPERIAL_TRADE.stepMs); }

function imperialPriceAt(minute) {
  let x = (minute + 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
  x = (x ^ (x >>> 16)) >>> 0;
  const t = x / 4294967296;
  return Math.round((IMPERIAL_TRADE.min + t * (IMPERIAL_TRADE.max - IMPERIAL_TRADE.min)) * 100) / 100;
}

function imperialStateNow() {
  const m = imperialMinuteIndex(Date.now());
  const history = [];
  for (let i = 5; i >= 0; i--) history.push(imperialPriceAt(m - i));
  return { price: imperialPriceAt(m), minute: m, nextAt: (m + 1) * IMPERIAL_TRADE.stepMs, history };
}

let imperialLastMinute = null;

function imperialTickRender() {
  const s = imperialStateNow();
  const left = Math.max(0, s.nextAt - Date.now());
  const mm = Math.floor(left / 60000);
  const ss = String(Math.floor((left % 60000) / 1000)).padStart(2, "0");
  document.querySelectorAll("[data-imperial-price]").forEach((el) => { el.textContent = formatDucats(s.price); });
  document.querySelectorAll("[data-imperial-timer]").forEach((el) => { el.textContent = "новая цена через " + mm + ":" + ss; });
  document.querySelectorAll("[data-imperial-history]").forEach((el) => {
    el.innerHTML = s.history.map((p) => "<span>" + p.toFixed(2) + "</span>").join("");
  });
  if (imperialLastMinute !== null && imperialLastMinute !== s.minute) {
    window.dispatchEvent(new CustomEvent("imperial-minute", { detail: s }));
  }
  imperialLastMinute = s.minute;
}

function startImperialClock() { imperialTickRender(); setInterval(imperialTickRender, 1000); }

function buildImperialCard() {
  const box = document.querySelector("#imperial-box");
  if (!box) return;
  box.innerHTML =
    '<article class="imperial-card"><header class="imperial-head">' +
    '<span class="imperial-seal" aria-hidden="true">☧</span>' +
    '<div class="imperial-who"><h3 class="imperial-name">' + IMPERIAL_NPC.name + '</h3>' +
    '<p class="imperial-role">' + IMPERIAL_NPC.role + ' · ' + IMPERIAL_NPC.location + '</p></div>' +
    '<span class="imperial-badge">Главный НПС · неизменяем</span></header>' +
    '<div class="imperial-trade"><span class="imperial-good">' + IMPERIAL_TRADE.product + ' · казённая цена за ' + IMPERIAL_TRADE.unit + '</span>' +
    '<span class="imperial-price" data-imperial-price>—</span>' +
    '<span class="imperial-timer" data-imperial-timer>—</span>' +
    '<div class="imperial-history" data-imperial-history></div></div></article>';
  imperialTickRender();
}

// Лоты рынка.
const LOTS_KEY = "konstantinopol.lots";

const SEED_LOTS = [
  { id: "W-104", product: "Пшеница", cat: "food", quantity: 80, unit: "мер", price: 4, seller: "Астой", expiresAt: "2026-12-30", supply: 72, demand: 45 },
  { id: "W-001", product: "Пшеница казённая", cat: "food", quantity: 1000, unit: "тонн", price: null, imperial: true, seller: "Генерал Рябцев", expiresAt: "2027-01-31", supply: 90, demand: 60 },
  { id: "V-201", product: "Вино", cat: "food", quantity: 60, unit: "амфор", price: 9, seller: "Кир-Андрей", expiresAt: "2027-02-10", supply: 55, demand: 70 },
  { id: "S-110", product: "Соль", cat: "food", quantity: 200, unit: "мер", price: 3, seller: "Солевар Феодор", expiresAt: "2027-06-01", supply: 80, demand: 35 },
  { id: "L-320", product: "Шафран", cat: "luxury", quantity: 5, unit: "унций", price: 90, seller: "Кир-Андрей", expiresAt: "2027-03-15", supply: 20, demand: 65 },
  { id: "S-310", product: "Шёлк", cat: "luxury", quantity: 12, unit: "рулонов", price: 120, seller: "Мария Ткачиха", expiresAt: "2027-05-20", supply: 30, demand: 58 },
  { id: "I-410", product: "Железо", cat: "materials", quantity: 40, unit: "пудов", price: 14, seller: "Кузнец Вардан", expiresAt: "2027-09-01", supply: 66, demand: 49 },
  { id: "M-420", product: "Шерсть", cat: "materials", quantity: 70, unit: "пудов", price: 8, seller: "Пастух Георгий", expiresAt: "2027-04-02", supply: 74, demand: 41 },
  { id: "G-510", product: "Стекло", cat: "industry", quantity: 25, unit: "ящиков", price: 20, seller: "Стеклодув Никита", expiresAt: "2027-08-11", supply: 44, demand: 52 },
  { id: "M-610", product: "Мечи", cat: "weapons", quantity: 10, unit: "штук", price: 45, seller: "Оружейник Лев", expiresAt: "2027-10-05", supply: 25, demand: 77 }
];

function loadLots() {
  try {
    const raw = localStorage.getItem(LOTS_KEY);
    if (raw) { const a = JSON.parse(raw); if (Array.isArray(a)) return a; }
  } catch (e) {}
  return SEED_LOTS.slice();
}

function saveLots(lots) {
  try { localStorage.setItem(LOTS_KEY, JSON.stringify(lots)); } catch (e) {}
}

function addLot(lot) {
  const lots = loadLots();
  lot.id = lot.id || "L-" + Date.now();
  lots.push(lot);
  saveLots(lots);
  if (window.API) API.createLot(lot);
  window.dispatchEvent(new CustomEvent("lots-changed"));
  return lot;
}

// Снятие лота с торга.
function removeLot(id) {
  const lots = loadLots().filter((l) => String(l.id) !== String(id));
  saveLots(lots);
  if (window.API) API.removeLot(id);
  window.dispatchEvent(new CustomEvent("lots-changed"));
  return lots;
}

function canManageLot(lot) {
  const p = currentProfile();
  return !!p.roleKey && !lot.imperial && !lot.sellerId && lot.seller === p.name;
}

// Поиск участников.
function npcCard(npc) {
  const card = document.createElement("article");
  card.className = "npc-card" + (npc.imperial ? " npc-card--imperial" : "");
  const name = document.createElement("h3");
  name.className = "npc-name";
  name.textContent = npc.name;
  const role = document.createElement("p");
  role.className = "npc-role";
  role.textContent = npc.role;
  const loc = document.createElement("p");
  loc.className = "npc-loc";
  loc.textContent = npc.location || "ряд не указан";
  card.append(name, role, loc);
  if (npc.imperial) {
    const price = document.createElement("p");
    price.className = "npc-price";
    price.textContent = IMPERIAL_TRADE.product + " сейчас: " + formatDucats(imperialStateNow().price) + " за " + IMPERIAL_TRADE.unit;
    const badge = document.createElement("span");
    badge.className = "npc-badge";
    badge.textContent = "главный НПС · неизменяем";
    card.append(price, badge);
  }
  return card;
}

function performSearch(query) {
  const box = document.querySelector("#search-results");
  if (!box) return;
  box.innerHTML = "";
  const q = query.trim().toLowerCase();
  if (!q) return;

  const results = [];
  const seen = new Set();
  const push = (n) => {
    const k = n.name.toLowerCase();
    if (seen.has(k)) return;
    seen.add(k);
    results.push(n);
  };

  if (IMPERIAL_NPC.name.toLowerCase().includes(q)) push(IMPERIAL_NPC);
  NPCs.forEach((n) => { if (n.name.toLowerCase().includes(q)) push(n); });
  if (window.AUTO_NPCS) AUTO_NPCS.all().forEach((n) => {
    if (n.name.toLowerCase().includes(q)) push({ name: n.name, role: n.kind === "seller" ? "продавец" : "покупатель", location: n.row || n.origin, imperial: false });
  });
  loadLots().forEach((l) => {
    if (l.seller && l.seller.toLowerCase().includes(q)) push({ name: l.seller, role: "продавец", location: "торговый ряд", imperial: !!l.imperial });
  });

  if (!results.length) {
    const p = document.createElement("p");
    p.className = "search-empty-text";
    p.textContent = "По запросу «" + query.trim() + "» на рынке никого не нашли.";
    box.append(p);
    return;
  }
  results.forEach((n) => box.append(npcCard(n)));
}

function initSearch() {
  const form = document.querySelector("#market-search");
  const box = document.querySelector("#search-results");
  if (!form || !box) return;
  const input = form.querySelector("input");
  form.addEventListener("submit", (e) => { e.preventDefault(); performSearch(input ? input.value : ""); });
  if (input) input.addEventListener("input", () => performSearch(input.value));
}

// Кнопки управления базой.
function initAdminControls() {
  const addBtn = document.querySelector("#add-npc-btn");
  if (addBtn) addBtn.addEventListener("click", () => {
    const name = prompt("Имя нового участника рынка:");
    if (!name || !name.trim()) return;
    const role = prompt("Роль (купец, меняла, стражник…):");
    const loc = prompt("Место на рынке:");
    const npc = addNPC(name, role, loc);
    if (!npc) return;
    const input = document.querySelector("#market-search input");
    if (input) { input.value = npc.name; performSearch(npc.name); }
  });

  const clearBtn = document.querySelector("#clear-db-btn");
  if (clearBtn) clearBtn.addEventListener("click", async () => {
    if (!confirm("Очистить базу рынка? Пропадут добавленные НПС, ваши лоты и свитки.")) return;
    await clearMarketDB(false);
  });
}

async function clearMarketDB(dropSession) {
  try {
    localStorage.removeItem(NPC_DB_KEY);
    localStorage.removeItem(LOTS_KEY);
    clearAllLedgers();
    if (dropSession) localStorage.removeItem(SESSION_KEY);
  } catch (e) {}
  if (window.API && API.online) {
    try { await API.clearDb(); } catch (e) { console.warn("база не очищена:", e.message); }
  }
  NPCs = loadNPCs();
  const input = document.querySelector("#market-search input");
  if (input) input.value = "";
  const box = document.querySelector("#search-results");
  if (box) box.innerHTML = "";
  imperialTickRender();
  if (dropSession) renderProfileBlock();
  window.dispatchEvent(new CustomEvent("market-db-cleared"));
}

// Приветственное окно.
const WELCOME_KEY = "konstantinopol.welcome";
const ROLE_COLORS = { "Эпарх": "role-purple", "Легарий": "role-blue", "Астой": "role-yellow", "Федот": "role-green" };

function refreshBodyLock() {
  const auth = document.querySelector("#auth-overlay");
  const welcome = document.querySelector("#welcome-overlay");
  const list = document.querySelector("#list-overlay");
  const locked = (auth && !auth.hidden) || (welcome && !welcome.hidden) || (list && !list.hidden);
  document.body.style.overflow = locked ? "hidden" : "";
}

function hideWelcome(remember) {
  const ov = document.querySelector("#welcome-overlay");
  if (!ov) return;
  ov.hidden = true;
  if (remember) { try { sessionStorage.setItem(WELCOME_KEY, "guest"); } catch (e) {} }
  refreshBodyLock();
}

function openWelcome() {
  const ov = document.querySelector("#welcome-overlay");
  if (!ov) return;
  ov.hidden = false;
  refreshBodyLock();
  const guest = document.querySelector("#welcome-guest");
  if (guest) guest.focus();
}

function renderWelcomeRoles() {
  const box = document.querySelector("#welcome-roles");
  if (!box) return;
  box.innerHTML = "";
  Object.keys(USERS).forEach((key) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "role " + (ROLE_COLORS[key] || "role-purple");
    btn.dataset.name = key;
    btn.append(document.createTextNode(key));
    const small = document.createElement("small");
    small.textContent = USERS[key].role;
    btn.append(small);
    btn.addEventListener("click", () => openAuth(key, null));
    box.append(btn);
  });
}

function initWelcome() {
  const ov = document.querySelector("#welcome-overlay");
  if (!ov) return;
  renderWelcomeRoles();
  const guest = document.querySelector("#welcome-guest");
  if (guest) guest.addEventListener("click", () => hideWelcome(true));
  ov.addEventListener("mousedown", (e) => { if (e.target === ov) hideWelcome(true); });
  document.addEventListener("keydown", (e) => {
    const auth = document.querySelector("#auth-overlay");
    if (e.key === "Escape" && !ov.hidden && (!auth || auth.hidden)) hideWelcome(true);
  });
  let seen = false;
  try { seen = !!sessionStorage.getItem(WELCOME_KEY); } catch (e) {}
  if (!loadSession() && !seen) openWelcome();
}

// Персональный свиток.
const LEDGER_PREFIX = "konstantinopol.ledger.";

function ledgerKey() {
  const s = loadSession();
  if (!s) return null;
  return LEDGER_PREFIX + s.roleKey + ":" + (s.login || s.name || "");
}

function loadLedger() {
  const key = ledgerKey();
  if (!key) return [];
  try {
    const raw = localStorage.getItem(key);
    if (raw) { const arr = JSON.parse(raw); if (Array.isArray(arr)) return arr; }
  } catch (e) {}
  return [];
}

function saveLedger(entries) {
  const key = ledgerKey();
  if (!key) return;
  try { localStorage.setItem(key, JSON.stringify(entries)); } catch (e) {}
  if (window.API) API.putLedger(entries);
}

function addLedgerEntry(text, sum) {
  const entries = loadLedger();
  entries.unshift({ date: new Date().toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric" }), text, sum });
  saveLedger(entries);
  return entries;
}

function clearAllLedgers() {
  try {
    Object.keys(localStorage).forEach((k) => { if (k.indexOf(LEDGER_PREFIX) === 0) localStorage.removeItem(k); });
  } catch (e) {}
}

// Запуск.
document.addEventListener("DOMContentLoaded", async () => {
  if (window.API) {
    await API.init();
    if (API.online) { await API.hydrate(); NPCs = loadNPCs(); }
  }
  initAuth();
  initWelcome();
  initLogout();
  renderProfileBlock();
  renderCategories();
  renderRibbon();
  initRibbon();
  renderLot(WHEAT_LOT, "#lot-card");
  buildImperialCard();
  startImperialClock();
  initSearch();
  initAdminControls();
});