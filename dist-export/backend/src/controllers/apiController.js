const db = require('../config/db');
const printer = require('../../printer');

// --- KATEGORİLER ---
exports.getCategories = async (req, res) => {
    try {
        const result = await db.query('SELECT * FROM categories WHERE restaurant_id = $1 ORDER BY id ASC', [req.user.restaurantId]);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.createCategory = async (req, res) => {
    const { name } = req.body;
    try {
        const result = await db.query(
            'INSERT INTO categories (restaurant_id, name) VALUES ($1, $2) RETURNING *',
            [req.user.restaurantId, name]
        );
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

// --- MASALAR ---
exports.toggleEnglishCustomer = async (req, res) => {
    const { id } = req.params;
    try {
        // First check in permanent customers
        const customer = await db.query('SELECT is_english FROM customers WHERE id = $1', [id]);
        if (customer.rows.length > 0) {
            const newVal = !customer.rows[0].is_english;
            await db.query('UPDATE customers SET is_english = $1 WHERE id = $2', [newVal, id]);
            // Also update any active session in table_customers
            await db.query('UPDATE table_customers SET is_english = $1 WHERE permanent_customer_id = $2', [newVal, id]);
            return res.json({ success: true, is_english: newVal });
        }

        // If not found, check in table_customers (non-permanent)
        const tableCust = await db.query('SELECT is_english FROM table_customers WHERE id = $1', [id]);
        if (tableCust.rows.length > 0) {
            const newVal = !tableCust.rows[0].is_english;
            await db.query('UPDATE table_customers SET is_english = $1 WHERE id = $2', [newVal, id]);
            return res.json({ success: true, is_english: newVal });
        }

        res.status(404).json({ error: "Müşteri bulunamadı" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.getTables = async (req, res) => {
    try {
        const result = await db.query('SELECT * FROM tables WHERE restaurant_id = $1 ORDER BY id ASC', [req.user.restaurantId]);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.createTable = async (req, res) => {
    const { name, section } = req.body;
    try {
        const result = await db.query(
            'INSERT INTO tables (restaurant_id, name, section, status) VALUES ($1, $2, $3, $4) RETURNING *',
            [req.user.restaurantId, name, section, 'free']
        );
        req.io.to(`restaurant_${req.user.restaurantId}`).emit('table_updated');
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

// --- SİPARİŞLER ---
exports.createOrder = async (req, res) => {
    const { items, total_amount, table_id, customer_id, status, payment_method } = req.body;
    const restaurantId = req.user.restaurantId;

    try {
        await db.query('BEGIN');

        // 1. Create Order
        const orderResult = await db.query(
            `INSERT INTO orders (restaurant_id, table_id, customer_id, total_amount, status, payment_method) 
             VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
            [restaurantId, table_id, customer_id, total_amount, status || 'pending', payment_method]
        );
        const orderId = orderResult.rows[0].id;

        // 2. Insert Items & Deduct Stock
        for (const item of items) {
            // Insert Item
            await db.query(
                `INSERT INTO order_items (order_id, product_id, quantity, price_at_time, note) 
                 VALUES ($1, $2, $3, $4, $5)`,
                [orderId, item.product_id, item.quantity, item.price, item.note || '']
            );

            // Check Recipe & Deduct Stock
            const recipeResult = await db.query(
                'SELECT ingredient_id, quantity FROM product_ingredients WHERE product_id = $1',
                [item.product_id]
            );

            for (const recipe of recipeResult.rows) {
                const deduction = recipe.quantity * item.quantity;
                // Update Stock
                await db.query(
                    'UPDATE ingredients SET current_stock = current_stock - $1 WHERE id = $2',
                    [deduction, recipe.ingredient_id]
                );
                // Log
                await db.query(
                    `INSERT INTO stock_logs (restaurant_id, ingredient_id, change_amount, process_type, description) 
                     VALUES ($1, $2, $3, 'exit', $4)`,
                    [restaurantId, recipe.ingredient_id, -deduction, `Sipariş #${orderId}`]
                );
            }
        }

        // 3. Update Table Status
        if (table_id) {
            await db.query('UPDATE tables SET status = $1 WHERE id = $2', ['occupied', table_id]);
        }

        await db.query('COMMIT');

        // Notify Frontend
        req.io.to(`restaurant_${restaurantId}`).emit('new_order', { id: orderId, table_id, items });
        req.io.to(`restaurant_${restaurantId}`).emit('table_updated');

        // Print Job (Simple trigger)
        // In real world, we would emit 'print_job' here too.

        res.status(201).json({ message: 'Sipariş oluşturuldu', orderId });
    } catch (err) {
        await db.query('ROLLBACK');
        res.status(500).json({ error: err.message });
    }
};

exports.updateOrder = async (req, res) => {
    const orderId = req.params.id;
    const { items, total_amount } = req.body;
    const restaurantId = req.user.restaurantId;

    try {
        await db.query('BEGIN');

        // 1. Get old items to reconcile stock
        const oldItemsRes = await db.query(
            'SELECT product_id, quantity FROM order_items WHERE order_id = $1',
            [orderId]
        );

        // 2. Revert old stock deductions
        for (const oldItem of oldItemsRes.rows) {
            const recipeResult = await db.query(
                'SELECT ingredient_id, quantity FROM product_ingredients WHERE product_id = $1',
                [oldItem.product_id]
            );

            for (const recipe of recipeResult.rows) {
                const revertAmount = recipe.quantity * oldItem.quantity;
                await db.query(
                    'UPDATE ingredients SET current_stock = current_stock + $1 WHERE id = $2',
                    [revertAmount, recipe.ingredient_id]
                );
            }
        }

        // 3. Clear old items
        await db.query('DELETE FROM order_items WHERE order_id = $1', [orderId]);

        // 4. Update Order Total
        await db.query(
            'UPDATE orders SET total_amount = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 AND restaurant_id = $3',
            [total_amount, orderId, restaurantId]
        );

        // 5. Insert New Items & Deduct New Stock
        for (const item of items) {
            await db.query(
                `INSERT INTO order_items (order_id, product_id, quantity, price_at_time, note) 
                 VALUES ($1, $2, $3, $4, $5)`,
                [orderId, item.product_id, item.quantity, item.price, item.note || '']
            );

            const recipeResult = await db.query(
                'SELECT ingredient_id, quantity FROM product_ingredients WHERE product_id = $1',
                [item.product_id]
            );

            for (const recipe of recipeResult.rows) {
                const deduction = recipe.quantity * item.quantity;
                await db.query(
                    'UPDATE ingredients SET current_stock = current_stock - $1 WHERE id = $2',
                    [deduction, recipe.ingredient_id]
                );
                await db.query(
                    `INSERT INTO stock_logs (restaurant_id, ingredient_id, change_amount, process_type, description) 
                     VALUES ($1, $2, $3, 'exit', $4)`,
                    [restaurantId, recipe.ingredient_id, -deduction, `GÜNCELLEME: Sipariş #${orderId}`]
                );
            }
        }

        await db.query('COMMIT');
        req.io.to(`restaurant_${restaurantId}`).emit('order_updated', { id: orderId });
        res.json({ message: 'Sipariş güncellendi' });
    } catch (err) {
        await db.query('ROLLBACK');
        res.status(500).json({ error: err.message });
    }
};

exports.cancelOrder = async (req, res) => {
    const orderId = req.params.id;
    const restaurantId = req.user.restaurantId;

    try {
        await db.query('BEGIN');

        // 1. Get order items to return stock
        const itemsRes = await db.query(
            'SELECT product_id, quantity FROM order_items WHERE order_id = $1',
            [orderId]
        );

        // 2. Return stock
        for (const item of itemsRes.rows) {
            const recipeResult = await db.query(
                'SELECT ingredient_id, quantity FROM product_ingredients WHERE product_id = $1',
                [item.product_id]
            );

            for (const recipe of recipeResult.rows) {
                const revertAmount = recipe.quantity * item.quantity;
                await db.query(
                    'UPDATE ingredients SET current_stock = current_stock + $1 WHERE id = $2',
                    [revertAmount, recipe.ingredient_id]
                );
                await db.query(
                    `INSERT INTO stock_logs (restaurant_id, ingredient_id, change_amount, process_type, description) 
                     VALUES ($1, $2, $3, 'entry', $4)`,
                    [restaurantId, recipe.ingredient_id, revertAmount, `İPTAL: Sipariş #${orderId}`]
                );
            }
        }

        // 3. Mark Order as cancelled
        await db.query(
            "UPDATE orders SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP WHERE id = $1 AND restaurant_id = $2",
            [orderId, restaurantId]
        );

        await db.query('COMMIT');
        req.io.to(`restaurant_${restaurantId}`).emit('order_updated', { id: orderId });
        res.json({ message: 'Sipariş iptal edildi, stoklar iade edildi.' });
    } catch (err) {
        await db.query('ROLLBACK');
        res.status(500).json({ error: err.message });
    }
};

// --- SİPARİŞ LİSTELEME (Veresiye & Geçmiş İçin) ---
exports.getOrders = async (req, res) => {
    try {
        const { status } = req.query;
        let query = `
            SELECT 
                o.id, o.created_at, o.total_amount, o.status, o.payment_method,
                COALESCE(tc.name, pc.name) as customer_name, 
                t.name as table_name,
                o.customer_id, -- Explicitly select customer_id
                json_agg(json_build_object(
                    'product_id', oi.product_id,
                    'name', p.name, 
                    'price', p.price,
                    'quantity', oi.quantity,
                    'image_url', p.image_url
                )) as items
            FROM orders o
            LEFT JOIN table_customers tc ON o.customer_id = tc.id
            LEFT JOIN customers pc ON o.customer_id = pc.id
            LEFT JOIN tables t ON o.table_id = t.id
            LEFT JOIN order_items oi ON o.id = oi.order_id
            LEFT JOIN products p ON oi.product_id = p.id
            WHERE o.restaurant_id = $1
        `;
        const params = [req.user.restaurantId];

        if (status) {
            query += ` AND o.status = $2`;
            params.push(status);
        }

        // Use updated_at for completed orders to reflect payment time, created_at for others
        query += ` GROUP BY o.id, tc.name, pc.name, t.name ORDER BY 
        CASE WHEN o.status = 'completed' THEN o.updated_at ELSE o.created_at END DESC LIMIT 100`;

        const result = await db.query(query, params);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

// --- RAPORLAR ---
exports.getMonthlyReport = async (req, res) => {
    try {
        const sql = `
            SELECT to_char(updated_at, 'YYYY-MM') as month, SUM(total_amount) as total_sales, COUNT(id) as order_count
            FROM orders
            WHERE restaurant_id = $1 AND status IN ('completed', 'cari')
            GROUP BY month
            ORDER BY month DESC
        `;
        const result = await db.query(sql, [req.user.restaurantId]);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.getDailyReport = async (req, res) => {
    const { period, date } = req.query; // 'day', 'month', 'year' + optional 'date'
    try {
        const tzOffset = "AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Istanbul'";

        let parsedDate = date;
        if (date) {
            if (period === 'month' && date.length === 7) {
                parsedDate = `${date}-01`;
            } else if (period === 'year' && date.length === 4) {
                parsedDate = `${date}-01-01`;
            }
        }

        // Base comparison value: either CURRENT_TIMESTAMP or the provided 'date'
        const baseValue = parsedDate ? `'${parsedDate}'::timestamp ${tzOffset}` : `CURRENT_TIMESTAMP ${tzOffset}`;

        let dateFilter = `(updated_at ${tzOffset})::date = (${baseValue})::date`;

        if (period === 'month') {
            dateFilter = `to_char(updated_at ${tzOffset}, 'YYYY-MM') = to_char(${baseValue}, 'YYYY-MM')`;
        }
        if (period === 'year') {
            dateFilter = `to_char(updated_at ${tzOffset}, 'YYYY') = to_char(${baseValue}, 'YYYY')`;
        }

        // 1. Summary
        const summarySql = `
            SELECT 
                SUM(total_amount) as total_sales,
                COUNT(id) as total_orders,
                SUM(CASE WHEN status = 'completed' AND payment_method = 'cash' THEN total_amount ELSE 0 END) as cash_sales,
                SUM(CASE WHEN status = 'completed' AND payment_method = 'credit_card' THEN total_amount ELSE 0 END) as credit_card_sales,
                SUM(CASE WHEN status = 'cari' THEN total_amount ELSE 0 END) as veresiye_sales
            FROM orders
            WHERE restaurant_id = $1 AND status IN ('completed', 'cari') AND ${dateFilter}
        `;
        const summaryRes = await db.query(summarySql, [req.user.restaurantId]);

        // 2. Top Products
        const topProdSql = `
            SELECT p.name, SUM(oi.quantity) as quantity, SUM(oi.quantity * oi.price_at_time) as total_revenue
            FROM order_items oi
            JOIN orders o ON oi.order_id = o.id
            JOIN products p ON oi.product_id = p.id
            WHERE o.restaurant_id = $1 AND o.status IN ('completed', 'cari') AND ${dateFilter.replace(/updated_at/g, 'o.updated_at')}
            GROUP BY p.name
            ORDER BY quantity DESC
            LIMIT 5
        `;
        const topProdRes = await db.query(topProdSql, [req.user.restaurantId]);

        // 3. All Orders for this period (YENI)
        const allOrdersSql = `
            SELECT o.*, COALESCE(tc.name, pc.name) as customer_name, t.name as table_name
            FROM orders o
            LEFT JOIN table_customers tc ON o.customer_id = tc.id
            LEFT JOIN customers pc ON o.customer_id = pc.id
            LEFT JOIN tables t ON o.table_id = t.id
            WHERE o.restaurant_id = $1 AND o.status IN ('completed', 'cari', 'cancelled') AND ${dateFilter.replace(/updated_at/g, 'o.updated_at')}
            ORDER BY o.updated_at DESC
        `;
        const allOrdersRes = await db.query(allOrdersSql, [req.user.restaurantId]);

        // 4. Peak Hour (YENI)
        const peakHourSql = `
            SELECT extract(hour from updated_at ${tzOffset}) as peak_hour, COUNT(*) as count
            FROM orders
            WHERE restaurant_id = $1 AND status IN ('completed', 'cari') AND ${dateFilter}
            GROUP BY peak_hour
            ORDER BY count DESC
            LIMIT 1
        `;
        const peakHourRes = await db.query(peakHourSql, [req.user.restaurantId]);

        // 5. Peak Day (YENI - Only useful for Month/Year)
        const peakDaySql = `
            SELECT to_char(updated_at ${tzOffset}, 'Day') as peak_day, COUNT(*) as count
            FROM orders
            WHERE restaurant_id = $1 AND status IN ('completed', 'cari') AND ${dateFilter}
            GROUP BY peak_day
            ORDER BY count DESC
            LIMIT 1
        `;
        const peakDayRes = await db.query(peakDaySql, [req.user.restaurantId]);

        res.json({
            summary: summaryRes.rows[0],
            top_products: topProdRes.rows,
            all_orders: allOrdersRes.rows,
            peak_hour: peakHourRes.rows[0] ? peakHourRes.rows[0].peak_hour : null,
            peak_day: peakDayRes.rows[0] ? peakDayRes.rows[0].peak_day : null
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

// --- STOK YÖNETİMİ ---
exports.getIngredients = async (req, res) => {
    try {
        const result = await db.query('SELECT * FROM ingredients WHERE restaurant_id = $1 ORDER BY name ASC', [req.user.restaurantId]);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.createIngredient = async (req, res) => {
    const { name, unit, min_limit } = req.body;
    try {
        const result = await db.query(
            'INSERT INTO ingredients (restaurant_id, name, unit, min_limit) VALUES ($1, $2, $3, $4) RETURNING *',
            [req.user.restaurantId, name, unit, min_limit || 0]
        );
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.stockTransaction = async (req, res) => {
    const { ingredient_id, change_amount, process_type, description } = req.body;
    // change_amount should be positive for entry, negative for exit/waste

    try {
        await db.query('BEGIN');

        // 1. Update Stock
        await db.query(
            'UPDATE ingredients SET current_stock = current_stock + $1 WHERE id = $2 AND restaurant_id = $3',
            [change_amount, ingredient_id, req.user.restaurantId]
        );

        // 2. Log
        await db.query(
            'INSERT INTO stock_logs (restaurant_id, ingredient_id, change_amount, process_type, description) VALUES ($1, $2, $3, $4, $5)',
            [req.user.restaurantId, ingredient_id, change_amount, process_type, description]
        );

        await db.query('COMMIT');
        res.json({ message: 'Stok işlemi başarılı' });
    } catch (err) {
        await db.query('ROLLBACK');
        res.status(500).json({ error: err.message });
    }
};

// --- MÜŞTERİLER (Global) ---
exports.getCustomers = async (req, res) => {
    try {
        const query = `
            SELECT c.*, 
            CASE 
                WHEN EXISTS (SELECT 1 FROM table_customers tc WHERE tc.permanent_customer_id = c.id AND tc.status = 'active') THEN 'active' 
                ELSE 'passive' 
            END as status
            FROM customers c 
            WHERE c.restaurant_id = $1 
            ORDER BY c.name ASC
        `;
        const result = await db.query(query, [req.user.restaurantId]);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.createCustomer = async (req, res) => {
    const { name, phone, is_english } = req.body;
    try {
        const result = await db.query(
            "INSERT INTO customers (restaurant_id, name, phone, status, is_english) VALUES ($1, $2, $3, 'passive', $4) RETURNING *",
            [req.user.restaurantId, name, phone, is_english || false]
        );
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.importCustomers = async (req, res) => {
    const { names } = req.body; // Array of strings
    if (!names || !Array.isArray(names)) return res.status(400).json({ error: "İsim listesi gerekli" });

    let addedCount = 0;
    try {
        await db.query('BEGIN');
        for (const name of names) {
            if (!name || !name.trim()) continue;

            // Check existence
            const check = await db.query(
                'SELECT id FROM customers WHERE restaurant_id = $1 AND LOWER(name) = LOWER($2)',
                [req.user.restaurantId, name.trim()]
            );

            if (check.rows.length === 0) {
                await db.query(
                    "INSERT INTO customers (restaurant_id, name, status) VALUES ($1, $2, 'passive')",
                    [req.user.restaurantId, name.trim()]
                );
                addedCount++;
            }
        }
        await db.query('COMMIT');
        res.json({ message: `${addedCount} yeni müşteri başarıyla eklendi.` });
    } catch (err) {
        await db.query('ROLLBACK');
        res.status(500).json({ error: err.message });
    }
};

// --- MASA MÜŞTERİSİ İŞLEMLERİ (Table Customers) ---
exports.addTableCustomer = async (req, res) => {
    const { name, permanent_customer_id, is_english } = req.body; // permanent_id optional
    const { tableId } = req.params;

    try {
        const result = await db.query(
            'INSERT INTO table_customers (restaurant_id, table_id, name, permanent_customer_id, is_english) VALUES ($1, $2, $3, $4, $5) RETURNING *',
            [req.user.restaurantId, tableId, name, permanent_customer_id, is_english || false]
        );

        // Masayı occupied yap
        await db.query('UPDATE tables SET status = $1 WHERE id = $2', ['occupied', tableId]);
        req.io.to(`restaurant_${req.user.restaurantId}`).emit('table_updated');

        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.getTableCustomers = async (req, res) => {
    const { tableId } = req.params;
    try {
        const result = await db.query(
            "SELECT * FROM table_customers WHERE table_id = $1 AND status IN ('active', 'remote') AND restaurant_id = $2",
            [tableId, req.user.restaurantId]
        );
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

// --- MASA İŞLEMLERİ (Devam) ---
exports.updateTableStatus = async (req, res) => {
    const { status } = req.body;
    try {
        await db.query('UPDATE tables SET status = $1 WHERE id = $2 AND restaurant_id = $3', [status, req.params.id, req.user.restaurantId]);
        req.io.to(`restaurant_${req.user.restaurantId}`).emit('table_updated');
        res.json({ message: "Masa güncellendi" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.deleteTable = async (req, res) => {
    try {
        await db.query('DELETE FROM tables WHERE id = $1 AND restaurant_id = $2', [req.params.id, req.user.restaurantId]);
        req.io.to(`restaurant_${req.user.restaurantId}`).emit('table_updated');
        res.json({ message: "Masa silindi" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

// --- SİPARİŞ ÖDEME & DETAY ---
exports.getCustomerOrders = async (req, res) => {
    try {
        const result = await db.query(`
            SELECT 
                o.id as order_id, o.created_at, o.total_amount, o.payment_method, o.status,
                json_agg(json_build_object(
                    'name', p.name, 
                    'quantity', oi.quantity, 
                    'price', oi.price_at_time,
                    'note', oi.note
                )) as items
            FROM orders o
            JOIN order_items oi ON o.id = oi.order_id
            JOIN products p ON oi.product_id = p.id
            WHERE o.customer_id = $1 AND o.restaurant_id = $2
            GROUP BY o.id
            ORDER BY o.created_at DESC
        `, [req.params.customerId, req.user.restaurantId]);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.payOrder = async (req, res) => {
    const orderId = req.params.id;
    const { payment_method } = req.body;

    try {
        await db.query('BEGIN');
        const orderRes = await db.query(
            'UPDATE orders SET status = $1, payment_method = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3 AND restaurant_id = $4 RETURNING table_id',
            ['completed', payment_method || 'cash', orderId, req.user.restaurantId]
        );

        if (orderRes.rows.length === 0) throw new Error('Sipariş bulunamadı');
        const tableId = orderRes.rows[0].table_id;

        if (tableId) {
            await db.query('UPDATE tables SET status = $1 WHERE id = $2', ['free', tableId]);
        }

        await db.query('COMMIT');
        req.io.to(`restaurant_${req.user.restaurantId}`).emit('order_updated');
        req.io.to(`restaurant_${req.user.restaurantId}`).emit('table_updated');
        res.json({ message: "Ödeme alındı." });
    } catch (err) {
        await db.query('ROLLBACK');
        res.status(500).json({ error: err.message });
    }
};

exports.payBulk = async (req, res) => {
    const { order_ids, payment_method } = req.body;
    try {
        await db.query(
            'UPDATE orders SET status = $1, payment_method = $2, updated_at = CURRENT_TIMESTAMP WHERE id = ANY($3) AND restaurant_id = $4',
            ['completed', payment_method || 'cash', order_ids, req.user.restaurantId]
        );
        const tableRes = await db.query('SELECT table_id FROM orders WHERE id = $1', [order_ids[0]]);
        if (tableRes.rows.length > 0 && tableRes.rows[0].table_id) {
            await db.query('UPDATE tables SET status = $1 WHERE id = $2', ['free', tableRes.rows[0].table_id]);
        }
        req.io.to(`restaurant_${req.user.restaurantId}`).emit('order_updated');
        req.io.to(`restaurant_${req.user.restaurantId}`).emit('table_updated');
        res.json({ message: "Toplu ödeme alındı." });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

// ... (Existing code)

exports.markVeresiye = async (req, res) => {
    const { order_id } = req.body;
    try {
        await db.query(
            "UPDATE orders SET status = 'cari', table_id = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = $1 AND restaurant_id = $2",
            [order_id, req.user.restaurantId]
        );
        req.io.to(`restaurant_${req.user.restaurantId}`).emit('order_updated');
        req.io.to(`restaurant_${req.user.restaurantId}`).emit('table_updated');
        res.json({ message: "Veresiye kaydedildi" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.collectVeresiye = async (req, res) => {
    const { order_id } = req.params; // Note: params.id or params.order_id depending on route
    const { payment_method } = req.body;

    try {
        const result = await db.query(
            "UPDATE orders SET status = 'completed', payment_method = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 AND restaurant_id = $3 RETURNING *",
            [payment_method || 'cash', order_id, req.user.restaurantId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: "Sipariş bulunamadı" });
        }

        req.io.to(`restaurant_${req.user.restaurantId}`).emit('order_updated');
        res.json({ message: "Tahsilat başarılı" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

// --- MASA MÜŞTERİ HAREKETLERİ ---
exports.moveCustomerRemote = async (req, res) => {
    try {
        await db.query("UPDATE table_customers SET status = 'remote' WHERE id = $1 AND restaurant_id = $2", [req.params.customerId, req.user.restaurantId]);
        req.io.to(`restaurant_${req.user.restaurantId}`).emit('table_updated');
        res.json({ message: "Müşteri taşıma başarılı" });
    } catch (err) { res.status(500).json({ error: err.message }); }
};

exports.moveCustomerActive = async (req, res) => {
    try {
        // If retrieving, which table? Usually the requested one or logic needs table_id.
        // Frontend sends PUT /tables/:tableId/customers/:customerId/move-active
        // So we update table_id to req.params.tableId and status to active
        await db.query(
            "UPDATE table_customers SET status = 'active', table_id = $1 WHERE id = $2 AND restaurant_id = $3",
            [req.params.tableId, req.params.customerId, req.user.restaurantId]
        );
        req.io.to(`restaurant_${req.user.restaurantId}`).emit('table_updated');
        res.json({ message: "Müşteri geri alındı" });
    } catch (err) { res.status(500).json({ error: err.message }); }
};

exports.getAllActiveCustomers = async (req, res) => {
    try {
        const result = await db.query(
            "SELECT * FROM table_customers WHERE status = 'active' AND restaurant_id = $1 ORDER BY created_at DESC",
            [req.user.restaurantId]
        );
        res.json(result.rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
};

exports.getRemoteCustomers = async (req, res) => {
    try {
        const result = await db.query(
            "SELECT * FROM table_customers WHERE status = 'remote' AND restaurant_id = $1 ORDER BY created_at DESC",
            [req.user.restaurantId]
        );
        res.json(result.rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
};

exports.removeCustomerSession = async (req, res) => {
    try {
        await db.query("UPDATE table_customers SET status = 'left' WHERE id = $1 AND restaurant_id = $2", [req.params.customerId, req.user.restaurantId]);
        const countRes = await db.query(
            "SELECT COUNT(*) FROM table_customers WHERE table_id = $1 AND status IN ('active', 'remote') AND restaurant_id = $2",
            [req.params.tableId, req.user.restaurantId]
        );
        if (parseInt(countRes.rows[0].count) === 0) {
            await db.query("UPDATE tables SET status = 'free' WHERE id = $1", [req.params.tableId]);
        }
        req.io.to(`restaurant_${req.user.restaurantId}`).emit('table_updated');
        res.json({ message: "Müşteri ayrıldı" });
    } catch (err) { res.status(500).json({ error: err.message }); }
};

// --- REÇETE ---
exports.getProductIngredients = async (req, res) => {
    try {
        const result = await db.query(`
            SELECT pi.id, pi.quantity, i.name, i.unit, i.id as ingredient_id
            FROM product_ingredients pi
            JOIN products p ON pi.product_id = p.id
            JOIN ingredients i ON pi.ingredient_id = i.id
            WHERE pi.product_id = $1 AND p.restaurant_id = $2
        `, [req.params.id, req.user.restaurantId]);
        res.json(result.rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
};

exports.addProductIngredient = async (req, res) => {
    const { ingredient_id, quantity } = req.body;
    try {
        await db.query(
            "INSERT INTO product_ingredients (product_id, ingredient_id, quantity) VALUES ($1, $2, $3)",
            [req.params.id, ingredient_id, quantity]
        );
        res.json({ message: "Reçete eklendi" });
    } catch (err) { res.status(500).json({ error: err.message }); }
};

exports.removeProductIngredient = async (req, res) => {
    try {
        await db.query("DELETE FROM product_ingredients WHERE id = $1", [req.params.ingId]);
        res.json({ message: "Reçete silindi" });
    } catch (err) { res.status(500).json({ error: err.message }); }
};

// --- YAZICI İŞLEMLERİ ---
exports.printOrder = async (req, res) => {
    try {
        const orderId = req.params.id;
        const restaurantId = req.user.restaurantId;

        // 1. Fetch Order with Customer Details
        const orderRes = await db.query(`
            SELECT o.*, 
                   COALESCE(tc.name, pc.name) as customer_name,
                   COALESCE(tc.is_english, pc.is_english) as is_english
            FROM orders o
            LEFT JOIN table_customers tc ON o.customer_id = tc.id
            LEFT JOIN customers pc ON o.customer_id = pc.id
            WHERE o.id = $1 AND o.restaurant_id = $2
        `, [orderId, restaurantId]);

        if (orderRes.rows.length === 0) return res.status(404).json({ error: "Sipariş bulunamadı" });
        const order = orderRes.rows[0];

        // 2. Fetch Table (if exists)
        let table = null;
        if (order.table_id) {
            const tableRes = await db.query('SELECT * FROM tables WHERE id = $1', [order.table_id]);
            table = tableRes.rows[0];
            if (table) table.customerName = order.customer_name;
        }

        // 3. Fetch Items
        const itemsRes = await db.query(`
            SELECT p.name, oi.quantity, oi.price_at_time as price, oi.note
            FROM order_items oi
            JOIN products p ON oi.product_id = p.id
            WHERE oi.order_id = $1
        `, [orderId]);

        // 4. Calculate GBP if English
        if (order.is_english) {
            const rateFromAPI = await printer.getGBPToTRYRate(); // e.g. 0.02 (1 TRY = 0.02 GBP)
            const marketRate = 1 / rateFromAPI; // e.g. 50.0 (1 GBP = 50 TRY)
            const effectiveRate = marketRate - 1.5; // e.g. 48.5

            order.gbp_total = Math.ceil(parseFloat(order.total_amount) / effectiveRate);
            console.log(`[GBP Calc] Total: ${order.total_amount}, Market: ${marketRate.toFixed(2)}, Effective: ${effectiveRate.toFixed(2)}, Result: ${order.gbp_total}`);
        }

        // 5. Print
        printer.printOrder(order, table, itemsRes.rows, req.io, restaurantId);

        res.json({ message: "Yazdırma işlemi başlatıldı" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.testPrinter = async (req, res) => {
    const { ip, port } = req.body;
    try {
        await printer.testPrint(ip, port);
        res.json({ message: "Test başarılı" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};
