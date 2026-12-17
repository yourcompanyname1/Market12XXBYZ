package main

import (
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"flag"
	"log"
	"math"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"

	_ "modernc.org/sqlite"
)

var db *sql.DB

type Lot struct {
	ID        string   `json:"id"`
	Product   string   `json:"product"`
	Cat       string   `json:"cat"`
	Quantity  float64  `json:"quantity"`
	Unit      string   `json:"unit"`
	Price     *float64 `json:"price"`
	ExpiresAt string   `json:"expiresAt"`
	Seller    string   `json:"seller"`
	OwnerKey  string   `json:"ownerKey,omitempty"`
	Human     bool     `json:"human,omitempty"`
	Imperial  bool     `json:"imperial,omitempty"`
	Supply    int      `json:"supply"`
	Demand    int      `json:"demand"`
	Kind      string   `json:"kind,omitempty"`
}
type LedgerRow struct {
	Date string  `json:"date"`
	Text string  `json:"text"`
	Sum  float64 `json:"sum"`
}
type PurchaseRow struct {
	Date    string  `json:"date"`
	Product string  `json:"product"`
	Qty     float64 `json:"qty"`
	Unit    string  `json:"unit"`
	Cost    float64 `json:"cost"`
}
type ChronicleRow struct {
	At   int64  `json:"at"`
	Text string `json:"text"`
}
type Account struct {
	RoleKey string  `json:"roleKey"`
	Name    string  `json:"name"`
	Login   string  `json:"login"`
	License *string `json:"license"`
}
type adminAccountRow struct {
	OwnerKey string  `json:"ownerKey"`
	RoleKey  string  `json:"roleKey"`
	Name     string  `json:"name"`
	Login    string  `json:"login"`
	Balance  float64 `json:"balance"`
}

func nowMs() int64             { return time.Now().UnixMilli() }
func fmtNum(v float64) string  { return strconv.FormatFloat(v, 'f', -1, 64) }
func fmtDate(ms int64) string  { return time.UnixMilli(ms).Format("02.01.2006") }
func round2(v float64) float64 { return math.Round(v*100) / 100 }

func writeJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(v)
}
func fail(w http.ResponseWriter, code int, msg string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	json.NewEncoder(w).Encode(map[string]string{"error": msg})
}
func owner(r *http.Request) string { return r.Header.Get("X-Owner-Key") }

func isHuman(key string) bool {
	if key == "" || key == "imperial" || key == "seed" {
		return false
	}
	return !strings.HasPrefix(key, "npc:") && strings.Contains(key, ":")
}
func roleOf(key string) string {
	if i := strings.Index(key, ":"); i > 0 {
		return key[:i]
	}
	return key
}

const walletCreditSQL = `INSERT INTO wallets(owner_key,balance) VALUES(?,?)
 ON CONFLICT(owner_key) DO UPDATE SET balance=balance+excluded.balance`

func imperialPriceAt(minute int64) float64 {
	x := uint32(minute + 0x9e3779b9)
	x = (x ^ (x >> 16)) * 0x45d9f3b
	x = (x ^ (x >> 16)) * 0x45d9f3b
	x = x ^ (x >> 16)
	t := float64(x) / 4294967296.0
	return math.Round((3.6+t*0.8)*100) / 100
}

func ducatWordRU(n float64) string {
	abs := math.Abs(n)
	if abs != math.Floor(abs) {
		return "дуката"
	}
	d := int(abs) % 10
	h := int(abs) % 100
	if d == 1 && h != 11 {
		return "дукат"
	}
	if d >= 2 && d <= 4 && (h < 12 || h > 14) {
		return "дуката"
	}
	return "дукатов"
}
func moneyRU(v float64) string {
	s := strings.Replace(strconv.FormatFloat(v, 'f', -1, 64), ".", ",", 1)
	return s + " " + ducatWordRU(v)
}

func nameForKey(key string) string {
	switch {
	case key == "":
		return "неизвестный"
	case key == "imperial":
		return "Генерал Рябцев"
	case strings.HasPrefix(key, "npc:"):
		return key
	case strings.HasPrefix(key, "Эпарх:"):
		return "Эпарх"
	case strings.HasPrefix(key, "Легарий:"):
		return "Легарий"
	}
	if i := strings.Index(key, ":"); i > 0 {
		var name string
		if err := db.QueryRow(`SELECT name FROM accounts WHERE role_key=? AND login=?`,
			key[:i], key[i+1:]).Scan(&name); err == nil && name != "" {
			return name
		}
		return key[i+1:]
	}
	return key
}

const defaultAdminPass = "ГенералЛарпа67КорольСваги"

func adminPass() string {
	if p := os.Getenv("ADMIN_PASS"); p != "" {
		return p
	}
	return defaultAdminPass
}

func checkAdmin(r *http.Request) bool {
	return r.Header.Get("X-Admin-Pass") == adminPass()
}

func migrate() {
	stmts := []string{
		`CREATE TABLE IF NOT EXISTS goods(
		  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE NOT NULL,
		  category TEXT NOT NULL, unit TEXT NOT NULL, base_price REAL NOT NULL, origin TEXT)`,
		`CREATE TABLE IF NOT EXISTS lots(
		  id TEXT PRIMARY KEY, product TEXT NOT NULL, cat TEXT NOT NULL,
		  quantity REAL NOT NULL, unit TEXT NOT NULL, price REAL,
		  expires_at TEXT NOT NULL, seller_name TEXT NOT NULL, seller_key TEXT NOT NULL,
		  kind TEXT NOT NULL DEFAULT 'human', supply INTEGER DEFAULT 60, demand INTEGER DEFAULT 40,
		  created_at INTEGER NOT NULL DEFAULT 0)`,
		`CREATE TABLE IF NOT EXISTS wallets(
		  owner_key TEXT PRIMARY KEY, balance REAL NOT NULL DEFAULT 0)`,
		`CREATE TABLE IF NOT EXISTS ledger(
		  id INTEGER PRIMARY KEY AUTOINCREMENT, owner_key TEXT NOT NULL,
		  at INTEGER NOT NULL, text TEXT NOT NULL, sum REAL NOT NULL)`,
		`CREATE TABLE IF NOT EXISTS purchases(
		  id INTEGER PRIMARY KEY AUTOINCREMENT, buyer_key TEXT NOT NULL, lot_id TEXT,
		  product TEXT, qty REAL, unit TEXT, price REAL, cost REAL, at INTEGER NOT NULL)`,
		`CREATE TABLE IF NOT EXISTS chronicle(
		  id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, text TEXT NOT NULL)`,
		`CREATE TABLE IF NOT EXISTS accounts(
		  id INTEGER PRIMARY KEY AUTOINCREMENT,
		  role_key TEXT NOT NULL, name TEXT NOT NULL, login TEXT NOT NULL,
		  pass_hash TEXT NOT NULL, salt TEXT NOT NULL, license TEXT,
		  created_at INTEGER NOT NULL,
		  UNIQUE(role_key, login))`,
		`CREATE INDEX IF NOT EXISTS idx_ledger_owner ON ledger(owner_key, at DESC)`,
		`CREATE INDEX IF NOT EXISTS idx_purchases_buyer ON purchases(buyer_key, at DESC)`,
	}
	for _, s := range stmts {
		if _, err := db.Exec(s); err != nil {
			log.Fatal(err)
		}
	}
	db.Exec(`INSERT INTO lots(id,product,cat,quantity,unit,price,expires_at,seller_name,seller_key,kind,supply,demand,created_at)
	 VALUES('W-001','Пшеница казённая','food',1000000,'кг',NULL,'2027-01-31','Генерал Рябцев','imperial','imperial',90,60,?)
	 ON CONFLICT(id) DO NOTHING`, nowMs())
}

func newSalt() string {
	b := make([]byte, 8)
	if _, err := rand.Read(b); err != nil {
		return strconv.FormatInt(nowMs(), 10)
	}
	return hex.EncodeToString(b)
}
func hashPass(pass, salt string) string {
	h := sha256.Sum256([]byte(salt + ":" + pass))
	return hex.EncodeToString(h[:])
}

func insertLot(l Lot) error {
	_, err := db.Exec(`INSERT INTO lots(id,product,cat,quantity,unit,price,expires_at,seller_name,seller_key,kind,supply,demand,created_at)
	 VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)
	 ON CONFLICT(id) DO UPDATE SET quantity=excluded.quantity, price=excluded.price,
	 expires_at=excluded.expires_at, supply=excluded.supply, demand=excluded.demand`,
		l.ID, l.Product, l.Cat, l.Quantity, l.Unit, l.Price, l.ExpiresAt,
		l.Seller, l.OwnerKey, l.Kind, l.Supply, l.Demand, nowMs())
	return err
}

func queryLots() []Lot {
	out := []Lot{}
	rows, err := db.Query(`SELECT id,product,cat,quantity,unit,price,expires_at,
	 seller_name,seller_key,kind,supply,demand FROM lots ORDER BY created_at, id`)
	if err != nil {
		return out
	}
	defer rows.Close()
	for rows.Next() {
		var l Lot
		var price sql.NullFloat64
		if err := rows.Scan(&l.ID, &l.Product, &l.Cat, &l.Quantity, &l.Unit, &price, &l.ExpiresAt,
			&l.Seller, &l.OwnerKey, &l.Kind, &l.Supply, &l.Demand); err != nil {
			continue
		}
		if price.Valid {
			v := price.Float64
			l.Price = &v
		}
		l.Human = l.Kind == "human"
		l.Imperial = l.Kind == "imperial"
		out = append(out, l)
	}
	return out
}
func queryLedger(key string) []LedgerRow {
	out := []LedgerRow{}
	rows, err := db.Query(`SELECT at,text,sum FROM ledger WHERE owner_key=? ORDER BY at DESC, id DESC LIMIT 100`, key)
	if err != nil {
		return out
	}
	defer rows.Close()
	for rows.Next() {
		var at int64
		var r LedgerRow
		if rows.Scan(&at, &r.Text, &r.Sum) == nil {
			r.Date = fmtDate(at)
			out = append(out, r)
		}
	}
	return out
}
func queryPurchases(key string) []PurchaseRow {
	out := []PurchaseRow{}
	rows, err := db.Query(`SELECT at,product,qty,unit,cost FROM purchases WHERE buyer_key=? ORDER BY at DESC, id DESC LIMIT 100`, key)
	if err != nil {
		return out
	}
	defer rows.Close()
	for rows.Next() {
		var at int64
		var r PurchaseRow
		if rows.Scan(&at, &r.Product, &r.Qty, &r.Unit, &r.Cost) == nil {
			r.Date = fmtDate(at)
			out = append(out, r)
		}
	}
	return out
}
func queryChronicle() []ChronicleRow {
	out := []ChronicleRow{}
	rows, err := db.Query(`SELECT at,text FROM chronicle ORDER BY at DESC, id DESC LIMIT 40`)
	if err != nil {
		return out
	}
	defer rows.Close()
	for rows.Next() {
		var r ChronicleRow
		if rows.Scan(&r.At, &r.Text) == nil {
			out = append(out, r)
		}
	}
	return out
}
func addLedger(key, text string, sum float64) {
	db.Exec(`INSERT INTO ledger(owner_key,at,text,sum) VALUES(?,?,?,?)`, key, nowMs(), text, sum)
}
func addChronicle(text string) {
	db.Exec(`INSERT INTO chronicle(at,text) VALUES(?,?)`, nowMs(), text)
}
func walletFor(key string) float64 {
	var bal float64
	err := db.QueryRow(`SELECT balance FROM wallets WHERE owner_key=?`, key).Scan(&bal)
	if err == sql.ErrNoRows {
		bal = 100
		db.Exec(`INSERT INTO wallets(owner_key,balance) VALUES(?,?)`, key, bal)
		addLedger(key, "Начальный капитал гильдии купцов", bal)
	}
	return bal
}

func stateFor(key string) map[string]any {
	st := map[string]any{
		"lots":      queryLots(),
		"chronicle": queryChronicle(),
		"ledger":    []LedgerRow{},
		"purchases": []PurchaseRow{},
		"wallet":    0,
	}
	if isHuman(key) {
		st["wallet"] = walletFor(key)
		st["ledger"] = queryLedger(key)
		st["purchases"] = queryPurchases(key)
	}
	return st
}

func hState(w http.ResponseWriter, r *http.Request) { writeJSON(w, stateFor(owner(r))) }

var registerRoles = map[string]bool{"Астой": true, "Федот": true}

func hRegister(w http.ResponseWriter, r *http.Request) {
	var in struct {
		RoleKey string  `json:"roleKey"`
		Name    string  `json:"name"`
		Login   string  `json:"login"`
		Pass    string  `json:"pass"`
		License *string `json:"license"`
	}
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		fail(w, 400, "bad json")
		return
	}
	if !registerRoles[in.RoleKey] {
		fail(w, 400, "регистрация доступна только ролям Астой и Федот")
		return
	}
	if in.Name == "" || in.Login == "" || in.Pass == "" {
		fail(w, 400, "имя, логин и пароль обязательны")
		return
	}
	var n int
	db.QueryRow(`SELECT count(*) FROM accounts WHERE role_key=? AND login=?`, in.RoleKey, in.Login).Scan(&n)
	if n > 0 {
		fail(w, 409, "такой логин уже занят в этой роли")
		return
	}
	salt := newSalt()
	_, err := db.Exec(`INSERT INTO accounts(role_key,name,login,pass_hash,salt,license,created_at)
	 VALUES(?,?,?,?,?,?,?)`,
		in.RoleKey, in.Name, in.Login, hashPass(in.Pass, salt), salt, in.License, nowMs())
	if err != nil {
		if strings.Contains(err.Error(), "UNIQUE") {
			fail(w, 409, "такой логин уже занят в этой роли")
			return
		}
		fail(w, 500, err.Error())
		return
	}
	writeJSON(w, Account{RoleKey: in.RoleKey, Name: in.Name, Login: in.Login, License: in.License})
}

func hLogin(w http.ResponseWriter, r *http.Request) {
	var in struct {
		RoleKey string `json:"roleKey"`
		Login   string `json:"login"`
		Pass    string `json:"pass"`
	}
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		fail(w, 400, "bad json")
		return
	}
	var name, passHash, salt string
	var license sql.NullString
	err := db.QueryRow(`SELECT name, pass_hash, salt, license FROM accounts WHERE role_key=? AND login=?`,
		in.RoleKey, in.Login).Scan(&name, &passHash, &salt, &license)
	if err != nil || hashPass(in.Pass, salt) != passHash {
		fail(w, 401, "неверный логин или пароль")
		return
	}
	acc := Account{RoleKey: in.RoleKey, Name: name, Login: in.Login}
	if license.Valid {
		s := license.String
		acc.License = &s
	}
	writeJSON(w, acc)
}

func hAccounts(w http.ResponseWriter, r *http.Request) {
	out := []Account{}
	rows, err := db.Query(`SELECT role_key, name, login, license FROM accounts ORDER BY created_at`)
	if err != nil {
		writeJSON(w, out)
		return
	}
	defer rows.Close()
	for rows.Next() {
		var a Account
		var lic sql.NullString
		if rows.Scan(&a.RoleKey, &a.Name, &a.Login, &lic) == nil {
			if lic.Valid {
				s := lic.String
				a.License = &s
			}
			out = append(out, a)
		}
	}
	writeJSON(w, out)
}

func hAccountsImport(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Accounts []struct {
			RoleKey string  `json:"roleKey"`
			Name    string  `json:"name"`
			Login   string  `json:"login"`
			Pass    string  `json:"pass"`
			License *string `json:"license"`
		} `json:"accounts"`
	}
	json.NewDecoder(r.Body).Decode(&body)
	count := 0
	for _, a := range body.Accounts {
		if !registerRoles[a.RoleKey] || a.Login == "" || a.Name == "" {
			continue
		}
		salt := newSalt()
		res, err := db.Exec(`INSERT INTO accounts(role_key,name,login,pass_hash,salt,license,created_at)
		 VALUES(?,?,?,?,?,?,?) ON CONFLICT(role_key,login) DO NOTHING`,
			a.RoleKey, a.Name, a.Login, hashPass(a.Pass, salt), salt, a.License, nowMs())
		if err == nil {
			if n, _ := res.RowsAffected(); n > 0 {
				count++
			}
		}
	}
	writeJSON(w, map[string]int{"count": count})
}

func hLots(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		fail(w, 405, "method")
		return
	}
	key := owner(r)
	if !isHuman(key) {
		fail(w, 401, "войдите как продавец")
		return
	}
	if roleOf(key) != "Астой" {
		fail(w, 403, "выставлять товары может только продавец")
		return
	}
	var l Lot
	if err := json.NewDecoder(r.Body).Decode(&l); err != nil {
		fail(w, 400, "bad json")
		return
	}
	if l.Product == "" || l.Quantity <= 0 || len(l.ExpiresAt) != 10 {
		fail(w, 400, "неверные данные лота")
		return
	}
	if l.Price != nil && *l.Price <= 0 {
		fail(w, 400, "цена должна быть больше нуля")
		return
	}
	if l.ID == "" {
		l.ID = "H-" + strconv.FormatInt(nowMs(), 10)
	}
	l.Kind, l.OwnerKey, l.Human = "human", key, true
	if err := insertLot(l); err != nil {
		fail(w, 500, err.Error())
		return
	}
	addLedger(key, "Выставлен лот «"+l.Product+"»", 0)
	writeJSON(w, stateFor(key))
}

func hLotByID(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimPrefix(r.URL.Path, "/api/lots/")
	key := owner(r)
	var sk, product string
	if err := db.QueryRow(`SELECT seller_key, product FROM lots WHERE id=?`, id).Scan(&sk, &product); err != nil || sk != key {
		fail(w, 403, "лот не ваш")
		return
	}
	switch r.Method {
	case http.MethodPatch:
		var p map[string]any
		json.NewDecoder(r.Body).Decode(&p)
		if v, ok := p["price"]; ok {
			f, ok := v.(float64)
			if !ok || f <= 0 {
				fail(w, 400, "цена должна быть больше нуля")
				return
			}
			db.Exec(`UPDATE lots SET price=? WHERE id=?`, round2(f), id)
		}
		if v, ok := p["quantity"]; ok {
			f, ok := v.(float64)
			if !ok || f < 0 {
				fail(w, 400, "количество не может быть отрицательным")
				return
			}
			db.Exec(`UPDATE lots SET quantity=? WHERE id=?`, round2(f), id)
		}
		if v, ok := p["expiresAt"]; ok {
			s, ok := v.(string)
			if !ok || len(s) != 10 || s < time.Now().Format("2006-01-02") {
				fail(w, 400, "срок годности должен быть в будущем")
				return
			}
			db.Exec(`UPDATE lots SET expires_at=? WHERE id=?`, s, id)
		}
	case http.MethodDelete:
		db.Exec(`DELETE FROM lots WHERE id=?`, id)
		addLedger(key, "Снят с торга лот «"+product+"»", 0)
	default:
		fail(w, 405, "method")
		return
	}
	writeJSON(w, stateFor(key))
}

func hBuy(w http.ResponseWriter, r *http.Request) {
	key := owner(r)
	if !isHuman(key) {
		fail(w, 401, "войдите, чтобы покупать")
		return
	}
	if roleOf(key) != "Федот" {
		fail(w, 403, "покупать может только покупатель")
		return
	}
	var req struct {
		LotID string  `json:"lotId"`
		Qty   float64 `json:"qty"`
	}
	json.NewDecoder(r.Body).Decode(&req)
	if req.Qty <= 0 {
		fail(w, 400, "количество должно быть больше нуля")
		return
	}

	buyerName := nameForKey(key)

	tx, err := db.Begin()
	if err != nil {
		fail(w, 500, err.Error())
		return
	}
	defer tx.Rollback()

	var q float64
	var priceN sql.NullFloat64
	var product, unit, sk, kind, expires, sellerName string
	err = tx.QueryRow(`SELECT quantity, price, product, unit, seller_key, kind, expires_at, seller_name FROM lots WHERE id=?`, req.LotID).
		Scan(&q, &priceN, &product, &unit, &sk, &kind, &expires, &sellerName)
	if err != nil {
		fail(w, 404, "лот не найден")
		return
	}
	if sk == key {
		fail(w, 400, "нельзя купить свой лот")
		return
	}
	if expires < time.Now().Format("2006-01-02") {
		fail(w, 400, "лот просрочен")
		return
	}
	if req.Qty > q {
		fail(w, 400, "в лоте только "+fmtNum(q)+" "+unit)
		return
	}
	price := 0.0
	if priceN.Valid {
		price = priceN.Float64
	}
	if kind == "imperial" {
		price = imperialPriceAt(nowMs() / 60000)
	}
	if price <= 0 {
		fail(w, 400, "у лота не задана цена")
		return
	}
	cost := round2(req.Qty * price)

	var bal float64
	err = tx.QueryRow(`SELECT balance FROM wallets WHERE owner_key=?`, key).Scan(&bal)
	if err == sql.ErrNoRows {
		bal = 100
		tx.Exec(`INSERT INTO wallets(owner_key,balance) VALUES(?,?)`, key, bal)
		tx.Exec(`INSERT INTO ledger(owner_key,at,text,sum) VALUES(?,?,?,?)`, key, nowMs(), "Начальный капитал гильдии купцов", bal)
	} else if err != nil {
		fail(w, 500, err.Error())
		return
	}
	if bal < cost {
		fail(w, 400, "не хватает дукатов: нужно "+moneyRU(cost))
		return
	}

	if _, e := tx.Exec(`UPDATE wallets SET balance=balance-? WHERE owner_key=?`, cost, key); e != nil {
		fail(w, 500, e.Error())
		return
	}
	if isHuman(sk) {
		if _, e := tx.Exec(walletCreditSQL, sk, cost); e != nil {
			fail(w, 500, e.Error())
			return
		}
		tx.Exec(`INSERT INTO ledger(owner_key,at,text,sum) VALUES(?,?,?,?)`, sk, nowMs(),
			"Продажа «"+product+"», "+fmtNum(req.Qty)+" "+unit+" — "+buyerName, cost)
	}
	tx.Exec(`INSERT INTO ledger(owner_key,at,text,sum) VALUES(?,?,?,?)`, key, nowMs(),
		"Покупка «"+product+"», "+fmtNum(req.Qty)+" "+unit, -cost)
	tx.Exec(`INSERT INTO purchases(buyer_key,lot_id,product,qty,unit,price,cost,at) VALUES(?,?,?,?,?,?,?,?)`,
		key, req.LotID, product, req.Qty, unit, price, cost, nowMs())
	tx.Exec(`UPDATE lots SET quantity=quantity-? WHERE id=?`, req.Qty, req.LotID)
	tx.Exec(`INSERT INTO chronicle(at,text) VALUES(?,?)`, nowMs(),
		buyerName+" купил у "+sellerName+" "+fmtNum(req.Qty)+" "+unit+
			" «"+product+"» за "+moneyRU(cost))
	if err := tx.Commit(); err != nil {
		fail(w, 500, err.Error())
		return
	}
	writeJSON(w, stateFor(key))
}

func hNpcLots(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Lots []Lot `json:"lots"`
	}
	json.NewDecoder(r.Body).Decode(&body)
	for _, l := range body.Lots {
		l.Kind = "npc"
		if l.OwnerKey == "" {
			l.OwnerKey = "npc"
		}
		insertLot(l)
	}
	writeJSON(w, map[string]bool{"ok": true})
}

func hNpcTrade(w http.ResponseWriter, r *http.Request) {
	var t struct {
		LotID      string  `json:"lotId"`
		Qty        float64 `json:"qty"`
		Cost       float64 `json:"cost"`
		BuyerName  string  `json:"buyerName"`
		SellerName string  `json:"sellerName"`
		BuyerKey   string  `json:"buyerKey"`
	}
	if err := json.NewDecoder(r.Body).Decode(&t); err != nil {
		fail(w, 400, "bad json")
		return
	}
	if t.Qty <= 0 {
		fail(w, 400, "количество должно быть больше нуля")
		return
	}
	var q, price float64
	var priceN sql.NullFloat64
	var sk, kind, product, unit, sellerName, expires string
	err := db.QueryRow(`SELECT quantity, price, seller_key, kind, product, unit, seller_name, expires_at FROM lots WHERE id=?`, t.LotID).
		Scan(&q, &priceN, &sk, &kind, &product, &unit, &sellerName, &expires)
	if err != nil {
		fail(w, 404, "лот не найден")
		return
	}
	if expires < time.Now().Format("2006-01-02") {
		writeJSON(w, map[string]any{"ok": true, "qty": 0, "cost": 0})
		return
	}
	qty := math.Min(t.Qty, q)
	if qty <= 0 {
		writeJSON(w, map[string]any{"ok": true, "qty": 0, "cost": 0})
		return
	}
	if priceN.Valid {
		price = priceN.Float64
	}
	if kind == "imperial" {
		price = imperialPriceAt(nowMs() / 60000)
	}
	cost := round2(qty * price)

	sName := sellerName
	if sName == "" {
		sName = t.SellerName
	}
	if sName == "" {
		sName = nameForKey(sk)
	}

	db.Exec(`UPDATE lots SET quantity=MAX(0, quantity-?) WHERE id=?`, qty, t.LotID)
	if isHuman(sk) {
		db.Exec(walletCreditSQL, sk, cost)
		addLedger(sk, "Продажа «"+product+"», "+fmtNum(qty)+" "+unit+" — "+t.BuyerName, cost)
	}
	db.Exec(`INSERT INTO purchases(buyer_key,lot_id,product,qty,unit,price,cost,at) VALUES(?,?,?,?,?,?,?,?)`,
		t.BuyerKey, t.LotID, product, qty, unit, price, cost, nowMs())
	addChronicle(t.BuyerName + " купил у " + sName + " " + fmtNum(qty) + " " + unit +
		" «" + product + "» за " + moneyRU(cost))
	writeJSON(w, map[string]any{"ok": true, "qty": qty, "cost": cost})
}

func hNpcLeave(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Keys []string `json:"keys"`
	}
	json.NewDecoder(r.Body).Decode(&body)
	for _, k := range body.Keys {
		if strings.HasPrefix(k, "npc:") {
			db.Exec(`DELETE FROM lots WHERE seller_key=? AND kind='npc'`, k)
		}
	}
	writeJSON(w, map[string]bool{"ok": true})
}

func hAdminLogin(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Pass string `json:"pass"`
	}
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil || in.Pass != adminPass() {
		fail(w, 401, "неверный пароль администратора")
		return
	}
	writeJSON(w, map[string]bool{"ok": true})
}

func hAdminAccounts(w http.ResponseWriter, r *http.Request) {
	if !checkAdmin(r) {
		fail(w, 401, "требуется пароль администрации")
		return
	}
	out := []adminAccountRow{}
	seen := map[string]bool{}

	rows, err := db.Query(`SELECT a.role_key, a.name, a.login, COALESCE(w.balance, 0)
		FROM accounts a LEFT JOIN wallets w ON w.owner_key = a.role_key || ':' || a.login
		ORDER BY a.role_key, a.name`)
	if err == nil {
		for rows.Next() {
			var x adminAccountRow
			if rows.Scan(&x.RoleKey, &x.Name, &x.Login, &x.Balance) == nil {
				x.OwnerKey = x.RoleKey + ":" + x.Login
				seen[x.OwnerKey] = true
				out = append(out, x)
			}
		}
		rows.Close()
	}

	type pendingRow struct {
		key string
		bal float64
	}
	var extra []pendingRow

	rows2, err := db.Query(`SELECT owner_key, balance FROM wallets ORDER BY owner_key`)
	if err == nil {
		for rows2.Next() {
			var k string
			var b float64
			if rows2.Scan(&k, &b) == nil && !seen[k] && isHuman(k) {
				extra = append(extra, pendingRow{key: k, bal: b})
			}
		}
		rows2.Close()
	}
	for _, p := range extra {
		out = append(out, adminAccountRow{
			OwnerKey: p.key, RoleKey: roleOf(p.key), Name: nameForKey(p.key), Balance: p.bal,
		})
	}
	writeJSON(w, map[string]any{"accounts": out})
}

func hAdminBalance(w http.ResponseWriter, r *http.Request) {
	if !checkAdmin(r) {
		fail(w, 401, "требуется пароль администрации")
		return
	}
	actor := owner(r)
	actorName := nameForKey(actor)
	if actor == "" {
		actorName = "администрация"
	}
	var in struct {
		TargetKey string  `json:"targetKey"`
		OwnerKey  string  `json:"ownerKey"`
		Delta     float64 `json:"delta"`
	}
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		fail(w, 400, "bad json")
		return
	}
	target := strings.TrimSpace(in.TargetKey)
	if target == "" {
		target = strings.TrimSpace(in.OwnerKey)
	}
	if target == "" {
		fail(w, 400, "не указан получатель")
		return
	}
	if in.Delta == 0 {
		fail(w, 400, "сумма должна быть не нулевой")
		return
	}
	delta := round2(in.Delta)

	targetName := nameForKey(target)

	tx, err := db.Begin()
	if err != nil {
		fail(w, 500, err.Error())
		return
	}
	defer tx.Rollback()

	var bal float64
	err = tx.QueryRow(`SELECT balance FROM wallets WHERE owner_key=?`, target).Scan(&bal)
	if err == sql.ErrNoRows {
		if delta < 0 {
			fail(w, 400, "у участника ещё нет кошелька")
			return
		}
		bal = 0
		if _, e := tx.Exec(`INSERT INTO wallets(owner_key,balance) VALUES(?,0)`, target); e != nil {
			fail(w, 500, e.Error())
			return
		}
	} else if err != nil {
		fail(w, 500, err.Error())
		return
	}

	next := round2(bal + delta)
	if next < 0 {
		fail(w, 400, "нельзя списать больше остатка: доступно "+moneyRU(bal))
		return
	}
	if _, e := tx.Exec(`UPDATE wallets SET balance=? WHERE owner_key=?`, next, target); e != nil {
		fail(w, 500, e.Error())
		return
	}

	text := "Начисление от администрации"
	word := "начисление"
	if delta < 0 {
		text = "Списание администрацией"
		word = "списание"
	}
	if _, e := tx.Exec(`INSERT INTO ledger(owner_key,at,text,sum) VALUES(?,?,?,?)`, target, nowMs(), text+" — "+actorName, delta); e != nil {
		fail(w, 500, e.Error())
		return
	}
	tx.Exec(`INSERT INTO chronicle(at,text) VALUES(?,?)`, nowMs(),
		"Казна: "+word+" "+moneyRU(math.Abs(delta))+" · "+actorName+" → "+targetName)

	if err := tx.Commit(); err != nil {
		fail(w, 500, err.Error())
		return
	}
	writeJSON(w, map[string]any{"ok": true, "ownerKey": target, "balance": next})
}

func main() {
	dbPath := flag.String("db", "market.db", "файл SQLite")
	dir := flag.String("dir", "../front", "каталог фронта")
	addr := flag.String("addr", ":8080", "адрес")
	flag.Parse()

	var err error
	dsn := "file:" + *dbPath + "?_pragma=busy_timeout(5000)&_pragma=foreign_keys(1)"
	db, err = sql.Open("sqlite", dsn)
	if err != nil {
		log.Fatal(err)
	}
	db.SetMaxOpenConns(1)
	if err := db.Ping(); err != nil {
		log.Fatal("SQLite недоступен: ", err)
	}
	migrate()

	mux := http.NewServeMux()
	mux.HandleFunc("/api/state", hState)
	mux.HandleFunc("/api/lots", hLots)
	mux.HandleFunc("/api/lots/", hLotByID)
	mux.HandleFunc("/api/buy", hBuy)
	mux.HandleFunc("/api/npc/lots", hNpcLots)
	mux.HandleFunc("/api/npc/trade", hNpcTrade)
	mux.HandleFunc("/api/npc/leave", hNpcLeave)
	mux.HandleFunc("/api/register", hRegister)
	mux.HandleFunc("/api/login", hLogin)
	mux.HandleFunc("/api/accounts", hAccounts)
	mux.HandleFunc("/api/accounts/import", hAccountsImport)
	mux.HandleFunc("/api/admin/login", hAdminLogin)
	mux.HandleFunc("/api/admin/accounts", hAdminAccounts)
	mux.HandleFunc("/api/admin/balance", hAdminBalance)
	mux.Handle("/", http.FileServer(http.Dir(*dir)))

	handler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		p := r.URL.Path
		if strings.HasSuffix(p, ".css") || strings.HasSuffix(p, ".js") || strings.HasSuffix(p, ".html") {
			w.Header().Set("Cache-Control", "no-store, must-revalidate")
		}
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, X-Owner-Key, X-Admin-Pass")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS")
		if r.Method == http.MethodOptions {
			w.WriteHeader(204)
			return
		}
		mux.ServeHTTP(w, r)
	})
	log.Println("Рынок на http://localhost" + *addr + " (SQLite: " + *dbPath + ")")
	log.Fatal(http.ListenAndServe(*addr, handler))
}
