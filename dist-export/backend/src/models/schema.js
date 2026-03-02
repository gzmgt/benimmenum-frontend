const db = require('../config/db');

const up = async () => {
    try {
        await db.query(`
            -- 1. Restaurants (Tenants)
            CREATE TABLE IF NOT EXISTS restaurants (
                id SERIAL PRIMARY KEY,
                name VARCHAR(255) NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );

            -- 2. Users (Admins/Staff)
            CREATE TABLE IF NOT EXISTS users (
                id SERIAL PRIMARY KEY,
                restaurant_id INTEGER REFERENCES restaurants(id),
                username VARCHAR(50) UNIQUE NOT NULL,
                password VARCHAR(255) NOT NULL,
                role VARCHAR(20) DEFAULT 'admin', -- 'admin', 'waiter', 'kitchen'
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );

            -- 3. Categories (Multi-tenant)
            CREATE TABLE IF NOT EXISTS categories (
                id SERIAL PRIMARY KEY,
                restaurant_id INTEGER REFERENCES restaurants(id),
                name VARCHAR(100) NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );

            -- 4. Products (Multi-tenant)
            CREATE TABLE IF NOT EXISTS products (
                id SERIAL PRIMARY KEY,
                restaurant_id INTEGER REFERENCES restaurants(id),
                category_id INTEGER REFERENCES categories(id),
                name VARCHAR(100) NOT NULL,
                price DECIMAL(10, 2) NOT NULL,
                image_url TEXT,
                description TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );

             -- 5. Tables (Multi-tenant)
             CREATE TABLE IF NOT EXISTS tables (
                id SERIAL PRIMARY KEY,
                restaurant_id INTEGER REFERENCES restaurants(id),
                name VARCHAR(50) NOT NULL,
                section VARCHAR(50),
                status VARCHAR(20) DEFAULT 'free', -- 'free', 'occupied'
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
             );

             -- 6. Customers (Multi-tenant - Global Directory)
             CREATE TABLE IF NOT EXISTS customers (
                id SERIAL PRIMARY KEY,
                restaurant_id INTEGER REFERENCES restaurants(id),
                name VARCHAR(100) NOT NULL,
                phone VARCHAR(20),
                status VARCHAR(20) DEFAULT 'passive',
                last_visit TIMESTAMP,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
             );

             -- 7. Orders (Multi-tenant)
             CREATE TABLE IF NOT EXISTS orders (
                id SERIAL PRIMARY KEY,
                restaurant_id INTEGER REFERENCES restaurants(id),
                table_id INTEGER REFERENCES tables(id),
                customer_id INTEGER, -- Link to session customer if needed
                total_amount DECIMAL(10, 2) DEFAULT 0,
                status VARCHAR(20) DEFAULT 'pending', -- 'pending', 'completed', 'cancelled'
                payment_method VARCHAR(20),
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
             );

             -- 8. Order Items
             CREATE TABLE IF NOT EXISTS order_items (
                id SERIAL PRIMARY KEY,
                order_id INTEGER REFERENCES orders(id),
                product_id INTEGER REFERENCES products(id),
                quantity INTEGER DEFAULT 1,
                price_at_time DECIMAL(10, 2) NOT NULL,
                note TEXT
             );

             -- 9. Ingredients (Multi-tenant)
             CREATE TABLE IF NOT EXISTS ingredients (
                id SERIAL PRIMARY KEY,
                restaurant_id INTEGER REFERENCES restaurants(id),
                name VARCHAR(100) NOT NULL,
                unit VARCHAR(20),
                current_stock REAL DEFAULT 0,
                min_limit REAL DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
             );

             -- 10. Product Ingredients (Recipe)
             CREATE TABLE IF NOT EXISTS product_ingredients (
                id SERIAL PRIMARY KEY,
                product_id INTEGER REFERENCES products(id),
                ingredient_id INTEGER REFERENCES ingredients(id),
                quantity REAL NOT NULL
             );

             -- 11. Stock Logs
             CREATE TABLE IF NOT EXISTS stock_logs (
                id SERIAL PRIMARY KEY,
                restaurant_id INTEGER REFERENCES restaurants(id),
                ingredient_id INTEGER REFERENCES ingredients(id),
                change_amount REAL NOT NULL,
                process_type VARCHAR(20), -- entry, exit
                description TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
             );

             -- 12. Table Customers (Sessions)
             CREATE TABLE IF NOT EXISTS table_customers (
                id SERIAL PRIMARY KEY,
                restaurant_id INTEGER REFERENCES restaurants(id),
                table_id INTEGER REFERENCES tables(id),
                name VARCHAR(100),
                status VARCHAR(20) DEFAULT 'active', -- active, passive, remote
                permanent_customer_id INTEGER REFERENCES customers(id),
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
             );
        `);
        console.log('Database Schema Sync Complete');
    } catch (err) {
        console.error('Migration Failed:', err);
    }
};

up();
