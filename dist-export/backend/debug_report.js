const { Client } = require('pg');

const client = new Client({
    connectionString: 'postgresql://neondb_owner:npg_cZmMEnVu34Jz@ep-aged-field-agfz870e-pooler.c-2.eu-central-1.aws.neon.tech/neondb?sslmode=require'
});

async function run() {
    await client.connect();

    const restaurantId = 1;
    const dateFilter = "updated_at::date = CURRENT_DATE";

    console.log("Checking DB time...");
    const timeRes = await client.query("SELECT CURRENT_DATE, CURRENT_TIMESTAMP, NOW()");
    console.log("DB Time:", timeRes.rows[0]);

    const summarySql = `
        SELECT 
            SUM(total_amount) as total_sales,
            COUNT(id) as total_orders,
            SUM(CASE WHEN payment_method = 'cash' THEN total_amount ELSE 0 END) as cash_sales,
            SUM(CASE WHEN payment_method = 'credit_card' THEN total_amount ELSE 0 END) as credit_card_sales
        FROM orders
        WHERE restaurant_id = $1 AND status = 'completed' AND ${dateFilter}
    `;

    console.log("Running Query:", summarySql);
    try {
        const res = await client.query(summarySql, [restaurantId]);
        console.log("Result:", res.rows[0]);
    } catch (e) {
        console.error(e);
    }

    // Check raw orders for today
    const checkSql = `
        SELECT id, updated_at, total_amount, status, payment_method 
        FROM orders 
        WHERE restaurant_id = $1 AND status = 'completed' AND updated_at::date = CURRENT_DATE
    `;
    const checkRes = await client.query(checkSql, [restaurantId]);
    console.log("Raw Orders Today:", checkRes.rows);

    await client.end();
}

run();
