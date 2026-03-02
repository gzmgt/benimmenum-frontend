const db = require('./database');

const categories = [
    'Çorbalar',
    'Başlangıçlar',
    'Ana Yemekler',
    'Makarnalar',
    'Salatalar',
    'Tatlılar',
    'İçecekler'
];

const products = [
    { category: 'Çorbalar', name: 'Mercimek Çorbası', price: 90 },
    { category: 'Çorbalar', name: 'Domates Çorbası', price: 90 },
    { category: 'Başlangıçlar', name: 'Sigara Böreği', price: 120 },
    { category: 'Başlangıçlar', name: 'Paçanga Böreği', price: 150 },
    { category: 'Ana Yemekler', name: 'Izgara Köfte', price: 320 },
    { category: 'Ana Yemekler', name: 'Tavuk Şiş', price: 280 },
    { category: 'Ana Yemekler', name: 'Adana Kebap', price: 350 },
    { category: 'Makarnalar', name: 'Penne Arabiata', price: 240 },
    { category: 'Makarnalar', name: 'Spaghetti Bolognese', price: 260 },
    { category: 'Salatalar', name: 'Mevsim Salata', price: 110 },
    { category: 'Salatalar', name: 'Sezar Salata', price: 220 },
    { category: 'Tatlılar', name: 'Sütlaç', price: 110 },
    { category: 'Tatlılar', name: 'Künefe', price: 180 },
    { category: 'İçecekler', name: 'Ayran', price: 40 },
    { category: 'İçecekler', name: 'Kola', price: 50 },
    { category: 'İçecekler', name: 'Su', price: 20 },
    { category: 'İçecekler', name: 'Çay', price: 25 },
];

const tables = [
    { name: 'Salon 1', section: 'İç Mekan' },
    { name: 'Salon 2', section: 'İç Mekan' },
    { name: 'Salon 3', section: 'İç Mekan' },
    { name: 'Salon 4', section: 'İç Mekan' },
    { name: 'Salon 5', section: 'İç Mekan' },
    { name: 'Bahçe 1', section: 'Bahçe' },
    { name: 'Bahçe 2', section: 'Bahçe' },
    { name: 'Bahçe 3', section: 'Bahçe' },
    { name: 'Bahçe 4', section: 'Bahçe' },
    { name: 'Bahçe 5', section: 'Bahçe' },
];

db.serialize(() => {
    // Tabloları temizle (Sıfır kurulum simülasyonu)
    // db.run("DROP TABLE IF EXISTS order_items");
    // db.run("DROP TABLE IF EXISTS orders");
    // db.run("DROP TABLE IF EXISTS products");
    // db.run("DROP TABLE IF EXISTS categories");
    // db.run("DROP TABLE IF EXISTS tables"); // Tables yeni eklendi

    console.log("Tablolar temizlendi, yeniden oluşturuluyor...");

    // database.js çalıştığında tablolar oluşur, burada sadece data basacağız ama 
    // drop ettiğimiz için database.js kodunun create table kısımlarını tetiklememiz 
    // veya require edilince çalışdığı için tekrar create etmemiz gerekebilir.
    // Node.js cache mekanizması yüzünden database.js tekrar çalışmayabilir.
    // Ancak serialize içinde olduğumuz için sırayla gidecek.
    // En temiz yol: Tabloları Manuel Create edelim burada ya da database.js'deki create kodlarını buraya da alalım.
    // Veya basitçe, database.js'yi require ettiğimizde zaten oluşmuştu, drop ettik, tekrar oluşturalım:

    db.run(`CREATE TABLE IF NOT EXISTS categories (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE)`);
    db.run(`CREATE TABLE IF NOT EXISTS products (id INTEGER PRIMARY KEY AUTOINCREMENT, category_id INTEGER, name TEXT NOT NULL, price REAL NOT NULL, FOREIGN KEY (category_id) REFERENCES categories (id))`);
    db.run(`CREATE TABLE IF NOT EXISTS tables (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, section TEXT DEFAULT 'Salon', status TEXT DEFAULT 'free')`);
    db.run(`CREATE TABLE IF NOT EXISTS orders (id INTEGER PRIMARY KEY AUTOINCREMENT, table_id INTEGER, created_at DATETIME DEFAULT CURRENT_TIMESTAMP, status TEXT DEFAULT 'pending', total_amount REAL DEFAULT 0, FOREIGN KEY (table_id) REFERENCES tables (id))`);
    db.run(`CREATE TABLE IF NOT EXISTS order_items (id INTEGER PRIMARY KEY AUTOINCREMENT, order_id INTEGER, product_id INTEGER, quantity INTEGER NOT NULL, price_at_time REAL NOT NULL, FOREIGN KEY (order_id) REFERENCES orders (id), FOREIGN KEY (product_id) REFERENCES products (id))`);

    // Kategoriler
    const stmtCat = db.prepare("INSERT INTO categories (name) VALUES (?)");
    categories.forEach(cat => stmtCat.run(cat));
    stmtCat.finalize();

    // Masalar
    const stmtTable = db.prepare("INSERT INTO tables (name, section) VALUES (?, ?)");
    tables.forEach(t => stmtTable.run(t.name, t.section));
    stmtTable.finalize();

    // Ürünler
    // Kategorilerin ID'lerini al
    db.all("SELECT id, name FROM categories", (err, rows) => {
        const catMap = {};
        rows.forEach(r => catMap[r.name] = r.id);

        const stmtProd = db.prepare("INSERT INTO products (category_id, name, price) VALUES (?, ?, ?)");
        products.forEach(p => {
            if (catMap[p.category]) {
                stmtProd.run(catMap[p.category], p.name, p.price);
            }
        });
        stmtProd.finalize(() => {
            console.log("Veritabanı (Masalar dahil) başarıyla örneklendi.");
        });
    });
});
