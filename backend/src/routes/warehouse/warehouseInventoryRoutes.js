const express = require('express');
const router = express.Router();
const warehouseInventoryController = require('../../controllers/warehouse/warehouseInventoryController');
const { verifyToken, verifyRole } = require('../../middlewares/authMiddleware');

// Chỉ cho phép Admin (Role 1) và Nhân viên Kho (Role 3) truy cập
router.use(verifyToken, verifyRole([1, 3]));

// GET /api/v1/warehouse/inventory/variants - Alias lấy danh sách tất cả biến thể SKU
router.get('/variants', warehouseInventoryController.getWarehouseVariants);

// GET /api/v1/warehouse/inventory/stock-list - Lấy danh sách biến thể và TonKho thực tế
router.get('/stock-list', warehouseInventoryController.getWarehouseStockList);

// GET /api/v1/warehouse/inventory/history - Lấy lịch sử biến động nhập/xuất kho theo biến thể SKU
router.get('/history', warehouseInventoryController.getInventoryHistory);

// GET /api/v1/warehouse/inventory/adjust-requests - Lấy danh sách phiếu báo lệch kho
router.get('/adjust-requests', warehouseInventoryController.getAdjustRequests);

// GET /api/v1/warehouse/inventory/import-receipts - Lấy danh sách phiếu nhập kho
router.get('/import-receipts', warehouseInventoryController.getImportReceipts);

// GET /api/v1/warehouse/inventory/incoming-purchase-orders - Lấy danh sách đơn PO chờ về từ NCC (NCCDaGiaoKho)
router.get('/incoming-purchase-orders', warehouseInventoryController.getIncomingPurchaseOrders);

// POST /api/v1/warehouse/inventory/purchase-orders/:id/receive - Kiểm đếm & lập phiếu nhập kho từ đơn PO
router.post('/purchase-orders/:id/receive', warehouseInventoryController.receivePurchaseOrder);

// POST /api/v1/warehouse/inventory/import - Nhập kho theo biến thể (tạo phiếu chờ duyệt)
// ĐÃ KHÓA: nhập kho tự do ngoài luồng PO. Chỉ nhập kho qua đơn PO (/purchase-orders/:id/receive).
router.post('/import', (req, res) =>
  res.status(410).json({
    success: false,
    message: 'API nhập kho tự do đã bị khóa. Vui lòng nhập kho thông qua đơn đặt hàng PO.'
  })
);

// POST /api/v1/warehouse/inventory/adjust-request - Lập phiếu đề nghị điều chỉnh lệch kho theo biến thể
router.post('/adjust-request', warehouseInventoryController.createAdjustRequest);

module.exports = router;
