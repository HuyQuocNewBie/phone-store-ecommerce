const { pool } = require('../../config/db');

const VALID_NOTIFICATION_TYPES = ['DonHang', 'KhoVan', 'DoiTra', 'DanhGia'];

let ensureTargetColumnsPromise = null;

/**
 * Đảm bảo bảng `thongbao` có các cột phân vùng người nhận (`MaNhaCungCap`, `MaNguoiDungNhan`)
 * để thông báo cho Nhà cung cấp (MaVaiTro = 4) chỉ gửi đúng đối tác liên quan.
 */
const ensureNotificationTargetColumns = async () => {
  if (!ensureTargetColumnsPromise) {
    ensureTargetColumnsPromise = (async () => {
      try {
        const [cols] = await pool.query('SHOW COLUMNS FROM thongbao');
        const colNames = new Set(cols.map((c) => c.Field));

        if (!colNames.has('MaNhaCungCap')) {
          await pool.query(
            `ALTER TABLE thongbao
             ADD COLUMN MaNhaCungCap int(11) DEFAULT NULL
             COMMENT 'Phạm vi Nhà cung cấp nhận thông báo (nếu VaiTroNhan = 4)'
             AFTER VaiTroNhan`
          );
        }

        if (!colNames.has('MaNguoiDungNhan')) {
          await pool.query(
            `ALTER TABLE thongbao
             ADD COLUMN MaNguoiDungNhan int(11) DEFAULT NULL
             COMMENT 'Tài khoản cụ thể nhận thông báo (nếu nhắm đích user)'
             AFTER MaNhaCungCap`
          );
        }
      } catch (err) {
        ensureTargetColumnsPromise = null;
        console.warn('[notificationHelper] Không thể kiểm tra/bổ sung cột target thongbao:', err.message);
      }
    })();
  }
  return ensureTargetColumnsPromise;
};

/**
 * Làm sạch mã ID kỹ thuật (#21, #11, #?...) khỏi tiêu đề và nội dung thông báo hệ thống
 * @param {string|null|undefined} rawText
 * @param {boolean} [isTitle=false]
 * @returns {string}
 */
const sanitizeNotificationText = (rawText, isTitle = false) => {
  if (rawText === undefined || rawText === null) return '';
  let text = String(rawText).trim();
  if (!text) return '';

  // 1. Chuẩn hóa các mẫu câu tiêu đề/nội dung theo yêu cầu
  text = text
    .replace(/Phiếu nhập kho\s+#(?:\d+|\?+)\s+chờ phê duyệt/gi, 'Phiếu nhập kho mới chờ phê duyệt')
    .replace(/Phiếu báo lệch kho\s+#(?:\d+|\?+)\s+chờ phê duyệt/gi, 'Phiếu báo lệch kho mới chờ phê duyệt')
    .replace(
      /Phiếu đổi trả\s+#(?:\d+|\?+)\s+đạt kiểm định\s*[-—–]\s*chờ hoàn tiền/gi,
      'Yêu cầu đổi trả đạt kiểm định — chờ hoàn tiền'
    )
    .replace(
      /Yêu cầu đổi trả(?:\s+#(?:\d+|\?+))?\s+đạt kiểm định\s*[-—–]\s*chờ hoàn tiền/gi,
      'Yêu cầu đổi trả đạt kiểm định — chờ hoàn tiền'
    )
    .replace(/Kho vừa tạo phiếu nhập\s+#(?:\d+|\?+)/gi, 'Kho vừa tạo phiếu nhập kho mới')
    .replace(/Kho vừa tạo phiếu nhập kho\s+#(?:\d+|\?+)/gi, 'Kho vừa tạo phiếu nhập kho mới');

  // 2. Xóa bỏ các mã ID database (#21, #11, #?...) còn sót lại
  text = text
    .replace(/\s+#(?:\d+|\?+)(?=\s|[.,:;!?)-\]]|$)/g, '')
    .replace(/#(?:\d+|\?+)\s+/g, '')
    .replace(/#(?:\d+|\?+)/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (isTitle && /^Phiếu nhập kho chờ phê duyệt$/i.test(text)) {
    text = 'Phiếu nhập kho mới chờ phê duyệt';
  }

  return text;
};

/**
 * Chuẩn hóa đường dẫn điều hướng mặc định cho các thông báo đề xuất sản phẩm NCC
 * @param {string} title
 * @param {string|null|undefined} rawLink
 * @returns {string|null}
 */
const resolveNotificationLink = (title, rawLink) => {
  const normalizedTitle = String(title || '').trim();
  const normalizedLink =
    rawLink !== undefined && rawLink !== null && String(rawLink).trim() !== ''
      ? String(rawLink).trim()
      : null;

  if (/vừa chào bán sản phẩm mới/i.test(normalizedTitle)) {
    if (!normalizedLink || normalizedLink === '/admin/products') {
      return '/admin/products?tab=proposals';
    }
  }

  if (
    /admin đã duyệt sản phẩm đề xuất/i.test(normalizedTitle) ||
    /đã duyệt đề xuất sản phẩm/i.test(normalizedTitle) ||
    /đề xuất sản phẩm bị từ chối/i.test(normalizedTitle)
  ) {
    if (!normalizedLink) {
      return '/supplier/catalog';
    }
  }

  return normalizedLink;
};

/**
 * Helper tạo thông báo nội bộ cho Admin (1), Nhân viên Kho (3), Nhà cung cấp (4) hoặc Shipper (5).
 *
 * @param {Object} params
 * @param {number} params.vaiTroNhan - Vai trò nhận thông báo (1: Admin, 3: Nhân viên Kho, 4: Nhà cung cấp, 5: Shipper)
 * @param {number|null} [params.maNhaCungCap=null] - Phạm vi Nhà cung cấp nhận thông báo (dành cho MaVaiTro = 4)
 * @param {number|null} [params.maNguoiDungNhan=null] - Mã người dùng nhận thông báo đích danh (nếu có)
 * @param {string} params.tieuDe - Tiêu đề thông báo
 * @param {string} [params.noiDung] - Nội dung chi tiết thông báo
 * @param {'DonHang'|'KhoVan'|'DoiTra'|'DanhGia'} [params.loaiThongBao='DonHang'] - Loại thông báo
 * @param {string} [params.lienKet] - Đường dẫn điều hướng trên Frontend (VD: /admin/orders)
 * @returns {Promise<Object|null>} Bản ghi thông báo vừa tạo hoặc null nếu có lỗi
 */
const pushNotification = async ({
  vaiTroNhan,
  maNhaCungCap = null,
  maNguoiDungNhan = null,
  tieuDe,
  noiDung = null,
  loaiThongBao = 'DonHang',
  lienKet = null
} = {}) => {
  try {
    const roleId = Number(vaiTroNhan);
    if (!Number.isInteger(roleId) || ![1, 3, 4, 5].includes(roleId)) {
      console.warn(
        `[notificationHelper] vaiTroNhan không hợp lệ (${vaiTroNhan}). Chỉ hỗ trợ 1 (Admin), 3 (Kho), 4 (Nhà cung cấp) hoặc 5 (Shipper).`
      );
      return null;
    }

    const title = sanitizeNotificationText(tieuDe, true);
    if (!title) {
      console.warn('[notificationHelper] tieuDe không được để trống.');
      return null;
    }

    await ensureNotificationTargetColumns();

    const sanitizedContent = sanitizeNotificationText(noiDung, false);
    const content = sanitizedContent !== '' ? sanitizedContent : null;

    const rawType = loaiThongBao !== undefined && loaiThongBao !== null ? String(loaiThongBao).trim() : 'DonHang';
    const type = VALID_NOTIFICATION_TYPES.includes(rawType) ? rawType : 'DonHang';

    const link = resolveNotificationLink(title, lienKet);

    const parsedSupplierId = Number(maNhaCungCap);
    const targetSupplierId =
      Number.isInteger(parsedSupplierId) && parsedSupplierId > 0 ? parsedSupplierId : null;

    const parsedUserId = Number(maNguoiDungNhan);
    const targetUserId =
      Number.isInteger(parsedUserId) && parsedUserId > 0 ? parsedUserId : null;

    const [result] = await pool.query(
      `INSERT INTO thongbao (VaiTroNhan, MaNhaCungCap, MaNguoiDungNhan, TieuDe, NoiDung, LoaiThongBao, LienKet, DaDoc, NgayTao)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, NOW())`,
      [roleId, targetSupplierId, targetUserId, title, content, type, link]
    );

    return {
      MaThongBao: result.insertId,
      VaiTroNhan: roleId,
      MaNhaCungCap: targetSupplierId,
      MaNguoiDungNhan: targetUserId,
      TieuDe: title,
      NoiDung: content,
      LoaiThongBao: type,
      LienKet: link,
      DaDoc: 0,
      NgayTao: new Date()
    };
  } catch (error) {
    console.error('[notificationHelper] Lỗi khi tạo thông báo:', error.message);
    return null;
  }
};

module.exports = {
  pushNotification,
  sanitizeNotificationText,
  resolveNotificationLink,
  ensureNotificationTargetColumns,
  VALID_NOTIFICATION_TYPES
};
