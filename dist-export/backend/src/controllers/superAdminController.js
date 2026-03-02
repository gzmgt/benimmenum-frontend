const db = require('../config/db');

// --- SUPER ADMIN SADECE ---
// Tüm restoranları getir
exports.getAllRestaurants = async (req, res) => {
    try {
        if (req.user.role !== 'super_admin') {
            return res.status(403).json({ error: 'Yetkisiz erişim' });
        }

        const result = await db.query(`
            SELECT r.*, 
                   (SELECT COUNT(*) FROM users u WHERE u.restaurant_id = r.id) as user_count,
                   (SELECT COUNT(*) FROM orders o WHERE o.restaurant_id = r.id) as total_orders
            FROM restaurants r 
            ORDER BY r.created_at DESC
        `);

        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

// Restoran lisansını veya durumunu güncelle
exports.updateRestaurantLicense = async (req, res) => {
    try {
        if (req.user.role !== 'super_admin') {
            return res.status(403).json({ error: 'Yetkisiz erişim' });
        }

        const { id } = req.params;
        const { is_active, license_type, license_expiry_date, max_tables } = req.body;

        const result = await db.query(
            `UPDATE restaurants 
             SET is_active = COALESCE($1, is_active), 
                 license_type = COALESCE($2, license_type),
                 license_expiry_date = COALESCE($3, license_expiry_date),
                 max_tables = COALESCE($4, max_tables)
             WHERE id = $5 
             RETURNING *`,
            [is_active, license_type, license_expiry_date, max_tables, id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Restoran bulunamadı' });
        }

        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};
