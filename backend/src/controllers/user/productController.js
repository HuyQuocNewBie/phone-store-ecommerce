const { pool } = require('../../../config/db');
const { ensureSoftDeleteSchema } = require('../../utils/productSoftDelete');
const { getAvailableStockSql } = require('../../utils/variantStockHelper');

const AVAILABLE_STOCK_SQL = getAvailableStockSql('sanpham');

/**
 * 0. GET /api/v1/products/categories
 * Trả về danh sách loại sản phẩm dành cho khách hàng
 */
const getCategories = async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT MaLoaiSanPham, TenLoaiSanPham FROM loaisanpham ORDER BY MaLoaiSanPham ASC`
    );
    return res.status(200).json({
      success: true,
      message: 'Lấy danh sách loại sản phẩm thành công',
      data: rows
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 1. GET /api/v1/products
 * Trả về danh sách sản phẩm phân trang dành cho khách hàng
 * Query Params:
 * - page: Trang hiện tại (Mặc định: 1)
 * - limit: Số bản ghi mỗi trang (Mặc định: 10)
 * - category_id: Lọc theo mã loại sản phẩm (MaLoaiSanPham)
 * - price_min: Lọc khoảng giá từ price_min
 * - price_max: Lọc khoảng giá đến price_max
 * - rom: Lọc bộ nhớ trong (chuỗi/mảng phân tách bằng dấu phẩy: 128GB,256GB)
 * - sort_by: price_asc (giá tăng dần) hoặc price_desc (giá giảm dần)
 * - search: Từ khóa tìm kiếm tên/mô tả sản phẩm
 */
const getProducts = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.max(1, parseInt(req.query.limit, 10) || 12);
    const offset = (page - 1) * limit;

    const { category_id, category, brand, manufacturer, manufacturer_id, price_min, price_max, rom, sort_by, search, q } = req.query;

    await ensureSoftDeleteSchema();

    const whereClauses = [
      "sanpham.TrangThai = 'DangBan'",
      'sanpham.IsDeleted = 0',
      `${AVAILABLE_STOCK_SQL} > 0`
    ];
    const queryParams = [];

    // Lọc theo từ khóa tìm kiếm (search / q)
    const searchQuery = (search || q || '').trim();
    if (searchQuery) {
      whereClauses.push('(TenSanPham LIKE ? OR MoTa LIKE ?)');
      queryParams.push(`%${searchQuery}%`, `%${searchQuery}%`);
    }

    // Lọc theo loại sản phẩm (MaLoaiSanPham / category_id / category)
    const targetCategory = category_id !== undefined && category_id !== '' ? category_id : category;
    if (targetCategory !== undefined && targetCategory !== '') {
      const parsedCategoryId = parseInt(targetCategory, 10);
      if (!isNaN(parsedCategoryId)) {
        whereClauses.push('MaLoaiSanPham = ?');
        queryParams.push(parsedCategoryId);
      } else {
        whereClauses.push(`EXISTS (
          SELECT 1 FROM loaisanpham lsp
          WHERE lsp.MaLoaiSanPham = sanpham.MaLoaiSanPham
            AND lsp.TenLoaiSanPham LIKE ?
        )`);
        queryParams.push(`%${String(targetCategory).trim()}%`);
      }
    }

    // Lọc theo hãng sản xuất (brand / manufacturer / manufacturer_id)
    const targetBrand =
      brand !== undefined && brand !== ''
        ? brand
        : manufacturer !== undefined && manufacturer !== ''
        ? manufacturer
        : manufacturer_id;
    if (targetBrand !== undefined && String(targetBrand).trim() !== '') {
      const brandList = Array.isArray(targetBrand)
        ? targetBrand
        : String(targetBrand).split(',').map((b) => b.trim()).filter(Boolean);

      if (brandList.length > 0) {
        const numericBrands = brandList.map((b) => parseInt(b, 10)).filter((b) => !isNaN(b));
        const stringBrands = brandList.filter((b) => isNaN(parseInt(b, 10)));

        const brandConditions = [];
        if (numericBrands.length > 0) {
          brandConditions.push(`MaNhaSanXuat IN (${numericBrands.map(() => '?').join(',')})`);
          numericBrands.forEach((id) => queryParams.push(id));
        }
        if (stringBrands.length > 0) {
          brandConditions.push(`(
            EXISTS (
              SELECT 1 FROM nhasanxuat nsx 
              WHERE nsx.MaNhaSanXuat = sanpham.MaNhaSanXuat 
                AND (${stringBrands.map(() => 'nsx.TenNhaSanXuat LIKE ?').join(' OR ')})
            )
            OR EXISTS (
              SELECT 1 FROM loaisanpham lsp
              WHERE lsp.MaLoaiSanPham = sanpham.MaLoaiSanPham
                AND (${stringBrands.map(() => 'lsp.TenLoaiSanPham LIKE ?').join(' OR ')})
            )
          )`);
          stringBrands.forEach((name) => queryParams.push(`%${name}%`));
          stringBrands.forEach((name) => queryParams.push(`%${name}%`));
        }

        if (brandConditions.length > 0) {
          whereClauses.push(`(${brandConditions.join(' OR ')})`);
        }
      }
    }

    // Lọc theo khoảng giá (price_min, price_max)
    if (price_min !== undefined && price_min !== '') {
      const parsedPriceMin = parseFloat(price_min);
      if (!isNaN(parsedPriceMin)) {
        whereClauses.push('Gia >= ?');
        queryParams.push(parsedPriceMin);
      }
    }

    if (price_max !== undefined && price_max !== '') {
      const parsedPriceMax = parseFloat(price_max);
      if (!isNaN(parsedPriceMax)) {
        whereClauses.push('Gia <= ?');
        queryParams.push(parsedPriceMax);
      }
    }

    // Lọc theo ROM bộ nhớ trong (hỗ trợ dạng mảng hoặc chuỗi phân tách bằng dấu phẩy e.g. 128GB,256GB)
    if (rom !== undefined && String(rom).trim() !== '') {
      const romList = Array.isArray(rom)
        ? rom
        : String(rom).split(',').map((r) => r.trim()).filter(Boolean);

      if (romList.length > 0) {
        const romConditions = romList.map(() => `
          (sanpham.DungLuong LIKE ? OR EXISTS (
            SELECT 1 FROM thongsokythuat tskt
            WHERE tskt.MaSanPham = sanpham.MaSanPham
              AND (tskt.TenThongSo = 'ROM' OR tskt.NhomThongSo LIKE '%ROM%' OR tskt.TenThongSo LIKE '%Bộ nhớ trong%')
              AND tskt.GiaTri LIKE ?
          ))
        `).join(' OR ');

        whereClauses.push(`(${romConditions})`);
        romList.forEach((r) => {
          queryParams.push(`%${r}%`, `%${r}%`);
        });
      }
    }

    const whereString = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    // Query đếm tổng số bản ghi (dùng chung mảng điều kiện WHERE)
    const countSql = `SELECT COUNT(*) AS total FROM sanpham ${whereString}`;
    const [countRows] = await pool.query(countSql, queryParams);
    const total = countRows[0]?.total || 0;

    // Xử lý sắp xếp (sort_by)
    let orderByClause = 'ORDER BY MaSanPham DESC';
    if (sort_by === 'price_asc') {
      orderByClause = 'ORDER BY Gia ASC';
    } else if (sort_by === 'price_desc') {
      orderByClause = 'ORDER BY Gia DESC';
    }

    // Query lấy danh sách sản phẩm phân trang (kèm điểm đánh giá trung bình từ bảng danhgia)
    const dataSql = `
      SELECT
        sanpham.MaSanPham,
        sanpham.TenSanPham,
        sanpham.Anh,
        sanpham.Gia,
        ${AVAILABLE_STOCK_SQL} AS TonKho,
        sanpham.DungLuong,
        sanpham.MauSac,
        sanpham.TrangThai,
        sanpham.MoTa,
        sanpham.MaLoaiSanPham,
        sanpham.MaNhaSanXuat,
        COALESCE((SELECT ROUND(AVG(dg.SoSao), 1) FROM danhgia dg WHERE dg.MaSanPham = sanpham.MaSanPham), 0) AS diemTrungBinh,
        (SELECT COUNT(*) FROM danhgia dg WHERE dg.MaSanPham = sanpham.MaSanPham) AS soLuotDanhGia
      FROM sanpham
      ${whereString}
      ${orderByClause}
      LIMIT ? OFFSET ?
    `;

    const dataQueryParams = [...queryParams, limit, offset];
    const [rows] = await pool.query(dataSql, dataQueryParams);

    const formattedData = rows.map((item) => ({
      ...item,
      Gia: Number(item.Gia),
      TonKho: Number(item.TonKho),
      diemTrungBinh: Number(item.diemTrungBinh || 0),
      soLuotDanhGia: Number(item.soLuotDanhGia || 0)
    }));

    const totalPages = Math.ceil(total / limit);

    return res.status(200).json({
      success: true,
      message: 'Lấy danh sách sản phẩm thành công',
      data: formattedData,
      pagination: {
        total,
        page,
        limit,
        totalPages
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 2. GET /api/v1/products/:id
 * Trả về chi tiết sản phẩm kèm danh sách DungLuong, MauSac và danh sách thông số kỹ thuật từ thongsokythuat
 */
const getProductById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const productId = parseInt(id, 10);

    if (isNaN(productId)) {
      return res.status(400).json({
        success: false,
        message: 'Mã sản phẩm không hợp lệ'
      });
    }

    await ensureSoftDeleteSchema();

    // Lấy thông tin chi tiết sản phẩm (cho phép xem cả sản phẩm DangBan và HetHang để hiển thị trạng thái tồn kho; loại bỏ sản phẩm đã xóa mềm)
    const [productRows] = await pool.query(
      `SELECT * FROM sanpham WHERE MaSanPham = ? AND TrangThai != 'NgungBan' AND IsDeleted = 0`,
      [productId]
    );

    if (productRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy sản phẩm'
      });
    }

    const product = productRows[0];
    product.Gia = Number(product.Gia);
    product.TonKho = Number(product.TonKho);

    // Lấy danh sách biến thể SKU (MaBienThe, MauSac, DungLuong, AnhBienThe, GiaBan, TonKho) từ sanpham_bienthe
    const [variantRows] = await pool.query(
      `SELECT MaBienThe, MaSanPham, MaSKU, MauSac, DungLuong, AnhBienThe, GiaBan, TonKho, TrangThai
       FROM sanpham_bienthe
       WHERE MaSanPham = ? AND TrangThai != 'NgungBan' AND IsDeleted = 0
       ORDER BY MaBienThe ASC`,
      [productId]
    );

    const variants = variantRows.map((v) => ({
      MaBienThe: Number(v.MaBienThe),
      MaSanPham: Number(v.MaSanPham),
      MaSKU: v.MaSKU || null,
      MauSac: v.MauSac !== null && v.MauSac !== undefined && String(v.MauSac).trim() !== ''
        ? String(v.MauSac).trim()
        : null,
      DungLuong: v.DungLuong !== null && v.DungLuong !== undefined && String(v.DungLuong).trim() !== ''
        ? String(v.DungLuong).trim()
        : null,
      AnhBienThe: v.AnhBienThe !== null && v.AnhBienThe !== undefined && String(v.AnhBienThe).trim() !== ''
        ? String(v.AnhBienThe).trim()
        : null,
      GiaBan: Number(v.GiaBan) || 0,
      TonKho: Number(v.TonKho) || 0,
      TrangThai: v.TrangThai || 'DangBan'
    }));

    // Lấy danh sách các phiên bản dung lượng khác cùng NhomSanPham (CellphoneS style)
    const parseStorageToGB = (dungLuong) => {
      if (!dungLuong) return Number.MAX_SAFE_INTEGER;
      const match = String(dungLuong).match(/(\d+(?:\.\d+)?)\s*(TB|GB|MB)/i);
      if (!match) return Number.MAX_SAFE_INTEGER;
      const value = parseFloat(match[1]);
      const unit = match[2].toUpperCase();
      if (unit === 'TB') return value * 1024;
      if (unit === 'GB') return value;
      if (unit === 'MB') return value / 1024;
      return Number.MAX_SAFE_INTEGER;
    };

    let siblingVersions = [];
    const groupCode = product.NhomSanPham !== null && product.NhomSanPham !== undefined
      ? String(product.NhomSanPham).trim()
      : '';

    if (groupCode) {
      const [siblingRows] = await pool.query(
        `SELECT MaSanPham, TenSanPham, DungLuong, Gia
         FROM sanpham
         WHERE NhomSanPham = ? AND TrangThai != 'NgungBan' AND IsDeleted = 0
         ORDER BY Gia ASC, MaSanPham ASC`,
        [groupCode]
      );

      siblingVersions = siblingRows
        .map((s) => ({
          MaSanPham: Number(s.MaSanPham),
          TenSanPham: s.TenSanPham,
          DungLuong: s.DungLuong !== null && s.DungLuong !== undefined && String(s.DungLuong).trim() !== ''
            ? String(s.DungLuong).trim()
            : null,
          Gia: Number(s.Gia) || 0
        }))
        .sort((a, b) => {
          const gbDiff = parseStorageToGB(a.DungLuong) - parseStorageToGB(b.DungLuong);
          if (gbDiff !== 0) return gbDiff;
          if (a.Gia !== b.Gia) return a.Gia - b.Gia;
          return a.MaSanPham - b.MaSanPham;
        });
    }

    // Lấy danh sách thông số kỹ thuật từ bảng thongsokythuat
    const [specRows] = await pool.query(
      `SELECT MaThongSo, NhomThongSo, TenThongSo, GiaTri 
       FROM thongsokythuat 
       WHERE MaSanPham = ?`,
      [productId]
    );

    // Lấy danh sách DungLuong và MauSac khả dụng (ưu tiên từ sanpham_bienthe, fallback dữ liệu sản phẩm)
    let listDungLuong = [...new Set(variants.map((v) => v.DungLuong).filter(Boolean))];
    let listMauSac = [...new Set(variants.map((v) => v.MauSac).filter(Boolean))];

    if (listDungLuong.length === 0) {
      const [dlRows] = await pool.query(
        `SELECT DISTINCT DungLuong FROM sanpham 
         WHERE TenSanPham = ? AND DungLuong IS NOT NULL AND DungLuong != '' AND TrangThai != 'NgungBan' AND IsDeleted = 0`,
        [product.TenSanPham]
      );
      listDungLuong = dlRows.map((r) => r.DungLuong);
      if (listDungLuong.length === 0 && product.DungLuong) {
        listDungLuong = [product.DungLuong];
      }
    }

    if (listMauSac.length === 0) {
      const [msRows] = await pool.query(
        `SELECT DISTINCT MauSac FROM sanpham 
         WHERE TenSanPham = ? AND MauSac IS NOT NULL AND MauSac != '' AND TrangThai != 'NgungBan' AND IsDeleted = 0`,
        [product.TenSanPham]
      );
      listMauSac = msRows.map((r) => r.MauSac);
      if (listMauSac.length === 0 && product.MauSac) {
        listMauSac = [product.MauSac];
      }
    }

    const productDetail = {
      ...product,
      variants,
      bienThe: variants,
      siblingVersions,
      danhSachDungLuong: listDungLuong,
      danhSachMauSac: listMauSac,
      thongsokythuat: specRows
    };

    return res.status(200).json({
      success: true,
      message: 'Lấy chi tiết sản phẩm thành công',
      data: productDetail
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 3. GET /api/v1/products/compare
 * Lấy thông tin so sánh tối đa 3 sản phẩm kèm thông số kỹ thuật
 * Query params: ids=3,5 (chuỗi các MaSanPham cách nhau dấu phẩy)
 */
const getCompareProducts = async (req, res, next) => {
  try {
    const idsStr = req.query.ids || '';
    const idArray = String(idsStr)
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n > 0);
    const cleanIds = [...new Set(idArray)].slice(0, 3);

    if (cleanIds.length === 0) {
      return res.status(200).json({
        success: true,
        message: 'Danh sách sản phẩm so sánh trống',
        data: {
          products: [],
          specs: []
        }
      });
    }

    // Lấy thông tin các sản phẩm (loại bỏ sản phẩm đã xóa mềm)
    await ensureSoftDeleteSchema();
    const [productRows] = await pool.query(
      `SELECT MaSanPham, TenSanPham, Anh, Gia, TonKho, DungLuong, MauSac, TrangThai, MoTa, MaLoaiSanPham, MaNhaSanXuat
       FROM sanpham
       WHERE MaSanPham IN (?) AND IsDeleted = 0`,
      [cleanIds]
    );

    const formattedProducts = productRows.map((item) => ({
      ...item,
      Gia: Number(item.Gia),
      TonKho: Number(item.TonKho)
    }));

    // Giữ đúng thứ tự cleanIds
    const productMap = new Map(formattedProducts.map((p) => [p.MaSanPham, p]));
    const orderedProducts = cleanIds.map((id) => productMap.get(id)).filter(Boolean);

    if (orderedProducts.length === 0) {
      return res.status(200).json({
        success: true,
        message: 'Không tìm thấy sản phẩm hợp lệ',
        data: {
          products: [],
          specs: []
        }
      });
    }

    const validProductIds = orderedProducts.map((p) => p.MaSanPham);

    // Lấy thông số kỹ thuật của các sản phẩm này (giữ nguyên thứ tự sản phẩm và thứ tự nhập thông số gốc)
    const [specRows] = await pool.query(
      `SELECT MaThongSo, MaSanPham, NhomThongSo, TenThongSo, GiaTri
       FROM thongsokythuat
       WHERE MaSanPham IN (?)
       ORDER BY FIELD(MaSanPham, ?), MaThongSo ASC`,
      [validProductIds, validProductIds]
    );

    return res.status(200).json({
      success: true,
      message: 'Lấy thông tin so sánh thành công',
      data: {
        products: orderedProducts,
        specs: specRows
      }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getCategories,
  getProducts,
  getProductById,
  getCompareProducts
};
