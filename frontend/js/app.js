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

// Лот пшеницы. Форма объекта повторяет будущий ответ API / строку БД:
// id, продукт, количество, срок, предложение и спрос (1..100), цена, продавец.
// КОГДА ПОЯВИТСЯ BACKEND: удали эту константу и загружай лот запросом,
// renderLot примет ответ без изменений:
//   fetch("/api/lots/wheat")
//     .then((r) => r.json())
//     .then(renderLot);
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

// ================= РОЛИ =================

function initRoles() {
  const greeting = document.querySelector("#greeting");
  const buttons = document.querySelectorAll(".role");

  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      buttons.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      greeting.textContent =
        "Вы вошли как " + btn.dataset.role + " — " + btn.dataset.name;
    });
  });
}

// ================= КАТЕГОРИИ =================

function renderCategories() {
  const box = document.querySelector("#categories");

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

// ================= ЛОТ ПШЕНИЦЫ =================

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
  // Шкала строго 1..100: всё, что пришло извне, зажимается в границы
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

function renderLot(lot) {
  const root = document.querySelector("#lot-card");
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

// ================= ЗАПУСК =================

document.addEventListener("DOMContentLoaded", () => {
  initRoles();
  renderCategories();
  renderRibbon();
  initRibbon();
  renderLot(WHEAT_LOT);
});