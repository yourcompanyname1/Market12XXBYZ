// Мост к Go-бэкенду; без сервера рынок живёт в localStorage.
const API_BASE = location.port === "8080" ? "" : "http://localhost:8080";
const TOKEN_KEY = "konstantinopol.token";

const API = {
  online: false,
  token: null,

  async req(method, path, body) {
    const headers = { "Content-Type": "application/json" };
    if (this.token) headers.Authorization = "Bearer " + this.token;
    const res = await fetch(API_BASE + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store"
    });
    let data = null;
    try { data = await res.json(); } catch (e) {}
    if (!res.ok) throw new Error((data && data.error) || ("HTTP " + res.status));
    return data;
  },

  async init() {
    try { this.token = localStorage.getItem(TOKEN_KEY); } catch (e) { this.token = null; }
    try {
      const res = await fetch(API_BASE + "/api/health", { cache: "no-store" });
      this.online = res.ok;
    } catch (e) { this.online = false; }
  },

  // База -> localStorage.
  async hydrate() {
    if (!this.online) return;

    if (this.token) {
      try {
        const s = await this.req("GET", "/api/session");
        localStorage.setItem("konstantinopol.session", JSON.stringify(s));
      } catch (e) {
        this.token = null;
        try {
          localStorage.removeItem(TOKEN_KEY);
          localStorage.removeItem("konstantinopol.session");
        } catch (e2) {}
      }
    }

    try {
      localStorage.setItem("konstantinopol.lots", JSON.stringify(await this.req("GET", "/api/lots")));
    } catch (e) {}

    try {
      localStorage.setItem("konstantinopol.npcs", JSON.stringify(await this.req("GET", "/api/npcs")));
    } catch (e) {}

    if (this.token) {
      try {
        const entries = await this.req("GET", "/api/ledger");
        const s = JSON.parse(localStorage.getItem("konstantinopol.session") || "null");
        if (s) {
          localStorage.setItem("konstantinopol.ledger." + s.roleKey + ":" + (s.login || s.name || ""), JSON.stringify(entries));
        }
      } catch (e) {}
    }
  },

  async auth(kind, payload) {
    const path = kind === "register" ? "/api/auth/register" : kind === "code" ? "/api/auth/code" : "/api/auth/login";
    const data = await this.req("POST", path, payload);
    this.token = data.token;
    try { localStorage.setItem(TOKEN_KEY, data.token); } catch (e) {}
    return data.session;
  },

  logout() {
    if (!this.online) return;
    this.req("DELETE", "/api/session").catch(() => {});
    this.token = null;
    try { localStorage.removeItem(TOKEN_KEY); } catch (e) {}
  },

  createLot(lot) {
    if (!this.online) return;
    this.req("POST", "/api/lots", {
      Product: lot.product, Cat: lot.cat, Unit: lot.unit, ExpiresAt: lot.expiresAt,
      PricePer: lot.pricePer || "", Quantity: lot.quantity, Price: lot.price,
      Supply: lot.supply, Demand: lot.demand
    }).catch((e) => console.warn("лот не записан:", e.message));
  },

  createNpc(npc) {
    if (!this.online) return;
    this.req("POST", "/api/npcs", { Name: npc.name, Role: npc.role, Location: npc.location })
      .catch((e) => console.warn("участник не записан:", e.message));
  },

  putLedger(entries) {
    if (!this.online || !this.token) return;
    this.req("PUT", "/api/ledger", { Entries: entries }).catch((e) => console.warn("свиток не записан:", e.message));
  },

  async clearDb() {
    if (!this.online) return;
    await this.req("DELETE", "/api/db");
    await this.hydrate();
  }
};