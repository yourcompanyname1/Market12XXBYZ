// Страница профиля. Данные участника — из той же сессии, что и на главной.

const LEDGER = [
  { date: "08.12.2026", text: "Продажа пшеницы, 12 мер",           sum: 48 },
  { date: "07.12.2026", text: "Пошлина эпарха за место в ряду",    sum: -10 },
  { date: "06.12.2026", text: "Закупка зерна у фракийского купца", sum: -160 },
  { date: "05.12.2026", text: "Продажа вина, 6 амфор",             sum: 54 },
  { date: "04.12.2026", text: "Поверка мер и печатей",             sum: -6 }
];

function fillProfile() {
  const p = currentProfile();

  document.querySelector("#p-name").textContent = p.name;
  document.querySelector("#p-role").textContent = p.role;
  document.querySelector("#p-seal").textContent = p.seal;
  document.querySelector("#p-row").textContent = p.row;
  document.querySelector("#p-balance").textContent = formatMoney(p.balance);

  const licenseLine = document.querySelector("#p-license-line");
  if (p.license) {
    licenseLine.hidden = false;
    document.querySelector("#p-license").textContent = p.license;
  } else {
    licenseLine.hidden = true;
  }

  const logout = document.querySelector("#p-logout");
  logout.hidden = !p.roleKey;
  logout.addEventListener("click", () => {
    clearSession();
    fillProfile();
  });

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
    return;
  }

  guestNote.hidden = true;
  ledgerNote.hidden = true;

  if (p.role === "продавец") {
    lotsNote.hidden = true;
    renderLot(WHEAT_LOT, "#p-lots");
    lotsBox.classList.add("lot--corner");
  } else {
    lotsNote.hidden = false;
    lotsNote.textContent = "У участника пока нет лотов на ряду. Лоты появятся, когда он выставит товар на торг.";
  }

  ledger.innerHTML = "";
  LEDGER.forEach((entry) => {
    const li = document.createElement("li");

    const time = document.createElement("time");
    time.textContent = entry.date;

    const text = document.createElement("span");
    text.textContent = entry.text;

    const sum = document.createElement("span");
    sum.className = "sum " + (entry.sum >= 0 ? "plus" : "minus");
    sum.textContent = (entry.sum >= 0 ? "+" : "−") + Math.abs(entry.sum) + " ном.";

    li.append(time, text, sum);
    ledger.append(li);
  });
}

document.addEventListener("DOMContentLoaded", fillProfile);