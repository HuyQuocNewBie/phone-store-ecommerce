const { pool } = require('../../../config/db');

// Helper regex validation
const PHONE_REGEX = /^0\d{9}$/;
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
 * Truy vấn danh sách Nhà cung cấp phân phối theo danh sách MaNhaSanXuat
 * từ bảng trung gian `nhacungcap_nhasanxuat` JOIN `nhacungcap`.
 */
const fetchSuppliersByManufacturerIds = async (manufacturerIds) => {
  const map = new Map();
  if (!Array.isArray(manufacturerIds) || manufacturerIds.length === 0) {
    return map;
  }

  const [rows] = await pool.query(
    `SELECT
       nn.MaNhaSanXuat,
       nn.MaNhaCungCap,
       ncc.TenNhaCungCap,
       ncc.TrangThai
     FROM nhacungcap_nhasanxuat nn
     INNER JOIN nhacungcap ncc ON nn.MaNhaCungCap = ncc.MaNhaCungCap
     WHERE nn.MaNhaSanXuat IN (?)
     ORDER BY ncc.TrangThai DESC, ncc.TenNhaCungCap ASC, nn.MaNhaCungCap ASC`,
    [manufacturerIds]
  );

  for (const row of rows) {
    const nsxId = Number(row.MaNhaSanXuat);
    if (!map.has(nsxId)) {
      map.set(nsxId, []);
    }
    map.get(nsxId).push({
      MaNhaCungCap: Number(row.MaNhaCungCap),
      TenNhaCungCap: row.TenNhaCungCap,
      TrangThai: Number(row.TrangThai) === 1 ? 1 : 0
    });
  }

  return map;
};

/**
 * Đồng bộ danh sách Nhà cung cấp phân phối (MaNhaCungCap) cho một Nhà sản xuất
 * trong bảng trung gian `nhacungcap_nhasanxuat` (chạy trong transaction).
 */
const syncManufacturerSuppliers = async (conn, manufacturerId, supplierIds) => {
  await conn.query('DELETE FROM nhacungcap_nhasanxuat WHERE MaNhaSanXuat = ?', [manufacturerId]);

  if (!Array.isArray(supplierIds) || supplierIds.length === 0) {
    return;
  }

  const [validRows] = await conn.query(
    'SELECT MaNhaCungCap FROM nhacungcap WHERE MaNhaCungCap IN (?)',
    [supplierIds]
  );

  if (validRows.length === 0) {
    return;
  }

  const values = validRows.map((row) => [Number(row.MaNhaCungCap), manufacturerId]);
  await conn.query(
    'INSERT IGNORE INTO nhacungcap_nhasanxuat (MaNhaCungCap, MaNhaSanXuat) VALUES ?',
    [values]
  );
};

/**
 * 1. GET /api/v1/admin/manufacturers
 * Lấy danh sách nhà sản xuất kèm danh sách nhà cung cấp phân phối
 */
const getAllManufacturers = async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT MaNhaSanXuat, TenNhaSanXuat, DiaChi, SoDienThoai, Email
       FROM nhasanxuat
       ORDER BY MaNhaSanXuat DESC`
    );

    const manufacturerIds = rows.map((r) => Number(r.MaNhaSanXuat));
    const suppliersMap = await fetchSuppliersByManufacturerIds(manufacturerIds);

    const manufacturers = rows.map((item, index) => {
      const id = Number(item.MaNhaSanXuat);
      const suppliers = suppliersMap.get(id) || [];
      return {
        STT: index + 1,
        MaNhaSanXuat: id,
        TenNhaSanXuat: item.TenNhaSanXuat,
        DiaChi: item.DiaChi,
        SoDienThoai: item.SoDienThoai,
        Email: item.Email,
        supplierIds: suppliers.map((s) => s.MaNhaCungCap),
        NhaCungCapPhanPhoi: suppliers
      };
    });

    return res.status(200).json({
      success: true,
      message: 'Lấy danh sách nhà sản xuất thành công',
      data: manufacturers
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 2. GET /api/v1/admin/manufacturers/:id
 * Lấy chi tiết nhà sản xuất theo ID kèm danh sách nhà cung cấp phân phối
 */
const getManufacturerById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const manufacturerId = Number(id);

    if (!Number.isInteger(manufacturerId) || manufacturerId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Mã nhà sản xuất không hợp lệ'
      });
    }

    const [rows] = await pool.query(
      `SELECT MaNhaSanXuat, TenNhaSanXuat, DiaChi, SoDienThoai, Email
       FROM nhasanxuat
       WHERE MaNhaSanXuat = ?`,
      [manufacturerId]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy nhà sản xuất'
      });
    }

    const suppliersMap = await fetchSuppliersByManufacturerIds([manufacturerId]);
    const suppliers = suppliersMap.get(manufacturerId) || [];

    return res.status(200).json({
      success: true,
      message: 'Lấy chi tiết nhà sản xuất thành công',
      data: {
        ...rows[0],
        MaNhaSanXuat: manufacturerId,
        supplierIds: suppliers.map((s) => s.MaNhaCungCap),
        NhaCungCapPhanPhoi: suppliers
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 3. POST /api/v1/admin/manufacturers
 * Thêm mới nhà sản xuất và gán nhanh danh sách nhà cung cấp phân phối (`supplierIds`)
 */
const createManufacturer = async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const { TenNhaSanXuat, DiaChi, SoDienThoai, Email, supplierIds } = req.body || {};

    if (!TenNhaSanXuat || !String(TenNhaSanXuat).trim()) {
      return res.status(400).json({
        success: false,
        message: 'Tên nhà sản xuất không được để trống'
      });
    }

    if (!DiaChi || !String(DiaChi).trim()) {
      return res.status(400).json({
        success: false,
        message: 'Địa chỉ nhà sản xuất không được để trống'
      });
    }

    if (!SoDienThoai || !String(SoDienThoai).trim()) {
      return res.status(400).json({
        success: false,
        message: 'Số điện thoại nhà sản xuất không được để trống'
      });
    }

    const phoneStr = String(SoDienThoai).trim();
    if (!PHONE_REGEX.test(phoneStr)) {
      return res.status(400).json({
        success: false,
        message: 'Số điện thoại nhà sản xuất không hợp lệ (phải đủ 10 chữ số và bắt đầu bằng số 0)'
      });
    }

    if (!Email || !String(Email).trim()) {
      return res.status(400).json({
        success: false,
        message: 'Email nhà sản xuất không được để trống'
      });
    }

    const emailStr = String(Email).trim();
    if (!EMAIL_REGEX.test(emailStr)) {
      return res.status(400).json({
        success: false,
        message: 'Email nhà sản xuất không đúng định dạng'
      });
    }

    const nameStr = String(TenNhaSanXuat).trim();
    const addressStr = String(DiaChi).trim();

    // Kiểm tra tên NSX trùng lặp
    const [existing] = await conn.query(
      `SELECT MaNhaSanXuat FROM nhasanxuat WHERE LOWER(TenNhaSanXuat) = LOWER(?)`,
      [nameStr]
    );

    if (existing.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Tên nhà sản xuất này đã tồn tại'
      });
    }

    const parsedSupplierIds = normalizeIdList(supplierIds);

    await conn.beginTransaction();

    const [result] = await conn.query(
      `INSERT INTO nhasanxuat (TenNhaSanXuat, DiaChi, SoDienThoai, Email) VALUES (?, ?, ?, ?)`,
      [nameStr, addressStr, phoneStr, emailStr]
    );

    const newManufacturerId = result.insertId;
    if (parsedSupplierIds.length > 0) {
      await syncManufacturerSuppliers(conn, newManufacturerId, parsedSupplierIds);
    }

    await conn.commit();

    const suppliersMap = await fetchSuppliersByManufacturerIds([newManufacturerId]);
    const linkedSuppliers = suppliersMap.get(newManufacturerId) || [];

    return res.status(201).json({
      success: true,
      message: 'Thêm nhà sản xuất thành công',
      data: {
        MaNhaSanXuat: newManufacturerId,
        TenNhaSanXuat: nameStr,
        DiaChi: addressStr,
        SoDienThoai: phoneStr,
        Email: emailStr,
        supplierIds: linkedSuppliers.map((s) => s.MaNhaCungCap),
        NhaCungCapPhanPhoi: linkedSuppliers
      }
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
 * 4. PUT /api/v1/admin/manufacturers/:id
 * Cập nhật thông tin nhà sản xuất và đồng bộ danh sách nhà cung cấp phân phối (`supplierIds`)
 */
const updateManufacturer = async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const { id } = req.params;
    const manufacturerId = Number(id);

    if (!Number.isInteger(manufacturerId) || manufacturerId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Mã nhà sản xuất không hợp lệ'
      });
    }

    const [existing] = await conn.query(
      `SELECT * FROM nhasanxuat WHERE MaNhaSanXuat = ?`,
      [manufacturerId]
    );

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Nhà sản xuất không tồn tại'
      });
    }

    const currentData = existing[0];
    const { TenNhaSanXuat, DiaChi, SoDienThoai, Email, supplierIds } = req.body || {};

    const newTen = TenNhaSanXuat !== undefined ? String(TenNhaSanXuat).trim() : currentData.TenNhaSanXuat;
    const newDiaChi = DiaChi !== undefined ? String(DiaChi).trim() : currentData.DiaChi;
    const newPhone = SoDienThoai !== undefined ? String(SoDienThoai).trim() : currentData.SoDienThoai;
    const newEmail = Email !== undefined ? String(Email).trim() : currentData.Email;

    if (!newTen) {
      return res.status(400).json({
        success: false,
        message: 'Tên nhà sản xuất không được để trống'
      });
    }

    if (!newDiaChi) {
      return res.status(400).json({
        success: false,
        message: 'Địa chỉ nhà sản xuất không được để trống'
      });
    }

    if (!newPhone || !PHONE_REGEX.test(newPhone)) {
      return res.status(400).json({
        success: false,
        message: 'Số điện thoại nhà sản xuất không hợp lệ (phải đủ 10 chữ số và bắt đầu bằng số 0)'
      });
    }

    if (!newEmail || !EMAIL_REGEX.test(newEmail)) {
      return res.status(400).json({
        success: false,
        message: 'Email nhà sản xuất không đúng định dạng'
      });
    }

    // Kiểm tra trùng lặp tên với NSX khác
    const [duplicates] = await conn.query(
      `SELECT MaNhaSanXuat FROM nhasanxuat WHERE LOWER(TenNhaSanXuat) = LOWER(?) AND MaNhaSanXuat != ?`,
      [newTen, manufacturerId]
    );

    if (duplicates.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Tên nhà sản xuất này trùng với một nhà sản xuất khác'
      });
    }

    const shouldSyncSuppliers = supplierIds !== undefined;
    const parsedSupplierIds = shouldSyncSuppliers ? normalizeIdList(supplierIds) : [];

    await conn.beginTransaction();

    await conn.query(
      `UPDATE nhasanxuat SET
         TenNhaSanXuat = ?,
         DiaChi = ?,
         SoDienThoai = ?,
         Email = ?
       WHERE MaNhaSanXuat = ?`,
      [newTen, newDiaChi, newPhone, newEmail, manufacturerId]
    );

    if (shouldSyncSuppliers) {
      await syncManufacturerSuppliers(conn, manufacturerId, parsedSupplierIds);
    }

    await conn.commit();

    const suppliersMap = await fetchSuppliersByManufacturerIds([manufacturerId]);
    const linkedSuppliers = suppliersMap.get(manufacturerId) || [];

    return res.status(200).json({
      success: true,
      message: 'Cập nhật nhà sản xuất thành công',
      data: {
        MaNhaSanXuat: manufacturerId,
        TenNhaSanXuat: newTen,
        DiaChi: newDiaChi,
        SoDienThoai: newPhone,
        Email: newEmail,
        supplierIds: linkedSuppliers.map((s) => s.MaNhaCungCap),
        NhaCungCapPhanPhoi: linkedSuppliers
      }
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
 * 5. DELETE /api/v1/admin/manufacturers/:id
 * Xóa nhà sản xuất. Bắt lỗi FK 1451 nếu có sản phẩm liên kết
 */
const deleteManufacturer = async (req, res, next) => {
  try {
    const { id } = req.params;
    const manufacturerId = Number(id);

    if (!Number.isInteger(manufacturerId) || manufacturerId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Mã nhà sản xuất không hợp lệ'
      });
    }

    const [existing] = await pool.query(
      `SELECT MaNhaSanXuat FROM nhasanxuat WHERE MaNhaSanXuat = ?`,
      [manufacturerId]
    );

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Nhà sản xuất không tồn tại'
      });
    }

    await pool.query(`DELETE FROM nhasanxuat WHERE MaNhaSanXuat = ?`, [manufacturerId]);

    return res.status(200).json({
      success: true,
      message: 'Xóa nhà sản xuất thành công'
    });
  } catch (error) {
    // Bắt lỗi ràng buộc khóa ngoại MySQL 1451 (ER_ROW_IS_REFERENCED_2)
    if (
      error.code === 'ER_ROW_IS_REFERENCED_2' ||
      error.errno === 1451 ||
      (error.message && error.message.includes('foreign key constraint'))
    ) {
      return res.status(400).json({
        success: false,
        message: 'Không thể xóa nhà sản xuất này do đã có sản phẩm liên kết'
      });
    }
    next(error);
  }
};

module.exports = {
  getAllManufacturers,
  getManufacturerById,
  createManufacturer,
  updateManufacturer,
  deleteManufacturer
};
