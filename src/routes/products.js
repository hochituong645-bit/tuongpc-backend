const express = require('express');
const router = express.Router();
const { getProducts, getProductById, getCategories, getFeaturedProducts, getBrands } = require('../controllers/productController');

router.get('/', getProducts);
router.get('/featured', getFeaturedProducts);
router.get('/brands', getBrands);
router.get('/categories', getCategories);
router.get('/:id', getProductById);

module.exports = router;
