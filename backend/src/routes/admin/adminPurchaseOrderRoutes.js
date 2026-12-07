const express = require('express');
const router = express.Router();
const {
  getPurchaseOrders,
  getPurchaseOrderOptions,
  getPurchaseOrderSkus,
  createPurchaseOrder,
  updatePurchaseOrder,
  cancelPurchaseOrder
} = require('../../controllers/admin/adminPurchaseOrderController');

// GET /api/v1/admin/purchase-orders/options — Danh sách NCC & biến thể SKU (ưu tiên sắp hết hàng)
router.get('/options', getPurchaseOrderOptions);

// GET /api/v1/admin/purchase-orders/skus — Danh sách biến thể SKU kèm mảng supplierIds được phép phân phối
router.get('/skus', getPurchaseOrderSkus);

// GET /api/v1/admin/purchase-orders — Danh sách tất cả đơn đặt hàng NCC (PO)
router.get('/', getPurchaseOrders);

// POST /api/v1/admin/purchase-orders — Tạo đơn đặt hàng NCC mới & gửi thông báo tới NCC (Role 4)
router.post('/', createPurchaseOrder);

// PUT /api/v1/admin/purchase-orders/:id/cancel — Hủy/thu hồi đơn PO đang ở trạng thái ChoNCCXacNhan
router.put('/:id/cancel', cancelPurchaseOrder);

// PUT /api/v1/admin/purchase-orders/:id — Cập nhật SKU, số lượng, đơn giá và ghi chú đơn PO ở trạng thái ChoNCCXacNhan
router.put('/:id', updatePurchaseOrder);

module.exports = router;
