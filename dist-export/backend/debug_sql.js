const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
});

async function run() {
    try {
        const restaurantId = 1;
        const period = 'month';
        const date = '2026-02';

        const tzOffset = "AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Istanbul'";
        const baseValue = date ? `'${date}'::timestamp ${tzOffset}` : `CURRENT_TIMESTAMP ${tzOffset}`;

        let dateFilter = `(updated_at ${tzOffset})::date = (${baseValue})::date`;
        if (period === 'month') {
            dateFilter = `to_char(updated_at ${tzOffset}, 'YYYY-MM') = to_char(${baseValue}, 'YYYY-MM')`;
        }

        const allOrdersSql = `
            SELECT o.*, COALESCE(tc.name, pc.name) as customer_name, t.name as table_name
            FROM orders o
            LEFT JOIN table_customers tc ON o.customer_id = tc.id
            LEFT JOIN customers pc ON o.customer_id = pc.id
            LEFT JOIN tables t ON o.table_id = t.id
            WHERE o.restaurant_id = $1 AND o.status IN ('completed', 'cari') AND ${dateFilter.replace(/updated_at/g, 'o.updated_at')}
            ORDER BY o.updated_at DESC
        `;

        console.log("SQL:", allOrdersSql);
        const allOrdersRes = await pool.query(allOrdersSql, [restaurantId]);
        console.log("Result length:", allOrdersRes.rows.length);
        console.log("Sample rows:", allOrdersRes.rows.slice(0, 3));

    } catch (err) {
        console.error(err);
    } finally {
        pool.end();
    }
}
run();
