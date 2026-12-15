// ================= ПОКУПКА ТОВАРА ПОКУПАТЕЛЕМ =================
let buyCurrent = null;

function buyCanBuy() { return !!loadSession(); }
function buyOwnerKey() {
  const s = loadSession();
  return s ? s.roleKey + ":" + (s.login || s.name || "") : null;
}
function buyLotPrice(lot) { return lot.imperial ? imperialStateNow().price : (Number(lot.price) || 0); }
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
        '<input id="buy-qty" type="number" min="1" step="1" value="1" autocomplete="off"></label>' +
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
  const input = ov.querySelector("#buy-qty");
  const max = Math.max(0, Math.floor(buyCurrent.quantity));
  let qty = Number(input.value);
  if (!Number.isFinite(qty) || qty < 1) qty = 1;
  if (qty > max) qty = max;
  const price = buyLotPrice(buyCurrent);
  const total = Math.round(qty * price * 100) / 100;
  ov.querySelector("#buy-unit-price").textContent = formatDucats(price) + " за " + buyCurrent.unit;
  ov.querySelector("#buy-total").textContent = formatDucats(total);
  ov.querySelector("#buy-balance").textContent = formatDucats(buyWallet());
  const err = ov.querySelector("#buy-error");
  const enough = buyWallet() >= total;
  ov.querySelector("#buy-confirm").disabled = !enough || max <= 0;
  if (!enough) {
    err.hidden = false;
    err.textContent = "Не хватает дукатов: нужно " + formatDucats(total) + ", у вас " + formatDucats(buyWallet()) + ".";
  } else err.hidden = true;
}
function buyOpen(lot) {
    if (!buyCanBuy()) { alert("Войдите на рынок под любой ролью, чтобы покупать."); return; }
  if (lot.ownerKey && lot.ownerKey === buyOwnerKey()) { alert("Это ваш лот — у самого себя не покупают."); return; }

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
  qty.max = String(Math.max(1, Math.floor(lot.quantity)));
  qty.value = "1";
  qty.oninput = buyRecalc;
  ov.querySelector("#buy-confirm").onclick = buyConfirm;
  ov.hidden = false;
  refreshBodyLock();
  buyRecalc();
  qty.focus();
}
function buyClose() {
  const ov = buyOverlay();
  if (ov) ov.hidden = true;
  buyCurrent = null;
  refreshBodyLock();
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
window.BUY = { open: buyOpen, can: buyCanBuy };