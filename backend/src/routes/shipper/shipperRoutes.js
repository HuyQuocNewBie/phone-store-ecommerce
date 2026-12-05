const express = require('express');
const multer = require('multer');
const router = express.Router();
const shipperController = require('../../controllers/shipper/shipperController');
const { verifyToken, verifyRole, verifyShipper } = require('../../middlewares/authMiddleware');
const { cloudinary, upload } = require('../../../utils/cloudinary');

/**
 * Middleware upload ảnh bằng chứng giao hàng (field: AnhBangChungGiao) lên Cloudinary
 * - Cho phép bỏ qua file nếu Shipper chỉ xác nhận hoặc gửi URL sẵn
 */
const uploadDeliveryProof = (req, res, next) => {
  const multerFields = upload.fields([
    { name: 'AnhBangChungGiao', maxCount: 1 },
    { name: 'anhBangChungGiao', maxCount: 1 }
  ]);

  multerFields(req, res, async (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({
            success: false,
            message: 'Ảnh bằng chứng giao hàng vượt quá giới hạn cho phép (tối đa 10MB).'
          });
        }
        if (err.code === 'LIMIT_UNEXPECTED_FILE') {
          return res.status(400).json({
            success: false,
            message: `Tên trường file không hợp lệ (nhận '${err.field}', yêu cầu 'AnhBangChungGiao').`
          });
        }
        return res.status(400).json({
          success: false,
          message: `Lỗi upload ảnh bằng chứng giao hàng: ${err.message}`
        });
      }
      return res.status(400).json({
        success: false,
        message: `Lỗi tải file: ${err.message}`
      });
    }

    const file =
      req.files?.AnhBangChungGiao?.[0] ||
      req.files?.anhBangChungGiao?.[0] ||
      req.file ||
      null;

    if (!file) {
      return next();
    }

    if (!file.mimetype || !file.mimetype.startsWith('image/')) {
      return res.status(400).json({
        success: false,
        message: 'Chỉ chấp nhận file ảnh (JPG, PNG, WEBP, GIF) làm bằng chứng giao hàng.'
      });
    }

    try {
      const uploadResult = await new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder: 'delivery_proofs',
            resource_type: 'image'
          },
          (error, result) => {
            if (error) return reject(error);
            resolve(result);
          }
        );
        stream.end(file.buffer);
      });

      req.file = {
        ...file,
        path: uploadResult.secure_url,
        cloudinaryId: uploadResult.public_id
      };
      return next();
    } catch (uploadError) {
      return res.status(500).json({
        success: false,
        message: `Không thể tải ảnh bằng chứng giao hàng lên hệ thống lưu trữ: ${uploadError.message}`
      });
    }
  });
};

// Bảo vệ toàn bộ phân hệ Shipper: bắt buộc JWT hợp lệ & MaVaiTro === 5
router.use(verifyToken, verifyRole([5]), verifyShipper);

// GET /api/v1/shipper/deliveries — Danh sách đơn chờ nhận giao (ChoGiaoHang) & đang đi giao (DangGiao)
router.get('/deliveries', shipperController.getShipperDeliveries);

// PUT /api/v1/shipper/deliveries/:id/accept — Shipper nhận đơn đi giao (ChoGiaoHang -> DangGiao, lưu MaShipper)
router.put('/deliveries/:id/accept', shipperController.acceptDelivery);

// PUT /api/v1/shipper/deliveries/:id/complete — Shipper xác nhận giao thành công (DangGiao -> DaGiao, upload AnhBangChungGiao, ghi NgayGiaoThanhCong)
router.put('/deliveries/:id/complete', uploadDeliveryProof, shipperController.completeDelivery);

// PUT /api/v1/shipper/deliveries/:id/fail — Shipper báo giao thất bại / hoàn hàng (DangGiao -> GiaoThatBai)
router.put('/deliveries/:id/fail', shipperController.failDelivery);

module.exports = router;
