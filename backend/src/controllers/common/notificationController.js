const { pool } = require('../../../config/db');
const {
  sanitizeNotificationText,
  ensureNotificationTargetColumns
} = require('../../utils/notificationHelper');

/**
 * Helper trích xuất và chuẩn hóa MaVaiTro từ req.user
 */
const resolveUserRole = (req) => {
  const rawRole = req.user?.MaVaiTro;
  const roleId = Number(rawRole);
  if (!Number.isNaN(roleId) && [1, 3, 4, 5].includes(roleId)) {
    return roleId;
  }
  const roleStr = String(rawRole || '').trim().toLowerCase();
  if (roleStr === 'admin') return 1;
  if (['warehouse', 'warehouse staff', 'nhân viên kho', 'nhan vien kho', 'kho'].includes(roleStr)) {
    return 3;
  }
  if (['supplier', 'nhà cung cấp', 'nha cung cap', 'ncc'].includes(roleStr)) {
    return 4;
  }
  if (['shipper', 'giao hàng', 'giao hang'].includes(roleStr)) {
    return 5;
  }
  return null;
};

/**
 * Xác định phạm vi lọc thông báo theo vai trò, userId và MaNhaCungCap (đối với role 4).
 */
const resolveNotificationScope = async (req) => {
  const vaiTroNhan = resolveUserRole(req);
  if (!vaiTroNhan) return null;

  await ensureNotificationTargetColumns();

  const rawUserId = Number(req.user?.MaNguoiDung || req.user?.id);
  const maNguoiDung = Number.isInteger(rawUserId) && rawUserId > 0 ? rawUserId : null;

  let maNhaCungCap = null;
  if (vaiTroNhan === 4) {
    const rawSupplierId = Number(req.user?.MaNhaCungCap);
    if (Number.isInteger(rawSupplierId) && rawSupplierId > 0) {
      maNhaCungCap = rawSupplierId;
    } else if (maNguoiDung) {
      const [rows] = await pool.query(
        `SELECT MaNhaCungCap FROM nguoidung WHERE MaNguoiDung = ? LIMIT 1`,
        [maNguoiDung]
      );
      const dbSupplierId = Number(rows[0]?.MaNhaCungCap);
      if (Number.isInteger(dbSupplierId) && dbSupplierId > 0) {
        maNhaCungCap = dbSupplierId;
      }
    }
  }

  const conditions = ['VaiTroNhan = ?'];
  const params = [vaiTroNhan];

  if (vaiTroNhan === 4) {
    if (maNhaCungCap) {
      conditions.push('(MaNhaCungCap IS NULL OR MaNhaCungCap = ?)');
      params.push(maNhaCungCap);
    } else {
      conditions.push('MaNhaCungCap IS NULL');
    }
  }

  if (maNguoiDung) {
    conditions.push('(MaNguoiDungNhan IS NULL OR MaNguoiDungNhan = ?)');
    params.push(maNguoiDung);
  } else {
    conditions.push('MaNguoiDungNhan IS NULL');
  }

  return {
    vaiTroNhan,
    maNguoiDung,
    maNhaCungCap,
    whereSql: conditions.join(' AND '),
    params
  };
};

/**
 * Helper format bản ghi thông báo (đồng thời làm sạch các mã ID kỹ thuật #? còn sót)
 */
const formatNotification = (row) => ({
  MaThongBao: Number(row.MaThongBao),
  VaiTroNhan: Number(row.VaiTroNhan),
  MaNhaCungCap: row.MaNhaCungCap ? Number(row.MaNhaCungCap) : null,
  MaNguoiDungNhan: row.MaNguoiDungNhan ? Number(row.MaNguoiDungNhan) : null,
  TieuDe: sanitizeNotificationText(row.TieuDe, true),
  NoiDung: row.NoiDung ? sanitizeNotificationText(row.NoiDung, false) : null,
  LoaiThongBao: row.LoaiThongBao,
  LienKet: row.LienKet || null,
  DaDoc: Number(row.DaDoc) === 1 ? 1 : 0,
  NgayTao: row.NgayTao
});

/**
 * 1. GET /api/v1/notifications
 * Lấy danh sách thông báo theo req.user.MaVaiTro (và MaNhaCungCap/MaNguoiDung nếu là NCC)
 */
const getNotifications = async (req, res, next) => {
  try {
    const scope = await resolveNotificationScope(req);
    if (!scope) {
      return res.status(403).json({
        success: false,
        message: 'Vai trò người dùng không hợp lệ để xem thông báo nội bộ'
      });
    }

    const [[rows], [unreadRows]] = await Promise.all([
      pool.query(
        `SELECT
           MaThongBao,
           VaiTroNhan,
           MaNhaCungCap,
           MaNguoiDungNhan,
           TieuDe,
           NoiDung,
           LoaiThongBao,
           LienKet,
           DaDoc,
           NgayTao
         FROM thongbao
         WHERE ${scope.whereSql}
         ORDER BY NgayTao DESC, MaThongBao DESC
         LIMIT 50`,
        scope.params
      ),
      pool.query(
        `SELECT COUNT(*) AS unreadCount
         FROM thongbao
         WHERE ${scope.whereSql} AND DaDoc = 0`,
        scope.params
      )
    ]);

    const notifications = rows.map(formatNotification);
    const unreadCount = Number(unreadRows[0]?.unreadCount || 0);

    return res.status(200).json({
      success: true,
      message: 'Lấy danh sách thông báo thành công',
      unreadCount,
      data: notifications,
      notifications
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 2. PATCH /api/v1/notifications/:id/read
 * Cập nhật DaDoc = 1 cho 1 thông báo cụ thể thuộc phạm vi người dùng.
 */
const markNotificationAsRead = async (req, res, next) => {
  try {
    const scope = await resolveNotificationScope(req);
    if (!scope) {
      return res.status(403).json({
        success: false,
        message: 'Vai trò người dùng không hợp lệ'
      });
    }

    const notificationId = Number(req.params.id);
    if (!Number.isInteger(notificationId) || notificationId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Mã thông báo không hợp lệ'
      });
    }

    const [existingRows] = await pool.query(
      `SELECT MaThongBao, VaiTroNhan, MaNhaCungCap, MaNguoiDungNhan, TieuDe, NoiDung, LoaiThongBao, LienKet, DaDoc, NgayTao
       FROM thongbao
       WHERE MaThongBao = ? AND ${scope.whereSql}`,
      [notificationId, ...scope.params]
    );

    if (existingRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy thông báo hoặc thông báo không thuộc phạm vi của bạn'
      });
    }

    await pool.query(
      `UPDATE thongbao
       SET DaDoc = 1
       WHERE MaThongBao = ? AND ${scope.whereSql}`,
      [notificationId, ...scope.params]
    );

    const [unreadRows] = await pool.query(
      `SELECT COUNT(*) AS unreadCount
       FROM thongbao
       WHERE ${scope.whereSql} AND DaDoc = 0`,
      scope.params
    );

    const updatedNotification = formatNotification({
      ...existingRows[0],
      DaDoc: 1
    });

    return res.status(200).json({
      success: true,
      message: 'Đánh dấu đã đọc thông báo thành công',
      unreadCount: Number(unreadRows[0]?.unreadCount || 0),
      data: updatedNotification
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 3. PATCH /api/v1/notifications/read-all
 * Cập nhật DaDoc = 1 cho tất cả thông báo thuộc phạm vi người dùng.
 */
const markAllNotificationsAsRead = async (req, res, next) => {
  try {
    const scope = await resolveNotificationScope(req);
    if (!scope) {
      return res.status(403).json({
        success: false,
        message: 'Vai trò người dùng không hợp lệ'
      });
    }

    const [result] = await pool.query(
      `UPDATE thongbao
       SET DaDoc = 1
       WHERE ${scope.whereSql} AND DaDoc = 0`,
      scope.params
    );

    return res.status(200).json({
      success: true,
      message: 'Đã đánh dấu tất cả thông báo là đã đọc',
      unreadCount: 0,
      data: {
        updatedCount: result.affectedRows || 0,
        unreadCount: 0
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 4. DELETE /api/v1/notifications/:id
 * Xóa 1 thông báo cụ thể thuộc phạm vi người dùng.
 */
const deleteNotificationById = async (req, res, next) => {
  try {
    const scope = await resolveNotificationScope(req);
    if (!scope) {
      return res.status(403).json({
        success: false,
        message: 'Vai trò người dùng không hợp lệ'
      });
    }

    const notificationId = Number(req.params.id);
    if (!Number.isInteger(notificationId) || notificationId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Mã thông báo không hợp lệ'
      });
    }

    const [result] = await pool.query(
      `DELETE FROM thongbao
       WHERE MaThongBao = ? AND ${scope.whereSql}`,
      [notificationId, ...scope.params]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy thông báo hoặc thông báo không thuộc phạm vi của bạn'
      });
    }

    const [unreadRows] = await pool.query(
      `SELECT COUNT(*) AS unreadCount
       FROM thongbao
       WHERE ${scope.whereSql} AND DaDoc = 0`,
      scope.params
    );

    return res.status(200).json({
      success: true,
      message: 'Xóa thông báo thành công',
      unreadCount: Number(unreadRows[0]?.unreadCount || 0),
      data: {
        MaThongBao: notificationId,
        deleted: true
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 5. DELETE /api/v1/notifications
 * Xóa tất cả thông báo thuộc phạm vi người dùng.
 */
const deleteAllNotifications = async (req, res, next) => {
  try {
    const scope = await resolveNotificationScope(req);
    if (!scope) {
      return res.status(403).json({
        success: false,
        message: 'Vai trò người dùng không hợp lệ'
      });
    }

    const [result] = await pool.query(
      `DELETE FROM thongbao
       WHERE ${scope.whereSql}`,
      scope.params
    );

    return res.status(200).json({
      success: true,
      message: 'Đã xóa tất cả thông báo thành công',
      unreadCount: 0,
      data: {
        deletedCount: result.affectedRows || 0,
        unreadCount: 0
      }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  deleteNotificationById,
  deleteAllNotifications
};
