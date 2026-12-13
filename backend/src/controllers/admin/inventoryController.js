const { pool } = require('../../../config/db');

/**
 * 1. GET /api/v1/admin/inventory/stock-list
 * Trả về danh sách tồn kho (chỉ xem cho Admin) gồm: MaSanPham, TenSanPham, Anh, Gia, TonKho, TrangThaiTonKho, TrangThai, TenLoaiSanPham, TenNhaSanXuat
 * ('Còn hàng' if TonKho >= 5, 'Sắp hết' if 0 < TonKho < 5, 'Hết hàng' if TonKho == 0)
 * Tuyệt đối không trả về DungLuong hay MauSac.
 */
const getStockList = async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT
         sp.MaSanPham,
         sp.TenSanPham,
         sp.Anh,
         sp.Gia,
         COALESCE(sp.TonKho, 0) AS TonKho,
         sp.TrangThai,
         lsp.TenLoaiSanPham,
         nsx.TenNhaSanXuat
       FROM sanpham sp
       LEFT JOIN loaisanpham lsp ON sp.MaLoaiSanPham = lsp.MaLoaiSanPham
       LEFT JOIN nhasanxuat nsx ON sp.MaNhaSanXuat = nsx.MaNhaSanXuat
       ORDER BY sp.TonKho ASC, sp.MaSanPham DESC`
    );

    const data = rows.map((item) => {
      const tonKho = Number(item.TonKho) || 0;
      let trangThaiTonKho = 'Hết hàng';
      if (tonKho >= 5) {
        trangThaiTonKho = 'Còn hàng';
      } else if (tonKho > 0) {
        trangThaiTonKho = 'Sắp hết';
      }

      return {
        MaSanPham: item.MaSanPham,
        TenSanPham: item.TenSanPham,
        Anh: item.Anh || null,
        Gia: Number(item.Gia) || 0,
        TonKho: tonKho,
        TrangThai: item.TrangThai || null,
        TenLoaiSanPham: item.TenLoaiSanPham || null,
        TenNhaSanXuat: item.TenNhaSanXuat || null,
        TrangThaiTonKho: trangThaiTonKho
      };
    });

    return res.status(200).json({
      success: true,
      message: 'Lấy danh sách tồn kho thành công',
      data
    });
  } catch (error) {
    next(error);
  }
};

const VALID_HISTORY_TYPES = ['NhapKho', 'XuatBan', 'CapNhatThuCong', 'HuyDon'];

/**
 * Chuẩn hóa và kiểm tra tham số ngày YYYY-MM-DD phục vụ lọc khoảng thời gian
 */
const parseDateFilter = (rawValue) => {
  if (rawValue === undefined || rawValue === null) {
    return { provided: false, valid: true, value: null };
  }
  const trimmed = String(rawValue).trim();
  if (!trimmed) {
    return { provided: false, valid: true, value: null };
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) {
    return { provided: true, valid: false, value: null };
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dateObj = new Date(year, month - 1, day);
  if (
    dateObj.getFullYear() !== year ||
    dateObj.getMonth() !== month - 1 ||
    dateObj.getDate() !== day
  ) {
    return { provided: true, valid: false, value: null };
  }

  return { provided: true, valid: true, value: trimmed };
};

/**
 * 1b. GET /api/v1/admin/inventory/history (và dùng chung cho GET /api/v1/warehouse/inventory/history)
 * Trả về lịch sử biến động nhập / xuất / điều chỉnh kho chi tiết theo từng biến thể SKU,
 * hỗ trợ lọc theo loại biến động (type), từ khóa tìm kiếm (search/keyword/q) và khoảng ngày (fromDate, toDate).
 */
const getInventoryHistory = async (req, res, next) => {
  try {
    const query = req.query || {};
    const rawType = String(query.type ?? query.loaiBienDong ?? 'ALL').trim();
    const rawSearch = String(query.search ?? query.keyword ?? query.q ?? '').trim();

    const fromDateParsed = parseDateFilter(query.fromDate);
    if (fromDateParsed.provided && !fromDateParsed.valid) {
      return res.status(400).json({
        success: false,
        message: 'Ngày bắt đầu (fromDate) không hợp lệ, định dạng chuẩn YYYY-MM-DD'
      });
    }

    const toDateParsed = parseDateFilter(query.toDate);
    if (toDateParsed.provided && !toDateParsed.valid) {
      return res.status(400).json({
        success: false,
        message: 'Ngày kết thúc (toDate) không hợp lệ, định dạng chuẩn YYYY-MM-DD'
      });
    }

    if (fromDateParsed.value && toDateParsed.value && fromDateParsed.value > toDateParsed.value) {
      return res.status(400).json({
        success: false,
        message: 'Ngày bắt đầu (fromDate) không được lớn hơn ngày kết thúc (toDate)'
      });
    }

    const parsedLimit = Number(query.limit);
    const limit =
      Number.isFinite(parsedLimit) && parsedLimit > 0
        ? Math.min(Math.floor(parsedLimit), 500)
        : 200;

    const whereClauses = [];
    const params = [];

    if (rawType && rawType.toUpperCase() !== 'ALL') {
      const matchedType = VALID_HISTORY_TYPES.find(
        (t) => t.toLowerCase() === rawType.toLowerCase()
      );
      if (matchedType) {
        whereClauses.push('l.LoaiBienDong = ?');
        params.push(matchedType);
      }
    }

    if (rawSearch) {
      const escapedSearch = rawSearch.replace(/[\\%_]/g, '\\$&');
      const kw = `%${escapedSearch}%`;
      whereClauses.push(
        `(sp.TenSanPham LIKE ?
          OR bt.MaSKU LIKE ?
          OR bt.MauSac LIKE ?
          OR bt.DungLuong LIKE ?
          OR l.GhiChu LIKE ?
          OR CAST(l.MaThamChieu AS CHAR) LIKE ?
          OR CAST(l.MaSanPham AS CHAR) LIKE ?
          OR CAST(l.MaBienThe AS CHAR) LIKE ?)`
      );
      params.push(kw, kw, kw, kw, kw, kw, kw, kw);
    }

    if (fromDateParsed.value) {
      whereClauses.push('l.NgayThucHien >= ?');
      params.push(`${fromDateParsed.value} 00:00:00`);
    }

    if (toDateParsed.value) {
      whereClauses.push('l.NgayThucHien <= ?');
      params.push(`${toDateParsed.value} 23:59:59`);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
    params.push(limit);

    const [rows] = await pool.query(
      `SELECT
         l.MaLichSuTon,
         l.MaSanPham,
         l.MaBienThe,
         bt.MaSKU,
         bt.MauSac,
         bt.DungLuong,
         bt.AnhBienThe,
         sp.TenSanPham,
         sp.Anh,
         l.LoaiBienDong,
         l.SoLuongThayDoi,
         l.TonThucTeSauDoi,
         l.MaThamChieu,
         l.NgayThucHien,
         l.GhiChu
       FROM lichsutonkho l
       LEFT JOIN sanpham_bienthe bt ON l.MaBienThe = bt.MaBienThe
       LEFT JOIN sanpham sp ON l.MaSanPham = sp.MaSanPham
       ${whereSql}
       ORDER BY l.NgayThucHien DESC, l.MaLichSuTon DESC
       LIMIT ?`,
      params
    );

    const data = rows.map((row) => {
      const anhBienThe =
        row.AnhBienThe !== undefined &&
        row.AnhBienThe !== null &&
        String(row.AnhBienThe).trim() !== ''
          ? String(row.AnhBienThe).trim()
          : row.Anh || null;

      return {
        MaLichSuTon: row.MaLichSuTon,
        MaSanPham: row.MaSanPham,
        MaBienThe:
          row.MaBienThe !== null && row.MaBienThe !== undefined
            ? Number(row.MaBienThe)
            : null,
        MaSKU: row.MaSKU || null,
        MauSac: row.MauSac || null,
        DungLuong: row.DungLuong || null,
        TenSanPham: row.TenSanPham || `Sản phẩm #${row.MaSanPham}`,
        Anh: anhBienThe,
        AnhBienThe: anhBienThe,
        LoaiBienDong: row.LoaiBienDong,
        SoLuongThayDoi: Number(row.SoLuongThayDoi) || 0,
        TonThucTeSauDoi: Number(row.TonThucTeSauDoi) || 0,
        MaThamChieu: row.MaThamChieu ?? null,
        NgayThucHien: row.NgayThucHien,
        GhiChu: row.GhiChu || ''
      };
    });

    return res.status(200).json({
      success: true,
      message: 'Lấy lịch sử nhập/xuất tồn kho thành công',
      data
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 2. POST /api/v1/admin/inventory/import
 * Tạo phiếu nhập kho mới:
 * - Thêm 1 dòng vào phieunhapkho (MaNhaSanXuat, MaNguoiDung = admin_id, TongTienNhap, GhiChu).
 * - Thêm các dòng vào chitietphieunhap (MaPhieuNhap, MaSanPham, SoLuongNhap, DonGiaNhap).
 * - Cộng dồn SoLuongNhap vào cột TonKho của bảng sanpham.
 * - Ghi nhật ký biến động kho vào bảng lichsutonkho với LoaiBienDong = 'NhapKho'.
 */
const createImportReceipt = async (req, res, next) => {
  let connection;
  try {
    const { MaNhaSanXuat, GhiChu } = req.body;
    const admin_id = req.user ? (req.user.MaNguoiDung || req.user.id) : null;

    if (!admin_id) {
      return res.status(401).json({
        success: false,
        message: 'Không tìm thấy thông tin Admin thực hiện'
      });
    }

    const details = req.body.ChiTietPhieuNhap || req.body.chiTietPhieuNhap || req.body.items || req.body.chiTiet;

    if (!Array.isArray(details) || details.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Danh sách chi tiết phiếu nhập kho không được để trống'
      });
    }

    // Validate SoLuongNhap > 0 và DonGiaNhap > 0
    for (let i = 0; i < details.length; i++) {
      const item = details[i];
      const maSanPham = Number(item.MaSanPham);
      const soLuongNhap = Number(item.SoLuongNhap);
      const donGiaNhap = Number(item.DonGiaNhap);

      if (!maSanPham || isNaN(maSanPham)) {
        return res.status(400).json({
          success: false,
          message: `Sản phẩm ở vị trí ${i + 1} không có Mã sản phẩm hợp lệ`
        });
      }

      if (isNaN(soLuongNhap) || soLuongNhap <= 0) {
        return res.status(400).json({
          success: false,
          message: `Số lượng nhập phải lớn hơn 0 (sản phẩm mã ${maSanPham})`
        });
      }

      if (isNaN(donGiaNhap) || donGiaNhap < 100000) {
        return res.status(400).json({
          success: false,
          message: `Đơn giá nhập tối thiểu là 100.000đ (sản phẩm mã ${maSanPham})`
        });
      }
    }

    // Tính tổng tiền nhập
    let tongTienNhap = 0;
    for (const item of details) {
      tongTienNhap += Number(item.SoLuongNhap) * Number(item.DonGiaNhap);
    }

    // Bắt đầu Transaction MySQL
    connection = await pool.getConnection();
    await connection.beginTransaction();

    // 1. Thêm 1 dòng vào phieunhapkho (MaNhaSanXuat, MaNguoiDung = admin_id, TongTienNhap, GhiChu, TrangThai = 'DaDuyet')
    const [phieuResult] = await connection.query(
      `INSERT INTO phieunhapkho (MaNhaSanXuat, MaNguoiDung, TongTienNhap, GhiChu, TrangThai, MaNguoiDung_Admin, NgayDuyet)
       VALUES (?, ?, ?, ?, 'DaDuyet', ?, NOW())`,
      [
        MaNhaSanXuat ? Number(MaNhaSanXuat) : null,
        admin_id,
        tongTienNhap,
        GhiChu || null,
        admin_id
      ]
    );

    const maPhieuNhap = phieuResult.insertId;

    // Lần lượt xử lý từng chi tiết phiếu nhập
    for (const item of details) {
      const maSanPham = Number(item.MaSanPham);
      const soLuongNhap = Number(item.SoLuongNhap);
      const donGiaNhap = Number(item.DonGiaNhap);

      // Kiểm tra sản phẩm có tồn tại và khóa dòng dữ liệu (FOR UPDATE)
      const [spRows] = await connection.query(
        `SELECT MaSanPham, TenSanPham, Gia, TonKho, TrangThai FROM sanpham WHERE MaSanPham = ? FOR UPDATE`,
        [maSanPham]
      );

      if (spRows.length === 0) {
        throw new Error(`Sản phẩm có mã ${maSanPham} không tồn tại`);
      }

      const product = spRows[0];
      const productPrice = Number(product.Gia);

      if (donGiaNhap >= productPrice) {
        throw new Error(
          `Đơn giá nhập (${donGiaNhap.toLocaleString('vi-VN')}đ) phải nhỏ hơn giá bán niêm yết (${productPrice.toLocaleString('vi-VN')}đ) của sản phẩm "${product.TenSanPham}"`
        );
      }

      const currentTonKho = Number(spRows[0].TonKho) || 0;
      const newTonKho = currentTonKho + soLuongNhap;

      // 2. Thêm các dòng vào chitietphieunhap (MaPhieuNhap, MaSanPham, SoLuongNhap, DonGiaNhap)
      await connection.query(
        `INSERT INTO chitietphieunhap (MaPhieuNhap, MaSanPham, SoLuongNhap, DonGiaNhap)
         VALUES (?, ?, ?, ?)`,
        [maPhieuNhap, maSanPham, soLuongNhap, donGiaNhap]
      );

      // 3. Cộng dồn SoLuongNhap vào cột TonKho của bảng sanpham và tự động mở bán nếu tồn kho > 0
      await connection.query(
        `UPDATE sanpham
         SET TonKho = ?,
             TrangThai = IF(TrangThai IN ('HetHang', 'NgungBan') AND ? > 0, 'DangBan', TrangThai)
         WHERE MaSanPham = ?`,
        [newTonKho, newTonKho, maSanPham]
      );

      // 4. Ghi nhật ký biến động kho vào bảng lichsutonkho với LoaiBienDong = 'NhapKho'
      await connection.query(
        `INSERT INTO lichsutonkho (MaSanPham, LoaiBienDong, SoLuongThayDoi, TonThucTeSauDoi, MaThamChieu, GhiChu)
         VALUES (?, 'NhapKho', ?, ?, ?, ?)`,
        [
          maSanPham,
          soLuongNhap,
          newTonKho,
          maPhieuNhap,
          `Nhập kho theo phiếu nhập #${maPhieuNhap}`
        ]
      );
    }

    // Commit Transaction
    await connection.commit();

    return res.status(201).json({
      success: true,
      message: 'Tạo phiếu nhập kho thành công',
      data: {
        MaPhieuNhap: maPhieuNhap,
        MaNhaSanXuat: MaNhaSanXuat ? Number(MaNhaSanXuat) : null,
        MaNguoiDung: admin_id,
        TongTienNhap: tongTienNhap,
        GhiChu: GhiChu || null
      }
    });
  } catch (error) {
    if (connection) await connection.rollback();
    if (error.message && error.message.includes('không tồn tại')) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }
    next(error);
  } finally {
    if (connection) connection.release();
  }
};

module.exports = {
  getStockList,
  getInventoryHistory,
  createImportReceipt
};
