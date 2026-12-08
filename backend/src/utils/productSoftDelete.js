const { pool } = require('../../config/db');

/**
 * Tiện ích Xóa mềm (Soft Delete) sản phẩm & biến thể SKU.
 *
 * - Cột `IsDeleted` (TINYINT(1), mặc định 0) được thêm vào `sanpham` và `sanpham_bienthe`.
 * - Sản phẩm/biến thể đã phát sinh giao dịch (đơn hàng khách, đơn đặt hàng NCC, phiếu nhập kho, ...)
 *   sẽ KHÔNG bị DELETE mà được đánh dấu `IsDeleted = 1` + `TrangThai = 'NgungBan'`
 *   để bảo toàn 100% lịch sử đơn hàng / chứng từ kho.
 */

const SOFT_DELETE_MESSAGE =
  'Sản phẩm đã phát sinh giao dịch nên hệ thống đã chuyển sang trạng thái ngừng kinh doanh & ẩn khỏi danh sách để bảo toàn lịch sử đơn hàng';

const SOFT_DELETE_TABLES = ['sanpham', 'sanpham_bienthe'];

let ensureSchemaPromise = null;

/**
 * Đảm bảo cột `IsDeleted` tồn tại trên `sanpham` và `sanpham_bienthe` (tự migrate 1 lần / tiến trình).
 */
const ensureSoftDeleteSchema = () => {
  if (!ensureSchemaPromise) {
    ensureSchemaPromise = (async () => {
      const [rows] = await pool.query(
        `SELECT TABLE_NAME
         FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE()
           AND COLUMN_NAME = 'IsDeleted'
           AND TABLE_NAME IN (?)`,
        [SOFT_DELETE_TABLES]
      );
      const existing = new Set(rows.map((r) => r.TABLE_NAME));

      for (const table of SOFT_DELETE_TABLES) {
        if (existing.has(table)) continue;
        try {
          await pool.query(
            `ALTER TABLE \`${table}\`
               ADD COLUMN \`IsDeleted\` TINYINT(1) NOT NULL DEFAULT 0
                 COMMENT 'Xóa mềm: 1 = đã xóa (ẩn khỏi mọi danh sách, giữ lịch sử giao dịch)',
               ADD KEY \`idx_${table}_isdeleted\` (\`IsDeleted\`)`
          );
        } catch (error) {
          // Bỏ qua nếu tiến trình khác vừa thêm cột cùng lúc
          if (error.code !== 'ER_DUP_FIELDNAME' && error.code !== 'ER_DUP_KEYNAME') {
            throw error;
          }
        }
      }
    })().catch((error) => {
      ensureSchemaPromise = null; // cho phép thử lại ở request sau
      throw error;
    });
  }
  return ensureSchemaPromise;
};

/**
 * Đếm số dòng tham chiếu, coi bảng chưa tồn tại là 0 tham chiếu.
 */
const safeCount = async (conn, sql, params) => {
  try {
    const [[row]] = await conn.query(sql, params);
    return Number(row?.total) || 0;
  } catch (error) {
    if (error.code === 'ER_NO_SUCH_TABLE' || error.code === 'ER_BAD_FIELD_ERROR') return 0;
    throw error;
  }
};

/**
 * Thống kê giao dịch đã phát sinh của 1 sản phẩm (theo MaSanPham hoặc bất kỳ MaBienThe nào của nó).
 */
const getProductTransactionStats = async (conn, productId, variantIds = []) => {
  const ids = variantIds.length > 0 ? variantIds : [-1];

  const [donHang, donDatHangNcc, phieuNhap, dieuChinhKho, lichSuTonKho, doiTra] = await Promise.all([
    safeCount(
      conn,
      `SELECT COUNT(*) AS total FROM chitietdonhang WHERE MaSanPham = ? OR MaBienThe IN (?)`,
      [productId, ids]
    ),
    safeCount(
      conn,
      `SELECT COUNT(*) AS total FROM chitiet_dondathang_ncc WHERE MaBienThe IN (?)`,
      [ids]
    ),
    safeCount(
      conn,
      `SELECT COUNT(*) AS total FROM chitietphieunhap WHERE MaSanPham = ? OR MaBienThe IN (?)`,
      [productId, ids]
    ),
    safeCount(
      conn,
      `SELECT COUNT(*) AS total FROM phieudieuchinhkho WHERE MaSanPham = ? OR MaBienThe IN (?)`,
      [productId, ids]
    ),
    safeCount(
      conn,
      `SELECT COUNT(*) AS total FROM lichsutonkho WHERE MaSanPham = ? OR MaBienThe IN (?)`,
      [productId, ids]
    ),
    safeCount(
      conn,
      `SELECT COUNT(*) AS total FROM phieudoitra WHERE MaSanPham = ? OR MaBienThe IN (?)`,
      [productId, ids]
    )
  ]);

  const stats = { donHang, donDatHangNcc, phieuNhap, dieuChinhKho, lichSuTonKho, doiTra };
  const total = Object.values(stats).reduce((sum, n) => sum + n, 0);
  return { ...stats, total, hasTransactions: total > 0 };
};

/**
 * Thống kê giao dịch đã phát sinh của 1 biến thể SKU.
 */
const getVariantTransactionStats = async (conn, variantId) => {
  const [donHang, donDatHangNcc, phieuNhap, dieuChinhKho, lichSuTonKho, doiTra] = await Promise.all([
    safeCount(conn, `SELECT COUNT(*) AS total FROM chitietdonhang WHERE MaBienThe = ?`, [variantId]),
    safeCount(conn, `SELECT COUNT(*) AS total FROM chitiet_dondathang_ncc WHERE MaBienThe = ?`, [variantId]),
    safeCount(conn, `SELECT COUNT(*) AS total FROM chitietphieunhap WHERE MaBienThe = ?`, [variantId]),
    safeCount(conn, `SELECT COUNT(*) AS total FROM phieudieuchinhkho WHERE MaBienThe = ?`, [variantId]),
    safeCount(conn, `SELECT COUNT(*) AS total FROM lichsutonkho WHERE MaBienThe = ?`, [variantId]),
    safeCount(conn, `SELECT COUNT(*) AS total FROM phieudoitra WHERE MaBienThe = ?`, [variantId])
  ]);

  const stats = { donHang, donDatHangNcc, phieuNhap, dieuChinhKho, lichSuTonKho, doiTra };
  const total = Object.values(stats).reduce((sum, n) => sum + n, 0);
  return { ...stats, total, hasTransactions: total > 0 };
};

module.exports = {
  SOFT_DELETE_MESSAGE,
  ensureSoftDeleteSchema,
  getProductTransactionStats,
  getVariantTransactionStats
};
