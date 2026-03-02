const jwt = require('jsonwebtoken');
const db = require('../config/db');

module.exports = async (req, res, next) => {
    const token = req.headers['authorization'];
    if (!token) return res.status(403).json({ error: 'No token provided' });

    try {
        const decoded = jwt.verify(token.split(' ')[1], process.env.JWT_SECRET);
        req.user = decoded; // { userId, restaurantId, role } or { superAdminId, role: 'super_admin' }

        // If it's a super admin, let them pass
        if (req.user.role === 'super_admin') {
            return next();
        }

        // For restaurant users, check if their license is active
        const restaurantRes = await db.query(
            'SELECT is_active, license_expiry_date FROM restaurants WHERE id = $1',
            [req.user.restaurantId]
        );

        if (restaurantRes.rows.length === 0) {
            return res.status(404).json({ error: 'Restaurant not found' });
        }

        const restaurant = restaurantRes.rows[0];

        if (!restaurant.is_active) {
            return res.status(403).json({ error: 'LICENSE_INACTIVE', message: 'Your restaurant account has been deactivated.' });
        }

        if (restaurant.license_expiry_date && new Date(restaurant.license_expiry_date) < new Date()) {
            // Block POST, PUT, DELETE requests if license is expired. Allow GET requests (Read-Only mode).
            if (req.method !== 'GET') {
                return res.status(403).json({ error: 'LICENSE_EXPIRED', message: 'Your license has expired. Please renew to continue making changes.' });
            }
        }

        next();
    } catch (err) {
        res.status(401).json({ error: 'Invalid token' });
    }
};
