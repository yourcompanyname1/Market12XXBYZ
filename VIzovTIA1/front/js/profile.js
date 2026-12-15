// ================= СТРАНИЦА ПРОФИЛЯ =================
function profileSet(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = value;
}
function profileMoney(n) { return typeof formatDucats === "function" ? formatDucats(n) : String(n); }
function profileRenderList(listId, noteId, rows, emptyText) {
  const ul = document.getElementById(listId);
  const note = document.getElementById(noteId);
  if (!ul) return;
  ul.innerHTML = "";
  if (!rows.length) { if (note) { note.hidden = false; note.textContent = emptyText; } return; }
  if (note) note.hidden = true;
  rows.forEach((r) => {
    const li = document.createElement("li");
    const time = document.createElement("time"); time.textContent = r.date;
    const text = document.createElement("span"); text.textContent = r.text;
    const sum = document.createElement("span");
    sum.className = "sum " + (r.sum >= 0 ? "plus" : "minus");
    sum.textContent = (r.sum >= 0 ? "+" : "−") + profileMoney(Math.abs(r.sum));
    li.append(time, text, sum);
    ul.append(li);
  });
}
function fillProfile() {
  const p = typeof currentProfile === "function"
    ? currentProfile()
    : { name: "Гость", role: "не выбран", balance: 0, seal: "—", row: "—", license: null, roleKey: null };

  profileSet("p-name", p.name);
  profileSet("p-role", p.role);
  profileSet("p-seal", p.seal);
  profileSet("p-row", p.row);
  profileSet("p-balance", profileMoney(p.balance));

  const lic = document.getElementById("p-license-line");
  if (lic) { lic.hidden = !p.license; if (p.license) profileSet("p-license", p.license); }

  const logout = document.getElementById("p-logout");
  if (logout) {
    logout.hidden = !p.roleKey;
    logout.onclick = () => { clearSession(); fillProfile(); };
  }

  const guestNote = document.getElementById("p-guest-note");
  if (guestNote) {
    guestNote.hidden = !!p.roleKey;
    if (!p.roleKey) guestNote.textContent = "Свиток пуст: войдите или зарегистрируйтесь на рынке, чтобы увидеть свои записи.";
  }

  const lotsBox = document.getElementById("p-lots");
  if (lotsBox) lotsBox.innerHTML = "";
  if (window.TRADE && typeof TRADE.renderProfile === "function") {
    TRADE.renderProfile();
  } else {
    const note = document.getElementById("p-lots-note");
    if (note) {
      note.hidden = false;
      note.textContent = p.roleKey ? "Лоты появятся, когда продавец выставит товар на торг." : "Лотов нет.";
    }
  }

  const ledger = (p.roleKey && typeof loadLedger === "function") ? loadLedger() : [];
  profileRenderList("p-ledger", "p-ledger-note", ledger,
    p.roleKey ? "Записей нет: свиток заполнится после первой сделки." : "Записей нет.");

  const purchases = (p.roleKey && typeof loadPurchases === "function") ? loadPurchases() : [];
  profileRenderList("p-purchases", "p-purchases-note",
    purchases.map((x) => ({ date: x.date, text: x.product + ", " + x.qty + " " + x.unit, sum: -Math.abs(x.cost) })),
    p.roleKey ? "Покупок нет: зайдите в торговые ряды и купите товар за свои дукаты." : "Покупок нет.");
}
document.addEventListener("DOMContentLoaded", fillProfile);
window.addEventListener("db-synced", fillProfile);