const { pool } = require('../../../config/db');

/**
 * Truy vấn danh sách Nhà cung cấp trực tiếp từ bảng `nhacungcap`,
 * đính kèm danh sách hãng phân phối (`nhacungcap_nhasanxuat` JOIN `nhasanxuat`)
 * và thông tin tài khoản NCC liên kết (`nguoidung` với MaVaiTro = 4).
 */
const fetchSuppliersFromDb = async ({
  statusFilter = 'all',
  includeAccounts = false,
  search = '',
  maNhaSanXuat = null,
  maNhaCungCap = null
} = {}) => {
  const conditions = [];
  const params = [];

  if (statusFilter === 'active') {
    conditions.push('ncc.TrangThai = 1');
  } else if (statusFilter === 'inactive') {
    conditions.push('ncc.TrangThai = 0');
  }

  if (Number.isInteger(maNhaCungCap) && maNhaCungCap > 0) {
    conditions.push('ncc.MaNhaCungCap = ?');
    params.push(maNhaCungCap);
  }

  if (Number.isInteger(maNhaSanXuat) && maNhaSanXuat > 0) {
    conditions.push(
      `EXISTS (
         SELECT 1
         FROM nhacungcap_nhasanxuat nn
         WHERE nn.MaNhaCungCap = ncc.MaNhaCungCap
           AND nn.MaNhaSanXuat = ?
       )`
    );
    params.push(maNhaSanXuat);
  }

  const trimmedSearch = String(search || '').trim();
  if (trimmedSearch) {
    const kw = `%${trimmedSearch}%`;
    conditions.push(
      '(ncc.TenNhaCungCap LIKE ? OR ncc.MaSoThue LIKE ? OR ncc.SoDienThoai LIKE ? OR ncc.Email LIKE ? OR ncc.DiaChi LIKE ? OR ncc.NguoiLienHe LIKE ?)'
    );
    params.push(kw, kw, kw, kw, kw, kw);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const [supplierRows] = await pool.query(
    `SELECT
       ncc.MaNhaCungCap,
       ncc.TenNhaCungCap,
       ncc.MaSoThue,
       ncc.NguoiLienHe,
       ncc.SoDienThoai,
       ncc.Email,
       ncc.DiaChi,
       ncc.TrangThai,
       ncc.NgayTao
     FROM nhacungcap ncc
     ${whereSql}
     ORDER BY ncc.TrangThai DESC, ncc.TenNhaCungCap ASC, ncc.MaNhaCungCap ASC`,
    params
  );

  if (supplierRows.length === 0) {
    return [];
  }

  const supplierIds = supplierRows.map((row) => Number(row.MaNhaCungCap));

  const accountQueryPromise = includeAccounts
    ? pool.query(
        `SELECT MaNguoiDung, TaiKhoan, Email, SoDienThoai, MaNhaCungCap
         FROM nguoidung
         WHERE MaVaiTro = 4 AND MaNhaCungCap IN (?)
         ORDER BY MaNguoiDung ASC`,
        [supplierIds]
      )
    : pool.query(
        `SELECT MaNhaCungCap, COUNT(*) AS cnt
         FROM nguoidung
         WHERE MaVaiTro = 4 AND MaNhaCungCap IN (?)
         GROUP BY MaNhaCungCap`,
        [supplierIds]
      );

  const [[brandRows], [accountRows]] = await Promise.all([
    pool.query(
      `SELECT
         nn.MaNhaCungCap,
         nn.MaNhaSanXuat,
         nsx.TenNhaSanXuat
       FROM nhacungcap_nhasanxuat nn
       INNER JOIN nhasanxuat nsx ON nn.MaNhaSanXuat = nsx.MaNhaSanXuat
       WHERE nn.MaNhaCungCap IN (?)
       ORDER BY nsx.TenNhaSanXuat ASC, nn.MaNhaSanXuat ASC`,
      [supplierIds]
    ),
    accountQueryPromise
  ]);

  const brandsBySupplier = new Map();
  for (const b of brandRows) {
    const supId = Number(b.MaNhaCungCap);
    if (!brandsBySupplier.has(supId)) {
      brandsBySupplier.set(supId, []);
    }
    brandsBySupplier.get(supId).push({
      MaNhaSanXuat: Number(b.MaNhaSanXuat),
      TenNhaSanXuat: b.TenNhaSanXuat
    });
  }

  const accountsBySupplier = new Map();
  const accountCountBySupplier = new Map();

  for (const row of accountRows) {
    const supId = Number(row.MaNhaCungCap);
    if (includeAccounts) {
      if (!accountsBySupplier.has(supId)) {
        accountsBySupplier.set(supId, []);
      }
      accountsBySupplier.get(supId).push({
        MaNguoiDung: Number(row.MaNguoiDung),
        TaiKhoan: row.TaiKhoan,
        Email: row.Email,
        SoDienThoai: row.SoDienThoai || null
      });
    } else {
      accountCountBySupplier.set(supId, Number(row.cnt) || 0);
    }
  }

  return supplierRows.map((s) => {
    const id = Number(s.MaNhaCungCap);
    const brands = brandsBySupplier.get(id) || [];
    const base = {
      MaNhaCungCap: id,
      TenNhaCungCap: s.TenNhaCungCap,
      MaSoThue: s.MaSoThue || null,
      NguoiLienHe: s.NguoiLienHe || null,
      SoDienThoai: s.SoDienThoai || '',
      Email: s.Email || '',
      DiaChi: s.DiaChi || '',
      TrangThai: Number(s.TrangThai) === 1 ? 1 : 0,
      NgayTao: s.NgayTao || null,
      brandIds: brands.map((b) => b.MaNhaSanXuat),
      NhaSanXuatPhanPhoi: brands
    };

    if (includeAccounts) {
      const accounts = accountsBySupplier.get(id) || [];
      return {
        ...base,
        SoTaiKhoanNCC: accounts.length,
        TaiKhoanNCC: accounts
      };
    }

    return {
      ...base,
      SoTaiKhoanNCC: accountCountBySupplier.get(id) || 0
    };
  });
};

/**
 * Parse tham số lọc trạng thái từ query string.
 */
const resolveStatusFilter = (query = {}) => {
  const raw = String(
    query.status ?? query.trangThai ?? (query.activeOnly === 'true' ? '1' : '')
  )
    .trim()
    .toLowerCase();

  if (['1', 'true', 'active'].includes(raw)) return 'active';
  if (['0', 'false', 'inactive'].includes(raw)) return 'inactive';
  return 'all';
};

/**
 * 1. GET /api/v1/suppliers/active (và /api/v1/admin/suppliers/active)
 * Lấy danh sách Nhà cung cấp đang hợp tác (TrangThai = 1) trực tiếp từ bảng `nhacungcap`
 */
const getActiveSuppliers = async (req, res, next) => {
  try {
    const rawNsx = Number(req.query?.maNhaSanXuat ?? req.query?.brandId);
    const maNhaSanXuat = Number.isInteger(rawNsx) && rawNsx > 0 ? rawNsx : null;
    const search = String(req.query?.search || '').trim();

    const data = await fetchSuppliersFromDb({
      statusFilter: 'active',
      includeAccounts: false,
      search,
      maNhaSanXuat
    });

    return res.status(200).json({
      success: true,
      message: 'Lấy danh sách nhà cung cấp đang hợp tác thành công',
      data
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 2. GET /api/v1/admin/suppliers
 * Lấy danh sách Nhà cung cấp trực tiếp từ bảng `nhacungcap` (hỗ trợ lọc status, search, maNhaSanXuat)
 */
const getAllSuppliers = async (req, res, next) => {
  try {
    const statusFilter = resolveStatusFilter(req.query);
    const rawNsx = Number(req.query?.maNhaSanXuat ?? req.query?.brandId);
    const maNhaSanXuat = Number.isInteger(rawNsx) && rawNsx > 0 ? rawNsx : null;
    const search = String(req.query?.search || '').trim();

    const data = await fetchSuppliersFromDb({
      statusFilter,
      includeAccounts: true,
      search,
      maNhaSanXuat
    });

    return res.status(200).json({
      success: true,
      message: 'Lấy danh sách nhà cung cấp thành công',
      data
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 3. GET /api/v1/admin/suppliers/:id
 * Lấy chi tiết một Nhà cung cấp theo MaNhaCungCap từ bảng `nhacungcap`
 */
const getSupplierById = async (req, res, next) => {
  try {
    const supplierId = Number(req.params.id);
    if (!Number.isInteger(supplierId) || supplierId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Mã nhà cung cấp không hợp lệ'
      });
    }

    const rows = await fetchSuppliersFromDb({
      statusFilter: 'all',
      includeAccounts: true,
      maNhaCungCap: supplierId
    });

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy nhà cung cấp'
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Lấy chi tiết nhà cung cấp thành công',
      data: rows[0]
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  fetchSuppliersFromDb,
  getActiveSuppliers,
  getAllSuppliers,
  getSupplierById
};
