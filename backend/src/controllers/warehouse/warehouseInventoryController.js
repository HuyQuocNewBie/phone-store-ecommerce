const { pool } = require('../../../config/db');
const { pushNotification } = require('../../utils/notificationHelper');
const { getInventoryHistory } = require('../admin/inventoryController');

const formatPOCode = (id) => `PO-${String(id).padStart(4, '0')}`;
const formatReceiptCode = (id) => `#PN${String(id).padStart(4, '0')}`;

const INCOMING_PO_STATUSES = [
  'NCCDaXacNhan',
  'NCCDangGiao',
  'NCCDaGiaoKho',
  'DaNhapKho'
];

const UPCOMING_PO_STATUSES = ['NCCDaXacNhan', 'NCCDangGiao'];

const resolveIncomingPOGroup = (trangThai) => {
  if (UPCOMING_PO_STATUSES.includes(trangThai)) {
    return {
      NhomTrangThai: 'Dự kiến về / Đang vận chuyển',
      MaNhomTrangThai: 'DU_KIEN_VE',
      TrangThaiLabel:
        trangThai === 'NCCDaXacNhan'
          ? 'NCC đã xác nhận (Dự kiến về)'
          : 'NCC đang vận chuyển tới kho',
      IsUpcoming: true
    };
  }
  if (trangThai === 'NCCDaGiaoKho') {
    return {
      NhomTrangThai: 'Đã giao tới kho',
      MaNhomTrangThai: 'DA_GIAO_KHO',
      TrangThaiLabel: 'NCC đã giao tới kho',
      IsUpcoming: false
    };
  }
  return {
    NhomTrangThai: 'Đã nhập kho',
    MaNhomTrangThai: 'DA_NHAP_KHO',
    TrangThaiLabel: 'Đã nhập kho',
    IsUpcoming: false
  };
};

/**
 * Helper tạo nhãn hiển thị biến thể SKU dễ đọc cho thông báo & phản hồi API
 */
const formatVariantDisplayName = (tenSanPham, mauSac, dungLuong, maSKU) => {
  const attrs = [mauSac, dungLuong]
    .map((v) => (v !== undefined && v !== null ? String(v).trim() : ''))
    .filter(Boolean)
    .join(' - ');
  const base = tenSanPham || 'Sản phẩm';
  if (attrs) {
    return `${base} (${attrs})`;
  }
  return maSKU ? `${base} [${maSKU}]` : base;
};

/**
 * Helper chuẩn hóa 1 dòng biến thể kho JOIN `sanpham` và `nhasanxuat`
 */
const mapWarehouseVariantRow = (item) => {
  const tonKho = Number(item.TonKho) || 0;
  let trangThaiTonKho = 'Hết hàng';
  if (tonKho >= 5) {
    trangThaiTonKho = 'Còn hàng';
  } else if (tonKho > 0) {
    trangThaiTonKho = 'Sắp hết';
  }

  const giaBan = Number(item.GiaBan) || 0;
  const giaNhapGanNhat = Number(item.GiaNhapGanNhat) || 0;
  const mauSac = item.MauSac || null;
  const dungLuong = item.DungLuong || null;
  const anhBienThe =
    item.AnhBienThe !== undefined &&
    item.AnhBienThe !== null &&
    String(item.AnhBienThe).trim() !== ''
      ? String(item.AnhBienThe).trim()
      : item.Anh || null;

  return {
    MaBienThe: Number(item.MaBienThe),
    MaSKU: item.MaSKU,
    MaSanPham: Number(item.MaSanPham),
    TenSanPham: item.TenSanPham,
    TenHienThi: formatVariantDisplayName(item.TenSanPham, mauSac, dungLuong, item.MaSKU),
    Anh: anhBienThe,
    AnhBienThe: anhBienThe,
    MauSac: mauSac,
    DungLuong: dungLuong,
    TonKho: tonKho,
    GiaBan: giaBan,
    Gia: giaBan,
    GiaNhapGanNhat: giaNhapGanNhat,
    TrangThai: item.TrangThaiBienThe || item.TrangThai || 'DangBan',
    TrangThaiBienThe: item.TrangThaiBienThe || 'DangBan',
    TrangThaiSanPham: item.TrangThaiSanPham || 'DangBan',
    TrangThaiTonKho: trangThaiTonKho,
    MaLoaiSanPham: item.MaLoaiSanPham || null,
    TenLoaiSanPham: item.TenLoaiSanPham || null,
    MaNhaSanXuat: item.MaNhaSanXuat || null,
    TenNhaSanXuat: item.TenNhaSanXuat || null
  };
};

/**
 * 0. GET /api/v1/warehouse/variants
 * Trả về danh sách tất cả biến thể SKU JOIN `sanpham` và `nhasanxuat`
 * (hiển thị rõ TenSanPham, MauSac, DungLuong, TonKho, GiaBan, GiaNhapGanNhat, MaSKU)
 */
const getWarehouseVariants = async (req, res, next) => {
  try {
    const { maSanPham, maNhaSanXuat, search } = req.query || {};
    const whereClauses = [];
    const params = [];

    if (maSanPham !== undefined && String(maSanPham).trim() !== '') {
      const parsedSp = Number(maSanPham);
      if (Number.isInteger(parsedSp) && parsedSp > 0) {
        whereClauses.push('bt.MaSanPham = ?');
        params.push(parsedSp);
      }
    }

    if (maNhaSanXuat !== undefined && String(maNhaSanXuat).trim() !== '') {
      const parsedNsx = Number(maNhaSanXuat);
      if (Number.isInteger(parsedNsx) && parsedNsx > 0) {
        whereClauses.push('sp.MaNhaSanXuat = ?');
        params.push(parsedNsx);
      }
    }

    if (search !== undefined && String(search).trim() !== '') {
      const kw = `%${String(search).trim()}%`;
      whereClauses.push(
        '(sp.TenSanPham LIKE ? OR bt.MaSKU LIKE ? OR bt.MauSac LIKE ? OR bt.DungLuong LIKE ? OR nsx.TenNhaSanXuat LIKE ?)'
      );
      params.push(kw, kw, kw, kw, kw);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const [rows] = await pool.query(
      `SELECT
         bt.MaBienThe,
         bt.MaSKU,
         bt.MaSanPham,
         sp.TenSanPham,
         sp.Anh,
         bt.AnhBienThe,
         bt.MauSac,
         bt.DungLuong,
         COALESCE(bt.TonKho, 0) AS TonKho,
         bt.GiaBan,
         bt.GiaNhapGanNhat,
         bt.TrangThai AS TrangThaiBienThe,
         sp.TrangThai AS TrangThaiSanPham,
         sp.MaLoaiSanPham,
         lsp.TenLoaiSanPham,
         sp.MaNhaSanXuat,
         nsx.TenNhaSanXuat
       FROM sanpham_bienthe bt
       INNER JOIN sanpham sp ON bt.MaSanPham = sp.MaSanPham
       LEFT JOIN nhasanxuat nsx ON sp.MaNhaSanXuat = nsx.MaNhaSanXuat
       LEFT JOIN loaisanpham lsp ON sp.MaLoaiSanPham = lsp.MaLoaiSanPham
       ${whereSql}
       ORDER BY sp.MaSanPham DESC, bt.MaBienThe ASC`,
      params
    );

    const data = rows.map(mapWarehouseVariantRow);

    return res.status(200).json({
      success: true,
      message: 'Lấy danh sách biến thể sản phẩm trong kho thành công',
      data
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 0a. GET /api/v1/warehouse/inventory/stock-list
 * Lấy toàn bộ danh sách tồn kho theo từng biến thể SKU (`sanpham_bienthe` JOIN `sanpham`, `nhasanxuat`, `loaisanpham`)
 * dành cho Nhân viên Kho (Role 3) và Admin (Role 1).
 */
const getWarehouseStockList = async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT
         bt.MaBienThe,
         bt.MaSKU,
         bt.MaSanPham,
         sp.TenSanPham,
         sp.Anh,
         bt.AnhBienThe,
         bt.MauSac,
         bt.DungLuong,
         COALESCE(bt.TonKho, 0) AS TonKho,
         bt.GiaBan,
         bt.GiaNhapGanNhat,
         bt.TrangThai AS TrangThaiBienThe,
         sp.TrangThai AS TrangThaiSanPham,
         sp.MaLoaiSanPham,
         lsp.TenLoaiSanPham,
         sp.MaNhaSanXuat,
         nsx.TenNhaSanXuat
       FROM sanpham_bienthe bt
       INNER JOIN sanpham sp ON bt.MaSanPham = sp.MaSanPham
       LEFT JOIN loaisanpham lsp ON sp.MaLoaiSanPham = lsp.MaLoaiSanPham
       LEFT JOIN nhasanxuat nsx ON sp.MaNhaSanXuat = nsx.MaNhaSanXuat
       ORDER BY sp.MaSanPham DESC, bt.MaBienThe ASC`
    );

    const data = rows.map(mapWarehouseVariantRow);

    return res.status(200).json({
      success: true,
      message: 'Lấy danh sách tồn kho biến thể thành công',
      data
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 0b. GET /api/v1/warehouse/inventory/adjust-requests
 * Lấy danh sách phiếu đề nghị điều chỉnh lệch kho gắn với từng biến thể (`MaBienThe`)
 */
const getAdjustRequests = async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT
         p.MaPhieuAdjust,
         p.MaSanPham,
         p.MaBienThe,
         bt.MaSKU,
         COALESCE(bt.MauSac, sp.MauSac) AS MauSac,
         COALESCE(bt.DungLuong, sp.DungLuong) AS DungLuong,
         COALESCE(bt.GiaBan, sp.Gia, 0) AS GiaBan,
         sp.TenSanPham,
         sp.Anh AS AnhSanPham,
         COALESCE(bt.TonKho, sp.TonKho, 0) AS TonKhoHeThong,
         p.MaNguoiDung_Kho,
         uk.TaiKhoan AS NguoiTaoKho,
         p.SoLuongThucTe,
         p.SoLuongChechLech,
         p.LyDoGiaiTrinh,
         p.LyDoTuChoi,
         p.TrangThai,
         p.MaNguoiDung_Admin,
         ua.TaiKhoan AS NguoiDuyetAdmin,
         p.NgayTao,
         p.NgayDuyet
       FROM phieudieuchinhkho p
       LEFT JOIN sanpham_bienthe bt ON p.MaBienThe = bt.MaBienThe
       LEFT JOIN sanpham sp ON COALESCE(bt.MaSanPham, p.MaSanPham) = sp.MaSanPham
       LEFT JOIN nguoidung uk ON p.MaNguoiDung_Kho = uk.MaNguoiDung
       LEFT JOIN nguoidung ua ON p.MaNguoiDung_Admin = ua.MaNguoiDung
       ORDER BY p.NgayTao DESC, p.MaPhieuAdjust DESC`
    );

    const data = rows.map((row) => ({
      MaPhieuAdjust: row.MaPhieuAdjust,
      MaSanPham: row.MaSanPham,
      MaBienThe: row.MaBienThe || null,
      MaSKU: row.MaSKU || null,
      TenSanPham: row.TenSanPham || `Sản phẩm #${row.MaSanPham}`,
      MauSac: row.MauSac || null,
      DungLuong: row.DungLuong || null,
      GiaBan: Number(row.GiaBan) || 0,
      AnhSanPham: row.AnhSanPham || null,
      TonKhoHeThong: Number(row.TonKhoHeThong) || 0,
      MaNguoiDung_Kho: row.MaNguoiDung_Kho,
      NguoiTaoKho: row.NguoiTaoKho || null,
      SoLuongThucTe: Number(row.SoLuongThucTe),
      SoLuongChechLech: Number(row.SoLuongChechLech),
      LyDoGiaiTrinh: row.LyDoGiaiTrinh,
      LyDoTuChoi: row.LyDoTuChoi || null,
      TrangThai: row.TrangThai,
      MaNguoiDung_Admin: row.MaNguoiDung_Admin,
      NguoiDuyetAdmin: row.NguoiDuyetAdmin || null,
      NgayTao: row.NgayTao,
      NgayDuyet: row.NgayDuyet
    }));

    return res.status(200).json({
      success: true,
      message: 'Lấy danh sách phiếu điều chỉnh kho thành công',
      data
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 1. POST /api/v1/warehouse/inventory/import
 * Lập phiếu nhập kho theo Biến thể SKU (`MaBienThe`, `SoLuongNhap`, `DonGiaNhap` >= 1.000.000đ):
 * - Lưu `phieunhapkho` ở trạng thái `ChoDuyet` (chưa cộng tồn kho).
 * - Lưu `chitietphieunhap` gắn với `MaBienThe` và `MaSanPham`.
 * - Gọi `pushNotification` báo cho Admin (`VaiTroNhan = 1`).
 */
const importInventory = async (req, res, next) => {
  let connection;
  try {
    const body = req.body || {};
    const userId = req.user ? (req.user.MaNguoiDung || req.user.id) : null;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Không tìm thấy thông tin người dùng thực hiện'
      });
    }

    const rawMaNhaSanXuat = body.MaNhaSanXuat ?? body.maNhaSanXuat;
    const rawGhiChu = body.GhiChu ?? body.ghiChu;
    const ghiChu =
      rawGhiChu !== undefined && rawGhiChu !== null && String(rawGhiChu).trim() !== ''
        ? String(rawGhiChu).trim()
        : null;

    let maNhaSanXuat = null;
    if (
      rawMaNhaSanXuat !== undefined &&
      rawMaNhaSanXuat !== null &&
      String(rawMaNhaSanXuat).trim() !== ''
    ) {
      maNhaSanXuat = Number(rawMaNhaSanXuat);
      if (!Number.isInteger(maNhaSanXuat) || maNhaSanXuat <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Mã nhà sản xuất không hợp lệ'
        });
      }
    }

    // Hỗ trợ danh sách chi tiết hoặc dữ liệu 1 biến thể trực tiếp ở root body
    let rawDetails =
      body.ChiTietPhieuNhap ||
      body.chiTietPhieuNhap ||
      body.items ||
      body.chiTiet ||
      body.details;

    if (
      rawDetails === undefined &&
      (body.MaBienThe !== undefined || body.maBienThe !== undefined)
    ) {
      rawDetails = [
        {
          MaBienThe: body.MaBienThe ?? body.maBienThe,
          SoLuongNhap: body.SoLuongNhap ?? body.soLuongNhap ?? body.SoLuong ?? body.soLuong,
          DonGiaNhap: body.DonGiaNhap ?? body.donGiaNhap ?? body.GiaNhap ?? body.giaNhap
        }
      ];
    }

    if (!Array.isArray(rawDetails) || rawDetails.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng cung cấp thông tin biến thể nhập kho (MaBienThe, SoLuongNhap, DonGiaNhap)'
      });
    }

    const normalizedItems = [];
    const seenVariantIds = new Set();
    for (let i = 0; i < rawDetails.length; i++) {
      const item = rawDetails[i] || {};
      const maBienThe = Number(item.MaBienThe ?? item.maBienThe);
      const soLuongNhap = Number(
        item.SoLuongNhap ?? item.soLuongNhap ?? item.SoLuong ?? item.soLuong
      );
      const donGiaNhap = Number(
        item.DonGiaNhap ?? item.donGiaNhap ?? item.GiaNhap ?? item.giaNhap
      );

      if (!Number.isInteger(maBienThe) || maBienThe <= 0) {
        return res.status(400).json({
          success: false,
          message: `Dòng ${i + 1}: Mã biến thể (MaBienThe) không hợp lệ`
        });
      }

      if (seenVariantIds.has(maBienThe)) {
        return res.status(400).json({
          success: false,
          message: `Dòng ${i + 1}: Biến thể SKU (#${maBienThe}) bị trùng lặp trong cùng một phiếu nhập`
        });
      }
      seenVariantIds.add(maBienThe);

      if (!Number.isInteger(soLuongNhap) || soLuongNhap <= 0) {
        return res.status(400).json({
          success: false,
          message: `Số lượng nhập phải là số nguyên lớn hơn 0 (biến thể mã #${maBienThe})`
        });
      }

      if (!Number.isFinite(donGiaNhap) || donGiaNhap < 1000000) {
        return res.status(400).json({
          success: false,
          message: 'Đơn giá nhập tối thiểu là 1.000.000đ'
        });
      }

      normalizedItems.push({ maBienThe, soLuongNhap, donGiaNhap });
    }

    const tongTienNhap = normalizedItems.reduce(
      (sum, item) => sum + item.soLuongNhap * item.donGiaNhap,
      0
    );

    connection = await pool.getConnection();
    await connection.beginTransaction();

    if (maNhaSanXuat !== null) {
      const [nsxRows] = await connection.query(
        `SELECT MaNhaSanXuat FROM nhasanxuat WHERE MaNhaSanXuat = ?`,
        [maNhaSanXuat]
      );
      if (nsxRows.length === 0) {
        await connection.rollback();
        return res.status(404).json({
          success: false,
          message: `Nhà sản xuất có mã ${maNhaSanXuat} không tồn tại`
        });
      }
    }

    // Kiểm tra sự tồn tại của từng biến thể SKU và đối chiếu DonGiaNhap < GiaBan
    const validatedVariants = new Map();
    for (const item of normalizedItems) {
      const [btRows] = await connection.query(
        `SELECT
           bt.MaBienThe,
           bt.MaSanPham,
           bt.MaSKU,
           bt.MauSac,
           bt.DungLuong,
           bt.GiaBan,
           bt.GiaNhapGanNhat,
           bt.TonKho,
           bt.AnhBienThe,
           bt.TrangThai AS TrangThaiBienThe,
           sp.TenSanPham,
           sp.Anh,
           sp.MaNhaSanXuat
         FROM sanpham_bienthe bt
         INNER JOIN sanpham sp ON bt.MaSanPham = sp.MaSanPham
         WHERE bt.MaBienThe = ?`,
        [item.maBienThe]
      );

      if (btRows.length === 0) {
        await connection.rollback();
        return res.status(404).json({
          success: false,
          message: `Biến thể sản phẩm có mã #${item.maBienThe} không tồn tại`
        });
      }

      const variant = btRows[0];
      const variantPrice = Number(variant.GiaBan) || 0;

      if (variantPrice > 0 && item.donGiaNhap >= variantPrice) {
        await connection.rollback();
        const label = formatVariantDisplayName(
          variant.TenSanPham,
          variant.MauSac,
          variant.DungLuong,
          variant.MaSKU
        );
        return res.status(400).json({
          success: false,
          message: `Đơn giá nhập (${item.donGiaNhap.toLocaleString('vi-VN')}đ) phải nhỏ hơn giá bán niêm yết (${variantPrice.toLocaleString('vi-VN')}đ) của biến thể "${label}"`
        });
      }

      validatedVariants.set(item.maBienThe, variant);
    }

    // Nếu không truyền MaNhaSanXuat, tự động suy ra từ sản phẩm của biến thể đầu tiên
    if (maNhaSanXuat === null) {
      const firstVariant = validatedVariants.get(normalizedItems[0].maBienThe);
      if (firstVariant?.MaNhaSanXuat) {
        maNhaSanXuat = Number(firstVariant.MaNhaSanXuat);
      }
    }

    // 1. Chèn phiếu nhập kho ở trạng thái 'ChoDuyet'
    const [phieuResult] = await connection.query(
      `INSERT INTO phieunhapkho (MaNhaSanXuat, MaNguoiDung, TongTienNhap, GhiChu, TrangThai)
       VALUES (?, ?, ?, ?, 'ChoDuyet')`,
      [maNhaSanXuat, userId, tongTienNhap, ghiChu]
    );

    const maPhieuNhap = phieuResult.insertId;
    const processedItems = [];

    // 2. Chèn chi tiết phiếu nhập gắn với MaBienThe và MaSanPham
    for (const item of normalizedItems) {
      const variant = validatedVariants.get(item.maBienThe);
      const anhBienThe =
        variant.AnhBienThe && String(variant.AnhBienThe).trim() !== ''
          ? String(variant.AnhBienThe).trim()
          : variant.Anh || null;

      const [detailResult] = await connection.query(
        `INSERT INTO chitietphieunhap (MaPhieuNhap, MaSanPham, MaBienThe, SoLuongNhap, DonGiaNhap)
         VALUES (?, ?, ?, ?, ?)`,
        [maPhieuNhap, variant.MaSanPham, item.maBienThe, item.soLuongNhap, item.donGiaNhap]
      );

      processedItems.push({
        MaChiTietNhap: detailResult.insertId,
        MaBienThe: item.maBienThe,
        MaSKU: variant.MaSKU,
        MaSanPham: variant.MaSanPham,
        TenSanPham: variant.TenSanPham,
        Anh: anhBienThe,
        AnhBienThe: anhBienThe,
        MauSac: variant.MauSac || null,
        DungLuong: variant.DungLuong || null,
        SoLuongNhap: item.soLuongNhap,
        DonGiaNhap: item.donGiaNhap,
        ThanhTien: item.soLuongNhap * item.donGiaNhap,
        TonKhoHienTai: Number(variant.TonKho) || 0
      });
    }

    await connection.commit();

    // 3. Gửi thông báo nội bộ cho Admin (VaiTroNhan = 1)
    const firstItem = processedItems[0];
    const itemSummary =
      processedItems.length === 1
        ? `${formatVariantDisplayName(firstItem.TenSanPham, firstItem.MauSac, firstItem.DungLuong, firstItem.MaSKU)} x${firstItem.SoLuongNhap}`
        : `${processedItems.length} biến thể SKU`;

    await pushNotification({
      vaiTroNhan: 1,
      tieuDe: 'Phiếu nhập kho mới chờ phê duyệt',
      noiDung: `Kho vừa tạo phiếu nhập kho mới (${itemSummary}) tổng trị giá ${tongTienNhap.toLocaleString('vi-VN')}đ. Vui lòng kiểm tra và phê duyệt.`,
      loaiThongBao: 'KhoVan',
      lienKet: '/admin/inventory/adjustments'
    });

    return res.status(201).json({
      success: true,
      message: 'Tạo phiếu nhập kho theo biến thể thành công. Phiếu đang ở trạng thái Chờ duyệt bởi Admin.',
      data: {
        MaPhieuNhap: maPhieuNhap,
        MaNhaSanXuat: maNhaSanXuat,
        MaNguoiDung: userId,
        TongTienNhap: tongTienNhap,
        GhiChu: ghiChu,
        TrangThai: 'ChoDuyet',
        ChiTietPhieuNhap: processedItems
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
 * 2. POST /api/v1/warehouse/inventory/adjust-request
 * Lập phiếu báo lệch kho gắn với `MaBienThe` và gọi `pushNotification` báo cho Admin (`VaiTroNhan = 1`).
 */
const createAdjustRequest = async (req, res, next) => {
  try {
    const body = req.body || {};
    const maNguoiDungKho = req.user ? (req.user.MaNguoiDung || req.user.id) : null;

    if (!maNguoiDungKho) {
      return res.status(401).json({
        success: false,
        message: 'Không tìm thấy thông tin nhân viên kho thực hiện'
      });
    }

    const rawMaBienThe = body.MaBienThe ?? body.maBienThe;
    const rawSoLuongThucTe = body.SoLuongThucTe ?? body.soLuongThucTe;
    const rawSoLuongChechLech = body.SoLuongChechLech ?? body.soLuongChechLech;
    const rawLyDoGiaiTrinh =
      body.LyDoGiaiTrinh ?? body.lyDoGiaiTrinh ?? body.LyDo ?? body.lyDo;

    if (
      rawMaBienThe === undefined ||
      rawMaBienThe === null ||
      String(rawMaBienThe).trim() === '' ||
      rawSoLuongThucTe === undefined ||
      rawSoLuongThucTe === null ||
      String(rawSoLuongThucTe).trim() === '' ||
      rawLyDoGiaiTrinh === undefined ||
      rawLyDoGiaiTrinh === null ||
      String(rawLyDoGiaiTrinh).trim() === ''
    ) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng cung cấp đầy đủ: MaBienThe, SoLuongThucTe, LyDoGiaiTrinh'
      });
    }

    const maBienThe = Number(rawMaBienThe);
    if (!Number.isInteger(maBienThe) || maBienThe <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Mã biến thể (MaBienThe) không hợp lệ'
      });
    }

    const soLuongThucTe = Number(rawSoLuongThucTe);
    if (!Number.isInteger(soLuongThucTe) || soLuongThucTe < 0) {
      return res.status(400).json({
        success: false,
        message: 'Số lượng thực tế phải là số nguyên không âm'
      });
    }

    const lyDoGiaiTrinh = String(rawLyDoGiaiTrinh).trim();

    // Tra cứu biến thể và sản phẩm cha
    const [btRows] = await pool.query(
      `SELECT
         bt.MaBienThe,
         bt.MaSanPham,
         bt.MaSKU,
         bt.MauSac,
         bt.DungLuong,
         bt.TonKho,
         sp.TenSanPham
       FROM sanpham_bienthe bt
       INNER JOIN sanpham sp ON bt.MaSanPham = sp.MaSanPham
       WHERE bt.MaBienThe = ?`,
      [maBienThe]
    );

    if (btRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: `Biến thể sản phẩm có mã #${maBienThe} không tồn tại`
      });
    }

    const variant = btRows[0];
    const tonKhoHeThong = Number(variant.TonKho) || 0;

    let soLuongChechLech;
    if (
      rawSoLuongChechLech !== undefined &&
      rawSoLuongChechLech !== null &&
      String(rawSoLuongChechLech).trim() !== ''
    ) {
      soLuongChechLech = Number(rawSoLuongChechLech);
      if (!Number.isInteger(soLuongChechLech)) {
        return res.status(400).json({
          success: false,
          message: 'Số lượng chênh lệch phải là số nguyên hợp lệ'
        });
      }
    } else {
      soLuongChechLech = soLuongThucTe - tonKhoHeThong;
    }

    const [insertResult] = await pool.query(
      `INSERT INTO phieudieuchinhkho
         (MaSanPham, MaBienThe, MaNguoiDung_Kho, SoLuongThucTe, SoLuongChechLech, LyDoGiaiTrinh, TrangThai)
       VALUES (?, ?, ?, ?, ?, ?, 'ChoDuyet')`,
      [
        variant.MaSanPham,
        maBienThe,
        maNguoiDungKho,
        soLuongThucTe,
        soLuongChechLech,
        lyDoGiaiTrinh
      ]
    );

    const maPhieuAdjust = insertResult.insertId;

    const [createdRows] = await pool.query(
      `SELECT
         p.MaPhieuAdjust,
         p.MaSanPham,
         p.MaBienThe,
         bt.MaSKU,
         bt.MauSac,
         bt.DungLuong,
         bt.GiaBan,
         sp.TenSanPham,
         COALESCE(bt.TonKho, 0) AS TonKhoHeThong,
         p.MaNguoiDung_Kho,
         p.SoLuongThucTe,
         p.SoLuongChechLech,
         p.LyDoGiaiTrinh,
         p.LyDoTuChoi,
         p.TrangThai,
         p.MaNguoiDung_Admin,
         p.NgayTao,
         p.NgayDuyet
       FROM phieudieuchinhkho p
       INNER JOIN sanpham_bienthe bt ON p.MaBienThe = bt.MaBienThe
       INNER JOIN sanpham sp ON bt.MaSanPham = sp.MaSanPham
       WHERE p.MaPhieuAdjust = ?`,
      [maPhieuAdjust]
    );

    // Gửi thông báo nội bộ cho Admin (VaiTroNhan = 1)
    const variantLabel = formatVariantDisplayName(
      variant.TenSanPham,
      variant.MauSac,
      variant.DungLuong,
      variant.MaSKU
    );
    const diffStr = soLuongChechLech > 0 ? `+${soLuongChechLech}` : `${soLuongChechLech}`;

    await pushNotification({
      vaiTroNhan: 1,
      tieuDe: 'Phiếu báo lệch kho mới chờ phê duyệt',
      noiDung: `Kho báo lệch tồn biến thể ${variantLabel} (Tồn hệ thống: ${tonKhoHeThong}, Thực tế: ${soLuongThucTe}, Lệch: ${diffStr}). Lý do: ${lyDoGiaiTrinh}`,
      loaiThongBao: 'KhoVan',
      lienKet: '/admin/inventory/adjustments?tab=adjustments'
    });

    return res.status(201).json({
      success: true,
      message: 'Lập phiếu đề nghị điều chỉnh lệch kho thành công, đang chờ Admin duyệt',
      data: createdRows[0]
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 3. GET /api/v1/warehouse/inventory/import-receipts
 * Lấy danh sách phiếu nhập kho kèm chi tiết các biến thể SKU (và thông tin đối chiếu PO nếu liên kết)
 */
const getImportReceipts = async (req, res, next) => {
  try {
    const [receipts] = await pool.query(
      `SELECT
         p.MaPhieuNhap,
         p.MaDonDatHang,
         p.MaNhaSanXuat,
         nsx.TenNhaSanXuat,
         p.MaNguoiDung,
         uk.TaiKhoan AS TaiKhoanKho,
         uk.Email AS EmailKho,
         p.NgayNhap,
         p.TongTienNhap,
         p.GhiChu,
         p.TrangThai,
         p.MaNguoiDung_Admin,
         ua.TaiKhoan AS TaiKhoanAdmin,
         ua.Email AS EmailAdmin,
         p.NgayDuyet,
         po.TrangThai AS TrangThaiPO,
         po.SoHoaDonNCC,
         po.AnhHoaDonNCC
       FROM phieunhapkho p
       LEFT JOIN nhasanxuat nsx ON p.MaNhaSanXuat = nsx.MaNhaSanXuat
       LEFT JOIN nguoidung uk ON p.MaNguoiDung = uk.MaNguoiDung
       LEFT JOIN nguoidung ua ON p.MaNguoiDung_Admin = ua.MaNguoiDung
       LEFT JOIN dondathang_ncc po ON p.MaDonDatHang = po.MaDonDatHang
       ORDER BY p.NgayNhap DESC, p.MaPhieuNhap DESC`
    );

    if (receipts.length === 0) {
      return res.status(200).json({
        success: true,
        message: 'Lấy danh sách phiếu nhập kho thành công',
        data: []
      });
    }

    const importIds = receipts.map((r) => r.MaPhieuNhap);
    const poIds = Array.from(
      new Set(
        receipts
          .map((r) => Number(r.MaDonDatHang))
          .filter((id) => Number.isInteger(id) && id > 0)
      )
    );

    const [details] = await pool.query(
      `SELECT
         ct.MaChiTietNhap,
         ct.MaPhieuNhap,
         ct.MaSanPham,
         ct.MaBienThe,
         bt.MaSKU,
         sp.TenSanPham,
         sp.Anh AS AnhSanPham,
         bt.AnhBienThe,
         COALESCE(bt.DungLuong, sp.DungLuong) AS DungLuong,
         COALESCE(bt.MauSac, sp.MauSac) AS MauSac,
         COALESCE(bt.GiaBan, sp.Gia, 0) AS GiaBan,
         COALESCE(bt.GiaNhapGanNhat, 0) AS GiaNhapGanNhat,
         COALESCE(bt.TonKho, sp.TonKho, 0) AS TonKhoHienTai,
         ct.SoLuongNhap,
         ct.DonGiaNhap,
         (ct.SoLuongNhap * ct.DonGiaNhap) AS ThanhTien
       FROM chitietphieunhap ct
       LEFT JOIN sanpham_bienthe bt ON ct.MaBienThe = bt.MaBienThe
       LEFT JOIN sanpham sp ON COALESCE(bt.MaSanPham, ct.MaSanPham) = sp.MaSanPham
       WHERE ct.MaPhieuNhap IN (?)
       ORDER BY ct.MaChiTietNhap ASC`,
      [importIds]
    );

    const poDetailsByKey = new Map();
    if (poIds.length > 0) {
      const [poDetailRows] = await pool.query(
        `SELECT
           MaDonDatHang,
           MaBienThe,
           SoLuongDat,
           DonGiaNhap,
           SoLuongThucNhan,
           SoLuongDatYeuCau,
           SoLuongLoi
         FROM chitiet_dondathang_ncc
         WHERE MaDonDatHang IN (?)`,
        [poIds]
      );
      for (const pd of poDetailRows) {
        poDetailsByKey.set(`${pd.MaDonDatHang}_${pd.MaBienThe}`, {
          SoLuongDat: Number(pd.SoLuongDat) || 0,
          SoLuongThucNhan: Number(pd.SoLuongThucNhan) || 0,
          SoLuongDatYeuCau: Number(pd.SoLuongDatYeuCau) || 0,
          SoLuongLoi: Number(pd.SoLuongLoi) || 0
        });
      }
    }

    const receiptPoMap = new Map(
      receipts.map((r) => [r.MaPhieuNhap, r.MaDonDatHang ? Number(r.MaDonDatHang) : null])
    );

    const detailsByImportId = new Map();
    for (const d of details) {
      if (!detailsByImportId.has(d.MaPhieuNhap)) {
        detailsByImportId.set(d.MaPhieuNhap, []);
      }
      const giaBan = Number(d.GiaBan) || 0;
      const anhBienThe =
        d.AnhBienThe && String(d.AnhBienThe).trim() !== ''
          ? String(d.AnhBienThe).trim()
          : d.AnhSanPham || null;
      const linkedPoId = receiptPoMap.get(d.MaPhieuNhap);
      const qcInfo =
        linkedPoId && d.MaBienThe
          ? poDetailsByKey.get(`${linkedPoId}_${d.MaBienThe}`) || null
          : null;

      detailsByImportId.get(d.MaPhieuNhap).push({
        MaChiTietNhap: d.MaChiTietNhap,
        MaSanPham: d.MaSanPham,
        MaBienThe: d.MaBienThe || null,
        MaSKU: d.MaSKU || null,
        TenSanPham: d.TenSanPham || `Sản phẩm #${d.MaSanPham}`,
        Anh: anhBienThe,
        AnhBienThe: anhBienThe,
        DungLuong: d.DungLuong || null,
        MauSac: d.MauSac || null,
        GiaBan: giaBan,
        Gia: giaBan,
        GiaNhapGanNhat: Number(d.GiaNhapGanNhat) || 0,
        TonKhoHienTai: Number(d.TonKhoHienTai) || 0,
        SoLuongNhap: Number(d.SoLuongNhap),
        DonGiaNhap: Number(d.DonGiaNhap),
        ThanhTien: Number(d.ThanhTien),
        SoLuongDat: qcInfo ? qcInfo.SoLuongDat : null,
        SoLuongThucNhan: qcInfo ? qcInfo.SoLuongThucNhan : null,
        SoLuongDatYeuCau: qcInfo ? qcInfo.SoLuongDatYeuCau : null,
        SoLuongLoi: qcInfo ? qcInfo.SoLuongLoi : null
      });
    }

    const data = receipts.map((r) => ({
      MaPhieuNhap: r.MaPhieuNhap,
      MaDonDatHang: r.MaDonDatHang || null,
      MaPO: r.MaDonDatHang ? formatPOCode(r.MaDonDatHang) : null,
      TrangThaiPO: r.TrangThaiPO || null,
      SoHoaDonNCC: r.SoHoaDonNCC || null,
      AnhHoaDonNCC: r.AnhHoaDonNCC || null,
      MaNhaSanXuat: r.MaNhaSanXuat,
      TenNhaSanXuat: r.TenNhaSanXuat || null,
      MaNguoiDung: r.MaNguoiDung,
      TaiKhoanKho: r.TaiKhoanKho || null,
      EmailKho: r.EmailKho || null,
      NgayNhap: r.NgayNhap,
      TongTienNhap: Number(r.TongTienNhap) || 0,
      GhiChu: r.GhiChu || null,
      TrangThai: r.TrangThai || 'ChoDuyet',
      MaNguoiDung_Admin: r.MaNguoiDung_Admin,
      TaiKhoanAdmin: r.TaiKhoanAdmin || null,
      EmailAdmin: r.EmailAdmin || null,
      NgayDuyet: r.NgayDuyet,
      ChiTiet: detailsByImportId.get(r.MaPhieuNhap) || []
    }));

    return res.status(200).json({
      success: true,
      message: 'Lấy danh sách phiếu nhập kho thành công',
      data
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 4. GET /api/v1/warehouse/inventory/incoming-purchase-orders
 * Lấy danh sách đơn đặt hàng từ NCC (dondathang_ncc) bao gồm:
 * - Nhóm "Dự kiến về / Đang vận chuyển": 'NCCDaXacNhan', 'NCCDangGiao' (giúp Kho chủ động nắm lịch hàng về)
 * - Nhóm đã giao / đã nhập: 'NCCDaGiaoKho', 'DaNhapKho'
 */
const getIncomingPurchaseOrders = async (req, res, next) => {
  try {
    const rawStatus = String(req.query?.status || 'ALL').trim();
    const allowedStatuses = [...INCOMING_PO_STATUSES, 'DU_KIEN_VE', 'UPCOMING', 'ALL'];
    const effectiveStatus = allowedStatuses.includes(rawStatus) ? rawStatus : 'ALL';

    let whereSql = 'WHERE po.TrangThai IN (?)';
    let params = [INCOMING_PO_STATUSES];

    if (effectiveStatus === 'DU_KIEN_VE' || effectiveStatus === 'UPCOMING') {
      whereSql = 'WHERE po.TrangThai IN (?)';
      params = [UPCOMING_PO_STATUSES];
    } else if (effectiveStatus !== 'ALL') {
      whereSql = 'WHERE po.TrangThai = ?';
      params = [effectiveStatus];
    }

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
         po.LyDoTuChoi,
         po.NgayTao,
         po.NgayXacNhan,
         po.NgayGiaoKho,
         ncc.TenNhaCungCap AS TenNhaCungCap,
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

    if (poRows.length === 0) {
      return res.status(200).json({
        success: true,
        message: 'Lấy danh sách đơn hàng chờ về từ NCC thành công',
        summary: {
          total: 0,
          upcomingTotal: 0,
          confirmedUpcoming: 0,
          inTransit: 0,
          deliveredToWarehouse: 0,
          imported: 0,
          readyToInspect: 0,
          pendingApproval: 0
        },
        data: []
      });
    }

    const poIds = poRows.map((r) => r.MaDonDatHang);

    const [[detailRows], [linkedReceipts]] = await Promise.all([
      pool.query(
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
      ),
      pool.query(
        `SELECT
           p.MaPhieuNhap,
           p.MaDonDatHang,
           p.TrangThai,
           p.NgayNhap,
           p.TongTienNhap,
           p.GhiChu,
           p.NgayDuyet,
           uk.TaiKhoan AS TaiKhoanKho,
           ua.TaiKhoan AS TaiKhoanAdmin
         FROM phieunhapkho p
         LEFT JOIN nguoidung uk ON p.MaNguoiDung = uk.MaNguoiDung
         LEFT JOIN nguoidung ua ON p.MaNguoiDung_Admin = ua.MaNguoiDung
         WHERE p.MaDonDatHang IN (?)
         ORDER BY p.MaPhieuNhap DESC`,
        [poIds]
      )
    ]);

    const itemsByPoId = new Map();
    for (const item of detailRows) {
      const soLuongDat = Number(item.SoLuongDat) || 0;
      const donGiaNhap = Number(item.DonGiaNhap) || 0;
      const anhBienThe =
        item.AnhBienThe && String(item.AnhBienThe).trim() !== ''
          ? String(item.AnhBienThe).trim()
          : item.AnhSanPham || null;

      const formatted = {
        MaCT: item.MaCT,
        MaDonDatHang: item.MaDonDatHang,
        MaBienThe: item.MaBienThe,
        MaSanPham: item.MaSanPham,
        TenSanPham: item.TenSanPham,
        MaSKU: item.MaSKU,
        MauSac: item.MauSac || null,
        DungLuong: item.DungLuong || null,
        Anh: anhBienThe,
        AnhBienThe: anhBienThe,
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
      itemsByPoId.get(item.MaDonDatHang).push(formatted);
    }

    const receiptsByPoId = new Map();
    for (const r of linkedReceipts) {
      if (!receiptsByPoId.has(r.MaDonDatHang)) {
        receiptsByPoId.set(r.MaDonDatHang, []);
      }
      receiptsByPoId.get(r.MaDonDatHang).push({
        MaPhieuNhap: r.MaPhieuNhap,
        MaPhieuNhapCode: formatReceiptCode(r.MaPhieuNhap),
        TrangThai: r.TrangThai,
        NgayNhap: r.NgayNhap,
        TongTienNhap: Number(r.TongTienNhap) || 0,
        GhiChu: r.GhiChu || null,
        NgayDuyet: r.NgayDuyet || null,
        TaiKhoanKho: r.TaiKhoanKho || null,
        TaiKhoanAdmin: r.TaiKhoanAdmin || null
      });
    }

    const data = poRows.map((row) => {
      const chiTiet = itemsByPoId.get(row.MaDonDatHang) || [];
      const receipts = receiptsByPoId.get(row.MaDonDatHang) || [];
      const latestReceipt = receipts[0] || null;
      const pendingReceipt = receipts.find((r) => r.TrangThai === 'ChoDuyet') || null;
      const approvedReceipt = receipts.find((r) => r.TrangThai === 'DaDuyet') || null;

      const tongSoLuongDat = chiTiet.reduce((sum, i) => sum + i.SoLuongDat, 0);
      const tongGiaTri = chiTiet.reduce((sum, i) => sum + i.ThanhTien, 0);
      const groupMeta = resolveIncomingPOGroup(row.TrangThai);

      return {
        MaDonDatHang: row.MaDonDatHang,
        MaPO: formatPOCode(row.MaDonDatHang),
        MaNhaCungCap: row.MaNhaCungCap,
        TenNhaCungCap: row.TenNhaCungCap,
        SoDienThoaiNCC: row.SoDienThoaiNCC || null,
        EmailNCC: row.EmailNCC || null,
        DiaChiNCC: row.DiaChiNCC || null,
        MaAdminTao: row.MaAdminTao || null,
        TenAdminTao: row.TenAdminTao || 'SmartZone Admin',
        EmailAdminTao: row.EmailAdminTao || null,
        TrangThai: row.TrangThai,
        NhomTrangThai: groupMeta.NhomTrangThai,
        MaNhomTrangThai: groupMeta.MaNhomTrangThai,
        TrangThaiLabel: groupMeta.TrangThaiLabel,
        IsUpcoming: groupMeta.IsUpcoming,
        CanInspect: row.TrangThai === 'NCCDaGiaoKho' && !pendingReceipt && !approvedReceipt,
        SoHoaDonNCC: row.SoHoaDonNCC || null,
        AnhHoaDonNCC: row.AnhHoaDonNCC || null,
        GhiChuNCC: row.GhiChuNCC || null,
        GhiChuAdmin: row.GhiChuAdmin || null,
        LyDoTuChoi: row.LyDoTuChoi || null,
        NgayTao: row.NgayTao,
        NgayXacNhan: row.NgayXacNhan || null,
        NgayGiaoKho: row.NgayGiaoKho || null,
        SoMatHang: chiTiet.length,
        TongSoLuongDat: tongSoLuongDat,
        TongGiaTri: tongGiaTri,
        HasPendingReceipt: Boolean(pendingReceipt),
        HasApprovedReceipt: Boolean(approvedReceipt),
        PhieuNhapLienKet: pendingReceipt || approvedReceipt || latestReceipt,
        ChiTiet: chiTiet
      };
    });

    const readyToInspect = data.filter(
      (po) => po.TrangThai === 'NCCDaGiaoKho' && !po.HasPendingReceipt && !po.HasApprovedReceipt
    ).length;
    const pendingApproval = data.filter((po) => po.HasPendingReceipt).length;
    const confirmedUpcoming = data.filter((po) => po.TrangThai === 'NCCDaXacNhan').length;
    const inTransit = data.filter((po) => po.TrangThai === 'NCCDangGiao').length;
    const upcomingTotal = confirmedUpcoming + inTransit;
    const deliveredToWarehouse = data.filter((po) => po.TrangThai === 'NCCDaGiaoKho').length;
    const imported = data.filter((po) => po.TrangThai === 'DaNhapKho').length;

    return res.status(200).json({
      success: true,
      message: 'Lấy danh sách đơn hàng chờ về từ NCC thành công',
      summary: {
        total: data.length,
        upcomingTotal,
        confirmedUpcoming,
        inTransit,
        deliveredToWarehouse,
        imported,
        readyToInspect,
        pendingApproval
      },
      data
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 5. POST /api/v1/warehouse/inventory/purchase-orders/:id/receive
 * Nhân viên Kho kiểm đếm & lập phiếu nhập kho từ đơn đặt hàng NCC (dondathang_ncc ở trạng thái NCCDaGiaoKho):
 * - Nhận từng biến thể: SoLuongThucNhan, SoLuongDatYeuCau, SoLuongLoi
 * - Cập nhật kết quả kiểm đếm vào chitiet_dondathang_ncc
 * - Nếu toàn bộ lô hàng lỗi 100% (tongSoLuongDatYeuCau === 0 và tongSoLuongLoi === tongSoLuongThucNhan):
 *   + Ghi nhận biên bản kiểm đếm vào chitiet_dondathang_ncc
 *   + Chuyển dondathang_ncc sang 'TuChoi' (kèm ghi chú trả hàng toàn bộ vào LyDoTuChoi)
 *   + Không tạo phiếu nhập kho (phieunhapkho) / không cộng tồn kho
 *   + Bắn thông báo cho Admin (VaiTroNhan = 1) và NCC (VaiTroNhan = 4, MaNhaCungCap)
 * - Ngược lại (tongSoLuongDatYeuCau > 0):
 *   + Lưu phiếu nhập kho vào phieunhapkho (liên kết MaDonDatHang) ở trạng thái ChoDuyet
 *   + Lưu chitietphieunhap với SoLuongNhap = SoLuongDatYeuCau (chỉ các biến thể có SL đạt > 0)
 *   + Bắn thông báo cho Admin (VaiTroNhan = 1)
 */
const receivePurchaseOrder = async (req, res, next) => {
  let connection;
  try {
    const orderId = Number(req.params.id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Mã đơn đặt hàng NCC không hợp lệ'
      });
    }

    const userId = req.user ? (req.user.MaNguoiDung || req.user.id) : null;
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Không tìm thấy thông tin nhân viên kho thực hiện'
      });
    }

    const body = req.body || {};
    const rawItems =
      body.items ?? body.ChiTiet ?? body.chiTiet ?? body.ChiTietKiemDem ?? body.details;
    const rawGhiChu = body.GhiChu ?? body.ghiChu ?? '';
    const ghiChu = String(rawGhiChu || '').trim() || null;

    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập kết quả kiểm đếm cho các biến thể trong đơn đặt hàng'
      });
    }

    connection = await pool.getConnection();
    await connection.beginTransaction();

    // 1. Khóa dòng đơn đặt hàng NCC
    const [poRows] = await connection.query(
      `SELECT
         po.MaDonDatHang,
         po.MaNhaCungCap,
         po.TrangThai,
         po.SoHoaDonNCC,
         po.AnhHoaDonNCC,
         ncc.TenNhaCungCap AS TenNhaCungCap
       FROM dondathang_ncc po
       INNER JOIN nhacungcap ncc ON po.MaNhaCungCap = ncc.MaNhaCungCap
       WHERE po.MaDonDatHang = ?
       FOR UPDATE`,
      [orderId]
    );

    if (poRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: `Đơn đặt hàng #${orderId} không tồn tại`
      });
    }

    const po = poRows[0];
    const poCode = formatPOCode(orderId);

    if (po.TrangThai !== 'NCCDaGiaoKho') {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: `Chỉ có thể kiểm đếm & lập phiếu nhập cho đơn ở trạng thái 'NCCDaGiaoKho' (trạng thái hiện tại của ${poCode}: ${po.TrangThai})`
      });
    }

    // 2. Chống lập trùng phiếu nhập kho nếu đơn đã có phiếu ChoDuyet hoặc DaDuyet
    const [existingReceipts] = await connection.query(
      `SELECT MaPhieuNhap, TrangThai
       FROM phieunhapkho
       WHERE MaDonDatHang = ? AND TrangThai IN ('ChoDuyet', 'DaDuyet')
       FOR UPDATE`,
      [orderId]
    );

    if (existingReceipts.length > 0) {
      await connection.rollback();
      const dup = existingReceipts[0];
      const dupCode = formatReceiptCode(dup.MaPhieuNhap);
      const stateLabel = dup.TrangThai === 'DaDuyet' ? 'đã được phê duyệt' : 'đang chờ Admin phê duyệt';
      return res.status(400).json({
        success: false,
        message: `Đơn đặt hàng ${poCode} đã có phiếu nhập ${dupCode} (${stateLabel}), không thể lập thêm phiếu trùng lặp`
      });
    }

    // 3. Tải toàn bộ biến thể gốc của đơn đặt hàng NCC
    const [poDetails] = await connection.query(
      `SELECT
         ct.MaCT,
         ct.MaDonDatHang,
         ct.MaBienThe,
         ct.SoLuongDat,
         ct.DonGiaNhap,
         bt.MaSanPham,
         bt.MaSKU,
         bt.MauSac,
         bt.DungLuong,
         bt.TonKho,
         bt.AnhBienThe,
         sp.TenSanPham,
         sp.Anh AS AnhSanPham
       FROM chitiet_dondathang_ncc ct
       INNER JOIN sanpham_bienthe bt ON ct.MaBienThe = bt.MaBienThe
       INNER JOIN sanpham sp ON bt.MaSanPham = sp.MaSanPham
       WHERE ct.MaDonDatHang = ?
       ORDER BY ct.MaCT ASC
       FOR UPDATE`,
      [orderId]
    );

    if (poDetails.length === 0) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: `Đơn đặt hàng ${poCode} không có chi tiết biến thể nào`
      });
    }

    const detailByMaCT = new Map(poDetails.map((d) => [Number(d.MaCT), d]));
    const detailByMaBienThe = new Map(poDetails.map((d) => [Number(d.MaBienThe), d]));
    const matchedMaCTs = new Set();
    const validatedLines = [];

    for (let idx = 0; idx < rawItems.length; idx += 1) {
      const row = rawItems[idx] || {};
      const maCT = row.MaCT !== undefined && row.MaCT !== null ? Number(row.MaCT) : null;
      const maBienThe =
        row.MaBienThe !== undefined && row.MaBienThe !== null
          ? Number(row.MaBienThe)
          : row.maBienThe !== undefined && row.maBienThe !== null
          ? Number(row.maBienThe)
          : null;

      const poLine =
        (maCT && detailByMaCT.get(maCT)) ||
        (maBienThe && detailByMaBienThe.get(maBienThe)) ||
        null;

      if (!poLine) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: `Dòng #${idx + 1}: Không tìm thấy biến thể tương ứng trong đơn đặt hàng ${poCode}`
        });
      }

      if (matchedMaCTs.has(Number(poLine.MaCT))) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: `Biến thể ${poLine.MaSKU} bị trùng lặp trong dữ liệu kiểm đếm`
        });
      }
      matchedMaCTs.add(Number(poLine.MaCT));

      const label = formatVariantDisplayName(
        poLine.TenSanPham,
        poLine.MauSac,
        poLine.DungLuong,
        poLine.MaSKU
      );

      const soLuongThucNhan = Number(row.SoLuongThucNhan ?? row.soLuongThucNhan);
      const soLuongDatYeuCau = Number(row.SoLuongDatYeuCau ?? row.soLuongDatYeuCau);
      const rawSoLuongLoi = row.SoLuongLoi ?? row.soLuongLoi;

      if (!Number.isInteger(soLuongThucNhan) || soLuongThucNhan < 0) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: `${label}: Số lượng thực nhận phải là số nguyên không âm (≥ 0)`
        });
      }

      if (!Number.isInteger(soLuongDatYeuCau) || soLuongDatYeuCau < 0) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: `${label}: Số lượng đạt yêu cầu phải là số nguyên không âm (≥ 0)`
        });
      }

      if (soLuongDatYeuCau > soLuongThucNhan) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: `${label}: Số lượng đạt yêu cầu (${soLuongDatYeuCau}) không được lớn hơn số lượng thực nhận (${soLuongThucNhan})`
        });
      }

      const soLuongLoi =
        rawSoLuongLoi !== undefined && rawSoLuongLoi !== null && String(rawSoLuongLoi).trim() !== ''
          ? Number(rawSoLuongLoi)
          : soLuongThucNhan - soLuongDatYeuCau;

      if (!Number.isInteger(soLuongLoi) || soLuongLoi < 0) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: `${label}: Số lượng lỗi phải là số nguyên không âm (≥ 0)`
        });
      }

      if (soLuongDatYeuCau + soLuongLoi !== soLuongThucNhan) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: `${label}: Tổng SL đạt yêu cầu (${soLuongDatYeuCau}) + SL lỗi (${soLuongLoi}) phải bằng SL thực nhận (${soLuongThucNhan})`
        });
      }

      validatedLines.push({
        poLine,
        soLuongDat: Number(poLine.SoLuongDat) || 0,
        donGiaNhap: Number(poLine.DonGiaNhap) || 0,
        soLuongThucNhan,
        soLuongDatYeuCau,
        soLuongLoi
      });
    }

    if (matchedMaCTs.size !== poDetails.length) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: `Vui lòng nhập đầy đủ kết quả kiểm đếm cho toàn bộ ${poDetails.length} biến thể của đơn ${poCode}`
      });
    }

    const tongSoLuongDat = validatedLines.reduce((sum, l) => sum + l.soLuongDat, 0);
    const tongSoLuongThucNhan = validatedLines.reduce((sum, l) => sum + l.soLuongThucNhan, 0);
    const tongSoLuongDatYeuCau = validatedLines.reduce((sum, l) => sum + l.soLuongDatYeuCau, 0);
    const tongSoLuongLoi = validatedLines.reduce((sum, l) => sum + l.soLuongLoi, 0);

    if (tongSoLuongThucNhan <= 0) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: 'Tổng số lượng thực nhận phải lớn hơn 0 để lập biên bản kiểm đếm'
      });
    }

    const isAllDefective =
      tongSoLuongDatYeuCau === 0 && tongSoLuongLoi === tongSoLuongThucNhan;

    if (tongSoLuongDatYeuCau <= 0 && !isAllDefective) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message:
          'Phải có ít nhất 1 sản phẩm đạt yêu cầu (SoLuongDatYeuCau > 0) để lập phiếu nhập kho'
      });
    }

    // 4. Lưu kết quả kiểm đếm vào chitiet_dondathang_ncc cho tất cả biến thể của PO
    for (const line of validatedLines) {
      await connection.query(
        `UPDATE chitiet_dondathang_ncc
         SET SoLuongThucNhan = ?,
             SoLuongDatYeuCau = ?,
             SoLuongLoi = ?
         WHERE MaCT = ? AND MaDonDatHang = ?`,
        [
          line.soLuongThucNhan,
          line.soLuongDatYeuCau,
          line.soLuongLoi,
          line.poLine.MaCT,
          orderId
        ]
      );
    }

    // 5A. Trường hợp toàn bộ lô hàng lỗi 100%: chuyển PO sang 'TuChoi', không tạo phiếu nhập kho
    if (isAllDefective) {
      const returnBaseNote = `Trả hàng toàn bộ do lô hàng lỗi 100% (Thực nhận ${tongSoLuongThucNhan}/${tongSoLuongDat}, Đạt 0, Lỗi ${tongSoLuongLoi})`;
      const returnReason = (
        ghiChu ? `${returnBaseNote}. Ghi chú kho: ${ghiChu}` : returnBaseNote
      ).slice(0, 255);

      await connection.query(
        `UPDATE dondathang_ncc
         SET TrangThai = 'TuChoi',
             LyDoTuChoi = ?
         WHERE MaDonDatHang = ?`,
        [returnReason, orderId]
      );

      await connection.commit();

      const inspectionDetails = validatedLines.map((line) => ({
        MaCT: line.poLine.MaCT,
        MaBienThe: line.poLine.MaBienThe,
        MaSanPham: line.poLine.MaSanPham,
        MaSKU: line.poLine.MaSKU,
        TenSanPham: line.poLine.TenSanPham,
        MauSac: line.poLine.MauSac || null,
        DungLuong: line.poLine.DungLuong || null,
        SoLuongDat: line.soLuongDat,
        SoLuongThucNhan: line.soLuongThucNhan,
        SoLuongDatYeuCau: line.soLuongDatYeuCau,
        SoLuongLoi: line.soLuongLoi,
        DonGiaNhap: line.donGiaNhap
      }));

      await Promise.all([
        pushNotification({
          vaiTroNhan: 1,
          tieuDe: `Đơn ${poCode} bị từ chối — Lô hàng lỗi 100% (Trả hàng toàn bộ)`,
          noiDung: `Kho đã kiểm đếm đơn ${poCode} từ ${po.TenNhaCungCap} (HĐ: ${po.SoHoaDonNCC || 'N/A'}): Đặt ${tongSoLuongDat} · Thực nhận ${tongSoLuongThucNhan} · Đạt chuẩn 0 · Lỗi ${tongSoLuongLoi} (100%). Hệ thống đã chuyển đơn PO sang trạng thái Từ chối (trả hàng toàn bộ) và không lập phiếu nhập kho.${ghiChu ? ` Ghi chú kho: ${ghiChu}` : ''}`,
          loaiThongBao: 'KhoVan',
          lienKet: '/admin/purchase-orders'
        }),
        pushNotification({
          vaiTroNhan: 4,
          maNhaCungCap: po.MaNhaCungCap,
          tieuDe: `Đơn đặt hàng ${poCode} bị từ chối — Trả hàng toàn bộ (Lỗi 100%)`,
          noiDung: `Kho SmartZone đã kiểm đếm đơn ${poCode}${po.SoHoaDonNCC ? ` (HĐ: ${po.SoHoaDonNCC})` : ''} và ghi nhận toàn bộ ${tongSoLuongThucNhan} sản phẩm thực nhận đều bị lỗi (0 đạt yêu cầu). Đơn hàng đã chuyển sang trạng thái Từ chối để hoàn trả toàn bộ lô hàng.${ghiChu ? ` Ghi chú kho: ${ghiChu}` : ''}`,
          loaiThongBao: 'KhoVan',
          lienKet: '/supplier/orders'
        })
      ]);

      return res.status(200).json({
        success: true,
        message: `Đã ghi nhận biên bản kiểm đếm đơn ${poCode}: toàn bộ lô hàng lỗi 100% (${tongSoLuongLoi}/${tongSoLuongThucNhan}). Đơn đặt hàng đã chuyển sang Từ chối (trả hàng toàn bộ) và không tạo phiếu nhập kho.`,
        data: {
          MaPhieuNhap: null,
          MaPhieuNhapCode: null,
          PhieuNhapCreated: false,
          AllDefectiveReturned: true,
          MaDonDatHang: orderId,
          MaPO: poCode,
          TrangThai: 'TuChoi',
          TrangThaiPO: 'TuChoi',
          LyDoTuChoi: returnReason,
          MaNhaCungCap: po.MaNhaCungCap,
          MaNhaSanXuat: po.MaNhaCungCap,
          TenNhaCungCap: po.TenNhaCungCap,
          TenNhaSanXuat: po.TenNhaCungCap,
          SoHoaDonNCC: po.SoHoaDonNCC || null,
          AnhHoaDonNCC: po.AnhHoaDonNCC || null,
          TongTienNhap: 0,
          TongSoLuongDat: tongSoLuongDat,
          TongSoLuongThucNhan: tongSoLuongThucNhan,
          TongSoLuongDatYeuCau: 0,
          TongSoLuongLoi: tongSoLuongLoi,
          GhiChu: returnReason,
          ChiTietKiemDem: inspectionDetails,
          ChiTietPhieuNhap: []
        }
      });
    }

    // Tổng tiền nhập thực tế chỉ tính theo số lượng đạt chuẩn QC được phép nhập kho
    const tongTienNhap = validatedLines.reduce(
      (sum, l) => sum + l.soLuongDatYeuCau * l.donGiaNhap,
      0
    );

    // 5B. Tạo phiếu nhập kho liên kết MaDonDatHang ở trạng thái ChoDuyet
    const autoSummaryNote = ghiChu
      ? ghiChu
      : `Kiểm đếm tiếp nhận đơn ${poCode} (HĐ NCC: ${po.SoHoaDonNCC || 'N/A'}) — Nhận ${tongSoLuongThucNhan}/${tongSoLuongDat}, Đạt ${tongSoLuongDatYeuCau}, Lỗi ${tongSoLuongLoi}`;

    const [phieuResult] = await connection.query(
      `INSERT INTO phieunhapkho (MaDonDatHang, MaNhaCungCap, MaNguoiDung, TongTienNhap, GhiChu, TrangThai)
       VALUES (?, ?, ?, ?, ?, 'ChoDuyet')`,
      [orderId, po.MaNhaCungCap, userId, tongTienNhap, autoSummaryNote]
    );

    const maPhieuNhap = phieuResult.insertId;
    const receiptCode = formatReceiptCode(maPhieuNhap);
    const insertedDetails = [];

    // 6. Chèn chi tiết phiếu nhập kho cho các biến thể có SoLuongDatYeuCau > 0
    for (const line of validatedLines) {
      if (line.soLuongDatYeuCau > 0) {
        const [detailRes] = await connection.query(
          `INSERT INTO chitietphieunhap (MaPhieuNhap, MaSanPham, MaBienThe, SoLuongNhap, DonGiaNhap)
           VALUES (?, ?, ?, ?, ?)`,
          [
            maPhieuNhap,
            line.poLine.MaSanPham,
            line.poLine.MaBienThe,
            line.soLuongDatYeuCau,
            line.donGiaNhap
          ]
        );

        insertedDetails.push({
          MaChiTietNhap: detailRes.insertId,
          MaCT: line.poLine.MaCT,
          MaBienThe: line.poLine.MaBienThe,
          MaSanPham: line.poLine.MaSanPham,
          MaSKU: line.poLine.MaSKU,
          TenSanPham: line.poLine.TenSanPham,
          MauSac: line.poLine.MauSac || null,
          DungLuong: line.poLine.DungLuong || null,
          SoLuongDat: line.soLuongDat,
          SoLuongThucNhan: line.soLuongThucNhan,
          SoLuongDatYeuCau: line.soLuongDatYeuCau,
          SoLuongLoi: line.soLuongLoi,
          SoLuongNhap: line.soLuongDatYeuCau,
          DonGiaNhap: line.donGiaNhap,
          ThanhTien: line.soLuongDatYeuCau * line.donGiaNhap
        });
      }
    }

    await connection.commit();

    // 7. Bắn thông báo cho Admin (VaiTroNhan = 1) để đối chiếu 3 bên & phê duyệt
    const defectNote =
      tongSoLuongLoi > 0 ? `, loại trừ ${tongSoLuongLoi} máy lỗi` : '';
    await pushNotification({
      vaiTroNhan: 1,
      tieuDe: `Phiếu nhập ${receiptCode} (${poCode}) chờ đối chiếu & phê duyệt`,
      noiDung: `Kho đã kiểm đếm xong đơn ${poCode} từ ${po.TenNhaCungCap} (HĐ: ${po.SoHoaDonNCC || 'N/A'}): Đặt ${tongSoLuongDat} · Thực nhận ${tongSoLuongThucNhan} · Đạt chuẩn ${tongSoLuongDatYeuCau}${defectNote}. Giá trị nhập: ${Math.round(tongTienNhap).toLocaleString('vi-VN')}đ. Vui lòng đối chiếu 3 bên và phê duyệt.`,
      loaiThongBao: 'KhoVan',
      lienKet: '/admin/inventory/adjustments'
    });

    return res.status(201).json({
      success: true,
      message: `Đã kiểm đếm và lập phiếu nhập kho ${receiptCode} cho đơn ${poCode} thành công. Phiếu đang chờ Admin đối chiếu và phê duyệt.`,
      data: {
        MaPhieuNhap: maPhieuNhap,
        MaPhieuNhapCode: receiptCode,
        MaDonDatHang: orderId,
        MaPO: poCode,
        MaNhaSanXuat: po.MaNhaCungCap,
        TenNhaSanXuat: po.TenNhaCungCap,
        SoHoaDonNCC: po.SoHoaDonNCC || null,
        AnhHoaDonNCC: po.AnhHoaDonNCC || null,
        TongTienNhap: tongTienNhap,
        TongSoLuongDat: tongSoLuongDat,
        TongSoLuongThucNhan: tongSoLuongThucNhan,
        TongSoLuongDatYeuCau: tongSoLuongDatYeuCau,
        TongSoLuongLoi: tongSoLuongLoi,
        GhiChu: autoSummaryNote,
        TrangThai: 'ChoDuyet',
        ChiTietPhieuNhap: insertedDetails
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
  getWarehouseVariants,
  getWarehouseStockList,
  getInventoryHistory,
  getAdjustRequests,
  importInventory,
  createAdjustRequest,
  getImportReceipts,
  getIncomingPurchaseOrders,
  receivePurchaseOrder
};
