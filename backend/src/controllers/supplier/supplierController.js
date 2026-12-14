const { pool } = require('../../../config/db');
const { pushNotification } = require('../../utils/notificationHelper');
const { ensureSoftDeleteSchema } = require('../../utils/productSoftDelete');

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

const generateElectronicInvoiceCode = (orderId, date = new Date()) => {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const poPart = String(orderId).padStart(4, '0');
  const randPart = String(Math.floor(1000 + Math.random() * 9000));
  return `HDDT-${yyyy}-${mm}${dd}-${poPart}-${randPart}`;
};

let ensureElectronicDocSchemaPromise = null;

/**
 * Đảm bảo cột `dondathang_ncc.AnhHoaDonNCC` đủ dung lượng (LONGTEXT) để lưu chuỗi JSON
 * chứng từ giao hàng / hóa đơn điện tử có cấu trúc, đồng thời tương thích ngược với URL ảnh/PDF cũ.
 */
const ensureElectronicDocumentSchema = () => {
  if (!ensureElectronicDocSchemaPromise) {
    ensureElectronicDocSchemaPromise = (async () => {
      const [rows] = await pool.query(
        `SELECT DATA_TYPE, CHARACTER_MAXIMUM_LENGTH
         FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME = 'dondathang_ncc'
           AND COLUMN_NAME = 'AnhHoaDonNCC'
         LIMIT 1`
      );
      if (rows.length === 0) return;

      const col = rows[0];
      const dataType = String(col.DATA_TYPE || '').toLowerCase();
      const maxLen = Number(col.CHARACTER_MAXIMUM_LENGTH) || 0;

      if (dataType === 'varchar' || (maxLen > 0 && maxLen < 65535)) {
        await pool.query(
          `ALTER TABLE \`dondathang_ncc\`
             MODIFY COLUMN \`AnhHoaDonNCC\` LONGTEXT DEFAULT NULL
             COMMENT 'Chứng từ giao hàng NCC: JSON hóa đơn điện tử chuẩn hóa hoặc URL ảnh/PDF cũ'`
        );
      }
    })().catch((error) => {
      ensureElectronicDocSchemaPromise = null;
      throw error;
    });
  }
  return ensureElectronicDocSchemaPromise;
};

const parseMaybeJsonObject = (rawValue) => {
  if (rawValue && typeof rawValue === 'object' && !Array.isArray(rawValue)) {
    return rawValue;
  }
  if (typeof rawValue === 'string') {
    const trimmed = rawValue.trim();
    if (!trimmed || !trimmed.startsWith('{')) return null;
    try {
      const parsed = JSON.parse(trimmed);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  return null;
};

const isLegacyDocumentUrl = (value) => {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.startsWith('{')) return false;
  return /^(https?:\/\/|\/|uploads\/|assets\/)/i.test(trimmed);
};

/**
 * Chuẩn hóa dữ liệu cột `AnhHoaDonNCC` khi đọc từ CSDL:
 * - Nếu là chuỗi JSON hóa đơn điện tử -> trả về `ChungTuDienTu` (object), `LoaiChungTu: 'HOA_DON_DIEN_TU'`
 * - Nếu là URL ảnh/PDF cũ -> giữ tương thích ngược với `AnhHoaDonUrl` và `LoaiChungTu: 'HINH_ANH' | 'TEP_PDF'`
 */
const parseDeliveryDocument = (rawValue) => {
  if (rawValue === undefined || rawValue === null) {
    return {
      ChungTuDienTu: null,
      LoaiChungTu: null,
      AnhHoaDonUrl: null
    };
  }

  const trimmed = String(rawValue).trim();
  if (!trimmed) {
    return {
      ChungTuDienTu: null,
      LoaiChungTu: null,
      AnhHoaDonUrl: null
    };
  }

  const parsedJson = parseMaybeJsonObject(trimmed);
  if (parsedJson) {
    return {
      ChungTuDienTu: parsedJson,
      LoaiChungTu: parsedJson.LoaiChungTu || 'HOA_DON_DIEN_TU',
      AnhHoaDonUrl: parsedJson.TepDinhKemUrl || null
    };
  }

  const isPdf = /\.pdf(\?.*)?$/i.test(trimmed) || /\/raw\/upload\//i.test(trimmed);
  return {
    ChungTuDienTu: null,
    LoaiChungTu: isPdf ? 'TEP_PDF' : 'HINH_ANH',
    AnhHoaDonUrl: trimmed
  };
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
 * Lấy danh sách hãng sản xuất (nhasanxuat) mà Nhà cung cấp được phép phân phối
 */
const fetchSupplierAuthorizedBrands = async (maNhaCungCap, dbConn = pool) => {
  const [rows] = await dbConn.query(
    `SELECT
       nsx.MaNhaSanXuat,
       nsx.TenNhaSanXuat
     FROM nhacungcap_nhasanxuat nn
     INNER JOIN nhasanxuat nsx ON nn.MaNhaSanXuat = nsx.MaNhaSanXuat
     WHERE nn.MaNhaCungCap = ?
     ORDER BY nsx.TenNhaSanXuat ASC, nsx.MaNhaSanXuat ASC`,
    [maNhaCungCap]
  );

  return rows.map((row) => ({
    MaNhaSanXuat: Number(row.MaNhaSanXuat),
    TenNhaSanXuat: row.TenNhaSanXuat
  }));
};

/**
 * Truy vấn danh mục sản phẩm thuộc các hãng mà Nhà cung cấp được phép phân phối,
 * gom nhóm theo từng Phiên bản sản phẩm (`sp.MaSanPham`), kèm mức giá sỉ chung hiện tại
 * trong `nhacungcap_banggia` (null nếu chưa báo giá) và mảng `variants` các biến thể màu sắc.
 * Tuyệt đối KHÔNG trả về trường `TonKho`.
 */
const fetchSupplierCatalogItems = async (
  maNhaCungCap,
  { variantIds = null, productIds = null, dbConn = pool } = {}
) => {
  await ensureSoftDeleteSchema();

  const conditions = [
    'sp.IsDeleted = 0',
    'bt.IsDeleted = 0',
    "((bt.TrangThai != 'NgungBan' AND sp.TrangThai != 'NgungBan') OR COALESCE(sp.TonKho, 0) <= 0 OR dx_app.MaDeXuat IS NOT NULL)"
  ];
  const params = [maNhaCungCap, maNhaCungCap, maNhaCungCap];

  if (Array.isArray(variantIds) && variantIds.length > 0) {
    conditions.push('bt.MaBienThe IN (?)');
    params.push(variantIds);
  }

  if (Array.isArray(productIds) && productIds.length > 0) {
    conditions.push('sp.MaSanPham IN (?)');
    params.push(productIds);
  }

  const [rows] = await dbConn.query(
    `SELECT
       sp.MaSanPham,
       sp.TenSanPham,
       sp.NhomSanPham,
       sp.TrangThai AS TrangThaiSanPham,
       sp.MaNhaSanXuat,
       nsx.TenNhaSanXuat,
       COALESCE(NULLIF(TRIM(sp.DungLuong), ''), NULLIF(TRIM(bt.DungLuong), '')) AS DungLuong,
       NULLIF(TRIM(sp.Anh), '') AS AnhSanPham,
       COALESCE(NULLIF(sp.Gia, 0), NULLIF(bt.GiaBan, 0), NULLIF(dx_app.GiaBanDuKien, 0), 0) AS GiaBanLe,
       bt.MaBienThe,
       bt.MaSKU,
       COALESCE(NULLIF(TRIM(bt.MauSac), ''), NULLIF(TRIM(sp.MauSac), '')) AS MauSac,
       COALESCE(NULLIF(TRIM(bt.AnhBienThe), ''), NULLIF(TRIM(sp.Anh), '')) AS AnhBienThe,
       COALESCE(bg.GiaBaoGia, dx_app.GiaBaoGiaSi) AS GiaBaoGia,
       COALESCE(bg.GhiChu, dx_app.GhiChuNCC) AS GhiChu,
       COALESCE(bg.NgayCapNhat, dx_app.NgayTao) AS NgayCapNhat,
       dx_app.MaDeXuat AS MaDeXuatNguon
     FROM sanpham_bienthe bt
     INNER JOIN sanpham sp ON bt.MaSanPham = sp.MaSanPham
     INNER JOIN nhacungcap_nhasanxuat nn
       ON sp.MaNhaSanXuat = nn.MaNhaSanXuat
      AND nn.MaNhaCungCap = ?
     LEFT JOIN nhasanxuat nsx ON sp.MaNhaSanXuat = nsx.MaNhaSanXuat
     LEFT JOIN nhacungcap_banggia bg
       ON bg.MaBienThe = bt.MaBienThe
      AND bg.MaNhaCungCap = ?
     LEFT JOIN (
       SELECT
         d1.MaDeXuat,
         d1.MaNhaCungCap,
         d1.MaBienTheDaTao,
         d1.GiaBaoGiaSi,
         d1.GiaBanDuKien,
         d1.GhiChuNCC,
         d1.NgayTao
       FROM nhacungcap_sanpham_dexuat d1
       INNER JOIN (
         SELECT MaNhaCungCap, MaBienTheDaTao, MAX(MaDeXuat) AS MaxMaDeXuat
         FROM nhacungcap_sanpham_dexuat
         WHERE TrangThai = 'DaDuyet' AND MaBienTheDaTao IS NOT NULL
         GROUP BY MaNhaCungCap, MaBienTheDaTao
       ) d2 ON d1.MaDeXuat = d2.MaxMaDeXuat
     ) dx_app
       ON dx_app.MaBienTheDaTao = bt.MaBienThe
      AND dx_app.MaNhaCungCap = ?
     WHERE ${conditions.join(' AND ')}
     ORDER BY nsx.TenNhaSanXuat ASC, sp.TenSanPham ASC, sp.MaSanPham ASC, bt.MaBienThe ASC`,
    params
  );

  const productMap = new Map();

  for (const row of rows) {
    const maSanPham = Number(row.MaSanPham);
    const hasQuote = row.GiaBaoGia !== null && row.GiaBaoGia !== undefined;
    const rowQuotePrice = hasQuote ? Number(row.GiaBaoGia) : null;
    const rowUpdatedAt = row.NgayCapNhat || null;
    const rowUpdatedTime = rowUpdatedAt ? new Date(rowUpdatedAt).getTime() : 0;
    const maDeXuatNguon = row.MaDeXuatNguon ? Number(row.MaDeXuatNguon) : null;

    let product = productMap.get(maSanPham);
    if (!product) {
      product = {
        MaSanPham: maSanPham,
        TenSanPham: row.TenSanPham,
        NhomSanPham: row.NhomSanPham || null,
        MaNhaSanXuat: row.MaNhaSanXuat ? Number(row.MaNhaSanXuat) : null,
        TenNhaSanXuat: row.TenNhaSanXuat || null,
        DungLuong: row.DungLuong || null,
        Anh: row.AnhSanPham || row.AnhBienThe || null,
        GiaBanLe: Number(row.GiaBanLe) || 0,
        GiaBaoGia: rowQuotePrice,
        GhiChu: hasQuote ? row.GhiChu || null : null,
        NgayCapNhat: hasQuote ? rowUpdatedAt : null,
        DaBaoGia: hasQuote,
        TrangThaiSanPham: row.TrangThaiSanPham,
        TuDeXuatMoi: Boolean(maDeXuatNguon),
        variants: [],
        _latestQuoteTime: hasQuote ? rowUpdatedTime : -1
      };
      productMap.set(maSanPham, product);
    } else {
      if (!product.DungLuong && row.DungLuong) {
        product.DungLuong = row.DungLuong;
      }
      if (!product.Anh && (row.AnhSanPham || row.AnhBienThe)) {
        product.Anh = row.AnhSanPham || row.AnhBienThe;
      }
      if (!product.GiaBanLe && Number(row.GiaBanLe) > 0) {
        product.GiaBanLe = Number(row.GiaBanLe);
      }
      if (maDeXuatNguon) {
        product.TuDeXuatMoi = true;
      }

      if (hasQuote && (!product.DaBaoGia || rowUpdatedTime > product._latestQuoteTime)) {
        product.GiaBaoGia = rowQuotePrice;
        product.GhiChu = row.GhiChu || null;
        product.NgayCapNhat = rowUpdatedAt;
        product.DaBaoGia = true;
        product._latestQuoteTime = rowUpdatedTime;
      }
    }

    product.variants.push({
      MaBienThe: Number(row.MaBienThe),
      MaSKU: row.MaSKU,
      MauSac: row.MauSac || null,
      AnhBienThe: row.AnhBienThe || null
    });
  }

  return Array.from(productMap.values()).map(({ _latestQuoteTime, ...item }) => item);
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
       po.NgayXacNhan,
       po.NgayGiaoKho,
       po.LyDoTuChoi,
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
       ct.MaDeXuat,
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
       sp.Anh AS AnhSanPham,
       dx.TenSanPham AS TenSanPhamDeXuat,
       dx.MauSac AS MauSacDeXuat,
       dx.DungLuong AS DungLuongDeXuat,
       dx.AnhSanPham AS AnhSanPhamDeXuat,
       dx.GiaBanDuKien AS GiaBanDuKienDeXuat
     FROM chitiet_dondathang_ncc ct
     LEFT JOIN sanpham_bienthe bt ON ct.MaBienThe = bt.MaBienThe
     LEFT JOIN sanpham sp ON bt.MaSanPham = sp.MaSanPham
     LEFT JOIN nhacungcap_sanpham_dexuat dx ON ct.MaDeXuat = dx.MaDeXuat
     WHERE ct.MaDonDatHang = ?
     ORDER BY ct.MaCT ASC`,
    [orderId]
  );

  const chiTiet = detailRows.map((item) => {
    const soLuongDat = Number(item.SoLuongDat) || 0;
    const donGiaNhap = Number(item.DonGiaNhap) || 0;
    const isNewProposal = !item.MaBienThe && Boolean(item.MaDeXuat);
    return {
      MaCT: item.MaCT,
      MaDonDatHang: item.MaDonDatHang,
      MaBienThe: item.MaBienThe ? Number(item.MaBienThe) : null,
      MaDeXuat: item.MaDeXuat ? Number(item.MaDeXuat) : null,
      IsNewProposal: isNewProposal,
      MaSanPham: item.MaSanPham ? Number(item.MaSanPham) : null,
      TenSanPham: isNewProposal ? item.TenSanPhamDeXuat : item.TenSanPham,
      MaSKU: isNewProposal
        ? `DX-${String(item.MaDeXuat).padStart(4, '0')}`
        : item.MaSKU,
      MauSac: (isNewProposal ? item.MauSacDeXuat : item.MauSac) || null,
      DungLuong: (isNewProposal ? item.DungLuongDeXuat : item.DungLuong) || null,
      Anh: isNewProposal
        ? item.AnhSanPhamDeXuat || null
        : item.AnhBienThe || item.AnhSanPham || null,
      SoLuongDat: soLuongDat,
      DonGiaNhap: donGiaNhap,
      ThanhTien: soLuongDat * donGiaNhap,
      SoLuongThucNhan: Number(item.SoLuongThucNhan) || 0,
      SoLuongDatYeuCau: Number(item.SoLuongDatYeuCau) || 0,
      SoLuongLoi: Number(item.SoLuongLoi) || 0,
      GiaBan: isNewProposal
        ? Number(item.GiaBanDuKienDeXuat) || 0
        : Number(item.GiaBan) || 0,
      GiaNhapGanNhat: isNewProposal ? 0 : Number(item.GiaNhapGanNhat) || 0
    };
  });

  const tongSoLuongDat = chiTiet.reduce((sum, i) => sum + i.SoLuongDat, 0);
  const tongGiaTri = chiTiet.reduce((sum, i) => sum + i.ThanhTien, 0);
  const parsedDoc = parseDeliveryDocument(row.AnhHoaDonNCC);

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
    AnhHoaDonUrl: parsedDoc.AnhHoaDonUrl,
    LoaiChungTu: parsedDoc.LoaiChungTu,
    ChungTuDienTu: parsedDoc.ChungTuDienTu,
    GhiChuNCC: row.GhiChuNCC || null,
    GhiChuAdmin: row.GhiChuAdmin || null,
    NgayTao: row.NgayTao,
    NgayXacNhan: row.NgayXacNhan || null,
    NgayGiaoKho: row.NgayGiaoKho || null,
    LyDoTuChoi: row.LyDoTuChoi || null,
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
         po.NgayXacNhan,
         po.NgayGiaoKho,
         po.LyDoTuChoi,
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
           ct.MaDeXuat,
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
           sp.Anh AS AnhSanPham,
           dx.TenSanPham AS TenSanPhamDeXuat,
           dx.MauSac AS MauSacDeXuat,
           dx.DungLuong AS DungLuongDeXuat,
           dx.AnhSanPham AS AnhSanPhamDeXuat,
           dx.GiaBanDuKien AS GiaBanDuKienDeXuat
         FROM chitiet_dondathang_ncc ct
         LEFT JOIN sanpham_bienthe bt ON ct.MaBienThe = bt.MaBienThe
         LEFT JOIN sanpham sp ON bt.MaSanPham = sp.MaSanPham
         LEFT JOIN nhacungcap_sanpham_dexuat dx ON ct.MaDeXuat = dx.MaDeXuat
         WHERE ct.MaDonDatHang IN (?)
         ORDER BY ct.MaCT ASC`,
        [poIds]
      );

      for (const item of detailRows) {
        const soLuongDat = Number(item.SoLuongDat) || 0;
        const donGiaNhap = Number(item.DonGiaNhap) || 0;
        const isNewProposal = !item.MaBienThe && Boolean(item.MaDeXuat);
        const formattedItem = {
          MaCT: item.MaCT,
          MaDonDatHang: item.MaDonDatHang,
          MaBienThe: item.MaBienThe ? Number(item.MaBienThe) : null,
          MaDeXuat: item.MaDeXuat ? Number(item.MaDeXuat) : null,
          IsNewProposal: isNewProposal,
          MaSanPham: item.MaSanPham ? Number(item.MaSanPham) : null,
          TenSanPham: isNewProposal ? item.TenSanPhamDeXuat : item.TenSanPham,
          MaSKU: isNewProposal
            ? `DX-${String(item.MaDeXuat).padStart(4, '0')}`
            : item.MaSKU,
          MauSac: (isNewProposal ? item.MauSacDeXuat : item.MauSac) || null,
          DungLuong: (isNewProposal ? item.DungLuongDeXuat : item.DungLuong) || null,
          Anh: isNewProposal
            ? item.AnhSanPhamDeXuat || null
            : item.AnhBienThe || item.AnhSanPham || null,
          SoLuongDat: soLuongDat,
          DonGiaNhap: donGiaNhap,
          ThanhTien: soLuongDat * donGiaNhap,
          SoLuongThucNhan: Number(item.SoLuongThucNhan) || 0,
          SoLuongDatYeuCau: Number(item.SoLuongDatYeuCau) || 0,
          SoLuongLoi: Number(item.SoLuongLoi) || 0,
          GiaBan: isNewProposal
            ? Number(item.GiaBanDuKienDeXuat) || 0
            : Number(item.GiaBan) || 0,
          GiaNhapGanNhat: isNewProposal ? 0 : Number(item.GiaNhapGanNhat) || 0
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
      const parsedDoc = parseDeliveryDocument(row.AnhHoaDonNCC);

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
        AnhHoaDonUrl: parsedDoc.AnhHoaDonUrl,
        LoaiChungTu: parsedDoc.LoaiChungTu,
        ChungTuDienTu: parsedDoc.ChungTuDienTu,
        GhiChuNCC: row.GhiChuNCC || null,
        GhiChuAdmin: row.GhiChuAdmin || null,
        NgayTao: row.NgayTao,
        NgayXacNhan: row.NgayXacNhan || null,
        NgayGiaoKho: row.NgayGiaoKho || null,
        LyDoTuChoi: row.LyDoTuChoi || null,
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
          (po.GhiChuNCC || '').toLowerCase().includes(rawSearch) ||
          (po.LyDoTuChoi || '').toLowerCase().includes(rawSearch) ||
          (po.ChungTuDienTu?.NguoiXuatChungTu || '').toLowerCase().includes(rawSearch) ||
          (po.ChungTuDienTu?.MaSoThueNCC || '').toLowerCase().includes(rawSearch) ||
          (po.ChungTuDienTu?.GhiChuBanGiao || '').toLowerCase().includes(rawSearch);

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

        const originalPrice = Number(matchedDetail.DonGiaNhap);
        if (donGiaNhap > originalPrice) {
          await connection.rollback();
          return res.status(400).json({
            success: false,
            message: `Dòng #${idx + 1}: Không được phép tăng đơn giá nhập (${formatCurrencyVND(donGiaNhap)}) cao hơn đơn giá trên PO ban đầu (${formatCurrencyVND(originalPrice)}). Chỉ cho phép giữ nguyên hoặc giảm giá chiết khấu.`
          });
        }

        if (originalPrice !== donGiaNhap) {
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
           GhiChuNCC = ?,
           NgayXacNhan = NOW()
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
 * 2b. PUT /api/v1/supplier/orders/:id/reject
 * Nhà cung cấp từ chối đơn đặt hàng đang ở trạng thái ChoNCCXacNhan:
 * - Bắt buộc nhập lý do từ chối (LyDoTuChoi)
 * - Chuyển trạng thái từ ChoNCCXacNhan -> TuChoi và lưu LyDoTuChoi
 * - Gửi thông báo về Admin (vaiTroNhan: 1)
 */
const rejectSupplierOrder = async (req, res, next) => {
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

    const rawReason = req.body?.LyDoTuChoi ?? req.body?.lyDoTuChoi ?? '';
    const lyDoTuChoi = String(rawReason || '').trim();

    if (!lyDoTuChoi) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập lý do từ chối đơn đặt hàng (LyDoTuChoi)'
      });
    }

    if (lyDoTuChoi.length > 255) {
      return res.status(400).json({
        success: false,
        message: 'Lý do từ chối không được vượt quá 255 ký tự'
      });
    }

    const [poRows] = await pool.query(
      `SELECT MaDonDatHang, MaNhaCungCap, TrangThai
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
    if (po.TrangThai !== 'ChoNCCXacNhan') {
      return res.status(400).json({
        success: false,
        message: `Chỉ có thể từ chối đơn ở trạng thái 'ChoNCCXacNhan' (trạng thái hiện tại: ${po.TrangThai})`
      });
    }

    await pool.query(
      `UPDATE dondathang_ncc
       SET TrangThai = 'TuChoi',
           LyDoTuChoi = ?
       WHERE MaDonDatHang = ? AND MaNhaCungCap = ?`,
      [lyDoTuChoi, orderId, supplier.MaNhaCungCap]
    );

    const updatedOrder = await fetchFormattedSupplierOrder(orderId, supplier.MaNhaCungCap);
    const poCode = formatPOCode(orderId);

    await pushNotification({
      vaiTroNhan: 1,
      tieuDe: `${supplier.TenNhaCungCap} đã từ chối đơn ${poCode}`,
      noiDung: `Nhà cung cấp ${supplier.TenNhaCungCap} đã từ chối đơn đặt hàng ${poCode}. Lý do: ${lyDoTuChoi}`,
      loaiThongBao: 'KhoVan',
      lienKet: '/admin/purchase-orders'
    });

    return res.status(200).json({
      success: true,
      message: `Đã từ chối đơn đặt hàng ${poCode}`,
      data: updatedOrder
    });
  } catch (error) {
    next(error);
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

    await Promise.all([
      pushNotification({
        vaiTroNhan: 1,
        tieuDe: `${supplier.TenNhaCungCap} đang giao đơn ${poCode} tới kho`,
        noiDung: `Nhà cung cấp ${supplier.TenNhaCungCap} đã chuẩn bị xong và đang vận chuyển đơn ${poCode} (${updatedOrder?.SoMatHang || 0} biến thể, tổng ${updatedOrder?.TongSoLuongDat || 0} sản phẩm) tới kho SmartZone.${nextNote ? ` Ghi chú NCC: ${nextNote}` : ''}`,
        loaiThongBao: 'KhoVan',
        lienKet: '/admin/purchase-orders'
      }),
      pushNotification({
        vaiTroNhan: 3,
        tieuDe: `Đơn nhập ${poCode} đang trên đường giao tới kho — ${supplier.TenNhaCungCap}`,
        noiDung: `Nhà cung cấp ${supplier.TenNhaCungCap} đang vận chuyển đơn ${poCode} (${updatedOrder?.SoMatHang || 0} biến thể, tổng ${updatedOrder?.TongSoLuongDat || 0} sản phẩm) tới kho SmartZone. Vui lòng chuẩn bị tiếp nhận hàng.${nextNote ? ` Ghi chú NCC: ${nextNote}` : ''}`,
        loaiThongBao: 'KhoVan',
        lienKet: '/warehouse/incoming-orders'
      })
    ]);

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
 * Nhà cung cấp xác nhận giao hàng tới kho kèm Chứng từ giao hàng / Hóa đơn điện tử có cấu trúc (JSON):
 * - Không bắt buộc upload file ảnh/PDF; cho phép gửi trực tiếp JSON:
 *   + SoHoaDonNCC: Mã số hóa đơn điện tử / Phiếu xuất kho điện tử (tự sinh chuẩn HDDT-YYYY-... nếu bỏ trống)
 *   + MaSoThueNCC, NguoiXuatChungTu, NgayXuatChungTu, GhiChuBanGiao
 *   + DanhSachHangGiao: Mảng chi tiết từng biến thể SKU (TenSanPham, MauSac, DungLuong, SoLuongGiao, DonGiaNhap, ThanhTien)
 *   + TongTienChungTu
 * - Lưu chuỗi JSON chuẩn hóa vào cột `AnhHoaDonNCC` trong `dondathang_ncc` (tự mở rộng cột lên LONGTEXT nếu cần),
 *   đồng thời giữ tương thích ngược với dữ liệu cũ hoặc luồng upload URL ảnh/PDF.
 * - Chuyển trạng thái từ NCCDangGiao -> NCCDaGiaoKho và bắn thông báo cho Nhân viên Kho (MaVaiTro = 3).
 */
const deliverSupplierOrder = async (req, res, next) => {
  try {
    await ensureElectronicDocumentSchema();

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

    const existingOrder = await fetchFormattedSupplierOrder(orderId, supplier.MaNhaCungCap);
    if (!existingOrder) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy đơn đặt hàng hoặc đơn không thuộc Nhà cung cấp của bạn'
      });
    }

    if (existingOrder.TrangThai !== 'NCCDangGiao') {
      return res.status(400).json({
        success: false,
        message: `Chỉ có thể xác nhận giao hàng & gửi chứng từ khi đơn ở trạng thái 'NCCDangGiao' (hiện tại: ${existingOrder.TrangThai})`
      });
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const nestedDoc =
      parseMaybeJsonObject(body.ChungTuDienTu) ||
      parseMaybeJsonObject(body.chungTuDienTu) ||
      parseMaybeJsonObject(body.ChungTu) ||
      parseMaybeJsonObject(body.chungTu) ||
      {};

    const uploadedUrl = req.file?.path || null;
    const rawBodyProof = body.AnhHoaDonNCC ?? body.anhHoaDonNCC ?? body.TepDinhKemUrl ?? body.tepDinhKemUrl;
    const bodyProofParsedObj = parseMaybeJsonObject(rawBodyProof);
    const bodyProofUrl =
      !bodyProofParsedObj && typeof rawBodyProof === 'string' && isLegacyDocumentUrl(rawBodyProof)
        ? rawBodyProof.trim()
        : null;
    const attachmentUrl = uploadedUrl || bodyProofUrl || nestedDoc.TepDinhKemUrl || null;

    if (attachmentUrl && attachmentUrl.length > 1000) {
      return res.status(400).json({
        success: false,
        message: 'Đường dẫn tệp chứng từ đính kèm vượt quá độ dài tối đa (1000 ký tự)'
      });
    }

    // Merge các nguồn payload có cấu trúc (root body / ChungTuDienTu / chuỗi JSON gửi qua AnhHoaDonNCC)
    const docInput = {
      ...(bodyProofParsedObj || {}),
      ...nestedDoc,
      ...body
    };

    const hasExplicitStructuredFields = Boolean(
      bodyProofParsedObj ||
        Object.keys(nestedDoc).length > 0 ||
        docInput.MaSoThueNCC !== undefined ||
        docInput.maSoThueNCC !== undefined ||
        docInput.NguoiXuatChungTu !== undefined ||
        docInput.nguoiXuatChungTu !== undefined ||
        docInput.NgayXuatChungTu !== undefined ||
        docInput.ngayXuatChungTu !== undefined ||
        docInput.GhiChuBanGiao !== undefined ||
        docInput.ghiChuBanGiao !== undefined ||
        docInput.DanhSachHangGiao !== undefined ||
        docInput.danhSachHangGiao !== undefined ||
        docInput.TongTienChungTu !== undefined ||
        docInput.tongTienChungTu !== undefined
    );

    const rawInvoiceNo = docInput.SoHoaDonNCC ?? docInput.soHoaDonNCC ?? '';
    const trimmedInvoiceNo = String(rawInvoiceNo || '').trim();
    const soHoaDonNCC = trimmedInvoiceNo || generateElectronicInvoiceCode(orderId);

    if (soHoaDonNCC.length > 100) {
      return res.status(400).json({
        success: false,
        message: 'Số hóa đơn / Phiếu giao hàng không được vượt quá 100 ký tự'
      });
    }

    const rawHandoverNote =
      docInput.GhiChuBanGiao ??
      docInput.ghiChuBanGiao ??
      docInput.GhiChuNCC ??
      docInput.ghiChuNCC ??
      docInput.ghiChu;
    const trimmedHandoverNote =
      rawHandoverNote !== undefined && rawHandoverNote !== null
        ? String(rawHandoverNote).trim()
        : '';

    if (trimmedHandoverNote.length > 2000) {
      return res.status(400).json({
        success: false,
        message: 'Ghi chú bàn giao không được vượt quá 2000 ký tự'
      });
    }

    const rawSupplierNote = body.GhiChuNCC ?? body.ghiChuNCC ?? body.ghiChu;
    const trimmedSupplierNote =
      rawSupplierNote !== undefined && rawSupplierNote !== null
        ? String(rawSupplierNote).trim()
        : '';
    const nextSupplierNote = trimmedSupplierNote || trimmedHandoverNote || existingOrder.GhiChuNCC;

    const isPureLegacyUpload = Boolean(attachmentUrl && !hasExplicitStructuredFields);

    let storedDocumentValue = null;
    let electronicDocument = null;

    if (isPureLegacyUpload) {
      storedDocumentValue = attachmentUrl;
    } else {
      const rawTaxCode = docInput.MaSoThueNCC ?? docInput.maSoThueNCC;
      const maSoThueNCC =
        rawTaxCode !== undefined && rawTaxCode !== null && String(rawTaxCode).trim() !== ''
          ? String(rawTaxCode).trim()
          : supplier.MaSoThueNCC || null;

      if (maSoThueNCC && maSoThueNCC.length > 50) {
        return res.status(400).json({
          success: false,
          message: 'Mã số thuế nhà cung cấp (MaSoThueNCC) không được vượt quá 50 ký tự'
        });
      }

      const rawIssuer = docInput.NguoiXuatChungTu ?? docInput.nguoiXuatChungTu;
      const nguoiXuatChungTu =
        rawIssuer !== undefined && rawIssuer !== null && String(rawIssuer).trim() !== ''
          ? String(rawIssuer).trim()
          : supplier.NguoiLienHeNCC || supplier.TaiKhoan || supplier.TenNhaCungCap;

      if (nguoiXuatChungTu.length > 150) {
        return res.status(400).json({
          success: false,
          message: 'Tên người xuất chứng từ (NguoiXuatChungTu) không được vượt quá 150 ký tự'
        });
      }

      const rawIssueDate = docInput.NgayXuatChungTu ?? docInput.ngayXuatChungTu;
      let ngayXuatChungTu = new Date().toISOString();
      if (rawIssueDate !== undefined && rawIssueDate !== null && String(rawIssueDate).trim() !== '') {
        const parsedDate = new Date(rawIssueDate);
        if (Number.isNaN(parsedDate.getTime())) {
          return res.status(400).json({
            success: false,
            message: 'Ngày xuất chứng từ (NgayXuatChungTu) không hợp lệ'
          });
        }
        ngayXuatChungTu = parsedDate.toISOString();
      }

      const poDetails = Array.isArray(existingOrder.ChiTiet) ? existingOrder.ChiTiet : [];
      const poByMaCT = new Map(poDetails.map((d) => [Number(d.MaCT), d]));
      const poByMaBienThe = new Map(
        poDetails.filter((d) => d.MaBienThe).map((d) => [Number(d.MaBienThe), d])
      );
      const poByMaDeXuat = new Map(
        poDetails.filter((d) => d.MaDeXuat).map((d) => [Number(d.MaDeXuat), d])
      );
      const poBySku = new Map(
        poDetails
          .filter((d) => d.MaSKU)
          .map((d) => [String(d.MaSKU).trim().toLowerCase(), d])
      );

      const rawDeliveryItemsField =
        docInput.DanhSachHangGiao ??
        docInput.danhSachHangGiao ??
        docInput.items ??
        docInput.ChiTiet ??
        docInput.chiTiet;

      let danhSachHangGiao = [];

      if (rawDeliveryItemsField !== undefined && rawDeliveryItemsField !== null) {
        const parsedDeliveryItems = parseMaybeJsonArray(rawDeliveryItemsField);
        if (!Array.isArray(parsedDeliveryItems) || parsedDeliveryItems.length === 0) {
          return res.status(400).json({
            success: false,
            message: 'Danh sách hàng giao (DanhSachHangGiao) phải là mảng chứa ít nhất 1 biến thể sản phẩm'
          });
        }

        for (let idx = 0; idx < parsedDeliveryItems.length; idx += 1) {
          const item =
            parsedDeliveryItems[idx] && typeof parsedDeliveryItems[idx] === 'object'
              ? parsedDeliveryItems[idx]
              : {};
          const rowLabel = `Dòng #${idx + 1}`;

          const maCT = item.MaCT !== undefined && item.MaCT !== null ? Number(item.MaCT) : null;
          const maBienThe =
            item.MaBienThe !== undefined && item.MaBienThe !== null
              ? Number(item.MaBienThe)
              : item.maBienThe !== undefined && item.maBienThe !== null
                ? Number(item.maBienThe)
                : null;
          const maDeXuat =
            item.MaDeXuat !== undefined && item.MaDeXuat !== null
              ? Number(item.MaDeXuat)
              : item.maDeXuat !== undefined && item.maDeXuat !== null
                ? Number(item.maDeXuat)
                : null;
          const rawSku = String(item.MaSKU ?? item.maSKU ?? '').trim();

          const matched =
            (maCT && poByMaCT.get(maCT)) ||
            (maBienThe && poByMaBienThe.get(maBienThe)) ||
            (maDeXuat && poByMaDeXuat.get(maDeXuat)) ||
            (rawSku && poBySku.get(rawSku.toLowerCase())) ||
            null;

          const tenSanPham = String(
            item.TenSanPham ?? item.tenSanPham ?? matched?.TenSanPham ?? ''
          ).trim();
          if (!tenSanPham) {
            return res.status(400).json({
              success: false,
              message: `${rowLabel}: Thiếu tên sản phẩm (TenSanPham) trong DanhSachHangGiao`
            });
          }

          const mauSac =
            String(item.MauSac ?? item.mauSac ?? matched?.MauSac ?? '').trim() || null;
          const dungLuong =
            String(item.DungLuong ?? item.dungLuong ?? matched?.DungLuong ?? '').trim() || null;
          const maSKU = rawSku || matched?.MaSKU || null;

          const rawQty =
            item.SoLuongGiao ??
            item.soLuongGiao ??
            item.SoLuong ??
            item.soLuong ??
            item.SoLuongDat ??
            matched?.SoLuongDat;
          const soLuongGiao = Number(rawQty);
          if (!Number.isInteger(soLuongGiao) || soLuongGiao <= 0) {
            return res.status(400).json({
              success: false,
              message: `${rowLabel}: Số lượng giao (SoLuongGiao) phải là số nguyên dương lớn hơn 0`
            });
          }

          const rawUnitPrice =
            item.DonGiaNhap ??
            item.donGiaNhap ??
            item.DonGia ??
            item.donGia ??
            matched?.DonGiaNhap;
          const donGiaNhap = Number(rawUnitPrice);
          if (!Number.isFinite(donGiaNhap) || donGiaNhap <= 0) {
            return res.status(400).json({
              success: false,
              message: `${rowLabel}: Đơn giá nhập (DonGiaNhap) phải là số dương lớn hơn 0`
            });
          }

          const thanhTien = Math.round(soLuongGiao * donGiaNhap * 100) / 100;

          danhSachHangGiao.push({
            MaCT: matched?.MaCT ?? (Number.isInteger(maCT) && maCT > 0 ? maCT : null),
            MaBienThe:
              matched?.MaBienThe ??
              (Number.isInteger(maBienThe) && maBienThe > 0 ? maBienThe : null),
            MaDeXuat:
              matched?.MaDeXuat ??
              (Number.isInteger(maDeXuat) && maDeXuat > 0 ? maDeXuat : null),
            MaSKU: maSKU,
            TenSanPham: tenSanPham,
            MauSac: mauSac,
            DungLuong: dungLuong,
            SoLuongDat: matched ? Number(matched.SoLuongDat) || soLuongGiao : soLuongGiao,
            SoLuongGiao: soLuongGiao,
            DonGiaNhap: donGiaNhap,
            ThanhTien: thanhTien
          });
        }
      } else {
        danhSachHangGiao = poDetails.map((d) => {
          const soLuongGiao = Number(d.SoLuongDat) || 0;
          const donGiaNhap = Number(d.DonGiaNhap) || 0;
          return {
            MaCT: d.MaCT,
            MaBienThe: d.MaBienThe || null,
            MaDeXuat: d.MaDeXuat || null,
            MaSKU: d.MaSKU || null,
            TenSanPham: d.TenSanPham,
            MauSac: d.MauSac || null,
            DungLuong: d.DungLuong || null,
            SoLuongDat: soLuongGiao,
            SoLuongGiao: soLuongGiao,
            DonGiaNhap: donGiaNhap,
            ThanhTien: Math.round(soLuongGiao * donGiaNhap * 100) / 100
          };
        });
      }

      if (danhSachHangGiao.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Đơn đặt hàng không có chi tiết sản phẩm để lập chứng từ giao hàng điện tử'
        });
      }

      const rawTotal = docInput.TongTienChungTu ?? docInput.tongTienChungTu;
      if (rawTotal !== undefined && rawTotal !== null && String(rawTotal).trim() !== '') {
        const parsedTotal = Number(rawTotal);
        if (!Number.isFinite(parsedTotal) || parsedTotal < 0) {
          return res.status(400).json({
            success: false,
            message: 'Tổng tiền chứng từ (TongTienChungTu) không hợp lệ'
          });
        }
      }

      const tongSoLuongGiao = danhSachHangGiao.reduce((sum, i) => sum + i.SoLuongGiao, 0);
      const tongTienChungTu =
        Math.round(danhSachHangGiao.reduce((sum, i) => sum + i.ThanhTien, 0) * 100) / 100;

      electronicDocument = {
        LoaiChungTu: 'HOA_DON_DIEN_TU',
        PhienBan: 1,
        SoHoaDonNCC: soHoaDonNCC,
        MaDonDatHang: orderId,
        MaPO: formatPOCode(orderId),
        MaNhaCungCap: supplier.MaNhaCungCap,
        TenNhaCungCap: supplier.TenNhaCungCap,
        MaSoThueNCC: maSoThueNCC,
        NguoiXuatChungTu: nguoiXuatChungTu,
        NgayXuatChungTu: ngayXuatChungTu,
        GhiChuBanGiao: trimmedHandoverNote || null,
        DanhSachHangGiao: danhSachHangGiao,
        TongSoMatHang: danhSachHangGiao.length,
        TongSoLuongGiao: tongSoLuongGiao,
        TongTienChungTu: tongTienChungTu,
        TepDinhKemUrl: attachmentUrl
      };

      storedDocumentValue = JSON.stringify(electronicDocument);
    }

    const [updateResult] = await pool.query(
      `UPDATE dondathang_ncc
       SET TrangThai = 'NCCDaGiaoKho',
           SoHoaDonNCC = ?,
           AnhHoaDonNCC = ?,
           GhiChuNCC = ?,
           NgayGiaoKho = NOW()
       WHERE MaDonDatHang = ? AND MaNhaCungCap = ? AND TrangThai = 'NCCDangGiao'`,
      [soHoaDonNCC, storedDocumentValue, nextSupplierNote, orderId, supplier.MaNhaCungCap]
    );

    if (!updateResult || updateResult.affectedRows === 0) {
      return res.status(409).json({
        success: false,
        message: 'Đơn đặt hàng đã được cập nhật trạng thái trước đó, vui lòng tải lại danh sách'
      });
    }

    const updatedOrder = await fetchFormattedSupplierOrder(orderId, supplier.MaNhaCungCap);
    const poCode = formatPOCode(orderId);

    // Bắn thông báo cho Nhân viên Kho (MaVaiTro = 3)
    const notificationTitle = electronicDocument
      ? `Hàng nhập ${poCode} kèm chứng từ điện tử đã cập bến — ${supplier.TenNhaCungCap}`
      : `Hàng nhập ${poCode} đã giao tới kho — ${supplier.TenNhaCungCap}`;

    const notificationContent = electronicDocument
      ? `${supplier.TenNhaCungCap} vừa giao đơn ${poCode} (${electronicDocument.TongSoMatHang} biến thể, tổng ${electronicDocument.TongSoLuongGiao} sản phẩm, trị giá ${formatCurrencyVND(electronicDocument.TongTienChungTu)}) kèm chứng từ / hóa đơn điện tử số ${soHoaDonNCC}${electronicDocument.NguoiXuatChungTu ? ` do ${electronicDocument.NguoiXuatChungTu} xuất` : ''}. Vui lòng kiểm đếm hàng hóa và làm thủ tục nhập kho.`
      : `${supplier.TenNhaCungCap} vừa giao đơn ${poCode} (${updatedOrder?.SoMatHang || 0} biến thể, tổng ${updatedOrder?.TongSoLuongDat || 0} sản phẩm) kèm chứng từ số ${soHoaDonNCC}. Vui lòng kiểm đếm hàng hóa và làm thủ tục nhập kho.`;

    const notification = await pushNotification({
      vaiTroNhan: 3,
      tieuDe: notificationTitle,
      noiDung: notificationContent,
      loaiThongBao: 'KhoVan',
      lienKet: '/warehouse/incoming-orders'
    });

    return res.status(200).json({
      success: true,
      message: electronicDocument
        ? `Đã xác nhận giao hàng & phát hành chứng từ điện tử (${soHoaDonNCC}) tới kho SmartZone thành công`
        : `Đã xác nhận giao hàng & gửi chứng từ (${soHoaDonNCC}) cho kho SmartZone thành công`,
      data: {
        ...updatedOrder,
        NotificationSent: Boolean(notification)
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 5. GET /api/v1/supplier/catalog
 * Lấy toàn bộ biến thể SKU thuộc các hãng mà req.user.MaNhaCungCap được phép phân phối
 * (dựa theo nhacungcap_nhasanxuat), kèm GiaBaoGia & GhiChu hiện tại từ nhacungcap_banggia.
 */
const getSupplierCatalog = async (req, res, next) => {
  try {
    const { supplier, errorStatus, errorMessage } = await resolveSupplierContext(req);
    if (!supplier) {
      return res.status(errorStatus).json({
        success: false,
        message: errorMessage
      });
    }

    const maNhaCungCap = req.user.MaNhaCungCap;
    const [brands, allItems] = await Promise.all([
      fetchSupplierAuthorizedBrands(maNhaCungCap),
      fetchSupplierCatalogItems(maNhaCungCap)
    ]);

    const totalProducts = allItems.length;
    const totalVariants = allItems.reduce((sum, item) => sum + (item.variants?.length || 0), 0);
    const quotedCount = allItems.filter((item) => item.DaBaoGia).length;
    const summary = {
      totalSkus: totalProducts,
      totalProducts,
      totalVariants,
      quotedCount,
      unquotedCount: totalProducts - quotedCount,
      brandCount: brands.length
    };

    const rawBrandId = Number(req.query?.brandId ?? req.query?.maNhaSanXuat);
    const filterBrandId = Number.isInteger(rawBrandId) && rawBrandId > 0 ? rawBrandId : null;
    const rawQuoted = String(req.query?.quoted || req.query?.status || 'all')
      .trim()
      .toLowerCase();
    const rawSearch = String(req.query?.search || '').trim().toLowerCase();

    let filteredItems = allItems;

    if (filterBrandId) {
      filteredItems = filteredItems.filter((item) => item.MaNhaSanXuat === filterBrandId);
    }

    if (rawQuoted === 'quoted' || rawQuoted === 'true' || rawQuoted === '1') {
      filteredItems = filteredItems.filter((item) => item.DaBaoGia);
    } else if (rawQuoted === 'unquoted' || rawQuoted === 'false' || rawQuoted === '0') {
      filteredItems = filteredItems.filter((item) => !item.DaBaoGia);
    }

    if (rawSearch) {
      filteredItems = filteredItems.filter((item) => {
        const matchProduct =
          (item.TenSanPham || '').toLowerCase().includes(rawSearch) ||
          (item.NhomSanPham || '').toLowerCase().includes(rawSearch) ||
          (item.DungLuong || '').toLowerCase().includes(rawSearch) ||
          (item.TenNhaSanXuat || '').toLowerCase().includes(rawSearch) ||
          (item.GhiChu || '').toLowerCase().includes(rawSearch);

        if (matchProduct) return true;

        return (item.variants || []).some(
          (v) =>
            (v.MaSKU || '').toLowerCase().includes(rawSearch) ||
            (v.MauSac || '').toLowerCase().includes(rawSearch)
        );
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Lấy danh mục phân phối và bảng giá sỉ thành công',
      supplier: {
        ...supplier,
        NhaSanXuatPhanPhoi: brands
      },
      brands,
      summary,
      data: filteredItems
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 6. POST /api/v1/supplier/catalog/quote
 * Nhà cung cấp niêm yết hoặc cập nhật đơn giá báo giá sỉ (GiaBaoGia) và ghi chú (GhiChu)
 * theo phiên bản sản phẩm (MaSanPham), tự động đồng bộ vào bảng `nhacungcap_banggia`
 * cho toàn bộ các biến thể màu sắc (MaBienThe) thuộc phiên bản đó.
 */
const upsertSupplierCatalogQuote = async (req, res, next) => {
  await ensureSoftDeleteSchema();
  const connection = await pool.getConnection();
  try {
    const { supplier, errorStatus, errorMessage } = await resolveSupplierContext(req, connection);
    if (!supplier) {
      return res.status(errorStatus).json({
        success: false,
        message: errorMessage
      });
    }

    const isBatch =
      Array.isArray(req.body) ||
      Array.isArray(req.body?.quotes) ||
      Array.isArray(req.body?.items);

    const rawQuotes = Array.isArray(req.body)
      ? req.body
      : Array.isArray(req.body?.quotes)
        ? req.body.quotes
        : Array.isArray(req.body?.items)
          ? req.body.items
          : req.body && typeof req.body === 'object' && Object.keys(req.body).length > 0
            ? [req.body]
            : [];

    if (rawQuotes.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng cung cấp ít nhất 1 phiên bản sản phẩm và đơn giá báo giá sỉ'
      });
    }

    const normalizedQuotes = [];
    const seenProductIds = new Set();

    for (let idx = 0; idx < rawQuotes.length; idx += 1) {
      const row = rawQuotes[idx] || {};
      const prefix = isBatch ? `Dòng #${idx + 1}: ` : '';

      const maSanPham = Number(row.MaSanPham ?? row.maSanPham);
      if (!Number.isInteger(maSanPham) || maSanPham <= 0) {
        return res.status(400).json({
          success: false,
          message: `${prefix}Mã sản phẩm (MaSanPham) không hợp lệ`
        });
      }

      if (seenProductIds.has(maSanPham)) {
        return res.status(400).json({
          success: false,
          message: `${prefix}Phiên bản sản phẩm #${maSanPham} bị trùng lặp trong yêu cầu cập nhật`
        });
      }
      seenProductIds.add(maSanPham);

      const rawPrice = row.GiaBaoGia ?? row.giaBaoGia;
      if (rawPrice === undefined || rawPrice === null || String(rawPrice).trim() === '') {
        return res.status(400).json({
          success: false,
          message: `${prefix}Vui lòng nhập đơn giá báo giá sỉ (VNĐ)`
        });
      }

      const parsedPrice = Number(rawPrice);
      if (!Number.isFinite(parsedPrice) || parsedPrice <= 0 || parsedPrice > 9999999999999) {
        return res.status(400).json({
          success: false,
          message: `${prefix}Đơn giá báo giá sỉ phải là số dương hợp lệ lớn hơn 0`
        });
      }

      const rawNote = row.GhiChu ?? row.ghiChu;
      const trimmedNote =
        rawNote !== undefined && rawNote !== null ? String(rawNote).trim() : '';
      if (trimmedNote.length > 255) {
        return res.status(400).json({
          success: false,
          message: `${prefix}Ghi chú báo giá không được vượt quá 255 ký tự`
        });
      }

      normalizedQuotes.push({
        MaSanPham: maSanPham,
        GiaBaoGia: Math.round(parsedPrice * 100) / 100,
        GhiChu: trimmedNote || null
      });
    }

    const productIds = normalizedQuotes.map((q) => q.MaSanPham);
    const [productRows] = await connection.query(
      `SELECT
         sp.MaSanPham,
         sp.TenSanPham,
         sp.DungLuong,
         sp.TonKho AS TonKhoSanPham,
         sp.TrangThai AS TrangThaiSanPham,
         sp.IsDeleted AS IsDeletedSanPham,
         sp.MaNhaSanXuat,
         nn.MaNhaCungCap AS AuthorizedSupplierId
       FROM sanpham sp
       LEFT JOIN nhacungcap_nhasanxuat nn
         ON sp.MaNhaSanXuat = nn.MaNhaSanXuat
        AND nn.MaNhaCungCap = ?
       WHERE sp.MaSanPham IN (?)`,
      [supplier.MaNhaCungCap, productIds]
    );

    const productMap = new Map(productRows.map((p) => [Number(p.MaSanPham), p]));

    const [variantRows] = await connection.query(
      `SELECT
         bt.MaBienThe,
         bt.MaSanPham,
         bt.MaSKU,
         bt.TrangThai AS TrangThaiBienThe,
         EXISTS (
           SELECT 1
           FROM nhacungcap_sanpham_dexuat dx_app
           WHERE dx_app.MaBienTheDaTao = bt.MaBienThe
             AND dx_app.MaNhaCungCap = ?
             AND dx_app.TrangThai = 'DaDuyet'
         ) AS HasApprovedProposal
       FROM sanpham_bienthe bt
       WHERE bt.MaSanPham IN (?) AND bt.IsDeleted = 0
       ORDER BY bt.MaBienThe ASC`,
      [supplier.MaNhaCungCap, productIds]
    );

    const variantsByProductId = new Map();
    for (const v of variantRows) {
      const pid = Number(v.MaSanPham);
      if (!variantsByProductId.has(pid)) {
        variantsByProductId.set(pid, []);
      }
      variantsByProductId.get(pid).push(v);
    }

    const upsertValues = [];

    for (const q of normalizedQuotes) {
      const productInfo = productMap.get(q.MaSanPham);
      if (!productInfo || Number(productInfo.IsDeletedSanPham)) {
        return res.status(404).json({
          success: false,
          message: `Không tìm thấy phiên bản sản phẩm (#${q.MaSanPham}) trong hệ thống`
        });
      }

      if (!productInfo.AuthorizedSupplierId) {
        return res.status(403).json({
          success: false,
          message: `Nhà cung cấp của bạn chưa được cấp quyền phân phối hãng của "${productInfo.TenSanPham}"`
        });
      }

      const productVariants = variantsByProductId.get(q.MaSanPham) || [];
      if (productVariants.length === 0) {
        return res.status(400).json({
          success: false,
          message: `Phiên bản "${productInfo.TenSanPham}" chưa có biến thể màu sắc (SKU) nào trong hệ thống`
        });
      }

      const isAwaitingFirstStock = Number(productInfo.TonKhoSanPham || 0) <= 0;
      const hasActiveOrApprovedVariant = productVariants.some(
        (v) =>
          (v.TrangThaiBienThe !== 'NgungBan' && productInfo.TrangThaiSanPham !== 'NgungBan') ||
          isAwaitingFirstStock ||
          Boolean(v.HasApprovedProposal)
      );
      if (!hasActiveOrApprovedVariant) {
        return res.status(400).json({
          success: false,
          message: `Sản phẩm "${productInfo.TenSanPham}" đã ngừng kinh doanh`
        });
      }

      for (const variant of productVariants) {
        upsertValues.push([
          supplier.MaNhaCungCap,
          Number(variant.MaBienThe),
          q.GiaBaoGia,
          q.GhiChu
        ]);
      }
    }

    await connection.beginTransaction();

    await connection.query(
      `INSERT INTO nhacungcap_banggia (MaNhaCungCap, MaBienThe, GiaBaoGia, GhiChu)
       VALUES ?
       ON DUPLICATE KEY UPDATE
         GiaBaoGia = VALUES(GiaBaoGia),
         GhiChu = VALUES(GhiChu),
         NgayCapNhat = NOW()`,
      [upsertValues]
    );

    await connection.commit();

    const updatedItems = await fetchSupplierCatalogItems(supplier.MaNhaCungCap, {
      productIds
    });

    const firstItem = updatedItems[0];
    const firstVariant = firstItem?.variants?.[0];
    const skuSummaryText =
      updatedItems.length === 1
        ? firstVariant?.MaSKU && firstItem.variants.length === 1
          ? `SKU ${firstVariant.MaSKU} (${firstItem.TenSanPham}) với đơn giá ${formatCurrencyVND(firstItem.GiaBaoGia)}`
          : `${firstItem.TenSanPham}${firstItem.DungLuong ? ` (${firstItem.DungLuong})` : ''} với đơn giá ${formatCurrencyVND(firstItem.GiaBaoGia)}`
        : `${updatedItems.length} phiên bản sản phẩm`;

    await pushNotification({
      vaiTroNhan: 1,
      tieuDe: `${supplier.TenNhaCungCap} vừa cập nhật bảng báo giá sỉ mới`,
      noiDung: `Nhà cung cấp ${supplier.TenNhaCungCap} vừa cập nhật báo giá sỉ cho ${skuSummaryText}. Admin có thể lên đơn đặt hàng theo bảng giá mới.`,
      loaiThongBao: 'KhoVan',
      lienKet: '/admin/purchase-orders/new'
    });

    return res.status(200).json({
      success: true,
      message:
        updatedItems.length === 1
          ? firstVariant?.MaSKU && firstItem.variants.length === 1
            ? `Đã cập nhật giá sỉ cho SKU ${firstVariant.MaSKU}`
            : `Đã cập nhật giá sỉ cho phiên bản ${firstItem.TenSanPham} (${firstItem.variants?.length || 0} biến thể màu)`
          : `Đã cập nhật bảng giá sỉ cho ${updatedItems.length} phiên bản sản phẩm`,
      updatedCount: updatedItems.length,
      updatedVariantCount: upsertValues.length,
      data: isBatch ? updatedItems : firstItem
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

const VALID_PROPOSAL_STATUSES = ['ChoDuyet', 'DaDuyet', 'TuChoi'];

const formatProposalRow = (row) => {
  const giaBaoGiaSi = Number(row.GiaBaoGiaSi) || 0;
  const giaBanDuKien =
    row.GiaBanDuKien !== null && row.GiaBanDuKien !== undefined
      ? Number(row.GiaBanDuKien)
      : null;
  const giaBanHienTai =
    row.GiaBanHienTai !== null && row.GiaBanHienTai !== undefined
      ? Number(row.GiaBanHienTai)
      : null;
  const giaBanLeDaChot =
    giaBanHienTai && giaBanHienTai > 0
      ? giaBanHienTai
      : giaBanDuKien && giaBanDuKien > 0
        ? giaBanDuKien
        : null;
  const giaBaoGiaHienTai =
    row.GiaBaoGiaHienTai !== null && row.GiaBaoGiaHienTai !== undefined
      ? Number(row.GiaBaoGiaHienTai)
      : row.TrangThai === 'DaDuyet' && giaBaoGiaSi > 0
        ? giaBaoGiaSi
        : null;

  return {
    MaDeXuat: Number(row.MaDeXuat),
    MaNhaCungCap: Number(row.MaNhaCungCap),
    MaNhaSanXuat: Number(row.MaNhaSanXuat),
    TenNhaSanXuat: row.TenNhaSanXuat || null,
    TenSanPham: row.TenSanPham,
    NhomSanPham: row.NhomSanPham || null,
    DungLuong: row.DungLuong,
    MauSac: row.MauSac,
    AnhSanPham: row.AnhSanPham || null,
    ThongSoTomTat: row.ThongSoTomTat || null,
    GiaBaoGiaSi: giaBaoGiaSi,
    GiaBanDuKien: giaBanDuKien,
    GiaBanLeDaChot: giaBanLeDaChot,
    GiaBaoGiaHienTai: giaBaoGiaHienTai,
    MaBaoGia: row.MaBaoGia ? Number(row.MaBaoGia) : null,
    NgayCapNhatBaoGia: row.NgayCapNhatBaoGia || null,
    GhiChuNCC: row.GhiChuNCC || null,
    GhiChuAdmin: row.GhiChuAdmin || null,
    TrangThai: row.TrangThai,
    LyDoTuChoi: row.LyDoTuChoi || null,
    MaSanPhamDaTao: row.MaSanPhamDaTao ? Number(row.MaSanPhamDaTao) : null,
    MaBienTheDaTao: row.MaBienTheDaTao ? Number(row.MaBienTheDaTao) : null,
    MaSKUDaTao: row.MaSKUDaTao || null,
    TrangThaiBienThe: row.TrangThaiBienThe || null,
    NgayTao: row.NgayTao || null
  };
};

const parseWholesaleProposalPrice = (rawValue, prefix = '') => {
  if (rawValue === undefined || rawValue === null || String(rawValue).trim() === '') {
    return { error: `${prefix}Vui lòng nhập Đơn giá sỉ chào bán (giaBaoGiaSi)` };
  }
  const parsed = Number(rawValue);
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 9999999999999) {
    return { error: `${prefix}Đơn giá sỉ chào bán phải là số dương hợp lệ lớn hơn 0` };
  }
  return { value: Math.round(parsed * 100) / 100 };
};

const parseMaybeJsonArray = (rawValue) => {
  if (Array.isArray(rawValue)) return rawValue;
  if (typeof rawValue === 'string') {
    const trimmed = rawValue.trim();
    if (!trimmed) return null;
    try {
      const parsed = JSON.parse(trimmed);
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  return null;
};

/**
 * 7. GET /api/v1/supplier/proposals
 * Lấy danh sách các sản phẩm / phiên bản mới mà req.user.MaNhaCungCap đã gửi đề xuất
 * (kèm tên hãng sản xuất, trạng thái ChoDuyet / DaDuyet / TuChoi và LyDoTuChoi).
 */
const getSupplierProposals = async (req, res, next) => {
  try {
    const { supplier, errorStatus, errorMessage } = await resolveSupplierContext(req);
    if (!supplier) {
      return res.status(errorStatus).json({
        success: false,
        message: errorMessage
      });
    }

    const maNhaCungCap = req.user.MaNhaCungCap;
    const [brands, [rows]] = await Promise.all([
      fetchSupplierAuthorizedBrands(maNhaCungCap),
      pool.query(
        `SELECT
           dx.MaDeXuat,
           dx.MaNhaCungCap,
           dx.MaNhaSanXuat,
           nsx.TenNhaSanXuat,
           dx.TenSanPham,
           dx.NhomSanPham,
           dx.DungLuong,
           dx.MauSac,
           dx.AnhSanPham,
           dx.ThongSoTomTat,
           dx.GiaBaoGiaSi,
           dx.GiaBanDuKien,
           dx.GhiChuNCC,
           dx.GhiChuAdmin,
           dx.TrangThai,
           dx.LyDoTuChoi,
           dx.MaSanPhamDaTao,
           dx.MaBienTheDaTao,
           dx.NgayTao,
           bt.MaSKU AS MaSKUDaTao,
           bt.GiaBan AS GiaBanHienTai,
           bt.TrangThai AS TrangThaiBienThe,
           bg.MaBaoGia,
           bg.GiaBaoGia AS GiaBaoGiaHienTai,
           bg.NgayCapNhat AS NgayCapNhatBaoGia
         FROM nhacungcap_sanpham_dexuat dx
         INNER JOIN nhasanxuat nsx ON dx.MaNhaSanXuat = nsx.MaNhaSanXuat
         LEFT JOIN sanpham_bienthe bt ON bt.MaBienThe = dx.MaBienTheDaTao
         LEFT JOIN nhacungcap_banggia bg
           ON bg.MaBienThe = dx.MaBienTheDaTao
          AND bg.MaNhaCungCap = dx.MaNhaCungCap
         WHERE dx.MaNhaCungCap = ?
         ORDER BY dx.NgayTao DESC, dx.MaDeXuat DESC`,
        [maNhaCungCap]
      )
    ]);

    const allProposals = rows.map(formatProposalRow);
    const summary = {
      ALL: allProposals.length,
      ChoDuyet: 0,
      DaDuyet: 0,
      TuChoi: 0
    };

    for (const item of allProposals) {
      if (Object.prototype.hasOwnProperty.call(summary, item.TrangThai)) {
        summary[item.TrangThai] += 1;
      }
    }

    const rawStatus = String(req.query?.status || req.query?.trangThai || 'ALL').trim();
    const rawBrandId = Number(req.query?.brandId ?? req.query?.maNhaSanXuat);
    const filterBrandId = Number.isInteger(rawBrandId) && rawBrandId > 0 ? rawBrandId : null;
    const rawSearch = String(req.query?.search || '').trim().toLowerCase();

    let filtered = allProposals;

    if (rawStatus !== 'ALL' && VALID_PROPOSAL_STATUSES.includes(rawStatus)) {
      filtered = filtered.filter((item) => item.TrangThai === rawStatus);
    }

    if (filterBrandId) {
      filtered = filtered.filter((item) => item.MaNhaSanXuat === filterBrandId);
    }

    if (rawSearch) {
      filtered = filtered.filter(
        (item) =>
          (item.TenSanPham || '').toLowerCase().includes(rawSearch) ||
          (item.NhomSanPham || '').toLowerCase().includes(rawSearch) ||
          (item.TenNhaSanXuat || '').toLowerCase().includes(rawSearch) ||
          (item.DungLuong || '').toLowerCase().includes(rawSearch) ||
          (item.MauSac || '').toLowerCase().includes(rawSearch) ||
          (item.ThongSoTomTat || '').toLowerCase().includes(rawSearch) ||
          (item.GhiChuNCC || '').toLowerCase().includes(rawSearch) ||
          (item.GhiChuAdmin || '').toLowerCase().includes(rawSearch) ||
          (item.LyDoTuChoi || '').toLowerCase().includes(rawSearch) ||
          (item.MaSKUDaTao || '').toLowerCase().includes(rawSearch)
      );
    }

    return res.status(200).json({
      success: true,
      message: 'Lấy danh sách đề xuất sản phẩm mới thành công',
      supplier: {
        ...supplier,
        NhaSanXuatPhanPhoi: brands
      },
      brands,
      summary,
      data: filtered
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 8. POST /api/v1/supplier/proposals
 * Cho phép Nhà cung cấp gửi đề xuất chào bán sản phẩm / phiên bản mới (1 phiên bản gồm nhiều màu sắc dùng chung 1 giá sỉ).
 * - Nhận `giaBaoGiaSi` chung từ form và lưu đồng bộ cho tất cả các dòng màu được gửi lên.
 * - Kiểm tra MaNhaSanXuat phải thuộc danh sách hãng mà NCC được phép phân phối (nhacungcap_nhasanxuat).
 * - Lưu vào nhacungcap_sanpham_dexuat và bắn thông báo tới Admin (MaVaiTro = 1).
 */
const createSupplierProposals = async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const { supplier, errorStatus, errorMessage } = await resolveSupplierContext(req, connection);
    if (!supplier) {
      return res.status(errorStatus).json({
        success: false,
        message: errorMessage
      });
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const uploadedImages = req.uploadedProposalImages || {};

    const sharedHeader = {
      MaNhaSanXuat: body.MaNhaSanXuat ?? body.maNhaSanXuat ?? null,
      TenSanPham: body.TenSanPham ?? body.tenSanPham ?? '',
      NhomSanPham: body.NhomSanPham ?? body.nhomSanPham ?? '',
      DungLuong: body.DungLuong ?? body.dungLuong ?? '',
      ThongSoTomTat: body.ThongSoTomTat ?? body.thongSoTomTat ?? '',
      GiaBaoGiaSi:
        body.giaBaoGiaSi ?? body.GiaBaoGiaSi ?? body.giaBaoGia ?? body.GiaBaoGia ?? null,
      GhiChuNCC: body.GhiChuNCC ?? body.ghiChuNCC ?? body.ghiChu ?? '',
      AnhSanPham: body.AnhSanPham ?? body.anhSanPham ?? ''
    };

    let rawList = null;
    if (Array.isArray(req.body)) {
      rawList = req.body;
    } else {
      const parsedVariants =
        parseMaybeJsonArray(body.variants) ||
        parseMaybeJsonArray(body.proposals) ||
        parseMaybeJsonArray(body.items);

      if (parsedVariants) {
        rawList = parsedVariants;
      } else if (
        body.variants !== undefined ||
        body.proposals !== undefined ||
        body.items !== undefined
      ) {
        return res.status(400).json({
          success: false,
          message: 'Danh sách phiên bản đề xuất (variants/proposals) không đúng định dạng mảng'
        });
      } else if (Object.keys(body).length > 0) {
        rawList = [body];
      }
    }

    if (!Array.isArray(rawList) || rawList.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng cung cấp ít nhất 1 phiên bản sản phẩm mới để chào bán'
      });
    }

    const hasSharedPriceField =
      !Array.isArray(req.body) &&
      (body.giaBaoGiaSi !== undefined ||
        body.GiaBaoGiaSi !== undefined ||
        body.giaBaoGia !== undefined ||
        body.GiaBaoGia !== undefined);

    let sharedGiaBaoGiaSi = null;
    if (hasSharedPriceField) {
      const priceCheck = parseWholesaleProposalPrice(sharedHeader.GiaBaoGiaSi);
      if (priceCheck.error) {
        return res.status(400).json({
          success: false,
          message: priceCheck.error
        });
      }
      sharedGiaBaoGiaSi = priceCheck.value;
    }

    const authorizedBrands = await fetchSupplierAuthorizedBrands(supplier.MaNhaCungCap, connection);
    if (authorizedBrands.length === 0) {
      return res.status(403).json({
        success: false,
        message:
          'Tài khoản Nhà cung cấp của bạn chưa được gán hãng phân phối nào. Vui lòng liên hệ Quản trị viên SmartZone.'
      });
    }
    const authorizedBrandMap = new Map(
      authorizedBrands.map((b) => [Number(b.MaNhaSanXuat), b.TenNhaSanXuat])
    );

    const normalizedProposals = [];
    const seenKeys = new Set();
    const versionPriceMap = new Map();
    const isMulti = rawList.length > 1;

    for (let idx = 0; idx < rawList.length; idx += 1) {
      const row = rawList[idx] && typeof rawList[idx] === 'object' ? rawList[idx] : {};
      const prefix = isMulti ? `Phiên bản #${idx + 1}: ` : '';

      const rawBrandId = row.MaNhaSanXuat ?? row.maNhaSanXuat ?? sharedHeader.MaNhaSanXuat;
      const maNhaSanXuat = Number(rawBrandId);
      if (!Number.isInteger(maNhaSanXuat) || maNhaSanXuat <= 0) {
        return res.status(400).json({
          success: false,
          message: `${prefix}Vui lòng chọn Hãng sản xuất hợp lệ (MaNhaSanXuat)`
        });
      }

      if (!authorizedBrandMap.has(maNhaSanXuat)) {
        return res.status(403).json({
          success: false,
          message: `${prefix}Nhà cung cấp của bạn không được phép phân phối hãng sản xuất đã chọn (MaNhaSanXuat: ${maNhaSanXuat})`
        });
      }

      const tenSanPham = String(row.TenSanPham ?? row.tenSanPham ?? sharedHeader.TenSanPham ?? '').trim();
      if (!tenSanPham) {
        return res.status(400).json({
          success: false,
          message: `${prefix}Vui lòng nhập Tên sản phẩm`
        });
      }
      if (tenSanPham.length > 255) {
        return res.status(400).json({
          success: false,
          message: `${prefix}Tên sản phẩm không được vượt quá 255 ký tự`
        });
      }

      const nhomSanPham = String(row.NhomSanPham ?? row.nhomSanPham ?? sharedHeader.NhomSanPham ?? '').trim();
      if (nhomSanPham.length > 100) {
        return res.status(400).json({
          success: false,
          message: `${prefix}Nhóm dòng máy không được vượt quá 100 ký tự`
        });
      }

      const dungLuong = String(row.DungLuong ?? row.dungLuong ?? sharedHeader.DungLuong ?? '').trim();
      if (!dungLuong) {
        return res.status(400).json({
          success: false,
          message: `${prefix}Vui lòng nhập Dung lượng (VD: 128GB, 256GB, 512GB)`
        });
      }
      if (dungLuong.length > 50) {
        return res.status(400).json({
          success: false,
          message: `${prefix}Dung lượng không được vượt quá 50 ký tự`
        });
      }

      const mauSac = String(row.MauSac ?? row.mauSac ?? '').trim();
      if (!mauSac) {
        return res.status(400).json({
          success: false,
          message: `${prefix}Vui lòng nhập Màu sắc cho phiên bản chào bán`
        });
      }
      if (mauSac.length > 100) {
        return res.status(400).json({
          success: false,
          message: `${prefix}Màu sắc không được vượt quá 100 ký tự`
        });
      }

      const dedupeKey = `${maNhaSanXuat}::${tenSanPham.toLowerCase()}::${dungLuong.toLowerCase()}::${mauSac.toLowerCase()}`;
      if (seenKeys.has(dedupeKey)) {
        return res.status(400).json({
          success: false,
          message: `${prefix}Phiên bản "${tenSanPham} - ${dungLuong} - ${mauSac}" bị trùng lặp trong cùng lần gửi`
        });
      }
      seenKeys.add(dedupeKey);

      let resolvedGiaBaoGiaSi = sharedGiaBaoGiaSi;
      if (resolvedGiaBaoGiaSi === null) {
        const rawPrice =
          row.giaBaoGiaSi ?? row.GiaBaoGiaSi ?? row.giaBaoGia ?? row.GiaBaoGia;
        const priceCheck = parseWholesaleProposalPrice(rawPrice, prefix);
        if (priceCheck.error) {
          return res.status(400).json({
            success: false,
            message: priceCheck.error
          });
        }
        resolvedGiaBaoGiaSi = priceCheck.value;
      }

      const versionKey = `${maNhaSanXuat}::${tenSanPham.toLowerCase()}::${dungLuong.toLowerCase()}`;
      if (versionPriceMap.has(versionKey)) {
        if (versionPriceMap.get(versionKey) !== resolvedGiaBaoGiaSi) {
          return res.status(400).json({
            success: false,
            message: `${prefix}Các màu sắc của cùng một phiên bản "${tenSanPham} (${dungLuong})" phải dùng chung một đơn giá sỉ chào bán`
          });
        }
      } else {
        versionPriceMap.set(versionKey, resolvedGiaBaoGiaSi);
      }

      const uploadedUrl =
        uploadedImages[`variantImage_${idx}`] ||
        uploadedImages[`AnhSanPham_${idx}`] ||
        uploadedImages[`image_${idx}`] ||
        (!isMulti
          ? uploadedImages.AnhSanPham || uploadedImages.Anh || uploadedImages.image || null
          : null);

      const rawImageUrl =
        uploadedUrl ||
        String(row.AnhSanPham ?? row.anhSanPham ?? row.Anh ?? sharedHeader.AnhSanPham ?? '').trim();

      if (rawImageUrl && rawImageUrl.length > 500) {
        return res.status(400).json({
          success: false,
          message: `${prefix}Đường dẫn ảnh sản phẩm không được vượt quá 500 ký tự`
        });
      }

      const thongSoTomTat = String(
        row.ThongSoTomTat ?? row.thongSoTomTat ?? sharedHeader.ThongSoTomTat ?? ''
      ).trim();
      if (thongSoTomTat.length > 5000) {
        return res.status(400).json({
          success: false,
          message: `${prefix}Thông số kỹ thuật tóm tắt không được vượt quá 5000 ký tự`
        });
      }

      const ghiChuNCC = String(
        row.GhiChuNCC ?? row.ghiChuNCC ?? row.GhiChu ?? row.ghiChu ?? sharedHeader.GhiChuNCC ?? ''
      ).trim();
      if (ghiChuNCC.length > 255) {
        return res.status(400).json({
          success: false,
          message: `${prefix}Ghi chú nhà cung cấp không được vượt quá 255 ký tự`
        });
      }

      normalizedProposals.push({
        MaNhaCungCap: supplier.MaNhaCungCap,
        MaNhaSanXuat: maNhaSanXuat,
        TenSanPham: tenSanPham,
        NhomSanPham: nhomSanPham || null,
        DungLuong: dungLuong,
        MauSac: mauSac,
        AnhSanPham: rawImageUrl || null,
        ThongSoTomTat: thongSoTomTat || null,
        GiaBaoGiaSi: resolvedGiaBaoGiaSi,
        GhiChuNCC: ghiChuNCC || null
      });
    }

    await connection.beginTransaction();

    const [pendingProposals] = await connection.query(
      `SELECT TenSanPham, DungLuong, MauSac
       FROM nhacungcap_sanpham_dexuat
       WHERE MaNhaCungCap = ?
         AND TrangThai = 'ChoDuyet'
       FOR UPDATE`,
      [supplier.MaNhaCungCap]
    );

    const pendingKeys = new Set(
      pendingProposals.map(
        (p) =>
          `${String(p.TenSanPham || '').trim().toLowerCase()}::${String(p.DungLuong || '').trim().toLowerCase()}::${String(p.MauSac || '').trim().toLowerCase()}`
      )
    );

    for (const item of normalizedProposals) {
      const pendingKey = `${item.TenSanPham.toLowerCase()}::${item.DungLuong.toLowerCase()}::${item.MauSac.toLowerCase()}`;
      if (pendingKeys.has(pendingKey)) {
        await connection.rollback();
        return res.status(409).json({
          success: false,
          message:
            'Sản phẩm và phiên bản màu này đang chờ Admin phê duyệt, vui lòng không gửi trùng'
        });
      }
    }

    const insertedIds = [];
    for (const item of normalizedProposals) {
      const [insertResult] = await connection.query(
        `INSERT INTO nhacungcap_sanpham_dexuat
           (MaNhaCungCap, MaNhaSanXuat, TenSanPham, NhomSanPham, DungLuong, MauSac, AnhSanPham, ThongSoTomTat, GiaBaoGiaSi, GhiChuNCC, TrangThai)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ChoDuyet')`,
        [
          item.MaNhaCungCap,
          item.MaNhaSanXuat,
          item.TenSanPham,
          item.NhomSanPham,
          item.DungLuong,
          item.MauSac,
          item.AnhSanPham,
          item.ThongSoTomTat,
          item.GiaBaoGiaSi,
          item.GhiChuNCC
        ]
      );
      insertedIds.push(insertResult.insertId);
    }

    await connection.commit();

    const [createdRows] = await pool.query(
      `SELECT
         dx.MaDeXuat,
         dx.MaNhaCungCap,
         dx.MaNhaSanXuat,
         nsx.TenNhaSanXuat,
         dx.TenSanPham,
         dx.NhomSanPham,
         dx.DungLuong,
         dx.MauSac,
         dx.AnhSanPham,
         dx.ThongSoTomTat,
         dx.GiaBaoGiaSi,
         dx.GhiChuNCC,
         dx.TrangThai,
         dx.LyDoTuChoi,
         dx.MaSanPhamDaTao,
         dx.MaBienTheDaTao,
         dx.NgayTao
       FROM nhacungcap_sanpham_dexuat dx
       INNER JOIN nhasanxuat nsx ON dx.MaNhaSanXuat = nsx.MaNhaSanXuat
       WHERE dx.MaDeXuat IN (?)
       ORDER BY dx.MaDeXuat ASC`,
      [insertedIds]
    );

    const createdProposals = createdRows.map(formatProposalRow);
    const uniqueProductNames = [...new Set(createdProposals.map((p) => p.TenSanPham))];
    const mainProductName =
      uniqueProductNames.length === 1
        ? uniqueProductNames[0]
        : `${uniqueProductNames[0]} (+${uniqueProductNames.length - 1} sản phẩm khác)`;

    const prices = createdProposals.map((p) => p.GiaBaoGiaSi);
    const minPrice = Math.min(...prices);
    const maxPrice = Math.max(...prices);
    const priceRangeText =
      minPrice === maxPrice
        ? formatCurrencyVND(minPrice)
        : `${formatCurrencyVND(minPrice)} – ${formatCurrencyVND(maxPrice)}`;

    const variantPreview = createdProposals
      .slice(0, 4)
      .map((p) => `${p.MauSac} (${p.DungLuong})`)
      .join(', ');
    const moreText =
      createdProposals.length > 4 ? ` và ${createdProposals.length - 4} phiên bản khác` : '';

    await pushNotification({
      vaiTroNhan: 1,
      tieuDe: `${supplier.TenNhaCungCap} vừa chào bán sản phẩm mới: ${mainProductName}`,
      noiDung: `Nhà cung cấp ${supplier.TenNhaCungCap} vừa đề xuất ${createdProposals.length} phiên bản mới cho ${mainProductName}: ${variantPreview}${moreText} — Giá sỉ chào bán ${priceRangeText}.`,
      loaiThongBao: 'KhoVan',
      lienKet: '/admin/products?tab=proposals'
    });

    return res.status(201).json({
      success: true,
      message:
        createdProposals.length === 1
          ? `Đã gửi đề xuất chào bán "${createdProposals[0].TenSanPham} (${createdProposals[0].MauSac})" chờ SmartZone duyệt`
          : `Đã gửi thành công ${createdProposals.length} phiên bản sản phẩm mới chờ SmartZone duyệt`,
      createdCount: createdProposals.length,
      data: createdProposals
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
  getSupplierOrders,
  confirmSupplierOrder,
  rejectSupplierOrder,
  prepareSupplierOrder,
  deliverSupplierOrder,
  getSupplierCatalog,
  upsertSupplierCatalogQuote,
  getSupplierProposals,
  createSupplierProposals
};
