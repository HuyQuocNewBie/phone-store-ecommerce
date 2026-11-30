/**
 * Shipping Controller — Biểu phí vận chuyển thực tế theo khu vực & hình thức giao hàng
 *
 * Biểu phí chuẩn (KHÔNG tự động miễn phí ship theo giá trị đơn):
 *   1. Nhận tại cửa hàng (pickup): 0đ
 *   2. Giao tiêu chuẩn (standard):
 *        - Nội thành TP.HCM:      15.000đ
 *        - Ngoại thành TP.HCM:    25.000đ
 *        - Tỉnh/Thành phố khác:   35.000đ
 *   3. Giao hỏa tốc 2H (express - chỉ áp dụng Nội thành TP.HCM): 35.000đ
 */

const SHIPPING_METHODS = {
  PICKUP: 'pickup',
  STANDARD: 'standard',
  EXPRESS: 'express'
};

const SHIPPING_ZONES = {
  STORE_PICKUP: 'store_pickup',
  HCM_INNER: 'hcm_inner',
  HCM_OUTER: 'hcm_outer',
  OTHER_PROVINCE: 'other_province'
};

const SHIPPING_FEES = {
  PICKUP: 0,
  STANDARD_HCM_INNER: 15000,
  STANDARD_HCM_OUTER: 25000,
  STANDARD_OTHER: 35000,
  EXPRESS_HCM_INNER: 35000
};

const STORE_PICKUP_ADDRESS = 'Nhận tại cửa hàng SmartZone (123 Lê Lợi, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh)';

/**
 * Helper chuẩn hóa chuỗi (lowercase + bỏ dấu tiếng Việt để so khớp linh hoạt)
 */
const normalizeText = (value) => {
  if (value === null || value === undefined) return '';
  return String(value)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
};

/**
 * Chuẩn hóa hình thức giao hàng về 1 trong 3 giá trị: 'pickup' | 'standard' | 'express'
 */
const resolveShippingMethod = (rawMethod) => {
  if (!rawMethod) return SHIPPING_METHODS.STANDARD;
  const norm = normalizeText(rawMethod);

  if (
    norm === 'pickup' ||
    norm === 'store_pickup' ||
    norm === 'store' ||
    norm === 'nhan_tai_cua_hang' ||
    norm.includes('nhan tai cua hang') ||
    norm.includes('tai cua hang') ||
    norm.includes('tu den lay') ||
    norm.includes('pickup')
  ) {
    return SHIPPING_METHODS.PICKUP;
  }

  if (
    norm === 'express' ||
    norm === 'express_2h' ||
    norm === 'hoa_toc' ||
    norm === 'hoatoc' ||
    norm === '2h' ||
    norm.includes('hoa toc') ||
    norm.includes('2h') ||
    norm.includes('express')
  ) {
    return SHIPPING_METHODS.EXPRESS;
  }

  return SHIPPING_METHODS.STANDARD;
};

/**
 * Kiểm tra xem tỉnh/thành hoặc chuỗi địa chỉ có thuộc TP.HCM hay không
 */
const isHCMProvince = (provOrAddress) => {
  if (!provOrAddress) return false;
  const norm = normalizeText(provOrAddress);
  if (!norm) return false;

  // Mã tỉnh GHN = 202, mã GSO = 79
  if (norm === '202' || norm === '79') return true;

  const hcmKeywords = [
    'ho chi minh',
    'tp hcm',
    'tp.hcm',
    'tp. hcm',
    'tphcm',
    'sai gon',
    'saigon'
  ];

  if (hcmKeywords.some((kw) => norm.includes(kw))) return true;

  // Khớp từ độc lập "hcm" (tránh trùng substring vô tình)
  return /(^|[\s,.-])hcm($|[\s,.-])/.test(norm);
};

/**
 * Kiểm tra xem quận/huyện hoặc địa chỉ có thuộc 5 huyện Ngoại thành TP.HCM hay không
 * (Bình Chánh, Cần Giờ, Củ Chi, Hóc Môn, Nhà Bè)
 */
const isHCMOuterDistrict = (distOrAddress) => {
  if (!distOrAddress) return false;
  const norm = normalizeText(distOrAddress);
  if (!norm) return false;

  // Mã GHN Ngoại thành HCM: 1460 (Bình Chánh), 1462 (Cần Giờ), 1463 (Củ Chi), 1464 (Hóc Môn), 1465 (Nhà Bè)
  const outerExactCodes = ['1460', '1462', '1463', '1464', '1465'];
  if (outerExactCodes.includes(norm)) return true;

  const outerKeywords = [
    'binh chanh',
    'can gio',
    'cu chi',
    'hoc mon',
    'nha be',
    'ngoai thanh'
  ];

  return outerKeywords.some((kw) => norm.includes(kw));
};

/**
 * Xác định khu vực giao hàng dựa trên province, district hoặc chuỗi địa chỉ đầy đủ
 */
const detectShippingZone = ({ province, district, address } = {}) => {
  const provinceCheck = province || address || '';
  const districtCheck = district || address || '';

  if (!isHCMProvince(provinceCheck)) {
    return SHIPPING_ZONES.OTHER_PROVINCE;
  }

  if (isHCMOuterDistrict(districtCheck)) {
    return SHIPPING_ZONES.HCM_OUTER;
  }

  return SHIPPING_ZONES.HCM_INNER;
};

/**
 * Tính phí vận chuyển thực tế theo khu vực và hình thức giao hàng.
 * Chấp nhận cả dạng object `{ province, district, address, shippingMethod }`
 * lẫn dạng positional legacy `(province, district, shippingMethod)`.
 */
const computeShippingFee = (inputOrProvince, districtArg, methodArg) => {
  let province;
  let district;
  let address;
  let rawMethod;

  if (inputOrProvince && typeof inputOrProvince === 'object') {
    province = inputOrProvince.province ?? inputOrProvince.province_id ?? inputOrProvince.tinh_thanh;
    district = inputOrProvince.district ?? inputOrProvince.district_id ?? inputOrProvince.quan_huyen;
    address = inputOrProvince.address ?? inputOrProvince.DiaChiGiaoHang ?? inputOrProvince.shipping_address;
    rawMethod =
      inputOrProvince.shippingMethod ??
      inputOrProvince.shipping_method ??
      inputOrProvince.hinhThucGiaoHang ??
      inputOrProvince.hinh_thuc_giao_hang;
  } else {
    province = inputOrProvince;
    district = districtArg;
    rawMethod = methodArg;
  }

  const requestedMethod = resolveShippingMethod(rawMethod);

  // 1. Nhận tại cửa hàng -> luôn 0đ
  if (requestedMethod === SHIPPING_METHODS.PICKUP) {
    return {
      shipping_fee: SHIPPING_FEES.PICKUP,
      phiShip: SHIPPING_FEES.PICKUP,
      is_freeship: true,
      shipping_method: SHIPPING_METHODS.PICKUP,
      shipping_method_label: 'Nhận tại cửa hàng',
      zone: SHIPPING_ZONES.STORE_PICKUP,
      zone_label: 'Tại cửa hàng SmartZone',
      express_available: false,
      rule_applied: 'Nhận tại cửa hàng (0đ)'
    };
  }

  const zone = detectShippingZone({ province, district, address });
  const expressAvailable = zone === SHIPPING_ZONES.HCM_INNER;

  // 2. Giao hỏa tốc 2H (chỉ áp dụng Nội thành TP.HCM -> 35.000đ)
  if (requestedMethod === SHIPPING_METHODS.EXPRESS) {
    if (expressAvailable) {
      return {
        shipping_fee: SHIPPING_FEES.EXPRESS_HCM_INNER,
        phiShip: SHIPPING_FEES.EXPRESS_HCM_INNER,
        is_freeship: false,
        shipping_method: SHIPPING_METHODS.EXPRESS,
        shipping_method_label: 'Giao hỏa tốc 2H',
        zone: SHIPPING_ZONES.HCM_INNER,
        zone_label: 'Nội thành TP.HCM',
        express_available: true,
        rule_applied: 'Giao hỏa tốc 2H - Nội thành TP.HCM (35.000đ)'
      };
    }

    // Nếu địa chỉ ngoài Nội thành TP.HCM, tự động chuyển về Giao tiêu chuẩn theo đúng khu vực
    const fallbackFee =
      zone === SHIPPING_ZONES.HCM_OUTER
        ? SHIPPING_FEES.STANDARD_HCM_OUTER
        : SHIPPING_FEES.STANDARD_OTHER;
    const zoneLabel =
      zone === SHIPPING_ZONES.HCM_OUTER ? 'Ngoại thành TP.HCM' : 'Tỉnh/Thành phố khác';

    return {
      shipping_fee: fallbackFee,
      phiShip: fallbackFee,
      is_freeship: false,
      shipping_method: SHIPPING_METHODS.STANDARD,
      shipping_method_label: 'Giao hàng tiêu chuẩn',
      zone,
      zone_label: zoneLabel,
      express_available: false,
      rule_applied: `Giao hỏa tốc 2H chỉ áp dụng Nội thành TP.HCM — áp dụng Giao tiêu chuẩn ${zoneLabel} (${fallbackFee.toLocaleString('vi-VN')}đ)`
    };
  }

  // 3. Giao tiêu chuẩn theo khu vực
  if (zone === SHIPPING_ZONES.HCM_INNER) {
    return {
      shipping_fee: SHIPPING_FEES.STANDARD_HCM_INNER,
      phiShip: SHIPPING_FEES.STANDARD_HCM_INNER,
      is_freeship: false,
      shipping_method: SHIPPING_METHODS.STANDARD,
      shipping_method_label: 'Giao hàng tiêu chuẩn',
      zone: SHIPPING_ZONES.HCM_INNER,
      zone_label: 'Nội thành TP.HCM',
      express_available: true,
      rule_applied: 'Giao tiêu chuẩn - Nội thành TP.HCM (15.000đ)'
    };
  }

  if (zone === SHIPPING_ZONES.HCM_OUTER) {
    return {
      shipping_fee: SHIPPING_FEES.STANDARD_HCM_OUTER,
      phiShip: SHIPPING_FEES.STANDARD_HCM_OUTER,
      is_freeship: false,
      shipping_method: SHIPPING_METHODS.STANDARD,
      shipping_method_label: 'Giao hàng tiêu chuẩn',
      zone: SHIPPING_ZONES.HCM_OUTER,
      zone_label: 'Ngoại thành TP.HCM',
      express_available: false,
      rule_applied: 'Giao tiêu chuẩn - Ngoại thành TP.HCM (25.000đ)'
    };
  }

  return {
    shipping_fee: SHIPPING_FEES.STANDARD_OTHER,
    phiShip: SHIPPING_FEES.STANDARD_OTHER,
    is_freeship: false,
    shipping_method: SHIPPING_METHODS.STANDARD,
    shipping_method_label: 'Giao hàng tiêu chuẩn',
    zone: SHIPPING_ZONES.OTHER_PROVINCE,
    zone_label: 'Tỉnh/Thành phố khác',
    express_available: false,
    rule_applied: 'Giao tiêu chuẩn - Tỉnh/Thành phố khác (35.000đ)'
  };
};

/**
 * POST /api/v1/shipping/calculate (và /api/v1/orders/shipping/calculate)
 * Nhận: province_id/province, district_id/district, address/DiaChiGiaoHang, shipping_method/shippingMethod
 */
const calculateShipping = async (req, res, next) => {
  try {
    const province = req.body.province_id ?? req.body.province ?? req.body.tinh_thanh ?? null;
    const district = req.body.district_id ?? req.body.district ?? req.body.quan_huyen ?? null;
    const address =
      req.body.address ??
      req.body.DiaChiGiaoHang ??
      req.body.shipping_address ??
      null;
    const rawShippingMethod =
      req.body.shippingMethod ??
      req.body.shipping_method ??
      req.body.hinhThucGiaoHang ??
      req.body.hinh_thuc_giao_hang ??
      SHIPPING_METHODS.STANDARD;

    const rawSubtotal = req.body.order_subtotal ?? req.body.subtotal ?? req.body.tong_tien_hang ?? 0;
    const subtotal = Number(rawSubtotal);

    if (isNaN(subtotal) || subtotal < 0) {
      return res.status(400).json({
        success: false,
        message: 'Giá trị order_subtotal không hợp lệ'
      });
    }

    const feeResult = computeShippingFee({
      province,
      district,
      address,
      shippingMethod: rawShippingMethod
    });

    return res.status(200).json({
      success: true,
      message: 'Tính phí vận chuyển thành công',
      data: {
        province_id: province,
        district_id: district,
        address,
        order_subtotal: subtotal,
        ...feeResult
      }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  SHIPPING_METHODS,
  SHIPPING_ZONES,
  SHIPPING_FEES,
  STORE_PICKUP_ADDRESS,
  normalizeText,
  resolveShippingMethod,
  isHCMProvince,
  isHCMOuterDistrict,
  detectShippingZone,
  computeShippingFee,
  calculateShipping
};
