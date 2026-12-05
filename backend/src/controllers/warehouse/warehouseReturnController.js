const { pool } = require('../../../config/db');
const { formatOrderCode } = require('../../utils/formatters');
const { pushNotification } = require('../../utils/notificationHelper');
const {
  formatVariantLabel,
  ensureReturnVariantColumn,
  ensureReturnRefundColumns
} = require('../../utils/variantStockHelper');

const VALID_INSPECT_RESULTS = ['Dat', 'Loi_KhongDat'];
const VALID_FILTER_RESULTS = ['ChoKiemDinh', 'Dat', 'Loi_KhongDat'];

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
    // Không phải JSON array -> xử lý như URL đơn hoặc danh sách phân tách dấu phẩy
  }
  return String(rawProof)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
};

/**
 * Helper: tạo câu truy vấn danh sách / chi tiết phiếu đổi trả kèm biến thể SKU
 */
const buildReturnSelectSql = (hasVariantCol, tailClause = '') => {
  const maBienTheExpr = hasVariantCol ? 'COALESCE(p.MaBienThe, ct.MaBienThe)' : 'ct.MaBienThe';
  const orderLineMatchOrder = hasVariantCol
    ? 'ORDER BY (p.MaBienThe IS NOT NULL AND ct2.MaBienThe = p.MaBienThe) DESC, ct2.MaChiTietDonHang ASC'
    : 'ORDER BY ct2.MaChiTietDonHang ASC';

  return `
    SELECT
      p.MaPhieuDoiTra,
      p.MaDonHang,
      p.MaSanPham,
      ${maBienTheExpr} AS MaBienThe,
      bt.MaSKU,
      ct.MaChiTietDonHang,
      COALESCE(NULLIF(TRIM(ct.DungLuong), ''), bt.DungLuong) AS DungLuong,
      COALESCE(NULLIF(TRIM(ct.MauSac), ''), bt.MauSac) AS MauSac,
      ct.SoLuong,
      ct.DonGia,
      p.MaNguoiDung_User,
      p.LyDo,
      p.HinhAnhProof,
      p.AnhQRHoanTien,
      p.KetQuaKiemDinh,
      p.GhiChuKho,
      p.TrangThaiHoanTien,
      p.MaGiaoDichHoanTien,
      p.PhuongThucHoanTien,
      p.GhiChuHoanTien,
      p.NgayHoanTien,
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
    LEFT JOIN chitietdonhang ct ON ct.MaChiTietDonHang = (
      SELECT ct2.MaChiTietDonHang
      FROM chitietdonhang ct2
      WHERE ct2.MaDonHang = p.MaDonHang AND ct2.MaSanPham = p.MaSanPham
      ${orderLineMatchOrder}
      LIMIT 1
    )
    LEFT JOIN sanpham_bienthe bt ON bt.MaBienThe = ${maBienTheExpr}
    ${tailClause}
  `;
};

/**
 * Helper: format 1 bản ghi phiếu đổi trả kèm thông tin donhang, sanpham, bienthe, nguoidung
 */
const formatReturnRecord = (row) => {
  const dungLuong =
    row.DungLuong && String(row.DungLuong).trim() !== ''
      ? String(row.DungLuong).trim()
      : null;
  const mauSac =
    row.MauSac && String(row.MauSac).trim() !== ''
      ? String(row.MauSac).trim()
      : null;
  const ghiChu =
    row.GhiChu && String(row.GhiChu).trim() !== ''
      ? String(row.GhiChu).trim()
      : null;

  return {
    MaPhieuDoiTra: row.MaPhieuDoiTra,
    MaDonHang: row.MaDonHang,
    CodeDonHang: formatOrderCode(row.MaDonHang, row.NgayMuaHang),
    MaSanPham: row.MaSanPham,
    MaBienThe: row.MaBienThe || null,
    MaSKU: row.MaSKU || null,
    MaChiTietDonHang: row.MaChiTietDonHang || null,
    DungLuong: dungLuong,
    MauSac: mauSac,
    SoLuong: row.SoLuong !== null && row.SoLuong !== undefined ? Number(row.SoLuong) : null,
    DonGia: row.DonGia !== null && row.DonGia !== undefined ? Number(row.DonGia) : null,
    MaNguoiDung_User: row.MaNguoiDung_User,
    LyDo: row.LyDo,
    HinhAnhProof: row.HinhAnhProof,
    HinhAnhProofList: parseProofImages(row.HinhAnhProof),
    AnhQRHoanTien: row.AnhQRHoanTien || null,
    KetQuaKiemDinh: row.KetQuaKiemDinh,
    GhiChuKho: row.GhiChuKho,
    GhiChu: ghiChu,
    TrangThaiHoanTien: row.TrangThaiHoanTien,
    MaGiaoDichHoanTien: row.MaGiaoDichHoanTien || null,
    PhuongThucHoanTien: row.PhuongThucHoanTien || null,
    GhiChuHoanTien: row.GhiChuHoanTien || null,
    NgayHoanTien: row.NgayHoanTien || null,
    PhuongThucThanhToan: row.PhuongThucThanhToan || 'COD',
    KenhHoanTien:
      row.PhuongThucHoanTien ||
      (String(row.PhuongThucThanhToan || '').toUpperCase().includes('VNPAY')
        ? 'Hoàn tự động về cổng VNPay'
        : String(row.PhuongThucThanhToan || '').toUpperCase().includes('ZALO')
        ? 'Hoàn tự động về cổng ZaloPay'
        : 'Chuyển khoản ngân hàng cho đơn COD'),
    NgayTao: row.NgayTao,
    NgayCapNhat: row.NgayCapNhat,
    TrangThaiDonHang: row.TrangThaiDonHang,
    TongTien: Number(row.TongTien),
    TenSanPham: row.TenSanPham,
    AnhSanPham: row.AnhSanPham,
    GiaSanPham: Number(row.GiaSanPham),
    TenKhachHang: row.TenNguoiNhan || row.TaiKhoan,
    TaiKhoan: row.TaiKhoan,
    Email: row.Email,
    SoDienThoai: row.SoDienThoaiDonHang || row.SoDienThoaiUser || null,
    donhang: {
      MaDonHang: row.MaDonHang,
      CodeDonHang: formatOrderCode(row.MaDonHang, row.NgayMuaHang),
      NgayMuaHang: row.NgayMuaHang,
      TrangThaiDonHang: row.TrangThaiDonHang,
      TongTien: Number(row.TongTien),
      TenNguoiNhan: row.TenNguoiNhan,
      SoDienThoai: row.SoDienThoaiDonHang,
      DiaChiGiaoHang: row.DiaChiGiaoHang,
      GhiChu: ghiChu
    },
    sanpham: {
      MaSanPham: row.MaSanPham,
      MaBienThe: row.MaBienThe || null,
      MaSKU: row.MaSKU || null,
      TenSanPham: row.TenSanPham,
      Anh: row.AnhSanPham,
      Gia: Number(row.GiaSanPham)
    },
    nguoidung: {
      MaNguoiDung: row.MaNguoiDung_User,
      TaiKhoan: row.TaiKhoan,
      Email: row.Email,
      SoDienThoai: row.SoDienThoaiUser,
      AnhDaiDien: row.AnhDaiDien
    }
  };
};

/**
 * 1. GET /api/v1/warehouse/returns
 * Lấy danh sách phiếu đổi trả JOIN với bảng `donhang`, `sanpham`, `sanpham_bienthe`, `nguoidung`.
 * Hỗ trợ query lọc tùy chọn: ?ketQua=ChoKiemDinh|Dat|Loi_KhongDat
 */
const getReturns = async (req, res, next) => {
  try {
    const rawFilter = req.query.ketQua ?? req.query.ketQuaKiemDinh ?? req.query.status;
    const filterValue = rawFilter !== undefined && rawFilter !== null ? String(rawFilter).trim() : '';

    let whereClause = "WHERE COALESCE(p.LoaiYeuCau, 'DoiTraSauGiao') = 'DoiTraSauGiao'";
    const queryParams = [];

    if (filterValue && filterValue.toLowerCase() !== 'all') {
      if (!VALID_FILTER_RESULTS.includes(filterValue)) {
        return res.status(400).json({
          success: false,
          message: "Tham số lọc ketQua không hợp lệ. Chỉ chấp nhận 'ChoKiemDinh', 'Dat' hoặc 'Loi_KhongDat'"
        });
      }
      whereClause += ' AND p.KetQuaKiemDinh = ?';
      queryParams.push(filterValue);
    }

    const hasVariantCol = await ensureReturnVariantColumn(pool);
    await ensureReturnRefundColumns(pool);
    const sql = buildReturnSelectSql(
      hasVariantCol,
      `${whereClause} ORDER BY p.NgayTao DESC, p.MaPhieuDoiTra DESC`
    );

    const [rows] = await pool.query(sql, queryParams);
    const formattedData = rows.map(formatReturnRecord);

    return res.status(200).json({
      success: true,
      message: 'Lấy danh sách phiếu đổi trả thành công',
      data: formattedData
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 2. PUT /api/v1/warehouse/returns/:id/inspect
 * Nhân viên Kho kiểm định hàng trả về:
 * - Bắt buộc nhận `{ ketQua: 'Dat' | 'Loi_KhongDat', ghiChuKho }`.
 * - Cập nhật `phieudoitra` SET `KetQuaKiemDinh = ketQua`, `GhiChuKho = ghiChuKho`.
 * - NẾU `ketQua === 'Dat'`: Gọi `pushNotification` báo cho Admin (`VaiTroNhan = 1`, `LienKet = '/admin/returns'`).
 */
const inspectReturn = async (req, res, next) => {
  let connection;
  try {
    const { id } = req.params;
    const returnId = Number(id);

    if (!id || !Number.isInteger(returnId) || returnId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Mã phiếu đổi trả không hợp lệ'
      });
    }

    const body = req.body || {};
    const rawKetQua = body.ketQua ?? body.KetQua ?? body.KetQuaKiemDinh ?? body.ketQuaKiemDinh;
    const rawGhiChuKho = body.ghiChuKho ?? body.GhiChuKho;

    const ketQua = rawKetQua !== undefined && rawKetQua !== null ? String(rawKetQua).trim() : '';
    const ghiChuKho = rawGhiChuKho !== undefined && rawGhiChuKho !== null ? String(rawGhiChuKho).trim() : '';

    if (!ketQua || !VALID_INSPECT_RESULTS.includes(ketQua)) {
      return res.status(400).json({
        success: false,
        message: "Kết quả kiểm định (ketQua) không hợp lệ. Chỉ chấp nhận 'Dat' hoặc 'Loi_KhongDat'"
      });
    }

    if (!ghiChuKho) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập ghi chú kiểm định kho (ghiChuKho)'
      });
    }

    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [existingRows] = await connection.query(
      `SELECT MaPhieuDoiTra, KetQuaKiemDinh, TrangThaiHoanTien
       FROM phieudoitra
       WHERE MaPhieuDoiTra = ?
       FOR UPDATE`,
      [returnId]
    );

    if (existingRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: 'Phiếu đổi trả không tồn tại'
      });
    }

    const existing = existingRows[0];

    if (existing.TrangThaiHoanTien !== 'ChoDuyet') {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: `Phiếu đổi trả đã được xử lý hoàn tiền ('${existing.TrangThaiHoanTien}'), không thể cập nhật kiểm định`
      });
    }

    await connection.query(
      `UPDATE phieudoitra
       SET KetQuaKiemDinh = ?, GhiChuKho = ?
       WHERE MaPhieuDoiTra = ?`,
      [ketQua, ghiChuKho, returnId]
    );

    await connection.commit();

    const hasVariantCol = await ensureReturnVariantColumn(pool);
    const [updatedRows] = await pool.query(
      buildReturnSelectSql(hasVariantCol, 'WHERE p.MaPhieuDoiTra = ?'),
      [returnId]
    );

    const formatted = formatReturnRecord(updatedRows[0]);

    // Khi Kho kiểm định kết quả 'Dat': gọi pushNotification báo cho Admin xử lý hoàn tiền
    if (ketQua === 'Dat') {
      const variantLabel = formatVariantLabel(
        formatted.TenSanPham,
        formatted.MauSac,
        formatted.DungLuong,
        formatted.MaSKU
      );

      await pushNotification({
        vaiTroNhan: 1,
        tieuDe: 'Yêu cầu đổi trả đạt kiểm định — chờ hoàn tiền',
        noiDung: `Kho đã kiểm định ĐẠT cho ${variantLabel}${formatted.MaSKU ? ` [${formatted.MaSKU}]` : ''} thuộc đơn hàng ${formatted.CodeDonHang} (Khách hàng: ${formatted.TenKhachHang}). Ghi chú kho: ${ghiChuKho.length > 140 ? `${ghiChuKho.slice(0, 140)}...` : ghiChuKho}`,
        loaiThongBao: 'DoiTra',
        lienKet: '/admin/returns'
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Cập nhật kết quả kiểm định phiếu đổi trả thành công',
      data: formatted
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

module.exports = {
  getReturns,
  inspectReturn
};
