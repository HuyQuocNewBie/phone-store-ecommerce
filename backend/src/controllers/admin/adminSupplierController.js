const { pool } = require('../../../config/db');

const SUPPLIER_PHONE_REGEX = /^0\d{9,10}$/;
const EMAIL_REGEX = /^\S+@\S+\.\S+$/;

/**
 * Chuẩn hóa danh sách ID nguyên dương (loại bỏ trùng lặp & giá trị không hợp lệ).
 */
const normalizeIdList = (raw) => {
  if (!Array.isArray(raw)) return [];
  const unique = new Set();
  for (const item of raw) {
    const num = Number(item);
    if (Number.isInteger(num) && num > 0) {
      unique.add(num);
    }
  }
  return Array.from(unique);
};

/**
 * Đồng bộ danh sách hãng phân phối (MaNhaSanXuat) cho một Nhà cung cấp
 * trong bảng trung gian `nhacungcap_nhasanxuat` (chạy trong transaction).
 */
const syncSupplierManufacturers = async (conn, supplierId, manufacturerIds) => {
  await conn.query('DELETE FROM nhacungcap_nhasanxuat WHERE MaNhaCungCap = ?', [supplierId]);

  if (!Array.isArray(manufacturerIds) || manufacturerIds.length === 0) {
    return;
  }

  const [validRows] = await conn.query(
    'SELECT MaNhaSanXuat FROM nhasanxuat WHERE MaNhaSanXuat IN (?)',
    [manufacturerIds]
  );

  if (validRows.length === 0) {
    return;
  }

  const values = validRows.map((row) => [supplierId, Number(row.MaNhaSanXuat)]);
  await conn.query(
    'INSERT IGNORE INTO nhacungcap_nhasanxuat (MaNhaCungCap, MaNhaSanXuat) VALUES ?',
    [values]
  );
};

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
      manufacturerIds: brands.map((b) => b.MaNhaSanXuat),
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

/**
 * 4. POST /api/v1/admin/suppliers
 * Thêm mới Nhà cung cấp và đồng bộ danh sách thương hiệu phân phối vào `nhacungcap_nhasanxuat`
 */
const createSupplier = async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const {
      TenNhaCungCap,
      MaSoThue,
      NguoiLienHe,
      SoDienThoai,
      Email,
      DiaChi,
      TrangThai,
      manufacturerIds,
      brandIds
    } = req.body || {};

    const nameStr = String(TenNhaCungCap || '').trim();
    const taxStr = MaSoThue !== undefined && MaSoThue !== null && String(MaSoThue).trim() !== ''
      ? String(MaSoThue).trim()
      : null;
    const contactStr = NguoiLienHe !== undefined && NguoiLienHe !== null && String(NguoiLienHe).trim() !== ''
      ? String(NguoiLienHe).trim()
      : null;
    const phoneStr = String(SoDienThoai || '').trim();
    const emailStr = String(Email || '').trim();
    const addressStr = String(DiaChi || '').trim();
    const statusVal =
      TrangThai === undefined || TrangThai === null
        ? 1
        : Number(TrangThai) === 0 || TrangThai === false || String(TrangThai) === '0'
          ? 0
          : 1;

    if (!nameStr) {
      return res.status(400).json({ success: false, message: 'Tên nhà cung cấp không được để trống' });
    }
    if (!phoneStr) {
      return res.status(400).json({ success: false, message: 'Số điện thoại không được để trống' });
    }
    if (!SUPPLIER_PHONE_REGEX.test(phoneStr)) {
      return res.status(400).json({
        success: false,
        message: 'Số điện thoại không hợp lệ (gồm 10–11 chữ số, bắt đầu bằng số 0)'
      });
    }
    if (!emailStr) {
      return res.status(400).json({ success: false, message: 'Email không được để trống' });
    }
    if (!EMAIL_REGEX.test(emailStr)) {
      return res.status(400).json({ success: false, message: 'Email không đúng định dạng' });
    }
    if (!addressStr) {
      return res.status(400).json({ success: false, message: 'Địa chỉ không được để trống' });
    }

    const [existing] = await conn.query(
      'SELECT MaNhaCungCap FROM nhacungcap WHERE LOWER(TenNhaCungCap) = LOWER(?)',
      [nameStr]
    );
    if (existing.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Tên nhà cung cấp này đã tồn tại'
      });
    }

    const parsedManufacturerIds = normalizeIdList(
      manufacturerIds !== undefined ? manufacturerIds : brandIds
    );

    await conn.beginTransaction();

    const [insertResult] = await conn.query(
      `INSERT INTO nhacungcap
         (TenNhaCungCap, MaSoThue, NguoiLienHe, SoDienThoai, Email, DiaChi, TrangThai)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [nameStr, taxStr, contactStr, phoneStr, emailStr, addressStr, statusVal]
    );

    const newSupplierId = insertResult.insertId;
    await syncSupplierManufacturers(conn, newSupplierId, parsedManufacturerIds);

    await conn.commit();

    const createdRows = await fetchSuppliersFromDb({
      statusFilter: 'all',
      includeAccounts: true,
      maNhaCungCap: newSupplierId
    });

    return res.status(201).json({
      success: true,
      message: 'Thêm nhà cung cấp thành công',
      data: createdRows[0] || { MaNhaCungCap: newSupplierId }
    });
  } catch (error) {
    try {
      await conn.rollback();
    } catch (_) {
      // ignore rollback error
    }
    next(error);
  } finally {
    conn.release();
  }
};

/**
 * 5. PUT /api/v1/admin/suppliers/:id
 * Cập nhật thông tin Nhà cung cấp và đồng bộ `manufacturerIds` vào `nhacungcap_nhasanxuat`
 */
const updateSupplier = async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const supplierId = Number(req.params.id);
    if (!Number.isInteger(supplierId) || supplierId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Mã nhà cung cấp không hợp lệ'
      });
    }

    const [existingRows] = await conn.query(
      'SELECT * FROM nhacungcap WHERE MaNhaCungCap = ?',
      [supplierId]
    );
    if (existingRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Nhà cung cấp không tồn tại'
      });
    }

    const current = existingRows[0];
    const {
      TenNhaCungCap,
      MaSoThue,
      NguoiLienHe,
      SoDienThoai,
      Email,
      DiaChi,
      TrangThai,
      manufacturerIds,
      brandIds
    } = req.body || {};

    const newName =
      TenNhaCungCap !== undefined ? String(TenNhaCungCap).trim() : current.TenNhaCungCap;
    const newTax =
      MaSoThue !== undefined
        ? (MaSoThue !== null && String(MaSoThue).trim() !== '' ? String(MaSoThue).trim() : null)
        : current.MaSoThue;
    const newContact =
      NguoiLienHe !== undefined
        ? (NguoiLienHe !== null && String(NguoiLienHe).trim() !== '' ? String(NguoiLienHe).trim() : null)
        : current.NguoiLienHe;
    const newPhone =
      SoDienThoai !== undefined ? String(SoDienThoai).trim() : current.SoDienThoai;
    const newEmail =
      Email !== undefined ? String(Email).trim() : current.Email;
    const newAddress =
      DiaChi !== undefined ? String(DiaChi).trim() : current.DiaChi;
    const newStatus =
      TrangThai !== undefined && TrangThai !== null
        ? (Number(TrangThai) === 0 || TrangThai === false || String(TrangThai) === '0' ? 0 : 1)
        : Number(current.TrangThai) === 1 ? 1 : 0;

    if (!newName) {
      return res.status(400).json({ success: false, message: 'Tên nhà cung cấp không được để trống' });
    }
    if (!newPhone || !SUPPLIER_PHONE_REGEX.test(newPhone)) {
      return res.status(400).json({
        success: false,
        message: 'Số điện thoại không hợp lệ (gồm 10–11 chữ số, bắt đầu bằng số 0)'
      });
    }
    if (!newEmail || !EMAIL_REGEX.test(newEmail)) {
      return res.status(400).json({ success: false, message: 'Email không đúng định dạng' });
    }
    if (!newAddress) {
      return res.status(400).json({ success: false, message: 'Địa chỉ không được để trống' });
    }

    const [duplicates] = await conn.query(
      'SELECT MaNhaCungCap FROM nhacungcap WHERE LOWER(TenNhaCungCap) = LOWER(?) AND MaNhaCungCap != ?',
      [newName, supplierId]
    );
    if (duplicates.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Tên nhà cung cấp này trùng với một nhà cung cấp khác'
      });
    }

    const shouldSyncManufacturers =
      manufacturerIds !== undefined || brandIds !== undefined;
    const parsedManufacturerIds = shouldSyncManufacturers
      ? normalizeIdList(manufacturerIds !== undefined ? manufacturerIds : brandIds)
      : [];

    await conn.beginTransaction();

    await conn.query(
      `UPDATE nhacungcap SET
         TenNhaCungCap = ?,
         MaSoThue = ?,
         NguoiLienHe = ?,
         SoDienThoai = ?,
         Email = ?,
         DiaChi = ?,
         TrangThai = ?
       WHERE MaNhaCungCap = ?`,
      [newName, newTax, newContact, newPhone, newEmail, newAddress, newStatus, supplierId]
    );

    if (shouldSyncManufacturers) {
      await syncSupplierManufacturers(conn, supplierId, parsedManufacturerIds);
    }

    await conn.commit();

    const updatedRows = await fetchSuppliersFromDb({
      statusFilter: 'all',
      includeAccounts: true,
      maNhaCungCap: supplierId
    });

    return res.status(200).json({
      success: true,
      message: 'Cập nhật nhà cung cấp thành công',
      data: updatedRows[0] || { MaNhaCungCap: supplierId }
    });
  } catch (error) {
    try {
      await conn.rollback();
    } catch (_) {
      // ignore rollback error
    }
    next(error);
  } finally {
    conn.release();
  }
};

/**
 * 6. DELETE /api/v1/admin/suppliers/:id
 * Xóa Nhà cung cấp (bắt lỗi khóa ngoại 1451 nếu đã có PO hoặc tài khoản liên kết)
 */
const deleteSupplier = async (req, res, next) => {
  try {
    const supplierId = Number(req.params.id);
    if (!Number.isInteger(supplierId) || supplierId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Mã nhà cung cấp không hợp lệ'
      });
    }

    const [existing] = await pool.query(
      'SELECT MaNhaCungCap FROM nhacungcap WHERE MaNhaCungCap = ?',
      [supplierId]
    );
    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Nhà cung cấp không tồn tại'
      });
    }

    await pool.query('DELETE FROM nhacungcap WHERE MaNhaCungCap = ?', [supplierId]);

    return res.status(200).json({
      success: true,
      message: 'Xóa nhà cung cấp thành công'
    });
  } catch (error) {
    if (
      error.code === 'ER_ROW_IS_REFERENCED_2' ||
      error.errno === 1451 ||
      (error.message && error.message.includes('foreign key constraint'))
    ) {
      return res.status(400).json({
        success: false,
        message: 'Không thể xóa nhà cung cấp này do đã phát sinh đơn đặt hàng hoặc tài khoản liên kết. Hãy chuyển sang trạng thái Ngừng hợp tác.'
      });
    }
    next(error);
  }
};

module.exports = {
  fetchSuppliersFromDb,
  getActiveSuppliers,
  getAllSuppliers,
  getSupplierById,
  createSupplier,
  updateSupplier,
  deleteSupplier
};
