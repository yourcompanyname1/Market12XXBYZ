// ================= ДАННЫЕ =================
const CATEGORIES = [
  { id: "luxury", name: "Роскошь", color: "var(--purple)",
    desc: "Товар для двора и богатых купцов: ткани, пряности, камни и благовония.",
    examples: "Шёлк · Шафран · Жемчуг · Янтарь" },
  { id: "food", name: "Продовольствие", color: "var(--green)",
    desc: "Ежедневный хлеб рынка: зерно, вино, рыба и соль.",
    examples: "Пшеница · Вино · Рыба · Соль" },
  { id: "materials", name: "Материалы и сырьё", color: "var(--blue)",
    desc: "То, из чего делают вещи: металлы, шерсть, кожа и лес.",
    examples: "Железо · Шерсть · Кожа · Древесина" },
  { id: "industry", name: "Промышленные товары", color: "var(--yellow)",
    desc: "Готовые изделия ремесленников: ткань, стекло, посуда, книги.",
    examples: "Ткань · Стекло · Посуда · Книги" },
  { id: "weapons", name: "Инструменты и оружие", color: "var(--red)",
    desc: "Орудия труда и защиты: от плуга до меча и доспеха.",
    examples: "Мечи · Копья · Доспехи · Инструменты" }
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

const GOOD_UNITS = {
  "Шёлк": "рулонов", "Шафран": "унций", "Пшеница": "кг", "Вино": "амфор", "Рыба": "кг",
  "Соль": "кг", "Железо": "пудов", "Шерсть": "пудов", "Стекло": "ящиков", "Мечи": "штук"
};

const USERS = {
  "Эпарх": { role: "разработчик", balance: 0, seal: "D-001", row: "Скрипторий, стол 1" },
  "Легарий": { role: "администратор", balance: 0, seal: "A-002", row: "Палата мер и печатей" },
  "Астой": { role: "продавец", balance: 0, seal: "S-017", row: "Зерновой ряд, место 3" },
  "Федот": { role: "покупатель", balance: 0, seal: "B-042", row: "Гость рынка" }
};

const AUTH_MODES = {
  "Эпарх": { kind: "code" },
  "Легарий": { kind: "login" },
  "Астой": { kind: "tabs", license: true },
  "Федот": { kind: "tabs", license: false }
};

// ================= СЕССИЯ И АККАУНТЫ =================
const SESSION_KEY = "konstantinopol.session";
const ACCOUNTS_KEY = "konstantinopol.accounts"; // только офлайн-фолбэк

function loadSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (s && s.roleKey && USERS[s.roleKey]) return s;
  } catch (e) { /* повреждено — входа нет */ }
  return null;
}
function saveSession(s) { try { localStorage.setItem(SESSION_KEY, JSON.stringify(s)); } catch (e) {} window.dispatchEvent(new CustomEvent("session-changed")); }
function clearSession() { try { localStorage.removeItem(SESSION_KEY); } catch (e) {} window.dispatchEvent(new CustomEvent("session-changed")); }

const EPARCH_PASSWORD = "ГенералЛарпа67КорольСваги";
function isAdmin() {
	const s = loadSession();
	return !!(s && (s.roleKey === "Эпарх" || s.roleKey === "Легарий"));
}
window.isAdmin = isAdmin;
function loadAccounts() {
  try { const a = JSON.parse(localStorage.getItem(ACCOUNTS_KEY) || "[]"); return Array.isArray(a) ? a : []; }
  catch (e) { return []; }
}
function saveAccounts(a) { try { localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(a)); } catch (e) {} }
function findAccount(roleKey, login) {
  return loadAccounts().find((a) => a.roleKey === roleKey && a.login === login) || null;
}

function currentProfile() {
  const s = loadSession();
  if (s) {
    const meta = USERS[s.roleKey];
    const balance = typeof walletBalance === "function"
      ? walletBalance()
      : loadLedger().reduce((sum, e) => sum + (Number(e.sum) || 0), 0);
    return { name: s.name, role: meta.role, balance: balance, seal: meta.seal,
      row: meta.row, license: s.license || null, roleKey: s.roleKey };
  }
  return { name: "Гость", role: "не выбран", balance: 0, seal: "—", row: "—", license: null, roleKey: null };
}

// ================= ДЕНЬГИ =================
function formatMoney(n) { return Number(n || 0).toLocaleString("ru-RU"); }
function ducatWord(n) {
  const abs = Math.abs(Number(n));
  if (!Number.isInteger(abs)) return "дуката";
  const d = abs % 10, h = abs % 100;
  if (d === 1 && h !== 11) return "дукат";
  if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return "дуката";
  return "дукатов";
}
function formatDucats(n) { return formatMoney(n) + " " + ducatWord(n); }

// ================= ИКОНКИ =================
const PATHS = {
  luxury: '<path d="M7 3h10l4 6-9 12L3 9z"/><path d="M3 9h18"/><path d="M12 21L8.5 9l2-6"/><path d="M12 21l3.5-12-2-6"/>',
  food: '<path d="M12 21V9"/><path d="M12 9C12 6 10 4 7 4c0 3 2 5 5 5z"/><path d="M12 9c0-3 2-5 5-5 0 3-2 5-5 5z"/><path d="M12 15c0-3-2-5-5-5 0 3 2 5 5 5z"/><path d="M12 15c0-3 2-5 5-5 0 3-2 5-5 5z"/>',
  materials: '<path d="M7 8h10l4 7H3z"/><path d="M9 8l1-3h4l1 3"/><path d="M3 15v3h18v-3"/>',
  industry: '<path d="M9 3h6"/><path d="M10 3v3c-3 1-5 4-5 7 0 4 3 8 7 8s7-4 7-8c0-3-2-6-5-7V3"/><path d="M5 9H3.5"/><path d="M19 9h1.5"/>',
  weapons: '<path d="M12 3l7 3v6c0 5-3.5 8-7 9-3.5-1-7-4-7-9V6z"/><path d="M12 3v18"/>'
};
function icon(id) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (PATHS[id] || "") + '</svg>';
}
function categoryById(id) { return CATEGORIES.find((c) => c.id === id); }

// ================= ДАТЫ =================
function daysLeft(dateString) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const exp = new Date(dateString + "T00:00:00");
  return Math.round((exp - today) / 86400000);
}
function formatDate(dateString) {
  return new Date(dateString + "T00:00:00")
    .toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric" });
}

// ================= ПРОФИЛЬ НА ГЛАВНОЙ =================
function renderGreeting() {
  const g = document.querySelector("#greeting");
  if (!g) return;
  const p = currentProfile();
  g.textContent = p.roleKey ? "Вы вошли как " + p.role + " — " + p.name : "Роль не выбрана";
}
function renderProfileBlock() {
  const nameEl = document.querySelector("#profile-name");
  if (!nameEl) return;
  const p = currentProfile();
  nameEl.textContent = p.name;
  const bal = document.querySelector("#profile-balance");
  if (bal) bal.textContent = formatMoney(p.balance);
  const role = document.querySelector("#profile-role");
  if (role) role.textContent = p.role;
  const logout = document.querySelector("#logout-btn");
  if (logout) logout.hidden = !p.roleKey;
  document.querySelectorAll(".role").forEach((b) => b.classList.toggle("active", b.dataset.name === p.roleKey));
  renderGreeting();
}
function initLogout() {
  const btn = document.querySelector("#logout-btn");
  if (!btn) return;
  btn.addEventListener("click", () => { clearSession(); renderProfileBlock(); });
}

// ================= ОКНА ВХОДА / РЕГИСТРАЦИИ =================
let authRoleKey = null;
let authMode = "register";
let authReturnFocus = null;

function authField(id, label, type) {
  return '<label class="auth-field"><span>' + label + '</span>' +
    '<input id="' + id + '" type="' + type + '" autocomplete="off"></label>';
}
const PHOTO_FIELD =
  '<div class="photo-field" aria-disabled="true" title="Загрузка фото появится позже">' +
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" ' +
  'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<circle cx="12" cy="8.2" r="3.6"/><path d="M4.5 20c.8-4 3.8-6 7.5-6s6.7 2 7.5 6"/></svg>' +
  '<span>Фото профиля · скоро</span></div>';

function renderAuth() {
  const body = document.querySelector("#auth-body");
  if (!body || !authRoleKey || !USERS[authRoleKey] || !AUTH_MODES[authRoleKey]) return;
  const cfg = AUTH_MODES[authRoleKey];
  const roleLabel = USERS[authRoleKey].role;
  let html = "";

  if (cfg.kind === "code") {
    html = '<form id="auth-form" class="auth-fields" novalidate>' +
      '<label class="auth-field"><span>Пароль администратора</span>' +
      '<input id="auth-code" type="password" aria-label="Пароль администратора" autocomplete="off"></label>' +
      '<button type="submit" class="auth-submit">Продолжить</button>' +
      '<p class="auth-error" id="auth-error" hidden></p></form>';
  } else {
    html += '<h2 class="auth-title">' + authRoleKey + ' · ' + roleLabel + '</h2>';
    if (cfg.kind === "tabs") {
      html += '<div class="auth-tabs" role="tablist">' +
        '<button type="button" data-mode="login" class="' + (authMode === "login" ? "active" : "") + '">Вход</button>' +
        '<button type="button" data-mode="register" class="' + (authMode === "register" ? "active" : "") + '">Регистрация</button>' +
        '</div>';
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
    html += '<p class="auth-error" id="auth-error" hidden></p></form>';
  }
  body.innerHTML = html;

  body.querySelectorAll(".auth-tabs button").forEach((tab) => {
    tab.addEventListener("click", () => { authMode = tab.dataset.mode; renderAuth(); });
  });

  const form = body.querySelector("#auth-form");
  const val = (id) => { const el = form.querySelector("#" + id); return el ? el.value.trim() : ""; };
  const fail = (msg, ids) => {
    const err = body.querySelector("#auth-error");
    if (err) { err.hidden = false; err.textContent = msg; }
    (ids || []).forEach((id) => { const el = form.querySelector("#" + id); if (el) el.classList.add("invalid"); });
  };

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    let ok = true;
    form.querySelectorAll("input").forEach((input) => {
      const empty = input.value.trim() === "";
      input.classList.toggle("invalid", empty);
      if (empty) ok = false;
    });
    if (!ok) return;

    const submitBtn = form.querySelector(".auth-submit");
    if (submitBtn) submitBtn.disabled = true;

    let session = null;
    try {
      if (cfg.kind === "code") {
        const pass = val("auth-code");
        if (window.API && API.isOn() && typeof API.adminLogin === "function") {
          const r = await API.adminLogin(pass);
          if (r.error) { fail(r.error, ["auth-code"]); return; }
          session = { roleKey: r.account.roleKey, name: r.account.name, login: r.account.login, license: null };
        } else {
          if (pass !== window.EPARCH_PASSWORD) { fail("Неверный пароль администратора.", ["auth-code"]); return; }
          session = { roleKey: "Эпарх", name: "Эпарх", login: "eparch", license: null };
        }

      } else if (authMode === "register" && cfg.kind === "tabs") {
        const payload = {
          roleKey: authRoleKey, name: val("auth-name"), login: val("auth-login"),
          pass: val("auth-pass"), license: cfg.license ? val("auth-license") : null
        };
        if (window.API && API.isOn()) {
          const r = await API.register(payload);
          if (r.error) { fail(r.error, ["auth-login"]); return; }
          session = { roleKey: r.account.roleKey, name: r.account.name,
            login: r.account.login, license: r.account.license || null };
        } else {
          if (typeof findAccount === "function" && findAccount(authRoleKey, payload.login)) {
            fail("Сервер недоступен, а такой логин уже занят локально.", ["auth-login"]);
            return;
          }
          if (typeof loadAccounts === "function") {
            const all = loadAccounts(); all.push(payload); saveAccounts(all);
          }
          session = { roleKey: payload.roleKey, name: payload.name,
            login: payload.login, license: payload.license };
        }

      } else if (cfg.kind === "tabs") {
        if (window.API && API.isOn()) {
          const r = await API.login(authRoleKey, val("auth-login"), val("auth-pass"));
          if (r.error) { fail(r.error, ["auth-login", "auth-pass"]); return; }
          session = { roleKey: authRoleKey, name: r.account.name,
            login: r.account.login, license: r.account.license || null };
        } else {
          const acc = typeof findAccount === "function" ? findAccount(authRoleKey, val("auth-login")) : null;
          if (!acc || acc.pass !== val("auth-pass")) {
            fail("Неверный логин или пароль (офлайн-проверка по локальным записям).", ["auth-login", "auth-pass"]);
            return;
          }
          session = { roleKey: authRoleKey, name: acc.name, login: acc.login, license: acc.license };
        }

      } else {
        session = { roleKey: authRoleKey, name: val("auth-login"), login: val("auth-login"), license: null };
      }
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
    if (!session) return;

    saveSession(session);
    closeAuth();
    renderProfileBlock();
    window.dispatchEvent(new CustomEvent("session-changed"));
    if (window.API) API.sync();
    window.dispatchEvent(new CustomEvent("db-synced"));
  });

  const first = form.querySelector("input");
  if (first) first.focus();
}

function openAuth(roleKey, trigger) {
  if (!AUTH_MODES[roleKey]) return;
  authRoleKey = roleKey;
  authMode = AUTH_MODES[roleKey].kind === "tabs" ? "register" : "login";
  authReturnFocus = trigger || null;
  const overlay = document.querySelector("#auth-overlay");
  if (!overlay) return;
  overlay.hidden = false;
  refreshBodyLock();
  renderAuth();
}
function closeAuth() {
  const overlay = document.querySelector("#auth-overlay");
  if (overlay) overlay.hidden = true;
  authRoleKey = null;
  if (authReturnFocus) authReturnFocus.focus();
  authReturnFocus = null;
  if (loadSession()) hideWelcome(true);
  refreshBodyLock();
}
function initAuth() {
  const overlay = document.querySelector("#auth-overlay");
  if (!overlay) return;
  document.querySelectorAll(".role").forEach((btn) => {
    btn.addEventListener("click", () => openAuth(btn.dataset.name, btn));
  });
  const close = document.querySelector("#auth-close");
  if (close) close.addEventListener("click", closeAuth);
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) closeAuth(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !overlay.hidden) closeAuth(); });
}

// ================= КАТЕГОРИИ =================
function renderCategories() {
  const box = document.querySelector("#categories");
  if (!box) return;
  box.innerHTML = "";
  CATEGORIES.forEach((c) => {
    const card = document.createElement("article");
    card.className = "cat";
    card.style.setProperty("--cat", c.color);
    const ic = document.createElement("span"); ic.innerHTML = icon(c.id);
    const title = document.createElement("h3"); title.textContent = c.name;
    const desc = document.createElement("p"); desc.textContent = c.desc;
    const ex = document.createElement("p"); ex.className = "examples"; ex.textContent = c.examples;
    card.append(ic, title, desc, ex);
    box.append(card);
  });
}

// ================= КОНВЕЙЕР =================
function renderRibbon() {
  const track = document.querySelector("#ribbon-track");
  if (!track) return;
  track.innerHTML = "";

  const offers = ribbonOffers();
  if (!offers.length) {
    const empty = document.createElement("article");
    empty.className = "seg seg--empty";
    empty.textContent = "Ряд пока пуст: участники выходят на торг каждые 10 минут.";
    track.append(empty);
    if (ribbonMeasure) ribbonMeasure();
    return;
  }

  offers.forEach((lot) => {
    const cat = categoryById(lot.cat) || CATEGORIES[0];
    const seg = document.createElement("article");
    seg.className = "seg";
    seg.style.setProperty("--cat", cat.color);

    const chip = document.createElement("span");
    chip.className = "chip";
    chip.textContent = cat.name;

    const ic = document.createElement("span");
    ic.innerHTML = icon(cat.id);

    const title = document.createElement("h3");
    title.textContent = lot.product;

    const seller = document.createElement("p");
    seller.className = "seg-seller";
    seller.textContent = lot.seller;

    const qty = document.createElement("p");
    qty.className = "seg-qty";
    qty.textContent = lot.quantity + " " + lot.unit;

    const price = document.createElement("span");
    price.className = "price";
    if (lot.imperial) {
      price.setAttribute("data-imperial-price", "");
      price.textContent = formatDucats(imperialStateNow().price);
    } else {
      price.textContent = formatDucats(lot.price);
    }

    seg.append(chip, ic, title, seller, qty, price, expiryStamp(daysLeft(lot.expiresAt)));

    const mine = lot.ownerKey && window.TRADE && lot.ownerKey === TRADE.ownerKey();
    if (!mine && typeof buyOpen === "function") {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "good-buy-btn";
      btn.textContent = "Купить";
      btn.addEventListener("click", () => buyOpen(lot));
      seg.append(btn);
    }
    track.append(seg);
  });

  if (ribbonMeasure) ribbonMeasure();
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
  ribbonMeasure = measure;
window.addEventListener("resize", measure);
window.addEventListener("load", measure);

const refreshRibbon = () => renderRibbon();
window.addEventListener("lots-changed", refreshRibbon);
window.addEventListener("auto-npcs-changed", refreshRibbon);
window.addEventListener("db-synced", refreshRibbon);
window.addEventListener("market-db-cleared", refreshRibbon);

measure();
}

// ================= ЛОТ =================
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
  const wrap = document.createElement("div"); wrap.className = "fact";
  const l = document.createElement("span"); l.className = "fact-label"; l.textContent = label;
  const v = document.createElement("span"); v.className = "fact-value";
  if (typeof value === "string" || typeof value === "number") v.textContent = value;
  else if (value) v.append(value);
  if (extra) v.append(extra);
  wrap.append(l, v);
  return wrap;
}
function makeMeter(label, value, kind) {
  const v = Math.max(1, Math.min(100, Number(value) || 0));
  const meter = document.createElement("div"); meter.className = "meter";
  const head = document.createElement("div"); head.className = "meter-head";
  const name = document.createElement("span"); name.textContent = label;
  const val = document.createElement("span"); val.className = "meter-value"; val.textContent = v + " / 100";
  head.append(name, val);
  const track = document.createElement("div"); track.className = "meter-track";
  const fill = document.createElement("div"); fill.className = "meter-fill " + kind; fill.style.width = v + "%";
  track.append(fill);
  meter.append(head, track);
  return meter;
}
function renderLot(lot, target) {
  const root = (target && target.nodeType === 1) ? target : document.querySelector(target || "#lot-card");
  if (!root || !lot) return;
  root.classList.add("lot");
  root.innerHTML = "";

  const head = document.createElement("header"); head.className = "lot-head";
  const title = document.createElement("h2"); title.textContent = lot.product;
  const id = document.createElement("span"); id.className = "lot-id"; id.textContent = "лот № " + lot.id;
  head.append(title, id);

  const grid = document.createElement("div"); grid.className = "lot-grid";
  const facts = document.createElement("div"); facts.className = "lot-facts";

  const priceValue = document.createElement("span");
  if (lot.imperial) {
    const live = document.createElement("span");
    live.setAttribute("data-imperial-price", "");
    live.textContent = formatDucats(imperialStateNow().price);
    priceValue.append(live, document.createTextNode(" за " + lot.unit));
  } else {
    priceValue.textContent = formatDucats(lot.price) + " " + (lot.pricePer || "за " + lot.unit);
  }

  facts.append(
    makeFact("Количество", lot.quantity + " " + lot.unit),
    makeFact("Срок годности", formatDate(lot.expiresAt), expiryStamp(daysLeft(lot.expiresAt))),
    makeFact("Цена", priceValue),
    makeFact("Продавец", lot.seller)
  );

  const meters = document.createElement("div"); meters.className = "lot-meters";
  meters.append(makeMeter("Предложение", lot.supply, "supply"), makeMeter("Спрос", lot.demand, "demand"));

  grid.append(facts, meters);
  root.append(head, grid);
}

// ================= НПС, ДОБАВЛЕННЫЕ ВРУЧНУЮ =================
const NPC_DB_KEY = "konstantinopol.npcs";
let NPCs = loadNPCs();
function loadNPCs() {
  try {
    const raw = localStorage.getItem(NPC_DB_KEY);
    if (raw) { const a = JSON.parse(raw); if (Array.isArray(a)) return a; }
  } catch (e) {}
  return [];
}
function saveNPCs() { try { localStorage.setItem(NPC_DB_KEY, JSON.stringify(NPCS)); } catch (e) {} }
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
  return npc;
}

// ================= КАЗНА В РЕАЛЬНОМ ВРЕМЕНИ =================
const IMPERIAL_NPC = {
  id: "imperial-000", name: "Генерал Рябцев", role: "Императорское правительство",
  location: "Казённый амбар у Золотого Рога", imperial: true
};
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
  const now = Date.now();
  const m = imperialMinuteIndex(now);
  const history = [];
  for (let i = 5; i >= 0; i--) history.push(imperialPriceAt(m - i));
  return { price: imperialPriceAt(m), minute: m, nextAt: (m + 1) * IMPERIAL_TRADE.stepMs, history: history };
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
function initImperialLive() { imperialTickRender(); setInterval(imperialTickRender, 1000); }
function startImperialClock() { initImperialLive(); }
function buildImperialCard() {
  const box = document.querySelector("#imperial-box");
  if (!box) return;
  box.innerHTML =
    '<article class="imperial-card">' +
      '<header class="imperial-head">' +
        '<span class="imperial-seal" aria-hidden="true">☧</span>' +
        '<div class="imperial-who">' +
          '<h3 class="imperial-name">' + IMPERIAL_NPC.name + '</h3>' +
          '<p class="imperial-role">' + IMPERIAL_NPC.role + ' · ' + IMPERIAL_NPC.location + '</p>' +
        '</div>' +
        '<span class="imperial-badge">Главный НПС · неизменяем</span>' +
      '</header>' +
      '<div class="imperial-trade">' +
        '<span class="imperial-good">' + IMPERIAL_TRADE.product + ' · казённая цена за ' + IMPERIAL_TRADE.unit + '</span>' +
        '<span class="imperial-price" data-imperial-price>—</span>' +
        '<span class="imperial-timer" data-imperial-timer>—</span>' +
        '<div class="imperial-history" data-imperial-history></div>' +
      '</div>' +
    '</article>';
  imperialTickRender();
}

// ================= ЛОТЫ РЫНКА =================
const LOTS_KEY = "konstantinopol.lots";
// Единственный постоянный лот — казённый. Демо-заглушек нет.
const SEED_LOTS = [
  { id: "W-001", product: "Пшеница казённая", cat: "food", quantity: 1000, unit: "тонн",
    price: null, imperial: true, seller: "Генерал Рябцев", ownerKey: "imperial",
    expiresAt: "2027-01-31", supply: 90, demand: 60 }
];
const IMPERIAL_LOT = SEED_LOTS[0];

function loadLots() {
  try {
    const raw = localStorage.getItem(LOTS_KEY);
    if (raw) { const a = JSON.parse(raw); if (Array.isArray(a)) return a; }
  } catch (e) {}
  return SEED_LOTS.slice();
}
function saveLots(lots) { try { localStorage.setItem(LOTS_KEY, JSON.stringify(lots)); } catch (e) {} }
function addLot(lot) {
  const lots = loadLots();
  lot.id = lot.id || "L-" + Date.now();
  lots.push(lot);
  saveLots(lots);
  return lot;
}
// ================= РЕАЛЬНЫЕ ПРЕДЛОЖЕНИЯ РЫНКА =================
let ribbonMeasure = null;

function lotPriceOf(l) { return l.imperial ? imperialStateNow().price : Number(l.price) || 0; }

function marketLots() {
  const map = new Map();
  const add = (l) => { if (l && l.id && !map.has(l.id)) map.set(l.id, l); };
  loadLots().forEach(add);
  if (window.AUTO_NPCS) AUTO_NPCS.lots().forEach(add);
  if (!Array.from(map.values()).some((l) => l.imperial) && typeof IMPERIAL_LOT !== "undefined") add(IMPERIAL_LOT);
  return Array.from(map.values());
}

// Интересное = живое, не распроданное, с истекающим сроком и низкой ценой.
function ribbonOffers() {
  return marketLots()
    .filter((l) => Number(l.quantity) > 0 && daysLeft(l.expiresAt) > 0)
    .sort((a, b) => (daysLeft(a.expiresAt) - daysLeft(b.expiresAt)) || (lotPriceOf(a) - lotPriceOf(b)))
    .slice(0, 12);
}

// ================= ПОИСК =================
function npcCard(npc) {
  const card = document.createElement("article");
  card.className = "npc-card" + (npc.imperial ? " npc-card--imperial" : "");
  const name = document.createElement("h3"); name.className = "npc-name"; name.textContent = npc.name;
  const role = document.createElement("p"); role.className = "npc-role"; role.textContent = npc.role;
  const loc = document.createElement("p"); loc.className = "npc-loc"; loc.textContent = npc.location || "ряд не указан";
  card.append(name, role, loc);
  if (npc.imperial) {
    const price = document.createElement("p"); price.className = "npc-price";
    price.textContent = IMPERIAL_TRADE.product + " сейчас: " + formatDucats(imperialStateNow().price) + " за " + IMPERIAL_TRADE.unit;
    const badge = document.createElement("span"); badge.className = "npc-badge"; badge.textContent = "главный НПС · неизменяем";
    card.append(price, badge);
  }
  return card;
}
function performSearch(query) {
  const box = document.querySelector("#search-results");
  if (!box) return;
  box.innerHTML = "";
  const q = String(query || "").trim().toLowerCase();
  if (!q) return;

  const results = [];
  const seen = new Set();
  const push = (n) => { const k = n.name.toLowerCase(); if (seen.has(k)) return; seen.add(k); results.push(n); };

  if (IMPERIAL_NPC.name.toLowerCase().includes(q)) push(IMPERIAL_NPC);
  NPCs.forEach((n) => { if (n.name.toLowerCase().includes(q)) push(n); });
  if (window.AUTO_NPCS) AUTO_NPCS.all().forEach((n) => {
    if (n.name.toLowerCase().includes(q)) push({
      name: n.name, role: n.kind === "seller" ? "продавец" : "покупатель",
      location: n.row || n.origin, imperial: false
    });
  });
  loadLots().forEach((l) => {
    if (l.seller && l.seller.toLowerCase().includes(q)) push({
      name: l.seller, role: "продавец", location: "торговый ряд", imperial: !!l.imperial
    });
  });

  if (!results.length) {
    const p = document.createElement("p"); p.className = "search-empty-text";
    p.textContent = "По запросу «" + query.trim() + "» на рынке никого не нашли.";
    box.append(p);
    return;
  }
  results.forEach((n) => box.append(npcCard(n)));
}
function initSearch() {
  const form = document.querySelector("#market-search");
  if (!form || !document.querySelector("#search-results")) return;
  const input = form.querySelector("input");
  form.addEventListener("submit", (e) => { e.preventDefault(); performSearch(input ? input.value : ""); });
  if (input) input.addEventListener("input", () => performSearch(input.value));
}

// ================= КНОПКИ НПС И ОЧИСТКА =================
function applyAdminAccess() {
	const allowed = isAdmin();
	document.querySelectorAll(".admin-controls").forEach((el) => { el.hidden = !allowed; });
	document.querySelectorAll("#add-npc-btn, #clear-db-btn").forEach((el) => { el.hidden = !allowed; el.disabled = !allowed; });
}
window.applyAdminAccess = applyAdminAccess;

function initAdminControls() {
	const addBtn = document.querySelector("#add-npc-btn");
	if (addBtn) addBtn.addEventListener("click", () => {
		if (!isAdmin()) return;
		const name = prompt("Имя нового участника рынка:");
		if (!name || !name.trim()) return;
		const npc = addNPC(name, prompt("Роль (купец, меняла, стражник…):"), prompt("Место на рынке:"));
		if (!npc) return;
		const input = document.querySelector("#market-search input");
		if (input) { input.value = npc.name; performSearch(npc.name); }
	});

	const clearBtn = document.querySelector("#clear-db-btn");
	if (clearBtn) clearBtn.addEventListener("click", () => {
		if (!isAdmin()) return;
		if (!confirm("Очистить базу рынка? Пропадут добавленные НПС, лоты, свитки и покупки.")) return;
		clearMarketDB(false);
	});

	applyAdminAccess();
}

function clearMarketDB(dropSession) {
	if (!isAdmin()) return;
  try {
    localStorage.removeItem(NPC_DB_KEY);
    localStorage.removeItem(LOTS_KEY);
    localStorage.removeItem("konstantinopol.chronicle");
    clearAllLedgers();
    Object.keys(localStorage).forEach((k) => {
      if (k.indexOf("konstantinopol.purchases.") === 0 || k.indexOf("konstantinopol.wallet.") === 0) localStorage.removeItem(k);
    });
    if (dropSession) localStorage.removeItem(SESSION_KEY);
  } catch (e) {}
  NPCs = loadNPCs();
  if (window.AUTO_DEBUG) AUTO_DEBUG.reset();
  const input = document.querySelector("#market-search input");
  if (input) input.value = "";
  const box = document.querySelector("#search-results");
  if (box) box.innerHTML = "";
  imperialTickRender();
  if (dropSession) renderProfileBlock();
  window.dispatchEvent(new CustomEvent("market-db-cleared"));
  window.dispatchEvent(new CustomEvent("lots-changed"));
}

// ================= ПРИВЕТСТВЕННОЕ ОКНО =================
const WELCOME_KEY = "konstantinopol.welcome";
const ROLE_COLORS = { "Эпарх": "role-purple", "Легарий": "role-blue", "Астой": "role-yellow", "Федот": "role-green" };

function refreshBodyLock() {
  const auth = document.querySelector("#auth-overlay");
  const welcome = document.querySelector("#welcome-overlay");
  const buy = document.querySelector("#buy-overlay");
  const locked = (auth && !auth.hidden) || (welcome && !welcome.hidden) || (buy && !buy.hidden);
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
    const small = document.createElement("small"); small.textContent = USERS[key].role;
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

// ================= СВИТОК =================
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
    if (raw) { const a = JSON.parse(raw); if (Array.isArray(a)) return a; }
  } catch (e) {}
  return [];
}
function saveLedger(entries) {
  const key = ledgerKey();
  if (!key) return;
  try { localStorage.setItem(key, JSON.stringify(entries)); } catch (e) {}
}
function addLedgerEntry(text, sum) {
  const entries = loadLedger();
  entries.unshift({
    date: new Date().toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric" }),
    text: text, sum: sum
  });
  saveLedger(entries);
  return entries;
}
function clearAllLedgers() {
  try {
    Object.keys(localStorage).forEach((k) => { if (k.indexOf(LEDGER_PREFIX) === 0) localStorage.removeItem(k); });
  } catch (e) {}
}

// ================= ЗАПУСК =================
document.addEventListener("DOMContentLoaded", () => {
  initAuth();
  initWelcome();
  initLogout();
  renderProfileBlock();
  renderCategories();
  renderRibbon();
  initRibbon();
  renderLot(IMPERIAL_LOT, "#lot-card");
  buildImperialCard();
  startImperialClock();
  initSearch();
  initAdminControls();
});
window.addEventListener("db-synced", renderProfileBlock);
window.addEventListener("session-changed", applyAdminAccess);
window.addEventListener("db-synced", applyAdminAccess);
window.EPARCH_PASSWORD = "ГенералЛарпа67КорольСваги";
window.isAdmin = function () {
	const s = loadSession();
	return !!(s && (s.roleKey === "Эпарх" || s.roleKey === "Легарий"));
};
window.applyAdminAccess = function () {
	const allowed = window.isAdmin();
	document.querySelectorAll(".admin-controls").forEach((el) => { el.hidden = !allowed; });
	document.querySelectorAll("#add-npc-btn, #clear-db-btn").forEach((el) => { el.hidden = !allowed; el.disabled = !allowed; });
};
document.addEventListener("DOMContentLoaded", window.applyAdminAccess);
window.addEventListener("session-changed", window.applyAdminAccess);
window.addEventListener("db-synced", window.applyAdminAccess);