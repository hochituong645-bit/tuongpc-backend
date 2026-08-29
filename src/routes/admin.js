const express = require('express');
const router = express.Router();
const { authMiddleware, adminMiddleware } = require('../middlewares/auth');
const adminController = require('../controllers/adminController');

// All routes here are protected by both auth and admin middlewares
router.use(authMiddleware, adminMiddleware);

// ─── DASHBOARD ───────────────────────────────────────────────
router.get('/statistics', adminController.getStatistics);

// ─── USERS ───────────────────────────────────────────────────
router.get('/users', adminController.getUsers);
router.put('/users/:id/role', adminController.updateUserRole);
router.delete('/users/:id', adminController.deleteUser);

// ─── PROMOTIONS ──────────────────────────────────────────────
router.get('/promotions', adminController.getPromotions);
router.post('/promotions', adminController.createPromotion);
router.put('/promotions/:id', adminController.updatePromotion);
router.delete('/promotions/:id', adminController.deletePromotion);

// ─── ADS / BANNERS ───────────────────────────────────────────
router.get('/ads', adminController.getAds);
router.post('/ads', adminController.createAd);
router.put('/ads/:id', adminController.updateAd);
router.delete('/ads/:id', adminController.deleteAd);

// ─── STORE SETTINGS ──────────────────────────────────────────
router.get('/settings', adminController.getSettings);
router.put('/settings', adminController.updateSettings);

// ─── PRODUCTS ────────────────────────────────────────────────
const productController = require('../controllers/productController');
router.get('/products', productController.getAdminProducts);
router.post('/products', productController.createProduct);
router.put('/products/:id', productController.updateProduct);
router.delete('/products/:id', productController.deleteProduct);

// ─── ORDERS ──────────────────────────────────────────────────
const orderController = require('../controllers/orderController');
router.get('/orders', orderController.getAllOrders);
router.put('/orders/:id/status', orderController.updateOrderStatus);

// ─── CARTS ───────────────────────────────────────────────────
const cartController = require('../controllers/cartController');
router.get('/carts', cartController.getAllCarts);

// ─── CHATBOT ─────────────────────────────────────────────────
router.get('/chatbot/sessions', adminController.getChatbotSessions);
router.get('/chatbot/sessions/:id', adminController.getChatbotSessionDetail);

// ─── WOOCOMMERCE ─────────────────────────────────────────────
router.post('/woocommerce/sync-products', adminController.syncAllProductsToWooCommerce);

module.exports = router;
