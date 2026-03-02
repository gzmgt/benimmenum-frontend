const db = require('./src/config/db'); // Path to pg db pool

async function addImageUrlColumn() {
    try {
        console.log("Checking if image_url column exists in products table...");
        const res = await db.query(`
            SELECT column_name 
            FROM information_schema.columns 
            WHERE table_name='products' and column_name='image_url';
        `);

        if (res.rows.length === 0) {
            console.log("Column image_url does not exist. Adding...");
            await db.query(`ALTER TABLE products ADD COLUMN image_url TEXT;`);
            console.log("Successfully added image_url to products.");
        } else {
            console.log("Column image_url already exists.");
        }
    } catch (err) {
        console.error("Error adding image_url:", err);
    } finally {
        process.exit();
    }
}

addImageUrlColumn();
