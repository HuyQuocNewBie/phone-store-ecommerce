const { pool } = require('../../../config/db');
const { pushNotification } = require('../../utils/notificationHelper');

const DEFAULT_MIN_STOCK = 5;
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
 * 1. GET /api/v1/admin/purchase-orders
 * Lấy danh sách tất cả đơn đặt hàng NCC kèm tên nhà cung cấp, chi tiết biến thể đặt và trạng thái
 */
const getPurchaseOrders = async (req, res, next) => {
  try {
    const rawStatus = String(req.query.status || req.query.trangThai || 'ALL').trim();
    const rawSupplierId = req.query.maNhaCungCap ? Number(req.query.maNhaCungCap) : null;
    const rawSearch = String(req.query.search || '').trim().toLowerCase();

    const conditions = [];
    const params = [];

    if (rawStatus !== 'ALL' && VALID_PO_STATUSES.includes(rawStatus)) {
      conditions.push('po.TrangThai = ?');
      params.push(rawStatus);
    }

    if (rawSupplierId && Number.isInteger(rawSupplierId) && rawSupplierId > 0) {
      conditions.push('po.MaNhaCungCap = ?');
      params.push(rawSupplierId);
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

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
         nsx.TenNhaSanXuat AS TenNhaCungCap,
         nsx.SoDienThoai AS SoDienThoaiNCC,
         nsx.Email AS EmailNCC,
         nsx.DiaChi AS DiaChiNCC,
         nd.TaiKhoan AS TenAdminTao,
         nd.Email AS EmailAdminTao
       FROM dondathang_ncc po
       INNER JOIN nhasanxuat nsx ON po.MaNhaCungCap = nsx.MaNhaSanXuat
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
           bt.TonKho AS TonKhoHienTai,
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
          TonKhoHienTai: Number(item.TonKhoHienTai) || 0,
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
        SoDienThoaiNCC: row.SoDienThoaiNCC || null,
        EmailNCC: row.EmailNCC || null,
        DiaChiNCC: row.DiaChiNCC || null,
        MaAdminTao: row.MaAdminTao || null,
        TenAdminTao: row.TenAdminTao || 'Admin',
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
          (po.TenNhaCungCap || '').toLowerCase().includes(rawSearch) ||
          (po.SoHoaDonNCC || '').toLowerCase().includes(rawSearch) ||
          (po.GhiChuAdmin || '').toLowerCase().includes(rawSearch);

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

    // Thống kê tổng quan tất cả PO (không phụ thuộc filter)
    const [statRows] = await pool.query(
      `SELECT TrangThai, COUNT(*) AS cnt
       FROM dondathang_ncc
       GROUP BY TrangThai`
    );

    const statusCounts = {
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
      statusCounts.ALL += cnt;
      if (Object.prototype.hasOwnProperty.call(statusCounts, r.TrangThai)) {
        statusCounts[r.TrangThai] = cnt;
      }
    }

    return res.status(200).json({
      success: true,
      message: 'Lấy danh sách đơn đặt hàng nhà cung cấp thành công',
      summary: statusCounts,
      data
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 2. GET /api/v1/admin/purchase-orders/options
 * Lấy danh sách Nhà cung cấp (kèm thông tin tài khoản NCC liên kết) và danh sách biến thể SKU
 * (ưu tiên sắp xếp các biến thể đang cảnh báo TonKho <= TonToiThieu lên đầu)
 */
const getPurchaseOrderOptions = async (req, res, next) => {
  try {
    const parsedThreshold = Number(req.query.threshold);
    const tonToiThieu =
      Number.isInteger(parsedThreshold) && parsedThreshold >= 0
        ? parsedThreshold
        : DEFAULT_MIN_STOCK;

    const [[supplierRows], [supplierAccountRows], [variantRows]] = await Promise.all([
      pool.query(
        `SELECT MaNhaSanXuat, TenNhaSanXuat, DiaChi, SoDienThoai, Email
         FROM nhasanxuat
         ORDER BY TenNhaSanXuat ASC`
      ),
      pool.query(
        `SELECT MaNguoiDung, TaiKhoan, Email, SoDienThoai, MaNhaCungCap
         FROM nguoidung
         WHERE MaVaiTro = 4 AND MaNhaCungCap IS NOT NULL
         ORDER BY MaNguoiDung ASC`
      ),
      pool.query(
        `SELECT
           bt.MaBienThe,
           bt.MaSanPham,
           bt.MaSKU,
           bt.MauSac,
           bt.DungLuong,
           bt.AnhBienThe,
           bt.GiaBan,
           bt.GiaNhapGanNhat,
           bt.TonKho,
           bt.TrangThai,
           sp.TenSanPham,
           sp.Anh AS AnhSanPham,
           sp.MaNhaSanXuat,
           nsx.TenNhaSanXuat
         FROM sanpham_bienthe bt
         INNER JOIN sanpham sp ON bt.MaSanPham = sp.MaSanPham
         LEFT JOIN nhasanxuat nsx ON sp.MaNhaSanXuat = nsx.MaNhaSanXuat
         WHERE bt.TrangThai != 'NgungBan' AND sp.TrangThai != 'NgungBan'
         ORDER BY
           CASE WHEN bt.TonKho <= ? THEN 0 ELSE 1 END ASC,
           bt.TonKho ASC,
           sp.TenSanPham ASC,
           bt.MaBienThe ASC`,
        [tonToiThieu]
      )
    ]);

    const accountsBySupplier = new Map();
    for (const acc of supplierAccountRows) {
      const supId = Number(acc.MaNhaCungCap);
      if (!accountsBySupplier.has(supId)) {
        accountsBySupplier.set(supId, []);
      }
      accountsBySupplier.get(supId).push({
        MaNguoiDung: acc.MaNguoiDung,
        TaiKhoan: acc.TaiKhoan,
        Email: acc.Email,
        SoDienThoai: acc.SoDienThoai || null
      });
    }

    const suppliers = supplierRows.map((s) => {
      const accounts = accountsBySupplier.get(Number(s.MaNhaSanXuat)) || [];
      return {
        MaNhaSanXuat: s.MaNhaSanXuat,
        TenNhaSanXuat: s.TenNhaSanXuat,
        DiaChi: s.DiaChi || '',
        SoDienThoai: s.SoDienThoai || '',
        Email: s.Email || '',
        SoTaiKhoanNCC: accounts.length,
        TaiKhoanNCC: accounts
      };
    });

    const variants = variantRows.map((v) => {
      const tonKho = Number(v.TonKho) || 0;
      const canhBaoTonThap = tonKho <= tonToiThieu;
      return {
        MaBienThe: v.MaBienThe,
        MaSanPham: v.MaSanPham,
        TenSanPham: v.TenSanPham,
        MaSKU: v.MaSKU,
        MauSac: v.MauSac || null,
        DungLuong: v.DungLuong || null,
        Anh: v.AnhBienThe || v.AnhSanPham || null,
        GiaBan: Number(v.GiaBan) || 0,
        GiaNhapGanNhat: Number(v.GiaNhapGanNhat) || 0,
        TonKho: tonKho,
        TonToiThieu: tonToiThieu,
        CanhBaoTonThap: canhBaoTonThap,
        TrangThai: v.TrangThai,
        MaNhaSanXuat: v.MaNhaSanXuat || null,
        TenNhaSanXuat: v.TenNhaSanXuat || 'Chưa gắn NCC'
      };
    });

    const lowStockCount = variants.filter((v) => v.CanhBaoTonThap).length;

    return res.status(200).json({
      success: true,
      message: 'Lấy dữ liệu tùy chọn tạo đơn đặt hàng NCC thành công',
      data: {
        threshold: tonToiThieu,
        lowStockCount,
        suppliers,
        variants
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 3. POST /api/v1/admin/purchase-orders
 * Admin tạo đơn đặt hàng NCC (dondathang_ncc) ở trạng thái ChoNCCXacNhan
 * và bắn thông báo (thongbao) tới tài khoản NCC (MaVaiTro = 4) thuộc nhà cung cấp đó
 */
const createPurchaseOrder = async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const rawSupplierId = req.body.MaNhaCungCap ?? req.body.maNhaCungCap;
    const rawItems = req.body.items ?? req.body.ChiTiet ?? req.body.chiTiet;
    const rawNote = req.body.GhiChuAdmin ?? req.body.ghiChuAdmin ?? req.body.GhiChu ?? '';

    const maNhaCungCap = Number(rawSupplierId);
    if (!Number.isInteger(maNhaCungCap) || maNhaCungCap <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng chọn Nhà cung cấp hợp lệ'
      });
    }

    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng chọn ít nhất 1 biến thể sản phẩm cần đặt nhập'
      });
    }

    // Validate từng dòng sản phẩm
    const normalizedItems = [];
    const seenVariantIds = new Set();

    for (let idx = 0; idx < rawItems.length; idx += 1) {
      const row = rawItems[idx] || {};
      const maBienThe = Number(row.MaBienThe ?? row.maBienThe);
      const soLuongDat = Number(row.SoLuongDat ?? row.soLuongDat);
      const donGiaNhap = Number(row.DonGiaNhap ?? row.donGiaNhap);

      if (!Number.isInteger(maBienThe) || maBienThe <= 0) {
        return res.status(400).json({
          success: false,
          message: `Dòng #${idx + 1}: Mã biến thể không hợp lệ`
        });
      }

      if (seenVariantIds.has(maBienThe)) {
        return res.status(400).json({
          success: false,
          message: `Biến thể #${maBienThe} bị trùng lặp trong danh sách đặt hàng`
        });
      }
      seenVariantIds.add(maBienThe);

      if (!Number.isInteger(soLuongDat) || soLuongDat <= 0) {
        return res.status(400).json({
          success: false,
          message: `Dòng #${idx + 1}: Số lượng đặt phải là số nguyên lớn hơn 0`
        });
      }

      if (!Number.isFinite(donGiaNhap) || donGiaNhap <= 0) {
        return res.status(400).json({
          success: false,
          message: `Dòng #${idx + 1}: Đơn giá nhập (theo báo giá NCC) phải lớn hơn 0`
        });
      }

      normalizedItems.push({
        MaBienThe: maBienThe,
        SoLuongDat: soLuongDat,
        DonGiaNhap: donGiaNhap
      });
    }

    // Kiểm tra Nhà cung cấp tồn tại
    const [supplierRows] = await connection.query(
      `SELECT MaNhaSanXuat, TenNhaSanXuat, DiaChi, SoDienThoai, Email
       FROM nhasanxuat
       WHERE MaNhaSanXuat = ?`,
      [maNhaCungCap]
    );

    if (supplierRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy Nhà cung cấp được chọn'
      });
    }
    const supplier = supplierRows[0];

    // Kiểm tra toàn bộ biến thể tồn tại
    const variantIds = normalizedItems.map((i) => i.MaBienThe);
    const [existingVariants] = await connection.query(
      `SELECT bt.MaBienThe, bt.MaSKU, bt.MauSac, bt.DungLuong, sp.TenSanPham
       FROM sanpham_bienthe bt
       INNER JOIN sanpham sp ON bt.MaSanPham = sp.MaSanPham
       WHERE bt.MaBienThe IN (?)`,
      [variantIds]
    );

    if (existingVariants.length !== variantIds.length) {
      const foundSet = new Set(existingVariants.map((v) => Number(v.MaBienThe)));
      const missingIds = variantIds.filter((id) => !foundSet.has(id));
      return res.status(404).json({
        success: false,
        message: `Không tìm thấy biến thể SKU: ${missingIds.join(', ')}`
      });
    }

    const maAdminTao = Number(req.user?.MaNguoiDung || req.user?.id) || null;
    const ghiChuAdmin = String(rawNote || '').trim() || null;

    await connection.beginTransaction();

    // 1. Tạo header đơn đặt hàng NCC ở trạng thái ChoNCCXacNhan
    const [poResult] = await connection.query(
      `INSERT INTO dondathang_ncc (MaNhaCungCap, MaAdminTao, TrangThai, GhiChuAdmin, NgayTao)
       VALUES (?, ?, 'ChoNCCXacNhan', ?, NOW())`,
      [maNhaCungCap, maAdminTao, ghiChuAdmin]
    );

    const maDonDatHang = poResult.insertId;

    // 2. Tạo các dòng chi tiết đơn đặt hàng
    const detailValues = normalizedItems.map((item) => [
      maDonDatHang,
      item.MaBienThe,
      item.SoLuongDat,
      item.DonGiaNhap,
      0,
      0,
      0
    ]);

    await connection.query(
      `INSERT INTO chitiet_dondathang_ncc
         (MaDonDatHang, MaBienThe, SoLuongDat, DonGiaNhap, SoLuongThucNhan, SoLuongDatYeuCau, SoLuongLoi)
       VALUES ?`,
      [detailValues]
    );

    await connection.commit();

    const poCode = formatPOCode(maDonDatHang);
    const totalQty = normalizedItems.reduce((sum, i) => sum + i.SoLuongDat, 0);
    const totalAmount = normalizedItems.reduce((sum, i) => sum + i.SoLuongDat * i.DonGiaNhap, 0);

    // 3. Tìm tài khoản Nhà cung cấp (MaVaiTro = 4) thuộc Nhà cung cấp này & bắn thông báo
    const [supplierAccounts] = await pool.query(
      `SELECT MaNguoiDung, TaiKhoan, Email
       FROM nguoidung
       WHERE MaVaiTro = 4 AND MaNhaCungCap = ?`,
      [maNhaCungCap]
    );

    const accountNames = supplierAccounts.map((acc) => acc.TaiKhoan).join(', ');
    const notificationContent = supplierAccounts.length > 0
      ? `SmartZone vừa gửi đơn đặt hàng ${poCode} cho ${supplier.TenNhaSanXuat} (${accountNames}): ${normalizedItems.length} biến thể SKU, tổng ${totalQty} sản phẩm, trị giá ${formatCurrencyVND(totalAmount)}. Vui lòng kiểm tra và xác nhận đơn.`
      : `SmartZone vừa gửi đơn đặt hàng ${poCode} cho ${supplier.TenNhaSanXuat}: ${normalizedItems.length} biến thể SKU, tổng ${totalQty} sản phẩm, trị giá ${formatCurrencyVND(totalAmount)}. Vui lòng kiểm tra và xác nhận đơn.`;

    const notification = await pushNotification({
      vaiTroNhan: 4,
      tieuDe: `Đơn đặt hàng mới ${poCode} — ${supplier.TenNhaSanXuat}`,
      noiDung: notificationContent,
      loaiThongBao: 'KhoVan',
      lienKet: '/supplier/purchase-orders'
    });

    const variantMap = new Map(existingVariants.map((v) => [Number(v.MaBienThe), v]));
    const createdItems = normalizedItems.map((item) => {
      const info = variantMap.get(item.MaBienThe) || {};
      return {
        MaBienThe: item.MaBienThe,
        MaSKU: info.MaSKU || null,
        TenSanPham: info.TenSanPham || null,
        MauSac: info.MauSac || null,
        DungLuong: info.DungLuong || null,
        SoLuongDat: item.SoLuongDat,
        DonGiaNhap: item.DonGiaNhap,
        ThanhTien: item.SoLuongDat * item.DonGiaNhap
      };
    });

    return res.status(201).json({
      success: true,
      message: `Tạo đơn đặt hàng ${poCode} và gửi tới ${supplier.TenNhaSanXuat} thành công`,
      data: {
        MaDonDatHang: maDonDatHang,
        MaPO: poCode,
        MaNhaCungCap: maNhaCungCap,
        TenNhaCungCap: supplier.TenNhaSanXuat,
        MaAdminTao: maAdminTao,
        TrangThai: 'ChoNCCXacNhan',
        GhiChuAdmin: ghiChuAdmin,
        SoMatHang: createdItems.length,
        TongSoLuongDat: totalQty,
        TongGiaTri: totalAmount,
        ChiTiet: createdItems,
        SupplierAccountsNotified: supplierAccounts,
        NotificationSent: Boolean(notification)
      }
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

module.exports = {
  getPurchaseOrders,
  getPurchaseOrderOptions,
  createPurchaseOrder
};
