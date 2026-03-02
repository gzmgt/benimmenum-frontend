const db = require('./src/config/db');

async function migrate() {
    try {
        console.log("Migration (Postgres) v2 starting...");

        // Add is_english to customers
        await db.query(`ALTER TABLE customers ADD COLUMN IF NOT EXISTS is_english BOOLEAN DEFAULT FALSE`);
        console.log("Added is_english to customers table.");

        // Add is_english to table_customers
        await db.query(`ALTER TABLE table_customers ADD COLUMN IF NOT EXISTS is_english BOOLEAN DEFAULT FALSE`);
        console.log("Added is_english to table_customers table.");

        console.log("Migration completed successfully.");
        process.exit(0);
    } catch (err) {
        console.error("Migration error:", err.message);
        process.exit(1);
    }
}

migrate();
