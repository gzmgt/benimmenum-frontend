const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
require('dotenv').config();

const app = express();
const server = http.createServer(app);

// Socket.io Setup
const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST", "PUT", "DELETE"]
    }
});

// Middleware
app.use(cors());
app.use(express.json());

// Make io accessible in routes
app.use((req, res, next) => {
    req.io = io;
    next();
});

// Import Routes
const authRoutes = require('./src/routes/authRoutes');
const productsController = require('./src/controllers/productsController');
const apiController = require('./src/controllers/apiController'); // General API
const authMiddleware = require('./src/middleware/authMiddleware');

// Use Routes
app.get('/', (req, res) => res.send('Restoran API (SaaS Mode) is Running...'));
app.use('/api/auth', authRoutes);

// Protected Routes
const apiRouter = express.Router();
apiRouter.use(authMiddleware);

// Super Admin Routes
const superAdminController = require('./src/controllers/superAdminController');
apiRouter.get('/superadmin/restaurants', superAdminController.getAllRestaurants);
apiRouter.put('/superadmin/restaurants/:id/license', superAdminController.updateRestaurantLicense);

// Products
const imagesController = require('./src/controllers/imagesController');

// ...
apiRouter.get('/products', productsController.getAll);
apiRouter.post('/products', productsController.create);
apiRouter.put('/products/:id', productsController.update);

// Görsel Arama
apiRouter.get('/images/search', imagesController.search);

// Categories
apiRouter.get('/categories', apiController.getCategories);
apiRouter.post('/categories', apiController.createCategory);

// Tables
apiRouter.get('/tables', apiController.getTables);
apiRouter.post('/tables', apiController.createTable);
apiRouter.put('/tables/:id/status', apiController.updateTableStatus); // New
apiRouter.delete('/tables/:id', apiController.deleteTable); // New

// Orders (Creation & Payment)
apiRouter.get('/orders', apiController.getOrders);
apiRouter.post('/orders', apiController.createOrder);
apiRouter.post('/orders/:id/pay', apiController.payOrder);
apiRouter.put('/orders/:id', apiController.updateOrder);
apiRouter.post('/orders/:id/cancel', apiController.cancelOrder); // New
apiRouter.post('/orders/:id/print', apiController.printOrder); // New
apiRouter.post('/orders/pay-bulk', apiController.payBulk);
apiRouter.post('/orders/mark-veresiye', apiController.markVeresiye);
apiRouter.post('/orders/:order_id/collect-veresiye', apiController.collectVeresiye); // New
apiRouter.post('/printer/test', apiController.testPrinter); // New

// ...

// Table Customers (Session Mgmt)
apiRouter.get('/tables/:tableId/customers', apiController.getTableCustomers);
apiRouter.get('/customers/active', apiController.getAllActiveCustomers); // New: For QuickOrder
apiRouter.get('/customers/remote', apiController.getRemoteCustomers); // New
apiRouter.get('/customers', apiController.getCustomers); // Directory (Global)
apiRouter.put('/customers/:id/toggle-english', apiController.toggleEnglishCustomer); // New
apiRouter.post('/customers/import', apiController.importCustomers); // Bulk Import
apiRouter.post('/tables/:tableId/customers', apiController.addTableCustomer);
apiRouter.put('/tables/:tableId/customers/:customerId/move-remote', apiController.moveCustomerRemote);
apiRouter.put('/tables/:tableId/customers/:customerId/move-active', apiController.moveCustomerActive);
apiRouter.delete('/tables/:tableId/customers/:customerId', apiController.removeCustomerSession);
apiRouter.get('/customers/:customerId/orders', apiController.getCustomerOrders); // Missing Route Added

// Reports
apiRouter.get('/reports/daily', apiController.getDailyReport);
apiRouter.get('/reports/monthly', apiController.getMonthlyReport);

// Stock & Ingredients
apiRouter.get('/ingredients', apiController.getIngredients);
apiRouter.post('/ingredients', apiController.createIngredient);
apiRouter.post('/stock/transaction', apiController.stockTransaction);

// Product Ingredients (Recipes)
apiRouter.get('/products/:id/ingredients', apiController.getProductIngredients);
apiRouter.post('/products/:id/ingredients', apiController.addProductIngredient);
apiRouter.delete('/products/:id/ingredients/:ingId', apiController.removeProductIngredient);

app.use('/api', apiRouter);


// Socket Events
io.on('connection', (socket) => {
    console.log('New client connected:', socket.id);

    // Join a room based on restaurant_id (Multi-tenant Realtime)
    socket.on('join_restaurant', (restaurantId) => {
        if (restaurantId) {
            socket.join(`restaurant_${restaurantId}`);
            console.log(`Socket ${socket.id} joined restaurant_${restaurantId}`);
        }
    });

    socket.on('disconnect', () => {
        console.log('Client disconnected:', socket.id);
    });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));
