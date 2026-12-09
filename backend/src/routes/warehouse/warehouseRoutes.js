const express = require('express');
const router = express.Router();
const warehouseInventoryController = require('../../controllers/warehouse/warehouseInventoryController');
const { verifyToken, verifyRole } = require('../../middlewares/authMiddleware');

// Chỉ cho phép Admin (Role 1) và Nhân viên Kho (Role 3) truy cập
router.use(verifyToken, verifyRole([1, 3]));

// GET /api/v1/warehouse/variants - Lấy danh sách tất cả biến thể SKU JOIN sanpham & nhasanxuat
router.get('/variants', warehouseInventoryController.getWarehouseVariants);

module.exports = router;
