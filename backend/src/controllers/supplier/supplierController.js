const { pool } = require('../../../config/db');
const { pushNotification } = require('../../utils/notificationHelper');

const VALID_PO_STATUSES = [
  'ChoNCCXacNhan',
  'NCCDaXacNhan',
  'NCCDangGiao',
  'NCCDaGiaoKho',
  'DaNhapKho',
  'TuChoi'
];

const formatPOCode = (id) => `PO-${String(id).padStart(4, '0')}`;

const formatCurrencyVND = (amount) => {
  const num = Number(amount) || 0;
  return `${Math.round(num).toLocaleString('vi-VN')} ₫`;
};

/**
 * Tra cứu thông tin tài khoản Nhà cung cấp (MaVaiTro = 4) & MaNhaCungCap từ CSDL
 */
const resolveSupplierContext = async (req, dbConn = pool) => {
  const userId = Number(req.user?.MaNguoiDung || req.user?.id);
  if (!Number.isInteger(userId) || userId <= 0) {
    return {
      errorStatus: 401,
      errorMessage: 'Không xác định được tài khoản Nhà cung cấp đang đăng nhập'
    };
  }

  const [rows] = await dbConn.query(
    `SELECT
       nd.MaNguoiDung,
       nd.TaiKhoan,
       nd.Email,
       nd.SoDienThoai,
       nd.MaVaiTro,
       nd.MaNhaCungCap,
       ncc.TenNhaCungCap AS TenNhaCungCap,
       ncc.MaSoThue AS MaSoThueNCC,
       ncc.NguoiLienHe AS NguoiLienHeNCC,
       ncc.DiaChi AS DiaChiNCC,
       ncc.SoDienThoai AS SoDienThoaiNCC,
       ncc.Email AS EmailNCC
     FROM nguoidung nd
     LEFT JOIN nhacungcap ncc ON nd.MaNhaCungCap = ncc.MaNhaCungCap
     WHERE nd.MaNguoiDung = ?
     LIMIT 1`,
    [userId]
  );

  if (rows.length === 0) {
    return {
      errorStatus: 401,
      errorMessage: 'Tài khoản không tồn tại trên hệ thống'
    };
  }

  const account = rows[0];
  if (Number(account.MaVaiTro) !== 4) {
    return {
      errorStatus: 403,
      errorMessage: 'Chỉ tài khoản Nhà cung cấp (MaVaiTro = 4) mới có quyền truy cập'
    };
  }

  const dbSupplierId = Number(account.MaNhaCungCap);
  const tokenSupplierId = Number(req.user?.MaNhaCungCap);
  const maNhaCungCap =
    Number.isInteger(dbSupplierId) && dbSupplierId > 0
      ? dbSupplierId
      : Number.isInteger(tokenSupplierId) && tokenSupplierId > 0
      ? tokenSupplierId
      : null;

  if (!maNhaCungCap) {
    return {
      errorStatus: 403,
      errorMessage: 'Tài khoản Nhà cung cấp chưa được liên kết với đơn vị cung ứng (MaNhaCungCap)'
    };
  }

  if (req.user) {
    req.user.MaNhaCungCap = maNhaCungCap;
  }

  return {
    supplier: {
      MaNguoiDung: account.MaNguoiDung,
      TaiKhoan: account.TaiKhoan,
      Email: account.Email,
      SoDienThoai: account.SoDienThoai || null,
      MaNhaCungCap: maNhaCungCap,
      TenNhaCungCap: account.TenNhaCungCap || `Nhà cung cấp #${maNhaCungCap}`,
      MaSoThueNCC: account.MaSoThueNCC || null,
      NguoiLienHeNCC: account.NguoiLienHeNCC || null,
      DiaChiNCC: account.DiaChiNCC || null,
      SoDienThoaiNCC: account.SoDienThoaiNCC || null,
      EmailNCC: account.EmailNCC || null
    }
  };
};

/**
 * Helper tải đầy đủ 1 đơn đặt hàng NCC (header + chi tiết biến thể)
 */
const fetchFormattedSupplierOrder = async (orderId, maNhaCungCap, dbConn = pool) => {
  const [poRows] = await dbConn.query(
    `SELECT
       po.MaDonDatHang,
       po.MaNhaCungCap,
       po.MaAdminTao,
       po.TrangThai,
       po.SoHoaDonNCC,
       po.AnhHoaDonNCC,
       po.GhiChuNCC,
       po.GhiChuAdmin,
       po.NgayTao,
       ncc.TenNhaCungCap AS TenNhaCungCap,
       ncc.MaSoThue AS MaSoThueNCC,
       ncc.NguoiLienHe AS NguoiLienHeNCC,
       ncc.SoDienThoai AS SoDienThoaiNCC,
       ncc.Email AS EmailNCC,
       ncc.DiaChi AS DiaChiNCC,
       nd.TaiKhoan AS TenAdminTao,
       nd.Email AS EmailAdminTao
     FROM dondathang_ncc po
     INNER JOIN nhacungcap ncc ON po.MaNhaCungCap = ncc.MaNhaCungCap
     LEFT JOIN nguoidung nd ON po.MaAdminTao = nd.MaNguoiDung
     WHERE po.MaDonDatHang = ? AND po.MaNhaCungCap = ?
     LIMIT 1`,
    [orderId, maNhaCungCap]
  );

  if (poRows.length === 0) return null;

  const row = poRows[0];
  const [detailRows] = await dbConn.query(
    `SELECT
       ct.MaCT,
       ct.MaDonDatHang,
       ct.MaBienThe,
       ct.SoLuongDat,
       ct.DonGiaNhap,
       ct.SoLuongThucNhan,
       ct.SoLuongDatYeuCau,
       ct.SoLuongLoi,
       bt.MaSanPham,
       bt.MaSKU,
       bt.MauSac,
       bt.DungLuong,
       bt.AnhBienThe,
       bt.GiaBan,
       bt.GiaNhapGanNhat,
       sp.TenSanPham,
       sp.Anh AS AnhSanPham
     FROM chitiet_dondathang_ncc ct
     INNER JOIN sanpham_bienthe bt ON ct.MaBienThe = bt.MaBienThe
     INNER JOIN sanpham sp ON bt.MaSanPham = sp.MaSanPham
     WHERE ct.MaDonDatHang = ?
     ORDER BY ct.MaCT ASC`,
    [orderId]
  );

  const chiTiet = detailRows.map((item) => {
    const soLuongDat = Number(item.SoLuongDat) || 0;
    const donGiaNhap = Number(item.DonGiaNhap) || 0;
    return {
      MaCT: item.MaCT,
      MaDonDatHang: item.MaDonDatHang,
      MaBienThe: item.MaBienThe,
      MaSanPham: item.MaSanPham,
      TenSanPham: item.TenSanPham,
      MaSKU: item.MaSKU,
      MauSac: item.MauSac || null,
      DungLuong: item.DungLuong || null,
      Anh: item.AnhBienThe || item.AnhSanPham || null,
      SoLuongDat: soLuongDat,
      DonGiaNhap: donGiaNhap,
      ThanhTien: soLuongDat * donGiaNhap,
      SoLuongThucNhan: Number(item.SoLuongThucNhan) || 0,
      SoLuongDatYeuCau: Number(item.SoLuongDatYeuCau) || 0,
      SoLuongLoi: Number(item.SoLuongLoi) || 0,
      GiaBan: Number(item.GiaBan) || 0,
      GiaNhapGanNhat: Number(item.GiaNhapGanNhat) || 0
    };
  });

  const tongSoLuongDat = chiTiet.reduce((sum, i) => sum + i.SoLuongDat, 0);
  const tongGiaTri = chiTiet.reduce((sum, i) => sum + i.ThanhTien, 0);

  return {
    MaDonDatHang: row.MaDonDatHang,
    MaPO: formatPOCode(row.MaDonDatHang),
    MaNhaCungCap: row.MaNhaCungCap,
    TenNhaCungCap: row.TenNhaCungCap,
    MaSoThueNCC: row.MaSoThueNCC || null,
    NguoiLienHeNCC: row.NguoiLienHeNCC || null,
    SoDienThoaiNCC: row.SoDienThoaiNCC || null,
    EmailNCC: row.EmailNCC || null,
    DiaChiNCC: row.DiaChiNCC || null,
    MaAdminTao: row.MaAdminTao || null,
    TenAdminTao: row.TenAdminTao || 'SmartZone Admin',
    EmailAdminTao: row.EmailAdminTao || null,
    TrangThai: row.TrangThai,
    SoHoaDonNCC: row.SoHoaDonNCC || null,
    AnhHoaDonNCC: row.AnhHoaDonNCC || null,
    GhiChuNCC: row.GhiChuNCC || null,
    GhiChuAdmin: row.GhiChuAdmin || null,
    NgayTao: row.NgayTao,
    SoMatHang: chiTiet.length,
    TongSoLuongDat: tongSoLuongDat,
    TongGiaTri: tongGiaTri,
    ChiTiet: chiTiet
  };
};

/**
 * 1. GET /api/v1/supplier/orders
 * Lấy danh sách đơn đặt hàng (dondathang_ncc) gửi riêng cho MaNhaCungCap của tài khoản đang đăng nhập
 */
const getSupplierOrders = async (req, res, next) => {
  try {
    const { supplier, errorStatus, errorMessage } = await resolveSupplierContext(req);
    if (!supplier) {
      return res.status(errorStatus).json({
        success: false,
        message: errorMessage
      });
    }

    const rawStatus = String(req.query.status || req.query.trangThai || 'ALL').trim();
    const rawSearch = String(req.query.search || '').trim().toLowerCase();

    const conditions = ['po.MaNhaCungCap = ?'];
    const params = [req.user.MaNhaCungCap];

    if (rawStatus !== 'ALL' && VALID_PO_STATUSES.includes(rawStatus)) {
      conditions.push('po.TrangThai = ?');
      params.push(rawStatus);
    }

    const whereSql = `WHERE ${conditions.join(' AND ')}`;

    const [poRows] = await pool.query(
      `SELECT
         po.MaDonDatHang,
         po.MaNhaCungCap,
         po.MaAdminTao,
         po.TrangThai,
         po.SoHoaDonNCC,
         po.AnhHoaDonNCC,
         po.GhiChuNCC,
         po.GhiChuAdmin,
         po.NgayTao,
         ncc.TenNhaCungCap AS TenNhaCungCap,
         ncc.MaSoThue AS MaSoThueNCC,
         ncc.NguoiLienHe AS NguoiLienHeNCC,
         ncc.SoDienThoai AS SoDienThoaiNCC,
         ncc.Email AS EmailNCC,
         ncc.DiaChi AS DiaChiNCC,
         nd.TaiKhoan AS TenAdminTao,
         nd.Email AS EmailAdminTao
       FROM dondathang_ncc po
       INNER JOIN nhacungcap ncc ON po.MaNhaCungCap = ncc.MaNhaCungCap
       LEFT JOIN nguoidung nd ON po.MaAdminTao = nd.MaNguoiDung
       ${whereSql}
       ORDER BY po.NgayTao DESC, po.MaDonDatHang DESC`,
      params
    );

    const poIds = poRows.map((row) => row.MaDonDatHang);
    const itemsByPoId = new Map();

    if (poIds.length > 0) {
      const [detailRows] = await pool.query(
        `SELECT
           ct.MaCT,
           ct.MaDonDatHang,
           ct.MaBienThe,
           ct.SoLuongDat,
           ct.DonGiaNhap,
           ct.SoLuongThucNhan,
           ct.SoLuongDatYeuCau,
           ct.SoLuongLoi,
           bt.MaSanPham,
           bt.MaSKU,
           bt.MauSac,
           bt.DungLuong,
           bt.AnhBienThe,
           bt.GiaBan,
           bt.GiaNhapGanNhat,
           sp.TenSanPham,
           sp.Anh AS AnhSanPham
         FROM chitiet_dondathang_ncc ct
         INNER JOIN sanpham_bienthe bt ON ct.MaBienThe = bt.MaBienThe
         INNER JOIN sanpham sp ON bt.MaSanPham = sp.MaSanPham
         WHERE ct.MaDonDatHang IN (?)
         ORDER BY ct.MaCT ASC`,
        [poIds]
      );

      for (const item of detailRows) {
        const soLuongDat = Number(item.SoLuongDat) || 0;
        const donGiaNhap = Number(item.DonGiaNhap) || 0;
        const formattedItem = {
          MaCT: item.MaCT,
          MaDonDatHang: item.MaDonDatHang,
          MaBienThe: item.MaBienThe,
          MaSanPham: item.MaSanPham,
          TenSanPham: item.TenSanPham,
          MaSKU: item.MaSKU,
          MauSac: item.MauSac || null,
          DungLuong: item.DungLuong || null,
          Anh: item.AnhBienThe || item.AnhSanPham || null,
          SoLuongDat: soLuongDat,
          DonGiaNhap: donGiaNhap,
          ThanhTien: soLuongDat * donGiaNhap,
          SoLuongThucNhan: Number(item.SoLuongThucNhan) || 0,
          SoLuongDatYeuCau: Number(item.SoLuongDatYeuCau) || 0,
          SoLuongLoi: Number(item.SoLuongLoi) || 0,
          GiaBan: Number(item.GiaBan) || 0,
          GiaNhapGanNhat: Number(item.GiaNhapGanNhat) || 0
        };

        if (!itemsByPoId.has(item.MaDonDatHang)) {
          itemsByPoId.set(item.MaDonDatHang, []);
        }
        itemsByPoId.get(item.MaDonDatHang).push(formattedItem);
      }
    }

    let data = poRows.map((row) => {
      const chiTiet = itemsByPoId.get(row.MaDonDatHang) || [];
      const tongSoLuongDat = chiTiet.reduce((sum, i) => sum + i.SoLuongDat, 0);
      const tongGiaTri = chiTiet.reduce((sum, i) => sum + i.ThanhTien, 0);

      return {
        MaDonDatHang: row.MaDonDatHang,
        MaPO: formatPOCode(row.MaDonDatHang),
        MaNhaCungCap: row.MaNhaCungCap,
        TenNhaCungCap: row.TenNhaCungCap,
        MaSoThueNCC: row.MaSoThueNCC || null,
        NguoiLienHeNCC: row.NguoiLienHeNCC || null,
        SoDienThoaiNCC: row.SoDienThoaiNCC || null,
        EmailNCC: row.EmailNCC || null,
        DiaChiNCC: row.DiaChiNCC || null,
        MaAdminTao: row.MaAdminTao || null,
        TenAdminTao: row.TenAdminTao || 'SmartZone Admin',
        EmailAdminTao: row.EmailAdminTao || null,
        TrangThai: row.TrangThai,
        SoHoaDonNCC: row.SoHoaDonNCC || null,
        AnhHoaDonNCC: row.AnhHoaDonNCC || null,
        GhiChuNCC: row.GhiChuNCC || null,
        GhiChuAdmin: row.GhiChuAdmin || null,
        NgayTao: row.NgayTao,
        SoMatHang: chiTiet.length,
        TongSoLuongDat: tongSoLuongDat,
        TongGiaTri: tongGiaTri,
        ChiTiet: chiTiet
      };
    });

    if (rawSearch) {
      data = data.filter((po) => {
        const matchHeader =
          po.MaPO.toLowerCase().includes(rawSearch) ||
          String(po.MaDonDatHang).includes(rawSearch) ||
          (po.SoHoaDonNCC || '').toLowerCase().includes(rawSearch) ||
          (po.GhiChuAdmin || '').toLowerCase().includes(rawSearch) ||
          (po.GhiChuNCC || '').toLowerCase().includes(rawSearch);

        if (matchHeader) return true;

        return po.ChiTiet.some(
          (item) =>
            (item.TenSanPham || '').toLowerCase().includes(rawSearch) ||
            (item.MaSKU || '').toLowerCase().includes(rawSearch) ||
            (item.MauSac || '').toLowerCase().includes(rawSearch) ||
            (item.DungLuong || '').toLowerCase().includes(rawSearch)
        );
      });
    }

    // Thống kê số lượng đơn theo trạng thái dành riêng cho NCC hiện tại
    const [statRows] = await pool.query(
      `SELECT TrangThai, COUNT(*) AS cnt
       FROM dondathang_ncc
       WHERE MaNhaCungCap = ?
       GROUP BY TrangThai`,
      [req.user.MaNhaCungCap]
    );

    const summary = {
      ALL: 0,
      ChoNCCXacNhan: 0,
      NCCDaXacNhan: 0,
      NCCDangGiao: 0,
      NCCDaGiaoKho: 0,
      DaNhapKho: 0,
      TuChoi: 0
    };

    for (const r of statRows) {
      const cnt = Number(r.cnt) || 0;
      summary.ALL += cnt;
      if (Object.prototype.hasOwnProperty.call(summary, r.TrangThai)) {
        summary[r.TrangThai] = cnt;
      }
    }

    return res.status(200).json({
      success: true,
      message: 'Lấy danh sách đơn đặt hàng của nhà cung cấp thành công',
      supplier,
      summary,
      data
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 2. PUT /api/v1/supplier/orders/:id/confirm
 * Nhà cung cấp bấm Xác nhận đơn hàng:
 * - Cho phép cập nhật lại đơn giá báo giá thực tế (DonGiaNhap) cho từng dòng sản phẩm (items / ChiTiet)
 * - Cho phép nhập ghi chú xác nhận (GhiChuNCC)
 * - Chuyển trạng thái từ ChoNCCXacNhan -> NCCDaXacNhan
 */
const confirmSupplierOrder = async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const orderId = Number(req.params.id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Mã đơn đặt hàng không hợp lệ'
      });
    }

    const { supplier, errorStatus, errorMessage } = await resolveSupplierContext(req, connection);
    if (!supplier) {
      return res.status(errorStatus).json({
        success: false,
        message: errorMessage
      });
    }

    const rawItems = req.body.items ?? req.body.ChiTiet ?? req.body.chiTiet;
    const rawNote = req.body.GhiChuNCC ?? req.body.ghiChuNCC ?? req.body.ghiChu ?? '';
    const ghiChuNCC = String(rawNote || '').trim() || null;

    await connection.beginTransaction();

    const [poRows] = await connection.query(
      `SELECT MaDonDatHang, MaNhaCungCap, TrangThai, GhiChuNCC
       FROM dondathang_ncc
       WHERE MaDonDatHang = ? AND MaNhaCungCap = ?
       FOR UPDATE`,
      [orderId, supplier.MaNhaCungCap]
    );

    if (poRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy đơn đặt hàng hoặc đơn không thuộc Nhà cung cấp của bạn'
      });
    }

    const po = poRows[0];
    if (po.TrangThai !== 'ChoNCCXacNhan') {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: `Chỉ có thể xác nhận đơn ở trạng thái 'ChoNCCXacNhan' (trạng thái hiện tại: ${po.TrangThai})`
      });
    }

    let priceUpdatedCount = 0;

    if (Array.isArray(rawItems) && rawItems.length > 0) {
      const [existingDetails] = await connection.query(
        `SELECT MaCT, MaBienThe, DonGiaNhap
         FROM chitiet_dondathang_ncc
         WHERE MaDonDatHang = ?`,
        [orderId]
      );

      const byMaCT = new Map(existingDetails.map((d) => [Number(d.MaCT), d]));
      const byMaBienThe = new Map(existingDetails.map((d) => [Number(d.MaBienThe), d]));

      for (let idx = 0; idx < rawItems.length; idx += 1) {
        const row = rawItems[idx] || {};
        const maCT = row.MaCT !== undefined && row.MaCT !== null ? Number(row.MaCT) : null;
        const maBienThe =
          row.MaBienThe !== undefined && row.MaBienThe !== null
            ? Number(row.MaBienThe)
            : row.maBienThe !== undefined && row.maBienThe !== null
            ? Number(row.maBienThe)
            : null;
        const donGiaNhap = Number(row.DonGiaNhap ?? row.donGiaNhap);

        if (!Number.isFinite(donGiaNhap) || donGiaNhap <= 0) {
          await connection.rollback();
          return res.status(400).json({
            success: false,
            message: `Dòng #${idx + 1}: Đơn giá báo giá thực tế phải là số dương lớn hơn 0`
          });
        }

        const matchedDetail =
          (maCT && byMaCT.get(maCT)) || (maBienThe && byMaBienThe.get(maBienThe)) || null;

        if (!matchedDetail) {
          await connection.rollback();
          return res.status(400).json({
            success: false,
            message: `Dòng #${idx + 1}: Không tìm thấy chi tiết sản phẩm tương ứng trong đơn đặt hàng`
          });
        }

        if (Number(matchedDetail.DonGiaNhap) !== donGiaNhap) {
          await connection.query(
            `UPDATE chitiet_dondathang_ncc
             SET DonGiaNhap = ?
             WHERE MaCT = ? AND MaDonDatHang = ?`,
            [donGiaNhap, matchedDetail.MaCT, orderId]
          );
          priceUpdatedCount += 1;
        }
      }
    }

    await connection.query(
      `UPDATE dondathang_ncc
       SET TrangThai = 'NCCDaXacNhan',
           GhiChuNCC = ?
       WHERE MaDonDatHang = ? AND MaNhaCungCap = ?`,
      [ghiChuNCC, orderId, supplier.MaNhaCungCap]
    );

    await connection.commit();

    const updatedOrder = await fetchFormattedSupplierOrder(orderId, supplier.MaNhaCungCap);
    const poCode = formatPOCode(orderId);

    const priceNote =
      priceUpdatedCount > 0
        ? ` (đã cập nhật báo giá thực tế ${priceUpdatedCount} dòng, tổng mới ${formatCurrencyVND(updatedOrder?.TongGiaTri || 0)})`
        : ` (tổng trị giá ${formatCurrencyVND(updatedOrder?.TongGiaTri || 0)})`;

    await pushNotification({
      vaiTroNhan: 1,
      tieuDe: `${supplier.TenNhaCungCap} đã xác nhận đơn ${poCode}`,
      noiDung: `Nhà cung cấp ${supplier.TenNhaCungCap} đã xác nhận đơn đặt hàng ${poCode}${priceNote}.${ghiChuNCC ? ` Ghi chú NCC: ${ghiChuNCC}` : ''}`,
      loaiThongBao: 'KhoVan',
      lienKet: '/admin/purchase-orders'
    });

    return res.status(200).json({
      success: true,
      message: `Xác nhận đơn đặt hàng ${poCode} thành công`,
      data: updatedOrder
    });
  } catch (error) {
    try {
      await connection.rollback();
    } catch (_) {
      // ignore rollback error
    }
    next(error);
  } finally {
    connection.release();
  }
};

/**
 * 3. PUT /api/v1/supplier/orders/:id/prepare
 * Chuyển trạng thái từ NCCDaXacNhan -> NCCDangGiao (Đang chuẩn bị & vận chuyển hàng tới kho SmartZone)
 */
const prepareSupplierOrder = async (req, res, next) => {
  try {
    const orderId = Number(req.params.id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Mã đơn đặt hàng không hợp lệ'
      });
    }

    const { supplier, errorStatus, errorMessage } = await resolveSupplierContext(req);
    if (!supplier) {
      return res.status(errorStatus).json({
        success: false,
        message: errorMessage
      });
    }

    const [poRows] = await pool.query(
      `SELECT MaDonDatHang, MaNhaCungCap, TrangThai, GhiChuNCC
       FROM dondathang_ncc
       WHERE MaDonDatHang = ? AND MaNhaCungCap = ?
       LIMIT 1`,
      [orderId, supplier.MaNhaCungCap]
    );

    if (poRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy đơn đặt hàng hoặc đơn không thuộc Nhà cung cấp của bạn'
      });
    }

    const po = poRows[0];
    if (po.TrangThai !== 'NCCDaXacNhan') {
      return res.status(400).json({
        success: false,
        message: `Chỉ có thể chuyển sang chuẩn bị & giao hàng khi đơn ở trạng thái 'NCCDaXacNhan' (hiện tại: ${po.TrangThai})`
      });
    }

    const hasIncomingNote =
      req.body &&
      (req.body.GhiChuNCC !== undefined ||
        req.body.ghiChuNCC !== undefined ||
        req.body.ghiChu !== undefined);
    const incomingNote = hasIncomingNote
      ? String(req.body.GhiChuNCC ?? req.body.ghiChuNCC ?? req.body.ghiChu ?? '').trim()
      : null;
    const nextNote = incomingNote ? incomingNote : po.GhiChuNCC;

    await pool.query(
      `UPDATE dondathang_ncc
       SET TrangThai = 'NCCDangGiao',
           GhiChuNCC = ?
       WHERE MaDonDatHang = ? AND MaNhaCungCap = ?`,
      [nextNote, orderId, supplier.MaNhaCungCap]
    );

    const updatedOrder = await fetchFormattedSupplierOrder(orderId, supplier.MaNhaCungCap);
    const poCode = formatPOCode(orderId);

    return res.status(200).json({
      success: true,
      message: `Đơn ${poCode} đã chuyển sang trạng thái Đang chuẩn bị & vận chuyển tới kho SmartZone`,
      data: updatedOrder
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 4. PUT /api/v1/supplier/orders/:id/deliver
 * Nhà cung cấp bấm Giao hàng & Gửi chứng từ:
 * - Bắt buộc nhập SoHoaDonNCC (Số hóa đơn / Phiếu giao hàng)
 * - Bắt buộc Upload AnhHoaDonNCC (ảnh chụp hóa đơn / phiếu xuất kho)
 * - Chuyển trạng thái từ NCCDangGiao -> NCCDaGiaoKho
 * - Bắn thông báo cho Nhân viên Kho (MaVaiTro = 3)
 */
const deliverSupplierOrder = async (req, res, next) => {
  try {
    const orderId = Number(req.params.id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Mã đơn đặt hàng không hợp lệ'
      });
    }

    const { supplier, errorStatus, errorMessage } = await resolveSupplierContext(req);
    if (!supplier) {
      return res.status(errorStatus).json({
        success: false,
        message: errorMessage
      });
    }

    const rawInvoiceNo = req.body?.SoHoaDonNCC ?? req.body?.soHoaDonNCC ?? '';
    const soHoaDonNCC = String(rawInvoiceNo || '').trim();

    if (!soHoaDonNCC) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập Số hóa đơn / Phiếu giao hàng (SoHoaDonNCC)'
      });
    }

    if (soHoaDonNCC.length > 100) {
      return res.status(400).json({
        success: false,
        message: 'Số hóa đơn / Phiếu giao hàng không được vượt quá 100 ký tự'
      });
    }

    // Lấy đường dẫn ảnh chứng từ từ file upload Cloudinary hoặc URL gửi trong body
    const uploadedUrl = req.file?.path || null;
    const bodyImageUrl = String(req.body?.AnhHoaDonNCC ?? req.body?.anhHoaDonNCC ?? '').trim();
    const anhHoaDonNCC = uploadedUrl || bodyImageUrl;

    if (!anhHoaDonNCC) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng tải lên ảnh chụp hóa đơn / phiếu xuất kho (AnhHoaDonNCC)'
      });
    }

    if (anhHoaDonNCC.length > 255) {
      return res.status(400).json({
        success: false,
        message: 'Đường dẫn ảnh hóa đơn vượt quá độ dài tối đa (255 ký tự)'
      });
    }

    const [poRows] = await pool.query(
      `SELECT MaDonDatHang, MaNhaCungCap, TrangThai, GhiChuNCC
       FROM dondathang_ncc
       WHERE MaDonDatHang = ? AND MaNhaCungCap = ?
       LIMIT 1`,
      [orderId, supplier.MaNhaCungCap]
    );

    if (poRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy đơn đặt hàng hoặc đơn không thuộc Nhà cung cấp của bạn'
      });
    }

    const po = poRows[0];
    if (po.TrangThai !== 'NCCDangGiao') {
      return res.status(400).json({
        success: false,
        message: `Chỉ có thể xác nhận giao hàng & gửi chứng từ khi đơn ở trạng thái 'NCCDangGiao' (hiện tại: ${po.TrangThai})`
      });
    }

    const rawNote = req.body?.GhiChuNCC ?? req.body?.ghiChuNCC ?? req.body?.ghiChu;
    const trimmedNote = rawNote !== undefined && rawNote !== null ? String(rawNote).trim() : '';
    const nextNote = trimmedNote || po.GhiChuNCC;

    await pool.query(
      `UPDATE dondathang_ncc
       SET TrangThai = 'NCCDaGiaoKho',
           SoHoaDonNCC = ?,
           AnhHoaDonNCC = ?,
           GhiChuNCC = ?
       WHERE MaDonDatHang = ? AND MaNhaCungCap = ?`,
      [soHoaDonNCC, anhHoaDonNCC, nextNote, orderId, supplier.MaNhaCungCap]
    );

    const updatedOrder = await fetchFormattedSupplierOrder(orderId, supplier.MaNhaCungCap);
    const poCode = formatPOCode(orderId);

    // Bắn thông báo cho Nhân viên Kho (MaVaiTro = 3)
    const notification = await pushNotification({
      vaiTroNhan: 3,
      tieuDe: `Hàng nhập ${poCode} đã giao tới kho — ${supplier.TenNhaCungCap}`,
      noiDung: `${supplier.TenNhaCungCap} vừa giao đơn ${poCode} (${updatedOrder?.SoMatHang || 0} biến thể, tổng ${updatedOrder?.TongSoLuongDat || 0} sản phẩm) kèm chứng từ số ${soHoaDonNCC}. Vui lòng kiểm đếm hàng hóa và làm thủ tục nhập kho.`,
      loaiThongBao: 'KhoVan',
      lienKet: '/warehouse/inventory'
    });

    return res.status(200).json({
      success: true,
      message: `Đã xác nhận giao hàng & gửi chứng từ (${soHoaDonNCC}) cho kho SmartZone thành công`,
      data: {
        ...updatedOrder,
        NotificationSent: Boolean(notification)
      }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getSupplierOrders,
  confirmSupplierOrder,
  prepareSupplierOrder,
  deliverSupplierOrder
};
