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
 * Parse ngưỡng tồn tối thiểu từ query param (mặc định DEFAULT_MIN_STOCK = 5)
 */
const parseMinStockThreshold = (rawThreshold) => {
  const parsed = Number(rawThreshold);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : DEFAULT_MIN_STOCK;
};

/**
 * Truy vấn danh sách biến thể SKU JOIN `sanpham`, `nhasanxuat`, `nhacungcap_nhasanxuat`,
 * `nhacungcap`, `nhacungcap_banggia` và lịch sử nhập kho (`phieunhapkho` + `chitietphieunhap`).
 * - Khi có `maNhaCungCap` (supplierId): JOIN trực tiếp `nhacungcap_banggia` theo
 *   `(MaNhaCungCap, MaBienThe)` để trả về chính xác `GiaBaoGia`, `NgayCapNhat`, `GhiChuBaoGia`.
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

  const quoteSelectSql = hasSupplierId
    ? `bg.MaBaoGia,
       bg.GiaBaoGia,
       bg.GhiChu AS GhiChuBaoGia,
       bg.NgayCapNhat AS NgayCapNhatBaoGia,
       ncc_bg.TenNhaCungCap AS TenNhaCungCapBaoGia,`
    : `NULL AS MaBaoGia,
       NULL AS GiaBaoGia,
       NULL AS GhiChuBaoGia,
       NULL AS NgayCapNhatBaoGia,
       NULL AS TenNhaCungCapBaoGia,`;

  const quoteJoinSql = hasSupplierId
    ? `LEFT JOIN nhacungcap_banggia bg
         ON bg.MaBienThe = bt.MaBienThe
        AND bg.MaNhaCungCap = ?
       LEFT JOIN nhacungcap ncc_bg
         ON bg.MaNhaCungCap = ncc_bg.MaNhaCungCap`
    : '';

  const quoteGroupBySql = hasSupplierId
    ? `,
       bg.MaBaoGia,
       bg.GiaBaoGia,
       bg.GhiChu,
       bg.NgayCapNhat,
       ncc_bg.TenNhaCungCap`
    : '';

  const queryParams = hasSupplierId ? [maNhaCungCap, threshold] : [threshold];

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
       ${quoteSelectSql}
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
     ${quoteJoinSql}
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
       nsx.TenNhaSanXuat${quoteGroupBySql}
     ORDER BY
       CASE WHEN bt.TonKho <= ? THEN 0 ELSE 1 END ASC,
       bt.TonKho ASC,
       sp.TenSanPham ASC,
       bt.MaBienThe ASC`,
    queryParams
  );

  const fetchApprovedProposalQuotes = async (variantIds, supplierId = null) => {
    const supplierFilterSql = supplierId ? 'AND dx.MaNhaCungCap = ?' : '';
    const params = supplierId ? [supplierId, variantIds] : [variantIds];
    const [rows] = await pool.query(
      `SELECT
         dx.MaDeXuat,
         dx.MaNhaCungCap,
         ncc.TenNhaCungCap,
         dx.MaBienTheDaTao AS MaBienThe,
         dx.GiaBaoGiaSi,
         dx.GhiChuNCC,
         dx.NgayTao
       FROM nhacungcap_sanpham_dexuat dx
       INNER JOIN nhacungcap ncc
         ON dx.MaNhaCungCap = ncc.MaNhaCungCap
        AND ncc.TrangThai = 1
       WHERE dx.TrangThai = 'DaDuyet'
         ${supplierFilterSql}
         AND dx.MaBienTheDaTao IN (?)
         AND dx.GiaBaoGiaSi > 0
       ORDER BY dx.MaDeXuat DESC`,
      params
    );
    return rows;
  };

  // Khi không truyền supplierId cụ thể, tải bảng báo giá sỉ thực tế của toàn bộ NCC đang hoạt động
  // để trang tạo PO có thể tra cứu đúng GiaBaoGia theo từng Nhà cung cấp mà không bịa giá.
  const quotesByVariantId = new Map();
  const proposalFallbackByVariantId = new Map();
  if (variantRows.length > 0) {
    const variantIds = variantRows.map((v) => Number(v.MaBienThe));

    if (!hasSupplierId) {
      const [[quoteRows], approvedProposalRows] = await Promise.all([
        pool.query(
          `SELECT
             bg.MaBaoGia,
             bg.MaNhaCungCap,
             ncc.TenNhaCungCap,
             bg.MaBienThe,
             bg.GiaBaoGia,
             bg.GhiChu,
             bg.NgayCapNhat
           FROM nhacungcap_banggia bg
           INNER JOIN nhacungcap ncc
             ON bg.MaNhaCungCap = ncc.MaNhaCungCap
            AND ncc.TrangThai = 1
           WHERE bg.MaBienThe IN (?)
           ORDER BY bg.MaBienThe ASC, bg.MaNhaCungCap ASC`,
          [variantIds]
        ),
        fetchApprovedProposalQuotes(variantIds)
      ]);

      for (const q of quoteRows) {
        const variantId = Number(q.MaBienThe);
        const supId = Number(q.MaNhaCungCap);
        if (!quotesByVariantId.has(variantId)) {
          quotesByVariantId.set(variantId, {});
        }
        quotesByVariantId.get(variantId)[supId] = {
          MaBaoGia: Number(q.MaBaoGia),
          MaNhaCungCap: supId,
          TenNhaCungCap: q.TenNhaCungCap || null,
          GiaBaoGia: Number(q.GiaBaoGia),
          GhiChu: q.GhiChu || null,
          NgayCapNhat: q.NgayCapNhat || null
        };
      }

      for (const p of approvedProposalRows) {
        const variantId = Number(p.MaBienThe);
        const supId = Number(p.MaNhaCungCap);
        if (!quotesByVariantId.has(variantId)) {
          quotesByVariantId.set(variantId, {});
        }
        if (!quotesByVariantId.get(variantId)[supId]) {
          quotesByVariantId.get(variantId)[supId] = {
            MaBaoGia: null,
            MaNhaCungCap: supId,
            TenNhaCungCap: p.TenNhaCungCap || null,
            GiaBaoGia: Number(p.GiaBaoGiaSi),
            GhiChu: p.GhiChuNCC || null,
            NgayCapNhat: p.NgayTao || null
          };
        }
      }
    } else {
      const approvedProposalRows = await fetchApprovedProposalQuotes(
        variantIds,
        maNhaCungCap
      );

      for (const p of approvedProposalRows) {
        const variantId = Number(p.MaBienThe);
        if (!proposalFallbackByVariantId.has(variantId)) {
          proposalFallbackByVariantId.set(variantId, {
            MaBaoGia: null,
            MaNhaCungCap: maNhaCungCap,
            TenNhaCungCap: p.TenNhaCungCap || null,
            GiaBaoGia: Number(p.GiaBaoGiaSi),
            GhiChu: p.GhiChuNCC || null,
            NgayCapNhat: p.NgayTao || null
          });
        }
      }
    }
  }

  let variants = variantRows.map((v) => {
    const variantId = Number(v.MaBienThe);
    const tonKho = Number(v.TonKho) || 0;
    const canhBaoTonThap = tonKho <= threshold;
    const brandSupplierIds = v.SupplierIdsRaw
      ? String(v.SupplierIdsRaw)
          .split(',')
          .map((id) => Number(id))
          .filter((id) => Number.isInteger(id) && id > 0)
      : [];

    const hasDirectQuote =
      hasSupplierId && v.GiaBaoGia !== null && v.GiaBaoGia !== undefined;
    const fallbackQuote = hasSupplierId
      ? proposalFallbackByVariantId.get(variantId) || null
      : null;
    const hasQuote = hasDirectQuote || Boolean(fallbackQuote);
    const giaBaoGia = hasDirectQuote
      ? Number(v.GiaBaoGia)
      : fallbackQuote
        ? fallbackQuote.GiaBaoGia
        : null;
    const ngayCapNhat = hasDirectQuote
      ? v.NgayCapNhatBaoGia || null
      : fallbackQuote
        ? fallbackQuote.NgayCapNhat
        : null;
    const ghiChuBaoGia = hasDirectQuote
      ? v.GhiChuBaoGia || null
      : fallbackQuote
        ? fallbackQuote.GhiChu
        : null;
    const maBaoGia =
      hasDirectQuote && v.MaBaoGia ? Number(v.MaBaoGia) : null;
    const tenNhaCungCapBaoGia = hasDirectQuote
      ? v.TenNhaCungCapBaoGia || null
      : fallbackQuote
        ? fallbackQuote.TenNhaCungCap
        : null;

    const supplierQuotes = hasSupplierId
      ? hasQuote
        ? {
            [maNhaCungCap]: {
              MaBaoGia: maBaoGia,
              MaNhaCungCap: maNhaCungCap,
              TenNhaCungCap: tenNhaCungCapBaoGia,
              GiaBaoGia: giaBaoGia,
              GhiChu: ghiChuBaoGia,
              NgayCapNhat: ngayCapNhat
            }
          }
        : {}
      : quotesByVariantId.get(variantId) || {};

    const quotedSupplierIds = Object.keys(supplierQuotes)
      .map(Number)
      .filter((id) => Number.isInteger(id) && id > 0);
    const supplierIds = [...new Set([...brandSupplierIds, ...quotedSupplierIds])];

    return {
      MaBienThe: variantId,
      MaSanPham: Number(v.MaSanPham),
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

    // Validate từng dòng biến thể SKU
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
          message: `Dòng #${idx + 1}: Mã biến thể SKU không hợp lệ`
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

    // Kiểm tra toàn bộ biến thể SKU tồn tại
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
    const [supplierAccounts] = await pool.query(
      `SELECT MaNguoiDung, TaiKhoan, Email
       FROM nguoidung
       WHERE MaVaiTro = 4 AND MaNhaCungCap = ?`,
      [maNhaCungCap]
    );

    const accountNames = supplierAccounts.map((acc) => acc.TaiKhoan).join(', ');
    const notificationTitle = `Đơn đặt hàng mới ${poCode} — ${supplier.TenNhaCungCap}`;
    const notificationContent = supplierAccounts.length > 0
      ? `SmartZone vừa gửi đơn đặt hàng ${poCode} cho ${supplier.TenNhaCungCap} (${accountNames}): ${normalizedItems.length} biến thể SKU, tổng ${totalQty} sản phẩm, trị giá ${formatCurrencyVND(totalAmount)}. Vui lòng kiểm tra và xác nhận đơn.`
      : `SmartZone vừa gửi đơn đặt hàng ${poCode} cho ${supplier.TenNhaCungCap}: ${normalizedItems.length} biến thể SKU, tổng ${totalQty} sản phẩm, trị giá ${formatCurrencyVND(totalAmount)}. Vui lòng kiểm tra và xác nhận đơn.`;

    let notifications = [];
    if (supplierAccounts.length > 0) {
      const results = await Promise.all(
        supplierAccounts.map((acc) =>
          pushNotification({
            vaiTroNhan: 4,
            maNhaCungCap,
            maNguoiDungNhan: acc.MaNguoiDung,
            tieuDe: notificationTitle,
            noiDung: notificationContent,
            loaiThongBao: 'KhoVan',
            lienKet: '/supplier/orders'
          })
        )
      );
      notifications = results.filter(Boolean);
    } else {
      const fallbackNotification = await pushNotification({
        vaiTroNhan: 4,
        maNhaCungCap,
        tieuDe: notificationTitle,
        noiDung: notificationContent,
        loaiThongBao: 'KhoVan',
        lienKet: '/supplier/orders'
      });
      if (fallbackNotification) notifications.push(fallbackNotification);
    }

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

module.exports = {
  getPurchaseOrders,
  getPurchaseOrderOptions,
  getPurchaseOrderSkus,
  createPurchaseOrder
};
