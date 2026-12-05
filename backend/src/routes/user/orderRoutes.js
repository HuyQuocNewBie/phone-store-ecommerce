const express = require('express');
const router = express.Router();
const orderController = require('../../controllers/user/orderController');
const shippingController = require('../../controllers/user/shippingController');
const { verifyToken } = require('../../middlewares/authMiddleware');

// Tất cả các route đơn hàng & shipping đều yêu cầu người dùng xác thực JWT Token
router.use(verifyToken);

// 1. POST /api/v1/shipping/calculate (hoặc /api/v1/orders/shipping/calculate)
router.post('/calculate', shippingController.calculateShipping);
router.post('/shipping/calculate', shippingController.calculateShipping);
router.post('/calculate-shipping', shippingController.calculateShipping);

// 2. POST /api/v1/orders -> Tạo đơn hàng mới
router.post('/', orderController.createOrder);

// 3. GET /api/v1/orders?tab=... -> Lấy danh sách đơn hàng theo tab
router.get('/', orderController.getUserOrders);

// 3b. GET /api/v1/orders/:id -> Lấy chi tiết 1 đơn hàng kèm đa voucher đã áp dụng
router.get('/:id', orderController.getOrderDetail);

// 4. POST /api/v1/orders/:order_id/reorder -> Thêm toàn bộ sản phẩm thuộc đơn hàng cũ vào giỏ hàng
router.post('/:order_id/reorder', orderController.reorder);
router.post('/:id/reorder', orderController.reorder);

// 5. POST /api/v1/orders/:id/cancel -> Khách hàng hủy đơn hàng khi Chờ xác nhận (hỗ trợ upload ảnh VietQR cho đơn Online đã thanh toán)
router.post('/:order_id/cancel', orderController.handleCancelRefundQrUpload, orderController.cancelOrder);
router.post('/:id/cancel', orderController.handleCancelRefundQrUpload, orderController.cancelOrder);

module.exports = router;

