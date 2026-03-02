const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.resolve(__dirname, 'restaurant.db');

const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('Veritabanına bağlanılamadı:', err.message);
    } else {
        console.log('SQLite veritabanına bağlanıldı.');
    }
});

db.serialize(() => {
    // Kategoriler tablosu
    db.run(`CREATE TABLE IF NOT EXISTS categories (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE
    )`);

    // Ürünler tablosu
    db.run(`CREATE TABLE IF NOT EXISTS products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        category_id INTEGER,
        name TEXT NOT NULL,
        price REAL NOT NULL,
        FOREIGN KEY (category_id) REFERENCES categories (id)
    )`);

    // Masalar tablosu (YENİ)
    db.run(`CREATE TABLE IF NOT EXISTS tables (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        section TEXT DEFAULT 'Salon',
        status TEXT DEFAULT 'free' -- free, occupied
    )`);

    // Siparişler tablosu (table_id eklendi, payment_method eklendi, customer_id eklendi)
    db.run(`CREATE TABLE IF NOT EXISTS orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        table_id INTEGER,
        customer_id INTEGER, -- YENI: Müşteri bazlı takip
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        status TEXT DEFAULT 'pending', 
        total_amount REAL DEFAULT 0,
        payment_method TEXT, -- 'cash' or 'credit_card'
        FOREIGN KEY (table_id) REFERENCES tables (id),
        FOREIGN KEY (customer_id) REFERENCES table_customers (id)
    )`);

    // Sipariş detayları tablosu
    db.run(`CREATE TABLE IF NOT EXISTS order_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id INTEGER,
        product_id INTEGER,
        quantity INTEGER NOT NULL,
        price_at_time REAL NOT NULL,
        FOREIGN KEY (order_id) REFERENCES orders (id),
        FOREIGN KEY (product_id) REFERENCES products (id)
    )`);

    // Masa Müşterileri tablosu (YENİ)
    db.run(`CREATE TABLE IF NOT EXISTS table_customers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        table_id INTEGER,
        name TEXT NOT NULL,
        joined_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        status TEXT DEFAULT 'active', -- active, paid, left
        FOREIGN KEY (table_id) REFERENCES tables (id)
    )`);

    // --- STOK MODÜLÜ ---
    // Malzemeler tablosu
    db.run(`CREATE TABLE IF NOT EXISTS ingredients (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        unit TEXT DEFAULT 'kg', -- kg, lt, adet, porsiyon
        current_stock REAL DEFAULT 0,
        min_limit REAL DEFAULT 0
    )`);

    // Stok Hareketleri Log tablosu
    db.run(`CREATE TABLE IF NOT EXISTS stock_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ingredient_id INTEGER,
        change_amount REAL NOT NULL, -- Pozitif: Giriş, Negatif: Çıkış
        process_type TEXT NOT NULL, -- entry, exit, waste, correction
        description TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (ingredient_id) REFERENCES ingredients (id)
    )`);

    // Ürün Reçeteleri (Hangi ürün hangi malzemeden ne kadar harcar) - YENİ
    db.run(`CREATE TABLE IF NOT EXISTS product_ingredients (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        product_id INTEGER,
        ingredient_id INTEGER,
        quantity REAL NOT NULL, -- Birim üründe kullanılan miktar
        FOREIGN KEY (product_id) REFERENCES products (id),
        FOREIGN KEY (ingredient_id) REFERENCES ingredients (id)
    )`);
});

module.exports = db;
