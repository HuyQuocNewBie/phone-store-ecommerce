const multer = require('multer');
const { pool } = require('../../../config/db');
const { cloudinary } = require('../../../utils/cloudinary');
const { sendOrderInvoiceEmail, sendInvoiceEmail } = require('../../utils/mailer');
const { formatOrderCode } = require('../../utils/formatters');
const {
  ORDER_STATUS,
  CANCELLABLE_RAW_STATUSES,
  STATUS_DB_GROUPS,
  USER_TAB_STATUS_GROUPS,
  normalizeOrderStatus
} = require('../../utils/orderStatus');
const { pushNotification } = require('../../utils/notificationHelper');
const {
  loadVariantsByProducts,
  pickVariant,
  variantErrorMessage,
  syncParentProductStock,
  deductVariantStock,
  restoreOrderItemStock,
  formatVariantLabel,
  formatVND,
  ensureOrderDeliveryColumns,
  ensureReturnVariantColumn,
  ensureReturnRefundColumns
} = require('../../utils/variantStockHelper');
const { evaluateMultiVouchers } = require('./voucherController');
const {
  SHIPPING_METHODS,
  STORE_PICKUP_ADDRESS,
  resolveShippingMethod,
  computeShippingFee,
  calculateShipping
} = require('./shippingController');

const MAX_CANCEL_QR_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

const cancelQrUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_CANCEL_QR_SIZE_BYTES },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype || !file.mimetype.startsWith('image/')) {
      return cb(
        Object.assign(new Error('Chỉ chấp nhận file ảnh (image/*) cho mã VietQR nhận hoàn tiền'), {
          code: 'INVALID_MIME_TYPE'
        }),
        false
      );
    }
    cb(null, true);
  }
}).single('anhQRHoanTien');

/**
 * Middleware tùy chọn xử lý upload ảnh mã VietQR khi khách hủy đơn Online đã thanh toán.
 * Vẫn cho phép request JSON thông thường đi qua bình thường (đơn COD / nhập thông tin ngân hàng).
 */
const handleCancelRefundQrUpload = (req, res, next) => {
  if (!req.is('multipart/form-data')) {
    return next();
  }
  cancelQrUpload(req, res, (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          success: false,
          message: 'Kích thước ảnh mã VietQR vượt quá giới hạn cho phép (tối đa 10MB)'
        });
      }
      if (err.code === 'INVALID_MIME_TYPE') {
        return res.status(400).json({
          success: false,
          message: err.message
        });
      }
      return res.status(400).json({
        success: false,
        message: `Lỗi upload ảnh mã VietQR: ${err.message}`
      });
    }
    next();
  });
};

const uploadBufferToCloudinary = (buffer, folderName = 'refunds_qr') => {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: folderName,
        resource_type: 'image'
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      }
    );
    stream.end(buffer);
  });
};

/**
 * Xác định phương thức thanh toán, trạng thái thanh toán ('DaThanhToan' | 'ChuaThanhToan')
 * và cờ isOnlinePaid cho đơn hàng.
 */
const resolveOrderPaymentInfo = (phuongThucThanhToan, maTrangThaiThanhToan, trangThaiDonHang) => {
  const pttt = phuongThucThanhToan || 'COD';
  const ptttUpper = String(pttt).toUpperCase().trim();
  const isVnpay = ptttUpper.includes('VNPAY') || ptttUpper.includes('VN PAY');
  const isZalopay = ptttUpper.includes('ZALO');
  const isOnlineMethod = isVnpay || isZalopay;
  const isCOD = !isOnlineMethod;
  const canonicalStatus = normalizeOrderStatus(trangThaiDonHang);

  let trangThaiThanhToan = 'ChuaThanhToan';
  if (isOnlineMethod) {
    trangThaiThanhToan = Number(maTrangThaiThanhToan) === 1 ? 'DaThanhToan' : 'ChuaThanhToan';
  } else if (canonicalStatus === ORDER_STATUS.DA_GIAO) {
    trangThaiThanhToan = 'DaThanhToan';
  }

  const isOnlinePaid = isOnlineMethod && trangThaiThanhToan === 'DaThanhToan';
  const gatewayLabel = isVnpay ? 'VNPay' : isZalopay ? 'ZaloPay' : 'COD';

  return {
    pttt,
    isCOD,
    isOnlineMethod,
    isVnpay,
    isZalopay,
    gatewayLabel,
    trangThaiThanhToan,
    isOnlinePaid
  };
};

/**
 * Helper: đọc MaBienThe hợp lệ từ payload item
 */
const readVariantId = (obj) => {
  if (!obj) return null;
  const raw = obj.MaBienThe ?? obj.maBienThe ?? obj.variant_id ?? obj.variantId;
  const id = parseInt(raw, 10);
  return Number.isInteger(id) && id > 0 ? id : null;
};

// Bảng ánh xạ phương thức thanh toán chuẩn số integer
const METHOD_MAP = {
  'COD': 1,
  'VNPAY': 2,
  'ZALOPAY': 3
};

/**
 * 2. POST /api/v1/orders
 * Tạo đơn hàng mới trong cơ sở dữ liệu với Transaction
 */
const createOrder = async (req, res, next) => {
  const connection = await pool.getConnection();

  try {
    const { MaNguoiDung } = req.user;

    const {
      TenNguoiNhan,
      receiver_name,
      SoDienThoai,
      phone,
      DiaChiGiaoHang,
      shipping_address,
      GhiChu,
      note,
      province_id,
      province,
      tinh_thanh,
      district_id,
      district,
      quan_huyen,
      shippingMethod,
      shipping_method,
      hinhThucGiaoHang,
      hinh_thuc_giao_hang,
      phiShip: bodyPhiShip,
      shippingFee,
      shipping_fee,
      PhiShip,
      phi_ship,
      MaVoucher,
      voucher_code,
      voucherCode,
      voucherCodes,
      voucher_codes,
      codes,
      vouchers: rawVoucherList,
      MaVouchers,
      giamGiaDonCode,
      freeShipCode,
      cart_item_ids,
      items: rawItems,
      TrangThaiDonHang,
      order_status,
      trangThai,
      paymentMethod,
      payment_method,
      phuongThucThanhToan,
      phuong_thuc_thanh_toan,
      MaPhuongThucThanhToan
    } = req.body;

    const resolvedShippingMethod = resolveShippingMethod(
      shippingMethod || shipping_method || hinhThucGiaoHang || hinh_thuc_giao_hang
    );

    const finalTenNguoiNhan = String(TenNguoiNhan || receiver_name || '').trim();
    const finalSoDienThoai = String(SoDienThoai || phone || '').trim();
    const rawAddressInput = String(DiaChiGiaoHang || shipping_address || '').trim();
    const finalDiaChiGiaoHang =
      rawAddressInput ||
      (resolvedShippingMethod === SHIPPING_METHODS.PICKUP ? STORE_PICKUP_ADDRESS : '');
    const finalGhiChu = GhiChu || note || null;
    const finalProvince = province_id || province || tinh_thanh || null;
    const finalDistrict = district_id || district || quan_huyen || null;

    if (!finalTenNguoiNhan || !finalSoDienThoai || !finalDiaChiGiaoHang) {
      connection.release();
      return res.status(400).json({
        success: false,
        message: 'Vui lòng cung cấp đầy đủ Tên người nhận, Số điện thoại và Địa chỉ giao hàng'
      });
    }

    // Xác định danh sách sản phẩm mua
    let itemsToProcess = [];

    // Danh sách cart_item_ids hợp lệ nếu được truyền
    const inputCartIds = Array.isArray(cart_item_ids)
      ? cart_item_ids
      : Array.isArray(req.body.cartItemIds)
      ? req.body.cartItemIds
      : null;

    const validCartIds = inputCartIds
      ? inputCartIds.map((id) => parseInt(id, 10)).filter((id) => !isNaN(id) && id > 0)
      : [];

    if (validCartIds.length > 0) {
      // 1. Trường hợp người dùng tạo đơn hàng từ giỏ hàng (chọn các mục cụ thể qua cart_item_ids)
      const [cartRows] = await connection.query(
        `SELECT MaGioHang, MaSanPham, MaBienThe, SoLuong, DungLuong, MauSac FROM giohang WHERE MaGioHang IN (?) AND MaNguoiDung = ?`,
        [validCartIds, MaNguoiDung]
      );

      // Nếu client đồng thời truyền kèm rawItems (như CheckoutPage), ta kết hợp thông tin
      const rawMap = new Map();
      if (Array.isArray(rawItems)) {
        rawItems.forEach((it) => {
          if (it.MaGioHang) rawMap.set(`cart_${it.MaGioHang}`, it);
          const pId = parseInt(it.MaSanPham || it.product_id, 10);
          if (!isNaN(pId)) rawMap.set(`prod_${pId}`, it);
        });
      }

      itemsToProcess = cartRows.map((r) => {
        const matchingRaw = rawMap.get(`cart_${r.MaGioHang}`) || rawMap.get(`prod_${r.MaSanPham}`);
        const dungLuong = (matchingRaw?.DungLuong || matchingRaw?.dung_luong || matchingRaw?.capacity || matchingRaw?.storage || r.DungLuong || null);
        const mauSac = (matchingRaw?.MauSac || matchingRaw?.mau_sac || matchingRaw?.color || r.MauSac || null);
        const soLuong = parseInt(matchingRaw?.SoLuong || matchingRaw?.quantity || r.SoLuong, 10);
        const rawDonGia = matchingRaw?.DonGia ?? matchingRaw?.don_gia ?? matchingRaw?.price ?? matchingRaw?.Gia;
        const donGia = (rawDonGia !== undefined && rawDonGia !== null && !isNaN(Number(rawDonGia)) && Number(rawDonGia) >= 0)
          ? Number(rawDonGia)
          : null;

        return {
          MaSanPham: r.MaSanPham,
          MaBienThe: readVariantId(r) || readVariantId(matchingRaw),
          SoLuong: isNaN(soLuong) || soLuong <= 0 ? r.SoLuong : soLuong,
          DonGia: donGia,
          DungLuong: dungLuong ? String(dungLuong).trim() : null,
          MauSac: mauSac ? String(mauSac).trim() : null,
          MaGioHang: r.MaGioHang
        };
      });

      // Nếu trong rawItems có thêm sản phẩm không nằm trong cart_item_ids
      if (Array.isArray(rawItems) && rawItems.length > 0) {
        const processedCartProdIds = new Set(itemsToProcess.map((i) => i.MaSanPham));
        for (const it of rawItems) {
          const pId = parseInt(it.MaSanPham || it.product_id, 10);
          if (!isNaN(pId) && !processedCartProdIds.has(pId)) {
            const rawDonGia = it.DonGia ?? it.don_gia ?? it.price ?? it.Gia;
            itemsToProcess.push({
              MaSanPham: pId,
              MaBienThe: readVariantId(it),
              SoLuong: parseInt(it.SoLuong || it.quantity || 1, 10),
              DonGia: (rawDonGia !== undefined && rawDonGia !== null && !isNaN(Number(rawDonGia)) && Number(rawDonGia) >= 0) ? Number(rawDonGia) : null,
              DungLuong: (it.DungLuong || it.dung_luong || it.capacity || it.storage || null) ? String(it.DungLuong || it.dung_luong || it.capacity || it.storage).trim() : null,
              MauSac: (it.MauSac || it.mau_sac || it.color || null) ? String(it.MauSac || it.mau_sac || it.color).trim() : null,
              MaGioHang: it.MaGioHang || null
            });
          }
        }
      }
    } else if (Array.isArray(rawItems) && rawItems.length > 0) {
      // 2. Trường hợp truyền danh sách items trực tiếp (Mua ngay hoặc payload request)
      const prodIds = rawItems
        .map((it) => parseInt(it.MaSanPham || it.product_id, 10))
        .filter((id) => !isNaN(id));

      let userCartRows = [];
      if (prodIds.length > 0) {
        const [rows] = await connection.query(
          `SELECT MaGioHang, MaSanPham, MaBienThe, SoLuong, DungLuong, MauSac FROM giohang WHERE MaNguoiDung = ? AND MaSanPham IN (?)`,
          [MaNguoiDung, prodIds]
        );
        userCartRows = rows;
      }

      itemsToProcess = rawItems.map((item) => {
        const pId = parseInt(item.MaSanPham || item.product_id, 10);
        const soLuong = parseInt(item.SoLuong || item.quantity || 1, 10);
        const rawDonGia = item.DonGia ?? item.don_gia ?? item.price ?? item.Gia;
        const donGia = (rawDonGia !== undefined && rawDonGia !== null && !isNaN(Number(rawDonGia)) && Number(rawDonGia) >= 0)
          ? Number(rawDonGia)
          : null;

        let dungLuong = item.DungLuong || item.dung_luong || item.capacity || item.storage || null;
        let mauSac = item.MauSac || item.mau_sac || item.color || null;
        let maGioHang = item.MaGioHang || item.cart_id || item.cart_item_id || null;
        let maBienThe = readVariantId(item);

        // Nếu thiếu DungLuong / MauSac / MaBienThe, bổ sung từ bảng giohang của user
        if ((!dungLuong || !mauSac || !maGioHang || !maBienThe) && userCartRows.length > 0) {
          const matchedByCartId = maGioHang
            ? userCartRows.find((c) => c.MaGioHang === parseInt(maGioHang, 10))
            : null;
          const matchedCart = matchedByCartId || userCartRows.find((c) => c.MaSanPham === pId);
          if (matchedCart) {
            if (!dungLuong && matchedCart.DungLuong) dungLuong = matchedCart.DungLuong;
            if (!mauSac && matchedCart.MauSac) mauSac = matchedCart.MauSac;
            if (!maGioHang) maGioHang = matchedCart.MaGioHang;
            // Chỉ kế thừa MaBienThe khi khớp chính xác dòng giỏ hàng (tránh lấy nhầm biến thể khác cùng sản phẩm)
            if (!maBienThe && matchedByCartId) maBienThe = readVariantId(matchedByCartId);
          }
        }

        return {
          MaSanPham: pId,
          MaBienThe: maBienThe,
          SoLuong: soLuong,
          DonGia: donGia,
          DungLuong: dungLuong ? String(dungLuong).trim() : null,
          MauSac: mauSac ? String(mauSac).trim() : null,
          MaGioHang: maGioHang ? parseInt(maGioHang, 10) : null
        };
      });
    } else {
      // 3. Nếu không truyền items lẫn cart_item_ids, tự động lấy toàn bộ sản phẩm trong giỏ hàng của user
      const [cartRows] = await connection.query(
        `SELECT MaGioHang, MaSanPham, MaBienThe, SoLuong, DungLuong, MauSac FROM giohang WHERE MaNguoiDung = ?`,
        [MaNguoiDung]
      );
      itemsToProcess = cartRows.map((r) => ({
        MaSanPham: r.MaSanPham,
        MaBienThe: readVariantId(r),
        SoLuong: r.SoLuong,
        DonGia: null,
        DungLuong: r.DungLuong ? String(r.DungLuong).trim() : null,
        MauSac: r.MauSac ? String(r.MauSac).trim() : null,
        MaGioHang: r.MaGioHang
      }));
    }

    if (itemsToProcess.length === 0) {
      connection.release();
      return res.status(400).json({
        success: false,
        message: 'Không có sản phẩm nào trong đơn hàng'
      });
    }

    // Kiểm tra tính hợp lệ của items
    for (const item of itemsToProcess) {
      if (isNaN(item.MaSanPham) || item.MaSanPham <= 0 || isNaN(item.SoLuong) || item.SoLuong <= 0) {
        connection.release();
        return res.status(400).json({
          success: false,
          message: 'Danh sách sản phẩm mua chứa dữ liệu không hợp lệ (MaSanPham hoặc SoLuong)'
        });
      }
    }

    // Bắt đầu Transaction
    await connection.beginTransaction();

    // 1. Truy vấn giá thực tế (DonGia), Tên sản phẩm và Tồn kho từ DB (Đảm bảo BẢO MẬT GIÁ CẢ)
    const productIds = Array.from(new Set(itemsToProcess.map((i) => i.MaSanPham)));
    // Khóa biến thể SKU (sanpham_bienthe) trước rồi tới sản phẩm cha (sanpham) – cùng thứ tự khóa với luồng duyệt kho
    const variantsByProduct = await loadVariantsByProducts(connection, productIds, { forUpdate: true });

    const [dbProducts] = await connection.query(
      `SELECT MaSanPham, TenSanPham, Gia, TonKho, TrangThai, DungLuong, MauSac 
       FROM sanpham 
       WHERE MaSanPham IN (?) FOR UPDATE`,
      [productIds]
    );

    const productMap = new Map();
    dbProducts.forEach((p) => productMap.set(p.MaSanPham, p));

    let subtotal = 0;
    const orderItemsDetails = [];
    // Tổng số lượng yêu cầu theo từng MaBienThe (gộp nhiều dòng cùng SKU)
    const requestedByVariant = new Map();

    for (const item of itemsToProcess) {
      const product = productMap.get(item.MaSanPham);
      if (!product) {
        await connection.rollback();
        connection.release();
        return res.status(404).json({
          success: false,
          message: `Sản phẩm mã #${item.MaSanPham} không tồn tại`
        });
      }

      if (product.TrangThai === 'NgungBan') {
        await connection.rollback();
        connection.release();
        return res.status(400).json({
          success: false,
          message: `Sản phẩm "${product.TenSanPham}" đã ngừng kinh doanh`
        });
      }

      // Xác định đúng biến thể SKU của dòng hàng
      const { variant, reason } = pickVariant(variantsByProduct.get(Number(item.MaSanPham)) || [], {
        maBienThe: item.MaBienThe,
        dungLuong: item.DungLuong,
        mauSac: item.MauSac
      });

      if (!variant) {
        await connection.rollback();
        connection.release();
        return res.status(400).json({
          success: false,
          message: variantErrorMessage(reason, product.TenSanPham)
        });
      }

      const variantLabel = formatVariantLabel(product.TenSanPham, variant.MauSac, variant.DungLuong, variant.MaSKU);

      if (variant.TrangThai === 'NgungBan') {
        await connection.rollback();
        connection.release();
        return res.status(400).json({
          success: false,
          message: `Phiên bản "${variantLabel}" đã ngừng kinh doanh`
        });
      }

      // Kiểm tra TonKho của đúng MaBienThe (tính gộp các dòng cùng SKU)
      const maBienThe = Number(variant.MaBienThe);
      const variantTonKho = Number(variant.TonKho) || 0;
      const requestedQty = (requestedByVariant.get(maBienThe) || 0) + item.SoLuong;
      requestedByVariant.set(maBienThe, requestedQty);

      if (requestedQty > variantTonKho) {
        await connection.rollback();
        connection.release();
        return res.status(400).json({
          success: false,
          message: `Phiên bản "${variantLabel}" không đủ tồn kho (Tồn kho: ${variantTonKho}, Yêu cầu: ${requestedQty})`
        });
      }

      const dbGia = Number(variant.GiaBan) > 0 ? Number(variant.GiaBan) : Number(product.Gia);
      // Đọc DonGia: ưu tiên DonGia hợp lệ từ payload / cart, nếu không có lấy giá bán của biến thể từ DB
      const itemDonGia = (item.DonGia !== undefined && item.DonGia !== null && !isNaN(Number(item.DonGia)) && Number(item.DonGia) > 0)
        ? Number(item.DonGia)
        : dbGia;

      const itemSubtotal = item.SoLuong * itemDonGia;
      subtotal += itemSubtotal;

      // Ưu tiên DungLuong và MauSac từ giỏ hàng hoặc request payload; nếu chưa có thì lấy theo biến thể SKU
      const finalDungLuong = (item.DungLuong && String(item.DungLuong).trim() !== '')
        ? String(item.DungLuong).trim()
        : (variant.DungLuong ? String(variant.DungLuong).trim() : null);

      const finalMauSac = (item.MauSac && String(item.MauSac).trim() !== '')
        ? String(item.MauSac).trim()
        : (variant.MauSac ? String(variant.MauSac).trim() : null);

      orderItemsDetails.push({
        MaSanPham: item.MaSanPham,
        MaBienThe: maBienThe,
        MaSKU: variant.MaSKU,
        TenSanPham: product.TenSanPham,
        VariantLabel: variantLabel,
        DungLuong: finalDungLuong,
        MauSac: finalMauSac,
        SoLuong: item.SoLuong,
        DonGia: itemDonGia,
        TongGia: itemSubtotal,
        MaGioHang: item.MaGioHang || null
      });
    }

    // 2. Tính phí vận chuyển thực tế theo khu vực & hình thức giao (KHÔNG tự động miễn phí theo giá trị đơn)
    const orderSubtotal = subtotal;
    const shippingCalc = computeShippingFee({
      province: finalProvince,
      district: finalDistrict,
      address: finalDiaChiGiaoHang,
      shippingMethod: resolvedShippingMethod
    });

    const rawClientShippingFee =
      bodyPhiShip !== undefined
        ? bodyPhiShip
        : shippingFee !== undefined
        ? shippingFee
        : shipping_fee !== undefined
        ? shipping_fee
        : PhiShip !== undefined
        ? PhiShip
        : phi_ship;

    // Ưu tiên biểu phí chuẩn theo địa chỉ & hình thức giao từ shippingController
    // (đồng thời vẫn nhận diện đúng nếu client gửi phiShip khớp biểu phí thực tế)
    let phiShip = shippingCalc.shipping_fee;
    if (
      (phiShip === undefined || phiShip === null || isNaN(Number(phiShip))) &&
      rawClientShippingFee !== undefined &&
      rawClientShippingFee !== null &&
      !isNaN(Number(rawClientShippingFee))
    ) {
      phiShip = Math.max(0, Number(rawClientShippingFee));
    }

    // 3. Kiểm tra và áp dụng đa Voucher (tối đa 01 mã GiamGiaDon + 01 mã FreeShip)
    let soTienGiamDon = 0;
    let soTienGiamShip = 0;
    let appliedVouchers = [];
    let appliedVoucherId = null;

    // Thu thập danh sách mã/ID voucher từ các định dạng payload (tương thích ngược MaVoucher / voucher_code cũ)
    const rawMultiCandidate =
      voucherCodes ?? voucher_codes ?? codes ?? rawVoucherList ?? MaVouchers ?? null;

    let rawMultiInput = null;
    if (Array.isArray(rawMultiCandidate)) {
      rawMultiInput = rawMultiCandidate.filter((item) => item !== null && item !== undefined && String(item).trim() !== '');
    } else if (typeof rawMultiCandidate === 'string' && rawMultiCandidate.trim() !== '') {
      rawMultiInput = rawMultiCandidate
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }

    const requestedVoucherIdentifiers = [];
    if (rawMultiInput && rawMultiInput.length > 0) {
      requestedVoucherIdentifiers.push(...rawMultiInput);
    } else {
      if (giamGiaDonCode) requestedVoucherIdentifiers.push(giamGiaDonCode);
      if (freeShipCode) requestedVoucherIdentifiers.push(freeShipCode);
      const legacyVoucher = MaVoucher || voucher_code || voucherCode;
      if (legacyVoucher && requestedVoucherIdentifiers.length === 0) {
        requestedVoucherIdentifiers.push(legacyVoucher);
      }
    }

    if (requestedVoucherIdentifiers.length > 0) {
      const voucherEval = await evaluateMultiVouchers(
        connection,
        requestedVoucherIdentifiers,
        orderSubtotal,
        phiShip,
        { forUpdate: true }
      );

      if (!voucherEval.valid) {
        await connection.rollback();
        connection.release();
        return res.status(voucherEval.status || 400).json({
          success: false,
          message: voucherEval.message
        });
      }

      soTienGiamDon = voucherEval.soTienGiamDon;
      soTienGiamShip = voucherEval.soTienGiamShip;
      appliedVouchers = voucherEval.appliedVouchers;

      // Giữ tương thích cột donhang.MaVoucher (ưu tiên mã GiamGiaDon, nếu không có thì lấy mã FreeShip)
      appliedVoucherId =
        voucherEval.giamGiaDonVoucher?.MaVoucher ||
        voucherEval.freeShipVoucher?.MaVoucher ||
        null;

      // Trừ SoLuong nguyên tử cho từng voucher hợp lệ
      for (const v of appliedVouchers) {
        const [deductResult] = await connection.query(
          `UPDATE voucher SET SoLuong = SoLuong - 1 WHERE MaVoucher = ? AND SoLuong > 0`,
          [v.MaVoucher]
        );
        if (!deductResult || deductResult.affectedRows === 0) {
          await connection.rollback();
          connection.release();
          return res.status(400).json({
            success: false,
            message: `Mã voucher "${v.Code}" vừa hết lượt sử dụng, vui lòng thử lại`
          });
        }
      }
    }

    const voucherDiscount = soTienGiamDon + soTienGiamShip;

    // 4. Tính tổng tiền đơn hàng lưu vào DB: TongTien = orderSubtotal + phiShip - (soTienGiamDon + soTienGiamShip)
    const tongTien = Math.max(0, orderSubtotal + phiShip - voucherDiscount);

    // Lấy chuỗi phương thức thanh toán từ request body, chuyển thành chữ hoa và map sang ID chuẩn số integer
    const rawMethod = String(
      phuongThucThanhToan ||
      paymentMethod ||
      req.body.phuongThucThanhToan ||
      req.body.paymentMethod ||
      phuong_thuc_thanh_toan ||
      payment_method ||
      MaPhuongThucThanhToan ||
      ''
    ).toUpperCase().trim();

    // Map sang ID chuẩn: COD: 1, VNPAY: 2, ZALOPAY: 3. Fallback mặc định 1 (COD) nếu không khớp
    const maPhuongThucId = Number(
      METHOD_MAP[rawMethod] ||
      (rawMethod === 'ZALO' || rawMethod === '4' ? 3 : (rawMethod === 'VN PAY' || rawMethod === '2' ? 2 : 1))
    );

    let paymentMethodCode = 'COD';
    if (maPhuongThucId === 2) {
      paymentMethodCode = 'VNPAY';
    } else if (maPhuongThucId === 3) {
      paymentMethodCode = 'ZALOPAY';
    } else {
      paymentMethodCode = 'COD';
    }

    const isOnlinePayment = paymentMethodCode === 'VNPAY' || paymentMethodCode === 'ZALOPAY';

    // Chuẩn hóa trạng thái khởi tạo:
    // - Thanh toán Online (ZaloPay / VNPay): 'ChoThanhToan' (chỉ chuyển 'ChoXacNhan' khi callback/IPN xác thực thành công)
    // - Thanh toán COD: 'ChoXacNhan'
    const initialOrderStatus = isOnlinePayment
      ? ORDER_STATUS.CHO_THANH_TOAN
      : ORDER_STATUS.CHO_XAC_NHAN;

    // 5. Tạo đơn hàng trong bảng `donhang` với TrangThaiDonHang tương ứng ('ChoThanhToan' cho Online, 'ChoXacNhan' cho COD)
    // Lưu giá trị shippingFee vào cột `PhiShip` trong bảng `donhang`
    const [donHangResult] = await connection.query(
      `INSERT INTO donhang 
        (MaNguoiDung, NgayMuaHang, TrangThaiDonHang, MaVoucher, DiaChiGiaoHang, GhiChu, SoDienThoai, TenNguoiNhan, TongTien, PhiShip, SoTienGiam)
       VALUES (?, NOW(), ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        MaNguoiDung,
        initialOrderStatus,
        appliedVoucherId,
        finalDiaChiGiaoHang,
        finalGhiChu,
        finalSoDienThoai,
        finalTenNguoiNhan,
        tongTien,
        phiShip,
        voucherDiscount
      ]
    );

    const maDonHang = donHangResult.insertId;

    // 6. Thêm bản ghi vào `chitietdonhang` (bao gồm DungLuong và MauSac được copy từ giỏ hàng)
    for (const item of orderItemsDetails) {
      await connection.query(
        `INSERT INTO chitietdonhang (MaDonHang, MaSanPham, MaBienThe, SoLuong, DonGia, DungLuong, MauSac) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [maDonHang, item.MaSanPham, item.MaBienThe, item.SoLuong, item.DonGia, item.DungLuong, item.MauSac]
      );
    }

    // 7. Thêm bản ghi giao dịch trong bảng `thanhtoan` (COD = 1 thành công, online = 2 chờ thanh toán xác nhận qua callback)
    const initialPaymentStatus = maPhuongThucId === 1 ? 1 : 2;

    const [thanhToanResult] = await connection.query(
      `INSERT INTO thanhtoan (MaDonHang, MaNguoiDung, SoTien, NgayThanhToan, MaTrangThaiThanhToan, MaPhuongThucThanhToan) VALUES (?, ?, ?, NOW(), ?, ?)`,
      [maDonHang, MaNguoiDung, tongTien, initialPaymentStatus, maPhuongThucId]
    );

    const maThanhToan = thanhToanResult.insertId;

    // 8. Tạo bản ghi trong `lichsumuahang`
    await connection.query(
      `INSERT INTO lichsumuahang 
        (MaNguoiDung, MaDonHang, NgayMua, TongTien, TrangThai, MaPhuongThucThanhToan, MaThanhToan)
       VALUES (?, ?, CURDATE(), ?, ?, ?, ?)`,
      [MaNguoiDung, maDonHang, tongTien, initialOrderStatus, maPhuongThucId, maThanhToan]
    );

    // 9. Lưu từng voucher vào bảng `donhang_voucher` và ghi lịch sử `lichsu_dung_voucher`
    if (appliedVouchers.length > 0) {
      for (const v of appliedVouchers) {
        await connection.query(
          `INSERT INTO donhang_voucher (MaDonHang, MaVoucher, SoTienGiam) VALUES (?, ?, ?)`,
          [maDonHang, v.MaVoucher, v.SoTienGiam]
        );
        await connection.query(
          `INSERT INTO lichsu_dung_voucher (MaNguoiDung, MaVoucher, MaDonHang, NgaySuDung) VALUES (?, ?, ?, NOW())`,
          [MaNguoiDung, v.MaVoucher, maDonHang]
        );
      }
    }

    // 10. Trừ TonKho của đúng MaBienThe trong `sanpham_bienthe` và Thêm log vào `lichsutonkho` (LoaiBienDong = 'XuatBan')
    for (const item of orderItemsDetails) {
      // Atomic UPDATE trên biến thể – chỉ trừ khi TonKho còn đủ (chống race condition)
      const newTonKho = await deductVariantStock(connection, item.MaBienThe, item.SoLuong);

      // Nếu null nghĩa là biến thể vừa hết hàng (race condition) -> Rollback ngay
      if (newTonKho === null) {
        await connection.rollback();
        connection.release();
        return res.status(400).json({
          success: false,
          message: `Phiên bản "${item.VariantLabel}" đã hết hàng trong kho`
        });
      }

      // Đồng bộ tổng TonKho / TrangThai của sản phẩm cha theo các biến thể
      await syncParentProductStock(connection, item.MaSanPham);

      // Ghi log biến động kho theo đúng MaBienThe vào `lichsutonkho`
      await connection.query(
        `INSERT INTO lichsutonkho 
          (MaSanPham, MaBienThe, LoaiBienDong, SoLuongThayDoi, TonThucTeSauDoi, MaThamChieu, NgayThucHien, GhiChu)
         VALUES (?, ?, 'XuatBan', ?, ?, ?, NOW(), ?)`,
        [
          item.MaSanPham,
          item.MaBienThe,
          -item.SoLuong,
          newTonKho,
          maDonHang,
          `Xuất bán ${item.VariantLabel}${item.MaSKU ? ` [${item.MaSKU}]` : ''} cho đơn hàng ${formatOrderCode(maDonHang, new Date())}`
        ]
      );
    }

    // 11. Xóa các sản phẩm đã thanh toán khỏi bảng `giohang`
    const specificCartIds = orderItemsDetails
      .map((i) => i.MaGioHang)
      .filter((id) => id !== null && id !== undefined);

    if (specificCartIds.length > 0) {
      await connection.query(
        `DELETE FROM giohang WHERE MaGioHang IN (?) AND MaNguoiDung = ?`,
        [specificCartIds, MaNguoiDung]
      );
    } else {
      // Xóa các sản phẩm đã mua khỏi giỏ hàng của user
      await connection.query(
        `DELETE FROM giohang WHERE MaNguoiDung = ? AND MaSanPham IN (?)`,
        [MaNguoiDung, productIds]
      );
    }

    // Commit Transaction
    await connection.commit();
    connection.release();

    const orderCode = formatOrderCode(maDonHang, new Date());

    // 12. Thông báo cho Admin & Gửi Email hóa đơn theo phương thức thanh toán:
    // - NẾU COD: Bắn thông báo đơn hàng mới cho Admin (VaiTroNhan = 1) và gửi email hóa đơn ngay lập tức.
    // - NẾU ONLINE (VNPAY / ZALOPAY): Đơn đang ở 'ChoThanhToan', CHỈ bắn thông báo Admin & gửi email sau khi callback/IPN thanh toán thành công.
    if (!isOnlinePayment) {
      const totalQty = orderItemsDetails.reduce((sum, i) => sum + Number(i.SoLuong || 0), 0);
      const itemSummary = orderItemsDetails
        .slice(0, 3)
        .map((i) => `${i.VariantLabel} x${i.SoLuong}`)
        .join(', ');
      await pushNotification({
        vaiTroNhan: 1,
        tieuDe: `Đơn hàng mới ${orderCode} chờ xác nhận`,
        noiDung: `Khách hàng ${finalTenNguoiNhan} (${finalSoDienThoai}) vừa đặt ${totalQty} sản phẩm: ${itemSummary}${orderItemsDetails.length > 3 ? ', ...' : ''}. Tổng tiền: ${formatVND(tongTien)} - Thanh toán: ${paymentMethodCode}.`,
        loaiThongBao: 'DonHang',
        lienKet: '/admin/orders'
      });

      sendInvoiceEmail(maDonHang).catch((err) =>
        console.error(`[sendInvoiceEmail] Lỗi gửi email hóa đơn COD cho đơn hàng #${maDonHang}:`, err)
      );
    } else {
      console.log(`[orderController] Đơn hàng #${maDonHang} (${paymentMethodCode}): Khởi tạo ở trạng thái "${initialOrderStatus}", chờ callback thanh toán thành công để chuyển sang "${ORDER_STATUS.CHO_XAC_NHAN}", thông báo Admin và gửi email hóa đơn.`);
    }

    return res.status(201).json({
      success: true,
      message: 'Tạo đơn hàng thành công',
      data: {
        MaDonHang: maDonHang,
        CodeDonHang: orderCode,
        NgayMuaHang: new Date(),
        TrangThaiDonHang: initialOrderStatus,
        TongTien: tongTien,
        PhiShip: phiShip,
        phiShip,
        shippingFee: phiShip,
        shippingMethod: shippingCalc.shipping_method,
        shippingMethodLabel: shippingCalc.shipping_method_label,
        shippingRule: shippingCalc.rule_applied,
        SoTienGiam: voucherDiscount,
        voucherDiscount,
        soTienGiamDon,
        soTienGiamShip,
        SoTienGiamDon: soTienGiamDon,
        SoTienGiamShip: soTienGiamShip,
        appliedVouchers,
        vouchers: appliedVouchers,
        subtotal: orderSubtotal,
        orderSubtotal,
        TenNguoiNhan: finalTenNguoiNhan,
        SoDienThoai: finalSoDienThoai,
        DiaChiGiaoHang: finalDiaChiGiaoHang,
        items: orderItemsDetails.map((i) => ({
          MaSanPham: i.MaSanPham,
          MaBienThe: i.MaBienThe,
          MaSKU: i.MaSKU,
          TenSanPham: i.TenSanPham,
          DungLuong: i.DungLuong,
          MauSac: i.MauSac,
          SoLuong: i.SoLuong,
          DonGia: i.DonGia,
          TongGia: i.TongGia
        }))
      }
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
      connection.release();
    }
    next(error);
  }
};

/**
 * 3. GET /api/v1/orders?tab=...
 * Phân loại theo tab:
 *   ALL        → Toàn bộ 5 trạng thái
 *   PENDING    → "Chờ xác nhận"
 *   PROCESSING → "Đang xử lý"
 *   SHIPPING   → "Đang giao"
 *   DELIVERED  → "Đã giao"
 *   CANCELLED  → "Đã hủy"
 * Trả về danh sách đơn hàng cùng chi tiết sản phẩm (chitietdonhang).
 */
const getUserOrders = async (req, res, next) => {
  try {
    await ensureOrderDeliveryColumns(pool);
    await ensureReturnRefundColumns(pool);
    const { MaNguoiDung } = req.user;
    const rawTab = req.query.tab || 'ALL';
    const tabParam = String(rawTab).toUpperCase().trim();

    let statusFilterList = null;

    if (USER_TAB_STATUS_GROUPS[tabParam]) {
      statusFilterList = USER_TAB_STATUS_GROUPS[tabParam];
    } else if (tabParam !== 'ALL') {
      const normalized = normalizeOrderStatus(rawTab);
      if (normalized && STATUS_DB_GROUPS[normalized]) {
        statusFilterList = STATUS_DB_GROUPS[normalized];
      } else {
        statusFilterList = [String(rawTab).trim()];
      }
    }

    let sql = `
      SELECT 
        d.MaDonHang,
        d.MaNguoiDung,
        d.NgayMuaHang,
        d.TrangThaiDonHang,
        d.MaVoucher,
        d.DiaChiGiaoHang,
        d.GhiChu,
        d.SoDienThoai,
        d.TenNguoiNhan,
        d.TongTien,
        d.PhiShip,
        d.SoTienGiam,
        d.MaShipper,
        d.AnhBangChungGiao,
        d.NgayGiaoThanhCong,
        s.TaiKhoan AS TenShipper,
        s.SoDienThoai AS SoDienThoaiShipper,
        COALESCE(
          (SELECT pt.TenPhuongThucThanhToan FROM thanhtoan tt JOIN phuongthucthanhtoan pt ON tt.MaPhuongThucThanhToan = pt.MaPhuongThucThanhToan WHERE tt.MaDonHang = d.MaDonHang ORDER BY tt.MaThanhToan DESC LIMIT 1),
          (SELECT pt.TenPhuongThucThanhToan FROM lichsumuahang lsm JOIN phuongthucthanhtoan pt ON lsm.MaPhuongThucThanhToan = pt.MaPhuongThucThanhToan WHERE lsm.MaDonHang = d.MaDonHang ORDER BY lsm.MaLichSuMuaHang DESC LIMIT 1),
          'COD'
        ) AS PhuongThucThanhToan,
        (SELECT tt.MaTrangThaiThanhToan FROM thanhtoan tt WHERE tt.MaDonHang = d.MaDonHang ORDER BY tt.MaThanhToan DESC LIMIT 1) AS MaTrangThaiThanhToan
      FROM donhang d
      LEFT JOIN nguoidung s ON d.MaShipper = s.MaNguoiDung
      WHERE d.MaNguoiDung = ?
    `;

    const queryParams = [MaNguoiDung];

    if (statusFilterList && statusFilterList.length > 0) {
      sql += ` AND d.TrangThaiDonHang IN (?)`;
      queryParams.push(statusFilterList);
    }

    sql += ` ORDER BY d.NgayMuaHang DESC, d.MaDonHang DESC`;

    const [orders] = await pool.query(sql, queryParams);

    if (orders.length === 0) {
      return res.status(200).json({
        success: true,
        message: 'Lấy danh sách đơn hàng thành công',
        data: []
      });
    }

    // Lấy chi tiết sản phẩm cho danh sách đơn hàng
    const orderIds = orders.map((o) => o.MaDonHang);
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
         sp.TrangThai AS TrangThaiSanPham,
         sp.TonKho,
         bt.MaSKU,
         bt.TonKho AS TonKhoBienThe,
         bt.TrangThai AS TrangThaiBienThe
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
      const hasVariant = item.MaBienThe !== null && item.MaBienThe !== undefined && item.MaSKU;
      itemsMap.get(item.MaDonHang).push({
        MaChiTietDonHang: item.MaChiTietDonHang,
        MaDonHang: item.MaDonHang,
        MaSanPham: item.MaSanPham,
        MaBienThe: item.MaBienThe || null,
        MaSKU: item.MaSKU || null,
        TenSanPham: item.TenSanPham || null,
        Anh: item.AnhHienThi || null,
        AnhBienThe: item.AnhHienThi || null,
        DungLuong: item.DungLuong || null,
        MauSac: item.MauSac || null,
        SoLuong: Number(item.SoLuong),
        DonGia: Number(item.DonGia),
        TongGia: Number(item.TongGia || item.SoLuong * item.DonGia),
        TrangThaiSanPham: hasVariant ? item.TrangThaiBienThe : (item.TrangThaiSanPham || null),
        TonKho: hasVariant
          ? Number(item.TonKhoBienThe || 0)
          : (item.TonKho !== null && item.TonKho !== undefined ? Number(item.TonKho) : 0)
      });
    });

    const [orderVoucherRows] = await pool.query(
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

    const orderVouchersMap = new Map();
    orderVoucherRows.forEach((v) => {
      if (!orderVouchersMap.has(v.MaDonHang)) {
        orderVouchersMap.set(v.MaDonHang, []);
      }
      orderVouchersMap.get(v.MaDonHang).push({
        MaVoucher: v.MaVoucher,
        Code: v.Code || null,
        NhomVoucher: v.NhomVoucher || (v.LoaiGiam === 'freeship' ? 'FreeShip' : 'GiamGiaDon'),
        LoaiGiam: v.LoaiGiam || null,
        GiaTriGiam: v.GiaTriGiam !== null && v.GiaTriGiam !== undefined ? Number(v.GiaTriGiam) : 0,
        GiamToiDa: v.GiamToiDa !== null && v.GiamToiDa !== undefined ? Number(v.GiamToiDa) : null,
        SoTienGiam: Number(v.SoTienGiam || 0)
      });
    });

    const [refundRows] = await pool.query(
      `SELECT
         MaPhieuDoiTra,
         MaDonHang,
         LoaiYeuCau,
         LyDo,
         AnhQRHoanTien,
         TenNganHang,
         SoTaiKhoan,
         ChuTaiKhoan,
         SoTienHoan,
         AnhBienLaiHoanTien,
         TrangThaiHoanTien,
         MaGiaoDichHoanTien,
         PhuongThucHoanTien,
         GhiChuHoanTien,
         NgayHoanTien,
         NgayTao
       FROM phieudoitra
       WHERE MaDonHang IN (?) AND LoaiYeuCau = 'HuyDonOnline'
       ORDER BY MaPhieuDoiTra DESC`,
      [orderIds]
    );

    const refundMap = new Map();
    refundRows.forEach((rf) => {
      if (!refundMap.has(rf.MaDonHang)) {
        refundMap.set(rf.MaDonHang, {
          MaPhieuDoiTra: rf.MaPhieuDoiTra,
          LoaiYeuCau: rf.LoaiYeuCau,
          LyDo: rf.LyDo,
          AnhQRHoanTien: rf.AnhQRHoanTien || null,
          TenNganHang: rf.TenNganHang || null,
          SoTaiKhoan: rf.SoTaiKhoan || null,
          ChuTaiKhoan: rf.ChuTaiKhoan || null,
          SoTienHoan: rf.SoTienHoan !== null && rf.SoTienHoan !== undefined ? Number(rf.SoTienHoan) : null,
          AnhBienLaiHoanTien: rf.AnhBienLaiHoanTien || null,
          TrangThaiHoanTien: rf.TrangThaiHoanTien,
          TrangThai: rf.TrangThaiHoanTien,
          MaGiaoDichHoanTien: rf.MaGiaoDichHoanTien || null,
          PhuongThucHoanTien: rf.PhuongThucHoanTien || null,
          GhiChuHoanTien: rf.GhiChuHoanTien || null,
          NgayHoanTien: rf.NgayHoanTien || null,
          NgayTao: rf.NgayTao
        });
      }
    });

    const formattedOrders = orders.map((order) => {
      const paymentInfo = resolveOrderPaymentInfo(
        order.PhuongThucThanhToan,
        order.MaTrangThaiThanhToan,
        order.TrangThaiDonHang
      );
      const appliedList = orderVouchersMap.get(order.MaDonHang) || [];
      const soTienGiamDon = appliedList
        .filter((v) => v.NhomVoucher !== 'FreeShip')
        .reduce((sum, v) => sum + v.SoTienGiam, 0);
      const soTienGiamShip = appliedList
        .filter((v) => v.NhomVoucher === 'FreeShip')
        .reduce((sum, v) => sum + v.SoTienGiam, 0);
      const totalVoucherDiscount = soTienGiamDon + soTienGiamShip;
      const finalSoTienGiam = Math.max(Number(order.SoTienGiam || 0), totalVoucherDiscount);

      return {
        MaDonHang: order.MaDonHang,
        CodeDonHang: formatOrderCode(order.MaDonHang, order.NgayMuaHang),
        MaNguoiDung: order.MaNguoiDung,
        NgayMuaHang: order.NgayMuaHang,
        TrangThaiDonHang: order.TrangThaiDonHang,
        MaVoucher: order.MaVoucher,
        DiaChiGiaoHang: order.DiaChiGiaoHang,
        GhiChu: order.GhiChu,
        SoDienThoai: order.SoDienThoai,
        TenNguoiNhan: order.TenNguoiNhan,
        TongTien: Number(order.TongTien),
        PhiShip: Number(order.PhiShip || 0),
        SoTienGiam: finalSoTienGiam,
        SoTienGiamDon: soTienGiamDon,
        SoTienGiamShip: soTienGiamShip,
        vouchers: appliedList,
        appliedVouchers: appliedList,
        PhuongThucThanhToan: paymentInfo.pttt,
        TrangThaiThanhToan: paymentInfo.trangThaiThanhToan,
        isCOD: paymentInfo.isCOD,
        isOnlinePaid: paymentInfo.isOnlinePaid,
        refundRequest: refundMap.get(order.MaDonHang) || null,
        MaShipper: order.MaShipper || null,
        TenShipper: order.TenShipper || null,
        SoDienThoaiShipper: order.SoDienThoaiShipper || null,
        AnhBangChungGiao: order.AnhBangChungGiao || null,
        NgayGiaoThanhCong: order.NgayGiaoThanhCong || null,
        chitietdonhang: itemsMap.get(order.MaDonHang) || []
      };
    });

    return res.status(200).json({
      success: true,
      message: 'Lấy danh sách đơn hàng thành công',
      data: formattedOrders
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 3b. GET /api/v1/orders/:id
 * Lấy chi tiết một đơn hàng của người dùng hiện tại, JOIN donhang_voucher & voucher
 */
const getOrderDetail = async (req, res, next) => {
  try {
    await ensureOrderDeliveryColumns(pool);
    await ensureReturnRefundColumns(pool);
    const { MaNguoiDung } = req.user;
    const rawId = req.params.id || req.params.order_id;
    const orderId = parseInt(rawId, 10);

    if (isNaN(orderId) || orderId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Mã đơn hàng không hợp lệ'
      });
    }

    const [orders] = await pool.query(
      `SELECT 
         d.MaDonHang,
         d.MaNguoiDung,
         d.NgayMuaHang,
         d.TrangThaiDonHang,
         d.MaVoucher,
         d.DiaChiGiaoHang,
         d.GhiChu,
         d.SoDienThoai,
         d.TenNguoiNhan,
         d.TongTien,
         d.PhiShip,
         d.SoTienGiam,
         d.MaShipper,
         d.AnhBangChungGiao,
         d.NgayGiaoThanhCong,
         s.TaiKhoan AS TenShipper,
         s.SoDienThoai AS SoDienThoaiShipper,
         COALESCE(
           (SELECT pt.TenPhuongThucThanhToan FROM thanhtoan tt JOIN phuongthucthanhtoan pt ON tt.MaPhuongThucThanhToan = pt.MaPhuongThucThanhToan WHERE tt.MaDonHang = d.MaDonHang ORDER BY tt.MaThanhToan DESC LIMIT 1),
           (SELECT pt.TenPhuongThucThanhToan FROM lichsumuahang lsm JOIN phuongthucthanhtoan pt ON lsm.MaPhuongThucThanhToan = pt.MaPhuongThucThanhToan WHERE lsm.MaDonHang = d.MaDonHang ORDER BY lsm.MaLichSuMuaHang DESC LIMIT 1),
           'COD'
         ) AS PhuongThucThanhToan,
         (SELECT tt.MaTrangThaiThanhToan FROM thanhtoan tt WHERE tt.MaDonHang = d.MaDonHang ORDER BY tt.MaThanhToan DESC LIMIT 1) AS MaTrangThaiThanhToan
       FROM donhang d
       LEFT JOIN nguoidung s ON d.MaShipper = s.MaNguoiDung
       WHERE d.MaDonHang = ? AND d.MaNguoiDung = ?
       LIMIT 1`,
      [orderId, MaNguoiDung]
    );

    if (orders.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy đơn hàng hoặc bạn không có quyền truy cập'
      });
    }

    const order = orders[0];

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
         sp.TrangThai AS TrangThaiSanPham,
         sp.TonKho,
         bt.MaSKU,
         bt.TonKho AS TonKhoBienThe,
         bt.TrangThai AS TrangThaiBienThe
       FROM chitietdonhang ct
       LEFT JOIN sanpham sp ON ct.MaSanPham = sp.MaSanPham
       LEFT JOIN sanpham_bienthe bt ON ct.MaBienThe = bt.MaBienThe
       WHERE ct.MaDonHang = ?
       ORDER BY ct.MaChiTietDonHang ASC`,
      [orderId]
    );

    const formattedItems = itemRows.map((item) => {
      const hasVariant = item.MaBienThe !== null && item.MaBienThe !== undefined && item.MaSKU;
      return {
        MaChiTietDonHang: item.MaChiTietDonHang,
        MaDonHang: item.MaDonHang,
        MaSanPham: item.MaSanPham,
        MaBienThe: item.MaBienThe || null,
        MaSKU: item.MaSKU || null,
        TenSanPham: item.TenSanPham || null,
        Anh: item.AnhHienThi || null,
        AnhBienThe: item.AnhHienThi || null,
        DungLuong: item.DungLuong || null,
        MauSac: item.MauSac || null,
        SoLuong: Number(item.SoLuong),
        DonGia: Number(item.DonGia),
        TongGia: Number(item.TongGia || item.SoLuong * item.DonGia),
        TrangThaiSanPham: hasVariant ? item.TrangThaiBienThe : (item.TrangThaiSanPham || null),
        TonKho: hasVariant
          ? Number(item.TonKhoBienThe || 0)
          : (item.TonKho !== null && item.TonKho !== undefined ? Number(item.TonKho) : 0)
      };
    });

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
       INNER JOIN voucher v ON dv.MaVoucher = v.MaVoucher
       WHERE dv.MaDonHang = ?`,
      [orderId]
    );

    const appliedList = voucherRows.map((v) => ({
      MaVoucher: v.MaVoucher,
      Code: v.Code || null,
      NhomVoucher: v.NhomVoucher || (v.LoaiGiam === 'freeship' ? 'FreeShip' : 'GiamGiaDon'),
      LoaiGiam: v.LoaiGiam || null,
      GiaTriGiam: v.GiaTriGiam !== null && v.GiaTriGiam !== undefined ? Number(v.GiaTriGiam) : 0,
      GiamToiDa: v.GiamToiDa !== null && v.GiamToiDa !== undefined ? Number(v.GiamToiDa) : null,
      SoTienGiam: Number(v.SoTienGiam || 0)
    }));

    const soTienGiamDon = appliedList
      .filter((v) => v.NhomVoucher !== 'FreeShip')
      .reduce((sum, v) => sum + v.SoTienGiam, 0);
    const soTienGiamShip = appliedList
      .filter((v) => v.NhomVoucher === 'FreeShip')
      .reduce((sum, v) => sum + v.SoTienGiam, 0);
    const finalSoTienGiam = Math.max(Number(order.SoTienGiam || 0), soTienGiamDon + soTienGiamShip);

    const paymentInfo = resolveOrderPaymentInfo(
      order.PhuongThucThanhToan,
      order.MaTrangThaiThanhToan,
      order.TrangThaiDonHang
    );

    const [detailRefundRows] = await pool.query(
      `SELECT
         MaPhieuDoiTra,
         MaDonHang,
         LoaiYeuCau,
         LyDo,
         AnhQRHoanTien,
         TenNganHang,
         SoTaiKhoan,
         ChuTaiKhoan,
         SoTienHoan,
         AnhBienLaiHoanTien,
         TrangThaiHoanTien,
         MaGiaoDichHoanTien,
         PhuongThucHoanTien,
         GhiChuHoanTien,
         NgayHoanTien,
         NgayTao
       FROM phieudoitra
       WHERE MaDonHang = ? AND LoaiYeuCau = 'HuyDonOnline'
       ORDER BY MaPhieuDoiTra DESC
       LIMIT 1`,
      [orderId]
    );
    const rf = detailRefundRows[0];
    const refundRequest = rf
      ? {
          MaPhieuDoiTra: rf.MaPhieuDoiTra,
          LoaiYeuCau: rf.LoaiYeuCau,
          LyDo: rf.LyDo,
          AnhQRHoanTien: rf.AnhQRHoanTien || null,
          TenNganHang: rf.TenNganHang || null,
          SoTaiKhoan: rf.SoTaiKhoan || null,
          ChuTaiKhoan: rf.ChuTaiKhoan || null,
          SoTienHoan: rf.SoTienHoan !== null && rf.SoTienHoan !== undefined ? Number(rf.SoTienHoan) : null,
          AnhBienLaiHoanTien: rf.AnhBienLaiHoanTien || null,
          TrangThaiHoanTien: rf.TrangThaiHoanTien,
          TrangThai: rf.TrangThaiHoanTien,
          MaGiaoDichHoanTien: rf.MaGiaoDichHoanTien || null,
          PhuongThucHoanTien: rf.PhuongThucHoanTien || null,
          GhiChuHoanTien: rf.GhiChuHoanTien || null,
          NgayHoanTien: rf.NgayHoanTien || null,
          NgayTao: rf.NgayTao
        }
      : null;

    return res.status(200).json({
      success: true,
      message: 'Lấy chi tiết đơn hàng thành công',
      data: {
        MaDonHang: order.MaDonHang,
        CodeDonHang: formatOrderCode(order.MaDonHang, order.NgayMuaHang),
        MaNguoiDung: order.MaNguoiDung,
        NgayMuaHang: order.NgayMuaHang,
        TrangThaiDonHang: order.TrangThaiDonHang,
        MaVoucher: order.MaVoucher,
        DiaChiGiaoHang: order.DiaChiGiaoHang,
        GhiChu: order.GhiChu,
        SoDienThoai: order.SoDienThoai,
        TenNguoiNhan: order.TenNguoiNhan,
        TongTien: Number(order.TongTien),
        PhiShip: Number(order.PhiShip || 0),
        SoTienGiam: finalSoTienGiam,
        SoTienGiamDon: soTienGiamDon,
        SoTienGiamShip: soTienGiamShip,
        vouchers: appliedList,
        appliedVouchers: appliedList,
        PhuongThucThanhToan: paymentInfo.pttt,
        TrangThaiThanhToan: paymentInfo.trangThaiThanhToan,
        isCOD: paymentInfo.isCOD,
        isOnlinePaid: paymentInfo.isOnlinePaid,
        refundRequest,
        MaShipper: order.MaShipper || null,
        TenShipper: order.TenShipper || null,
        SoDienThoaiShipper: order.SoDienThoaiShipper || null,
        AnhBangChungGiao: order.AnhBangChungGiao || null,
        NgayGiaoThanhCong: order.NgayGiaoThanhCong || null,
        chitietdonhang: formattedItems,
        items: formattedItems
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 4. POST /api/v1/orders/:order_id/reorder
 * Thêm toàn bộ sản phẩm thuộc đơn hàng cũ vào bảng giohang
 */
const reorder = async (req, res, next) => {
  try {
    const { MaNguoiDung } = req.user;
    const rawOrderId = req.params.order_id || req.params.id;
    const orderId = parseInt(rawOrderId, 10);

    if (isNaN(orderId) || orderId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Mã đơn hàng không hợp lệ'
      });
    }

    // 1. Kiểm tra đơn hàng có tồn tại và thuộc về người dùng không
    const [orderRows] = await pool.query(
      `SELECT MaDonHang FROM donhang WHERE MaDonHang = ? AND MaNguoiDung = ?`,
      [orderId, MaNguoiDung]
    );

    if (orderRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Đơn hàng không tồn tại hoặc bạn không có quyền truy cập'
      });
    }

    // 2. Lấy danh sách sản phẩm từ chitietdonhang kèm biến thể SKU (sanpham_bienthe) và thông tin sanpham
    const [items] = await pool.query(
      `SELECT 
         ct.MaSanPham,
         ct.MaBienThe,
         ct.SoLuong,
         ct.DungLuong,
         ct.MauSac,
         sp.TenSanPham,
         sp.TonKho,
         sp.TrangThai
       FROM chitietdonhang ct
       JOIN sanpham sp ON ct.MaSanPham = sp.MaSanPham
       WHERE ct.MaDonHang = ?`,
      [orderId]
    );

    if (items.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Đơn hàng cũ không chứa sản phẩm nào'
      });
    }

    const addedItems = [];
    const skippedItems = [];
    const variantsByProduct = await loadVariantsByProducts(pool, items.map((i) => i.MaSanPham));

    // 3. Thêm từng sản phẩm vào bảng giohang theo đúng MaBienThe
    for (const item of items) {
      const maSanPham = item.MaSanPham;
      const orderQty = Number(item.SoLuong);

      const { variant } = pickVariant(variantsByProduct.get(Number(maSanPham)) || [], {
        maBienThe: item.MaBienThe,
        dungLuong: item.DungLuong,
        mauSac: item.MauSac
      });

      if (!variant) {
        skippedItems.push({
          MaSanPham: maSanPham,
          TenSanPham: item.TenSanPham,
          reason: 'Phiên bản sản phẩm không còn tồn tại'
        });
        continue;
      }

      const maBienThe = Number(variant.MaBienThe);
      const tonKho = Number(variant.TonKho) || 0;

      // Nếu sản phẩm / biến thể bị ngừng kinh doanh hoặc hết hàng
      if (item.TrangThai === 'NgungBan' || variant.TrangThai === 'NgungBan' || tonKho <= 0) {
        skippedItems.push({
          MaSanPham: maSanPham,
          MaBienThe: maBienThe,
          TenSanPham: item.TenSanPham,
          reason: item.TrangThai === 'NgungBan' || variant.TrangThai === 'NgungBan' ? 'Ngừng kinh doanh' : 'Hết hàng'
        });
        continue;
      }

      // Kiểm tra dòng giỏ hàng đã có chưa (khớp MaBienThe + DungLuong + MauSac)
      let cartCheckSql = 'SELECT MaGioHang, SoLuong FROM giohang WHERE MaNguoiDung = ? AND MaSanPham = ? AND MaBienThe = ?';
      const cartCheckParams = [MaNguoiDung, maSanPham, maBienThe];

      if (item.DungLuong) {
        cartCheckSql += ' AND DungLuong = ?';
        cartCheckParams.push(item.DungLuong);
      } else {
        cartCheckSql += ' AND (DungLuong IS NULL OR DungLuong = "")';
      }

      if (item.MauSac) {
        cartCheckSql += ' AND MauSac = ?';
        cartCheckParams.push(item.MauSac);
      } else {
        cartCheckSql += ' AND (MauSac IS NULL OR MauSac = "")';
      }

      const [cartRows] = await pool.query(cartCheckSql, cartCheckParams);

      if (cartRows.length > 0) {
        const currentQty = Number(cartRows[0].SoLuong);
        let newQty = currentQty + orderQty;
        if (newQty > tonKho) {
          newQty = tonKho;
        }

        await pool.query(
          `UPDATE giohang SET SoLuong = ? WHERE MaGioHang = ?`,
          [newQty, cartRows[0].MaGioHang]
        );

        addedItems.push({
          MaGioHang: cartRows[0].MaGioHang,
          MaSanPham: maSanPham,
          MaBienThe: maBienThe,
          TenSanPham: item.TenSanPham,
          DungLuong: item.DungLuong || null,
          MauSac: item.MauSac || null,
          SoLuong: newQty,
          TonKho: tonKho
        });
      } else {
        const qtyToAdd = Math.min(orderQty, tonKho);
        if (qtyToAdd > 0) {
          const [insertResult] = await pool.query(
            `INSERT INTO giohang (MaNguoiDung, MaSanPham, MaBienThe, SoLuong, DungLuong, MauSac) VALUES (?, ?, ?, ?, ?, ?)`,
            [MaNguoiDung, maSanPham, maBienThe, qtyToAdd, item.DungLuong || variant.DungLuong || null, item.MauSac || variant.MauSac || null]
          );

          addedItems.push({
            MaGioHang: insertResult.insertId,
            MaSanPham: maSanPham,
            MaBienThe: maBienThe,
            TenSanPham: item.TenSanPham,
            DungLuong: item.DungLuong || null,
            MauSac: item.MauSac || null,
            SoLuong: qtyToAdd,
            TonKho: tonKho
          });
        }
      }
    }

    if (addedItems.length === 0 && skippedItems.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Tất cả sản phẩm thuộc đơn hàng cũ đã hết hàng hoặc ngừng kinh doanh',
        data: { skippedItems }
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Thêm toàn bộ sản phẩm thuộc đơn hàng cũ vào giỏ hàng thành công',
      data: {
        order_id: orderId,
        addedItems,
        skippedItems
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * 5. POST /api/v1/orders/:id/cancel
 * Khách hàng hủy đơn hàng — CHỈ cho phép khi đơn ở trạng thái 'ChoXacNhan':
 * - Trạng thái 'ChoThanhToan': CHẶN hủy thủ công (tôn trọng cơ chế cron job tự động hủy sau 30 phút).
 * - Từ 'DaXacNhan' trở đi ('DaXacNhan', 'DangDongGoi', 'ChoGiaoHang', 'DangGiao', 'DaGiao', ...): CHẶN hoàn toàn.
 * - Phân luồng khi hủy ở 'ChoXacNhan':
 *   + Trường hợp 1 — Đơn COD hoặc chưa thanh toán Online:
 *       Hủy đơn ('DaHuy'), hoàn tồn kho biến thể (`sanpham_bienthe.TonKho`), hoàn voucher, KHÔNG tạo yêu cầu hoàn tiền.
 *   + Trường hợp 2 — Đơn VNPay/ZaloPay ĐÃ THANH TOÁN (`TrangThaiThanhToan === 'DaThanhToan'`):
 *       Bắt buộc có lý do hủy + thông tin nhận tiền hoàn (Tên ngân hàng + Số tài khoản + Chủ tài khoản HOẶC Ảnh mã VietQR).
 *       Chuyển đơn sang 'DaHuy', hoàn tồn kho biến thể + voucher, ĐỒNG THỜI tự động tạo yêu cầu hoàn tiền
 *       (`LoaiYeuCau = 'HuyDonOnline'`, `TrangThaiHoanTien = 'ChoDuyetHoanTien'`) với số tiền bằng tổng tiền đã thanh toán,
 *       và gửi thông báo ngay cho Admin.
 */
const cancelOrder = async (req, res, next) => {
  let connection;

  try {
    const { MaNguoiDung } = req.user;
    const { id, order_id } = req.params;
    const orderId = Number(id || order_id);

    if (!orderId || isNaN(orderId)) {
      return res.status(400).json({
        success: false,
        message: 'Mã đơn hàng không hợp lệ'
      });
    }

    // Đảm bảo cấu trúc bảng phieudoitra sẵn sàng trước khi mở Transaction
    const hasVariantCol = await ensureReturnVariantColumn(pool);
    await ensureReturnRefundColumns(pool);

    connection = await pool.getConnection();
    await connection.beginTransaction();

    // 1. Kiểm tra đơn hàng tồn tại, thuộc về khách hàng, kèm phương thức & trạng thái thanh toán
    const [orders] = await connection.query(
      `SELECT
         d.MaDonHang,
         d.MaNguoiDung,
         d.NgayMuaHang,
         d.TrangThaiDonHang,
         d.MaVoucher,
         d.TongTien,
         d.TenNguoiNhan,
         d.SoDienThoai,
         COALESCE(
           (SELECT pt.TenPhuongThucThanhToan FROM thanhtoan tt JOIN phuongthucthanhtoan pt ON tt.MaPhuongThucThanhToan = pt.MaPhuongThucThanhToan WHERE tt.MaDonHang = d.MaDonHang ORDER BY tt.MaThanhToan DESC LIMIT 1),
           (SELECT pt.TenPhuongThucThanhToan FROM lichsumuahang lsm JOIN phuongthucthanhtoan pt ON lsm.MaPhuongThucThanhToan = pt.MaPhuongThucThanhToan WHERE lsm.MaDonHang = d.MaDonHang ORDER BY lsm.MaLichSuMuaHang DESC LIMIT 1),
           'COD'
         ) AS PhuongThucThanhToan,
         (SELECT tt.MaTrangThaiThanhToan FROM thanhtoan tt WHERE tt.MaDonHang = d.MaDonHang ORDER BY tt.MaThanhToan DESC LIMIT 1) AS MaTrangThaiThanhToan
       FROM donhang d
       WHERE d.MaDonHang = ? AND d.MaNguoiDung = ?
       FOR UPDATE`,
      [orderId, MaNguoiDung]
    );

    if (orders.length === 0) {
      await connection.rollback();
      connection.release();
      connection = null;
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy đơn hàng hoặc bạn không có quyền hủy đơn hàng này'
      });
    }

    const order = orders[0];
    const normalizedStatus = normalizeOrderStatus(order.TrangThaiDonHang);

    // 2. Phân quyền chặt theo trạng thái: CHỈ trạng thái 'ChoXacNhan' được phép hủy
    if (normalizedStatus === ORDER_STATUS.CHO_THANH_TOAN) {
      await connection.rollback();
      connection.release();
      connection = null;
      return res.status(400).json({
        success: false,
        message:
          'Đơn hàng đang ở trạng thái Chờ thanh toán không thể hủy thủ công. Hệ thống sẽ tự động hủy sau 30 phút nếu chưa thanh toán, hoặc bạn có thể bấm "Thanh toán ngay".'
      });
    }

    const isCancellable =
      CANCELLABLE_RAW_STATUSES.includes(order.TrangThaiDonHang) ||
      normalizedStatus === ORDER_STATUS.CHO_XAC_NHAN;

    if (!isCancellable) {
      await connection.rollback();
      connection.release();
      connection = null;
      return res.status(400).json({
        success: false,
        message: `Chỉ có thể hủy đơn hàng khi đang ở trạng thái Chờ xác nhận (${ORDER_STATUS.CHO_XAC_NHAN}). Đơn hàng từ Đã xác nhận trở đi không thể hủy (hiện tại: "${order.TrangThaiDonHang}").`
      });
    }

    // 3. Phân luồng COD / chưa thanh toán vs Online (VNPay / ZaloPay) đã thanh toán
    const paymentInfo = resolveOrderPaymentInfo(
      order.PhuongThucThanhToan,
      order.MaTrangThaiThanhToan,
      order.TrangThaiDonHang
    );

    const body = req.body || {};
    const lyDo = String(body.lyDo ?? body.LyDo ?? body.reason ?? '').trim();
    const tenNganHang = String(body.tenNganHang ?? body.TenNganHang ?? body.bankName ?? '').trim();
    const soTaiKhoan = String(
      body.soTaiKhoan ?? body.SoTaiKhoan ?? body.bankAccount ?? body.accountNumber ?? ''
    ).trim();
    const chuTaiKhoan = String(
      body.chuTaiKhoan ?? body.ChuTaiKhoan ?? body.accountHolder ?? ''
    ).trim();
    const rawQrUrl = String(body.anhQRHoanTien ?? body.AnhQRHoanTien ?? '').trim();
    const qrFile = req.file || null;

    if (paymentInfo.isOnlinePaid) {
      if (!lyDo || lyDo.length < 3) {
        await connection.rollback();
        connection.release();
        connection = null;
        return res.status(400).json({
          success: false,
          message: 'Vui lòng nhập lý do hủy đơn hàng (tối thiểu 3 ký tự)'
        });
      }

      const hasFullBankInfo = Boolean(tenNganHang && soTaiKhoan && chuTaiKhoan);
      const hasAnyBankInfo = Boolean(tenNganHang || soTaiKhoan || chuTaiKhoan);
      const hasQr = Boolean(qrFile || rawQrUrl);

      if (!hasFullBankInfo && !hasQr) {
        await connection.rollback();
        connection.release();
        connection = null;
        return res.status(400).json({
          success: false,
          message: hasAnyBankInfo
            ? 'Vui lòng nhập đầy đủ cả Tên ngân hàng, Số tài khoản và Chủ tài khoản (hoặc tải lên ảnh mã VietQR) để nhận tiền hoàn'
            : 'Đơn hàng thanh toán Online đã trả tiền cần cung cấp Thông tin ngân hàng (Tên ngân hàng, Số tài khoản, Chủ tài khoản) hoặc tải lên ảnh mã VietQR nhận hoàn tiền'
        });
      }
    }

    // Upload ảnh mã VietQR lên Cloudinary (nếu khách có tải file lên) sau khi validate hợp lệ
    let anhQRHoanTien = rawQrUrl || null;
    if (paymentInfo.isOnlinePaid && qrFile) {
      const uploadResult = await uploadBufferToCloudinary(qrFile.buffer, 'refunds_qr');
      anhQRHoanTien = uploadResult?.secure_url || null;
    }

    // 4. Cập nhật TrangThaiDonHang thành 'DaHuy' (và đồng bộ lichsumuahang)
    await connection.query(
      `UPDATE donhang SET TrangThaiDonHang = ? WHERE MaDonHang = ?`,
      [ORDER_STATUS.DA_HUY, orderId]
    );

    await connection.query(
      `UPDATE lichsumuahang SET TrangThai = ? WHERE MaDonHang = ?`,
      [ORDER_STATUS.DA_HUY, orderId]
    );

    // 5. Lấy chi tiết các sản phẩm trong đơn hàng để hoàn trả tồn kho biến thể
    const [items] = await connection.query(
      `SELECT MaSanPham, MaBienThe, SoLuong, DungLuong, MauSac FROM chitietdonhang WHERE MaDonHang = ? ORDER BY MaChiTietDonHang ASC`,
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
        ghiChu: `Hoàn tồn do khách hàng hủy đơn hàng #${orderId}`
      });
    }

    // 6. Khôi phục số lượng cho toàn bộ voucher đã áp dụng trong `donhang_voucher` (hoặc fallback `donhang.MaVoucher`)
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

    // 7. TRƯỜNG HỢP 2: Nếu là đơn VNPay/ZaloPay ĐÃ THANH TOÁN -> Tạo yêu cầu hoàn tiền hủy đơn Online
    let createdRefund = null;
    const refundAmount = Number(order.TongTien) || 0;
    const refundChannelLabel = `Hoàn tiền hủy đơn Online (${paymentInfo.gatewayLabel})`;

    if (paymentInfo.isOnlinePaid) {
      const firstItem = items[0] || null;
      let refProductId = firstItem?.MaSanPham || null;
      let refVariantId = firstItem?.MaBienThe || null;

      if (!refProductId) {
        const [[fallbackProd]] = await connection.query(
          `SELECT MaSanPham FROM sanpham ORDER BY MaSanPham ASC LIMIT 1`
        );
        refProductId = fallbackProd?.MaSanPham || 1;
      }

      const cancelRefundNote = `Đơn hàng thanh toán ${paymentInfo.gatewayLabel} bị khách hủy ở trạng thái Chờ xác nhận (chưa xuất kho).`;

      const [refundInsert] = hasVariantCol
        ? await connection.query(
            `INSERT INTO phieudoitra
               (MaDonHang, MaSanPham, MaBienThe, MaNguoiDung_User, LoaiYeuCau, LyDo,
                AnhQRHoanTien, TenNganHang, SoTaiKhoan, ChuTaiKhoan, SoTienHoan,
                KetQuaKiemDinh, GhiChuKho, TrangThaiHoanTien, PhuongThucHoanTien)
             VALUES (?, ?, ?, ?, 'HuyDonOnline', ?, ?, ?, ?, ?, ?, 'Dat', ?, 'ChoDuyetHoanTien', ?)`,
            [
              orderId,
              refProductId,
              refVariantId,
              MaNguoiDung,
              lyDo,
              anhQRHoanTien,
              tenNganHang || null,
              soTaiKhoan || null,
              chuTaiKhoan || null,
              refundAmount,
              cancelRefundNote,
              refundChannelLabel
            ]
          )
        : await connection.query(
            `INSERT INTO phieudoitra
               (MaDonHang, MaSanPham, MaNguoiDung_User, LoaiYeuCau, LyDo,
                AnhQRHoanTien, TenNganHang, SoTaiKhoan, ChuTaiKhoan, SoTienHoan,
                KetQuaKiemDinh, GhiChuKho, TrangThaiHoanTien, PhuongThucHoanTien)
             VALUES (?, ?, ?, 'HuyDonOnline', ?, ?, ?, ?, ?, ?, 'Dat', ?, 'ChoDuyetHoanTien', ?)`,
            [
              orderId,
              refProductId,
              MaNguoiDung,
              lyDo,
              anhQRHoanTien,
              tenNganHang || null,
              soTaiKhoan || null,
              chuTaiKhoan || null,
              refundAmount,
              cancelRefundNote,
              refundChannelLabel
            ]
          );

      createdRefund = {
        MaPhieuDoiTra: refundInsert.insertId,
        MaDonHang: orderId,
        LoaiYeuCau: 'HuyDonOnline',
        TrangThai: 'ChoDuyetHoanTien',
        TrangThaiHoanTien: 'ChoDuyetHoanTien',
        SoTienHoan: refundAmount,
        PhuongThucThanhToan: paymentInfo.gatewayLabel,
        PhuongThucHoanTien: refundChannelLabel,
        TenNganHang: tenNganHang || null,
        SoTaiKhoan: soTaiKhoan || null,
        ChuTaiKhoan: chuTaiKhoan || null,
        AnhQRHoanTien: anhQRHoanTien || null,
        LyDo: lyDo
      };
    }

    await connection.commit();
    connection.release();
    connection = null;

    // Gửi thông báo ngay cho Admin khi có yêu cầu hoàn tiền hủy đơn Online
    if (createdRefund) {
      const orderCode = formatOrderCode(orderId, order.NgayMuaHang || new Date());
      const bankSummary = tenNganHang && soTaiKhoan
        ? `${tenNganHang} - STK ${soTaiKhoan}${chuTaiKhoan ? ` (${chuTaiKhoan})` : ''}`
        : 'Khách đã đính kèm ảnh mã VietQR';
      await pushNotification({
        vaiTroNhan: 1,
        tieuDe: `Hoàn tiền hủy đơn Online (${paymentInfo.gatewayLabel}) — ${orderCode}`,
        noiDung: `Khách hàng ${order.TenNguoiNhan || 'Khách hàng'} vừa hủy đơn ${orderCode} đã thanh toán qua ${paymentInfo.gatewayLabel}. Số tiền cần hoàn: ${formatVND(refundAmount)}. Tài khoản nhận: ${bankSummary}. Lý do: ${lyDo.length > 120 ? `${lyDo.slice(0, 120)}...` : lyDo}`,
        loaiThongBao: 'DoiTra',
        lienKet: '/admin/returns'
      });
    }

    return res.status(200).json({
      success: true,
      message: createdRefund
        ? 'Đã hủy đơn hàng và tạo yêu cầu hoàn tiền thành công. Admin sẽ kiểm tra và chuyển khoản hoàn trả cho bạn trong thời gian sớm nhất.'
        : 'Hủy đơn hàng thành công',
      data: {
        MaDonHang: orderId,
        TrangThaiDonHang: ORDER_STATUS.DA_HUY,
        PhuongThucThanhToan: paymentInfo.pttt,
        TrangThaiThanhToan: paymentInfo.trangThaiThanhToan,
        refundCreated: Boolean(createdRefund),
        refundRequest: createdRefund
      }
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
      connection.release();
    }
    next(error);
  }
};

module.exports = {
  calculateShipping,
  createOrder,
  getUserOrders,
  getOrderDetail,
  reorder,
  handleCancelRefundQrUpload,
  cancelOrder,
  sendInvoiceEmail
};

