const db = require('../config/db');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

exports.register = async (req, res) => {
    const { restaurantName, username, password, licenseType } = req.body;

    if (!restaurantName || !username || !password) {
        return res.status(400).json({ error: 'All fields are required' });
    }

    try {
        let expiryInterval = "INTERVAL '14 days'"; // Default Trial
        if (licenseType === 'annual') expiryInterval = "INTERVAL '1 year'";
        if (licenseType === 'lifetime') expiryInterval = "INTERVAL '100 years'";

        // 1. Create Restaurant with specific license
        const restResult = await db.query(
            `INSERT INTO restaurants (name, license_type, license_expiry_date, is_active) 
             VALUES ($1, $2, CURRENT_TIMESTAMP + ${expiryInterval}, true) RETURNING id`,
            [restaurantName, licenseType || 'trial']
        );
        const restaurantId = restResult.rows[0].id;

        // 2. Hash Password
        const hashedPassword = await bcrypt.hash(password, 10);

        // 3. Create User
        await db.query(
            'INSERT INTO users (restaurant_id, username, password, role) VALUES ($1, $2, $3, $4) RETURNING id',
            [restaurantId, username, hashedPassword, 'admin']
        );

        // 4. Seed Default Data (Categories & Tables)
        // Default Categories
        const catResult = await db.query(
            `INSERT INTO categories (restaurant_id, name) VALUES 
            ($1, 'Başlangıçlar'), ($1, 'Ana Yemekler'), ($1, 'İçecekler'), ($1, 'Tatlılar') 
            RETURNING id, name`,
            [restaurantId]
        );

        // Add a sample product if categories exist
        if (catResult.rows.length > 0) {
            await db.query(
                `INSERT INTO products (restaurant_id, category_id, name, price) VALUES 
                ($1, $2, 'Mercimek Çorbası', 120),
                ($1, $2, 'Mevsim Salata', 90)`,
                [restaurantId, catResult.rows[0].id]
            );
        }

        // Default Tables
        await db.query(
            `INSERT INTO tables (restaurant_id, name, section, status) VALUES 
            ($1, 'Masa 1', 'Salon', 'free'),
            ($1, 'Masa 2', 'Salon', 'free'),
            ($1, 'Masa 3', 'Bahçe', 'free'),
            ($1, 'Masa 4', 'Bahçe', 'free')`,
            [restaurantId]
        );

        res.status(201).json({ message: 'Restaurant created with default data!', restaurantId });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Registration failed' });
    }
};

exports.login = async (req, res) => {
    const { username, password } = req.body;

    try {
        const result = await db.query('SELECT * FROM users WHERE username = $1', [username]);
        const user = result.rows[0];

        if (!user) return res.status(401).json({ error: 'Invalid credentials' });

        const validPassword = await bcrypt.compare(password, user.password);
        if (!validPassword) return res.status(401).json({ error: 'Invalid credentials' });

        const token = jwt.sign(
            { userId: user.id, restaurantId: user.restaurant_id, role: user.role },
            process.env.JWT_SECRET,
            { expiresIn: '24h' }
        );

        res.json({ token, role: user.role, restaurantId: user.restaurant_id });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Login failed' });
    }
};

exports.superAdminLogin = async (req, res) => {
    const { username, password } = req.body;

    try {
        const result = await db.query('SELECT * FROM super_admins WHERE username = $1', [username]);
        const admin = result.rows[0];

        if (!admin) return res.status(401).json({ error: 'Invalid super admin credentials' });

        const validPassword = await bcrypt.compare(password, admin.password_hash);
        if (!validPassword) return res.status(401).json({ error: 'Invalid super admin credentials' });

        const token = jwt.sign(
            { superAdminId: admin.id, role: 'super_admin' },
            process.env.JWT_SECRET,
            { expiresIn: '24h' }
        );

        res.json({ token, role: 'super_admin' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Super Admin Login failed' });
    }
};
