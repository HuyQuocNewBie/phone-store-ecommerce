const express = require('express');
const multer = require('multer');
const router = express.Router();
const supplierController = require('../../controllers/supplier/supplierController');
const { verifyToken, verifyRole, verifySupplier } = require('../../middlewares/authMiddleware');
const { cloudinary, upload } = require('../../../utils/cloudinary');

/**
 * Middleware upload tệp chứng từ tùy chọn (field: AnhHoaDonNCC) lên Cloudinary
 * - Request JSON (Chứng từ giao hàng / Hóa đơn điện tử có cấu trúc) bỏ qua multer, đi thẳng tới controller.
 * - Chỉ chạy multer khi request là multipart/form-data để giữ tương thích ngược với luồng đính kèm ảnh/PDF.
 */
const uploadInvoiceDocument = (req, res, next) => {
  if (!req.is('multipart/form-data')) {
    return next();
  }

  const multerSingle = upload.single('AnhHoaDonNCC');

  multerSingle(req, res, async (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({
            success: false,
            message: 'Ảnh hóa đơn/chứng từ vượt quá giới hạn cho phép (tối đa 10MB).'
          });
        }
        if (err.code === 'LIMIT_UNEXPECTED_FILE') {
          return res.status(400).json({
            success: false,
            message: `Tên trường file không hợp lệ (nhận '${err.field}', yêu cầu 'AnhHoaDonNCC').`
          });
        }
        return res.status(400).json({
          success: false,
          message: `Lỗi upload file chứng từ: ${err.message}`
        });
      }
      return res.status(400).json({
        success: false,
        message: `Lỗi tải file chứng từ: ${err.message}`
      });
    }

    if (!req.file) {
      return next();
    }

    const allowedMimeTypes = [
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/webp',
      'image/gif',
      'application/pdf'
    ];
    if (req.file.mimetype && !allowedMimeTypes.includes(req.file.mimetype)) {
      return res.status(400).json({
        success: false,
        message: 'Chỉ hỗ trợ tải lên ảnh (JPG, PNG, WEBP, GIF) hoặc tệp PDF cho chứng từ giao hàng.'
      });
    }

    try {
      const uploadResult = await new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder: 'supplier_invoices',
            resource_type: 'auto'
          },
          (error, result) => {
            if (error) return reject(error);
            resolve(result);
          }
        );
        stream.end(req.file.buffer);
      });

      req.file.path = uploadResult.secure_url;
      req.file.cloudinaryId = uploadResult.public_id;
      return next();
    } catch (uploadError) {
      return res.status(500).json({
        success: false,
        message: `Không thể tải ảnh chứng từ lên hệ thống lưu trữ: ${uploadError.message}`
      });
    }
  });
};

const uploadProposalImages = (req, res, next) => {
  if (!req.is('multipart/form-data')) {
    return next();
  }

  const multerAny = upload.any();

  multerAny(req, res, async (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({
            success: false,
            message: 'Ảnh sản phẩm vượt quá giới hạn cho phép (tối đa 10MB mỗi ảnh).'
          });
        }
        return res.status(400).json({
          success: false,
          message: `Lỗi upload ảnh sản phẩm đề xuất: ${err.message}`
        });
      }
      return res.status(400).json({
        success: false,
        message: `Lỗi tải ảnh sản phẩm đề xuất: ${err.message}`
      });
    }

    const files = Array.isArray(req.files) ? req.files : [];
    if (files.length === 0) {
      req.uploadedProposalImages = {};
      return next();
    }

    const allowedImageMimeTypes = [
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/webp',
      'image/gif'
    ];

    for (const file of files) {
      if (!file.mimetype || !allowedImageMimeTypes.includes(file.mimetype)) {
        return res.status(400).json({
          success: false,
          message: `Tệp "${file.originalname}" không hợp lệ. Chỉ hỗ trợ ảnh JPG, PNG, WEBP hoặc GIF.`
        });
      }
    }

    try {
      const uploadedMap = {};
      await Promise.all(
        files.map(async (file) => {
          const uploadResult = await new Promise((resolve, reject) => {
            const stream = cloudinary.uploader.upload_stream(
              {
                folder: 'supplier_proposals',
                resource_type: 'image'
              },
              (error, result) => {
                if (error) return reject(error);
                resolve(result);
              }
            );
            stream.end(file.buffer);
          });

          file.path = uploadResult.secure_url;
          file.cloudinaryId = uploadResult.public_id;
          uploadedMap[file.fieldname] = uploadResult.secure_url;
        })
      );

      req.uploadedProposalImages = uploadedMap;
      return next();
    } catch (uploadError) {
      return res.status(500).json({
        success: false,
        message: `Không thể tải ảnh sản phẩm đề xuất lên hệ thống lưu trữ: ${uploadError.message}`
      });
    }
  });
};

// Bảo vệ toàn bộ phân hệ Nhà cung cấp: bắt buộc JWT hợp lệ & MaVaiTro === 4
router.use(verifyToken, verifyRole([4]), verifySupplier);

// GET /api/v1/supplier/catalog — Danh mục SKU được phép phân phối & bảng giá sỉ hiện tại
router.get('/catalog', supplierController.getSupplierCatalog);

// POST /api/v1/supplier/catalog/quote — Niêm yết / cập nhật đơn giá báo giá sỉ & ghi chú theo biến thể SKU
router.post('/catalog/quote', supplierController.upsertSupplierCatalogQuote);

// GET /api/v1/supplier/proposals — Danh sách đề xuất sản phẩm / phiên bản mới của Nhà cung cấp
router.get('/proposals', supplierController.getSupplierProposals);

// POST /api/v1/supplier/proposals — Gửi đề xuất sản phẩm / phiên bản mới chào bán cho SmartZone
router.post('/proposals', uploadProposalImages, supplierController.createSupplierProposals);

// GET /api/v1/supplier/orders — Danh sách đơn đặt hàng riêng của Nhà cung cấp
router.get('/orders', supplierController.getSupplierOrders);

// PUT /api/v1/supplier/orders/:id/confirm — Xác nhận đơn hàng & cập nhật báo giá thực tế (chỉ giữ nguyên hoặc giảm giá)
router.put('/orders/:id/confirm', supplierController.confirmSupplierOrder);

// PUT /api/v1/supplier/orders/:id/reject — Từ chối đơn hàng kèm lý do (ChoNCCXacNhan -> TuChoi)
router.put('/orders/:id/reject', supplierController.rejectSupplierOrder);

// PUT /api/v1/supplier/orders/:id/prepare — Chuyển trạng thái Đang chuẩn bị & vận chuyển tới kho
router.put('/orders/:id/prepare', supplierController.prepareSupplierOrder);

// PUT /api/v1/supplier/orders/:id/deliver — Xác nhận giao hàng tới kho kèm Chứng từ giao hàng / Hóa đơn điện tử (JSON có cấu trúc, tùy chọn tệp đính kèm tương thích ngược)
router.put('/orders/:id/deliver', uploadInvoiceDocument, supplierController.deliverSupplierOrder);

module.exports = router;
