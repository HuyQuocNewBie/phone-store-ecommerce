const multer = require('multer');
const { pool } = require('../../../config/db');
const { cloudinary } = require('../../../utils/cloudinary');
const { formatOrderCode } = require('../../utils/formatters');
const { pushNotification } = require('../../utils/notificationHelper');
const { ensureReturnRefundColumns } = require('../../utils/variantStockHelper');

const MAX_RECEIPT_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

const receiptUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_RECEIPT_SIZE_BYTES },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype || !file.mimetype.startsWith('image/')) {
      return cb(
        Object.assign(new Error('Chỉ chấp nhận file ảnh (image/*) cho biên lai chuyển khoản hoàn tiền'), {
          code: 'INVALID_MIME_TYPE'
        }),
        false
      );
    }
    cb(null, true);
  }
}).single('anhBienLaiHoanTien');

/**
 * Middleware tùy chọn xử lý upload ảnh biên lai hoàn tiền của Admin ở Giai đoạn 2.
 * Request JSON vẫn đi qua bình thường.
 */
const handleRefundReceiptUpload = (req, res, next) => {
  if (!req.is('multipart/form-data')) {
    return next();
  }
  receiptUpload(req, res, (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          success: false,
          message: 'Kích thước ảnh biên lai vượt quá giới hạn cho phép (tối đa 10MB)'
        });
      }
      if (err.code === 'INVALID_MIME_TYPE') {
        return res.status(400).json({
          success: false,
          message: err.message
        });
      }
      return res.status(400).json({
        success: false,
        message: `Lỗi upload ảnh biên lai hoàn tiền: ${err.message}`
      });
    }
    next();
  });
};

const uploadReceiptToCloudinary = (buffer, folderName = 'refunds_receipts') => {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: folderName,
        resource_type: 'image'
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      }
    );
    stream.end(buffer);
  });
};

const VALID_APPROVAL_ACTIONS = ['Approve', 'Reject'];
const formatPOCode = (id) => `PO-${String(id).padStart(4, '0')}`;
const formatReceiptCode = (id) => `#PN${String(id).padStart(4, '0')}`;

/**
 * Helper tạo nhãn hiển thị biến thể SKU cho log lịch sử kho & thông báo
 */
const formatVariantLabel = (tenSanPham, mauSac, dungLuong, maSKU) => {
  const attrs = [mauSac, dungLuong]
    .map((v) => (v !== undefined && v !== null ? String(v).trim() : ''))
    .filter(Boolean)
    .join(' - ');
  const base = tenSanPham || 'Sản phẩm';
  if (attrs) {
    return `${base} (${attrs})`;
  }
  return maSKU ? `${base} [${maSKU}]` : base;
};

/**
 * Helper đảm bảo bảng `phieunhapkho` có cột `LyDoTuChoi` (tự động bổ sung nếu DB cũ chưa migrate).
 */
let importRejectReasonColReady = false;
const ensureImportRejectReasonColumn = async (conn) => {
  if (importRejectReasonColReady) return true;

  const [rows] = await conn.query(
    `SELECT COUNT(*) AS cnt
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'phieunhapkho'
       AND COLUMN_NAME = 'LyDoTuChoi'`
  );

  if (Number(rows[0]?.cnt) > 0) {
    importRejectReasonColReady = true;
    return true;
  }

  try {
    await conn.query(
      `ALTER TABLE phieunhapkho
       ADD COLUMN LyDoTuChoi VARCHAR(255) DEFAULT NULL
       COMMENT 'Lý do Admin từ chối phiếu nhập kho'
       AFTER NgayDuyet`
    );
    importRejectReasonColReady = true;
    return true;
  } catch (err) {
    const [recheck] = await conn.query(
      `SELECT COUNT(*) AS cnt
       FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'phieunhapkho'
         AND COLUMN_NAME = 'LyDoTuChoi'`
    );
    if (Number(recheck[0]?.cnt) > 0) {
      importRejectReasonColReady = true;
      return true;
    }
    console.warn(
      '[adminApprovalController] Không thể tự động thêm cột phieunhapkho.LyDoTuChoi:',
      err.message
    );
    return false;
  }
};

/**
 * Helper đồng bộ cột tổng `TonKho` và `TrangThai` trên bảng `sanpham`
 * dựa trên tổng `TonKho` thực tế của toàn bộ biến thể thuộc `MaSanPham`
 * (bao gồm cả sản phẩm/biến thể đề xuất mới đang ở trạng thái `NgungBan` chờ Admin mở bán).
 */
const syncParentProductStock = async (connection, maSanPham) => {
  const [[sumRow]] = await connection.query(
    `SELECT
       COALESCE(SUM(TonKho), 0) AS totalTonKho,
       COALESCE(SUM(CASE WHEN TrangThai != 'NgungBan' THEN TonKho ELSE 0 END), 0) AS activeTonKho
     FROM sanpham_bienthe
     WHERE MaSanPham = ?`,
    [maSanPham]
  );

  const [spRows] = await connection.query(
    `SELECT MaSanPham, TrangThai FROM sanpham WHERE MaSanPham = ? FOR UPDATE`,
    [maSanPham]
  );

  if (spRows.length > 0) {
    const totalTonKho = Number(sumRow?.totalTonKho) || 0;
    const activeTonKho = Number(sumRow?.activeTonKho) || 0;
    let nextParentStatus = spRows[0].TrangThai;
    if (activeTonKho <= 0 && nextParentStatus === 'DangBan') {
      nextParentStatus = 'HetHang';
    } else if (activeTonKho > 0 && nextParentStatus === 'HetHang') {
      nextParentStatus = 'DangBan';
    }

    await connection.query(
      `UPDATE sanpham SET TonKho = ?, TrangThai = ? WHERE MaSanPham = ?`,
      [totalTonKho, nextParentStatus, maSanPham]
    );
  }
};

/**
 * Helper khóa và lấy dòng biến thể SKU trong transaction (có fallback an toàn về biến thể mặc định của MaSanPham nếu dữ liệu cũ thiếu MaBienThe)
 */
const lockVariantForApproval = async (connection, maBienThe, maSanPham) => {
  if (maBienThe !== undefined && maBienThe !== null && Number(maBienThe) > 0) {
    const [rows] = await connection.query(
      `SELECT
         bt.MaBienThe,
         bt.MaSanPham,
         bt.MaSKU,
         bt.MauSac,
         bt.DungLuong,
         bt.GiaBan,
         bt.GiaNhapGanNhat,
         bt.TonKho,
         bt.TrangThai,
         sp.TenSanPham
       FROM sanpham_bienthe bt
       INNER JOIN sanpham sp ON bt.MaSanPham = sp.MaSanPham
       WHERE bt.MaBienThe = ?
       FOR UPDATE`,
      [Number(maBienThe)]
    );
    return rows[0] || null;
  }

  if (maSanPham !== undefined && maSanPham !== null && Number(maSanPham) > 0) {
    const [rows] = await connection.query(
      `SELECT
         bt.MaBienThe,
         bt.MaSanPham,
         bt.MaSKU,
         bt.MauSac,
         bt.DungLuong,
         bt.GiaBan,
         bt.GiaNhapGanNhat,
         bt.TonKho,
         bt.TrangThai,
         sp.TenSanPham
       FROM sanpham_bienthe bt
       INNER JOIN sanpham sp ON bt.MaSanPham = sp.MaSanPham
       WHERE bt.MaSanPham = ?
       ORDER BY bt.MaBienThe ASC
       LIMIT 1
       FOR UPDATE`,
      [Number(maSanPham)]
    );
    return rows[0] || null;
  }

  return null;
};

/**
 * Helper: format 1 bản ghi phiếu điều chỉnh kho kèm thông tin biến thể, sản phẩm & nhân viên
 */
const formatAdjustmentRecord = (row) => ({
  MaPhieuAdjust: row.MaPhieuAdjust,
  MaSanPham: row.MaSanPham,
  MaBienThe: row.MaBienThe || null,
  MaSKU: row.MaSKU || null,
  MauSac: row.MauSac || null,
  DungLuong: row.DungLuong || null,
  GiaBan: row.GiaBan !== null && row.GiaBan !== undefined ? Number(row.GiaBan) : null,
  TenSanPham: row.TenSanPham || null,
  TonKhoHienTai: row.TonKho !== null && row.TonKho !== undefined ? Number(row.TonKho) : null,
  TrangThaiBienThe: row.TrangThaiBienThe || null,
  TrangThaiSanPham: row.TrangThaiSanPham || null,
  MaNguoiDung_Kho: row.MaNguoiDung_Kho,
  NguoiTaoKho: row.TaiKhoanKho || null,
  SoLuongThucTe: Number(row.SoLuongThucTe),
  SoLuongChechLech: Number(row.SoLuongChechLech),
  LyDoGiaiTrinh: row.LyDoGiaiTrinh,
  LyDoTuChoi: row.LyDoTuChoi || null,
  TrangThai: row.TrangThai,
  MaNguoiDung_Admin: row.MaNguoiDung_Admin,
  NguoiDuyetAdmin: row.TaiKhoanAdmin || null,
  NgayTao: row.NgayTao,
  NgayDuyet: row.NgayDuyet
});

/**
 * Helper: chuẩn hóa HinhAnhProof thành mảng URL
 */
const parseProofImages = (rawProof) => {
  if (!rawProof) return [];
  try {
    const parsed = JSON.parse(rawProof);
    if (Array.isArray(parsed)) {
      return parsed.map((item) => String(item).trim()).filter(Boolean);
    }
  } catch {
    // Non JSON array
  }
  return String(rawProof)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
};

/**
 * Helper: Xác định kênh hoàn tiền & loại kênh dựa trên phương thức thanh toán và loại yêu cầu
 */
const resolveRefundChannel = (paymentMethodName, loaiYeuCau = 'DoiTraSauGiao') => {
  const norm = String(paymentMethodName || '').toUpperCase().trim();
  const isVnpay = norm.includes('VNPAY') || norm.includes('VN PAY');
  const isZalopay = norm.includes('ZALO');

  if (loaiYeuCau === 'HuyDonOnline') {
    const gw = isVnpay ? 'VNPay' : isZalopay ? 'ZaloPay' : 'VNPay/ZaloPay';
    return {
      tenKenh: `Hoàn tiền hủy đơn Online (${gw})`,
      loaiKenh: `HuyDonOnline_${gw}`,
      isAutoGateway: false,
      moTa: `Chuyển khoản ngân hàng / VietQR hoàn trả khách hàng do hủy đơn đã thanh toán qua ${gw}`
    };
  }

  if (isVnpay) {
    return {
      tenKenh: 'Hoàn tự động về cổng VNPay',
      loaiKenh: 'VNPay',
      isAutoGateway: true,
      moTa: 'Hoàn tự động về tài khoản/thẻ liên kết cổng VNPay của khách hàng'
    };
  }
  if (isZalopay) {
    return {
      tenKenh: 'Hoàn tự động về cổng ZaloPay',
      loaiKenh: 'ZaloPay',
      isAutoGateway: true,
      moTa: 'Hoàn tự động về ví ZaloPay của khách hàng'
    };
  }
  return {
    tenKenh: 'Chuyển khoản ngân hàng cho đơn COD',
    loaiKenh: 'COD_BankTransfer',
    isAutoGateway: false,
    moTa: 'Chuyển khoản ngân hàng trực tiếp cho đơn thanh toán COD'
  };
};

/**
 * Helper: format 1 bản ghi phiếu đổi trả / hoàn tiền hủy đơn Online kèm thông tin đơn hàng, sản phẩm & khách hàng
 */
const formatReturnRecord = (row) => {
  const pttt = row.PhuongThucThanhToan || 'COD';
  const loaiYeuCau = row.LoaiYeuCau || 'DoiTraSauGiao';
  const channelInfo = resolveRefundChannel(pttt, loaiYeuCau);
  const kenh = row.PhuongThucHoanTien || channelInfo.tenKenh;
  const soTienHoan =
    row.SoTienHoan !== null && row.SoTienHoan !== undefined
      ? Number(row.SoTienHoan)
      : row.TongTien !== null && row.TongTien !== undefined
      ? Number(row.TongTien)
      : null;

  return {
    MaPhieuDoiTra: row.MaPhieuDoiTra,
    MaDonHang: row.MaDonHang,
    CodeDonHang: formatOrderCode(row.MaDonHang, row.NgayMuaHang),
    LoaiYeuCau: loaiYeuCau,
    IsCancelOnlineRefund: loaiYeuCau === 'HuyDonOnline',
    MaSanPham: row.MaSanPham,
    MaChiTietDonHang: row.MaChiTietDonHang || null,
    TenSanPham: row.TenSanPham || null,
    AnhSanPham: row.AnhSanPham || null,
    GiaSanPham:
      row.GiaSanPham !== null && row.GiaSanPham !== undefined
        ? Number(row.GiaSanPham)
        : null,
    DungLuong:
      row.DungLuong && String(row.DungLuong).trim() !== ''
        ? String(row.DungLuong).trim()
        : null,
    MauSac:
      row.MauSac && String(row.MauSac).trim() !== ''
        ? String(row.MauSac).trim()
        : null,
    SoLuong:
      row.SoLuong !== null && row.SoLuong !== undefined ? Number(row.SoLuong) : null,
    DonGia:
      row.DonGia !== null && row.DonGia !== undefined ? Number(row.DonGia) : null,
    MaNguoiDung_User: row.MaNguoiDung_User,
    TaiKhoan: row.TaiKhoan || null,
    TenKhachHang: row.TenNguoiNhan || row.TaiKhoan || 'Khách hàng',
    Email: row.Email || null,
    SoDienThoai: row.SoDienThoaiDonHang || row.SoDienThoaiUser || null,
    LyDo: row.LyDo,
    HinhAnhProof: row.HinhAnhProof,
    HinhAnhProofList: parseProofImages(row.HinhAnhProof),
    AnhQRHoanTien: row.AnhQRHoanTien || null,
    TenNganHang: row.TenNganHang || null,
    SoTaiKhoan: row.SoTaiKhoan || null,
    ChuTaiKhoan: row.ChuTaiKhoan || null,
    SoTienHoan: soTienHoan,
    AnhBienLaiHoanTien: row.AnhBienLaiHoanTien || null,
    KetQuaKiemDinh: row.KetQuaKiemDinh,
    GhiChuKho: row.GhiChuKho,
    GhiChu:
      row.GhiChu && String(row.GhiChu).trim() !== ''
        ? String(row.GhiChu).trim()
        : null,
    TrangThaiHoanTien: row.TrangThaiHoanTien,
    TrangThai: row.TrangThaiHoanTien,
    TrangThaiDonHang: row.TrangThaiDonHang,
    TongTien:
      row.TongTien !== null && row.TongTien !== undefined ? Number(row.TongTien) : soTienHoan,
    PhuongThucThanhToan: pttt,
    PhuongThucHoanTien: kenh,
    KenhHoanTien: kenh,
    IsAutoGateway: channelInfo.isAutoGateway,
    MaGiaoDichHoanTien: row.MaGiaoDichHoanTien || null,
    GhiChuHoanTien: row.GhiChuHoanTien || null,
    NgayHoanTien: row.NgayHoanTien || null,
    MaNguoiDung_Admin: row.MaNguoiDung_Admin || null,
    TaiKhoanAdmin: row.TaiKhoanAdmin || null,
    NguoiDuyetHoanTien: row.TaiKhoanAdmin || null,
    NgayTao: row.NgayTao,
    NgayCapNhat: row.NgayCapNhat,
    donhang: {
      MaDonHang: row.MaDonHang,
      CodeDonHang: formatOrderCode(row.MaDonHang, row.NgayMuaHang),
      NgayMuaHang: row.NgayMuaHang,
      TrangThaiDonHang: row.TrangThaiDonHang,
      TongTien:
        row.TongTien !== null && row.TongTien !== undefined ? Number(row.TongTien) : null,
      TenNguoiNhan: row.TenNguoiNhan,
      SoDienThoai: row.SoDienThoaiDonHang,
      DiaChiGiaoHang: row.DiaChiGiaoHang,
      GhiChu: row.GhiChu
    },
    sanpham: {
      MaSanPham: row.MaSanPham,
      TenSanPham: row.TenSanPham,
      Anh: row.AnhSanPham
    }
  };
};

/**
 * 1. PUT /api/v1/admin/inventory/adjustments/:id/approve
 * Admin phê duyệt hoặc từ chối phiếu báo lệch kho theo từng biến thể SKU (`MaBienThe`):
 * - Nhận Body: { hanhDong: 'Approve' | 'Reject', lyDoTuChoi }.
 * - NẾU Approve:
 *   + Cập nhật `TonKho = SoLuongThucTe` cho đúng `MaBienThe` trong `sanpham_bienthe` (đồng bộ tổng `sanpham.TonKho`).
 *   + Cập nhật `phieudieuchinhkho` SET `TrangThai = 'DaDuyet'`.
 *   + Ghi `lichsutonkho` theo `MaBienThe` với `LoaiBienDong = 'CapNhatThuCong'`.
 *   + Gọi `pushNotification` báo cho Kho (`VaiTroNhan = 3`).
 * - NẾU Reject:
 *   + Cập nhật `phieudieuchinhkho` SET `TrangThai = 'TuChoi'` và gọi `pushNotification` báo cho Kho (`VaiTroNhan = 3`).
 */
const approveInventoryAdjustment = async (req, res, next) => {
  let connection;
  try {
    const { id } = req.params;
    const adjustmentId = Number(id);

    if (!id || !Number.isInteger(adjustmentId) || adjustmentId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Mã phiếu điều chỉnh kho không hợp lệ'
      });
    }

    const adminId = req.user ? (req.user.MaNguoiDung || req.user.id) : null;
    if (!adminId) {
      return res.status(401).json({
        success: false,
        message: 'Không tìm thấy thông tin Admin thực hiện'
      });
    }

    const body = req.body || {};
    const rawHanhDong = body.hanhDong ?? body.HanhDong ?? body.action ?? body.Action;
    const hanhDong =
      rawHanhDong !== undefined && rawHanhDong !== null ? String(rawHanhDong).trim() : '';

    const rawLyDoTuChoi =
      body.lyDoTuChoi ?? body.lyDo ?? body.LyDoTuChoi ?? body.ghiChu ?? body.GhiChu;
    const lyDoTuChoi =
      rawLyDoTuChoi !== undefined && rawLyDoTuChoi !== null ? String(rawLyDoTuChoi).trim() : null;

    if (!hanhDong || !VALID_APPROVAL_ACTIONS.includes(hanhDong)) {
      return res.status(400).json({
        success: false,
        message: "Hành động (hanhDong) không hợp lệ. Chỉ chấp nhận 'Approve' hoặc 'Reject'"
      });
    }

    connection = await pool.getConnection();
    await connection.beginTransaction();

    // Khóa dòng phiếu điều chỉnh kho để tránh duyệt đồng thời
    const [adjustRows] = await connection.query(
      `SELECT
         MaPhieuAdjust,
         MaSanPham,
         MaBienThe,
         MaNguoiDung_Kho,
         SoLuongThucTe,
         SoLuongChechLech,
         LyDoGiaiTrinh,
         TrangThai,
         MaNguoiDung_Admin,
         NgayTao,
         NgayDuyet
       FROM phieudieuchinhkho
       WHERE MaPhieuAdjust = ?
       FOR UPDATE`,
      [adjustmentId]
    );

    if (adjustRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: 'Phiếu điều chỉnh kho không tồn tại'
      });
    }

    const adjustment = adjustRows[0];

    if (adjustment.TrangThai !== 'ChoDuyet') {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: `Phiếu điều chỉnh kho đã được xử lý ('${adjustment.TrangThai}'), không thể thao tác lại`
      });
    }

    let tonKhoTruoc = null;
    let tonKhoMoi = null;
    let soLuongThayDoi = null;
    let resolvedVariant = null;

    if (hanhDong === 'Approve') {
      resolvedVariant = await lockVariantForApproval(
        connection,
        adjustment.MaBienThe,
        adjustment.MaSanPham
      );

      if (!resolvedVariant) {
        await connection.rollback();
        return res.status(404).json({
          success: false,
          message: `Biến thể sản phẩm gắn với phiếu điều chỉnh #${adjustmentId} không tồn tại`
        });
      }

      tonKhoTruoc = Number(resolvedVariant.TonKho) || 0;
      tonKhoMoi = Number(adjustment.SoLuongThucTe);

      if (!Number.isInteger(tonKhoMoi) || tonKhoMoi < 0) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: 'Số lượng thực tế trong phiếu điều chỉnh không hợp lệ'
        });
      }

      soLuongThayDoi = tonKhoMoi - tonKhoTruoc;

      // 1. Cập nhật phieudieuchinhkho SET TrangThai = 'DaDuyet'
      await connection.query(
        `UPDATE phieudieuchinhkho
         SET TrangThai = 'DaDuyet',
             MaBienThe = ?,
             MaNguoiDung_Admin = ?,
             NgayDuyet = NOW()
         WHERE MaPhieuAdjust = ?`,
        [resolvedVariant.MaBienThe, adminId, adjustmentId]
      );

      // 2. Cập nhật TonKho = SoLuongThucTe cho đúng MaBienThe trong sanpham_bienthe
      let nextVariantStatus = resolvedVariant.TrangThai;
      if (tonKhoMoi <= 0 && nextVariantStatus === 'DangBan') {
        nextVariantStatus = 'HetHang';
      } else if (tonKhoMoi > 0 && nextVariantStatus === 'HetHang') {
        nextVariantStatus = 'DangBan';
      }

      await connection.query(
        `UPDATE sanpham_bienthe
         SET TonKho = ?, TrangThai = ?
         WHERE MaBienThe = ?`,
        [tonKhoMoi, nextVariantStatus, resolvedVariant.MaBienThe]
      );

      // Đồng bộ tổng TonKho lên bảng sanpham cha
      await syncParentProductStock(connection, resolvedVariant.MaSanPham);

      // 3. Ghi log vào lichsutonkho gắn với MaBienThe
      const variantLabel = formatVariantLabel(
        resolvedVariant.TenSanPham,
        resolvedVariant.MauSac,
        resolvedVariant.DungLuong,
        resolvedVariant.MaSKU
      );
      const logNote = `Admin duyệt phiếu điều chỉnh kho #${adjustmentId} (${variantLabel}): ${adjustment.LyDoGiaiTrinh}`;

      await connection.query(
        `INSERT INTO lichsutonkho
           (MaSanPham, MaBienThe, LoaiBienDong, SoLuongThayDoi, TonThucTeSauDoi, MaThamChieu, NgayThucHien, GhiChu)
         VALUES (?, ?, 'CapNhatThuCong', ?, ?, ?, NOW(), ?)`,
        [
          resolvedVariant.MaSanPham,
          resolvedVariant.MaBienThe,
          soLuongThayDoi,
          tonKhoMoi,
          adjustmentId,
          logNote
        ]
      );
    } else {
      await connection.query(
        `UPDATE phieudieuchinhkho
         SET TrangThai = 'TuChoi',
             MaNguoiDung_Admin = ?,
             LyDoTuChoi = ?,
             NgayDuyet = NOW()
         WHERE MaPhieuAdjust = ?`,
        [adminId, lyDoTuChoi, adjustmentId]
      );
    }

    await connection.commit();

    const [updatedRows] = await pool.query(
      `SELECT
         p.MaPhieuAdjust,
         p.MaSanPham,
         p.MaBienThe,
         bt.MaSKU,
         COALESCE(bt.MauSac, sp.MauSac) AS MauSac,
         COALESCE(bt.DungLuong, sp.DungLuong) AS DungLuong,
         COALESCE(bt.GiaBan, sp.Gia) AS GiaBan,
         sp.TenSanPham,
         COALESCE(bt.TonKho, sp.TonKho) AS TonKho,
         bt.TrangThai AS TrangThaiBienThe,
         sp.TrangThai AS TrangThaiSanPham,
         p.MaNguoiDung_Kho,
         uk.TaiKhoan AS TaiKhoanKho,
         p.SoLuongThucTe,
         p.SoLuongChechLech,
         p.LyDoGiaiTrinh,
         p.LyDoTuChoi,
         p.TrangThai,
         p.MaNguoiDung_Admin,
         ua.TaiKhoan AS TaiKhoanAdmin,
         p.NgayTao,
         p.NgayDuyet
       FROM phieudieuchinhkho p
       LEFT JOIN sanpham_bienthe bt ON p.MaBienThe = bt.MaBienThe
       LEFT JOIN sanpham sp ON COALESCE(bt.MaSanPham, p.MaSanPham) = sp.MaSanPham
       LEFT JOIN nguoidung uk ON p.MaNguoiDung_Kho = uk.MaNguoiDung
       LEFT JOIN nguoidung ua ON p.MaNguoiDung_Admin = ua.MaNguoiDung
       WHERE p.MaPhieuAdjust = ?`,
      [adjustmentId]
    );

    const updatedRow = updatedRows[0] || {};
    const notifyLabel = formatVariantLabel(
      updatedRow.TenSanPham,
      updatedRow.MauSac,
      updatedRow.DungLuong,
      updatedRow.MaSKU
    );

    // Gửi thông báo nội bộ cho Nhân viên Kho (VaiTroNhan = 3)
    if (hanhDong === 'Approve') {
      await pushNotification({
        vaiTroNhan: 3,
        tieuDe: 'Phiếu điều chỉnh lệch kho đã được phê duyệt',
        noiDung: `Admin đã phê duyệt phiếu báo lệch kho cho biến thể ${notifyLabel}. Tồn kho mới: ${tonKhoMoi}.`,
        loaiThongBao: 'KhoVan',
        lienKet: '/warehouse/inventory'
      });
    } else {
      await pushNotification({
        vaiTroNhan: 3,
        tieuDe: 'Phiếu điều chỉnh lệch kho bị từ chối',
        noiDung: `Admin đã từ chối phiếu báo lệch kho cho biến thể ${notifyLabel}.${lyDoTuChoi ? ` Lý do: ${lyDoTuChoi}` : ''}`,
        loaiThongBao: 'KhoVan',
        lienKet: '/warehouse/inventory'
      });
    }

    const responseData = formatAdjustmentRecord(updatedRow);
    if (hanhDong === 'Approve') {
      responseData.TonKhoTruoc = tonKhoTruoc;
      responseData.TonKhoMoi = tonKhoMoi;
      responseData.SoLuongThayDoi = soLuongThayDoi;
    }

    return res.status(200).json({
      success: true,
      message:
        hanhDong === 'Approve'
          ? 'Phê duyệt phiếu điều chỉnh kho và cập nhật tồn kho biến thể thành công'
          : 'Từ chối phiếu điều chỉnh kho thành công',
      data: responseData
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }
    next(error);
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

/**
 * 2. POST /api/v1/admin/returns/:id/refund
 * Quy trình Hoàn tiền đổi trả chuẩn nghiệp vụ thanh toán thực tế (2 Giai đoạn)
 */
const confirmReturnRefund = async (req, res, next) => {
  let connection;
  try {
    const { id } = req.params;
    const returnId = Number(id);

    if (!id || !Number.isInteger(returnId) || returnId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Mã phiếu hoàn tiền không hợp lệ'
      });
    }

    await ensureReturnRefundColumns(pool);

    const adminId = req.user ? (req.user.MaNguoiDung || req.user.id) : null;
    const body = req.body || {};
    const rawAction = body.action || body.Action;
    const action =
      rawAction !== undefined && rawAction !== null ? String(rawAction).trim() : '';
    const rawMaGiaoDich =
      body.maGiaoDich ?? body.MaGiaoDich ?? body.maThamChieu ?? body.MaThamChieu;
    const maGiaoDich =
      rawMaGiaoDich !== undefined && rawMaGiaoDich !== null
        ? String(rawMaGiaoDich).trim()
        : '';
    const rawGhiChu =
      body.ghiChu ?? body.GhiChu ?? body.ghiChuHoanTien ?? body.GhiChuHoanTien;
    const ghiChuHoanTien =
      rawGhiChu !== undefined && rawGhiChu !== null ? String(rawGhiChu).trim() : '';
    const rawReceiptUrl =
      body.anhBienLaiHoanTien ?? body.AnhBienLaiHoanTien ?? body.receiptUrl ?? '';
    const receiptFile = req.file || null;

    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [returnRows] = await connection.query(
      `SELECT
         p.MaPhieuDoiTra,
         p.MaDonHang,
         p.MaSanPham,
         p.MaNguoiDung_User,
         p.LoaiYeuCau,
         p.LyDo,
         p.HinhAnhProof,
         p.AnhQRHoanTien,
         p.TenNganHang,
         p.SoTaiKhoan,
         p.ChuTaiKhoan,
         p.SoTienHoan,
         p.AnhBienLaiHoanTien,
         p.KetQuaKiemDinh,
         p.GhiChuKho,
         p.TrangThaiHoanTien,
         p.MaGiaoDichHoanTien,
         p.PhuongThucHoanTien,
         p.GhiChuHoanTien,
         p.NgayHoanTien,
         p.NgayTao,
         p.NgayCapNhat
       FROM phieudoitra p
       WHERE p.MaPhieuDoiTra = ?
       FOR UPDATE`,
      [returnId]
    );

    if (returnRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: 'Phiếu hoàn tiền không tồn tại'
      });
    }

    const returnRecord = returnRows[0];
    const isCancelOnline = returnRecord.LoaiYeuCau === 'HuyDonOnline';

    if (!isCancelOnline && returnRecord.KetQuaKiemDinh !== 'Dat') {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: `Chỉ có thể xử lý hoàn tiền khi phiếu đổi trả có kết quả kiểm định 'Dat'. Kết quả hiện tại: '${returnRecord.KetQuaKiemDinh}'`
      });
    }

    const [paymentRows] = await connection.query(
      `SELECT COALESCE(
         (SELECT pt.TenPhuongThucThanhToan FROM thanhtoan tt JOIN phuongthucthanhtoan pt ON tt.MaPhuongThucThanhToan = pt.MaPhuongThucThanhToan WHERE tt.MaDonHang = ? ORDER BY tt.MaThanhToan DESC LIMIT 1),
         (SELECT pt.TenPhuongThucThanhToan FROM lichsumuahang lsm JOIN phuongthucthanhtoan pt ON lsm.MaPhuongThucThanhToan = pt.MaPhuongThucThanhToan WHERE lsm.MaDonHang = ? ORDER BY lsm.MaLichSuMuaHang DESC LIMIT 1),
         'COD'
       ) AS PhuongThucThanhToan`,
      [returnRecord.MaDonHang, returnRecord.MaDonHang]
    );

    const phuongThucThanhToan = paymentRows[0]?.PhuongThucThanhToan || 'COD';
    const channelInfo = resolveRefundChannel(phuongThucThanhToan, returnRecord.LoaiYeuCau || 'DoiTraSauGiao');
    const selectedChannel =
      body.kenhHoanTien || returnRecord.PhuongThucHoanTien || channelInfo.tenKenh;

    const actionLower = action.toLowerCase();
    const isStage2 =
      actionLower === 'confirm' ||
      actionLower === 'dahoantien' ||
      actionLower === 'xacnhan' ||
      Boolean(maGiaoDich) ||
      Boolean(receiptFile);

    const isPendingStage1 =
      returnRecord.TrangThaiHoanTien === 'ChoDuyet' ||
      returnRecord.TrangThaiHoanTien === 'ChoDuyetHoanTien';

    if (!isStage2) {
      if (returnRecord.TrangThaiHoanTien === 'DangHoanTien') {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message:
            "Phiếu hoàn tiền này đã được duyệt tạo lệnh ('DangHoanTien'). Vui lòng thực hiện Giai đoạn 2: Chuyển khoản, tải ảnh biên lai và nhập mã giao dịch đối soát để chốt hoàn tất."
        });
      }

      if (returnRecord.TrangThaiHoanTien === 'DaHoanTien') {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: "Phiếu đã hoàn tất hoàn tiền trước đó ('DaHoanTien'), không thể duyệt lại"
        });
      }

      if (!isPendingStage1) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: `Trạng thái hoàn tiền hiện tại ('${returnRecord.TrangThaiHoanTien}') không hợp lệ để duyệt lệnh hoàn`
        });
      }

      await connection.query(
        `UPDATE phieudoitra
         SET TrangThaiHoanTien = 'DangHoanTien',
             PhuongThucHoanTien = ?,
             MaNguoiDung_Admin = ?,
             NgayCapNhat = NOW()
         WHERE MaPhieuDoiTra = ?`,
        [selectedChannel, adminId, returnId]
      );

      await connection.commit();

      const [updatedRows] = await pool.query(
        `SELECT
           p.MaPhieuDoiTra,
           p.MaDonHang,
           p.MaSanPham,
           ct.MaChiTietDonHang,
           ct.DungLuong,
           ct.MauSac,
           ct.SoLuong,
           ct.DonGia,
           p.MaNguoiDung_User,
           p.LoaiYeuCau,
           p.LyDo,
           p.HinhAnhProof,
           p.AnhQRHoanTien,
           p.TenNganHang,
           p.SoTaiKhoan,
           p.ChuTaiKhoan,
           p.SoTienHoan,
           p.AnhBienLaiHoanTien,
           p.KetQuaKiemDinh,
           p.GhiChuKho,
           p.TrangThaiHoanTien,
           p.MaGiaoDichHoanTien,
           p.PhuongThucHoanTien,
           p.GhiChuHoanTien,
           p.NgayHoanTien,
           p.MaNguoiDung_Admin,
           ua.TaiKhoan AS TaiKhoanAdmin,
           p.NgayTao,
           p.NgayCapNhat,
           d.NgayMuaHang,
           d.TrangThaiDonHang,
           d.TongTien,
           d.TenNguoiNhan,
           d.SoDienThoai AS SoDienThoaiDonHang,
           d.DiaChiGiaoHang,
           d.GhiChu,
           sp.TenSanPham,
           sp.Anh AS AnhSanPham,
           sp.Gia AS GiaSanPham,
           u.TaiKhoan,
           u.Email,
           u.SoDienThoai AS SoDienThoaiUser,
           ? AS PhuongThucThanhToan
         FROM phieudoitra p
         JOIN donhang d ON p.MaDonHang = d.MaDonHang
         JOIN sanpham sp ON p.MaSanPham = sp.MaSanPham
         JOIN nguoidung u ON p.MaNguoiDung_User = u.MaNguoiDung
         LEFT JOIN nguoidung ua ON p.MaNguoiDung_Admin = ua.MaNguoiDung
         LEFT JOIN chitietdonhang ct ON ct.MaChiTietDonHang = (
           SELECT ct2.MaChiTietDonHang
           FROM chitietdonhang ct2
           WHERE ct2.MaDonHang = p.MaDonHang AND ct2.MaSanPham = p.MaSanPham
           ORDER BY ct2.MaChiTietDonHang ASC
           LIMIT 1
         )
         WHERE p.MaPhieuDoiTra = ?`,
        [phuongThucThanhToan, returnId]
      );

      const suggestedCode = `REF${new Date().getFullYear()}${String(returnRecord.MaDonHang).padStart(4, '0')}${String(returnId).padStart(4, '0')}`;
      const responseData = formatReturnRecord(updatedRows[0]);
      responseData.GoiYMaThamChieu = suggestedCode;

      return res.status(200).json({
        success: true,
        stage: 1,
        message: `Đã duyệt yêu cầu hoàn tiền thành công! Hệ thống đã tạo lệnh hoàn tiền qua kênh: "${selectedChannel}".`,
        data: responseData
      });
    }

    if (returnRecord.TrangThaiHoanTien === 'DaHoanTien') {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message:
          "Phiếu hoàn tiền này đã được xác nhận hoàn tất ('DaHoanTien'), không thể thao tác lại"
      });
    }

    if (!maGiaoDich) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message:
          'Vui lòng nhập Mã giao dịch hoàn tiền hoặc Mã tham chiếu ngân hàng thực tế (Ví dụ: REF2026...) để hoàn tất xác nhận chuyển tiền'
      });
    }

    const [orderRows] = await connection.query(
      `SELECT MaDonHang, NgayMuaHang, TrangThaiDonHang, TongTien
       FROM donhang
       WHERE MaDonHang = ?
       FOR UPDATE`,
      [returnRecord.MaDonHang]
    );

    if (orderRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: `Đơn hàng mã #${returnRecord.MaDonHang} không tồn tại`
      });
    }

    // Upload ảnh biên lai chuyển khoản hoàn tiền lên Cloudinary nếu Admin đính kèm file
    let anhBienLaiHoanTien = rawReceiptUrl ? String(rawReceiptUrl).trim() : returnRecord.AnhBienLaiHoanTien || null;
    if (receiptFile) {
      const uploadRes = await uploadReceiptToCloudinary(receiptFile.buffer, 'refunds_receipts');
      anhBienLaiHoanTien = uploadRes?.secure_url || anhBienLaiHoanTien;
    }

    await connection.query(
      `UPDATE phieudoitra
       SET TrangThaiHoanTien = 'DaHoanTien',
           PhuongThucHoanTien = COALESCE(PhuongThucHoanTien, ?),
           MaGiaoDichHoanTien = ?,
           GhiChuHoanTien = ?,
           AnhBienLaiHoanTien = COALESCE(?, AnhBienLaiHoanTien),
           NgayHoanTien = NOW(),
           MaNguoiDung_Admin = ?,
           NgayCapNhat = NOW()
       WHERE MaPhieuDoiTra = ?`,
      [selectedChannel, maGiaoDich, ghiChuHoanTien || null, anhBienLaiHoanTien, adminId, returnId]
    );

    // Chỉ chuyển donhang sang 'DaHoanTien' đối với phiếu Đổi trả sau giao;
    // Đơn hủy Online (HuyDonOnline) giữ nguyên trạng thái đơn hàng là 'DaHuy' và ghi nhận hoàn tiền ở phieudoitra.
    if (!isCancelOnline) {
      await connection.query(
        `UPDATE donhang
         SET TrangThaiDonHang = 'DaHoanTien'
         WHERE MaDonHang = ?`,
        [returnRecord.MaDonHang]
      );

      await connection.query(
        `UPDATE lichsumuahang
         SET TrangThai = 'DaHoanTien'
         WHERE MaDonHang = ?`,
        [returnRecord.MaDonHang]
      );
    }

    await connection.commit();

    const [updatedRows] = await pool.query(
      `SELECT
         p.MaPhieuDoiTra,
         p.MaDonHang,
         p.MaSanPham,
         ct.MaChiTietDonHang,
         ct.DungLuong,
         ct.MauSac,
         ct.SoLuong,
         ct.DonGia,
         p.MaNguoiDung_User,
         p.LoaiYeuCau,
         p.LyDo,
         p.HinhAnhProof,
         p.AnhQRHoanTien,
         p.TenNganHang,
         p.SoTaiKhoan,
         p.ChuTaiKhoan,
         p.SoTienHoan,
         p.AnhBienLaiHoanTien,
         p.KetQuaKiemDinh,
         p.GhiChuKho,
         p.TrangThaiHoanTien,
         p.MaGiaoDichHoanTien,
         p.PhuongThucHoanTien,
         p.GhiChuHoanTien,
         p.NgayHoanTien,
         p.MaNguoiDung_Admin,
         ua.TaiKhoan AS TaiKhoanAdmin,
         p.NgayTao,
         p.NgayCapNhat,
         d.NgayMuaHang,
         d.TrangThaiDonHang,
         d.TongTien,
         d.TenNguoiNhan,
         d.SoDienThoai AS SoDienThoaiDonHang,
         d.DiaChiGiaoHang,
         d.GhiChu,
         sp.TenSanPham,
         sp.Anh AS AnhSanPham,
         sp.Gia AS GiaSanPham,
         u.TaiKhoan,
         u.Email,
         u.SoDienThoai AS SoDienThoaiUser,
         ? AS PhuongThucThanhToan
       FROM phieudoitra p
       JOIN donhang d ON p.MaDonHang = d.MaDonHang
       JOIN sanpham sp ON p.MaSanPham = sp.MaSanPham
       JOIN nguoidung u ON p.MaNguoiDung_User = u.MaNguoiDung
       LEFT JOIN nguoidung ua ON p.MaNguoiDung_Admin = ua.MaNguoiDung
       LEFT JOIN chitietdonhang ct ON ct.MaChiTietDonHang = (
         SELECT ct2.MaChiTietDonHang
         FROM chitietdonhang ct2
         WHERE ct2.MaDonHang = p.MaDonHang AND ct2.MaSanPham = p.MaSanPham
         ORDER BY ct2.MaChiTietDonHang ASC
         LIMIT 1
       )
       WHERE p.MaPhieuDoiTra = ?`,
      [phuongThucThanhToan, returnId]
    );

    return res.status(200).json({
      success: true,
      stage: 2,
      message: isCancelOnline
        ? `Xác nhận hoàn tiền hủy đơn Online thành công cho phiếu #${String(returnId).padStart(4, '0')} (Mã GD: ${maGiaoDich}).`
        : `Xác nhận đã chuyển tiền thành công cho phiếu #${String(returnId).padStart(4, '0')} (Mã GD: ${maGiaoDich}). Đơn hàng đã chuyển sang trạng thái Đã hoàn tiền.`,
      data: formatReturnRecord(updatedRows[0])
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }
    next(error);
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

/**
 * GET /api/v1/admin/returns
 * Admin lấy danh sách phiếu hoàn tiền:
 * - Phiếu đổi trả sau giao đã đạt kiểm định kho (KetQuaKiemDinh = 'Dat')
 * - Yêu cầu hoàn tiền hủy đơn Online VNPay/ZaloPay (LoaiYeuCau = 'HuyDonOnline')
 */
const getReturnRefunds = async (req, res, next) => {
  try {
    await ensureReturnRefundColumns(pool);
    const { trangThaiHoanTien, loaiYeuCau, search } = req.query || {};
    let whereClause = "WHERE (p.KetQuaKiemDinh = 'Dat' OR p.LoaiYeuCau = 'HuyDonOnline')";
    const queryParams = [];

    if (loaiYeuCau && loaiYeuCau !== 'ALL') {
      whereClause += ' AND p.LoaiYeuCau = ?';
      queryParams.push(loaiYeuCau);
    }

    if (trangThaiHoanTien && trangThaiHoanTien !== 'ALL') {
      if (trangThaiHoanTien === 'ChoDuyet' || trangThaiHoanTien === 'ChoDuyetHoanTien') {
        whereClause += " AND p.TrangThaiHoanTien IN ('ChoDuyet', 'ChoDuyetHoanTien')";
      } else {
        whereClause += ' AND p.TrangThaiHoanTien = ?';
        queryParams.push(trangThaiHoanTien);
      }
    }

    if (search && String(search).trim() !== '') {
      const kw = `%${String(search).trim()}%`;
      whereClause += ` AND (
        p.MaPhieuDoiTra LIKE ? OR
        p.MaDonHang LIKE ? OR
        p.MaGiaoDichHoanTien LIKE ? OR
        p.TenNganHang LIKE ? OR
        p.SoTaiKhoan LIKE ? OR
        p.ChuTaiKhoan LIKE ? OR
        sp.TenSanPham LIKE ? OR
        u.TaiKhoan LIKE ? OR
        u.Email LIKE ? OR
        d.SoDienThoai LIKE ? OR
        d.TenNguoiNhan LIKE ?
      )`;
      queryParams.push(kw, kw, kw, kw, kw, kw, kw, kw, kw, kw, kw);
    }

    const [rows] = await pool.query(
      `SELECT
         p.MaPhieuDoiTra,
         p.MaDonHang,
         p.MaSanPham,
         ct.MaChiTietDonHang,
         ct.DungLuong,
         ct.MauSac,
         ct.SoLuong,
         ct.DonGia,
         p.MaNguoiDung_User,
         p.LoaiYeuCau,
         p.LyDo,
         p.HinhAnhProof,
         p.AnhQRHoanTien,
         p.TenNganHang,
         p.SoTaiKhoan,
         p.ChuTaiKhoan,
         p.SoTienHoan,
         p.AnhBienLaiHoanTien,
         p.KetQuaKiemDinh,
         p.GhiChuKho,
         p.TrangThaiHoanTien,
         p.MaGiaoDichHoanTien,
         p.PhuongThucHoanTien,
         p.GhiChuHoanTien,
         p.NgayHoanTien,
         p.MaNguoiDung_Admin,
         ua.TaiKhoan AS TaiKhoanAdmin,
         p.NgayTao,
         p.NgayCapNhat,
         d.NgayMuaHang,
         d.TrangThaiDonHang,
         d.TongTien,
         d.TenNguoiNhan,
         d.SoDienThoai AS SoDienThoaiDonHang,
         d.DiaChiGiaoHang,
         d.GhiChu,
         sp.TenSanPham,
         sp.Anh AS AnhSanPham,
         sp.Gia AS GiaSanPham,
         u.TaiKhoan,
         u.Email,
         u.SoDienThoai AS SoDienThoaiUser,
         u.AnhDaiDien,
         COALESCE(
           (SELECT pt.TenPhuongThucThanhToan FROM thanhtoan tt JOIN phuongthucthanhtoan pt ON tt.MaPhuongThucThanhToan = pt.MaPhuongThucThanhToan WHERE tt.MaDonHang = d.MaDonHang ORDER BY tt.MaThanhToan DESC LIMIT 1),
           (SELECT pt.TenPhuongThucThanhToan FROM lichsumuahang lsm JOIN phuongthucthanhtoan pt ON lsm.MaPhuongThucThanhToan = pt.MaPhuongThucThanhToan WHERE lsm.MaDonHang = d.MaDonHang ORDER BY lsm.MaLichSuMuaHang DESC LIMIT 1),
           'COD'
         ) AS PhuongThucThanhToan
       FROM phieudoitra p
       JOIN donhang d ON p.MaDonHang = d.MaDonHang
       JOIN sanpham sp ON p.MaSanPham = sp.MaSanPham
       JOIN nguoidung u ON p.MaNguoiDung_User = u.MaNguoiDung
       LEFT JOIN nguoidung ua ON p.MaNguoiDung_Admin = ua.MaNguoiDung
       LEFT JOIN chitietdonhang ct ON ct.MaChiTietDonHang = (
         SELECT ct2.MaChiTietDonHang
         FROM chitietdonhang ct2
         WHERE ct2.MaDonHang = p.MaDonHang AND ct2.MaSanPham = p.MaSanPham
         ORDER BY ct2.MaChiTietDonHang ASC
         LIMIT 1
       )
       ${whereClause}
       ORDER BY p.NgayTao DESC, p.MaPhieuDoiTra DESC`,
      queryParams
    );

    const formattedData = rows.map(formatReturnRecord);

    return res.status(200).json({
      success: true,
      message: 'Lấy danh sách phiếu hoàn tiền thành công',
      data: formattedData
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 3. PUT /api/v1/admin/inventory/imports/:id/approve
 * Admin phê duyệt hoặc từ chối phiếu nhập kho theo từng biến thể SKU (`MaBienThe`):
 * - Nhận Body: { hanhDong: 'Approve' | 'Reject', LyDoTuChoi } hoặc { action: 'Approve' | 'Reject', lyDoTuChoi }.
 * - NẾU phiếu nhập liên kết đơn đặt hàng NCC (`MaDonDatHang` NOT NULL) và Approve:
 *   + Duyệt theo `chitiet_dondathang_ncc`: CHỈ cộng `SoLuongDatYeuCau` (hàng kiểm định đạt chuẩn)
 *     vào `sanpham_bienthe.TonKho`, cập nhật `GiaNhapGanNhat = DonGiaNhap`, đồng bộ `sanpham.TonKho`,
 *     ghi `lichsutonkho` (`LoaiBienDong = 'NhapKho'`).
 *   + Chuyển `dondathang_ncc.TrangThai` sang `'DaNhapKho'`.
 *   + Cập nhật `phieunhapkho` SET `TrangThai = 'DaDuyet'`.
 *   + Bắn thông báo cho Nhân viên Kho (`VaiTroNhan = 3`) và đúng Nhà cung cấp của đơn PO (`VaiTroNhan = 4`, `maNhaCungCap: linkedPo.MaNhaCungCap`).
 * - NẾU phiếu nhập thủ công (không gắn PO) và Approve: giữ nguyên luồng cộng `SoLuongNhap`.
 * - NẾU Reject:
 *   + Nhận `LyDoTuChoi` từ body, cập nhật `phieunhapkho` SET `TrangThai = 'TuChoi'`, `LyDoTuChoi = ?`
 *     (giữ PO ở `NCCDaGiaoKho` để Kho kiểm đếm lại) và gọi `pushNotification` kèm lý do báo cho Kho (`VaiTroNhan = 3`).
 */
const approveInventoryImport = async (req, res, next) => {
  let connection;
  try {
    const { id } = req.params;
    const importId = Number(id);

    if (!id || !Number.isInteger(importId) || importId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Mã phiếu nhập kho không hợp lệ'
      });
    }

    const adminId = req.user ? (req.user.MaNguoiDung || req.user.id) : null;
    if (!adminId) {
      return res.status(401).json({
        success: false,
        message: 'Không tìm thấy thông tin Admin thực hiện'
      });
    }

    const body = req.body || {};
    const rawHanhDong = body.hanhDong ?? body.HanhDong ?? body.action ?? body.Action;
    const hanhDong =
      rawHanhDong !== undefined && rawHanhDong !== null ? String(rawHanhDong).trim() : '';

    const rawLyDoTuChoi =
      body.LyDoTuChoi ??
      body.lyDoTuChoi ??
      body.lyDo ??
      body.LyDo ??
      body.reason ??
      body.ghiChu ??
      body.GhiChu;
    const trimmedLyDoTuChoi =
      rawLyDoTuChoi !== undefined && rawLyDoTuChoi !== null
        ? String(rawLyDoTuChoi).trim()
        : '';
    const lyDoTuChoi = trimmedLyDoTuChoi ? trimmedLyDoTuChoi.slice(0, 255) : null;

    if (!hanhDong || !VALID_APPROVAL_ACTIONS.includes(hanhDong)) {
      return res.status(400).json({
        success: false,
        message: "Hành động (hanhDong) không hợp lệ. Chỉ chấp nhận 'Approve' hoặc 'Reject'"
      });
    }

    if (hanhDong === 'Reject' && !String(trimmedLyDoTuChoi || '').trim()) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập lý do từ chối phiếu nhập kho'
      });
    }

    await ensureImportRejectReasonColumn(pool);

    connection = await pool.getConnection();
    await connection.beginTransaction();

    // Khóa dòng phiếu nhập kho để tránh duyệt đồng thời
    const [importRows] = await connection.query(
      `SELECT
         MaPhieuNhap,
         MaDonDatHang,
         MaNhaSanXuat,
         MaNguoiDung,
         NgayNhap,
         TongTienNhap,
         GhiChu,
         TrangThai,
         MaNguoiDung_Admin,
         NgayDuyet,
         LyDoTuChoi
       FROM phieunhapkho
       WHERE MaPhieuNhap = ?
       FOR UPDATE`,
      [importId]
    );

    if (importRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: 'Phiếu nhập kho không tồn tại'
      });
    }

    const receipt = importRows[0];

    if (receipt.TrangThai !== 'ChoDuyet') {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: `Phiếu nhập kho đã được xử lý ('${receipt.TrangThai}'), không thể thao tác lại`
      });
    }

    const linkedPoId = receipt.MaDonDatHang ? Number(receipt.MaDonDatHang) : null;
    let linkedPo = null;

    if (linkedPoId) {
      const [poRows] = await connection.query(
        `SELECT
           po.MaDonDatHang,
           po.MaNhaCungCap,
           po.TrangThai,
           po.SoHoaDonNCC,
           po.AnhHoaDonNCC,
           ncc.TenNhaCungCap AS TenNhaCungCap
         FROM dondathang_ncc po
         LEFT JOIN nhacungcap ncc ON po.MaNhaCungCap = ncc.MaNhaCungCap
         WHERE po.MaDonDatHang = ?
         FOR UPDATE`,
        [linkedPoId]
      );

      if (poRows.length === 0) {
        await connection.rollback();
        return res.status(404).json({
          success: false,
          message: `Đơn đặt hàng NCC #${linkedPoId} liên kết với phiếu nhập không tồn tại`
        });
      }

      linkedPo = poRows[0];

      if (hanhDong === 'Approve' && linkedPo.TrangThai === 'DaNhapKho') {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: `Đơn đặt hàng ${formatPOCode(linkedPoId)} đã ở trạng thái Đã nhập kho trước đó`
        });
      }
    }

    // Lấy chi tiết các biến thể trong phiếu nhập kho
    const [detailRows] = await connection.query(
      `SELECT
         MaChiTietNhap,
         MaPhieuNhap,
         MaSanPham,
         MaBienThe,
         SoLuongNhap,
         DonGiaNhap
       FROM chitietphieunhap
       WHERE MaPhieuNhap = ?`,
      [importId]
    );

    if (hanhDong === 'Approve' && detailRows.length === 0 && !linkedPoId) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: 'Phiếu nhập kho không có chi tiết biến thể hợp lệ'
      });
    }

    const updatedProductDetails = [];
    const affectedParentProductIds = new Set();
    let totalPassedApproved = 0;
    let totalDefectiveExcluded = 0;

    if (hanhDong === 'Approve') {
      if (linkedPoId) {
        // LUỒNG ĐỐI CHIẾU 3 BÊN (PO -> NCC -> KHO):
        // CHỈ cộng SoLuongDatYeuCau vào sanpham_bienthe.TonKho
        const [poDetails] = await connection.query(
          `SELECT
             ct.MaCT,
             ct.MaDonDatHang,
             ct.MaBienThe,
             ct.SoLuongDat,
             ct.DonGiaNhap,
             ct.SoLuongThucNhan,
             ct.SoLuongDatYeuCau,
             ct.SoLuongLoi,
             bt.MaSanPham
           FROM chitiet_dondathang_ncc ct
           INNER JOIN sanpham_bienthe bt ON ct.MaBienThe = bt.MaBienThe
           WHERE ct.MaDonDatHang = ?
           ORDER BY ct.MaCT ASC
           FOR UPDATE`,
          [linkedPoId]
        );

        if (poDetails.length === 0) {
          await connection.rollback();
          return res.status(400).json({
            success: false,
            message: `Đơn đặt hàng ${formatPOCode(linkedPoId)} không có dòng chi tiết kiểm đếm nào`
          });
        }

        const poCode = formatPOCode(linkedPoId);

        for (const poItem of poDetails) {
          const soLuongDat = Number(poItem.SoLuongDat) || 0;
          const soLuongThucNhan = Number(poItem.SoLuongThucNhan) || 0;
          const soLuongDatYeuCau = Number(poItem.SoLuongDatYeuCau) || 0;
          const soLuongLoi = Number(poItem.SoLuongLoi) || 0;
          const donGiaNhap = Number(poItem.DonGiaNhap) || 0;

          totalDefectiveExcluded += soLuongLoi;

          if (soLuongDatYeuCau <= 0) {
            // Không cộng tồn kho cho biến thể không có máy đạt yêu cầu
            continue;
          }

          const variant = await lockVariantForApproval(
            connection,
            poItem.MaBienThe,
            poItem.MaSanPham
          );

          if (!variant) {
            await connection.rollback();
            return res.status(404).json({
              success: false,
              message: `Biến thể sản phẩm (MaBienThe: ${poItem.MaBienThe}) trong đơn ${poCode} không tồn tại`
            });
          }

          const tonKhoTruoc = Number(variant.TonKho) || 0;
          const tonKhoMoi = tonKhoTruoc + soLuongDatYeuCau;

          let nextVariantStatus = variant.TrangThai;
          if (nextVariantStatus === 'HetHang' && tonKhoMoi > 0) {
            nextVariantStatus = 'DangBan';
          }

          // 1. CHỈ cộng SoLuongDatYeuCau vào TonKho và cập nhật GiaNhapGanNhat = DonGiaNhap
          await connection.query(
            `UPDATE sanpham_bienthe
             SET TonKho = ?,
                 GiaNhapGanNhat = ?,
                 TrangThai = ?
             WHERE MaBienThe = ?`,
            [tonKhoMoi, donGiaNhap, nextVariantStatus, variant.MaBienThe]
          );

          affectedParentProductIds.add(Number(variant.MaSanPham));
          totalPassedApproved += soLuongDatYeuCau;

          // 2. Ghi nhật ký lịch sử tồn kho với LoaiBienDong = 'NhapKho'
          const variantLabel = formatVariantLabel(
            variant.TenSanPham,
            variant.MauSac,
            variant.DungLuong,
            variant.MaSKU
          );
          const qcDetailNote = `Đặt ${soLuongDat} / Thực nhận ${soLuongThucNhan} / Đạt chuẩn ${soLuongDatYeuCau} / Lỗi ${soLuongLoi}`;
          const invoicePart = linkedPo?.SoHoaDonNCC ? ` - HĐ NCC: ${linkedPo.SoHoaDonNCC}` : '';
          const logNote = `Admin duyệt nhập kho ${formatReceiptCode(importId)} từ ${poCode}${invoicePart} (${variantLabel} — ${qcDetailNote})`;

          await connection.query(
            `INSERT INTO lichsutonkho
               (MaSanPham, MaBienThe, LoaiBienDong, SoLuongThayDoi, TonThucTeSauDoi, MaThamChieu, NgayThucHien, GhiChu)
             VALUES (?, ?, 'NhapKho', ?, ?, ?, NOW(), ?)`,
            [
              variant.MaSanPham,
              variant.MaBienThe,
              soLuongDatYeuCau,
              tonKhoMoi,
              importId,
              logNote
            ]
          );

          updatedProductDetails.push({
            MaBienThe: variant.MaBienThe,
            MaSKU: variant.MaSKU,
            MaSanPham: variant.MaSanPham,
            TenSanPham: variant.TenSanPham,
            MauSac: variant.MauSac || null,
            DungLuong: variant.DungLuong || null,
            SoLuongDat: soLuongDat,
            SoLuongThucNhan: soLuongThucNhan,
            SoLuongDatYeuCau: soLuongDatYeuCau,
            SoLuongLoi: soLuongLoi,
            SoLuongNhap: soLuongDatYeuCau,
            DonGiaNhap: donGiaNhap,
            GiaNhapGanNhat: donGiaNhap,
            TonKhoTruoc: tonKhoTruoc,
            TonKhoMoi: tonKhoMoi
          });
        }

        if (totalPassedApproved <= 0) {
          await connection.rollback();
          return res.status(400).json({
            success: false,
            message: `Không có sản phẩm đạt yêu cầu (SoLuongDatYeuCau > 0) trong đơn ${poCode} để cộng tồn kho`
          });
        }

        // Đồng bộ tổng TonKho lên bảng sanpham cha
        for (const parentId of affectedParentProductIds) {
          await syncParentProductStock(connection, parentId);
        }

        // 3. Cập nhật phieunhapkho -> DaDuyet
        await connection.query(
          `UPDATE phieunhapkho
           SET TrangThai = 'DaDuyet',
               MaNguoiDung_Admin = ?,
               NgayDuyet = NOW()
           WHERE MaPhieuNhap = ?`,
          [adminId, importId]
        );

        // 4. Chuyển trạng thái dondathang_ncc -> DaNhapKho
        await connection.query(
          `UPDATE dondathang_ncc
           SET TrangThai = 'DaNhapKho'
           WHERE MaDonDatHang = ?`,
          [linkedPoId]
        );
      } else {
        // LUỒNG PHIẾU NHẬP KHO THỦ CÔNG (không liên kết PO)
        for (const item of detailRows) {
          const soLuongNhap = Number(item.SoLuongNhap);
          const donGiaNhap = Number(item.DonGiaNhap);

          const variant = await lockVariantForApproval(
            connection,
            item.MaBienThe,
            item.MaSanPham
          );

          if (!variant) {
            await connection.rollback();
            return res.status(404).json({
              success: false,
              message: `Biến thể sản phẩm (MaBienThe: ${item.MaBienThe || 'N/A'}) trong phiếu nhập #${importId} không tồn tại`
            });
          }

          const tonKhoTruoc = Number(variant.TonKho) || 0;
          const tonKhoMoi = tonKhoTruoc + soLuongNhap;

          let nextVariantStatus = variant.TrangThai;
          if (nextVariantStatus === 'HetHang' && tonKhoMoi > 0) {
            nextVariantStatus = 'DangBan';
          }

          // 1. Cộng TonKho của đúng MaBienThe và cập nhật GiaNhapGanNhat = DonGiaNhap
          await connection.query(
            `UPDATE sanpham_bienthe
             SET TonKho = ?,
                 GiaNhapGanNhat = ?,
                 TrangThai = ?
             WHERE MaBienThe = ?`,
            [tonKhoMoi, donGiaNhap, nextVariantStatus, variant.MaBienThe]
          );

          // Đảm bảo dòng chi tiết cũ (nếu thiếu MaBienThe) được ánh xạ chuẩn
          if (!item.MaBienThe) {
            await connection.query(
              `UPDATE chitietphieunhap SET MaBienThe = ? WHERE MaChiTietNhap = ?`,
              [variant.MaBienThe, item.MaChiTietNhap]
            );
          }

          affectedParentProductIds.add(Number(variant.MaSanPham));
          totalPassedApproved += soLuongNhap;

          // 2. Ghi nhật ký vào bảng lichsutonkho theo MaBienThe với LoaiBienDong = 'NhapKho'
          const variantLabel = formatVariantLabel(
            variant.TenSanPham,
            variant.MauSac,
            variant.DungLuong,
            variant.MaSKU
          );
          const logNote = receipt.GhiChu
            ? `Admin duyệt phiếu nhập kho #${importId} (${variantLabel}): ${receipt.GhiChu}`
            : `Admin duyệt phiếu nhập kho #${importId} (${variantLabel})`;

          await connection.query(
            `INSERT INTO lichsutonkho
               (MaSanPham, MaBienThe, LoaiBienDong, SoLuongThayDoi, TonThucTeSauDoi, MaThamChieu, NgayThucHien, GhiChu)
             VALUES (?, ?, 'NhapKho', ?, ?, ?, NOW(), ?)`,
            [
              variant.MaSanPham,
              variant.MaBienThe,
              soLuongNhap,
              tonKhoMoi,
              importId,
              logNote
            ]
          );

          updatedProductDetails.push({
            MaBienThe: variant.MaBienThe,
            MaSKU: variant.MaSKU,
            MaSanPham: variant.MaSanPham,
            TenSanPham: variant.TenSanPham,
            MauSac: variant.MauSac || null,
            DungLuong: variant.DungLuong || null,
            SoLuongNhap: soLuongNhap,
            DonGiaNhap: donGiaNhap,
            GiaNhapGanNhat: donGiaNhap,
            TonKhoTruoc: tonKhoTruoc,
            TonKhoMoi: tonKhoMoi
          });
        }

        // Đồng bộ tổng TonKho lên bảng sanpham cha cho tất cả sản phẩm liên quan
        for (const parentId of affectedParentProductIds) {
          await syncParentProductStock(connection, parentId);
        }

        // 3. UPDATE phieunhapkho SET TrangThai = 'DaDuyet', MaNguoiDung_Admin, NgayDuyet = NOW()
        await connection.query(
          `UPDATE phieunhapkho
           SET TrangThai = 'DaDuyet',
               MaNguoiDung_Admin = ?,
               NgayDuyet = NOW()
           WHERE MaPhieuNhap = ?`,
          [adminId, importId]
        );
      }
    } else {
      await connection.query(
        `UPDATE phieunhapkho
         SET TrangThai = 'TuChoi',
             MaNguoiDung_Admin = ?,
             LyDoTuChoi = ?,
             NgayDuyet = NOW()
         WHERE MaPhieuNhap = ?`,
        [adminId, lyDoTuChoi, importId]
      );
    }

    await connection.commit();

    const receiptCode = formatReceiptCode(importId);
    const poCode = linkedPoId ? formatPOCode(linkedPoId) : null;

    // Gửi thông báo nội bộ cho Nhân viên Kho (VaiTroNhan = 3) và Nhà cung cấp (VaiTroNhan = 4) nếu gắn PO
    if (hanhDong === 'Approve') {
      const summaryText =
        updatedProductDetails.length === 1
          ? `${formatVariantLabel(
              updatedProductDetails[0].TenSanPham,
              updatedProductDetails[0].MauSac,
              updatedProductDetails[0].DungLuong,
              updatedProductDetails[0].MaSKU
            )} (+${updatedProductDetails[0].SoLuongNhap})`
          : `${updatedProductDetails.length} biến thể SKU (+${totalPassedApproved} máy đạt chuẩn)`;

      await pushNotification({
        vaiTroNhan: 3,
        tieuDe: poCode
          ? `Phiếu nhập ${receiptCode} (${poCode}) đã được phê duyệt`
          : `Phiếu nhập kho ${receiptCode} đã được phê duyệt`,
        noiDung: poCode
          ? `Admin đã đối chiếu 3 bên và phê duyệt phiếu ${receiptCode} từ đơn ${poCode}: cộng ${totalPassedApproved} máy đạt chuẩn vào tồn kho${totalDefectiveExcluded > 0 ? ` (loại trừ ${totalDefectiveExcluded} máy lỗi)` : ''}. Trạng thái đơn PO đã chuyển sang Đã nhập kho.`
          : `Admin đã phê duyệt phiếu nhập kho ${receiptCode} (${summaryText}). Tồn kho và giá nhập gần nhất của biến thể đã được cập nhật.`,
        loaiThongBao: 'KhoVan',
        lienKet: '/warehouse/inventory'
      });

      if (poCode && linkedPo?.MaNhaCungCap) {
        await pushNotification({
          vaiTroNhan: 4,
          maNhaCungCap: linkedPo.MaNhaCungCap,
          tieuDe: `Đơn hàng ${poCode} đã hoàn tất nhập kho SmartZone`,
          noiDung: `SmartZone đã kiểm đếm và phê duyệt nhập kho cho đơn ${poCode}${linkedPo?.SoHoaDonNCC ? ` (HĐ: ${linkedPo.SoHoaDonNCC})` : ''}: ghi nhận ${totalPassedApproved} máy đạt chuẩn${totalDefectiveExcluded > 0 ? ` và ${totalDefectiveExcluded} máy lỗi không đạt chuẩn` : ''}.`,
          loaiThongBao: 'KhoVan',
          lienKet: '/supplier/orders'
        });
      }
    } else {
      const rejectReasonSuffix = lyDoTuChoi ? ` Lý do: ${lyDoTuChoi}.` : '';
      await pushNotification({
        vaiTroNhan: 3,
        tieuDe: poCode
          ? `Phiếu nhập ${receiptCode} (${poCode}) bị từ chối`
          : `Phiếu nhập kho ${receiptCode} bị từ chối`,
        noiDung: poCode
          ? `Admin đã từ chối phiếu nhập kho ${receiptCode} của đơn ${poCode}.${rejectReasonSuffix} Vui lòng kiểm đếm lại hàng hóa trên tab "Đơn hàng chờ về từ NCC" và lập lại phiếu nhập.`
          : `Admin đã từ chối phiếu nhập kho ${receiptCode}.${rejectReasonSuffix} Vui lòng kiểm tra lại thông tin phiếu nhập.`,
        loaiThongBao: 'KhoVan',
        lienKet: '/warehouse/inventory'
      });
    }

    // Lấy thông tin phiếu sau khi cập nhật
    const [resultRows] = await pool.query(
      `SELECT
         p.MaPhieuNhap,
         p.MaDonDatHang,
         p.MaNhaSanXuat,
         nsx.TenNhaSanXuat,
         p.MaNguoiDung,
         uk.TaiKhoan AS TaiKhoanKho,
         uk.Email AS EmailKho,
         p.NgayNhap,
         p.TongTienNhap,
         p.GhiChu,
         p.TrangThai,
         p.MaNguoiDung_Admin,
         ua.TaiKhoan AS TaiKhoanAdmin,
         ua.Email AS EmailAdmin,
         p.NgayDuyet,
         p.LyDoTuChoi,
         po.TrangThai AS TrangThaiPO,
         po.SoHoaDonNCC,
         po.AnhHoaDonNCC
       FROM phieunhapkho p
       LEFT JOIN nhasanxuat nsx ON p.MaNhaSanXuat = nsx.MaNhaSanXuat
       LEFT JOIN nguoidung uk ON p.MaNguoiDung = uk.MaNguoiDung
       LEFT JOIN nguoidung ua ON p.MaNguoiDung_Admin = ua.MaNguoiDung
       LEFT JOIN dondathang_ncc po ON p.MaDonDatHang = po.MaDonDatHang
       WHERE p.MaPhieuNhap = ?`,
      [importId]
    );

    const updatedRecord = resultRows[0] || {};
    updatedRecord.TongTienNhap = Number(updatedRecord.TongTienNhap) || 0;
    updatedRecord.MaPO = updatedRecord.MaDonDatHang ? formatPOCode(updatedRecord.MaDonDatHang) : null;
    updatedRecord.LyDoTuChoi = updatedRecord.LyDoTuChoi || null;
    if (hanhDong === 'Approve') {
      updatedRecord.ChiTietCapNhat = updatedProductDetails;
      updatedRecord.TongSoLuongDatYeuCau = totalPassedApproved;
      updatedRecord.TongSoLuongLoi = totalDefectiveExcluded;
    }

    return res.status(200).json({
      success: true,
      message:
        hanhDong === 'Approve'
          ? poCode
            ? `Phê duyệt ${receiptCode} thành công — Đã cộng đúng ${totalPassedApproved} máy đạt yêu cầu vào tồn kho và chuyển ${poCode} sang Đã nhập kho`
            : 'Phê duyệt phiếu nhập kho, cập nhật tồn kho và giá nhập gần nhất theo biến thể thành công'
          : 'Từ chối phiếu nhập kho thành công',
      data: updatedRecord
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }
    next(error);
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

/**
 * 3b. API chuyên biệt từ chối phiếu nhập kho (`rejectImportReceipt`)
 * Nhận `LyDoTuChoi` từ body, lưu vào `phieunhapkho.LyDoTuChoi`,
 * giữ PO liên kết (nếu có) ở trạng thái `NCCDaGiaoKho` và gửi thông báo kèm lý do cho Nhân viên Kho (`vaiTroNhan: 3`).
 */
const rejectImportReceipt = async (req, res, next) => {
  const originalBody = req.body && typeof req.body === 'object' ? req.body : {};
  req.body = {
    ...originalBody,
    hanhDong: 'Reject'
  };
  return approveInventoryImport(req, res, next);
};

/**
 * 4. GET /api/v1/admin/inventory/imports
 * Admin lấy danh sách phiếu nhập kho kèm chi tiết biến thể SKU và đầy đủ dữ liệu ĐỐI CHIẾU 3 BÊN
 * (Đơn đặt hàng PO của Admin <-> Chứng từ giao hàng NCC <-> Biên bản kiểm đếm của Kho)
 */
const getImportReceipts = async (req, res, next) => {
  try {
    await ensureImportRejectReasonColumn(pool);

    const [receipts] = await pool.query(
      `SELECT
         p.MaPhieuNhap,
         p.MaDonDatHang,
         p.MaNhaSanXuat,
         nsx.TenNhaSanXuat,
         p.MaNguoiDung,
         uk.TaiKhoan AS TaiKhoanKho,
         uk.Email AS EmailKho,
         p.NgayNhap,
         p.TongTienNhap,
         p.GhiChu,
         p.TrangThai,
         p.MaNguoiDung_Admin,
         ua.TaiKhoan AS TaiKhoanAdmin,
         ua.Email AS EmailAdmin,
         p.NgayDuyet,
         p.LyDoTuChoi,
         po.MaNhaCungCap AS PO_MaNhaCungCap,
         po.TrangThai AS PO_TrangThai,
         po.SoHoaDonNCC AS PO_SoHoaDonNCC,
         po.AnhHoaDonNCC AS PO_AnhHoaDonNCC,
         po.GhiChuNCC AS PO_GhiChuNCC,
         po.GhiChuAdmin AS PO_GhiChuAdmin,
         po.NgayTao AS PO_NgayTao,
         po.NgayXacNhan AS PO_NgayXacNhan,
         po.NgayGiaoKho AS PO_NgayGiaoKho,
         po.LyDoTuChoi AS PO_LyDoTuChoi,
         u_po.TaiKhoan AS PO_TenAdminTao,
         ncc_po.TenNhaCungCap AS PO_TenNhaCungCap,
         ncc_po.SoDienThoai AS PO_SoDienThoaiNCC,
         ncc_po.Email AS PO_EmailNCC
       FROM phieunhapkho p
       LEFT JOIN nhasanxuat nsx ON p.MaNhaSanXuat = nsx.MaNhaSanXuat
       LEFT JOIN nguoidung uk ON p.MaNguoiDung = uk.MaNguoiDung
       LEFT JOIN nguoidung ua ON p.MaNguoiDung_Admin = ua.MaNguoiDung
       LEFT JOIN dondathang_ncc po ON p.MaDonDatHang = po.MaDonDatHang
       LEFT JOIN nguoidung u_po ON po.MaAdminTao = u_po.MaNguoiDung
       LEFT JOIN nhacungcap ncc_po ON po.MaNhaCungCap = ncc_po.MaNhaCungCap
       ORDER BY p.NgayNhap DESC, p.MaPhieuNhap DESC`
    );

    if (receipts.length === 0) {
      return res.status(200).json({
        success: true,
        message: 'Lấy danh sách phiếu nhập kho thành công',
        data: []
      });
    }

    const importIds = receipts.map((r) => r.MaPhieuNhap);
    const poIds = Array.from(
      new Set(
        receipts
          .map((r) => Number(r.MaDonDatHang))
          .filter((id) => Number.isInteger(id) && id > 0)
      )
    );

    const [details] = await pool.query(
      `SELECT
         ct.MaChiTietNhap,
         ct.MaPhieuNhap,
         ct.MaSanPham,
         ct.MaBienThe,
         bt.MaSKU,
         sp.TenSanPham,
         sp.Anh,
         bt.AnhBienThe,
         COALESCE(bt.DungLuong, sp.DungLuong) AS DungLuong,
         COALESCE(bt.MauSac, sp.MauSac) AS MauSac,
         COALESCE(bt.GiaBan, sp.Gia, 0) AS GiaBan,
         COALESCE(bt.GiaNhapGanNhat, 0) AS GiaNhapGanNhat,
         COALESCE(bt.TonKho, sp.TonKho, 0) AS TonKhoHienTai,
         ct.SoLuongNhap,
         ct.DonGiaNhap,
         (ct.SoLuongNhap * ct.DonGiaNhap) AS ThanhTien
       FROM chitietphieunhap ct
       LEFT JOIN sanpham_bienthe bt ON ct.MaBienThe = bt.MaBienThe
       LEFT JOIN sanpham sp ON COALESCE(bt.MaSanPham, ct.MaSanPham) = sp.MaSanPham
       WHERE ct.MaPhieuNhap IN (?)
       ORDER BY ct.MaChiTietNhap ASC`,
      [importIds]
    );

    // Tải toàn bộ chi tiết đối chiếu PO <-> Kiểm đếm Kho cho các phiếu có liên kết MaDonDatHang
    const poItemsByPoId = new Map();
    const poItemByPoAndVariant = new Map();

    if (poIds.length > 0) {
      const [poDetailRows] = await pool.query(
        `SELECT
           ct.MaCT,
           ct.MaDonDatHang,
           ct.MaBienThe,
           ct.SoLuongDat,
           ct.DonGiaNhap,
           ct.SoLuongThucNhan,
           ct.SoLuongDatYeuCau,
           ct.SoLuongLoi,
           bt.MaSanPham,
           bt.MaSKU,
           bt.MauSac,
           bt.DungLuong,
           bt.AnhBienThe,
           COALESCE(bt.GiaBan, sp.Gia, 0) AS GiaBan,
           COALESCE(bt.GiaNhapGanNhat, 0) AS GiaNhapGanNhat,
           COALESCE(bt.TonKho, sp.TonKho, 0) AS TonKhoHienTai,
           sp.TenSanPham,
           sp.Anh AS AnhSanPham
         FROM chitiet_dondathang_ncc ct
         INNER JOIN sanpham_bienthe bt ON ct.MaBienThe = bt.MaBienThe
         INNER JOIN sanpham sp ON bt.MaSanPham = sp.MaSanPham
         WHERE ct.MaDonDatHang IN (?)
         ORDER BY ct.MaCT ASC`,
        [poIds]
      );

      for (const pd of poDetailRows) {
        const soLuongDat = Number(pd.SoLuongDat) || 0;
        const donGiaNhap = Number(pd.DonGiaNhap) || 0;
        const soLuongThucNhan = Number(pd.SoLuongThucNhan) || 0;
        const soLuongDatYeuCau = Number(pd.SoLuongDatYeuCau) || 0;
        const soLuongLoi = Number(pd.SoLuongLoi) || 0;
        const anh =
          pd.AnhBienThe && String(pd.AnhBienThe).trim() !== ''
            ? String(pd.AnhBienThe).trim()
            : pd.AnhSanPham || null;

        const formattedPoItem = {
          MaCT: pd.MaCT,
          MaDonDatHang: pd.MaDonDatHang,
          MaBienThe: pd.MaBienThe,
          MaSanPham: pd.MaSanPham,
          MaSKU: pd.MaSKU,
          TenSanPham: pd.TenSanPham,
          Anh: anh,
          MauSac: pd.MauSac || null,
          DungLuong: pd.DungLuong || null,
          GiaBan: Number(pd.GiaBan) || 0,
          GiaNhapGanNhat: Number(pd.GiaNhapGanNhat) || 0,
          TonKhoHienTai: Number(pd.TonKhoHienTai) || 0,
          SoLuongDat: soLuongDat,
          DonGiaNhap: donGiaNhap,
          ThanhTienDat: soLuongDat * donGiaNhap,
          SoLuongThucNhan: soLuongThucNhan,
          SoLuongDatYeuCau: soLuongDatYeuCau,
          SoLuongLoi: soLuongLoi,
          ThanhTienDatYeuCau: soLuongDatYeuCau * donGiaNhap
        };

        if (!poItemsByPoId.has(pd.MaDonDatHang)) {
          poItemsByPoId.set(pd.MaDonDatHang, []);
        }
        poItemsByPoId.get(pd.MaDonDatHang).push(formattedPoItem);
        poItemByPoAndVariant.set(`${pd.MaDonDatHang}_${pd.MaBienThe}`, formattedPoItem);
      }
    }

    const receiptPoMap = new Map(
      receipts.map((r) => [r.MaPhieuNhap, r.MaDonDatHang ? Number(r.MaDonDatHang) : null])
    );

    const detailsByImportId = new Map();
    for (const d of details) {
      if (!detailsByImportId.has(d.MaPhieuNhap)) {
        detailsByImportId.set(d.MaPhieuNhap, []);
      }
      const giaBan = Number(d.GiaBan) || 0;
      const anh =
        d.AnhBienThe && String(d.AnhBienThe).trim() !== ''
          ? String(d.AnhBienThe).trim()
          : d.Anh || null;
      const linkedPoId = receiptPoMap.get(d.MaPhieuNhap);
      const poMatch =
        linkedPoId && d.MaBienThe
          ? poItemByPoAndVariant.get(`${linkedPoId}_${d.MaBienThe}`) || null
          : null;

      detailsByImportId.get(d.MaPhieuNhap).push({
        MaChiTietNhap: d.MaChiTietNhap,
        MaSanPham: d.MaSanPham,
        MaBienThe: d.MaBienThe || null,
        MaSKU: d.MaSKU || null,
        TenSanPham: d.TenSanPham || `Sản phẩm #${d.MaSanPham}`,
        Anh: anh,
        DungLuong: d.DungLuong || null,
        MauSac: d.MauSac || null,
        GiaBan: giaBan,
        Gia: giaBan,
        GiaNhapGanNhat: Number(d.GiaNhapGanNhat) || 0,
        TonKhoHienTai: Number(d.TonKhoHienTai) || 0,
        SoLuongNhap: Number(d.SoLuongNhap),
        DonGiaNhap: Number(d.DonGiaNhap),
        ThanhTien: Number(d.ThanhTien),
        SoLuongDat: poMatch ? poMatch.SoLuongDat : null,
        SoLuongThucNhan: poMatch ? poMatch.SoLuongThucNhan : null,
        SoLuongDatYeuCau: poMatch ? poMatch.SoLuongDatYeuCau : null,
        SoLuongLoi: poMatch ? poMatch.SoLuongLoi : null
      });
    }

    const data = receipts.map((r) => {
      const maDonDatHang = r.MaDonDatHang ? Number(r.MaDonDatHang) : null;
      const poChiTiet = maDonDatHang ? poItemsByPoId.get(maDonDatHang) || [] : [];

      let donDatHang = null;
      if (maDonDatHang) {
        const tongSoLuongDat = poChiTiet.reduce((s, i) => s + i.SoLuongDat, 0);
        const tongSoLuongThucNhan = poChiTiet.reduce((s, i) => s + i.SoLuongThucNhan, 0);
        const tongSoLuongDatYeuCau = poChiTiet.reduce((s, i) => s + i.SoLuongDatYeuCau, 0);
        const tongSoLuongLoi = poChiTiet.reduce((s, i) => s + i.SoLuongLoi, 0);
        const tongTienDat = poChiTiet.reduce((s, i) => s + i.ThanhTienDat, 0);
        const tongTienDatYeuCau = poChiTiet.reduce((s, i) => s + i.ThanhTienDatYeuCau, 0);

        donDatHang = {
          MaDonDatHang: maDonDatHang,
          MaPO: formatPOCode(maDonDatHang),
          MaNhaCungCap: r.PO_MaNhaCungCap || r.MaNhaSanXuat,
          TenNhaCungCap: r.PO_TenNhaCungCap || r.TenNhaSanXuat || null,
          SoDienThoaiNCC: r.PO_SoDienThoaiNCC || null,
          EmailNCC: r.PO_EmailNCC || null,
          TrangThai: r.PO_TrangThai || null,
          SoHoaDonNCC: r.PO_SoHoaDonNCC || null,
          AnhHoaDonNCC: r.PO_AnhHoaDonNCC || null,
          GhiChuNCC: r.PO_GhiChuNCC || null,
          GhiChuAdmin: r.PO_GhiChuAdmin || null,
          NgayTao: r.PO_NgayTao || null,
          NgayXacNhan: r.PO_NgayXacNhan || null,
          NgayGiaoKho: r.PO_NgayGiaoKho || null,
          LyDoTuChoi: r.PO_LyDoTuChoi || null,
          TenAdminTao: r.PO_TenAdminTao || 'Admin',
          TongSoLuongDat: tongSoLuongDat,
          TongSoLuongThucNhan: tongSoLuongThucNhan,
          TongSoLuongDatYeuCau: tongSoLuongDatYeuCau,
          TongSoLuongLoi: tongSoLuongLoi,
          TongTienDat: tongTienDat,
          TongTienDatYeuCau: tongTienDatYeuCau,
          ChiTietDoiChieu: poChiTiet
        };
      }

      return {
        MaPhieuNhap: r.MaPhieuNhap,
        MaDonDatHang: maDonDatHang,
        MaPO: maDonDatHang ? formatPOCode(maDonDatHang) : null,
        TrangThaiPO: r.PO_TrangThai || null,
        SoHoaDonNCC: r.PO_SoHoaDonNCC || null,
        AnhHoaDonNCC: r.PO_AnhHoaDonNCC || null,
        MaNhaSanXuat: r.MaNhaSanXuat,
        TenNhaSanXuat: r.TenNhaSanXuat || r.PO_TenNhaCungCap || null,
        MaNguoiDung: r.MaNguoiDung,
        TaiKhoanKho: r.TaiKhoanKho || null,
        EmailKho: r.EmailKho || null,
        NgayNhap: r.NgayNhap,
        TongTienNhap: Number(r.TongTienNhap) || 0,
        GhiChu: r.GhiChu || null,
        TrangThai: r.TrangThai || 'ChoDuyet',
        MaNguoiDung_Admin: r.MaNguoiDung_Admin,
        TaiKhoanAdmin: r.TaiKhoanAdmin || null,
        EmailAdmin: r.EmailAdmin || null,
        NgayDuyet: r.NgayDuyet,
        LyDoTuChoi: r.LyDoTuChoi || null,
        DonDatHang: donDatHang,
        ChiTiet: detailsByImportId.get(r.MaPhieuNhap) || []
      };
    });

    return res.status(200).json({
      success: true,
      message: 'Lấy danh sách phiếu nhập kho thành công',
      data
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  approveInventoryAdjustment,
  handleRefundReceiptUpload,
  confirmReturnRefund,
  getReturnRefunds,
  approveInventoryImport,
  rejectImportReceipt,
  getImportReceipts
};
