const express = require('express');
const router = express.Router();
const adminProductController = require('../../controllers/admin/adminProductController');
const { verifyToken, verifyAdmin } = require('../../middlewares/authMiddleware');
const { uploadCloudinary } = require('../../../utils/cloudinary');

// Áp dụng middleware xác thực token & quyền Admin cho các route
router.use(verifyToken, verifyAdmin);

// 1. GET /api/v1/admin/products - Lấy danh sách sản phẩm kèm biến thể SKU
router.get('/', adminProductController.getAllProducts);

// 1b. GET /api/v1/admin/products/groups - Lấy danh sách Mã nhóm dòng sản phẩm hiện có để gợi ý
router.get('/groups', adminProductController.getProductGroups);

// 1c. Quản lý đề xuất sản phẩm mới từ Nhà cung cấp (duyệt báo giá đưa vào Bảng giá sỉ NCC, chưa tạo SP)
router.get('/supplier-proposals', adminProductController.getSupplierProposals);
router.post('/supplier-proposals/:id/approve', adminProductController.approveSupplierProposal);
router.post('/supplier-proposals/:id/reject', adminProductController.rejectSupplierProposal);

// 2. GET /api/v1/admin/products/:id - Lấy chi tiết sản phẩm kèm thông số kỹ thuật & mảng variants
router.get('/:id', adminProductController.getProductById);

// 3. POST /api/v1/admin/products - Thêm sản phẩm mới kèm mảng variants & upload ảnh sản phẩm + ảnh màu biến thể Cloudinary
router.post('/', uploadCloudinary.any(), adminProductController.createProduct);

// 4. PUT /api/v1/admin/products/:id - Cập nhật sản phẩm, thông số kỹ thuật & mảng variants + ảnh màu biến thể
router.put('/:id', uploadCloudinary.any(), adminProductController.updateProduct);

// 5. DELETE /api/v1/admin/products/:id - Xóa sản phẩm khỏi CSDL
router.delete('/:id', adminProductController.deleteProduct);

module.exports = router;
