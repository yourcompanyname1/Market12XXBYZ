// ================= ДАННЫЕ =================

const CATEGORIES = [
  {
    id: "luxury", name: "Роскошь", color: "var(--purple)",
    desc: "Товар для двора и богатых купцов: ткани, пряности, камни и благовония.",
    examples: "Шёлк · Шафран · Жемчуг · Янтарь"
  },
  {
    id: "food", name: "Продовольствие", color: "var(--green)",
    desc: "Ежедневный хлеб рынка: зерно, вино, рыба и соль.",
    examples: "Пшеница · Вино · Рыба · Соль"
  },
  {
    id: "materials", name: "Материалы и сырьё", color: "var(--blue)",
    desc: "То, из чего делают вещи: металлы, шерсть, кожа и лес.",
    examples: "Железо · Шерсть · Кожа · Древесина"
  },
  {
    id: "industry", name: "Промышленные товары", color: "var(--yellow)",
    desc: "Готовые изделия ремесленников: ткань, стекло, посуда, книги.",
    examples: "Ткань · Стекло · Посуда · Книги"
  },
  {
    id: "weapons", name: "Инструменты и оружие", color: "var(--red)",
    desc: "Орудия труда и защиты: от плуга до меча и доспеха.",
    examples: "Мечи · Копья · Доспехи · Инструменты"
  }
];

const GOODS = [
  { name: "Шёлк",     cat: "luxury",    origin: "Собственное производство и импорт", price: 120 },
  { name: "Шафран",   cat: "luxury",    origin: "Пряности с Востока",                price: 90 },
  { name: "Пшеница",  cat: "food",      origin: "Фракия и Причерноморье",            price: 4 },
  { name: "Вино",     cat: "food",      origin: "Местное и привозное греческое",     price: 9 },
  { name: "Рыба",     cat: "food",      origin: "Свежая из Босфора",                 price: 6 },
  { name: "Соль",     cat: "food",      origin: "Соляные копи и выпарка",            price: 3 },
  { name: "Железо",   cat: "materials", origin: "Рудники Малой Азии",                price: 14 },
  { name: "Шерсть",   cat: "materials", origin: "Балканы и Анатолия",                price: 8 },
  { name: "Стекло",   cat: "industry",  origin: "Византийские мастерские",           price: 20 },
  { name: "Мечи",     cat: "weapons",   origin: "Оружейные ряды города",             price: 45 }
];

// Лот пшеницы. Форма объекта повторяет будущий ответ API / строку БД.
const WHEAT_LOT = {
  id: "W-104",
  product: "Пшеница",
  quantity: 80,
  unit: "мер",
  expiresAt: "2026-12-30",
  supply: 72,
  demand: 45,
  price: 4,
  currency: "номисмы за меру",
  seller: "Купец Астой · зерновой ряд, место 3"
};

// Все балансы обнулены: деньги появятся после подключения свитка (БД).
const USERS = {
  "Эпарх":   { role: "разработчик",   balance: 0, seal: "D-001", row: "Скрипторий, стол 1" },
  "Легарий": { role: "администратор", balance: 0, seal: "A-002", row: "Палата мер и печатей" },
  "Астой":   { role: "продавец",      balance: 0, seal: "S-017", row: "Зерновой ряд, место 3" },
  "Федот":   { role: "покупатель",    balance: 0, seal: "B-042", row: "Гость рынка" }
};

// Какие окна показывает каждая роль.
const AUTH_MODES = {
  "Эпарх":   { kind: "code" },
  "Легарий": { kind: "login" },
  "Астой":   { kind: "tabs", license: true },
  "Федот":   { kind: "tabs", license: false }
};

const SESSION_KEY = "konstantinopol.session";

function loadSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (s && s.roleKey && USERS[s.roleKey]) return s;
  } catch (e) { /* повреждённая запись — считаем, что входа нет */ }
  return null;
}

function saveSession(session) {
  try { localStorage.setItem(SESSION_KEY, JSON.stringify(session)); } catch (e) { /* ignore */ }
}

function clearSession() {
  try { localStorage.removeItem(SESSION_KEY); } catch (e) { /* ignore */ }
}

function currentProfile() {
  const s = loadSession();
  if (s) {
    const meta = USERS[s.roleKey];
    return {
      name: s.name,
      role: meta.role,
      balance: 0,
      seal: meta.seal,
      row: meta.row,
      license: s.license || null,
      roleKey: s.roleKey
    };
  }
  return { name: "Гость", role: "не выбран", balance: 0, seal: "—", row: "—", license: null, roleKey: null };
}

function formatMoney(n) {
  return n.toLocaleString("ru-RU");
}

const PATHS = {
  luxury:    '<path d="M7 3h10l4 6-9 12L3 9z"/><path d="M3 9h18"/><path d="M12 21L8.5 9l2-6"/><path d="M12 21l3.5-12-2-6"/>',
  food:      '<path d="M12 21V9"/><path d="M12 9C12 6 10 4 7 4c0 3 2 5 5 5z"/><path d="M12 9c0-3 2-5 5-5 0 3-2 5-5 5z"/><path d="M12 15c0-3-2-5-5-5 0 3 2 5 5 5z"/><path d="M12 15c0-3 2-5 5-5 0 3-2 5-5 5z"/>',
  materials: '<path d="M7 8h10l4 7H3z"/><path d="M9 8l1-3h4l1 3"/><path d="M3 15v3h18v-3"/>',
  industry:  '<path d="M9 3h6"/><path d="M10 3v3c-3 1-5 4-5 7 0 4 3 8 7 8s7-4 7-8c0-3-2-6-5-7V3"/><path d="M5 9H3.5"/><path d="M19 9h1.5"/>',
  weapons:   '<path d="M12 3l7 3v6c0 5-3.5 8-7 9-3.5-1-7-4-7-9V6z"/><path d="M12 3v18"/>'
};

function icon(id) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" ' +
         'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
         PATHS[id] + '</svg>';
}

function categoryById(id) {
  return CATEGORIES.find((c) => c.id === id);
}

// ================= ДАТЫ =================

function daysLeft(dateString) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exp = new Date(dateString + "T00:00:00");
  return Math.round((exp - today) / 86400000);
}

function formatDate(dateString) {
  return new Date(dateString + "T00:00:00")
    .toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric" });
}

// ================= ПРОФИЛЬ НА ГЛАВНОЙ =================

function renderGreeting() {
  const greeting = document.querySelector("#greeting");
  if (!greeting) return;
  const p = currentProfile();
  greeting.textContent = p.roleKey
    ? "Вы вошли как " + p.role + " — " + p.name
    : "Роль не выбрана";
}

function renderProfileBlock() {
  const nameEl = document.querySelector("#profile-name");
  if (!nameEl) return;

  const p = currentProfile();
  nameEl.textContent = p.name;
  document.querySelector("#profile-balance").textContent = formatMoney(p.balance);
  document.querySelector("#profile-role").textContent = p.role;

  const logout = document.querySelector("#logout-btn");
  if (logout) logout.hidden = !p.roleKey;

  document.querySelectorAll(".role").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.name === p.roleKey);
  });

  renderGreeting();
}

function initLogout() {
  const btn = document.querySelector("#logout-btn");
  if (!btn) return;
  btn.addEventListener("click", () => {
    clearSession();
    renderProfileBlock();
  });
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
  const cfg = AUTH_MODES[authRoleKey];
  const roleLabel = USERS[authRoleKey].role;
  let html = "";

  if (cfg.kind === "code") {
    // Эпарх: только поле ввода и «Продолжить», без надписей.
    html =
      '<form id="auth-form" class="auth-fields" novalidate>' +
      '<label class="auth-field"><input id="auth-code" type="password" ' +
      'aria-label="Ключ разработчика" autocomplete="off"></label>' +
      '<button type="submit" class="auth-submit">Продолжить</button>' +
      '</form>';
  } else {
    html += '<h2 class="auth-title">' + authRoleKey + ' · ' + roleLabel + '</h2>';

    if (cfg.kind === "tabs") {
      html +=
        '<div class="auth-tabs" role="tablist">' +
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

    html += '</form>';
    html += '<p class="auth-demo">Запись хранится в этом браузере, пока свиток (БД) не подключён.</p>';
  }

  body.innerHTML = html;

  body.querySelectorAll(".auth-tabs button").forEach((tab) => {
    tab.addEventListener("click", () => {
      authMode = tab.dataset.mode;
      renderAuth();
    });
  });

  const form = body.querySelector("#auth-form");
  form.addEventListener("submit", (e) => {
    e.preventDefault();

    const inputs = Array.from(form.querySelectorAll("input"));
    let ok = true;
    inputs.forEach((input) => {
      const empty = input.value.trim() === "";
      input.classList.toggle("invalid", empty);
      if (empty) ok = false;
    });
    if (!ok) return;

    const val = (id) => {
      const el = form.querySelector("#" + id);
      return el ? el.value.trim() : "";
    };

    let session;
    if (cfg.kind === "code") {
      session = { roleKey: "Эпарх", name: "Эпарх", login: "eparch", license: null };
    } else if (authMode === "register" && cfg.kind === "tabs") {
      session = {
        roleKey: authRoleKey,
        name: val("auth-name"),
        login: val("auth-login"),
        license: cfg.license ? val("auth-license") : null
      };
    } else {
      session = { roleKey: authRoleKey, name: val("auth-login"), login: val("auth-login"), license: null };
    }

    saveSession(session);
    closeAuth();
    renderProfileBlock();
  });

  inputsFocus(form);
}

function inputsFocus(form) {
  const first = form.querySelector("input");
  if (first) first.focus();
}

function openAuth(roleKey, trigger) {
  authRoleKey = roleKey;
  authMode = AUTH_MODES[roleKey].kind === "tabs" ? "register" : "login";
  authReturnFocus = trigger || null;

  const overlay = document.querySelector("#auth-overlay");
  overlay.hidden = false;
  document.body.style.overflow = "hidden";
  renderAuth();
}

function closeAuth() {
  const overlay = document.querySelector("#auth-overlay");
  overlay.hidden = true;
  document.body.style.overflow = "";
  authRoleKey = null;
  if (authReturnFocus) authReturnFocus.focus();
  authReturnFocus = null;
}

function initAuth() {
  const overlay = document.querySelector("#auth-overlay");
  if (!overlay) return;

  document.querySelectorAll(".role").forEach((btn) => {
    btn.addEventListener("click", () => openAuth(btn.dataset.name, btn));
  });

  document.querySelector("#auth-close").addEventListener("click", closeAuth);

  overlay.addEventListener("mousedown", (e) => {
    if (e.target === overlay) closeAuth();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !overlay.hidden) closeAuth();
  });
}

// ================= КАТЕГОРИИ =================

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

// ================= КОНВЕЙЕР =================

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
    price.textContent = g.price + " номисм";

    seg.append(chip, ic, title, origin, price);
    track.append(seg);
  });
}

function initRibbon() {
  const ribbon = document.querySelector("#ribbon");
  const win    = document.querySelector("#ribbon-window");
  const track  = document.querySelector("#ribbon-track");
  const prev   = document.querySelector("#ribbon-prev");
  const next   = document.querySelector("#ribbon-next");
  const slider = document.querySelector("#ribbon-slider");
  if (!ribbon || !win || !track || !prev || !next || !slider) return;

  let offset = 0;
  let maxOffset = 0;
  let step = 0;

  function measure() {
    const card = track.firstElementChild;
    if (!card) return;

    const cs = getComputedStyle(track);
    const gap = parseFloat(cs.columnGap || cs.gap) || 0;
    const cardW = card.getBoundingClientRect().width;

    step = cardW + gap;
    const trackWidth = GOODS.length * step - gap;
    maxOffset = Math.max(0, trackWidth - win.clientWidth);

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

  function stepBy(dir) {
    const current = Math.round(offset / step);
    move((current + dir) * step, true);
  }

  prev.addEventListener("click", () => stepBy(-1));
  next.addEventListener("click", () => stepBy(1));
  slider.addEventListener("input", (e) => move(Number(e.target.value), false));

  ribbon.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft")  { e.preventDefault(); stepBy(-1); }
    if (e.key === "ArrowRight") { e.preventDefault(); stepBy(1); }
  });

  window.addEventListener("resize", measure);
  window.addEventListener("load", measure);

  measure();
}

// ================= ЛОТ =================

function expiryStamp(days) {
  const s = document.createElement("span");
  s.className = "stamp";

  if (days <= 0) {
    s.classList.add("danger");
    s.textContent = "просрочено";
  } else if (days <= 3) {
    s.classList.add("danger");
    s.textContent = "осталось " + days + " дн.";
  } else if (days <= 7) {
    s.classList.add("warning");
    s.textContent = "осталось " + days + " дн.";
  } else {
    s.classList.add("ok");
    s.textContent = "осталось " + days + " дн.";
  }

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

function renderLot(lot, selector) {
  const root = document.querySelector(selector || "#lot-card");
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
    makeFact("Цена", lot.price + " " + lot.currency),
    makeFact("Продавец", lot.seller)
  );

  const meters = document.createElement("div");
  meters.className = "lot-meters";
  meters.append(
    makeMeter("Предложение", lot.supply, "supply"),
    makeMeter("Спрос", lot.demand, "demand")
  );

  grid.append(facts, meters);
  root.append(head, grid);
}

// ================= ПОИСК (пока без рынка) =================

function initSearch() {
  const form = document.querySelector("#market-search");
  if (!form) return;
  form.addEventListener("submit", (e) => e.preventDefault());
}

// ================= ЗАПУСК =================

document.addEventListener("DOMContentLoaded", () => {
  initAuth();
  initLogout();
  renderProfileBlock();
  renderCategories();
  renderRibbon();
  initRibbon();
  renderLot(WHEAT_LOT, "#lot-card");
  initSearch();
});