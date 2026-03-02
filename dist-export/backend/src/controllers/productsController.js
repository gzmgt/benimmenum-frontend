const db = require('../config/db');

exports.getAll = async (req, res) => {
    try {
        // Enforce tenant isolation: WHERE restaurant_id = req.user.restaurantId
        const result = await db.query(
            'SELECT * FROM products WHERE restaurant_id = $1 ORDER BY name ASC',
            [req.user.restaurantId]
        );
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.create = async (req, res) => {
    const { name, price, category_id, image_url } = req.body;
    try {
        const result = await db.query(
            'INSERT INTO products (restaurant_id, category_id, name, price, image_url) VALUES ($1, $2, $3, $4, $5) RETURNING *',
            [req.user.restaurantId, category_id, name, price, image_url]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};

exports.update = async (req, res) => {
    const { id } = req.params;
    const { name, price, category_id, image_url } = req.body;
    try {
        const result = await db.query(
            'UPDATE products SET category_id = $1, name = $2, price = $3, image_url = $4 WHERE id = $5 AND restaurant_id = $6 RETURNING *',
            [category_id, name, price, image_url, id, req.user.restaurantId]
        );
        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Ürün bulunamadı veya yetkiniz yok.' });
        }
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
};
