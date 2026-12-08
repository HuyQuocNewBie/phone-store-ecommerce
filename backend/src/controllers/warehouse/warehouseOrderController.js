const { pool } = require('../../../config/db');
const { formatOrderCode } = require('../../utils/formatters');
const {
  ORDER_STATUS,
  STATUS_DB_GROUPS,
  normalizeOrderStatus
} = require('../../utils/orderStatus');
const { pushNotification } = require('../../utils/notificationHelper');
const { formatVariantLabel, formatVND } = require('../../utils/variantStockHelper');

const STAGE_STATUS_MAP = {
  pending_pack: ORDER_STATUS.DA_XAC_NHAN,
  ready_ship: ORDER_STATUS.DANG_DONG_GOI
};

/**
 * 1. GET /api/v1/warehouse/orders/fulfillment
 * Lấy danh sách đơn hàng phục vụ đóng gói và bàn giao shipper cho Nhân viên Kho.
 * Cổng Kho chỉ quản lý đúng 2 nấc tác nghiệp:
 *   ?stage=pending_pack (TrangThaiDonHang = 'DaXacNhan' -> Tab "Chờ đóng gói")
 *   ?stage=ready_ship   (TrangThaiDonHang = 'DangDongGoi' -> Tab "Sẵn sàng giao")
 * Nếu không truyền stage hoặc stage=all -> lấy tất cả đơn thuộc 2 nấc tác nghiệp của Kho.
 * Lưu ý:
 *   - Đơn 'ChoXacNhan' do Admin duyệt tại /admin/orders (không hiển thị tại Kho).
 *   - Sau khi Kho bấm "Sẵn sàng giao / Chuyển Shipper" ('ChoGiaoHang'), đơn rời khỏi hàng đợi của Kho và chuyển sang cổng Shipper.
 */
const getFulfillmentOrders = async (req, res, next) => {
  try {
    const rawStage = req.query.stage;
    const stage = rawStage !== undefined && rawStage !== null ? String(rawStage).trim().toLowerCase() : '';

    let whereClause = '';
    const queryParams = [];

    if (!stage || stage === 'all') {
      const allWarehouseStatuses = [
        ...STATUS_DB_GROUPS[ORDER_STATUS.DA_XAC_NHAN],
        ...STATUS_DB_GROUPS[ORDER_STATUS.DANG_DONG_GOI]
      ];
      whereClause = `WHERE d.TrangThaiDonHang IN (?)`;
      queryParams.push(allWarehouseStatuses);
    } else if (STAGE_STATUS_MAP[stage]) {
      const targetCode = STAGE_STATUS_MAP[stage];
      const allowedRawValues = STATUS_DB_GROUPS[targetCode] || [targetCode];
      whereClause = `WHERE d.TrangThaiDonHang IN (?)`;
      queryParams.push(allowedRawValues);
    } else {
      return res.status(400).json({
        success: false,
        message: "Tham số stage không hợp lệ. Chỉ chấp nhận 'pending_pack', 'ready_ship' hoặc 'all'"
      });
    }

    const [orders] = await pool.query(
      `SELECT 
         d.MaDonHang,
         d.MaNguoiDung,
         d.NgayMuaHang,
         COALESCE(d.TenNguoiNhan, u.TaiKhoan, 'Khách hàng') AS TenNguoiNhan,
         d.SoDienThoai,
         d.DiaChiGiaoHang,
         d.GhiChu,
         d.TongTien,
         d.PhiShip,
         d.SoTienGiam,
         d.TrangThaiDonHang
       FROM donhang d
       LEFT JOIN nguoidung u ON d.MaNguoiDung = u.MaNguoiDung
       ${whereClause}
       ORDER BY d.NgayMuaHang DESC, d.MaDonHang DESC`,
      queryParams
    );

    if (orders.length === 0) {
      return res.status(200).json({
        success: true,
        message: 'Lấy danh sách đơn hàng kho thành công',
        data: []
      });
    }

    const orderIds = orders.map((order) => order.MaDonHang);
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
         sp.TonKho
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
      itemsMap.get(item.MaDonHang).push({
        MaChiTietDonHang: item.MaChiTietDonHang,
        MaSanPham: item.MaSanPham,
        TenSanPham: item.TenSanPham || 'Sản phẩm',
        Anh: item.AnhHienThi || null,
        AnhBienThe: item.AnhHienThi || null,
        DungLuong:
          item.DungLuong && String(item.DungLuong).trim() !== ''
            ? String(item.DungLuong).trim()
            : null,
        MauSac:
          item.MauSac && String(item.MauSac).trim() !== ''
            ? String(item.MauSac).trim()
            : null,
        SoLuong: Number(item.SoLuong),
        DonGia: Number(item.DonGia),
        TongGia: Number(item.TongGia || item.SoLuong * item.DonGia),
        TonKho: item.TonKho !== null && item.TonKho !== undefined ? Number(item.TonKho) : 0
      });
    });

    const formattedOrders = orders.map((order) => ({
      MaDonHang: order.MaDonHang,
      CodeDonHang: formatOrderCode(order.MaDonHang, order.NgayMuaHang),
      MaNguoiDung: order.MaNguoiDung,
      NgayMuaHang: order.NgayMuaHang,
      TenNguoiNhan: order.TenNguoiNhan,
      SoDienThoai: order.SoDienThoai,
      DiaChiGiaoHang: order.DiaChiGiaoHang,
      GhiChu:
        order.GhiChu && String(order.GhiChu).trim() !== ''
          ? String(order.GhiChu).trim()
          : null,
      TongTien: Number(order.TongTien),
      PhiShip: Number(order.PhiShip || 0),
      SoTienGiam: Number(order.SoTienGiam || 0),
      TrangThaiDonHang: normalizeOrderStatus(order.TrangThaiDonHang) || order.TrangThaiDonHang,
      chitietdonhang: itemsMap.get(order.MaDonHang) || []
    }));

    return res.status(200).json({
      success: true,
      message: 'Lấy danh sách đơn hàng kho thành công',
      data: formattedOrders
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Helper chuyển nấc trạng thái Kho nghiêm ngặt theo đúng thứ tự
 */
const transitionWarehouseOrderStage = async ({
  req,
  res,
  next,
  expectedStatus,
  nextStatus,
  successMessage,
  invalidMessage,
  afterCommit
}) => {
  let connection;
  try {
    const { id } = req.params;
    const orderId = Number(id);

    if (!id || !Number.isInteger(orderId) || orderId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Mã đơn hàng không hợp lệ'
      });
    }

    connection = await pool.getConnection();
    await connection.beginTransaction();

    const [orders] = await connection.query(
      `SELECT MaDonHang, NgayMuaHang, TrangThaiDonHang, TenNguoiNhan, SoDienThoai, DiaChiGiaoHang, TongTien
       FROM donhang
       WHERE MaDonHang = ?
       FOR UPDATE`,
      [orderId]
    );

    if (orders.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: 'Đơn hàng không tồn tại'
      });
    }

    const order = orders[0];
    const currentCanonicalStatus = normalizeOrderStatus(order.TrangThaiDonHang);

    if (currentCanonicalStatus !== expectedStatus) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: `${invalidMessage}. Trạng thái hiện tại: '${order.TrangThaiDonHang}'`
      });
    }

    await connection.query(
      `UPDATE donhang SET TrangThaiDonHang = ? WHERE MaDonHang = ?`,
      [nextStatus, orderId]
    );

    await connection.query(
      `UPDATE lichsumuahang SET TrangThai = ? WHERE MaDonHang = ?`,
      [nextStatus, orderId]
    );

    await connection.commit();

    const orderCode = formatOrderCode(orderId, order.NgayMuaHang);
    let extraData = {};
    if (typeof afterCommit === 'function') {
      try {
        extraData = (await afterCommit({ orderId, order, orderCode })) || {};
      } catch (hookErr) {
        console.error('[warehouseOrderController] Lỗi sau khi commit:', hookErr.message);
      }
    }

    return res.status(200).json({
      success: true,
      message: successMessage,
      data: {
        MaDonHang: orderId,
        CodeDonHang: orderCode,
        TrangThaiDonHang: nextStatus,
        ...extraData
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
 * 2. PUT /api/v1/warehouse/orders/:id/confirm (Vô hiệu hóa tác nghiệp tại Kho)
 * Quyền duyệt đơn mới từ 'ChoXacNhan' -> 'DaXacNhan' chỉ thuộc về Admin tại /admin/orders.
 * Kho không có quyền duyệt đơn mới.
 */
const confirmOrder = async (req, res) => {
  return res.status(403).json({
    success: false,
    message: 'Nhân viên Kho không có quyền duyệt đơn hàng mới. Quyền duyệt đơn mới (ChoXacNhan -> DaXacNhan) chỉ thuộc về Admin tại Quản lý đơn hàng (/admin/orders).'
  });
};

/**
 * 3. PUT /api/v1/warehouse/orders/:id/pack
 * Nhân viên Kho xác nhận bắt đầu đóng gói đơn hàng:
 * Chuyển TrangThaiDonHang từ 'DaXacNhan' -> 'DangDongGoi' (Hiện ở Tab "Sẵn sàng giao" của Kho)
 */
const packOrder = async (req, res, next) =>
  transitionWarehouseOrderStage({
    req,
    res,
    next,
    expectedStatus: ORDER_STATUS.DA_XAC_NHAN,
    nextStatus: ORDER_STATUS.DANG_DONG_GOI,
    successMessage: 'Cập nhật trạng thái đang đóng gói thành công',
    invalidMessage: `Chỉ có thể đóng gói đơn hàng ở trạng thái '${ORDER_STATUS.DA_XAC_NHAN}'`
  });

/**
 * 4. PUT /api/v1/warehouse/orders/:id/ship
 * Nhân viên Kho hoàn tất đóng gói và chuyển đơn hàng sang hàng chờ Shipper:
 * Chuyển TrangThaiDonHang từ 'DangDongGoi' -> 'ChoGiaoHang'.
 * Bắn thông báo tự động tới tài khoản Nhân viên giao hàng (MaVaiTro = 5).
 * Sau khi chuyển, đơn rời khỏi hàng đợi xử lý của Kho.
 */
const shipOrder = async (req, res, next) =>
  transitionWarehouseOrderStage({
    req,
    res,
    next,
    expectedStatus: ORDER_STATUS.DANG_DONG_GOI,
    nextStatus: ORDER_STATUS.CHO_GIAO_HANG,
    successMessage: 'Đã chuyển đơn hàng sang Sẵn sàng giao (ChoGiaoHang) và gửi thông báo cho Shipper!',
    invalidMessage: `Chỉ có thể chuyển Shipper đơn hàng ở trạng thái '${ORDER_STATUS.DANG_DONG_GOI}'`,
    afterCommit: async ({ orderId, order, orderCode }) => {
      const [[payRow]] = await pool.query(
        `SELECT COALESCE(
           (SELECT pt.TenPhuongThucThanhToan FROM thanhtoan tt JOIN phuongthucthanhtoan pt ON tt.MaPhuongThucThanhToan = pt.MaPhuongThucThanhToan WHERE tt.MaDonHang = ? ORDER BY tt.MaThanhToan DESC LIMIT 1),
           (SELECT pt.TenPhuongThucThanhToan FROM lichsumuahang lsm JOIN phuongthucthanhtoan pt ON lsm.MaPhuongThucThanhToan = pt.MaPhuongThucThanhToan WHERE lsm.MaDonHang = ? ORDER BY lsm.MaLichSuMuaHang DESC LIMIT 1),
           'COD'
         ) AS PhuongThucThanhToan`,
        [orderId, orderId]
      );

      const [detailRows] = await pool.query(
        `SELECT ct.SoLuong, ct.DungLuong, ct.MauSac, sp.TenSanPham, bt.MaSKU,
                bt.MauSac AS MauSacBienThe, bt.DungLuong AS DungLuongBienThe
         FROM chitietdonhang ct
         LEFT JOIN sanpham sp ON ct.MaSanPham = sp.MaSanPham
         LEFT JOIN sanpham_bienthe bt ON ct.MaBienThe = bt.MaBienThe
         WHERE ct.MaDonHang = ?
         ORDER BY ct.MaChiTietDonHang ASC`,
        [orderId]
      );

      const pttt = String(payRow?.PhuongThucThanhToan || 'COD').toUpperCase();
      const isCOD = !pttt.includes('VNPAY') && !pttt.includes('VN PAY') && !pttt.includes('ZALO');
      const codText = isCOD ? `Thu hộ COD: ${formatVND(order.TongTien)}` : `Đã thanh toán ${payRow?.PhuongThucThanhToan} (COD: 0đ)`;

      const totalQty = detailRows.reduce((sum, r) => sum + Number(r.SoLuong || 0), 0);
      const itemSummary = detailRows
        .slice(0, 2)
        .map((r) => {
          const label = formatVariantLabel(
            r.TenSanPham || 'Sản phẩm',
            r.MauSacBienThe || r.MauSac,
            r.DungLuongBienThe || r.DungLuong,
            r.MaSKU
          );
          return `${label} x${r.SoLuong}`;
        })
        .join(', ');

      const notification = await pushNotification({
        vaiTroNhan: 5,
        tieuDe: `Đơn hàng ${orderCode} sẵn sàng giao — chờ Shipper nhận đơn`,
        noiDung: `Kho đã đóng gói xong đơn ${orderCode} cho ${order.TenNguoiNhan || 'khách hàng'} (${order.DiaChiGiaoHang || 'Chưa có địa chỉ'}). ${totalQty} máy${itemSummary ? `: ${itemSummary}${detailRows.length > 2 ? ', ...' : ''}` : ''}. ${codText}.`,
        loaiThongBao: 'DonHang',
        lienKet: '/shipper/deliveries'
      });

      return {
        NotificationSent: Boolean(notification)
      };
    }
  });

/**
 * 5. PUT /api/v1/warehouse/orders/:id/deliver (Vô hiệu hóa tác nghiệp tại Kho)
 * Sau khi Kho chuyển đơn sang ChoGiaoHang, việc nhận giao và chốt hoàn tất giao hàng do Shipper (MaVaiTro = 5) xử lý.
 */
const deliverOrder = async (req, res) => {
  return res.status(403).json({
    success: false,
    message: 'Nhân viên Kho không có quyền hoàn tất đơn hàng. Sau khi chuyển Shipper, việc xác nhận giao hàng thành công do Nhân viên giao hàng (Shipper) xử lý.'
  });
};

module.exports = {
  getFulfillmentOrders,
  confirmOrder,
  packOrder,
  shipOrder,
  deliverOrder
};

