const { pool } = require('../../../config/db');
const { formatOrderCode } = require('../../utils/formatters');
const {
  ORDER_STATUS,
  STATUS_DB_GROUPS,
  normalizeOrderStatus
} = require('../../utils/orderStatus');
const { pushNotification } = require('../../utils/notificationHelper');
const {
  restoreOrderItemStock,
  formatVND,
  ensureOrderDeliveryColumns,
  resolveOrderPaymentStatus,
  syncCodOrderPaymentAsPaid
} = require('../../utils/variantStockHelper');

const parsePositiveOrderId = (rawId) => {
  const orderId = Number(rawId);
  return Number.isInteger(orderId) && orderId > 0 ? orderId : null;
};

const computePaymentBreakdown = (rawMethod, tongTien) => {
  const methodLabel = rawMethod ? String(rawMethod).trim() : 'COD';
  const upper = methodLabel.toUpperCase();
  const isOnline =
    upper.includes('VNPAY') || upper.includes('VN PAY') || upper.includes('ZALO');
  const isCOD = !isOnline;
  const totalAmount = Number(tongTien || 0);

  return {
    PhuongThucThanhToan: methodLabel,
    isCOD,
    DaThanhToanOnline: isOnline,
    SoTienThuHoCOD: isCOD ? totalAmount : 0
  };
};

/**
 * Helper tải & format danh sách đơn hàng kèm chi tiết máy theo biến thể SKU cho Shipper
 */
const hydrateShipperOrders = async (orders) => {
  if (!orders || orders.length === 0) return [];

  const orderIds = orders.map((o) => o.MaDonHang);
  const [itemRows] = await pool.query(
    `SELECT
       ct.MaChiTietDonHang,
       ct.MaDonHang,
       ct.MaSanPham,
       ct.MaBienThe,
       ct.SoLuong,
       ct.DonGia,
       ct.DungLuong,
       ct.MauSac,
       (ct.SoLuong * ct.DonGia) AS TongGia,
       sp.TenSanPham,
       COALESCE(NULLIF(bt.AnhBienThe, ''), sp.Anh) AS AnhHienThi,
       sp.Anh AS AnhSanPham,
       bt.MaSKU,
       bt.MauSac AS MauSacBienThe,
       bt.DungLuong AS DungLuongBienThe,
       bt.AnhBienThe
     FROM chitietdonhang ct
     LEFT JOIN sanpham sp ON ct.MaSanPham = sp.MaSanPham
     LEFT JOIN sanpham_bienthe bt ON ct.MaBienThe = bt.MaBienThe
     WHERE ct.MaDonHang IN (?)
     ORDER BY ct.MaChiTietDonHang ASC`,
    [orderIds]
  );

  const itemsMap = new Map();
  itemRows.forEach((item) => {
    if (!itemsMap.has(item.MaDonHang)) {
      itemsMap.set(item.MaDonHang, []);
    }
    const mauSac =
      (item.MauSac && String(item.MauSac).trim()) ||
      (item.MauSacBienThe && String(item.MauSacBienThe).trim()) ||
      null;
    const dungLuong =
      (item.DungLuong && String(item.DungLuong).trim()) ||
      (item.DungLuongBienThe && String(item.DungLuongBienThe).trim()) ||
      null;
    const resolvedImage =
      (item.AnhHienThi && String(item.AnhHienThi).trim()) ||
      (item.AnhSanPham && String(item.AnhSanPham).trim()) ||
      null;

    itemsMap.get(item.MaDonHang).push({
      MaChiTietDonHang: item.MaChiTietDonHang,
      MaSanPham: item.MaSanPham,
      MaBienThe: item.MaBienThe || null,
      MaSKU: item.MaSKU || null,
      TenSanPham: item.TenSanPham || 'Sản phẩm SmartZone',
      Anh: resolvedImage,
      AnhBienThe: resolvedImage,
      DungLuong: dungLuong,
      MauSac: mauSac,
      SoLuong: Number(item.SoLuong),
      DonGia: Number(item.DonGia),
      TongGia: Number(item.TongGia || item.SoLuong * item.DonGia)
    });
  });

  return orders.map((order) => {
    const paymentInfo = computePaymentBreakdown(order.PhuongThucThanhToan, order.TongTien);
    const orderCode = formatOrderCode(order.MaDonHang, order.NgayMuaHang);
    const normalizedStatus = normalizeOrderStatus(order.TrangThaiDonHang) || order.TrangThaiDonHang;
    const shippingAddress = order.DiaChiGiaoHang || '';
    const deliveredAt = order.NgayGiaoThanhCong || null;
    const paymentStatus = resolveOrderPaymentStatus(
      order.PhuongThucThanhToan,
      order.MaTrangThaiThanhToan,
      normalizedStatus
    );

    return {
      MaDonHang: order.MaDonHang,
      CodeDonHang: orderCode,
      MaDonHienThi: orderCode,
      MaNguoiDung: order.MaNguoiDung,
      NgayMuaHang: order.NgayMuaHang,
      TrangThaiDonHang: normalizedStatus,
      TrangThai: normalizedStatus,
      TrangThaiThanhToan: paymentStatus,
      TenNguoiNhan: order.TenNguoiNhan || 'Khách hàng',
      SoDienThoai: order.SoDienThoai || '',
      DiaChiGiaoHang: shippingAddress,
      DiaChiGiao: shippingAddress,
      GhiChu: order.GhiChu && String(order.GhiChu).trim() ? String(order.GhiChu).trim() : null,
      TongTien: Number(order.TongTien || 0),
      PhiShip: Number(order.PhiShip || 0),
      SoTienGiam: Number(order.SoTienGiam || 0),
      MaShipper: order.MaShipper ? Number(order.MaShipper) : null,
      TenShipper: order.TenShipper || null,
      AnhBangChungGiao: order.AnhBangChungGiao || null,
      NgayGiaoThanhCong: deliveredAt,
      NgayCapNhat: deliveredAt || order.NgayMuaHang || null,
      ...paymentInfo,
      chitietdonhang: itemsMap.get(order.MaDonHang) || []
    };
  });
};

const SHIPPER_ORDER_SELECT = `
  SELECT
    d.MaDonHang,
    d.MaNguoiDung,
    d.NgayMuaHang,
    d.TrangThaiDonHang,
    COALESCE(NULLIF(TRIM(d.TenNguoiNhan), ''), u.TaiKhoan, 'Khách hàng') AS TenNguoiNhan,
    COALESCE(NULLIF(TRIM(d.SoDienThoai), ''), u.SoDienThoai, '') AS SoDienThoai,
    d.DiaChiGiaoHang,
    d.GhiChu,
    d.TongTien,
    d.PhiShip,
    d.SoTienGiam,
    d.MaShipper,
    d.AnhBangChungGiao,
    d.NgayGiaoThanhCong,
    s.TaiKhoan AS TenShipper,
    COALESCE(
      (SELECT pt.TenPhuongThucThanhToan
       FROM thanhtoan tt
       JOIN phuongthucthanhtoan pt ON tt.MaPhuongThucThanhToan = pt.MaPhuongThucThanhToan
       WHERE tt.MaDonHang = d.MaDonHang
       ORDER BY tt.MaThanhToan DESC
       LIMIT 1),
      (SELECT pt.TenPhuongThucThanhToan
       FROM lichsumuahang lsm
       JOIN phuongthucthanhtoan pt ON lsm.MaPhuongThucThanhToan = pt.MaPhuongThucThanhToan
       WHERE lsm.MaDonHang = d.MaDonHang
       ORDER BY lsm.MaLichSuMuaHang DESC
       LIMIT 1),
      'COD'
    ) AS PhuongThucThanhToan,
    (SELECT tt.MaTrangThaiThanhToan
     FROM thanhtoan tt
     WHERE tt.MaDonHang = d.MaDonHang
     ORDER BY tt.MaThanhToan DESC
     LIMIT 1) AS MaTrangThaiThanhToan
  FROM donhang d
  LEFT JOIN nguoidung u ON d.MaNguoiDung = u.MaNguoiDung
  LEFT JOIN nguoidung s ON d.MaShipper = s.MaNguoiDung
`;

/**
 * 1. GET /api/v1/shipper/deliveries
 * Trả về danh sách đơn hàng cho Shipper (Role 5):
 *   - ?stage=pending|waiting|chogiaohang|chonhangiao (ChoGiaoHang)
 *   - ?stage=delivering|shipping|danggiao (DangGiao thuộc MaShipper này hoặc chưa gán)
 *   - ?stage=delivered|completed|dagiao (DaGiao thuộc MaShipper này)
 *   - ?stage=failed|giaothatbai (GiaoThatBai thuộc MaShipper này)
 *   - ?stage=history|lichsu (DaGiao & GiaoThatBai thuộc MaShipper này)
 *   - mặc định hoặc ?stage=all -> trả về đầy đủ cả đơn đang xử lý lẫn lịch sử đã giao / giao thất bại (khớp 100% summary)
 */
const getShipperDeliveries = async (req, res, next) => {
  try {
    await ensureOrderDeliveryColumns(pool);

    const shipperId = Number(req.user?.MaNguoiDung);
    const rawStage = String(req.query?.stage || 'all').trim().toLowerCase();

    const waitingStatuses = STATUS_DB_GROUPS[ORDER_STATUS.CHO_GIAO_HANG] || [ORDER_STATUS.CHO_GIAO_HANG];
    const shippingStatuses = STATUS_DB_GROUPS[ORDER_STATUS.DANG_GIAO] || [ORDER_STATUS.DANG_GIAO];
    const deliveredStatuses = STATUS_DB_GROUPS[ORDER_STATUS.DA_GIAO] || [ORDER_STATUS.DA_GIAO];
    const failedStatuses = STATUS_DB_GROUPS[ORDER_STATUS.GIAO_THAT_BAI] || [ORDER_STATUS.GIAO_THAT_BAI];

    let whereSql = '';
    const params = [];

    if (
      rawStage === 'pending' ||
      rawStage === 'waiting' ||
      rawStage === 'chogiaohang' ||
      rawStage === 'chonhangiao'
    ) {
      whereSql = `WHERE d.TrangThaiDonHang IN (?)`;
      params.push(waitingStatuses);
    } else if (rawStage === 'delivering' || rawStage === 'shipping' || rawStage === 'danggiao') {
      whereSql = `WHERE d.TrangThaiDonHang IN (?) AND (d.MaShipper = ? OR d.MaShipper IS NULL)`;
      params.push(shippingStatuses, shipperId);
    } else if (rawStage === 'delivered' || rawStage === 'completed' || rawStage === 'dagiao') {
      whereSql = `WHERE d.TrangThaiDonHang IN (?) AND d.MaShipper = ?`;
      params.push(deliveredStatuses, shipperId);
    } else if (rawStage === 'failed' || rawStage === 'giaothatbai') {
      whereSql = `WHERE d.TrangThaiDonHang IN (?) AND d.MaShipper = ?`;
      params.push(failedStatuses, shipperId);
    } else if (rawStage === 'history' || rawStage === 'lichsu') {
      whereSql = `WHERE (d.TrangThaiDonHang IN (?) OR d.TrangThaiDonHang IN (?)) AND d.MaShipper = ?`;
      params.push(deliveredStatuses, failedStatuses, shipperId);
    } else {
      whereSql = `WHERE (
        d.TrangThaiDonHang IN (?)
        OR (d.TrangThaiDonHang IN (?) AND (d.MaShipper = ? OR d.MaShipper IS NULL))
        OR (d.TrangThaiDonHang IN (?) AND d.MaShipper = ?)
        OR (d.TrangThaiDonHang IN (?) AND d.MaShipper = ?)
      )`;
      params.push(
        waitingStatuses,
        shippingStatuses,
        shipperId,
        deliveredStatuses,
        shipperId,
        failedStatuses,
        shipperId
      );
    }

    const [[orderRows], [statsRows]] = await Promise.all([
      pool.query(
        `${SHIPPER_ORDER_SELECT}
         ${whereSql}
         ORDER BY COALESCE(d.NgayGiaoThanhCong, d.NgayMuaHang) DESC, d.MaDonHang DESC`,
        params
      ),
      pool.query(
        `SELECT
           SUM(CASE WHEN TrangThaiDonHang IN (?) THEN 1 ELSE 0 END) AS waitingCount,
           SUM(CASE WHEN TrangThaiDonHang IN (?) AND (MaShipper = ? OR MaShipper IS NULL) THEN 1 ELSE 0 END) AS deliveringCount,
           SUM(CASE WHEN TrangThaiDonHang IN (?) AND MaShipper = ? THEN 1 ELSE 0 END) AS deliveredCount,
           SUM(CASE WHEN TrangThaiDonHang IN (?) AND MaShipper = ? THEN 1 ELSE 0 END) AS failedCount
         FROM donhang`,
        [waitingStatuses, shippingStatuses, shipperId, deliveredStatuses, shipperId, failedStatuses, shipperId]
      )
    ]);

    const deliveries = await hydrateShipperOrders(orderRows);

    const deliveringOrders = deliveries.filter(
      (d) => normalizeOrderStatus(d.TrangThaiDonHang) === ORDER_STATUS.DANG_GIAO
    );
    const totalCodToCollect = deliveringOrders.reduce(
      (sum, d) => sum + Number(d.SoTienThuHoCOD || 0),
      0
    );

    const stats = statsRows[0] || {};
    return res.status(200).json({
      success: true,
      message: 'Lấy danh sách đơn giao hàng thành công',
      data: deliveries,
      summary: {
        waitingCount: Number(stats.waitingCount || 0),
        deliveringCount: Number(stats.deliveringCount || 0),
        deliveredCount: Number(stats.deliveredCount || 0),
        failedCount: Number(stats.failedCount || 0),
        totalCodToCollect
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 2. PUT /api/v1/shipper/deliveries/:id/accept
 * Shipper bấm "Nhận đơn đi giao":
 *   - Chuyển TrangThaiDonHang từ 'ChoGiaoHang' -> 'DangGiao'
 *   - Lưu MaShipper = req.user.MaNguoiDung
 */
const acceptDelivery = async (req, res, next) => {
  let connection;
  try {
    await ensureOrderDeliveryColumns(pool);

    const orderId = parsePositiveOrderId(req.params.id);
    if (!orderId) {
      return res.status(400).json({
        success: false,
        message: 'Mã đơn hàng không hợp lệ'
      });
    }

    const shipperId = Number(req.user?.MaNguoiDung);
    const shipperName = req.user?.TaiKhoan || 'Shipper';

    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [rows] = await connection.query(
      `SELECT MaDonHang, NgayMuaHang, TrangThaiDonHang, MaShipper, TenNguoiNhan
       FROM donhang
       WHERE MaDonHang = ?
       FOR UPDATE`,
      [orderId]
    );

    if (rows.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: 'Đơn hàng không tồn tại'
      });
    }

    const order = rows[0];
    const currentStatus = normalizeOrderStatus(order.TrangThaiDonHang);

    if (currentStatus !== ORDER_STATUS.CHO_GIAO_HANG) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: `Chỉ có thể nhận giao đơn ở trạng thái 'ChoGiaoHang'. Trạng thái hiện tại: '${order.TrangThaiDonHang}'`
      });
    }

    if (order.MaShipper && Number(order.MaShipper) !== shipperId) {
      await connection.rollback();
      return res.status(409).json({
        success: false,
        message: 'Đơn hàng này đã được một nhân viên giao hàng khác tiếp nhận'
      });
    }

    await connection.query(
      `UPDATE donhang
       SET TrangThaiDonHang = ?, MaShipper = ?
       WHERE MaDonHang = ?`,
      [ORDER_STATUS.DANG_GIAO, shipperId, orderId]
    );

    await connection.query(
      `UPDATE lichsumuahang SET TrangThai = ? WHERE MaDonHang = ?`,
      [ORDER_STATUS.DANG_GIAO, orderId]
    );

    await connection.commit();

    const [updatedRows] = await pool.query(
      `${SHIPPER_ORDER_SELECT} WHERE d.MaDonHang = ? LIMIT 1`,
      [orderId]
    );
    const [formattedOrder] = await hydrateShipperOrders(updatedRows);
    const orderCode = formatOrderCode(orderId, order.NgayMuaHang);

    await pushNotification({
      vaiTroNhan: 1,
      tieuDe: `Shipper đã nhận đơn ${orderCode} để đi giao`,
      noiDung: `Nhân viên giao hàng ${shipperName} vừa tiếp nhận đơn ${orderCode} giao tới ${order.TenNguoiNhan || 'khách hàng'}.`,
      loaiThongBao: 'DonHang',
      lienKet: '/admin/orders'
    });

    return res.status(200).json({
      success: true,
      message: `Đã nhận đơn ${orderCode} đi giao thành công!`,
      data: formattedOrder || {
        MaDonHang: orderId,
        CodeDonHang: orderCode,
        TrangThaiDonHang: ORDER_STATUS.DANG_GIAO,
        MaShipper: shipperId
      }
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

/**
 * 3. PUT /api/v1/shipper/deliveries/:id/complete
 * Shipper bấm "Xác nhận đã giao hàng thành công":
 *   - Cho phép upload ảnh bằng chứng giao hàng (AnhBangChungGiao)
 *   - Chuyển TrangThaiDonHang từ 'DangGiao' -> 'DaGiao'
 *   - Ghi nhận NgayGiaoThanhCong = NOW() để mở khóa Đánh giá sản phẩm cho User
 */
const completeDelivery = async (req, res, next) => {
  let connection;
  try {
    await ensureOrderDeliveryColumns(pool);

    const orderId = parsePositiveOrderId(req.params.id);
    if (!orderId) {
      return res.status(400).json({
        success: false,
        message: 'Mã đơn hàng không hợp lệ'
      });
    }

    const shipperId = Number(req.user?.MaNguoiDung);
    const shipperName = req.user?.TaiKhoan || 'Shipper';

    const uploadedProof = req.file?.path || null;
    const bodyProof = String(
      req.body?.AnhBangChungGiao ?? req.body?.anhBangChungGiao ?? ''
    ).trim();
    const proofImageUrl = uploadedProof || bodyProof || null;

    if (proofImageUrl && proofImageUrl.length > 255) {
      return res.status(400).json({
        success: false,
        message: 'Đường dẫn ảnh bằng chứng giao hàng vượt quá 255 ký tự'
      });
    }

    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [rows] = await connection.query(
      `SELECT MaDonHang, MaNguoiDung, NgayMuaHang, TrangThaiDonHang, MaShipper, TenNguoiNhan, TongTien
       FROM donhang
       WHERE MaDonHang = ?
       FOR UPDATE`,
      [orderId]
    );

    if (rows.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: 'Đơn hàng không tồn tại'
      });
    }

    const order = rows[0];
    const currentStatus = normalizeOrderStatus(order.TrangThaiDonHang);

    if (currentStatus !== ORDER_STATUS.DANG_GIAO) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: `Chỉ có thể xác nhận giao thành công khi đơn ở trạng thái 'DangGiao'. Trạng thái hiện tại: '${order.TrangThaiDonHang}'`
      });
    }

    if (order.MaShipper && Number(order.MaShipper) !== shipperId) {
      await connection.rollback();
      return res.status(403).json({
        success: false,
        message: 'Đơn hàng này đang do nhân viên giao hàng khác phụ trách'
      });
    }

    await connection.query(
      `UPDATE donhang
       SET TrangThaiDonHang = ?,
           MaShipper = COALESCE(MaShipper, ?),
           AnhBangChungGiao = COALESCE(?, AnhBangChungGiao),
           NgayGiaoThanhCong = NOW()
       WHERE MaDonHang = ?`,
      [ORDER_STATUS.DA_GIAO, shipperId, proofImageUrl, orderId]
    );

    await connection.query(
      `UPDATE lichsumuahang SET TrangThai = ? WHERE MaDonHang = ?`,
      [ORDER_STATUS.DA_GIAO, orderId]
    );

    await syncCodOrderPaymentAsPaid(connection, {
      orderId,
      maNguoiDung: order.MaNguoiDung,
      tongTien: order.TongTien
    });

    await connection.commit();

    const [updatedRows] = await pool.query(
      `${SHIPPER_ORDER_SELECT} WHERE d.MaDonHang = ? LIMIT 1`,
      [orderId]
    );
    const [formattedOrder] = await hydrateShipperOrders(updatedRows);
    const orderCode = formatOrderCode(orderId, order.NgayMuaHang);

    await pushNotification({
      vaiTroNhan: 1,
      tieuDe: `Đơn hàng ${orderCode} đã giao thành công`,
      noiDung: `Shipper ${shipperName} đã xác nhận giao thành công đơn ${orderCode} cho khách ${order.TenNguoiNhan || 'khách hàng'} (${formatVND(order.TongTien)}).`,
      loaiThongBao: 'DonHang',
      lienKet: '/admin/orders'
    });

    return res.status(200).json({
      success: true,
      message: `Xác nhận giao đơn ${orderCode} thành công!`,
      data: formattedOrder || {
        MaDonHang: orderId,
        CodeDonHang: orderCode,
        TrangThaiDonHang: ORDER_STATUS.DA_GIAO,
        TrangThai: ORDER_STATUS.DA_GIAO,
        TrangThaiThanhToan: 'DaThanhToan',
        MaShipper: shipperId,
        AnhBangChungGiao: proofImageUrl
      }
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

/**
 * 4. PUT /api/v1/shipper/deliveries/:id/fail
 * Shipper bấm "Giao thất bại / Hoàn hàng" khi khách từ chối nhận hoặc không giao được:
 *   - Chuyển TrangThaiDonHang từ 'DangGiao' -> 'GiaoThatBai'
 *   - Ghi lý do vào GhiChu đơn hàng
 *   - Hoàn trả tồn kho biến thể & voucher để không thất thoát hàng hóa
 *   - Thông báo cho Kho (VaiTroNhan = 3) và Admin (VaiTroNhan = 1)
 */
const failDelivery = async (req, res, next) => {
  let connection;
  try {
    await ensureOrderDeliveryColumns(pool);

    const orderId = parsePositiveOrderId(req.params.id);
    if (!orderId) {
      return res.status(400).json({
        success: false,
        message: 'Mã đơn hàng không hợp lệ'
      });
    }

    const rawReason =
      req.body?.lyDo ?? req.body?.LyDo ?? req.body?.reason ?? req.body?.GhiChu ?? req.body?.ghiChu ?? '';
    const reason = String(rawReason || '').trim();
    if (!reason || reason.length < 5) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập lý do giao thất bại / hoàn hàng (tối thiểu 5 ký tự)'
      });
    }

    const shipperId = Number(req.user?.MaNguoiDung);
    const shipperName = req.user?.TaiKhoan || 'Shipper';

    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [rows] = await connection.query(
      `SELECT MaDonHang, NgayMuaHang, TrangThaiDonHang, MaShipper, MaVoucher, TenNguoiNhan, GhiChu
       FROM donhang
       WHERE MaDonHang = ?
       FOR UPDATE`,
      [orderId]
    );

    if (rows.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: 'Đơn hàng không tồn tại'
      });
    }

    const order = rows[0];
    const currentStatus = normalizeOrderStatus(order.TrangThaiDonHang);

    if (currentStatus !== ORDER_STATUS.DANG_GIAO) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: `Chỉ có thể báo giao thất bại cho đơn ở trạng thái 'DangGiao'. Trạng thái hiện tại: '${order.TrangThaiDonHang}'`
      });
    }

    if (order.MaShipper && Number(order.MaShipper) !== shipperId) {
      await connection.rollback();
      return res.status(403).json({
        success: false,
        message: 'Đơn hàng này đang do nhân viên giao hàng khác phụ trách'
      });
    }

    const existingNote = order.GhiChu ? String(order.GhiChu).trim() : '';
    const failNoteLine = `[Giao thất bại - Hoàn hàng (${shipperName})]: ${reason}`;
    const updatedNote = existingNote ? `${existingNote}\n${failNoteLine}` : failNoteLine;

    await connection.query(
      `UPDATE donhang
       SET TrangThaiDonHang = ?,
           MaShipper = COALESCE(MaShipper, ?),
           GhiChu = ?
       WHERE MaDonHang = ?`,
      [ORDER_STATUS.GIAO_THAT_BAI, shipperId, updatedNote, orderId]
    );

    await connection.query(
      `UPDATE lichsumuahang SET TrangThai = ? WHERE MaDonHang = ?`,
      [ORDER_STATUS.GIAO_THAT_BAI, orderId]
    );

    // Hoàn trả tồn kho biến thể về kho khi kiện hàng bị hoàn
    const [items] = await connection.query(
      `SELECT MaSanPham, MaBienThe, SoLuong, DungLuong, MauSac
       FROM chitietdonhang
       WHERE MaDonHang = ?`,
      [orderId]
    );

    for (const item of items) {
      await restoreOrderItemStock(connection, {
        maSanPham: item.MaSanPham,
        maBienThe: item.MaBienThe,
        dungLuong: item.DungLuong,
        mauSac: item.MauSac,
        soLuong: item.SoLuong,
        maThamChieu: orderId,
        ghiChu: `Hoàn tồn kho do Shipper báo giao thất bại đơn #${orderId}: ${reason}`
      });
    }

    // Hoàn lại lượt voucher đã dùng (nếu có)
    const [usedVouchers] = await connection.query(
      `SELECT MaVoucher FROM donhang_voucher WHERE MaDonHang = ?`,
      [orderId]
    );
    if (usedVouchers.length > 0) {
      await connection.query(
        `UPDATE voucher SET SoLuong = SoLuong + 1 WHERE MaVoucher IN (?)`,
        [usedVouchers.map((v) => v.MaVoucher)]
      );
    } else if (order.MaVoucher) {
      await connection.query(
        `UPDATE voucher SET SoLuong = SoLuong + 1 WHERE MaVoucher = ?`,
        [order.MaVoucher]
      );
    }

    await connection.commit();

    const [updatedRows] = await pool.query(
      `${SHIPPER_ORDER_SELECT} WHERE d.MaDonHang = ? LIMIT 1`,
      [orderId]
    );
    const [formattedOrder] = await hydrateShipperOrders(updatedRows);
    const orderCode = formatOrderCode(orderId, order.NgayMuaHang);
    const isOnlinePaid = formattedOrder?.DaThanhToanOnline;

    await Promise.all([
      pushNotification({
        vaiTroNhan: 3,
        tieuDe: `Đơn ${orderCode} giao thất bại — hàng hoàn về kho`,
        noiDung: `Shipper ${shipperName} báo giao thất bại đơn ${orderCode} (${order.TenNguoiNhan || 'khách hàng'}). Lý do: ${reason}. Tồn kho đã được cập nhật hoàn lại.`,
        loaiThongBao: 'KhoVan',
        lienKet: '/warehouse/fulfillment'
      }),
      pushNotification({
        vaiTroNhan: 1,
        tieuDe: `Đơn ${orderCode} giao thất bại / hoàn hàng`,
        noiDung: `Shipper ${shipperName} báo giao thất bại đơn ${orderCode}. Lý do: ${reason}.${isOnlinePaid ? ' Lưu ý: đơn đã thanh toán Online, cần kiểm tra hoàn tiền cho khách.' : ''}`,
        loaiThongBao: 'DonHang',
        lienKet: '/admin/orders'
      })
    ]);

    return res.status(200).json({
      success: true,
      message: `Đã ghi nhận giao thất bại & hoàn hàng đơn ${orderCode}`,
      data: formattedOrder || {
        MaDonHang: orderId,
        CodeDonHang: orderCode,
        TrangThaiDonHang: ORDER_STATUS.GIAO_THAT_BAI,
        GhiChu: updatedNote
      }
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
  getShipperDeliveries,
  acceptDelivery,
  completeDelivery,
  failDelivery
};
