const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const dbPath = path.resolve(__dirname, 'restaurant.db');

const db = new sqlite3.Database(dbPath);

const menuData = [
    // KAHVALTI
    { category: "KAHVALTI", name: "SERPME KAHVALTI", price: 750 },
    { category: "KAHVALTI", name: "TEK KİŞİLİK KAHVALTI", price: 450 },
    { category: "KAHVALTI", name: "SADE OMLET", price: 120 },
    { category: "KAHVALTI", name: "KAŞARLI OMLET", price: 150 },
    { category: "KAHVALTI", name: "PEYNİRLİ OMLET", price: 150 },
    { category: "KAHVALTI", name: "KARIŞIK OMLET", price: 180 },
    { category: "KAHVALTI", name: "SUCUKLU OMLET", price: 180 },
    { category: "KAHVALTI", name: "SADE MENEMEN", price: 140 },
    { category: "KAHVALTI", name: "KAŞARLI MENEMEN", price: 180 },
    { category: "KAHVALTI", name: "SUCUKLU MENEMEN", price: 180 },
    { category: "KAHVALTI", name: "KARIŞIK MENEMEN", price: 220 },
    { category: "KAHVALTI", name: "SAHANDA YUMURTA", price: 120 },
    { category: "KAHVALTI", name: "SAHANDA SUCUKLU YUMURTA", price: 180 },
    { category: "KAHVALTI", name: "KAVURMALI YUMURTA", price: 240 },
    { category: "KAHVALTI", name: "SİGARA BÖREĞİ", price: 120 },
    { category: "KAHVALTI", name: "PAÇANGA BÖREĞİ", price: 150 },
    { category: "KAHVALTI", name: "PATATES KIZARTMASI", price: 110 },
    { category: "KAHVALTI", name: "SOSİS TABAĞI", price: 140 },
    { category: "KAHVALTI", name: "HOT DOG", price: 170 },

    // TOST
    { category: "TOST", name: "KAŞARLI TOST", price: 110 },
    { category: "TOST", name: "SUCUKLU TOST", price: 130 },
    { category: "TOST", name: "KARIŞIK TOST", price: 150 },
    { category: "TOST", name: "BEYAZ PEYNİRLİ TOST", price: 130 },
    { category: "TOST", name: "KAVURMALI TOST", price: 220 },
    { category: "TOST", name: "ÇİFT KAŞARLI TOST", price: 150 },
    { category: "TOST", name: "BAZLAMA KAŞARLI TOST", price: 150 },
    { category: "TOST", name: "BAZLAMA SUCUKLU TOST", price: 170 },
    { category: "TOST", name: "BAZLAMA KARIŞIK TOST", price: 190 },
    { category: "TOST", name: "AYVALIK TOSTU", price: 180 },

    // SANDVIÇ
    { category: "SANDVIÇ", name: "SOĞUK SANDVİÇ (Kaşar, Salam, Yeşillik)", price: 150 },
    { category: "SANDVIÇ", name: "TON BALIKLI SANDVİÇ", price: 180 },
    { category: "SANDVIÇ", name: "KÖFTE EKMEK", price: 200 },
    { category: "SANDVIÇ", name: "SUCUK EKMEK", price: 180 },
    { category: "SANDVIÇ", name: "TAVUK EKMEK", price: 170 },
    { category: "SANDVIÇ", name: "KARIŞIK SANDVİÇ", price: 190 },

    // GÖZLEME
    { category: "GÖZLEME", name: "KAŞARLI GÖZLEME", price: 140 },
    { category: "GÖZLEME", name: "PATATESLİ GÖZLEME", price: 140 },
    { category: "GÖZLEME", name: "PEYNİRLİ GÖZLEME", price: 140 },
    { category: "GÖZLEME", name: "ISPANAKLI GÖZLEME", price: 140 },
    { category: "GÖZLEME", name: "SUCUKLU GÖZLEME", price: 160 },
    { category: "GÖZLEME", name: "KIYMALI GÖZLEME", price: 180 },
    { category: "GÖZLEME", name: "KAVURMALI GÖZLEME", price: 210 },
    { category: "GÖZLEME", name: "KARIŞIK GÖZLEME", price: 180 },

    // SALATA
    { category: "SALATA", name: "MEVSİM SALATA", price: 120 },
    { category: "SALATA", name: "ÇOBAN SALATA", price: 120 },
    { category: "SALATA", name: "TON BALIKLI SALATA", price: 180 },
    { category: "SALATA", name: "SEZAR SALATA", price: 190 },
    { category: "SALATA", name: "HELLİM PEYNİRLİ SALATA", price: 180 },
    { category: "SALATA", name: "TAVUKLU SALATA", price: 170 },

    // MAKARNA
    { category: "MAKARNA", name: "SPAGHETTI BOLOGNESE", price: 180 },
    { category: "MAKARNA", name: "SPAGHETTI NAPOLITAN", price: 160 },
    { category: "MAKARNA", name: "PENNE ARABIATA", price: 170 },
    { category: "MAKARNA", name: "FETTUCINE ALFREDO", price: 190 },
    { category: "MAKARNA", name: "MANTI", price: 180 },

    // ANA YEMEK
    { category: "ANA YEMEK", name: "IZGARA KÖFTE", price: 220 },
    { category: "ANA YEMEK", name: "KAŞARLI KÖFTE", price: 240 },
    { category: "ANA YEMEK", name: "KARIŞIK IZGARA", price: 450 },
    { category: "ANA YEMEK", name: "TAVUK ŞİŞ", price: 200 },
    { category: "ANA YEMEK", name: "TAVUK PİRZOLA", price: 210 },
    { category: "ANA YEMEK", name: "TAVUK KANAT", price: 210 },
    { category: "ANA YEMEK", name: "TAVUK SOTE", price: 220 },
    { category: "ANA YEMEK", name: "ET SOTE", price: 320 },
    { category: "ANA YEMEK", name: "SAÇ KAVURMA", price: 340 },
    { category: "ANA YEMEK", name: "ÇÖKERTME KEBABI", price: 350 },

    // TACO & WRAP & BURGER
    { category: "TACO", name: "TAVUK TACO", price: 180 },
    { category: "TACO", name: "ET TACO", price: 220 },
    { category: "WRAP", name: "TAVUK WRAP", price: 170 },
    { category: "WRAP", name: "ET WRAP", price: 210 },
    { category: "BURGER", name: "HAMBURGER", price: 180 },
    { category: "BURGER", name: "CHEESEBURGER", price: 200 },
    { category: "BURGER", name: "TAVUK BURGER", price: 160 },

    // ÇORBA
    { category: "ÇORBA", name: "DOMATES ÇORBASI", price: 90 },
    { category: "ÇORBA", name: "MERCİMEK ÇORBASI", price: 90 },

    // TATLI
    { category: "TATLI", name: "DONDURMA (TOP)", price: 40 },
    { category: "TATLI", name: "SÜZME YOĞURT", price: 80 },
    { category: "TATLI", name: "WAFFLE", price: 180 },
    { category: "TATLI", name: "SUFLE", price: 150 },
    { category: "TATLI", name: "CHEESECAKE (SAN SEBASTIAN)", price: 160 },
    { category: "TATLI", name: "MAGNOLIA", price: 140 },
    { category: "TATLI", name: "TRİLEÇE", price: 120 },

    // İÇECEK
    { category: "İÇECEK", name: "ÇAY", price: 25 },
    { category: "İÇECEK", name: "FİNCAN ÇAY", price: 40 },
    { category: "İÇECEK", name: "TÜRK KAHVESİ", price: 60 },
    { category: "İÇECEK", name: "DUBLE TÜRK KAHVESİ", price: 80 },
    { category: "İÇECEK", name: "NESCAFE", price: 60 },
    { category: "İÇECEK", name: "SÜTLÜ NESCAFE", price: 70 },
    { category: "İÇECEK", name: "SICAK ÇİKOLATA", price: 90 },
    { category: "İÇECEK", name: "SALEP", price: 90 },
    { category: "İÇECEK", name: "BİTKİ ÇAYLARI", price: 80 },
    { category: "İÇECEK", name: "SU (PET)", price: 15 },
    { category: "İÇECEK", name: "SU (CAM)", price: 25 },
    { category: "İÇECEK", name: "MADEN SUYU", price: 35 },
    { category: "İÇECEK", name: "MEYVELİ SODA", price: 45 },
    { category: "İÇECEK", name: "KOLA", price: 60 },
    { category: "İÇECEK", name: "FANTA", price: 60 },
    { category: "İÇECEK", name: "SPRITE", price: 60 },
    { category: "İÇECEK", name: "ICE TEA", price: 60 },
    { category: "İÇECEK", name: "ŞALGAM", price: 60 },
    { category: "İÇECEK", name: "AYRAN", price: 40 },
    { category: "İÇECEK", name: "SIKMA PORTAKAL", price: 90 },
    { category: "İÇECEK", name: "LIMONATA", price: 80 },
    { category: "İÇECEK", name: "CHURCHILL", price: 70 },
    { category: "İÇECEK", name: "MILKSHAKE (Çilek, Çikolata, Vanilya)", price: 120 },
    { category: "İÇECEK", name: "FROZEN (Çilek, Kavun, Karpuz)", price: 130 },

    // NARGİLE
    { category: "NARGİLE", name: "NARGİLE (TEK)", price: 350 },
    { category: "NARGİLE", name: "NARGİLE (ÖZEL KARIŞIM)", price: 400 },
    { category: "NARGİLE", name: "NATURAL NARGİLE", price: 450 },

    // EĞLENCE
    { category: "EĞLENCE", name: "OKEY (SAAT)", price: 100 }
];

db.serialize(() => {
    console.log("Eski veriler temizleniyor...");
    // Önce bağımlı tabloları temizle
    db.run("DELETE FROM order_items");
    db.run("DELETE FROM orders");
    db.run("DELETE FROM products");
    db.run("DELETE FROM categories");

    // Auto increment'i sıfърla
    db.run("DELETE FROM sqlite_sequence WHERE name IN ('order_items', 'orders', 'products', 'categories')");

    console.log("Yeni veriler ekleniyor...");
    const categories = [...new Set(menuData.map(item => item.category))];

    // Kategorileri ekle ve map oluştur
    const categoryMap = {};
    const stmtCat = db.prepare("INSERT INTO categories (name) VALUES (?)");

    let processedCategories = 0;

    categories.forEach(catName => {
        stmtCat.run(catName, function (err) {
            if (err) console.error(err);
            categoryMap[catName] = this.lastID;
            processedCategories++;

            // Tüm kategoriler eklendikten sonra ürünleri ekle
            if (processedCategories === categories.length) {
                insertProducts();
            }
        });
    });
    stmtCat.finalize();

    function insertProducts() {
        const stmtProd = db.prepare("INSERT INTO products (category_id, name, price) VALUES (?, ?, ?)");
        menuData.forEach(item => {
            stmtProd.run(categoryMap[item.category], item.name, item.price);
        });
        stmtProd.finalize(() => {
            insertTables();
        });
    }

    function insertTables() {
        console.log("Masalar ekleniyor...");
        // Önce masaları temizle
        db.run("DELETE FROM tables");
        db.run("DELETE FROM sqlite_sequence WHERE name='tables'");

        const tables = [];
        // Salon (1-10)
        for (let i = 1; i <= 10; i++) {
            tables.push({ name: `Masa ${i}`, section: 'Salon' });
        }
        // Bahçe (1-6)
        for (let i = 1; i <= 6; i++) {
            tables.push({ name: `Bahçe ${i}`, section: 'Bahçe' });
        }
        // Teras (1-4)
        for (let i = 1; i <= 4; i++) {
            tables.push({ name: `Teras ${i}`, section: 'Teras' });
        }

        const stmtTable = db.prepare("INSERT INTO tables (name, section, status) VALUES (?, ?, 'free')");
        tables.forEach(table => {
            stmtTable.run(table.name, table.section);
        });

        stmtTable.finalize(() => {
            console.log("Masalar başarıyla eklendi!");
            console.log("Tüm veriler başarıyla yüklendi!");
            db.close();
        });
    }
});
