// Профиль: свои лоты, выставление товара из справочника и снятие с торга.
function fillProfile() {
  const p = currentProfile();
  document.querySelector("#p-name").textContent = p.name;
  document.querySelector("#p-role").textContent = p.role;
  document.querySelector("#p-seal").textContent = p.seal;
  document.querySelector("#p-row").textContent = p.row;
  document.querySelector("#p-balance").textContent = formatMoney(p.balance);
  const unit = document.querySelector("#p-balance-unit");
  if (unit) unit.textContent = ducatWord(p.balance);

  const licenseLine = document.querySelector("#p-license-line");
  if (p.license) {
    licenseLine.hidden = false;
    document.querySelector("#p-license").textContent = p.license;
  } else licenseLine.hidden = true;

  const logout = document.querySelector("#p-logout");
  logout.hidden = !p.roleKey;
  logout.onclick = () => { clearSession(); fillProfile(); };

  const addBtn = document.querySelector("#add-lot-btn");
  if (addBtn) addBtn.hidden = p.role !== "продавец";

  const guestNote = document.querySelector("#p-guest-note");
  const lotsBox = document.querySelector("#p-lots");
  const lotsNote = document.querySelector("#p-lots-note");
  const ledger = document.querySelector("#p-ledger");
  const ledgerNote = document.querySelector("#p-ledger-note");

  if (!p.roleKey) {
    guestNote.hidden = false;
    guestNote.textContent = "Свиток пуст: войдите или зарегистрируйтесь на рынке, чтобы увидеть свои записи.";
    lotsNote.hidden = false;
    lotsNote.textContent = "Лотов нет.";
    ledgerNote.hidden = false;
    ledgerNote.textContent = "Записей нет.";
    lotsBox.innerHTML = "";
    ledger.innerHTML = "";
    return;
  }

  guestNote.hidden = true;
  const myLots = loadLots().filter(isOwnLot);
  lotsBox.innerHTML = "";

  if (myLots.length) {
    lotsNote.hidden = true;
    myLots.forEach((l) => {
      const wrap = document.createElement("div");
      wrap.className = "p-lot";
      const art = document.createElement("article");
      art.className = "lot lot--corner";
      wrap.append(art);
      renderLot(l, art);

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "lot-remove";
      remove.textContent = "Удалить лот";
      remove.addEventListener("click", () => {
        dropLot(l);
        addLedgerEntry("Снят с торга лот «" + l.product + "», " + l.quantity + " " + l.unit, 0);
        fillProfile();
      });
      wrap.append(remove);
      lotsBox.append(wrap);
    });
  } else {
    lotsNote.hidden = false;
    lotsNote.textContent = p.role === "продавец"
      ? "Лотов нет: нажмите «Выставить лот», выберите товар из ряда и укажите количество."
      : "У участника пока нет лотов на ряду. Лоты появятся, когда он выставит товар на торг.";
  }

  const entries = loadLedger();
  ledger.innerHTML = "";
  if (!entries.length) {
    ledgerNote.hidden = false;
    ledgerNote.textContent = "Записей нет: свиток заполнится после первой сделки.";
    return;
  }
  ledgerNote.hidden = true;
  entries.forEach((entry) => {
    const li = document.createElement("li");
    const time = document.createElement("time");
    time.textContent = entry.date;
    const text = document.createElement("span");
    text.textContent = entry.text;
    const sum = document.createElement("span");
    sum.className = "sum " + (entry.sum >= 0 ? "plus" : "minus");
    sum.textContent = (entry.sum >= 0 ? "+" : "−") + formatDucats(Math.abs(entry.sum));
    li.append(time, text, sum);
    ledger.append(li);
  });
}

// Форма лота: тип -> товар из справочника БД.
function initLotForm() {
  const overlay = document.querySelector("#list-overlay");
  const openBtn = document.querySelector("#add-lot-btn");
  if (!overlay || !openBtn) return;

  const form = document.querySelector("#list-form");
  const err = document.querySelector("#list-error");
  const catSel = document.querySelector("#lot-cat");
  const prodSel = document.querySelector("#lot-product");
  const unitSel = document.querySelector("#lot-unit");
  const qty = document.querySelector("#lot-qty");
  const price = document.querySelector("#lot-price");
  const expires = document.querySelector("#lot-expires");
  const hint = document.querySelector("#lot-hint");

  function fillCategories() {
    const keep = catSel.value;
    catSel.innerHTML = "";
    CATEGORIES.forEach((c) => {
      const opt = document.createElement("option");
      opt.value = c.id;
      opt.textContent = c.name;
      catSel.append(opt);
    });
    catSel.value = keep && categoryById(keep) ? keep : CATEGORIES[0].id;
  }

  function fillUnits(selected) {
    unitSel.innerHTML = "";
    UNITS.forEach((u) => {
      const opt = document.createElement("option");
      opt.value = u;
      opt.textContent = u;
      unitSel.append(opt);
    });
    unitSel.value = UNITS.indexOf(selected) !== -1 ? selected : UNITS[0];
  }

  function fillProducts() {
    const items = catalogByCategory(catSel.value);
    prodSel.innerHTML = "";
    items.forEach((i) => {
      const opt = document.createElement("option");
      opt.value = i.name;
      opt.textContent = i.name;
      prodSel.append(opt);
    });
    prodSel.disabled = items.length === 0;
    applyProduct();
  }

  function applyProduct() {
    const item = catalogItem(prodSel.value);
    if (!item) {
      hint.innerHTML = "<span>В этом типе пока нет товаров в справочнике.</span>";
      return;
    }
    const cat = categoryById(item.cat);
    fillUnits(item.unit);
    price.value = item.price;
    hint.style.setProperty("--cat", cat.color);
    hint.innerHTML = icon(cat.id) + "<span>" + item.name + " · " + cat.name +
      " · базовая цена " + formatDucats(item.price) + " за " + item.unit + "</span>";
  }

  function resetForm() {
    fillCategories();
    fillProducts();
    qty.value = 10;
    expires.min = isoDate(0);
    expires.value = isoDate(14);
    err.hidden = true;
    form.querySelectorAll(".invalid").forEach((el) => el.classList.remove("invalid"));
  }

  catSel.addEventListener("change", fillProducts);
  prodSel.addEventListener("change", applyProduct);

  const open = () => { resetForm(); overlay.hidden = false; refreshBodyLock(); prodSel.focus(); };
  const close = () => { overlay.hidden = true; err.hidden = true; refreshBodyLock(); };

  openBtn.addEventListener("click", open);
  document.querySelector("#list-close").addEventListener("click", close);
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !overlay.hidden) close(); });
  window.addEventListener("catalog-changed", () => { if (!overlay.hidden) { fillCategories(); fillProducts(); } });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const p = currentProfile();
    const item = catalogItem(prodSel.value);
    const q = parseFloat(qty.value);
    const pr = parseFloat(price.value);
    const date = expires.value;

    const checks = [
      [prodSel, !!item],
      [qty, Number.isFinite(q) && q > 0],
      [price, Number.isFinite(pr) && pr >= 0],
      [expires, !!date && daysLeft(date) >= 0]
    ];
    let ok = true;
    checks.forEach(([el, valid]) => {
      el.classList.toggle("invalid", !valid);
      if (!valid) ok = false;
    });
    if (!ok) {
      err.hidden = false;
      err.textContent = "Проверьте товар, количество, цену и срок годности: дата не может быть в прошлом.";
      return;
    }

    addLot({
      product: item.name, cat: item.cat, quantity: q, unit: unitSel.value, price: pr,
      pricePer: "за " + unitSel.value, expiresAt: date, supply: 50, demand: 50, seller: p.name
    });
    addLedgerEntry("Выставлен лот «" + item.name + "», " + q + " " + unitSel.value, 0);
    close();
    fillProfile();
    showToast("Лот «" + item.name + "» выставлен на торг.");
  });
}

document.addEventListener("DOMContentLoaded", () => { fillProfile(); initLotForm(); });
window.addEventListener("market-db-cleared", fillProfile);
window.addEventListener("lots-changed", fillProfile);