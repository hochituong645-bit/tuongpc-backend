const express = require('express');
const router = express.Router();
const { createOrder, getOrders, getOrderById, confirmOrderReceived, deleteOrder } = require('../controllers/orderController');
const { authMiddleware } = require('../middlewares/auth');

router.use(authMiddleware);

router.get('/', getOrders);
router.post('/', createOrder);
router.get('/:id', getOrderById);
router.put('/:id/confirm', confirmOrderReceived);
router.delete('/:id', deleteOrder);

module.exports = router;
