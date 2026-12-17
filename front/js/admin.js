/*Панель админа*/
let adminList = [];

function adminAllowed() { return typeof isAdmin === "function" && isAdmin(); }
function adminSelfKey() {
	const s = loadSession();
	return s ? s.roleKey + ":" + (s.login || s.name || "") : "";
}
function adminEl(id) { return document.getElementById(id); }

function adminNote(msg, ok) {
	const note = adminEl("admin-note");
	if (!note) return;
	note.hidden = !msg;
	note.textContent = msg || "";
	note.classList.toggle("admin-note-ok", !!ok);
}

function adminIsAuthError(msg) { return /401|пароль/i.test(msg || ""); }

async function adminEnsure() {
	if (!window.API) { adminNote("Не загружен api.js."); return false; }
	if (!API.isOn()) {
		adminNote("Связь с сервером…");
		await API.sync();
	}
	if (!API.isOn()) {
		adminNote("Сервер недоступен: список и начисления недоступны.");
		return false;
	}
	if (typeof API.adminPassGet === "function" && API.adminPassGet()) return true;
	const pass = prompt("Пароль администрации:");
	if (!pass) return false;
	const r = await API.adminLogin(pass);
	if (r.error) { adminNote(r.error); return false; }
	return true;
}

function adminBuild() {
	if (adminEl("admin-fab")) return;

	const fab = document.createElement("button");
	fab.id = "admin-fab";
	fab.type = "button";
	fab.className = "admin-fab";
	fab.hidden = true;
	fab.textContent = "☧ Админ";
	fab.setAttribute("aria-label", "Открыть админ-панель");

	const panel = document.createElement("section");
	panel.id = "admin-panel";
	panel.className = "admin-panel";
	panel.hidden = true;
	panel.setAttribute("aria-label", "Админ-панель");
	panel.innerHTML =
		'<header class="admin-panel-head"><h2>Казна администрации</h2>' +
		'<button type="button" class="admin-panel-close" id="admin-close" aria-label="Закрыть">×</button></header>' +
		'<label class="auth-field"><span>Получатель</span><select id="admin-target"></select></label>' +
		'<p class="admin-panel-balance">Баланс: <b id="admin-balance">—</b></p>' +
		'<label class="auth-field"><span>Сумма, дукаты</span>' +
		'<input id="admin-amount" type="number" min="0.01" step="0.01" value="10"></label>' +
		'<div class="admin-panel-actions">' +
		'<button type="button" class="admin-btn" id="admin-give">Начислить</button>' +
		'<button type="button" class="admin-btn admin-btn--danger" id="admin-take">Списать</button>' +
		'</div>' +
		'<button type="button" class="admin-panel-reload" id="admin-reload">Обновить список из базы</button>' +
		'<p class="auth-error" id="admin-note" hidden></p>';

	document.body.append(fab, panel);

	fab.addEventListener("click", () => { panel.hidden ? adminOpen() : adminClose(); });
	adminEl("admin-close").addEventListener("click", adminClose);
	adminEl("admin-reload").addEventListener("click", () => adminLoad(false));
	adminEl("admin-target").addEventListener("change", adminShowBalance);
	adminEl("admin-give").addEventListener("click", () => adminApply(1));
	adminEl("admin-take").addEventListener("click", () => adminApply(-1));
	document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !panel.hidden) adminClose(); });
}

function adminShowBalance() {
	const target = adminEl("admin-target");
	const out = adminEl("admin-balance");
	if (!target || !out) return;
	const opt = target.options[target.selectedIndex];
	out.textContent = opt ? formatDucats(Number(opt.dataset.balance) || 0) : "—";
}

async function adminLoad(retry) {
	const target = adminEl("admin-target");
	if (!target) return;
	adminNote("");
	const self = adminSelfKey();
	const s = loadSession();
	const keep = target.value;
	target.innerHTML = "";

	const selfOpt = document.createElement("option");
	selfOpt.value = self;
	selfOpt.textContent = "Себе — " + (s ? s.name : "") + " (" + (s ? s.roleKey : "") + ")";
	selfOpt.dataset.balance = String(typeof walletBalance === "function" ? walletBalance() : 0);
	target.append(selfOpt);

	if (!window.API) { adminNote("Не загружен api.js."); adminShowBalance(); return; }
	if (!API.isOn()) { adminNote("Связь с сервером…"); await API.sync(); }
	if (!API.isOn()) {
		adminNote("Сервер недоступен: список и начисления недоступны.");
		adminShowBalance();
		return;
	}

	let r = await API.adminAccounts();
	if (r.error && adminIsAuthError(r.error) && !retry) {
		if (await adminEnsure()) return adminLoad(true);
	}
	if (r.error) { adminNote(r.error); adminShowBalance(); return; }

	adminList = r.accounts || [];
	adminList.forEach((a) => {
		if (a.ownerKey === self) { selfOpt.dataset.balance = String(a.balance); return; }
		const o = document.createElement("option");
		o.value = a.ownerKey;
		o.textContent = a.name + " · " + a.roleKey + (a.login ? " (" + a.login + ")" : "");
		o.dataset.balance = String(a.balance);
		target.append(o);
	});

	if (keep && Array.from(target.options).some((o) => o.value === keep)) target.value = keep;
	adminShowBalance();
}

function adminOpen() {
	if (!adminAllowed()) return;
	adminEl("admin-panel").hidden = false;
	adminEnsure().then((ok) => { if (ok) adminLoad(false); });
}
function adminClose() {
	const panel = adminEl("admin-panel");
	if (panel) panel.hidden = true;
}

async function adminApply(sign) {
	if (!adminAllowed()) return;
	const target = adminEl("admin-target");
	const amount = Number(adminEl("admin-amount").value);
	const key = target.value;
	if (!key) { adminNote("Выберите получателя."); return; }
	if (!Number.isFinite(amount) || amount <= 0) { adminNote("Сумма должна быть больше нуля."); return; }
	if (!(await adminEnsure())) return;

	const give = adminEl("admin-give"), take = adminEl("admin-take");
	give.disabled = true; take.disabled = true;

	let r = await API.adminBalance(key, sign * Math.round(amount * 100) / 100);
	if (r.error && adminIsAuthError(r.error)) {
		if (typeof API.adminPassClear === "function") API.adminPassClear();
		if (await adminEnsure()) r = await API.adminBalance(key, sign * Math.round(amount * 100) / 100);
	}

	give.disabled = false; take.disabled = false;
	if (r.error) { adminNote(r.error); return; }

	if (window.API) API.sync();

	await adminLoad(false);
	target.value = key;
	adminShowBalance();

	const opt = target.options[target.selectedIndex];
	adminNote((sign > 0 ? "Начислено " : "Списано ") + formatDucats(amount) +
		" → " + (opt ? opt.textContent : key), true);
}

function adminSync() {
	adminBuild();
	const allowed = adminAllowed();
	const fab = adminEl("admin-fab");
	if (fab) fab.hidden = !allowed;
	if (!allowed) adminClose();
}

document.addEventListener("DOMContentLoaded", adminSync);
window.addEventListener("session-changed", adminSync);
window.addEventListener("db-synced", () => {
	adminSync();
	const panel = adminEl("admin-panel");
	if (panel && !panel.hidden) adminLoad(false);
});