const { ORDER_STATUS, normalizeOrderStatus } = require('./orderStatus');

/**
 * Helper dùng chung cho nghiệp vụ tồn kho theo biến thể SKU (`sanpham_bienthe`).
 *
 * - Tồn kho "thật" được quản lý trên từng `MaBienThe`.
 * - Cột `sanpham.TonKho` chỉ là giá trị tổng hợp (SUM các biến thể chưa ngừng bán),
 *   luôn được đồng bộ lại sau mỗi lần biến động kho.
 */

/**
 * Chuẩn hóa chuỗi thuộc tính biến thể để so khớp (không phân biệt hoa thường, khoảng trắng)
 */
const normalizeAttr = (value) => {
  if (value === undefined || value === null) return '';
  return String(value).toLowerCase().replace(/\s+/g, '').trim();
};

/**
 * Tạo nhãn hiển thị biến thể: "iPhone 15 (Đen - 128GB)" hoặc "iPhone 15 [SKU]"
 */
const formatVariantLabel = (tenSanPham, mauSac, dungLuong, maSKU) => {
  const attrs = [mauSac, dungLuong]
    .map((v) => (v !== undefined && v !== null ? String(v).trim() : ''))
    .filter(Boolean)
    .join(' - ');
  const base = tenSanPham || 'Sản phẩm';
  if (attrs) return `${base} (${attrs})`;
  return maSKU ? `${base} [${maSKU}]` : base;
};

/**
 * Lấy toàn bộ biến thể thuộc danh sách MaSanPham (tùy chọn khóa FOR UPDATE trong transaction)
 * @returns {Promise<Map<number, Array<Object>>>} Map MaSanPham -> danh sách biến thể
 */
const loadVariantsByProducts = async (conn, productIds, { forUpdate = false } = {}) => {
  const ids = Array.from(
    new Set((productIds || []).map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))
  );
  const map = new Map();
  if (ids.length === 0) return map;

  const [rows] = await conn.query(
    `SELECT MaBienThe, MaSanPham, MaSKU, MauSac, DungLuong, GiaBan, TonKho, TrangThai
     FROM sanpham_bienthe
     WHERE MaSanPham IN (?)
     ORDER BY MaBienThe ASC
     ${forUpdate ? 'FOR UPDATE' : ''}`,
    [ids]
  );

  rows.forEach((row) => {
    const key = Number(row.MaSanPham);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(row);
  });

  return map;
};

/**
 * Chọn đúng biến thể trong danh sách biến thể của 1 sản phẩm.
 * Thứ tự ưu tiên:
 *   1. `maBienThe` được chỉ định rõ (phải thuộc sản phẩm).
 *   2. Khớp chính xác cả MauSac + DungLuong (bỏ qua thuộc tính không truyền).
 *   3. Sản phẩm chỉ có đúng 1 biến thể (SKU mặc định từ dữ liệu cũ) -> dùng biến thể đó.
 *
 * @returns {{ variant: Object|null, reason?: string }}
 */
const pickVariant = (variants, { maBienThe = null, dungLuong = null, mauSac = null } = {}) => {
  const list = Array.isArray(variants) ? variants : [];

  if (list.length === 0) {
    return { variant: null, reason: 'NO_VARIANT' };
  }

  const explicitId = Number(maBienThe);
  if (Number.isInteger(explicitId) && explicitId > 0) {
    const found = list.find((v) => Number(v.MaBienThe) === explicitId);
    return found ? { variant: found } : { variant: null, reason: 'VARIANT_NOT_IN_PRODUCT' };
  }

  const wantDungLuong = normalizeAttr(dungLuong);
  const wantMauSac = normalizeAttr(mauSac);

  if (wantDungLuong || wantMauSac) {
    const matches = list.filter(
      (v) =>
        (!wantDungLuong || normalizeAttr(v.DungLuong) === wantDungLuong) &&
        (!wantMauSac || normalizeAttr(v.MauSac) === wantMauSac)
    );
    if (matches.length === 1) return { variant: matches[0] };
    if (matches.length > 1) {
      // Còn mơ hồ (chỉ truyền 1 thuộc tính) -> ưu tiên biến thể đang bán còn hàng
      const inStock = matches.find((v) => v.TrangThai !== 'NgungBan' && Number(v.TonKho) > 0);
      return { variant: inStock || matches[0] };
    }
  }

  if (list.length === 1) {
    return { variant: list[0] };
  }

  return { variant: null, reason: 'VARIANT_AMBIGUOUS' };
};

/**
 * Tìm biến thể cho 1 sản phẩm (tự query DB)
 */
const resolveVariant = async (conn, { maSanPham, maBienThe = null, dungLuong = null, mauSac = null, forUpdate = false }) => {
  const map = await loadVariantsByProducts(conn, [maSanPham], { forUpdate });
  return pickVariant(map.get(Number(maSanPham)) || [], { maBienThe, dungLuong, mauSac });
};

/**
 * Thông điệp lỗi thân thiện khi không xác định được biến thể
 */
const variantErrorMessage = (reason, tenSanPham) => {
  const name = tenSanPham ? `"${tenSanPham}"` : 'này';
  switch (reason) {
    case 'NO_VARIANT':
      return `Sản phẩm ${name} chưa được cấu hình biến thể SKU trong kho`;
    case 'VARIANT_NOT_IN_PRODUCT':
      return `Phiên bản (MaBienThe) đã chọn không thuộc sản phẩm ${name}`;
    default:
      return `Vui lòng chọn phiên bản (màu sắc / dung lượng) hợp lệ cho sản phẩm ${name}`;
  }
};

/**
 * Đồng bộ `sanpham.TonKho` = tổng tồn kho các biến thể chưa ngừng bán,
 * đồng thời chuyển trạng thái sản phẩm cha giữa 'DangBan' <-> 'HetHang'.
 */
const syncParentProductStock = async (conn, maSanPham) => {
  const [[sumRow]] = await conn.query(
    `SELECT COALESCE(SUM(TonKho), 0) AS totalTonKho
     FROM sanpham_bienthe
     WHERE MaSanPham = ? AND TrangThai != 'NgungBan'`,
    [maSanPham]
  );

  const [spRows] = await conn.query(
    `SELECT MaSanPham, TrangThai FROM sanpham WHERE MaSanPham = ?`,
    [maSanPham]
  );

  if (spRows.length === 0) return null;

  const totalTonKho = Number(sumRow?.totalTonKho) || 0;
  let nextStatus = spRows[0].TrangThai;
  if (totalTonKho <= 0 && nextStatus === 'DangBan') {
    nextStatus = 'HetHang';
  } else if (totalTonKho > 0 && nextStatus === 'HetHang') {
    nextStatus = 'DangBan';
  }

  await conn.query(
    `UPDATE sanpham SET TonKho = ?, TrangThai = ? WHERE MaSanPham = ?`,
    [totalTonKho, nextStatus, maSanPham]
  );

  return { TonKho: totalTonKho, TrangThai: nextStatus };
};

/**
 * Trừ tồn kho của đúng 1 biến thể (atomic, chống race condition).
 * @returns {Promise<number|null>} Tồn kho biến thể sau khi trừ, hoặc null nếu không đủ hàng
 */
const deductVariantStock = async (conn, maBienThe, soLuong) => {
  const [result] = await conn.query(
    `UPDATE sanpham_bienthe
     SET TonKho = TonKho - ?
     WHERE MaBienThe = ? AND TonKho >= ? AND TrangThai != 'NgungBan'`,
    [soLuong, maBienThe, soLuong]
  );

  if (result.affectedRows === 0) return null;

  const [[row]] = await conn.query(
    `SELECT TonKho FROM sanpham_bienthe WHERE MaBienThe = ?`,
    [maBienThe]
  );
  const newTonKho = Number(row?.TonKho) || 0;

  if (newTonKho <= 0) {
    await conn.query(
      `UPDATE sanpham_bienthe SET TrangThai = 'HetHang' WHERE MaBienThe = ? AND TrangThai = 'DangBan'`,
      [maBienThe]
    );
  }

  return newTonKho;
};

/**
 * Hoàn trả tồn kho cho 1 dòng chi tiết đơn hàng (dùng khi hủy đơn).
 * - Cộng `TonKho` cho đúng `MaBienThe` (fallback: biến thể khớp DungLuong/MauSac hoặc biến thể mặc định).
 * - Đồng bộ `sanpham.TonKho` và ghi log `lichsutonkho` (LoaiBienDong = 'HuyDon').
 */
const restoreOrderItemStock = async (conn, { maSanPham, maBienThe = null, dungLuong = null, mauSac = null, soLuong, maThamChieu, ghiChu }) => {
  const qty = Number(soLuong) || 0;
  if (qty <= 0) return null;

  const { variant } = await resolveVariant(conn, {
    maSanPham,
    maBienThe,
    dungLuong,
    mauSac,
    forUpdate: true
  });

  // Dữ liệu cũ: sản phẩm chưa có biến thể -> hoàn trả trực tiếp trên bảng sanpham
  if (!variant) {
    await conn.query(`UPDATE sanpham SET TonKho = TonKho + ? WHERE MaSanPham = ?`, [qty, maSanPham]);
    const [[sp]] = await conn.query(`SELECT TonKho, TrangThai FROM sanpham WHERE MaSanPham = ?`, [maSanPham]);
    const newTonKho = Number(sp?.TonKho) || 0;
    if (sp && sp.TrangThai === 'HetHang' && newTonKho > 0) {
      await conn.query(`UPDATE sanpham SET TrangThai = 'DangBan' WHERE MaSanPham = ?`, [maSanPham]);
    }
    await conn.query(
      `INSERT INTO lichsutonkho
         (MaSanPham, MaBienThe, LoaiBienDong, SoLuongThayDoi, TonThucTeSauDoi, MaThamChieu, NgayThucHien, GhiChu)
       VALUES (?, NULL, 'HuyDon', ?, ?, ?, NOW(), ?)`,
      [maSanPham, qty, newTonKho, maThamChieu, ghiChu]
    );
    return { MaBienThe: null, TonKho: newTonKho };
  }

  await conn.query(
    `UPDATE sanpham_bienthe
     SET TonKho = TonKho + ?,
         TrangThai = IF(TrangThai = 'HetHang', 'DangBan', TrangThai)
     WHERE MaBienThe = ?`,
    [qty, variant.MaBienThe]
  );

  const [[row]] = await conn.query(`SELECT TonKho FROM sanpham_bienthe WHERE MaBienThe = ?`, [variant.MaBienThe]);
  const newTonKho = Number(row?.TonKho) || 0;

  await syncParentProductStock(conn, maSanPham);

  await conn.query(
    `INSERT INTO lichsutonkho
       (MaSanPham, MaBienThe, LoaiBienDong, SoLuongThayDoi, TonThucTeSauDoi, MaThamChieu, NgayThucHien, GhiChu)
     VALUES (?, ?, 'HuyDon', ?, ?, ?, NOW(), ?)`,
    [maSanPham, variant.MaBienThe, qty, newTonKho, maThamChieu, ghiChu]
  );

  return { MaBienThe: variant.MaBienThe, TonKho: newTonKho };
};

/**
 * Định dạng số tiền VNĐ cho nội dung thông báo
 */
const formatVND = (amount) => `${Number(amount || 0).toLocaleString('vi-VN')}đ`;

/**
 * Kiểm tra (và tự động bổ sung nếu thiếu) cột `MaBienThe` trên bảng `phieudoitra`.
 * Cache kết quả khi cột đã tồn tại để không tốn truy vấn lặp lại.
 */
let returnVariantColReady = false;
const ensureReturnVariantColumn = async (conn) => {
  if (returnVariantColReady) return true;

  const [rows] = await conn.query(
    `SELECT COUNT(*) AS cnt
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'phieudoitra' AND COLUMN_NAME = 'MaBienThe'`
  );

  if (Number(rows[0]?.cnt) > 0) {
    returnVariantColReady = true;
    return true;
  }

  try {
    await conn.query(
      `ALTER TABLE phieudoitra
         ADD COLUMN MaBienThe INT(11) NULL AFTER MaSanPham,
         ADD KEY idx_phieudoitra_bienthe (MaBienThe),
         ADD CONSTRAINT fk_doitra_bienthe FOREIGN KEY (MaBienThe) REFERENCES sanpham_bienthe (MaBienThe) ON DELETE SET NULL ON UPDATE CASCADE`
    );
    returnVariantColReady = true;
    return true;
  } catch (err) {
    // Có thể cột vừa được thêm bởi tiến trình song song
    const [recheck] = await conn.query(
      `SELECT COUNT(*) AS cnt
       FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'phieudoitra' AND COLUMN_NAME = 'MaBienThe'`
    );
    if (Number(recheck[0]?.cnt) > 0) {
      returnVariantColReady = true;
      return true;
    }
    console.warn('[variantStockHelper] Không thể tự động thêm cột phieudoitra.MaBienThe:', err.message);
    return false;
  }
};

/**
 * Đảm bảo bảng `donhang` có đủ các cột phục vụ cổng Shipper:
 * `MaShipper`, `AnhBangChungGiao`, `NgayGiaoThanhCong`.
 */
let orderDeliveryColsReady = false;
const ensureOrderDeliveryColumns = async (conn) => {
  if (orderDeliveryColsReady) return true;

  const [rows] = await conn.query(
    `SELECT COLUMN_NAME
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'donhang'
       AND COLUMN_NAME IN ('MaShipper', 'AnhBangChungGiao', 'NgayGiaoThanhCong')`
  );

  const existing = new Set(rows.map((r) => r.COLUMN_NAME));
  const alters = [];
  if (!existing.has('MaShipper')) {
    alters.push(
      `ADD COLUMN MaShipper INT(11) NULL COMMENT 'Nhân viên giao hàng phụ trách đơn'`,
      `ADD KEY idx_donhang_shipper (MaShipper)`
    );
  }
  if (!existing.has('AnhBangChungGiao')) {
    alters.push(
      `ADD COLUMN AnhBangChungGiao VARCHAR(255) NULL COMMENT 'Ảnh bằng chứng giao hàng do Shipper tải lên'`
    );
  }
  if (!existing.has('NgayGiaoThanhCong')) {
    alters.push(
      `ADD COLUMN NgayGiaoThanhCong DATETIME NULL COMMENT 'Thời điểm giao hàng thành công'`
    );
  }

  if (alters.length === 0) {
    orderDeliveryColsReady = true;
    return true;
  }

  try {
    await conn.query(`ALTER TABLE donhang ${alters.join(', ')}`);
    orderDeliveryColsReady = true;
    return true;
  } catch (err) {
    console.warn('[variantStockHelper] Không thể tự động bổ sung cột giao hàng cho donhang:', err.message);
    return false;
  }
};

/**
 * Đảm bảo bảng `phieudoitra` có đủ các cột & giá trị ENUM phục vụ nghiệp vụ hoàn tiền hủy đơn Online (VNPay/ZaloPay):
 * - LoaiYeuCau: enum('HuyDonOnline')
 * - TrangThaiHoanTien: bao gồm 'ChoDuyetHoanTien'
 * - TenNganHang, SoTaiKhoan, ChuTaiKhoan, SoTienHoan, AnhQRHoanTien, AnhBienLaiHoanTien
 */
let returnRefundColsReady = false;
const ensureReturnRefundColumns = async (conn) => {
  if (returnRefundColsReady) return true;

  const [rows] = await conn.query(
    `SELECT COLUMN_NAME, COLUMN_TYPE
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'phieudoitra'`
  );

  const colMap = new Map(rows.map((r) => [r.COLUMN_NAME, String(r.COLUMN_TYPE || '')]));
  const alters = [];

  if (!colMap.has('LoaiYeuCau')) {
    alters.push(
      `ADD COLUMN LoaiYeuCau ENUM('HuyDonOnline') NOT NULL DEFAULT 'HuyDonOnline' COMMENT 'Phân loại yêu cầu hoàn tiền khi hủy đơn thanh toán online (VNPay/ZaloPay)' AFTER MaNguoiDung_User`
    );
  }
  if (!colMap.has('AnhQRHoanTien')) {
    alters.push(`ADD COLUMN AnhQRHoanTien VARCHAR(255) NULL AFTER HinhAnhProof`);
  }
  if (!colMap.has('TenNganHang')) {
    alters.push(`ADD COLUMN TenNganHang VARCHAR(100) NULL COMMENT 'Tên ngân hàng nhận hoàn tiền' AFTER AnhQRHoanTien`);
  }
  if (!colMap.has('SoTaiKhoan')) {
    alters.push(`ADD COLUMN SoTaiKhoan VARCHAR(50) NULL COMMENT 'Số tài khoản ngân hàng nhận hoàn tiền' AFTER TenNganHang`);
  }
  if (!colMap.has('ChuTaiKhoan')) {
    alters.push(`ADD COLUMN ChuTaiKhoan VARCHAR(100) NULL COMMENT 'Chủ tài khoản nhận hoàn tiền' AFTER SoTaiKhoan`);
  }
  if (!colMap.has('SoTienHoan')) {
    alters.push(`ADD COLUMN SoTienHoan DECIMAL(18,2) NULL COMMENT 'Số tiền hoàn trả cho khách hàng' AFTER ChuTaiKhoan`);
  }
  if (!colMap.has('AnhBienLaiHoanTien')) {
    alters.push(`ADD COLUMN AnhBienLaiHoanTien VARCHAR(255) NULL COMMENT 'Ảnh biên lai chuyển khoản hoàn tiền của Admin' AFTER SoTienHoan`);
  }

  const statusEnumType = colMap.get('TrangThaiHoanTien') || '';
  if (statusEnumType && !statusEnumType.includes('ChoDuyetHoanTien')) {
    alters.push(
      `MODIFY COLUMN TrangThaiHoanTien ENUM('ChoDuyet','ChoDuyetHoanTien','DangHoanTien','DaHoanTien','TuChoi') NOT NULL DEFAULT 'ChoDuyet'`
    );
  }

  if (alters.length === 0) {
    returnRefundColsReady = true;
    return true;
  }

  try {
    await conn.query(`ALTER TABLE phieudoitra ${alters.join(', ')}`);
    returnRefundColsReady = true;
    return true;
  } catch (err) {
    console.warn('[variantStockHelper] Không thể tự động bổ sung cột hoàn tiền cho phieudoitra:', err.message);
    return false;
  }
};

/**
 * Suy ra TrangThaiThanhToan ('DaThanhToan' | 'ChuaThanhToan') nhất quán giữa User, Shipper & Admin.
 */
const resolveOrderPaymentStatus = (phuongThucThanhToan, maTrangThaiThanhToan, trangThaiDonHang) => {
  const methodUpper = String(phuongThucThanhToan || 'COD').toUpperCase().trim();
  const isOnline =
    methodUpper.includes('VNPAY') || methodUpper.includes('VN PAY') || methodUpper.includes('ZALO');
  if (isOnline) {
    return Number(maTrangThaiThanhToan) === 1 ? 'DaThanhToan' : 'ChuaThanhToan';
  }
  return normalizeOrderStatus(trangThaiDonHang) === ORDER_STATUS.DA_GIAO
    ? 'DaThanhToan'
    : 'ChuaThanhToan';
};

/**
 * Đồng bộ trạng thái thanh toán COD thành đã thanh toán (MaTrangThaiThanhToan = 1)
 * trong bảng `thanhtoan` khi đơn hàng được giao thành công (`DaGiao`).
 */
const syncCodOrderPaymentAsPaid = async (conn, { orderId, maNguoiDung = null, tongTien = 0 }) => {
  const [methodRows] = await conn.query(
    `SELECT COALESCE(
       (SELECT pt.TenPhuongThucThanhToan
        FROM thanhtoan tt
        JOIN phuongthucthanhtoan pt ON tt.MaPhuongThucThanhToan = pt.MaPhuongThucThanhToan
        WHERE tt.MaDonHang = ?
        ORDER BY tt.MaThanhToan DESC
        LIMIT 1),
       (SELECT pt.TenPhuongThucThanhToan
        FROM lichsumuahang lsm
        JOIN phuongthucthanhtoan pt ON lsm.MaPhuongThucThanhToan = pt.MaPhuongThucThanhToan
        WHERE lsm.MaDonHang = ?
        ORDER BY lsm.MaLichSuMuaHang DESC
        LIMIT 1),
       'COD'
     ) AS PhuongThucThanhToan`,
    [orderId, orderId]
  );

  const methodUpper = String(methodRows[0]?.PhuongThucThanhToan || 'COD').toUpperCase().trim();
  const isOnline =
    methodUpper.includes('VNPAY') || methodUpper.includes('VN PAY') || methodUpper.includes('ZALO');
  if (isOnline) {
    return false;
  }

  const [existingPayments] = await conn.query(
    `SELECT MaThanhToan FROM thanhtoan WHERE MaDonHang = ? ORDER BY MaThanhToan DESC LIMIT 1`,
    [orderId]
  );

  if (existingPayments.length > 0) {
    await conn.query(
      `UPDATE thanhtoan
       SET MaTrangThaiThanhToan = 1,
           NgayThanhToan = NOW()
       WHERE MaThanhToan = ?`,
      [existingPayments[0].MaThanhToan]
    );
    return true;
  }

  if (maNguoiDung) {
    const [insertRes] = await conn.query(
      `INSERT INTO thanhtoan (MaDonHang, MaNguoiDung, SoTien, NgayThanhToan, MaTrangThaiThanhToan, MaPhuongThucThanhToan)
       VALUES (?, ?, ?, NOW(), 1, 1)`,
      [orderId, maNguoiDung, Number(tongTien || 0)]
    );
    await conn.query(
      `UPDATE lichsumuahang
       SET MaThanhToan = COALESCE(MaThanhToan, ?)
       WHERE MaDonHang = ?`,
      [insertRes.insertId, orderId]
    );
    return true;
  }

  return false;
};

const getAvailableStockSql = (tableAlias = 'sanpham') => `(
  CASE
    WHEN EXISTS (
      SELECT 1
      FROM sanpham_bienthe bt_all
      WHERE bt_all.MaSanPham = ${tableAlias}.MaSanPham
        AND bt_all.IsDeleted = 0
    ) THEN COALESCE(
      (
        SELECT SUM(bt.TonKho)
        FROM sanpham_bienthe bt
        WHERE bt.MaSanPham = ${tableAlias}.MaSanPham
          AND bt.TrangThai = 'DangBan'
          AND bt.IsDeleted = 0
          AND bt.TonKho > 0
      ),
      0
    )
    ELSE COALESCE(${tableAlias}.TonKho, 0)
  END
)`;

module.exports = {
  normalizeAttr,
  formatVariantLabel,
  loadVariantsByProducts,
  pickVariant,
  resolveVariant,
  variantErrorMessage,
  syncParentProductStock,
  deductVariantStock,
  restoreOrderItemStock,
  formatVND,
  ensureReturnVariantColumn,
  ensureOrderDeliveryColumns,
  ensureReturnRefundColumns,
  resolveOrderPaymentStatus,
  syncCodOrderPaymentAsPaid,
  getAvailableStockSql
};
