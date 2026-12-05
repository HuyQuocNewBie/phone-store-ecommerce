const express = require('express');
const router = express.Router();
const adminSupplierController = require('../../controllers/admin/adminSupplierController');

// GET /api/v1/admin/suppliers/active — Danh sách Nhà cung cấp đang hợp tác (TrangThai = 1)
router.get('/active', adminSupplierController.getActiveSuppliers);

// GET /api/v1/admin/suppliers — Danh sách Nhà cung cấp trực tiếp từ bảng nhacungcap
router.get('/', adminSupplierController.getAllSuppliers);

// GET /api/v1/admin/suppliers/:id — Chi tiết một Nhà cung cấp
router.get('/:id', adminSupplierController.getSupplierById);

// POST /api/v1/admin/suppliers — Thêm mới Nhà cung cấp & đồng bộ hãng phân phối
router.post('/', adminSupplierController.createSupplier);

// PUT /api/v1/admin/suppliers/:id — Cập nhật Nhà cung cấp & đồng bộ hãng phân phối
router.put('/:id', adminSupplierController.updateSupplier);

// DELETE /api/v1/admin/suppliers/:id — Xóa Nhà cung cấp
router.delete('/:id', adminSupplierController.deleteSupplier);

module.exports = router;
