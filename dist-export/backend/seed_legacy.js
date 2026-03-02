const db = require('./src/config/db');

(async () => {
    try {
        console.log("Starting Seed for Existing Restaurants...");

        // 1. Get All Restaurants
        const resRestaurants = await db.query('SELECT id, name FROM restaurants');
        const restaurants = resRestaurants.rows;

        for (const r of restaurants) {
            console.log(`Checking Restaurant: ${r.name} (${r.id})`);

            // 2. Check & Add Categories
            const resCats = await db.query('SELECT count(*) FROM categories WHERE restaurant_id = $1', [r.id]);
            if (parseInt(resCats.rows[0].count) === 0) {
                console.log(`  -> No categories found. Adding defaults...`);
                const catResult = await db.query(
                    `INSERT INTO categories (restaurant_id, name) VALUES 
                    ($1, 'Başlangıçlar'), ($1, 'Ana Yemekler'), ($1, 'İçecekler'), ($1, 'Tatlılar') 
                    RETURNING id`,
                    [r.id]
                );

                // Add Products
                if (catResult.rows.length > 0) {
                    await db.query(
                        `INSERT INTO products (restaurant_id, category_id, name, price) VALUES 
                        ($1, $2, 'Mercimek Çorbası', 120),
                        ($1, $2, 'Mevsim Salata', 90),
                        ($1, $2, 'Izgara Köfte', 350),
                        ($1, $2, 'Ayran', 40)`,
                        [r.id, catResult.rows[0].id]
                    );
                    console.log(`  -> Added default products.`);
                }
            } else {
                console.log(`  -> Categories exist. Skipping.`);
            }

            // 3. Check & Add Tables
            const resTables = await db.query('SELECT count(*) FROM tables WHERE restaurant_id = $1', [r.id]);
            if (parseInt(resTables.rows[0].count) === 0) {
                console.log(`  -> No tables found. Adding defaults...`);
                await db.query(
                    `INSERT INTO tables (restaurant_id, name, section, status) VALUES 
                    ($1, 'Masa 1', 'Salon', 'free'),
                    ($1, 'Masa 2', 'Salon', 'free'),
                    ($1, 'Masa 3', 'Bahçe', 'free'),
                    ($1, 'Masa 4', 'Bahçe', 'free')`,
                    [r.id]
                );
                console.log(`  -> Added default tables.`);
            } else {
                console.log(`  -> Tables exist. Skipping.`);
            }
        }

        console.log("\nSeed Complete!");
        process.exit();
    } catch (err) {
        console.error("Seed Failed:", err);
        process.exit(1);
    }
})();
