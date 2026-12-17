//Покупка товаров 
let buyCurrent = null;

function buyCanBuy() {
  const s = loadSession();
  return !!(s && USERS[s.roleKey] && USERS[s.roleKey].role === "покупатель");
}
function buyOwnerKey() {
  const s = loadSession();
  return s ? s.roleKey + ":" + (s.login || s.name || "") : null;
}
function buyLotPrice(lot) {
  if (!lot) return null;
  if (lot.imperial) return imperialStateNow().price;
  const p = Number(lot.price);
  return Number.isFinite(p) && p > 0 ? p : null;
}
function buyWallet() { return typeof walletBalance === "function" ? walletBalance() : 0; }
function buyOverlay() { return document.querySelector("#buy-overlay"); }

function buyBuildOverlay() {
  if (buyOverlay()) return buyOverlay();
  const ov = document.createElement("div");
  ov.id = "buy-overlay";
  ov.className = "auth-overlay";
  ov.hidden = true;
  ov.innerHTML =
    '<div class="auth-island buy-island" role="dialog" aria-modal="true" aria-label="Покупка товара">' +
      '<button class="auth-close" id="buy-close" type="button" aria-label="Закрыть">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>' +
      '</button>' +
      '<h2 class="auth-title" id="buy-title">Покупка</h2>' +
      '<div class="lot-facts" id="buy-facts"></div>' +
      '<label class="auth-field"><span>Количество</span>' +
        '<input id="buy-qty" type="number" min="0.1" step="any" value="1" autocomplete="off"></label>' +
      '<div class="buy-line"><span>Цена за единицу</span><b id="buy-unit-price">—</b></div>' +
      '<div class="buy-line buy-total"><span>Итого</span><b id="buy-total">—</b></div>' +
      '<div class="buy-line"><span>Ваш баланс</span><b id="buy-balance">—</b></div>' +
      '<p class="auth-error" id="buy-error" hidden></p>' +
      '<button class="auth-submit" id="buy-confirm" type="button">Купить</button>' +
    '</div>';
  document.body.append(ov);
  ov.addEventListener("mousedown", (e) => { if (e.target === ov) buyClose(); });
  ov.querySelector("#buy-close").addEventListener("click", buyClose);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !ov.hidden) buyClose(); });
  return ov;
}

function buyRecalc() {
  if (!buyCurrent) return;
  const ov = buyOverlay();
  if (!ov) return;
  const input = ov.querySelector("#buy-qty");
  const err = ov.querySelector("#buy-error");
  const confirmBtn = ov.querySelector("#buy-confirm");
  const max = Math.max(0, Math.round(buyCurrent.quantity * 100) / 100);

  let qty = Number(input.value);
  if (!Number.isFinite(qty) || qty <= 0) qty = 1;
  if (qty > max) qty = max;
  const qs = String(qty);
  if (input.value !== qs) input.value = qs;

  const price = buyLotPrice(buyCurrent);
  if (price === null) {
    err.hidden = false;
    err.textContent = "У лота не задана цена — покупка невозможна.";
    confirmBtn.disabled = true;
    return;
  }
  const total = Math.round(qty * price * 100) / 100;
  ov.querySelector("#buy-unit-price").textContent = formatDucats(price) + " за " + buyCurrent.unit;
  ov.querySelector("#buy-total").textContent = formatDucats(total);
  ov.querySelector("#buy-balance").textContent = formatDucats(buyWallet());

  const enough = buyWallet() >= total;
  confirmBtn.disabled = !enough || max <= 0;
  if (!enough) {
    err.hidden = false;
    err.textContent = "Не хватает дукатов: нужно " + formatDucats(total) + ", у вас " + formatDucats(buyWallet()) + ".";
  } else err.hidden = true;
}

function buyOpen(lot) {
  if (!buyCanBuy()) { alert("Покупать может только покупатель (роль Федот)."); return; }
  if (!lot || Number(lot.quantity) <= 0) { alert("Лот распродан."); return; }
  if (lot.ownerKey && lot.ownerKey === buyOwnerKey()) { alert("Это ваш лот — у самого себя не покупают."); return; }
  if (buyLotPrice(lot) === null) { alert("У этого лота не задана цена — покупка невозможна."); return; }

  buyCurrent = lot;
  const ov = buyBuildOverlay();
  ov.querySelector("#buy-title").textContent = "Покупка: " + lot.product;
  const facts = ov.querySelector("#buy-facts");
  facts.innerHTML = "";
  facts.append(
    makeFact("Продавец", lot.seller),
    makeFact("Остаток на ряду", lot.quantity + " " + lot.unit),
    makeFact("Срок годности", formatDate(lot.expiresAt), expiryStamp(daysLeft(lot.expiresAt)))
  );
  const qty = ov.querySelector("#buy-qty");
  qty.max = String(Math.max(0.1, Math.round(lot.quantity * 100) / 100));
  qty.value = "1";
  qty.oninput = buyRecalc;
  ov.querySelector("#buy-confirm").onclick = buyConfirm;
  ov.hidden = false;
  if (typeof refreshBodyLock === "function") refreshBodyLock();
  else document.body.style.overflow = "hidden";
  buyRecalc();
  qty.focus();
}
function buyClose() {
  const ov = buyOverlay();
  if (ov) ov.hidden = true;
  buyCurrent = null;
  if (typeof refreshBodyLock === "function") refreshBodyLock();
  else document.body.style.overflow = "";
}
async function buyConfirm() {
  if (!buyCurrent) return;
  const lot = buyCurrent;
  const ov = buyOverlay();
  const qty = Number(ov.querySelector("#buy-qty").value);
  const err = ov.querySelector("#buy-error");
  const btn = ov.querySelector("#buy-confirm");
  if (!Number.isFinite(qty) || qty <= 0) { err.hidden = false; err.textContent = "Укажите количество больше нуля."; return; }
  if (qty > lot.quantity) { err.hidden = false; err.textContent = "В лоте только " + lot.quantity + " " + lot.unit + "."; return; }
  if (buyLotPrice(lot) === null) { err.hidden = false; err.textContent = "У лота не задана цена — покупка невозможна."; return; }
  if (!window.API || !API.isOn()) { err.hidden = false; err.textContent = "Сервер рынка недоступен: покупки работают только с базой данных."; return; }

  btn.disabled = true;
  btn.textContent = "Покупаем…";
  const r = await API.buy(lot.id, qty);
  btn.disabled = false;
  btn.textContent = "Купить";
  if (r.error) { err.hidden = false; err.textContent = r.error; return; }
  buyClose();
  alert("Куплено «" + lot.product + "»: " + qty + " " + lot.unit + ". Запись — в свитке и в «Купленных товарах» профиля.");
}

window.addEventListener("db-synced", () => {
  const ov = buyOverlay();
  if (buyCurrent && ov && !ov.hidden) buyRecalc();
});
window.BUY = { open: buyOpen, close: buyClose, can: buyCanBuy, price: buyLotPrice };