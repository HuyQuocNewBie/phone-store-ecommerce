const express = require('express');
const router = express.Router();
const inventoryController = require('../../controllers/admin/inventoryController');
const { verifyToken, verifyAdmin } = require('../../middlewares/authMiddleware');

// Áp dụng middleware xác thực token & kiểm tra quyền Admin
router.use(verifyToken, verifyAdmin);

// 1. GET /api/v1/admin/inventory/stock-list - Lấy danh sách tồn kho (Chỉ xem)
router.get('/stock-list', inventoryController.getStockList);

// 1b. GET /api/v1/admin/inventory/history - Lấy lịch sử nhập/xuất kho (Chỉ xem)
router.get('/history', inventoryController.getInventoryHistory);

// 2. POST /api/v1/admin/inventory/import - Tạo phiếu nhập kho mới
// ĐÃ KHÓA: nhập kho tự do ngoài luồng PO. Chỉ nhập kho qua đơn PO.
router.post('/import', (req, res) =>
  res.status(410).json({
    success: false,
    message: 'API nhập kho tự do đã bị khóa. Vui lòng nhập kho thông qua đơn đặt hàng PO.'
  })
);

module.exports = router;
