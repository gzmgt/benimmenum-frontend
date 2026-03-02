const db = require('./database');

console.log("Migration başlatılıyor...");

db.serialize(() => {
    // 1. table_customers tablosunu oluştur
    db.run(`CREATE TABLE IF NOT EXISTS table_customers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            table_id INTEGER,
            name TEXT NOT NULL,
            joined_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            status TEXT DEFAULT 'active',
            FOREIGN KEY (table_id) REFERENCES tables (id)
        )`, (err) => {
        if (err) console.error("table_customers oluşturma hatası:", err.message);
        else console.log("table_customers tablosu hazır.");
    });

    // 2. orders tablosuna customer_id ekle
    db.run("ALTER TABLE orders ADD COLUMN customer_id INTEGER", (err) => {
        if (err && !err.message.includes("duplicate column name")) {
            console.error("customer_id ekleme hatası:", err.message);
        } else {
            console.log("orders tablosuna customer_id eklendi (veya zaten vardı).");
        }
    });
    // 3. order_items tablosuna note ekle
    db.run("ALTER TABLE order_items ADD COLUMN note TEXT", (err) => {
        if (err && !err.message.includes("duplicate column name")) {
            console.error("note ekleme hatası:", err.message);
        } else {
            console.log("order_items tablosuna note eklendi.");
        }
    });

    // 4. customers (Kalıcı Müşteri Rehberi) tablosunu oluştur
    db.run(`CREATE TABLE IF NOT EXISTS customers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        phone TEXT,
        status TEXT DEFAULT 'passive', -- active (masada), passive (uzakta)
        last_visit DATETIME,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`, (err) => {
        if (err) console.error("customers tablosu hatası:", err.message);
        else console.log("customers tablosu hazır.");
    });

    // 5. orders tablosuna permanent_customer_id ekle
    db.run("ALTER TABLE orders ADD COLUMN permanent_customer_id INTEGER", (err) => {
        if (err && !err.message.includes("duplicate column name")) {
            console.error("orders.permanent_customer_id ekleme hatası:", err.message);
        } else {
            console.log("orders tablosuna permanent_customer_id eklendi.");
        }
    });

    // 6. table_customers tablosuna permanent_customer_id ekle
    db.run("ALTER TABLE table_customers ADD COLUMN permanent_customer_id INTEGER", (err) => {
        if (err && !err.message.includes("duplicate column name")) {
            console.error("table_customers.permanent_customer_id ekleme hatası:", err.message);
        } else {
            console.log("table_customers tablosuna permanent_customer_id eklendi.");
        }
    });
});
