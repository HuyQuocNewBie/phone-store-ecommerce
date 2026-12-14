const { pool } = require('../../../config/db');
const { pushNotification } = require('../../utils/notificationHelper');
const { fetchSuppliersFromDb } = require('./adminSupplierController');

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
         po.LyDoTuChoi,
         po.NgayTao,
         po.NgayXacNhan,
         po.NgayGiaoKho,
         ncc.TenNhaCungCap AS TenNhaCungCap,
         ncc.MaSoThue AS MaSoThueNCC,
         ncc.NguoiLienHe AS NguoiLienHeNCC,
         ncc.SoDienThoai AS SoDienThoaiNCC,
         ncc.Email AS EmailNCC,
         ncc.DiaChi AS DiaChiNCC,
         nd.TaiKhoan AS TenAdminTao,
         nd.Email AS EmailAdminTao
       FROM dondathang_ncc po
       LEFT JOIN nhacungcap ncc ON po.MaNhaCungCap = ncc.MaNhaCungCap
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
          MaBienThe: Number(item.MaBienThe),
          MaSanPham: Number(item.MaSanPham),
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
      const parsedDoc = parseDeliveryDocument(row.AnhHoaDonNCC);

      return {
        MaDonDatHang: row.MaDonDatHang,
        MaPO: formatPOCode(row.MaDonDatHang),
        MaNhaCungCap: row.MaNhaCungCap,
        TenNhaCungCap: row.TenNhaCungCap || `Nhà cung cấp #${row.MaNhaCungCap}`,
        MaSoThueNCC: row.MaSoThueNCC || null,
        NguoiLienHeNCC: row.NguoiLienHeNCC || null,
        SoDienThoaiNCC: row.SoDienThoaiNCC || null,
        EmailNCC: row.EmailNCC || null,
        DiaChiNCC: row.DiaChiNCC || null,
        MaAdminTao: row.MaAdminTao || null,
        TenAdminTao: row.TenAdminTao || 'Admin',
        EmailAdminTao: row.EmailAdminTao || null,
        TrangThai: row.TrangThai,
        SoHoaDonNCC: row.SoHoaDonNCC || null,
        AnhHoaDonNCC: row.AnhHoaDonNCC || null,
        AnhHoaDonUrl: parsedDoc.AnhHoaDonUrl,
        LoaiChungTu: parsedDoc.LoaiChungTu,
        ChungTuDienTu: parsedDoc.ChungTuDienTu,
        GhiChuNCC: row.GhiChuNCC || null,
        GhiChuAdmin: row.GhiChuAdmin || null,
        LyDoTuChoi: row.LyDoTuChoi || null,
        NgayTao: row.NgayTao,
        NgayXacNhan: row.NgayXacNhan || null,
        NgayGiaoKho: row.NgayGiaoKho || null,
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
          (po.GhiChuAdmin || '').toLowerCase().includes(rawSearch) ||
          (po.ChungTuDienTu?.NguoiXuatChungTu || '').toLowerCase().includes(rawSearch) ||
          (po.ChungTuDienTu?.MaSoThueNCC || '').toLowerCase().includes(rawSearch);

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
 * Parse ngưỡng tồn tối thiểu từ query param (mặc định DEFAULT_MIN_STOCK = 5)
 */
const parseMinStockThreshold = (rawThreshold) => {
  const parsed = Number(rawThreshold);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : DEFAULT_MIN_STOCK;
};

/**
 * Truy vấn danh sách biến thể SKU JOIN `sanpham`, `nhasanxuat`, `nhacungcap_nhasanxuat`,
 * `nhacungcap`, `nhacungcap_banggia` và lịch sử nhập kho (`phieunhapkho` + `chitietphieunhap`).
 * - Đồng bộ mức báo giá sỉ theo từng phiên bản sản phẩm (`MaSanPham`) của mỗi NCC
 *   (ưu tiên bản ghi `nhacungcap_banggia` mới nhất theo `NgayCapNhat DESC, MaBaoGia DESC`,
 *   fallback sang đề xuất `DaDuyet` trong `nhacungcap_sanpham_dexuat`), đảm bảo toàn bộ các
 *   biến thể màu sắc cùng phiên bản luôn nhận chính xác 1 mức `GiaBaoGia` thống nhất.
 * - Khi có `maNhaCungCap`: điền trực tiếp `GiaBaoGia`, `NgayCapNhat`, `GhiChuBaoGia`, `DaBaoGia`
 *   của NCC đó ở cấp gốc và trong `supplierQuotes[maNhaCungCap]`.
 * - Khi không truyền `maNhaCungCap`: trả thêm map `supplierQuotes` chứa báo giá sỉ thực tế của
 *   từng Nhà cung cấp đang hoạt động cho từng biến thể SKU (`GiaBaoGia = null` ở cấp gốc).
 * - Tuyệt đối không tự nhân `0.8 * GiaBan` để suy đoán giá nhập; chỉ trả giá báo giá thực tế
 *   (`GiaBaoGia`) và giá nhập gần nhất thực tế từ lịch sử nhập kho (`GiaNhapGanNhat`).
 */
const fetchPurchaseOrderSkus = async ({
  threshold = DEFAULT_MIN_STOCK,
  maNhaCungCap = null,
  filterBySupplier = true,
  lowStockOnly = false,
  search = ''
} = {}) => {
  const hasSupplierId = Number.isInteger(maNhaCungCap) && maNhaCungCap > 0;

  const [variantRows] = await pool.query(
    `SELECT
       bt.MaBienThe,
       bt.MaSanPham,
       bt.MaSKU,
       bt.MauSac,
       bt.DungLuong,
       bt.AnhBienThe,
       bt.GiaBan,
       COALESCE(ls_nhap.GiaNhapLichSu, NULLIF(bt.GiaNhapGanNhat, 0), 0) AS GiaNhapGanNhat,
       ls_nhap.NgayNhapGanNhat,
       bt.TonKho,
       bt.TrangThai,
       sp.TenSanPham,
       sp.Anh AS AnhSanPham,
       sp.TrangThai AS TrangThaiSanPham,
       sp.MaNhaSanXuat,
       nsx.TenNhaSanXuat,
       GROUP_CONCAT(DISTINCT ncc.MaNhaCungCap ORDER BY ncc.MaNhaCungCap ASC SEPARATOR ',') AS SupplierIdsRaw
     FROM sanpham_bienthe bt
     INNER JOIN sanpham sp ON bt.MaSanPham = sp.MaSanPham
     LEFT JOIN nhasanxuat nsx ON sp.MaNhaSanXuat = nsx.MaNhaSanXuat
     LEFT JOIN nhacungcap_nhasanxuat ncc_nsx ON sp.MaNhaSanXuat = ncc_nsx.MaNhaSanXuat
     LEFT JOIN nhacungcap ncc ON ncc_nsx.MaNhaCungCap = ncc.MaNhaCungCap AND ncc.TrangThai = 1
     LEFT JOIN (
       SELECT
         ct.MaBienThe,
         ct.DonGiaNhap AS GiaNhapLichSu,
         COALESCE(pn.NgayDuyet, pn.NgayNhap) AS NgayNhapGanNhat
       FROM chitietphieunhap ct
       INNER JOIN phieunhapkho pn ON ct.MaPhieuNhap = pn.MaPhieuNhap
       WHERE pn.TrangThai = 'DaDuyet'
         AND ct.MaBienThe IS NOT NULL
         AND ct.MaChiTietNhap = (
           SELECT ct2.MaChiTietNhap
           FROM chitietphieunhap ct2
           INNER JOIN phieunhapkho pn2 ON ct2.MaPhieuNhap = pn2.MaPhieuNhap
           WHERE ct2.MaBienThe = ct.MaBienThe
             AND pn2.TrangThai = 'DaDuyet'
           ORDER BY COALESCE(pn2.NgayDuyet, pn2.NgayNhap) DESC, ct2.MaChiTietNhap DESC
           LIMIT 1
         )
     ) ls_nhap ON ls_nhap.MaBienThe = bt.MaBienThe
     GROUP BY
       bt.MaBienThe,
       bt.MaSanPham,
       bt.MaSKU,
       bt.MauSac,
       bt.DungLuong,
       bt.AnhBienThe,
       bt.GiaBan,
       bt.GiaNhapGanNhat,
       ls_nhap.GiaNhapLichSu,
       ls_nhap.NgayNhapGanNhat,
       bt.TonKho,
       bt.TrangThai,
       sp.TenSanPham,
       sp.Anh,
       sp.TrangThai,
       sp.MaNhaSanXuat,
       nsx.TenNhaSanXuat
     ORDER BY
       CASE WHEN bt.TonKho <= ? THEN 0 ELSE 1 END ASC,
       bt.TonKho ASC,
       sp.TenSanPham ASC,
       bt.MaBienThe ASC`,
    [threshold]
  );

  // Tải bảng báo giá sỉ thực tế từ `nhacungcap_banggia` và fallback từ đề xuất đã duyệt,
  // hợp nhất ở cấp phiên bản sản phẩm (MaNhaCungCap, MaSanPham) để toàn bộ màu sắc
  // thuộc cùng phiên bản luôn có chung 1 mức GiaBaoGia thống nhất.
  const directQuoteByVariantSupplier = new Map();
  const versionQuoteByProductSupplier = new Map();
  const proposalQuoteByProductSupplier = new Map();
  const quotedSuppliersByProductId = new Map();

  const registerQuotedSupplier = (maSanPham, supId) => {
    if (!quotedSuppliersByProductId.has(maSanPham)) {
      quotedSuppliersByProductId.set(maSanPham, new Set());
    }
    quotedSuppliersByProductId.get(maSanPham).add(supId);
  };

  if (variantRows.length > 0) {
    const productIds = [
      ...new Set(
        variantRows
          .map((v) => Number(v.MaSanPham))
          .filter((id) => Number.isInteger(id) && id > 0)
      )
    ];

    if (productIds.length > 0) {
      const supplierFilterBgSql = hasSupplierId ? 'AND bg.MaNhaCungCap = ?' : '';
      const supplierFilterDxSql = hasSupplierId ? 'AND dx.MaNhaCungCap = ?' : '';
      const bgParams = hasSupplierId ? [productIds, maNhaCungCap] : [productIds];
      const dxParams = hasSupplierId
        ? [productIds, productIds, maNhaCungCap]
        : [productIds, productIds];

      const [[quoteRows], [approvedProposalRows]] = await Promise.all([
        pool.query(
          `SELECT
             bg.MaBaoGia,
             bg.MaNhaCungCap,
             ncc.TenNhaCungCap,
             bg.MaBienThe,
             bt_bg.MaSanPham,
             bg.GiaBaoGia,
             bg.GhiChu,
             bg.NgayCapNhat
           FROM nhacungcap_banggia bg
           INNER JOIN sanpham_bienthe bt_bg
             ON bg.MaBienThe = bt_bg.MaBienThe
           INNER JOIN nhacungcap ncc
             ON bg.MaNhaCungCap = ncc.MaNhaCungCap
            AND ncc.TrangThai = 1
           WHERE bt_bg.MaSanPham IN (?)
             AND bg.GiaBaoGia > 0
             ${supplierFilterBgSql}
           ORDER BY bg.NgayCapNhat DESC, bg.MaBaoGia DESC`,
          bgParams
        ),
        pool.query(
          `SELECT
             dx.MaDeXuat,
             dx.MaNhaCungCap,
             ncc.TenNhaCungCap,
             COALESCE(dx.MaSanPhamDaTao, bt_dx.MaSanPham) AS MaSanPham,
             dx.MaBienTheDaTao AS MaBienThe,
             dx.GiaBaoGiaSi,
             dx.GhiChuNCC,
             dx.NgayTao
           FROM nhacungcap_sanpham_dexuat dx
           INNER JOIN nhacungcap ncc
             ON dx.MaNhaCungCap = ncc.MaNhaCungCap
            AND ncc.TrangThai = 1
           LEFT JOIN sanpham_bienthe bt_dx
             ON dx.MaBienTheDaTao = bt_dx.MaBienThe
           WHERE dx.TrangThai = 'DaDuyet'
             AND dx.GiaBaoGiaSi > 0
             AND (dx.MaSanPhamDaTao IN (?) OR bt_dx.MaSanPham IN (?))
             ${supplierFilterDxSql}
           ORDER BY dx.MaDeXuat DESC`,
          dxParams
        )
      ]);

      for (const q of quoteRows) {
        const supId = Number(q.MaNhaCungCap);
        const variantId = Number(q.MaBienThe);
        const maSanPham = Number(q.MaSanPham);
        const quoteObj = {
          MaBaoGia: Number(q.MaBaoGia),
          MaNhaCungCap: supId,
          TenNhaCungCap: q.TenNhaCungCap || null,
          GiaBaoGia: Number(q.GiaBaoGia),
          GhiChu: q.GhiChu || null,
          NgayCapNhat: q.NgayCapNhat || null
        };

        const directKey = `${supId}:${variantId}`;
        if (!directQuoteByVariantSupplier.has(directKey)) {
          directQuoteByVariantSupplier.set(directKey, quoteObj);
        }

        const versionKey = `${supId}:${maSanPham}`;
        if (!versionQuoteByProductSupplier.has(versionKey)) {
          versionQuoteByProductSupplier.set(versionKey, quoteObj);
        }
        registerQuotedSupplier(maSanPham, supId);
      }

      for (const p of approvedProposalRows) {
        const supId = Number(p.MaNhaCungCap);
        const maSanPham = Number(p.MaSanPham);
        if (!Number.isInteger(maSanPham) || maSanPham <= 0) continue;

        const versionKey = `${supId}:${maSanPham}`;
        if (!proposalQuoteByProductSupplier.has(versionKey)) {
          proposalQuoteByProductSupplier.set(versionKey, {
            MaBaoGia: null,
            MaNhaCungCap: supId,
            TenNhaCungCap: p.TenNhaCungCap || null,
            GiaBaoGia: Number(p.GiaBaoGiaSi),
            GhiChu: p.GhiChuNCC || null,
            NgayCapNhat: p.NgayTao || null
          });
        }
        registerQuotedSupplier(maSanPham, supId);
      }
    }
  }

  let variants = variantRows.map((v) => {
    const variantId = Number(v.MaBienThe);
    const maSanPham = Number(v.MaSanPham);
    const tonKho = Number(v.TonKho) || 0;
    const canhBaoTonThap = tonKho <= threshold;
    const brandSupplierIds = v.SupplierIdsRaw
      ? String(v.SupplierIdsRaw)
          .split(',')
          .map((id) => Number(id))
          .filter((id) => Number.isInteger(id) && id > 0)
      : [];

    const resolveUnifiedSupplierQuote = (supId) => {
      const versionKey = `${supId}:${maSanPham}`;
      const unified =
        versionQuoteByProductSupplier.get(versionKey) ||
        proposalQuoteByProductSupplier.get(versionKey) ||
        null;
      if (!unified) return null;

      const direct = directQuoteByVariantSupplier.get(`${supId}:${variantId}`);
      const resolvedMaBaoGia =
        direct && Number(direct.GiaBaoGia) === Number(unified.GiaBaoGia)
          ? direct.MaBaoGia
          : unified.MaBaoGia;

      return {
        MaBaoGia: resolvedMaBaoGia ?? null,
        MaNhaCungCap: supId,
        TenNhaCungCap: unified.TenNhaCungCap || null,
        GiaBaoGia: Number(unified.GiaBaoGia),
        GhiChu: unified.GhiChu || null,
        NgayCapNhat: unified.NgayCapNhat || null
      };
    };

    const supplierQuotes = {};
    if (hasSupplierId) {
      const activeSupplierQuote = resolveUnifiedSupplierQuote(maNhaCungCap);
      if (activeSupplierQuote) {
        supplierQuotes[maNhaCungCap] = activeSupplierQuote;
      }
    } else {
      const productSupplierSet = quotedSuppliersByProductId.get(maSanPham);
      if (productSupplierSet) {
        const sortedSupplierIds = [...productSupplierSet].sort((a, b) => a - b);
        for (const supId of sortedSupplierIds) {
          const unifiedQuote = resolveUnifiedSupplierQuote(supId);
          if (unifiedQuote) {
            supplierQuotes[supId] = unifiedQuote;
          }
        }
      }
    }

    const activeQuote = hasSupplierId ? supplierQuotes[maNhaCungCap] || null : null;
    const hasQuote = Boolean(activeQuote);
    const giaBaoGia = activeQuote ? activeQuote.GiaBaoGia : null;
    const ngayCapNhat = activeQuote ? activeQuote.NgayCapNhat : null;
    const ghiChuBaoGia = activeQuote ? activeQuote.GhiChu : null;
    const maBaoGia = activeQuote ? activeQuote.MaBaoGia : null;

    const quotedSupplierIds = Object.keys(supplierQuotes)
      .map(Number)
      .filter((id) => Number.isInteger(id) && id > 0);
    const supplierIds = [...new Set([...brandSupplierIds, ...quotedSupplierIds])];

    return {
      MaBienThe: variantId,
      MaSanPham: maSanPham,
      TenSanPham: v.TenSanPham,
      MaSKU: v.MaSKU,
      MauSac: v.MauSac || null,
      DungLuong: v.DungLuong || null,
      Anh: v.AnhBienThe || v.AnhSanPham || null,
      GiaBan: Number(v.GiaBan) || 0,
      MaBaoGia: maBaoGia,
      GiaBaoGia: giaBaoGia,
      GhiChuBaoGia: ghiChuBaoGia,
      NgayCapNhat: ngayCapNhat,
      DaBaoGia: hasQuote,
      GiaNhapGanNhat: Number(v.GiaNhapGanNhat) || 0,
      NgayNhapGanNhat: v.NgayNhapGanNhat || null,
      TonKho: tonKho,
      TonToiThieu: threshold,
      CanhBaoTonThap: canhBaoTonThap,
      TrangThai: v.TrangThai,
      TrangThaiSanPham: v.TrangThaiSanPham,
      MaNhaSanXuat: v.MaNhaSanXuat ? Number(v.MaNhaSanXuat) : null,
      TenNhaSanXuat: v.TenNhaSanXuat || null,
      supplierIds,
      supplierQuotes
    };
  });

  if (hasSupplierId && filterBySupplier) {
    variants = variants.filter((v) => v.supplierIds.includes(maNhaCungCap));
  }

  if (lowStockOnly) {
    variants = variants.filter((v) => v.CanhBaoTonThap);
  }

  const trimmedSearch = String(search || '').trim().toLowerCase();
  if (trimmedSearch) {
    variants = variants.filter(
      (v) =>
        (v.TenSanPham || '').toLowerCase().includes(trimmedSearch) ||
        (v.MaSKU || '').toLowerCase().includes(trimmedSearch) ||
        (v.MauSac || '').toLowerCase().includes(trimmedSearch) ||
        (v.DungLuong || '').toLowerCase().includes(trimmedSearch) ||
        (v.TenNhaSanXuat || '').toLowerCase().includes(trimmedSearch)
    );
  }

  return variants;
};

/**
 * 2a. GET /api/v1/admin/purchase-orders/skus
 * Lấy danh sách biến thể SKU phục vụ màn hình tạo đơn đặt hàng NCC (/admin/purchase-orders/new)
 * (kèm GiaBaoGia & NgayCapNhat từ `nhacungcap_banggia`, GiaNhapGanNhat từ lịch sử nhập kho,
 * supplierIds được phép phân phối, TenNhaSanXuat, TonKho, TonToiThieu)
 */
const getPurchaseOrderSkus = async (req, res, next) => {
  try {
    const tonToiThieu = parseMinStockThreshold(req.query?.threshold);
    const rawSupplierId = Number(req.query?.maNhaCungCap ?? req.query?.supplierId);
    const maNhaCungCap =
      Number.isInteger(rawSupplierId) && rawSupplierId > 0 ? rawSupplierId : null;
    const rawOnlySupplier = String(
      req.query?.onlySupplier ?? req.query?.onlySupplierVariants ?? ''
    )
      .trim()
      .toLowerCase();
    const filterBySupplier =
      rawOnlySupplier === 'false' || rawOnlySupplier === '0' ? false : true;
    const rawLowStock = String(req.query?.lowStockOnly ?? req.query?.lowStock ?? '')
      .trim()
      .toLowerCase();
    const lowStockOnly = rawLowStock === 'true' || rawLowStock === '1';
    const search = String(req.query?.search || '').trim();

    const variants = await fetchPurchaseOrderSkus({
      threshold: tonToiThieu,
      maNhaCungCap,
      filterBySupplier,
      lowStockOnly,
      search
    });
    const lowStockCount = variants.filter((v) => v.CanhBaoTonThap).length;
    const quotedCount = variants.filter((v) => v.DaBaoGia).length;

    return res.status(200).json({
      success: true,
      message: 'Lấy danh sách biến thể SKU cho đơn đặt hàng NCC thành công',
      supplierId: maNhaCungCap,
      threshold: tonToiThieu,
      lowStockCount,
      quotedCount,
      total: variants.length,
      data: variants
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 2. GET /api/v1/admin/purchase-orders/options
 * Lấy danh sách Nhà cung cấp trực tiếp từ bảng `nhacungcap` và danh sách biến thể SKU
 * kèm báo giá sỉ thực tế từ `nhacungcap_banggia`, `GiaNhapGanNhat` từ lịch sử nhập kho
 * và mảng `supplierIds` được phép phân phối (ưu tiên sắp xếp SKU tồn kho thấp lên đầu)
 */
const getPurchaseOrderOptions = async (req, res, next) => {
  try {
    const tonToiThieu = parseMinStockThreshold(req.query?.threshold);
    const rawSupplierId = Number(req.query?.maNhaCungCap ?? req.query?.supplierId);
    const maNhaCungCap =
      Number.isInteger(rawSupplierId) && rawSupplierId > 0 ? rawSupplierId : null;

    const [suppliers, variants] = await Promise.all([
      fetchSuppliersFromDb({ statusFilter: 'active', includeAccounts: true }),
      fetchPurchaseOrderSkus({ threshold: tonToiThieu, maNhaCungCap })
    ]);

    const lowStockCount = variants.filter((v) => v.CanhBaoTonThap).length;
    const quotedCount = variants.filter((v) => v.DaBaoGia).length;

    return res.status(200).json({
      success: true,
      message: 'Lấy dữ liệu tùy chọn tạo đơn đặt hàng NCC thành công',
      data: {
        supplierId: maNhaCungCap,
        threshold: tonToiThieu,
        lowStockCount,
        quotedCount,
        suppliers,
        variants
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Validate danh sách dòng biến thể SKU trong đơn PO:
 * - Kiểm tra cấu trúc, không trùng lặp MaBienThe, SoLuongDat > 0, DonGiaNhap > 0
 * - Kiểm tra tất cả MaBienThe tồn tại trong `sanpham_bienthe`
 * - Kiểm tra ràng buộc toàn bộ MaBienThe phải thuộc các MaNhaSanXuat
 *   có liên kết với MaNhaCungCap trong bảng `nhacungcap_nhasanxuat`
 */
const validateAndResolvePurchaseOrderItems = async (
  connection,
  { maNhaCungCap, supplierName, rawItems }
) => {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return {
      error: {
        status: 400,
        message: 'Vui lòng chọn ít nhất 1 biến thể sản phẩm cần đặt nhập'
      }
    };
  }

  const normalizedItems = [];
  const seenVariantIds = new Set();

  for (let idx = 0; idx < rawItems.length; idx += 1) {
    const row = rawItems[idx] || {};
    const maBienThe = Number(row.MaBienThe ?? row.maBienThe);
    const soLuongDat = Number(row.SoLuongDat ?? row.soLuongDat);
    const donGiaNhap = Number(row.DonGiaNhap ?? row.donGiaNhap);

    if (!Number.isInteger(maBienThe) || maBienThe <= 0) {
      return {
        error: {
          status: 400,
          message: `Dòng #${idx + 1}: Mã biến thể SKU không hợp lệ`
        }
      };
    }

    if (seenVariantIds.has(maBienThe)) {
      return {
        error: {
          status: 400,
          message: `Biến thể #${maBienThe} bị trùng lặp trong danh sách đặt hàng`
        }
      };
    }
    seenVariantIds.add(maBienThe);

    if (!Number.isInteger(soLuongDat) || soLuongDat <= 0) {
      return {
        error: {
          status: 400,
          message: `Dòng #${idx + 1}: Số lượng đặt phải là số nguyên lớn hơn 0`
        }
      };
    }

    if (!Number.isFinite(donGiaNhap) || donGiaNhap <= 0) {
      return {
        error: {
          status: 400,
          message: `Dòng #${idx + 1}: Đơn giá nhập (theo báo giá NCC) phải lớn hơn 0`
        }
      };
    }

    normalizedItems.push({
      MaBienThe: maBienThe,
      SoLuongDat: soLuongDat,
      DonGiaNhap: donGiaNhap
    });
  }

  // Kiểm tra toàn bộ biến thể SKU tồn tại và lấy kèm thông tin hãng sản xuất
  const variantIds = normalizedItems.map((i) => i.MaBienThe);
  const [existingVariants] = await connection.query(
    `SELECT
       bt.MaBienThe,
       bt.MaSKU,
       bt.MauSac,
       bt.DungLuong,
       sp.TenSanPham,
       sp.MaNhaSanXuat,
       nsx.TenNhaSanXuat
     FROM sanpham_bienthe bt
     INNER JOIN sanpham sp ON bt.MaSanPham = sp.MaSanPham
     LEFT JOIN nhasanxuat nsx ON sp.MaNhaSanXuat = nsx.MaNhaSanXuat
     WHERE bt.MaBienThe IN (?)`,
    [variantIds]
  );

  if (existingVariants.length !== variantIds.length) {
    const foundSet = new Set(existingVariants.map((v) => Number(v.MaBienThe)));
    const missingIds = variantIds.filter((id) => !foundSet.has(id));
    return {
      error: {
        status: 404,
        message: `Không tìm thấy biến thể SKU: ${missingIds.join(', ')}`
      }
    };
  }

  // Kiểm tra ràng buộc toàn bộ MaBienThe phải thuộc các MaNhaSanXuat liên kết với NCC
  const [supplierBrandRows] = await connection.query(
    `SELECT MaNhaSanXuat
     FROM nhacungcap_nhasanxuat
     WHERE MaNhaCungCap = ?`,
    [maNhaCungCap]
  );

  const allowedBrandIds = new Set(
    supplierBrandRows
      .map((row) => Number(row.MaNhaSanXuat))
      .filter((id) => Number.isInteger(id) && id > 0)
  );

  const invalidVariants = existingVariants.filter((variant) => {
    const brandId = Number(variant.MaNhaSanXuat);
    return !Number.isInteger(brandId) || brandId <= 0 || !allowedBrandIds.has(brandId);
  });

  if (invalidVariants.length > 0) {
    const invalidLabels = invalidVariants.map((v) => {
      const skuPart = v.MaSKU || `SKU #${v.MaBienThe}`;
      const brandPart = v.TenNhaSanXuat || 'Chưa gán hãng';
      return `${skuPart} (${v.TenSanPham} — hãng ${brandPart})`;
    });

    return {
      error: {
        status: 400,
        message: `Nhà cung cấp "${supplierName}" không phân phối hãng sản xuất của các SKU sau: ${invalidLabels.join(', ')}`,
        invalidItems: invalidVariants.map((v) => ({
          MaBienThe: Number(v.MaBienThe),
          MaSKU: v.MaSKU || null,
          TenSanPham: v.TenSanPham || null,
          MaNhaSanXuat: v.MaNhaSanXuat ? Number(v.MaNhaSanXuat) : null,
          TenNhaSanXuat: v.TenNhaSanXuat || null
        }))
      }
    };
  }

  return { normalizedItems, existingVariants };
};

/**
 * Gửi thông báo đích danh tới các tài khoản Nhà cung cấp (MaVaiTro = 4) thuộc MaNhaCungCap
 */
const notifySupplierAccounts = async (
  maNhaCungCap,
  { title, contentWithAccounts, contentFallback, lienKet = '/supplier/orders' }
) => {
  const [supplierAccounts] = await pool.query(
    `SELECT MaNguoiDung, TaiKhoan, Email
     FROM nguoidung
     WHERE MaVaiTro = 4 AND MaNhaCungCap = ?`,
    [maNhaCungCap]
  );

  const accountNames = supplierAccounts.map((acc) => acc.TaiKhoan).join(', ');
  const notificationContent =
    supplierAccounts.length > 0 && typeof contentWithAccounts === 'function'
      ? contentWithAccounts(accountNames)
      : contentFallback;

  let notifications = [];
  if (supplierAccounts.length > 0) {
    const results = await Promise.all(
      supplierAccounts.map((acc) =>
        pushNotification({
          vaiTroNhan: 4,
          maNhaCungCap,
          maNguoiDungNhan: acc.MaNguoiDung,
          tieuDe: title,
          noiDung: notificationContent,
          loaiThongBao: 'KhoVan',
          lienKet
        })
      )
    );
    notifications = results.filter(Boolean);
  } else {
    const fallbackNotification = await pushNotification({
      vaiTroNhan: 4,
      maNhaCungCap,
      tieuDe: title,
      noiDung: notificationContent,
      loaiThongBao: 'KhoVan',
      lienKet
    });
    if (fallbackNotification) notifications.push(fallbackNotification);
  }

  return { supplierAccounts, notifications };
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

    // Kiểm tra Nhà cung cấp tồn tại trực tiếp trong bảng nhacungcap
    const [supplierRows] = await connection.query(
      `SELECT MaNhaCungCap, TenNhaCungCap, MaSoThue, NguoiLienHe, DiaChi, SoDienThoai, Email, TrangThai
       FROM nhacungcap
       WHERE MaNhaCungCap = ?`,
      [maNhaCungCap]
    );

    if (supplierRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy Nhà cung cấp được chọn'
      });
    }
    const supplier = supplierRows[0];

    if (Number(supplier.TrangThai) !== 1) {
      return res.status(400).json({
        success: false,
        message: `Nhà cung cấp "${supplier.TenNhaCungCap}" hiện đang ngừng hợp tác`
      });
    }

    // Validate danh sách SKU & kiểm tra ràng buộc hãng sản xuất thuộc NCC
    const validation = await validateAndResolvePurchaseOrderItems(connection, {
      maNhaCungCap,
      supplierName: supplier.TenNhaCungCap,
      rawItems
    });

    if (validation.error) {
      const { status, message, invalidItems } = validation.error;
      return res.status(status).json({
        success: false,
        message,
        ...(invalidItems ? { invalidItems } : {})
      });
    }

    const { normalizedItems, existingVariants } = validation;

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

    // 2. Tạo các dòng chi tiết đơn đặt hàng (gắn chặt với MaBienThe)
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

    // 3. Tìm tài khoản Nhà cung cấp (MaVaiTro = 4) thuộc Nhà cung cấp này & bắn thông báo đích danh
    const notificationTitle = `Đơn đặt hàng mới ${poCode} — ${supplier.TenNhaCungCap}`;
    const { supplierAccounts, notifications } = await notifySupplierAccounts(maNhaCungCap, {
      title: notificationTitle,
      contentWithAccounts: (accountNames) =>
        `SmartZone vừa gửi đơn đặt hàng ${poCode} cho ${supplier.TenNhaCungCap} (${accountNames}): ${normalizedItems.length} biến thể SKU, tổng ${totalQty} sản phẩm, trị giá ${formatCurrencyVND(totalAmount)}. Vui lòng kiểm tra và xác nhận đơn.`,
      contentFallback: `SmartZone vừa gửi đơn đặt hàng ${poCode} cho ${supplier.TenNhaCungCap}: ${normalizedItems.length} biến thể SKU, tổng ${totalQty} sản phẩm, trị giá ${formatCurrencyVND(totalAmount)}. Vui lòng kiểm tra và xác nhận đơn.`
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
      message: `Tạo đơn đặt hàng ${poCode} và gửi tới ${supplier.TenNhaCungCap} thành công`,
      data: {
        MaDonDatHang: maDonDatHang,
        MaPO: poCode,
        MaNhaCungCap: maNhaCungCap,
        TenNhaCungCap: supplier.TenNhaCungCap,
        MaSoThueNCC: supplier.MaSoThue || null,
        MaAdminTao: maAdminTao,
        TrangThai: 'ChoNCCXacNhan',
        GhiChuAdmin: ghiChuAdmin,
        SoMatHang: createdItems.length,
        TongSoLuongDat: totalQty,
        TongGiaTri: totalAmount,
        ChiTiet: createdItems,
        SupplierAccountsNotified: supplierAccounts,
        NotificationSent: notifications.length > 0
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

/**
 * 4. PUT /api/v1/admin/purchase-orders/:id
 * Cho phép Admin cập nhật danh sách SKU, số lượng đặt, đơn giá nhập và ghi chú
 * khi đơn PO vẫn đang ở trạng thái ChoNCCXacNhan.
 */
const updatePurchaseOrder = async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const maDonDatHang = Number(req.params.id);
    if (!Number.isInteger(maDonDatHang) || maDonDatHang <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Mã đơn đặt hàng NCC không hợp lệ'
      });
    }

    const hasItemsField =
      Object.prototype.hasOwnProperty.call(req.body, 'items') ||
      Object.prototype.hasOwnProperty.call(req.body, 'ChiTiet') ||
      Object.prototype.hasOwnProperty.call(req.body, 'chiTiet');
    const rawItems = req.body.items ?? req.body.ChiTiet ?? req.body.chiTiet;

    const hasNoteField =
      Object.prototype.hasOwnProperty.call(req.body, 'GhiChuAdmin') ||
      Object.prototype.hasOwnProperty.call(req.body, 'ghiChuAdmin') ||
      Object.prototype.hasOwnProperty.call(req.body, 'GhiChu');
    const rawNote = req.body.GhiChuAdmin ?? req.body.ghiChuAdmin ?? req.body.GhiChu;

    if (!hasItemsField && !hasNoteField) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng cung cấp danh sách sản phẩm hoặc ghi chú cần cập nhật'
      });
    }

    await connection.beginTransaction();

    const [poRows] = await connection.query(
      `SELECT
         po.MaDonDatHang,
         po.MaNhaCungCap,
         po.MaAdminTao,
         po.TrangThai,
         po.GhiChuAdmin,
         ncc.TenNhaCungCap,
         ncc.MaSoThue AS MaSoThueNCC,
         ncc.TrangThai AS TrangThaiNCC
       FROM dondathang_ncc po
       LEFT JOIN nhacungcap ncc ON po.MaNhaCungCap = ncc.MaNhaCungCap
       WHERE po.MaDonDatHang = ?
       FOR UPDATE`,
      [maDonDatHang]
    );

    if (poRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy đơn đặt hàng NCC'
      });
    }

    const po = poRows[0];
    const poCode = formatPOCode(maDonDatHang);
    const supplierName = po.TenNhaCungCap || `Nhà cung cấp #${po.MaNhaCungCap}`;

    if (po.TrangThai !== 'ChoNCCXacNhan') {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: `Chỉ có thể cập nhật đơn đặt hàng ở trạng thái "ChoNCCXacNhan" (trạng thái hiện tại: ${po.TrangThai})`
      });
    }

    let updatedItems = [];

    if (hasItemsField) {
      if (Number(po.TrangThaiNCC) !== 1) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: `Nhà cung cấp "${supplierName}" hiện đang ngừng hợp tác`
        });
      }

      const validation = await validateAndResolvePurchaseOrderItems(connection, {
        maNhaCungCap: Number(po.MaNhaCungCap),
        supplierName,
        rawItems
      });

      if (validation.error) {
        await connection.rollback();
        const { status, message, invalidItems } = validation.error;
        return res.status(status).json({
          success: false,
          message,
          ...(invalidItems ? { invalidItems } : {})
        });
      }

      const { normalizedItems, existingVariants } = validation;

      await connection.query(
        `DELETE FROM chitiet_dondathang_ncc WHERE MaDonDatHang = ?`,
        [maDonDatHang]
      );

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

      const variantMap = new Map(existingVariants.map((v) => [Number(v.MaBienThe), v]));
      updatedItems = normalizedItems.map((item) => {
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
    } else {
      const [existingDetailRows] = await connection.query(
        `SELECT
           ct.MaBienThe,
           ct.SoLuongDat,
           ct.DonGiaNhap,
           bt.MaSKU,
           bt.MauSac,
           bt.DungLuong,
           sp.TenSanPham
         FROM chitiet_dondathang_ncc ct
         INNER JOIN sanpham_bienthe bt ON ct.MaBienThe = bt.MaBienThe
         INNER JOIN sanpham sp ON bt.MaSanPham = sp.MaSanPham
         WHERE ct.MaDonDatHang = ?
         ORDER BY ct.MaCT ASC`,
        [maDonDatHang]
      );

      updatedItems = existingDetailRows.map((item) => {
        const soLuongDat = Number(item.SoLuongDat) || 0;
        const donGiaNhap = Number(item.DonGiaNhap) || 0;
        return {
          MaBienThe: Number(item.MaBienThe),
          MaSKU: item.MaSKU || null,
          TenSanPham: item.TenSanPham || null,
          MauSac: item.MauSac || null,
          DungLuong: item.DungLuong || null,
          SoLuongDat: soLuongDat,
          DonGiaNhap: donGiaNhap,
          ThanhTien: soLuongDat * donGiaNhap
        };
      });
    }

    const nextGhiChuAdmin = hasNoteField
      ? String(rawNote || '').trim() || null
      : po.GhiChuAdmin || null;

    if (hasNoteField) {
      await connection.query(
        `UPDATE dondathang_ncc
         SET GhiChuAdmin = ?
         WHERE MaDonDatHang = ?`,
        [nextGhiChuAdmin, maDonDatHang]
      );
    }

    await connection.commit();

    const totalQty = updatedItems.reduce((sum, i) => sum + i.SoLuongDat, 0);
    const totalAmount = updatedItems.reduce((sum, i) => sum + i.ThanhTien, 0);

    const notificationTitle = `Đơn đặt hàng ${poCode} đã được cập nhật — ${supplierName}`;
    const { supplierAccounts, notifications } = await notifySupplierAccounts(
      Number(po.MaNhaCungCap),
      {
        title: notificationTitle,
        contentWithAccounts: (accountNames) =>
          `SmartZone vừa cập nhật nội dung đơn đặt hàng ${poCode} gửi tới ${supplierName} (${accountNames}): ${updatedItems.length} biến thể SKU, tổng ${totalQty} sản phẩm, trị giá ${formatCurrencyVND(totalAmount)}. Vui lòng kiểm tra lại trước khi xác nhận.`,
        contentFallback: `SmartZone vừa cập nhật nội dung đơn đặt hàng ${poCode} gửi tới ${supplierName}: ${updatedItems.length} biến thể SKU, tổng ${totalQty} sản phẩm, trị giá ${formatCurrencyVND(totalAmount)}. Vui lòng kiểm tra lại trước khi xác nhận.`
      }
    );

    return res.status(200).json({
      success: true,
      message: `Cập nhật đơn đặt hàng ${poCode} thành công`,
      data: {
        MaDonDatHang: maDonDatHang,
        MaPO: poCode,
        MaNhaCungCap: Number(po.MaNhaCungCap),
        TenNhaCungCap: supplierName,
        MaSoThueNCC: po.MaSoThueNCC || null,
        MaAdminTao: po.MaAdminTao || null,
        TrangThai: po.TrangThai,
        GhiChuAdmin: nextGhiChuAdmin,
        SoMatHang: updatedItems.length,
        TongSoLuongDat: totalQty,
        TongGiaTri: totalAmount,
        ChiTiet: updatedItems,
        SupplierAccountsNotified: supplierAccounts,
        NotificationSent: notifications.length > 0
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

/**
 * 5. PUT /api/v1/admin/purchase-orders/:id/cancel
 * Cho phép Admin hủy/thu hồi đơn PO đặt nhầm khi còn ở trạng thái ChoNCCXacNhan:
 * - Chuyển trạng thái sang TuChoi và lưu lý do thu hồi vào LyDoTuChoi
 * - Gửi thông báo thu hồi đơn tới các tài khoản NCC liên quan
 */
const cancelPurchaseOrder = async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    const maDonDatHang = Number(req.params.id);
    if (!Number.isInteger(maDonDatHang) || maDonDatHang <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Mã đơn đặt hàng NCC không hợp lệ'
      });
    }

    const rawReason =
      req.body?.LyDoHuy ??
      req.body?.lyDoHuy ??
      req.body?.LyDoTuChoi ??
      req.body?.lyDoTuChoi ??
      req.body?.GhiChuAdmin ??
      req.body?.ghiChuAdmin ??
      req.body?.reason ??
      '';
    const trimmedReason = String(rawReason || '').trim();
    const cancelReason = trimmedReason
      ? `Admin hủy/thu hồi đơn: ${trimmedReason}`.slice(0, 255)
      : 'Admin thu hồi / hủy đơn đặt hàng trước khi NCC xác nhận';

    await connection.beginTransaction();

    const [poRows] = await connection.query(
      `SELECT
         po.MaDonDatHang,
         po.MaNhaCungCap,
         po.TrangThai,
         po.GhiChuAdmin,
         ncc.TenNhaCungCap
       FROM dondathang_ncc po
       LEFT JOIN nhacungcap ncc ON po.MaNhaCungCap = ncc.MaNhaCungCap
       WHERE po.MaDonDatHang = ?
       FOR UPDATE`,
      [maDonDatHang]
    );

    if (poRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy đơn đặt hàng NCC'
      });
    }

    const po = poRows[0];
    const poCode = formatPOCode(maDonDatHang);
    const supplierName = po.TenNhaCungCap || `Nhà cung cấp #${po.MaNhaCungCap}`;

    if (po.TrangThai !== 'ChoNCCXacNhan') {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: `Chỉ có thể hủy đơn đặt hàng ở trạng thái "ChoNCCXacNhan" (trạng thái hiện tại: ${po.TrangThai})`
      });
    }

    await connection.query(
      `UPDATE dondathang_ncc
       SET TrangThai = 'TuChoi',
           LyDoTuChoi = ?
       WHERE MaDonDatHang = ?`,
      [cancelReason, maDonDatHang]
    );

    await connection.commit();

    const notificationTitle = `Thu hồi đơn đặt hàng ${poCode} — ${supplierName}`;
    const reasonSuffix = trimmedReason ? ` Lý do: ${trimmedReason}.` : '';
    const { supplierAccounts, notifications } = await notifySupplierAccounts(
      Number(po.MaNhaCungCap),
      {
        title: notificationTitle,
        contentWithAccounts: (accountNames) =>
          `SmartZone đã thu hồi và hủy đơn đặt hàng ${poCode} gửi tới ${supplierName} (${accountNames}) trước khi xác nhận.${reasonSuffix} Vui lòng bỏ qua đơn hàng này.`,
        contentFallback: `SmartZone đã thu hồi và hủy đơn đặt hàng ${poCode} gửi tới ${supplierName} trước khi xác nhận.${reasonSuffix} Vui lòng bỏ qua đơn hàng này.`
      }
    );

    return res.status(200).json({
      success: true,
      message: `Đã hủy và thu hồi đơn đặt hàng ${poCode} thành công`,
      data: {
        MaDonDatHang: maDonDatHang,
        MaPO: poCode,
        MaNhaCungCap: Number(po.MaNhaCungCap),
        TenNhaCungCap: supplierName,
        TrangThai: 'TuChoi',
        LyDoTuChoi: cancelReason,
        GhiChuAdmin: po.GhiChuAdmin || null,
        SupplierAccountsNotified: supplierAccounts,
        NotificationSent: notifications.length > 0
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
  getPurchaseOrderSkus,
  createPurchaseOrder,
  updatePurchaseOrder,
  cancelPurchaseOrder
};
