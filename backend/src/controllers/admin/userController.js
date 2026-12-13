const bcrypt = require('bcryptjs');
const { pool } = require('../../../config/db');

const SUPPLIER_ROLE_ID = 4;

/**
 * Helper kiểm tra & chuẩn hóa MaNhaCungCap theo vai trò:
 * - Nếu MaVaiTro = 4 (Supplier): bắt buộc có MaNhaCungCap hợp lệ và tồn tại trong bảng nhacungcap
 * - Nếu MaVaiTro != 4: tự động đặt MaNhaCungCap = NULL
 */
const resolveSupplierAssignment = async (roleId, rawSupplierId, fallbackSupplierId = null) => {
  if (Number(roleId) !== SUPPLIER_ROLE_ID) {
    return { maNhaCungCap: null, tenNhaCungCap: null };
  }

  const candidate = rawSupplierId !== undefined ? rawSupplierId : fallbackSupplierId;

  if (candidate === undefined || candidate === null || String(candidate).trim() === '') {
    return {
      errorStatus: 400,
      errorMessage: 'Vui lòng chọn nhà cung cấp (MaNhaCungCap) cho tài khoản vai trò Nhà cung cấp'
    };
  }

  const parsedSupplierId = Number(candidate);
  if (!Number.isInteger(parsedSupplierId) || parsedSupplierId <= 0) {
    return {
      errorStatus: 400,
      errorMessage: 'Mã nhà cung cấp (MaNhaCungCap) không hợp lệ'
    };
  }

  const [supplierRows] = await pool.query(
    `SELECT MaNhaCungCap, TenNhaCungCap FROM nhacungcap WHERE MaNhaCungCap = ? LIMIT 1`,
    [parsedSupplierId]
  );

  if (supplierRows.length === 0) {
    return {
      errorStatus: 400,
      errorMessage: 'Nhà cung cấp không tồn tại trong hệ thống'
    };
  }

  return {
    maNhaCungCap: parsedSupplierId,
    tenNhaCungCap: supplierRows[0].TenNhaCungCap || null
  };
};

/**
 * 1. GET /api/v1/admin/users
 * Lấy danh sách toàn bộ người dùng (STT, MaNguoiDung, TaiKhoan, Email, MaVaiTro, TenVaiTro, MaNhaCungCap, TenNhaCungCap)
 */
const getAllUsers = async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT 
         n.MaNguoiDung,
         n.TaiKhoan,
         n.Email,
         n.SoDienThoai,
         n.MaVaiTro,
         v.TenVaiTro,
         n.MaNhaCungCap,
         ncc.TenNhaCungCap
       FROM nguoidung n
       JOIN vaitro v ON n.MaVaiTro = v.MaVaiTro
       LEFT JOIN nhacungcap ncc ON n.MaNhaCungCap = ncc.MaNhaCungCap
       ORDER BY n.MaNguoiDung DESC`
    );

    const users = rows.map((item, index) => ({
      STT: index + 1,
      MaNguoiDung: item.MaNguoiDung,
      HoTen: item.TaiKhoan,
      TaiKhoan: item.TaiKhoan,
      Email: item.Email,
      SoDienThoai: item.SoDienThoai || null,
      MaVaiTro: item.MaVaiTro,
      TenVaiTro: item.TenVaiTro,
      MaNhaCungCap: item.MaNhaCungCap || null,
      TenNhaCungCap: item.TenNhaCungCap || null
    }));

    return res.status(200).json({
      success: true,
      message: 'Lấy danh sách người dùng thành công',
      data: users
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/v1/admin/users
 * Admin tạo mới tài khoản người dùng (nhận HoTen/TaiKhoan, Email, MatKhau, SoDienThoai, MaVaiTro, MaNhaCungCap, TrangThai = 1)
 * - Validate trùng Email, băm mật khẩu bằng bcrypt
 * - Nếu MaVaiTro == 4 (Nhà cung cấp): bắt buộc có MaNhaCungCap hợp lệ từ bảng nhacungcap
 */
const createUser = async (req, res, next) => {
  try {
    const {
      HoTen,
      hoTen,
      TaiKhoan,
      taiKhoan,
      Email,
      email,
      MatKhau,
      matKhau,
      MaVaiTro,
      maVaiTro,
      MaNhaCungCap,
      maNhaCungCap,
      SoDienThoai,
      soDienThoai,
      TrangThai,
      trangThai,
      DiaChi,
      GioiTinh,
      NgaySinh
    } = req.body || {};

    const rawName = HoTen ?? hoTen ?? TaiKhoan ?? taiKhoan ?? '';
    const newTaiKhoan = String(rawName).trim();
    const newEmail = String(Email ?? email ?? '').trim().toLowerCase();
    const rawPassword = String(MatKhau ?? matKhau ?? '');
    const rawPhone = SoDienThoai !== undefined ? SoDienThoai : soDienThoai;
    const cleanPhone = rawPhone !== undefined && rawPhone !== null && String(rawPhone).trim() !== ''
      ? String(rawPhone).trim()
      : null;
    const rawRole = MaVaiTro !== undefined ? MaVaiTro : maVaiTro;
    const newMaVaiTro = rawRole !== undefined && rawRole !== null && String(rawRole).trim() !== ''
      ? Number(rawRole)
      : 2;
    const rawStatus = TrangThai !== undefined ? TrangThai : trangThai;
    const parsedTrangThai = rawStatus === undefined || rawStatus === null || String(rawStatus).trim() === ''
      ? 1
      : Number(rawStatus) === 0
        ? 0
        : 1;

    if (!newTaiKhoan) {
      return res.status(400).json({
        success: false,
        message: 'Họ tên / Tên tài khoản không được để trống'
      });
    }

    if (newTaiKhoan.length < 2) {
      return res.status(400).json({
        success: false,
        message: 'Họ tên / Tên tài khoản phải có ít nhất 2 ký tự'
      });
    }

    if (newTaiKhoan.length > 50) {
      return res.status(400).json({
        success: false,
        message: 'Họ tên / Tên tài khoản không được vượt quá 50 ký tự'
      });
    }

    if (!newEmail) {
      return res.status(400).json({
        success: false,
        message: 'Email không được để trống'
      });
    }

    const emailRegex = /^\S+@\S+\.\S+$/;
    if (!emailRegex.test(newEmail)) {
      return res.status(400).json({
        success: false,
        message: 'Email không đúng định dạng'
      });
    }

    if (!rawPassword || rawPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Mật khẩu phải có ít nhất 6 ký tự'
      });
    }

    if (cleanPhone && !/^(0|\+84)[0-9]{9,10}$/.test(cleanPhone)) {
      return res.status(400).json({
        success: false,
        message: 'Số điện thoại không đúng định dạng Việt Nam (gồm 10–11 số, bắt đầu bằng 0 hoặc +84)'
      });
    }

    if (!Number.isInteger(newMaVaiTro) || newMaVaiTro <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Mã vai trò không hợp lệ'
      });
    }

    const [duplicates] = await pool.query(
      `SELECT MaNguoiDung, Email FROM nguoidung WHERE LOWER(Email) = LOWER(?) LIMIT 1`,
      [newEmail]
    );

    if (duplicates.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Email này đã được sử dụng bởi người dùng khác'
      });
    }

    const [roleRows] = await pool.query(
      `SELECT MaVaiTro, TenVaiTro FROM vaitro WHERE MaVaiTro = ?`,
      [newMaVaiTro]
    );

    if (roleRows.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Mã vai trò không tồn tại trong hệ thống'
      });
    }

    const rawSupplierId = MaNhaCungCap !== undefined ? MaNhaCungCap : maNhaCungCap;
    const supplierCheck = await resolveSupplierAssignment(newMaVaiTro, rawSupplierId, null);
    if (supplierCheck.errorStatus) {
      return res.status(supplierCheck.errorStatus).json({
        success: false,
        message: supplierCheck.errorMessage
      });
    }

    const hashedPassword = await bcrypt.hash(rawPassword, 10);

    const [insertResult] = await pool.query(
      `INSERT INTO nguoidung (
         TaiKhoan,
         Email,
         MatKhau,
         MaVaiTro,
         MaNhaCungCap,
         SoDienThoai,
         DiaChi,
         GioiTinh,
         NgaySinh
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        newTaiKhoan,
        newEmail,
        hashedPassword,
        newMaVaiTro,
        supplierCheck.maNhaCungCap,
        cleanPhone,
        DiaChi || null,
        GioiTinh || null,
        NgaySinh || null
      ]
    );

    return res.status(201).json({
      success: true,
      message: 'Tạo tài khoản người dùng thành công',
      data: {
        MaNguoiDung: insertResult.insertId,
        HoTen: newTaiKhoan,
        TaiKhoan: newTaiKhoan,
        Email: newEmail,
        SoDienThoai: cleanPhone,
        MaVaiTro: newMaVaiTro,
        TenVaiTro: roleRows[0]?.TenVaiTro || '',
        MaNhaCungCap: supplierCheck.maNhaCungCap,
        TenNhaCungCap: supplierCheck.tenNhaCungCap,
        TrangThai: parsedTrangThai
      }
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY' || error.errno === 1062) {
      return res.status(400).json({
        success: false,
        message: 'Email này đã được sử dụng bởi người dùng khác'
      });
    }
    next(error);
  }
};

/**
 * GET /api/v1/admin/users/:id (Bổ trợ lấy chi tiết người dùng)
 */
const getUserById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = Number(id);

    if (isNaN(userId)) {
      return res.status(400).json({
        success: false,
        message: 'Mã người dùng không hợp lệ'
      });
    }

    const [rows] = await pool.query(
      `SELECT 
         n.MaNguoiDung,
         n.TaiKhoan,
         n.Email,
         n.AnhDaiDien,
         n.GioiTinh,
         n.NgaySinh,
         n.SoDienThoai,
         n.DiaChi,
         n.MaVaiTro,
         v.TenVaiTro,
         n.MaNhaCungCap,
         ncc.TenNhaCungCap
       FROM nguoidung n
       JOIN vaitro v ON n.MaVaiTro = v.MaVaiTro
       LEFT JOIN nhacungcap ncc ON n.MaNhaCungCap = ncc.MaNhaCungCap
       WHERE n.MaNguoiDung = ?`,
      [userId]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy người dùng'
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Lấy chi tiết người dùng thành công',
      data: rows[0]
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 2. PUT /api/v1/admin/users/:id
 * Sửa thông tin email, tài khoản/họ tên, phân quyền MaVaiTro
 */
const updateUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = Number(id);

    if (isNaN(userId)) {
      return res.status(400).json({
        success: false,
        message: 'Mã người dùng không hợp lệ'
      });
    }

    // Kiểm tra người dùng có tồn tại không
    const [existing] = await pool.query(
      `SELECT * FROM nguoidung WHERE MaNguoiDung = ?`,
      [userId]
    );

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Người dùng không tồn tại'
      });
    }

    const currentUser = existing[0];
    const {
      TaiKhoan,
      Email,
      MaVaiTro,
      MaNhaCungCap,
      maNhaCungCap,
      SoDienThoai,
      DiaChi,
      GioiTinh,
      NgaySinh
    } = req.body;

    const newTaiKhoan = TaiKhoan !== undefined ? String(TaiKhoan).trim() : currentUser.TaiKhoan;
    const newEmail = Email !== undefined ? String(Email).trim() : currentUser.Email;
    const newMaVaiTro = MaVaiTro !== undefined ? Number(MaVaiTro) : currentUser.MaVaiTro;

    if (!newTaiKhoan) {
      return res.status(400).json({
        success: false,
        message: 'Tài khoản không được để trống'
      });
    }

    if (!newEmail) {
      return res.status(400).json({
        success: false,
        message: 'Email không được để trống'
      });
    }

    // Email format validation
    const emailRegex = /^\S+@\S+\.\S+$/;
    if (!emailRegex.test(newEmail)) {
      return res.status(400).json({
        success: false,
        message: 'Email không đúng định dạng'
      });
    }

    if (isNaN(newMaVaiTro)) {
      return res.status(400).json({
        success: false,
        message: 'Mã vai trò không hợp lệ'
      });
    }

    // Ngăn Admin tự hạ quyền chính mình
    if (
      req.user &&
      Number(req.user.MaNguoiDung) === userId &&
      Number(currentUser.MaVaiTro) === 1 &&
      newMaVaiTro !== 1
    ) {
      return res.status(400).json({
        success: false,
        message: 'Không thể tự hạ quyền tài khoản Admin đang đăng nhập'
      });
    }

    // Kiểm tra trùng lặp TaiKhoan hoặc Email với người dùng khác
    const [duplicates] = await pool.query(
      `SELECT MaNguoiDung, TaiKhoan, Email 
       FROM nguoidung 
       WHERE (TaiKhoan = ? OR Email = ?) AND MaNguoiDung != ?`,
      [newTaiKhoan, newEmail, userId]
    );

    if (duplicates.length > 0) {
      const dup = duplicates[0];
      if (dup.TaiKhoan.toLowerCase() === newTaiKhoan.toLowerCase()) {
        return res.status(400).json({
          success: false,
          message: 'Tên tài khoản này đã được sử dụng bởi người dùng khác'
        });
      }
      if (dup.Email.toLowerCase() === newEmail.toLowerCase()) {
        return res.status(400).json({
          success: false,
          message: 'Email này đã được sử dụng bởi người dùng khác'
        });
      }
    }

    // Kiểm tra MaVaiTro có tồn tại trong bảng vaitro không
    const [roleRows] = await pool.query(
      `SELECT MaVaiTro FROM vaitro WHERE MaVaiTro = ?`,
      [newMaVaiTro]
    );

    if (roleRows.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Mã vai trò không tồn tại trong hệ thống'
      });
    }

    // Kiểm tra & chuẩn hóa MaNhaCungCap theo vai trò (MaVaiTro = 4 bắt buộc có, vai trò khác tự động NULL)
    const rawSupplierId = MaNhaCungCap !== undefined ? MaNhaCungCap : maNhaCungCap;
    const supplierCheck = await resolveSupplierAssignment(
      newMaVaiTro,
      rawSupplierId,
      currentUser.MaNhaCungCap
    );
    if (supplierCheck.errorStatus) {
      return res.status(supplierCheck.errorStatus).json({
        success: false,
        message: supplierCheck.errorMessage
      });
    }

    // Tiến hành cập nhật
    await pool.query(
      `UPDATE nguoidung SET
         TaiKhoan = ?,
         Email = ?,
         MaVaiTro = ?,
         MaNhaCungCap = ?,
         SoDienThoai = ?,
         DiaChi = ?,
         GioiTinh = ?,
         NgaySinh = ?
       WHERE MaNguoiDung = ?`,
      [
        newTaiKhoan,
        newEmail,
        newMaVaiTro,
        supplierCheck.maNhaCungCap,
        SoDienThoai !== undefined ? SoDienThoai : currentUser.SoDienThoai,
        DiaChi !== undefined ? DiaChi : currentUser.DiaChi,
        GioiTinh !== undefined ? GioiTinh : currentUser.GioiTinh,
        NgaySinh !== undefined ? NgaySinh : currentUser.NgaySinh,
        userId
      ]
    );

    // Lấy tên vai trò mới
    const [vaitroInfo] = await pool.query(
      `SELECT TenVaiTro FROM vaitro WHERE MaVaiTro = ?`,
      [newMaVaiTro]
    );

    return res.status(200).json({
      success: true,
      message: 'Cập nhật thông tin người dùng thành công',
      data: {
        MaNguoiDung: userId,
        TaiKhoan: newTaiKhoan,
        Email: newEmail,
        MaVaiTro: newMaVaiTro,
        TenVaiTro: vaitroInfo[0]?.TenVaiTro || '',
        MaNhaCungCap: supplierCheck.maNhaCungCap,
        TenNhaCungCap: supplierCheck.tenNhaCungCap
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 3. PUT /api/v1/admin/users/:id/role
 * Phân quyền vai trò người dùng (ví dụ: { maVaiTro: 3 } để gán Nhân viên Kho)
 * Ngăn Admin tự hạ quyền chính mình.
 */
const updateUserRole = async (req, res, next) => {
  try {
    const { id } = req.params;
    const targetUserId = Number(id);

    if (!id || !Number.isInteger(targetUserId) || targetUserId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Mã người dùng không hợp lệ'
      });
    }

    const rawRole = req.body?.maVaiTro !== undefined ? req.body.maVaiTro : req.body?.MaVaiTro;

    if (rawRole === undefined || rawRole === null || String(rawRole).trim() === '') {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng cung cấp mã vai trò (maVaiTro)'
      });
    }

    const newMaVaiTro = Number(rawRole);
    if (!Number.isInteger(newMaVaiTro) || newMaVaiTro <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Mã vai trò không hợp lệ'
      });
    }

    // Kiểm tra ngăn Admin tự hạ quyền chính mình
    if (req.user && Number(req.user.MaNguoiDung) === targetUserId && newMaVaiTro !== 1) {
      return res.status(400).json({
        success: false,
        message: 'Không thể tự hạ quyền tài khoản Admin đang đăng nhập'
      });
    }

    // Kiểm tra người dùng có tồn tại không
    const [existingUsers] = await pool.query(
      `SELECT MaNguoiDung, TaiKhoan, Email, MaVaiTro, MaNhaCungCap FROM nguoidung WHERE MaNguoiDung = ?`,
      [targetUserId]
    );

    if (existingUsers.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Người dùng không tồn tại'
      });
    }

    // Kiểm tra MaVaiTro có tồn tại trong bảng vaitro không
    const [roleRows] = await pool.query(
      `SELECT MaVaiTro, TenVaiTro FROM vaitro WHERE MaVaiTro = ?`,
      [newMaVaiTro]
    );

    if (roleRows.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Mã vai trò không tồn tại trong hệ thống'
      });
    }

    const targetUser = existingUsers[0];
    const rawSupplierId =
      req.body?.MaNhaCungCap !== undefined ? req.body.MaNhaCungCap : req.body?.maNhaCungCap;
    const supplierCheck = await resolveSupplierAssignment(
      newMaVaiTro,
      rawSupplierId,
      targetUser.MaNhaCungCap
    );
    if (supplierCheck.errorStatus) {
      return res.status(supplierCheck.errorStatus).json({
        success: false,
        message: supplierCheck.errorMessage
      });
    }

    // Thực hiện UPDATE MaVaiTro và MaNhaCungCap trong bảng nguoidung
    await pool.query(
      `UPDATE nguoidung SET MaVaiTro = ?, MaNhaCungCap = ? WHERE MaNguoiDung = ?`,
      [newMaVaiTro, supplierCheck.maNhaCungCap, targetUserId]
    );

    const roleInfo = roleRows[0];

    return res.status(200).json({
      success: true,
      message: 'Cập nhật phân quyền người dùng thành công',
      data: {
        MaNguoiDung: targetUser.MaNguoiDung,
        TaiKhoan: targetUser.TaiKhoan,
        Email: targetUser.Email,
        MaVaiTro: newMaVaiTro,
        TenVaiTro: roleInfo.TenVaiTro,
        MaNhaCungCap: supplierCheck.maNhaCungCap,
        TenNhaCungCap: supplierCheck.tenNhaCungCap
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 4. DELETE /api/v1/admin/users/:id
 * Hard Delete tài khoản khỏi CSDL. Bắt lỗi không cho phép Admin tự xóa chính mình.
 */
const deleteUser = async (req, res, next) => {
  try {
    const { id } = req.params;
    const targetUserId = Number(id);

    if (isNaN(targetUserId)) {
      return res.status(400).json({
        success: false,
        message: 'Mã người dùng không hợp lệ'
      });
    }

    // Bắt lỗi không cho phép Admin tự xóa chính mình
    if (req.user && Number(req.user.MaNguoiDung) === targetUserId) {
      return res.status(400).json({
        success: false,
        message: 'Không thể tự xóa tài khoản Admin đang đăng nhập'
      });
    }

    // Kiểm tra người dùng có tồn tại không
    const [existing] = await pool.query(
      `SELECT MaNguoiDung FROM nguoidung WHERE MaNguoiDung = ?`,
      [targetUserId]
    );

    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Người dùng không tồn tại'
      });
    }

    await pool.query(`DELETE FROM nguoidung WHERE MaNguoiDung = ?`, [targetUserId]);

    return res.status(200).json({
      success: true,
      message: 'Xóa tài khoản người dùng thành công'
    });
  } catch (error) {
    // Bắt lỗi ràng buộc khóa ngoại (ví dụ: người dùng đã có đơn hàng/phiếu nhập/giao dịch)
    if (
      error.code === 'ER_ROW_IS_REFERENCED_2' ||
      error.errno === 1451 ||
      (error.message && error.message.includes('foreign key constraint'))
    ) {
      return res.status(400).json({
        success: false,
        message: 'Không thể xóa người dùng này do đã có dữ liệu giao dịch liên kết trong hệ thống'
      });
    }
    next(error);
  }
};

module.exports = {
  getAllUsers,
  getUserById,
  createUser,
  updateUser,
  updateUserRole,
  deleteUser
};
