const { pool } = require('../../../config/db');
const { formatOrderCode } = require('../../utils/formatters');
const {
  ORDER_STATUS,
  normalizeOrderStatus,
  canTransitionOrderStatus
} = require('../../utils/orderStatus');
const { pushNotification } = require('../../utils/notificationHelper');
const {
  restoreOrderItemStock,
  formatVariantLabel,
  ensureOrderDeliveryColumns,
  resolveOrderPaymentStatus,
  syncCodOrderPaymentAsPaid
} = require('../../utils/variantStockHelper');

/**
 * 1. GET /api/v1/admin/orders
 * Lấy danh sách đơn hàng (MaDonHang, NgayMuaHang, TenNguoiNhan/KhachHang, TongTien, TrangThaiDonHang)
 * Không bao gồm chi tiết sản phẩm đã mua
 */
const getAllOrders = async (req, res, next) => {
  try {
    await ensureOrderDeliveryColumns(pool);
    const [rows] = await pool.query(
      `SELECT 
         d.MaDonHang,
         d.NgayMuaHang,
         COALESCE(d.TenNguoiNhan, u.TaiKhoan, 'Khách hàng') AS TenNguoiNhan,
         d.TongTien,
         d.PhiShip,
         d.SoTienGiam,
         d.SoDienThoai,
         d.DiaChiGiaoHang,
         d.GhiChu,
         d.TrangThaiDonHang,
         d.MaShipper,
         d.AnhBangChungGiao,
         d.NgayGiaoThanhCong,
         s.TaiKhoan AS TenShipper,
         COALESCE(
           (SELECT pt1.TenPhuongThucThanhToan FROM thanhtoan tt JOIN phuongthucthanhtoan pt1 ON tt.MaPhuongThucThanhToan = pt1.MaPhuongThucThanhToan WHERE tt.MaDonHang = d.MaDonHang ORDER BY tt.MaThanhToan DESC LIMIT 1),
           (SELECT pt2.TenPhuongThucThanhToan FROM lichsumuahang lsm JOIN phuongthucthanhtoan pt2 ON lsm.MaPhuongThucThanhToan = pt2.MaPhuongThucThanhToan WHERE lsm.MaDonHang = d.MaDonHang ORDER BY lsm.MaLichSuMuaHang DESC LIMIT 1),
           'COD'
         ) AS PhuongThucThanhToan,
         (SELECT tt.MaTrangThaiThanhToan FROM thanhtoan tt WHERE tt.MaDonHang = d.MaDonHang ORDER BY tt.MaThanhToan DESC LIMIT 1) AS MaTrangThaiThanhToan
       FROM donhang d
       LEFT JOIN nguoidung u ON d.MaNguoiDung = u.MaNguoiDung
       LEFT JOIN nguoidung s ON d.MaShipper = s.MaNguoiDung
       ORDER BY d.MaDonHang DESC`
    );

    const orderIds = rows.map((r) => r.MaDonHang);
    const vouchersMap = new Map();

    if (orderIds.length > 0) {
      const [voucherRows] = await pool.query(
        `SELECT
           dv.MaDonHang,
           dv.MaVoucher,
           dv.SoTienGiam,
           v.Code,
           v.NhomVoucher,
           v.LoaiGiam,
           v.GiaTriGiam,
           v.GiamToiDa
         FROM donhang_voucher dv
         LEFT JOIN voucher v ON dv.MaVoucher = v.MaVoucher
         WHERE dv.MaDonHang IN (?)`,
        [orderIds]
      );

      voucherRows.forEach((v) => {
        if (!vouchersMap.has(v.MaDonHang)) {
          vouchersMap.set(v.MaDonHang, []);
        }
        vouchersMap.get(v.MaDonHang).push({
          MaVoucher: v.MaVoucher,
          Code: v.Code || null,
          NhomVoucher: v.NhomVoucher || (v.LoaiGiam === 'freeship' ? 'FreeShip' : 'GiamGiaDon'),
          LoaiGiam: v.LoaiGiam || null,
          GiaTriGiam: v.GiaTriGiam !== null && v.GiaTriGiam !== undefined ? Number(v.GiaTriGiam) : 0,
          GiamToiDa: v.GiamToiDa !== null && v.GiamToiDa !== undefined ? Number(v.GiamToiDa) : null,
          SoTienGiam: Number(v.SoTienGiam || 0)
        });
      });
    }

    const orders = rows.map((row) => {
      const appliedList = vouchersMap.get(row.MaDonHang) || [];
      const soTienGiamDon = appliedList
        .filter((v) => v.NhomVoucher !== 'FreeShip')
        .reduce((sum, v) => sum + v.SoTienGiam, 0);
      const soTienGiamShip = appliedList
        .filter((v) => v.NhomVoucher === 'FreeShip')
        .reduce((sum, v) => sum + v.SoTienGiam, 0);
      const finalSoTienGiam = Math.max(Number(row.SoTienGiam || 0), soTienGiamDon + soTienGiamShip);

      return {
        MaDonHang: row.MaDonHang,
        CodeDonHang: formatOrderCode(row.MaDonHang, row.NgayMuaHang),
        NgayMuaHang: row.NgayMuaHang,
        TenNguoiNhan: row.TenNguoiNhan,
        KhachHang: row.TenNguoiNhan,
        SoDienThoai: row.SoDienThoai,
        DiaChiGiaoHang: row.DiaChiGiaoHang,
        GhiChu: row.GhiChu,
        TongTien: Number(row.TongTien),
        PhiShip: Number(row.PhiShip || 0),
        SoTienGiam: finalSoTienGiam,
        SoTienGiamDon: soTienGiamDon,
        SoTienGiamShip: soTienGiamShip,
        vouchers: appliedList,
        TrangThaiDonHang: row.TrangThaiDonHang,
        PhuongThucThanhToan: row.PhuongThucThanhToan || 'COD',
        TrangThaiThanhToan: resolveOrderPaymentStatus(
          row.PhuongThucThanhToan,
          row.MaTrangThaiThanhToan,
          row.TrangThaiDonHang
        ),
        MaShipper: row.MaShipper || null,
        TenShipper: row.TenShipper || null,
        AnhBangChungGiao: row.AnhBangChungGiao || null,
        NgayGiaoThanhCong: row.NgayGiaoThanhCong || null
      };
    });

    return res.status(200).json({
      success: true,
      message: 'Lấy danh sách đơn hàng thành công',
      data: orders
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 2. GET /api/v1/admin/orders/:id
 * Lấy chi tiết đơn hàng kèm danh sách sản phẩm (chitietdonhang + biến thể SKU)
 */
const getOrderDetail = async (req, res, next) => {
  try {
    await ensureOrderDeliveryColumns(pool);
    const { id } = req.params;
    const orderId = Number(id);

    if (isNaN(orderId)) {
      return res.status(400).json({
        success: false,
        message: 'Mã đơn hàng không hợp lệ'
      });
    }

    const [orders] = await pool.query(
      `SELECT 
         d.MaDonHang,
         d.NgayMuaHang,
         d.TrangThaiDonHang,
         d.MaVoucher,
         d.DiaChiGiaoHang,
         d.GhiChu,
         d.SoDienThoai,
         COALESCE(d.TenNguoiNhan, u.TaiKhoan, 'Khách hàng') AS TenNguoiNhan,
         d.TongTien,
         d.PhiShip,
         d.SoTienGiam,
         d.MaShipper,
         d.AnhBangChungGiao,
         d.NgayGiaoThanhCong,
         s.TaiKhoan AS TenShipper,
         s.SoDienThoai AS SoDienThoaiShipper,
         COALESCE(
           (SELECT pt1.TenPhuongThucThanhToan FROM thanhtoan tt JOIN phuongthucthanhtoan pt1 ON tt.MaPhuongThucThanhToan = pt1.MaPhuongThucThanhToan WHERE tt.MaDonHang = d.MaDonHang ORDER BY tt.MaThanhToan DESC LIMIT 1),
           pt.TenPhuongThucThanhToan
         ) AS PhuongThucThanhToan,
         (SELECT tt.MaTrangThaiThanhToan FROM thanhtoan tt WHERE tt.MaDonHang = d.MaDonHang ORDER BY tt.MaThanhToan DESC LIMIT 1) AS MaTrangThaiThanhToan,
         u.Email,
         u.TaiKhoan
       FROM donhang d
       LEFT JOIN nguoidung u ON d.MaNguoiDung = u.MaNguoiDung
       LEFT JOIN nguoidung s ON d.MaShipper = s.MaNguoiDung
       LEFT JOIN phuongthucthanhtoan pt ON pt.MaPhuongThucThanhToan = (
         SELECT lsm.MaPhuongThucThanhToan
         FROM lichsumuahang lsm
         WHERE lsm.MaDonHang = d.MaDonHang
         ORDER BY lsm.MaLichSuMuaHang DESC
         LIMIT 1
       )
       WHERE d.MaDonHang = ?`,
      [orderId]
    );

    if (orders.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Đơn hàng không tồn tại'
      });
    }

    const order = orders[0];

    const [items] = await pool.query(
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
         bt.MaSKU
       FROM chitietdonhang ct
       LEFT JOIN sanpham sp ON ct.MaSanPham = sp.MaSanPham
       LEFT JOIN sanpham_bienthe bt ON ct.MaBienThe = bt.MaBienThe
       WHERE ct.MaDonHang = ?
       ORDER BY ct.MaChiTietDonHang ASC`,
      [orderId]
    );

    const [voucherRows] = await pool.query(
      `SELECT
         dv.MaDonHang,
         dv.MaVoucher,
         dv.SoTienGiam,
         v.Code,
         v.NhomVoucher,
         v.LoaiGiam,
         v.GiaTriGiam,
         v.GiamToiDa
       FROM donhang_voucher dv
       LEFT JOIN voucher v ON dv.MaVoucher = v.MaVoucher
       WHERE dv.MaDonHang = ?`,
      [orderId]
    );

    const appliedVouchers = voucherRows.map((v) => ({
      MaVoucher: v.MaVoucher,
      Code: v.Code || null,
      NhomVoucher: v.NhomVoucher || (v.LoaiGiam === 'freeship' ? 'FreeShip' : 'GiamGiaDon'),
      LoaiGiam: v.LoaiGiam || null,
      GiaTriGiam: v.GiaTriGiam !== null && v.GiaTriGiam !== undefined ? Number(v.GiaTriGiam) : 0,
      GiamToiDa: v.GiamToiDa !== null && v.GiamToiDa !== undefined ? Number(v.GiamToiDa) : null,
      SoTienGiam: Number(v.SoTienGiam || 0)
    }));

    const soTienGiamDon = appliedVouchers
      .filter((v) => v.NhomVoucher !== 'FreeShip')
      .reduce((sum, v) => sum + v.SoTienGiam, 0);
    const soTienGiamShip = appliedVouchers
      .filter((v) => v.NhomVoucher === 'FreeShip')
      .reduce((sum, v) => sum + v.SoTienGiam, 0);
    const finalSoTienGiam = Math.max(Number(order.SoTienGiam || 0), soTienGiamDon + soTienGiamShip);

    const formattedItems = items.map((item) => ({
      MaChiTietDonHang: item.MaChiTietDonHang,
      MaSanPham: item.MaSanPham,
      MaBienThe: item.MaBienThe || null,
      MaSKU: item.MaSKU || null,
      TenSanPham: item.TenSanPham,
      Anh: item.AnhHienThi || null,
      AnhBienThe: item.AnhHienThi || null,
      DungLuong: item.DungLuong || null,
      MauSac: item.MauSac || null,
      SoLuong: Number(item.SoLuong),
      DonGia: Number(item.DonGia),
      TongGia: Number(item.TongGia)
    }));

    return res.status(200).json({
      success: true,
      message: 'Lấy chi tiết đơn hàng thành công',
      data: {
        MaDonHang: order.MaDonHang,
        CodeDonHang: formatOrderCode(order.MaDonHang, order.NgayMuaHang),
        NgayMuaHang: order.NgayMuaHang,
        TenNguoiNhan: order.TenNguoiNhan,
        KhachHang: order.TenNguoiNhan,
        Email: order.Email || null,
        TaiKhoan: order.TaiKhoan || null,
        SoDienThoai: order.SoDienThoai,
        DiaChiGiaoHang: order.DiaChiGiaoHang,
        GhiChu: order.GhiChu,
        MaVoucher: order.MaVoucher,
        PhuongThucThanhToan: order.PhuongThucThanhToan || 'COD',
        TrangThaiThanhToan: resolveOrderPaymentStatus(
          order.PhuongThucThanhToan,
          order.MaTrangThaiThanhToan,
          order.TrangThaiDonHang
        ),
        TongTien: Number(order.TongTien),
        PhiShip: Number(order.PhiShip || 0),
        SoTienGiam: finalSoTienGiam,
        SoTienGiamDon: soTienGiamDon,
        SoTienGiamShip: soTienGiamShip,
        vouchers: appliedVouchers,
        appliedVouchers,
        TrangThaiDonHang: order.TrangThaiDonHang,
        MaShipper: order.MaShipper || null,
        TenShipper: order.TenShipper || null,
        SoDienThoaiShipper: order.SoDienThoaiShipper || null,
        AnhBangChungGiao: order.AnhBangChungGiao || null,
        NgayGiaoThanhCong: order.NgayGiaoThanhCong || null,
        items: formattedItems,
        chitietdonhang: formattedItems
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 3. PUT /api/v1/admin/orders/:id/status
 * Cập nhật TrangThaiDonHang theo đúng thứ tự chuẩn:
 *   ChoXacNhan -> DaXacNhan -> DangDongGoi -> ChoGiaoHang -> DangGiao -> DaGiao (hoặc DaHuy / GiaoThatBai)
 * - Khi Admin xác nhận đơn (ChoXacNhan -> DaXacNhan): gửi thông báo tự động cho Kho (VaiTroNhan = 3).
 * - Khi Admin hủy đơn (-> DaHuy): hoàn trả TonKho theo đúng MaBienThe.
 */
const updateOrderStatus = async (req, res, next) => {
  let connection;
  try {
    await ensureOrderDeliveryColumns(pool);
    const { id } = req.params;
    const orderId = Number(id);

    if (!Number.isInteger(orderId) || orderId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Mã đơn hàng không hợp lệ'
      });
    }

    const { TrangThaiDonHang, trangThai } = req.body;
    const rawTarget = String(TrangThaiDonHang || trangThai || '').trim();

    if (!rawTarget) {
      return res.status(400).json({
        success: false,
        message: 'Trạng thái đơn hàng không được để trống'
      });
    }

    const targetStatus = normalizeOrderStatus(rawTarget);
    if (!targetStatus) {
      return res.status(400).json({
        success: false,
        message: `Trạng thái '${rawTarget}' không hợp lệ. Các trạng thái chuẩn: ChoThanhToan, ChoXacNhan, DaXacNhan, DangDongGoi, ChoGiaoHang, DangGiao, DaGiao, GiaoThatBai, DaHuy`
      });
    }

    connection = await pool.getConnection();
    await connection.beginTransaction();

    // Kiểm tra đơn hàng có tồn tại không & khóa dòng tránh xung đột đồng thời
    const [existing] = await connection.query(
      `SELECT MaDonHang, MaNguoiDung, TongTien, TrangThaiDonHang, MaVoucher, NgayMuaHang, TenNguoiNhan FROM donhang WHERE MaDonHang = ? FOR UPDATE`,
      [orderId]
    );

    if (existing.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: 'Đơn hàng không tồn tại'
      });
    }

    const order = existing[0];
    const currentCanonical = normalizeOrderStatus(order.TrangThaiDonHang);

    if (currentCanonical === ORDER_STATUS.CHO_THANH_TOAN && targetStatus !== ORDER_STATUS.DA_HUY) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: 'Đơn hàng chưa hoàn tất thanh toán trực tuyến (Chờ thanh toán). Quản trị viên không thể duyệt đơn chưa thanh toán.'
      });
    }

    const transition = canTransitionOrderStatus(order.TrangThaiDonHang, targetStatus);

    if (!transition.valid) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: transition.message
      });
    }

    // Cập nhật trạng thái đơn hàng ở cả `donhang` và `lichsumuahang`
    if (targetStatus === ORDER_STATUS.DA_GIAO) {
      await connection.query(
        `UPDATE donhang SET TrangThaiDonHang = ?, NgayGiaoThanhCong = COALESCE(NgayGiaoThanhCong, NOW()) WHERE MaDonHang = ?`,
        [targetStatus, orderId]
      );
      await syncCodOrderPaymentAsPaid(connection, {
        orderId,
        maNguoiDung: order.MaNguoiDung,
        tongTien: order.TongTien
      });
    } else {
      await connection.query(
        `UPDATE donhang SET TrangThaiDonHang = ? WHERE MaDonHang = ?`,
        [targetStatus, orderId]
      );
    }

    await connection.query(
      `UPDATE lichsumuahang SET TrangThai = ? WHERE MaDonHang = ?`,
      [targetStatus, orderId]
    );

    // Nếu chuyển từ trạng thái chưa hủy/chưa hoàn sang 'DaHuy' hoặc 'GiaoThatBai', hoàn trả tồn kho đúng theo MaBienThe & voucher
    const isRestorableCancel =
      (targetStatus === ORDER_STATUS.DA_HUY || targetStatus === ORDER_STATUS.GIAO_THAT_BAI) &&
      transition.fromStatus !== ORDER_STATUS.DA_HUY &&
      transition.fromStatus !== ORDER_STATUS.GIAO_THAT_BAI;

    if (isRestorableCancel) {
      const [items] = await connection.query(
        `SELECT MaSanPham, MaBienThe, SoLuong, DungLuong, MauSac FROM chitietdonhang WHERE MaDonHang = ?`,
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
          ghiChu: `Hoàn tồn do quản trị viên hủy đơn hàng #${orderId}`
        });
      }

      const [usedVouchers] = await connection.query(
        `SELECT MaVoucher FROM donhang_voucher WHERE MaDonHang = ?`,
        [orderId]
      );

      if (usedVouchers.length > 0) {
        const voucherIdsToRestore = usedVouchers.map((v) => v.MaVoucher);
        await connection.query(
          `UPDATE voucher SET SoLuong = SoLuong + 1 WHERE MaVoucher IN (?)`,
          [voucherIdsToRestore]
        );
      } else if (order.MaVoucher) {
        await connection.query(
          `UPDATE voucher SET SoLuong = SoLuong + 1 WHERE MaVoucher = ?`,
          [order.MaVoucher]
        );
      }
    }

    await connection.commit();

    // Khi Admin xác nhận đơn (ChoXacNhan -> DaXacNhan): bắn thông báo cho Kho (VaiTroNhan = 3)
    if (
      transition.fromStatus === ORDER_STATUS.CHO_XAC_NHAN &&
      targetStatus === ORDER_STATUS.DA_XAC_NHAN
    ) {
      const orderCode = formatOrderCode(orderId, order.NgayMuaHang);
      const [detailRows] = await pool.query(
        `SELECT ct.SoLuong, ct.DungLuong, ct.MauSac, sp.TenSanPham, bt.MaSKU,
                bt.MauSac AS MauSacBienThe, bt.DungLuong AS DungLuongBienThe
         FROM chitietdonhang ct
         JOIN sanpham sp ON ct.MaSanPham = sp.MaSanPham
         LEFT JOIN sanpham_bienthe bt ON ct.MaBienThe = bt.MaBienThe
         WHERE ct.MaDonHang = ?
         ORDER BY ct.MaChiTietDonHang ASC`,
        [orderId]
      );

      const totalQty = detailRows.reduce((sum, r) => sum + Number(r.SoLuong || 0), 0);
      const itemSummary = detailRows
        .slice(0, 3)
        .map((r) => {
          const label = formatVariantLabel(
            r.TenSanPham,
            r.MauSacBienThe || r.MauSac,
            r.DungLuongBienThe || r.DungLuong,
            r.MaSKU
          );
          return `${label}${r.MaSKU ? ` [${r.MaSKU}]` : ''} x${r.SoLuong}`;
        })
        .join(', ');

      await pushNotification({
        vaiTroNhan: 3,
        tieuDe: `Đơn hàng ${orderCode} đã được xác nhận - cần soạn hàng`,
        noiDung: `Admin đã xác nhận đơn hàng ${orderCode} của ${order.TenNguoiNhan || 'khách hàng'} (${totalQty} sản phẩm${itemSummary ? `: ${itemSummary}${detailRows.length > 3 ? ', ...' : ''}` : ''}). Vui lòng chuẩn bị đóng gói.`,
        loaiThongBao: 'DonHang',
        lienKet: '/warehouse/fulfillment'
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Cập nhật trạng thái đơn hàng thành công',
      data: {
        MaDonHang: orderId,
        TrangThaiDonHang: targetStatus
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
  getAllOrders,
  getOrderDetail,
  updateOrderStatus
};
