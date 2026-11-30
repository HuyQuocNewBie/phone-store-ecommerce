const cron = require('node-cron');
const { pool } = require('../../config/db');
const { ORDER_STATUS, STATUS_DB_GROUPS } = require('./orderStatus');
const { restoreOrderItemStock } = require('./variantStockHelper');

/**
 * Tự động hủy các đơn hàng ở trạng thái 'ChoThanhToan' ('Chờ thanh toán') quá hạn 30 phút.
 * - Cập nhật TrangThaiDonHang = 'DaHuy'
 * - Cập nhật lichsumuahang = 'DaHuy' (nếu có)
 * - Hoàn trả tồn kho cho sản phẩm (TonKho = TonKho + SoLuong)
 * - Nếu sản phẩm trước đó có TrangThai = 'HetHang' mà TonKho > 0 -> chuyển về 'DangBan'
 * - Ghi log vào lichsutonkho với LoaiBienDong = 'HuyDon'
 * - Hoàn lại lượt sử dụng voucher (nếu có)
 */
const cancelExpiredOrders = async () => {
  try {
    const waitingPaymentStatuses = STATUS_DB_GROUPS[ORDER_STATUS.CHO_THANH_TOAN];

    // 1. Tìm các đơn hàng 'ChoThanhToan' / 'Chờ thanh toán' đã quá 30 phút
    const [expiredOrders] = await pool.query(
      `SELECT MaDonHang, MaVoucher, NgayMuaHang 
       FROM donhang 
       WHERE TrangThaiDonHang IN (?) 
         AND NgayMuaHang < NOW() - INTERVAL 30 MINUTE`,
      [waitingPaymentStatuses]
    );

    if (!expiredOrders || expiredOrders.length === 0) {
      return;
    }

    console.log(`[CronJob] Phát hiện ${expiredOrders.length} đơn hàng quá hạn thanh toán (> 30 phút). Bắt đầu xử lý...`);

    // 2. Xử lý từng đơn hàng quá hạn trong transaction riêng biệt
    for (const order of expiredOrders) {
      let connection;
      try {
        connection = await pool.getConnection();
        await connection.beginTransaction();

        // Cập nhật trạng thái đơn hàng thành 'DaHuy'
        await connection.query(
          `UPDATE donhang SET TrangThaiDonHang = ? WHERE MaDonHang = ?`,
          [ORDER_STATUS.DA_HUY, order.MaDonHang]
        );

        // Cập nhật bảng lichsumuahang nếu có
        await connection.query(
          `UPDATE lichsumuahang SET TrangThai = ? WHERE MaDonHang = ?`,
          [ORDER_STATUS.DA_HUY, order.MaDonHang]
        );

        // Lấy chi tiết các sản phẩm của đơn hàng để hoàn trả kho theo đúng MaBienThe
        const [items] = await connection.query(
          `SELECT MaSanPham, MaBienThe, SoLuong, DungLuong, MauSac FROM chitietdonhang WHERE MaDonHang = ?`,
          [order.MaDonHang]
        );

        for (const item of items) {
          await restoreOrderItemStock(connection, {
            maSanPham: item.MaSanPham,
            maBienThe: item.MaBienThe,
            dungLuong: item.DungLuong,
            mauSac: item.MauSac,
            soLuong: item.SoLuong,
            maThamChieu: order.MaDonHang,
            ghiChu: `Tự động hủy đơn hàng quá hạn thanh toán #${order.MaDonHang}`
          });
        }

        // Hoàn trả toàn bộ voucher đã áp dụng (donhang_voucher hoặc fallback MaVoucher)
        const [usedVouchers] = await connection.query(
          `SELECT MaVoucher FROM donhang_voucher WHERE MaDonHang = ?`,
          [order.MaDonHang]
        );
        if (usedVouchers.length > 0) {
          const voucherIds = usedVouchers.map((v) => v.MaVoucher);
          await connection.query(
            `UPDATE voucher SET SoLuong = SoLuong + 1 WHERE MaVoucher IN (?)`,
            [voucherIds]
          );
        } else if (order.MaVoucher) {
          await connection.query(
            `UPDATE voucher SET SoLuong = SoLuong + 1 WHERE MaVoucher = ?`,
            [order.MaVoucher]
          );
        }

        await connection.commit();
        console.log(`[CronJob] Đã hủy thành công đơn hàng #${order.MaDonHang} và hoàn tồn kho.`);
      } catch (orderError) {
        if (connection) {
          await connection.rollback();
        }
        console.error(`[CronJob] Lỗi khi xử lý hủy đơn hàng #${order.MaDonHang}:`, orderError.message);
      } finally {
        if (connection) {
          connection.release();
        }
      }
    }
  } catch (error) {
    console.error('[CronJob] Lỗi khi truy vấn đơn hàng hết hạn:', error.message);
  }
};

/**
 * Khởi tạo Cron Job chạy định kỳ mỗi 15 phút
 */
const initCronJobs = () => {
  cron.schedule('*/15 * * * *', async () => {
    console.log('[CronJob] Bắt đầu quét đơn hàng quá hạn thanh toán...');
    await cancelExpiredOrders();
  });

  console.log('[CronJob] Đã đăng ký cron job tự động hủy đơn hàng treo (chạy mỗi 15 phút: */15 * * * *)');
};

module.exports = {
  initCronJobs,
  cancelExpiredOrders
};

