const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
});

async function run() {
    try {
        const tables = await pool.query('SELECT * FROM tables');
        console.log("--- TABLES ---");
        console.log(tables.rows);

        const latestOrders = await pool.query('SELECT id, table_id, status, created_at, updated_at, total_amount, customer_id FROM orders ORDER BY created_at DESC LIMIT 5');
        console.log("\n--- LATEST ORDERS ---");
        console.log(latestOrders.rows);

        const monthlyReportData = await pool.query(`
            SELECT to_char(updated_at, 'YYYY-MM') as month, SUM(total_amount) as total_sales, COUNT(id) as order_count
            FROM orders
            WHERE status IN ('completed', 'cari')
            GROUP BY month
            ORDER BY month DESC
        `);
        console.log("\n--- MONTHLY REPORT (ALL RESTAURANTS) ---");
        console.log(monthlyReportData.rows);

        const stats = await pool.query('SELECT COUNT(*) from orders');
        console.log("Total orders count:", stats.rows);

        const activeCustomers = await pool.query("SELECT * FROM table_customers WHERE status = 'active'");
        console.log("\n--- ACTIVE CUSTOMERS ---");
        console.log(activeCustomers.rows);
    } catch (err) {
        console.error(err);
    } finally {
        pool.end();
    }
}
run();
