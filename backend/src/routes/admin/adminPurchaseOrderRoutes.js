const express = require('express');
const router = express.Router();
const {
  getPurchaseOrders,
  getPurchaseOrderOptions,
  getPurchaseOrderSkus,
  createPurchaseOrder
} = require('../../controllers/admin/adminPurchaseOrderController');

// GET /api/v1/admin/purchase-orders/options — Danh sách NCC & biến thể SKU (ưu tiên sắp hết hàng)
router.get('/options', getPurchaseOrderOptions);

// GET /api/v1/admin/purchase-orders/skus — Danh sách biến thể SKU kèm mảng supplierIds được phép phân phối
router.get('/skus', getPurchaseOrderSkus);

// GET /api/v1/admin/purchase-orders — Danh sách tất cả đơn đặt hàng NCC (PO)
router.get('/', getPurchaseOrders);

// POST /api/v1/admin/purchase-orders — Tạo đơn đặt hàng NCC mới & gửi thông báo tới NCC (Role 4)
router.post('/', createPurchaseOrder);

module.exports = router;
