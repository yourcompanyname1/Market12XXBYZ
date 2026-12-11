package main

import (
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"flag"
	"fmt"
	"log"
	"net/http"
	"os"
	"strings"
	"time"

	_ "modernc.org/sqlite"
)

// Роли: кириллица фронтенда <-> латиница БД.
var roleToDB = map[string]string{"Эпарх": "eparch", "Легарий": "legariy", "Астой": "astoy", "Федот": "fedot"}

const devCode = "TEREM-6734"
const sellerStartBalance = 10.0

type User struct {
	ID       int64
	Login    string
	Name     string
	RoleKey  string
	License  string
	Balance  float64
	Imperial bool
}

func main() {
	addr := flag.String("addr", ":8080", "адрес HTTP-сервера")
	front := flag.String("front", "../frontend", "папка фронтенда")
	dbPath := flag.String("db", "market.db", "файл SQLite")
	flag.Parse()

	// PRAGMA в DSN: действует на все соединения пула.
	db, err := sql.Open("sqlite", *dbPath+"?_pragma=foreign_keys(1)&_pragma=busy_timeout(5000)&_pragma=journal_mode(WAL)")
	if err != nil {
		log.Fatal(err)
	}
	defer db.Close()

	migrate(db)
	seed(db)

	mux := http.NewServeMux()

	mux.HandleFunc("GET /api/health", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, 200, map[string]any{"ok": true})
	})

	// Регистрация продавца и покупателя.
	mux.HandleFunc("POST /api/auth/register", func(w http.ResponseWriter, r *http.Request) {
		var in struct{ RoleKey, Name, Login, Password, License string }
		if !readJSON(w, r, &in) {
			return
		}
		if in.RoleKey != "Астой" && in.RoleKey != "Федот" {
			fail(w, 400, "регистрация открыта только продавцу и покупателю")
			return
		}
		if strings.TrimSpace(in.Login) == "" || strings.TrimSpace(in.Password) == "" || strings.TrimSpace(in.Name) == "" {
			fail(w, 400, "имя, логин и пароль обязательны")
			return
		}
		if in.RoleKey == "Астой" && strings.TrimSpace(in.License) == "" {
			fail(w, 400, "продавцу нужен номер лицензии на торговлю")
			return
		}
		balance := 0.0
		if in.RoleKey == "Астой" {
			balance = sellerStartBalance
		}
		res, err := db.Exec(`INSERT INTO vizantia_user(login,password,name,role,role_key,license,balance) VALUES(?,?,?,?,?,?,?)`,
			strings.TrimSpace(in.Login), hashPassword(in.Password), strings.TrimSpace(in.Name),
			roleToDB[in.RoleKey], in.RoleKey, strings.TrimSpace(in.License), balance)
		if err != nil {
			fail(w, 409, "логин уже занят")
			return
		}
		id, _ := res.LastInsertId()
		writeJSON(w, 201, sessionPayload(db, User{ID: id, Login: in.Login, Name: in.Name, RoleKey: in.RoleKey, License: in.License, Balance: balance}))
	})

	// Вход по паролю.
	mux.HandleFunc("POST /api/auth/login", func(w http.ResponseWriter, r *http.Request) {
		var in struct{ RoleKey, Login, Password string }
		if !readJSON(w, r, &in) {
			return
		}
		u, stored, err := userByLogin(db, in.Login)
		if err != nil || !checkPassword(stored, in.Password) {
			fail(w, 401, "неверный логин или пароль")
			return
		}
		if in.RoleKey != "" && u.RoleKey != in.RoleKey {
			fail(w, 403, "этот логин принадлежит другой роли")
			return
		}
		writeJSON(w, 200, sessionPayload(db, u))
	})

	// Вход разработчика по ключу.
	mux.HandleFunc("POST /api/auth/code", func(w http.ResponseWriter, r *http.Request) {
		var in struct{ Code string }
		if !readJSON(w, r, &in) {
			return
		}
		if in.Code != devCode {
			fail(w, 401, "неверный ключ разработчика")
			return
		}
		u, _, err := userByLogin(db, "eparch")
		if err != nil {
			fail(w, 500, "служебная запись разработчика не найдена")
			return
		}
		writeJSON(w, 200, sessionPayload(db, u))
	})

	mux.HandleFunc("GET /api/session", func(w http.ResponseWriter, r *http.Request) {
		u, ok := authUser(db, w, r)
		if !ok {
			return
		}
		writeJSON(w, 200, map[string]any{"roleKey": u.RoleKey, "name": u.Name, "login": u.Login, "license": u.License, "balance": u.Balance})
	})

	mux.HandleFunc("DELETE /api/session", func(w http.ResponseWriter, r *http.Request) {
		if t := bearer(r); t != "" {
			db.Exec(`DELETE FROM vizantia_session WHERE token=?`, t)
		}
		writeJSON(w, 200, map[string]any{"ok": true})
	})

	// Лоты с партиями.
	mux.HandleFunc("GET /api/lots", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, 200, lotsJSON(db))
	})

	mux.HandleFunc("POST /api/lots", func(w http.ResponseWriter, r *http.Request) {
		u, ok := authUser(db, w, r)
		if !ok {
			return
		}
		if u.RoleKey != "Астой" && u.RoleKey != "Легарий" && u.RoleKey != "Эпарх" {
			fail(w, 403, "выставлять лоты может только продавец")
			return
		}
		var in struct {
			Product, Cat, Unit, ExpiresAt, PricePer string
			Quantity, Price                         float64
			Supply, Demand                          int
		}
		if !readJSON(w, r, &in) {
			return
		}
		res, err := db.Exec(`INSERT INTO vizantia_product
			(owner_id,name_product,description,category,quantity,unit,market_value,price_per,expires_at,supply,demand,is_active)
			VALUES(?,?,?,?,?,?,?,?,?,?,?,1)`,
			u.ID, in.Product, "", in.Cat, in.Quantity, in.Unit, in.Price, in.PricePer, in.ExpiresAt, in.Supply, in.Demand)
		if err != nil {
			fail(w, 500, err.Error())
			return
		}
		pid, _ := res.LastInsertId()
		db.Exec(`INSERT INTO vizantia_batch(product_id,quantity,expires_at) VALUES(?,?,?)`, pid, in.Quantity, in.ExpiresAt)
		writeJSON(w, 201, map[string]any{"id": pid})
	})

	// Ручные участники.
	mux.HandleFunc("GET /api/npcs", func(w http.ResponseWriter, r *http.Request) {
		rows, err := db.Query(`SELECT id,name,estate,role,location FROM NPC`)
		if err != nil {
			fail(w, 500, err.Error())
			return
		}
		defer rows.Close()
		out := []map[string]any{}
		for rows.Next() {
			var id int64
			var name, estate, role, loc sql.NullString
			rows.Scan(&id, &name, &estate, &role, &loc)
			out = append(out, map[string]any{"id": fmt.Sprint(id), "name": name.String, "role": role.String, "location": loc.String, "imperial": false})
		}
		writeJSON(w, 200, out)
	})

	mux.HandleFunc("POST /api/npcs", func(w http.ResponseWriter, r *http.Request) {
		u, ok := authUser(db, w, r)
		if !ok {
			return
		}
		if u.RoleKey != "Эпарх" && u.RoleKey != "Легарий" {
			fail(w, 403, "добавлять участников может только эпарх или легарий")
			return
		}
		var in struct{ Name, Role, Location string }
		if !readJSON(w, r, &in) {
			return
		}
		if strings.TrimSpace(in.Name) == "" {
			fail(w, 400, "имя обязательно")
			return
		}
		res, err := db.Exec(`INSERT INTO NPC(name,estate,role,location,balance) VALUES(?,?,?,?,0)`, in.Name, in.Location, in.Role, in.Location)
		if err != nil {
			fail(w, 500, err.Error())
			return
		}
		id, _ := res.LastInsertId()
		writeJSON(w, 201, map[string]any{"id": fmt.Sprint(id)})
	})

	// Свиток: ручные записи + покупки.
	mux.HandleFunc("GET /api/ledger", func(w http.ResponseWriter, r *http.Request) {
		u, ok := authUser(db, w, r)
		if !ok {
			return
		}
		out := []map[string]any{}
		if rows, err := db.Query(`SELECT date,text,sum FROM vizantia_ledger WHERE user_id=? ORDER BY id DESC`, u.ID); err == nil {
			for rows.Next() {
				var date, text string
				var sum float64
				rows.Scan(&date, &text, &sum)
				out = append(out, map[string]any{"date": date, "text": text, "sum": sum})
			}
			rows.Close()
		}
		if rows, err := db.Query(`SELECT h.purchased_at,p.name_product,h.qty,h.price_sold
			FROM purchase_history h JOIN vizantia_product p ON p.id=h.product_id WHERE h.buyer_id=? ORDER BY h.id DESC`, u.ID); err == nil {
			for rows.Next() {
				var at, name string
				var qty, sold float64
				rows.Scan(&at, &name, &qty, &sold)
				out = append(out, map[string]any{"date": at[:10], "text": fmt.Sprintf("Покупка «%s», %g ед.", name, qty), "sum": -sold})
			}
			rows.Close()
		}
		writeJSON(w, 200, out)
	})

	mux.HandleFunc("PUT /api/ledger", func(w http.ResponseWriter, r *http.Request) {
		u, ok := authUser(db, w, r)
		if !ok {
			return
		}
		var in struct {
			Entries []struct {
				Date, Text string
				Sum        float64
			}
		}
		if !readJSON(w, r, &in) {
			return
		}
		tx, _ := db.Begin()
		tx.Exec(`DELETE FROM vizantia_ledger WHERE user_id=?`, u.ID)
		for _, e := range in.Entries {
			tx.Exec(`INSERT INTO vizantia_ledger(user_id,date,text,sum) VALUES(?,?,?,?)`, u.ID, e.Date, e.Text, e.Sum)
		}
		tx.Commit()
		writeJSON(w, 200, map[string]any{"ok": true})
	})

	mux.HandleFunc("GET /api/imperial", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, 200, imperialState())
	})

	// Поставка: партии с разными сроками.
	mux.HandleFunc("POST /api/supplies", func(w http.ResponseWriter, r *http.Request) {
		u, ok := authUser(db, w, r)
		if !ok {
			return
		}
		var in struct {
			Number string
			Items  []struct {
				ProductID int64
				Quantity  float64
				ExpiresAt string
			}
		}
		if !readJSON(w, r, &in) {
			return
		}
		tx, err := db.Begin()
		if err != nil {
			fail(w, 500, err.Error())
			return
		}
		res, err := tx.Exec(`INSERT INTO vizantia_supply(number,owner_id) VALUES(?,?)`, in.Number, u.ID)
		if err != nil {
			tx.Rollback()
			fail(w, 500, err.Error())
			return
		}
		sid, _ := res.LastInsertId()
		for _, it := range in.Items {
			if _, err := tx.Exec(`INSERT INTO vizantia_batch(supply_id,product_id,quantity,expires_at) VALUES(?,?,?,?)`,
				sid, it.ProductID, it.Quantity, it.ExpiresAt); err != nil {
				tx.Rollback()
				fail(w, 400, "партия ссылается на несуществующий товар")
				return
			}
			tx.Exec(`UPDATE vizantia_product SET quantity=(SELECT COALESCE(SUM(quantity),0) FROM vizantia_batch WHERE product_id=?) WHERE id=?`,
				it.ProductID, it.ProductID)
		}
		tx.Commit()
		writeJSON(w, 201, map[string]any{"id": sid})
	})

	// Покупка: списание FEFO в транзакции.
	mux.HandleFunc("POST /api/purchase", func(w http.ResponseWriter, r *http.Request) {
		u, ok := authUser(db, w, r)
		if !ok {
			return
		}
		var in struct {
			LotID    int64
			Quantity float64
		}
		if !readJSON(w, r, &in) {
			return
		}
		tx, err := db.Begin()
		if err != nil {
			fail(w, 500, err.Error())
			return
		}
		defer tx.Rollback()

		var owner int64
		var name string
		var price sql.NullFloat64
		var imperial bool
		if err := tx.QueryRow(`SELECT p.owner_id,p.name_product,p.market_value,u.is_imperial
			FROM vizantia_product p JOIN vizantia_user u ON u.id=p.owner_id WHERE p.id=? AND p.is_active=1`,
			in.LotID).Scan(&owner, &name, &price, &imperial); err != nil {
			fail(w, 404, "лот не найден")
			return
		}
		unitPrice := price.Float64
		if imperial {
			unitPrice = imperialState()["price"].(float64)
		}

		rows, err := tx.Query(`SELECT id,quantity FROM vizantia_batch WHERE product_id=? AND quantity>0 ORDER BY expires_at ASC, id ASC`, in.LotID)
		if err != nil {
			fail(w, 500, err.Error())
			return
		}
		type batch struct {
			id  int64
			qty float64
		}
		var batches []batch
		for rows.Next() {
			var b batch
			rows.Scan(&b.id, &b.qty)
			batches = append(batches, b)
		}
		rows.Close()

		want, cost := in.Quantity, 0.0
		for _, b := range batches {
			if want <= 0 {
				break
			}
			take := b.qty
			if take > want {
				take = want
			}
			want -= take
			cost += take * unitPrice
			if take == b.qty {
				tx.Exec(`DELETE FROM vizantia_batch WHERE id=?`, b.id)
			} else {
				tx.Exec(`UPDATE vizantia_batch SET quantity=quantity-? WHERE id=?`, take, b.id)
			}
		}
		if want > 0 {
			fail(w, 409, "недостаточно товара на складе")
			return
		}
		if u.Balance < cost {
			fail(w, 409, "недостаточно дукатов")
			return
		}
		tx.Exec(`UPDATE vizantia_user SET balance=balance-? WHERE id=?`, cost, u.ID)
		tx.Exec(`UPDATE vizantia_user SET balance=balance+? WHERE id=?`, cost, owner)
		tx.Exec(`UPDATE vizantia_product SET quantity=(SELECT COALESCE(SUM(quantity),0) FROM vizantia_batch WHERE product_id=?) WHERE id=?`, in.LotID, in.LotID)
		tx.Exec(`INSERT INTO purchase_history(buyer_id,product_id,qty,price_sold) VALUES(?,?,?,?)`, u.ID, in.LotID, in.Quantity, cost)
		if err := tx.Commit(); err != nil {
			fail(w, 500, err.Error())
			return
		}
		writeJSON(w, 200, map[string]any{"ok": true, "cost": cost})
	})

	// Корзина.
	mux.HandleFunc("GET /api/cart", func(w http.ResponseWriter, r *http.Request) {
		u, ok := authUser(db, w, r)
		if !ok {
			return
		}
		rows, err := db.Query(`SELECT c.id,p.id,p.name_product,p.market_value FROM user_cart c
			JOIN vizantia_product p ON p.id=c.product_id WHERE c.user_id=?`, u.ID)
		if err != nil {
			fail(w, 500, err.Error())
			return
		}
		defer rows.Close()
		out := []map[string]any{}
		for rows.Next() {
			var cid, pid int64
			var name string
			var price float64
			rows.Scan(&cid, &pid, &name, &price)
			out = append(out, map[string]any{"id": cid, "lotId": pid, "product": name, "price": price})
		}
		writeJSON(w, 200, out)
	})

	mux.HandleFunc("POST /api/cart", func(w http.ResponseWriter, r *http.Request) {
		u, ok := authUser(db, w, r)
		if !ok {
			return
		}
		var in struct{ ProductID int64 }
		if !readJSON(w, r, &in) {
			return
		}
		res, err := db.Exec(`INSERT INTO user_cart(user_id,product_id) VALUES(?,?)`, u.ID, in.ProductID)
		if err != nil {
			fail(w, 400, "товар не найден")
			return
		}
		id, _ := res.LastInsertId()
		writeJSON(w, 201, map[string]any{"id": id})
	})

	mux.HandleFunc("DELETE /api/cart", func(w http.ResponseWriter, r *http.Request) {
		u, ok := authUser(db, w, r)
		if !ok {
			return
		}
		db.Exec(`DELETE FROM user_cart WHERE id=? AND user_id=?`, r.URL.Query().Get("id"), u.ID)
		writeJSON(w, 200, map[string]any{"ok": true})
	})

	// Очистка базы с повторным посевом.
	mux.HandleFunc("DELETE /api/db", func(w http.ResponseWriter, r *http.Request) {
		u, ok := authUser(db, w, r)
		if !ok {
			return
		}
		if u.RoleKey != "Эпарх" && u.RoleKey != "Легарий" {
			fail(w, 403, "очистка базы доступна только эпарху и легарию")
			return
		}
		for _, t := range []string{"vizantia_batch", "vizantia_supply", "purchase_history", "user_cart",
			"vizantia_ledger", "vizantia_session", "NPC", "vizantia_product", "vizantia_user"} {
			db.Exec("DELETE FROM " + t)
		}
		seed(db)
		writeJSON(w, 200, map[string]any{"ok": true})
	})

	if info, err := os.Stat(*front); err == nil && info.IsDir() {
		mux.Handle("/", http.FileServer(http.Dir(*front)))
	}

	log.Println("рынок слушает", *addr)
	log.Fatal(http.ListenAndServe(*addr, withCORS(mux)))
}

// Схема и мягкая миграция.
func migrate(db *sql.DB) {
	_, err := db.Exec(`
	CREATE TABLE IF NOT EXISTS vizantia_user(
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		login TEXT UNIQUE NOT NULL,
		password TEXT NOT NULL,
		email TEXT UNIQUE,
		name TEXT,
		balance REAL DEFAULT 0.0,
		role TEXT DEFAULT 'fedot',
		role_key TEXT DEFAULT 'Федот',
		license TEXT,
		is_imperial BOOLEAN DEFAULT 0,
		photo_profile TEXT,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP
	);
	CREATE TABLE IF NOT EXISTS vizantia_product(
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		owner_id INTEGER NOT NULL,
		name_product TEXT NOT NULL,
		description TEXT,
		age INTEGER,
		health_status TEXT,
		market_name TEXT,
		market_value REAL NOT NULL,
		price_per TEXT,
		category TEXT,
		quantity REAL DEFAULT 0,
		unit TEXT,
		expires_at TEXT,
		supply INTEGER DEFAULT 50,
		demand INTEGER DEFAULT 50,
		is_active BOOLEAN DEFAULT TRUE,
		FOREIGN KEY(owner_id) REFERENCES vizantia_user(id)
	);
	CREATE TABLE IF NOT EXISTS vizantia_supply(
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		number TEXT,
		owner_id INTEGER,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY(owner_id) REFERENCES vizantia_user(id)
	);
	CREATE TABLE IF NOT EXISTS vizantia_batch(
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		supply_id INTEGER,
		product_id INTEGER NOT NULL,
		quantity REAL NOT NULL,
		expires_at TEXT NOT NULL,
		FOREIGN KEY(supply_id) REFERENCES vizantia_supply(id),
		FOREIGN KEY(product_id) REFERENCES vizantia_product(id)
	);
	CREATE TABLE IF NOT EXISTS purchase_history(
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		buyer_id INTEGER NOT NULL,
		product_id INTEGER NOT NULL,
		qty REAL DEFAULT 0,
		price_sold REAL NOT NULL,
		purchased_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY(buyer_id) REFERENCES vizantia_user(id),
		FOREIGN KEY(product_id) REFERENCES vizantia_product(id)
	);
	CREATE TABLE IF NOT EXISTS user_cart(
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		user_id INTEGER NOT NULL,
		product_id INTEGER NOT NULL,
		added_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY(user_id) REFERENCES vizantia_user(id),
		FOREIGN KEY(product_id) REFERENCES vizantia_product(id)
	);
	CREATE TABLE IF NOT EXISTS vizantia_ledger(
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		user_id INTEGER NOT NULL,
		date TEXT, text TEXT, sum REAL,
		FOREIGN KEY(user_id) REFERENCES vizantia_user(id)
	);
	CREATE TABLE IF NOT EXISTS vizantia_session(
		token TEXT PRIMARY KEY,
		user_id INTEGER NOT NULL,
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY(user_id) REFERENCES vizantia_user(id)
	);
	CREATE TABLE IF NOT EXISTS NPC(
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		name TEXT NOT NULL,
		estate TEXT,
		balance REAL DEFAULT 0.0,
		inventory TEXT,
		purchase_need TEXT,
		sale_need TEXT,
		purchase_power REAL,
		role TEXT,
		location TEXT
	);`)
	if err != nil {
		log.Fatal(err)
	}

	for _, m := range []struct{ table, col, decl string }{
		{"vizantia_user", "role_key", "TEXT DEFAULT 'Федот'"},
		{"vizantia_user", "license", "TEXT"},
		{"vizantia_user", "is_imperial", "BOOLEAN DEFAULT 0"},
		{"vizantia_product", "price_per", "TEXT"},
		{"vizantia_product", "category", "TEXT"},
		{"vizantia_product", "quantity", "REAL DEFAULT 0"},
		{"vizantia_product", "unit", "TEXT"},
		{"vizantia_product", "expires_at", "TEXT"},
		{"vizantia_product", "supply", "INTEGER DEFAULT 50"},
		{"vizantia_product", "demand", "INTEGER DEFAULT 50"},
		{"purchase_history", "qty", "REAL DEFAULT 0"},
		{"NPC", "role", "TEXT"},
		{"NPC", "location", "TEXT"},
	} {
		db.Exec(fmt.Sprintf("ALTER TABLE %s ADD COLUMN %s %s", m.table, m.col, m.decl))
	}
}

// Начальные пользователи и лоты.
func seed(db *sql.DB) {
	var n int
	db.QueryRow(`SELECT COUNT(*) FROM vizantia_user`).Scan(&n)
	if n > 0 {
		return
	}

	people := []struct {
		login, name, roleKey, license string
		imperial                      bool
		balance                       float64
	}{
		{"eparch", "Эпарх", "Эпарх", "", false, 0},
		{"ryabtsev", "Генерал Рябцев", "Легарий", "", true, 0},
		{"astoy", "Астой", "Астой", "LIC-6734-017", false, sellerStartBalance},
		{"kir-andrey", "Кир-Андрей", "Астой", "LIC-6734-021", false, 0},
		{"feodor-sol", "Солевар Феодор", "Астой", "LIC-6734-033", false, 0},
		{"maria-weave", "Мария Ткачиха", "Астой", "LIC-6734-041", false, 0},
		{"vardan-smith", "Кузнец Вардан", "Астой", "LIC-6734-052", false, 0},
		{"georg-pastor", "Пастух Георгий", "Астой", "LIC-6734-060", false, 0},
		{"nikita-glass", "Стеклодув Никита", "Астой", "LIC-6734-071", false, 0},
		{"lev-arms", "Оружейник Лев", "Астой", "LIC-6734-082", false, 0},
	}
	ids := map[string]int64{}
	for _, p := range people {
		res, err := db.Exec(`INSERT INTO vizantia_user(login,password,name,role,role_key,license,is_imperial,balance) VALUES(?,?,?,?,?,?,?,?)`,
			p.login, hashPassword("market-"+p.login), p.name, roleToDB[p.roleKey], p.roleKey, p.license, p.imperial, p.balance)
		if err != nil {
			log.Fatal(err)
		}
		id, _ := res.LastInsertId()
		ids[p.login] = id
	}

	lots := []struct {
		owner, product, cat, unit, expires string
		qty, price                       float64
		supply, demand                   int
		imperial                         bool
	}{
		{"astoy", "Пшеница", "food", "мер", "2026-12-30", 80, 4, 72, 45, false},
		{"ryabtsev", "Пшеница казённая", "food", "тонн", "2027-01-31", 1000, 0, 90, 60, true},
		{"kir-andrey", "Вино", "food", "амфор", "2027-02-10", 60, 9, 55, 70, false},
		{"feodor-sol", "Соль", "food", "мер", "2027-06-01", 200, 3, 80, 35, false},
		{"kir-andrey", "Шафран", "luxury", "унций", "2027-03-15", 5, 90, 20, 65, false},
		{"maria-weave", "Шёлк", "luxury", "рулонов", "2027-05-20", 12, 120, 30, 58, false},
		{"vardan-smith", "Железо", "materials", "пудов", "2027-09-01", 40, 14, 66, 49, false},
		{"georg-pastor", "Шерсть", "materials", "пудов", "2027-04-02", 70, 8, 74, 41, false},
		{"nikita-glass", "Стекло", "industry", "ящиков", "2027-08-11", 25, 20, 44, 52, false},
		{"lev-arms", "Мечи", "weapons", "штук", "2027-10-05", 10, 45, 25, 77, false},
	}
	for _, l := range lots {
		var price any
		if !l.imperial {
			price = l.price
		}
		res, err := db.Exec(`INSERT INTO vizantia_product
			(owner_id,name_product,description,category,quantity,unit,market_value,price_per,expires_at,supply,demand,is_active)
			VALUES(?,?,?,?,?,?,?,?,?,?,?,1)`,
			ids[l.owner], l.product, "", l.cat, l.qty, l.unit, price, "за "+l.unit, l.expires, l.supply, l.demand)
		if err != nil {
			log.Fatal(err)
		}
		pid, _ := res.LastInsertId()
		db.Exec(`INSERT INTO vizantia_batch(product_id,quantity,expires_at) VALUES(?,?,?)`, pid, l.qty, l.expires)
	}
}

// JSON-ответы и ошибки.
func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(code)
	json.NewEncoder(w).Encode(v)
}

func fail(w http.ResponseWriter, code int, msg string) {
	writeJSON(w, code, map[string]any{"error": msg})
}

func readJSON(w http.ResponseWriter, r *http.Request, v any) bool {
	if err := json.NewDecoder(r.Body).Decode(v); err != nil {
		fail(w, 400, "некорректный JSON")
		return false
	}
	return true
}

func withCORS(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		if r.Method == http.MethodOptions {
			w.WriteHeader(204)
			return
		}
		next.ServeHTTP(w, r)
	})
}

// Сессии и пароли.
func bearer(r *http.Request) string {
	return strings.TrimSpace(strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer"))
}

func randHex(n int) string {
	b := make([]byte, n)
	rand.Read(b)
	return hex.EncodeToString(b)
}

func hashPassword(p string) string {
	salt := randHex(16)
	sum := sha256.Sum256([]byte(salt + p))
	return salt + "$" + hex.EncodeToString(sum[:])
}

func checkPassword(stored, p string) bool {
	parts := strings.SplitN(stored, "$", 2)
	if len(parts) != 2 {
		return false
	}
	sum := sha256.Sum256([]byte(parts[0] + p))
	return hex.EncodeToString(sum[:]) == parts[1]
}

func userByLogin(db *sql.DB, login string) (User, string, error) {
	var u User
	var stored string
	err := db.QueryRow(`SELECT id,login,name,role_key,license,balance,password,is_imperial FROM vizantia_user WHERE login=?`,
		strings.TrimSpace(login)).Scan(&u.ID, &u.Login, &u.Name, &u.RoleKey, &u.License, &u.Balance, &stored, &u.Imperial)
	return u, stored, err
}

func authUser(db *sql.DB, w http.ResponseWriter, r *http.Request) (User, bool) {
	token := bearer(r)
	if token == "" {
		fail(w, 401, "нужен вход")
		return User{}, false
	}
	var id int64
	if err := db.QueryRow(`SELECT user_id FROM vizantia_session WHERE token=?`, token).Scan(&id); err != nil {
		fail(w, 401, "сессия истекла")
		return User{}, false
	}
	var u User
	if err := db.QueryRow(`SELECT id,login,name,role_key,license,balance,is_imperial FROM vizantia_user WHERE id=?`, id).
		Scan(&u.ID, &u.Login, &u.Name, &u.RoleKey, &u.License, &u.Balance, &u.Imperial); err != nil {
		fail(w, 401, "сессия истекла")
		return User{}, false
	}
	return u, true
}

func sessionPayload(db *sql.DB, u User) map[string]any {
	token := randHex(32)
	db.Exec(`INSERT INTO vizantia_session(token,user_id) VALUES(?,?)`, token, u.ID)
	return map[string]any{
		"token": token,
		"session": map[string]any{"roleKey": u.RoleKey, "name": u.Name, "login": u.Login, "license": u.License, "balance": u.Balance},
	}
}

// Лоты с агрегированными партиями.
func lotsJSON(db *sql.DB) []map[string]any {
	out := []map[string]any{}
	rows, err := db.Query(`SELECT p.id,p.name_product,p.category,p.quantity,p.unit,p.market_value,
		p.price_per,p.expires_at,p.supply,p.demand,u.name,u.is_imperial
		FROM vizantia_product p JOIN vizantia_user u ON u.id=p.owner_id WHERE p.is_active=1 ORDER BY p.id`)
	if err != nil {
		return out
	}
	defer rows.Close()
	for rows.Next() {
		var id int64
		var product, cat, unit, pricePer, expires, seller sql.NullString
		var qty, price sql.NullFloat64
		var supply, demand int
		var imperial bool
		rows.Scan(&id, &product, &cat, &qty, &unit, &price, &pricePer, &expires, &supply, &demand, &seller, &imperial)

		batches := []map[string]any{}
		var total float64
		nearest := expires.String
		if br, err := db.Query(`SELECT id,quantity,expires_at FROM vizantia_batch WHERE product_id=? ORDER BY expires_at ASC, id ASC`, id); err == nil {
			for br.Next() {
				var bid int64
				var bq float64
				var be string
				br.Scan(&bid, &bq, &be)
				batches = append(batches, map[string]any{"id": bid, "quantity": bq, "expiresAt": be})
				total += bq
				if be < nearest || nearest == "" {
					nearest = be
				}
			}
			br.Close()
		}
		if len(batches) > 0 {
			qty.Float64 = total
		}

		var priceVal any
		if price.Valid {
			priceVal = price.Float64
		}
		out = append(out, map[string]any{
			"id": fmt.Sprint(id), "product": product.String, "cat": cat.String,
			"quantity": qty.Float64, "unit": unit.String, "price": priceVal,
			"pricePer": pricePer.String, "seller": seller.String, "expiresAt": nearest,
			"supply": supply, "demand": demand, "imperial": imperial, "batches": batches,
		})
	}
	return out
}

// Казённая цена: хеш минуты, совпадает с фронтендом.
func imperialPriceAt(minute int64) float64 {
	x := uint32(minute + 0x9e3779b9)
	x = uint32(uint64(x^(x>>16)) * 0x45d9f3b)
	x = uint32(uint64(x^(x>>16)) * 0x45d9f3b)
	x = x ^ (x >> 16)
	t := float64(x) / 4294967296.0
	return float64(int((0.8+t*0.4)*100+0.5)) / 100
}

func imperialState() map[string]any {
	m := time.Now().UnixMilli() / 60000
	hist := []float64{}
	for i := int64(5); i >= 0; i-- {
		hist = append(hist, imperialPriceAt(m-i))
	}
	return map[string]any{"price": imperialPriceAt(m), "minute": m, "nextAt": (m + 1) * 60000, "history": hist}
}