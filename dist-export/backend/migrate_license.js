const db = require('./src/config/db');

async function runMigration() {
    try {
        console.log("Migration started: Adding Super Admins & Licensing fields...");

        await db.query('BEGIN');

        // 1. Add licensing fields to restaurants table
        console.log("Updating restaurants table...");
        await db.query(`
            ALTER TABLE restaurants 
            ADD COLUMN IF NOT EXISTS license_type VARCHAR(50) DEFAULT 'trial',
            ADD COLUMN IF NOT EXISTS license_expiry_date TIMESTAMP,
            ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true,
            ADD COLUMN IF NOT EXISTS max_tables INTEGER DEFAULT 50
        `);

        // Give existing restaurants a 10-year license by default so they don't get locked out
        console.log("Setting default licenses for existing restaurants...");
        await db.query(`
            UPDATE restaurants 
            SET license_type = 'lifetime', 
                license_expiry_date = CURRENT_TIMESTAMP + INTERVAL '10 years',
                is_active = true
            WHERE license_expiry_date IS NULL
        `);

        // 2. Create super_admins table
        console.log("Creating super_admins table...");
        await db.query(`
            CREATE TABLE IF NOT EXISTS super_admins (
                id SERIAL PRIMARY KEY,
                username VARCHAR(100) UNIQUE NOT NULL,
                password_hash VARCHAR(255) NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // 3. Insert a default super admin (password: superadmin123)
        // bcrypt hash for 'superadmin123'
        const bcrypt = require('bcrypt');
        const defaultPasswordHash = await bcrypt.hash('superadmin123', 10);

        const checkSuperAdmin = await db.query('SELECT * FROM super_admins WHERE username = $1', ['admin']);
        if (checkSuperAdmin.rows.length === 0) {
            console.log("Inserting default super admin (admin / superadmin123)...");
            await db.query(`
                INSERT INTO super_admins (username, password_hash)
                VALUES ($1, $2)
            `, ['admin', defaultPasswordHash]);
        }

        await db.query('COMMIT');
        console.log("Migration completed successfully.");
    } catch (err) {
        await db.query('ROLLBACK');
        console.error("Migration failed:", err);
    } finally {
        process.exit(0);
    }
}

runMigration();
