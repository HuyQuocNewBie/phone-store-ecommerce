/**
 * Chuẩn hóa mã trạng thái đơn hàng & kiểm tra luồng chuyển trạng thái:
 *   0. 'ChoThanhToan' (Đơn thanh toán Online ZaloPay/VNPay chưa hoàn tất thanh toán)
 *   1. 'ChoXacNhan'   (Khách đặt COD hoặc đã thanh toán Online thành công - Bước 1)
 *   2. 'DaXacNhan'    (Admin xác nhận -> Tab "Chờ đóng gói" của Kho - Bước 2)
 *   3. 'DangDongGoi'  (Kho xác nhận đóng gói -> Tab "Sẵn sàng giao" của Kho - Bước 3)
 *   4. 'ChoGiaoHang'  (Kho hoàn tất đóng gói -> Chuyển sang hàng chờ Shipper - Bước 4)
 *   5. 'DangGiao'     (Shipper nhận đơn đi giao - Bước 5)
 *   6. 'DaGiao'       (Shipper xác nhận giao hàng thành công - Bước 6)
 *   *. 'GiaoThatBai'  (Shipper báo giao thất bại / khách từ chối nhận -> hoàn hàng về kho)
 */

const ORDER_STATUS = {
  CHO_THANH_TOAN: 'ChoThanhToan',
  CHO_XAC_NHAN: 'ChoXacNhan',
  DA_XAC_NHAN: 'DaXacNhan',
  DANG_DONG_GOI: 'DangDongGoi',
  CHO_GIAO_HANG: 'ChoGiaoHang',
  DANG_GIAO: 'DangGiao',
  DA_GIAO: 'DaGiao',
  GIAO_THAT_BAI: 'GiaoThatBai',
  DA_HUY: 'DaHuy',
  YEU_CAU_DOI_TRA: 'YeuCauDoiTra',
  DA_HOAN_TIEN: 'DaHoanTien',
};

const STANDARD_ORDER_FLOW = [
  ORDER_STATUS.CHO_XAC_NHAN,
  ORDER_STATUS.DA_XAC_NHAN,
  ORDER_STATUS.DANG_DONG_GOI,
  ORDER_STATUS.CHO_GIAO_HANG,
  ORDER_STATUS.DANG_GIAO,
  ORDER_STATUS.DA_GIAO,
];

const CANCELLABLE_RAW_STATUSES = [
  ORDER_STATUS.CHO_XAC_NHAN,
  'Chờ xác nhận',
  'ChoDuyet',
];

const ORDER_STATUS_LABELS = {
  [ORDER_STATUS.CHO_THANH_TOAN]: 'Chờ thanh toán',
  [ORDER_STATUS.CHO_XAC_NHAN]: 'Chờ xác nhận',
  [ORDER_STATUS.DA_XAC_NHAN]: 'Đã xác nhận',
  [ORDER_STATUS.DANG_DONG_GOI]: 'Đang đóng gói',
  [ORDER_STATUS.CHO_GIAO_HANG]: 'Chờ giao hàng',
  [ORDER_STATUS.DANG_GIAO]: 'Đang giao hàng',
  [ORDER_STATUS.DA_GIAO]: 'Đã giao',
  [ORDER_STATUS.GIAO_THAT_BAI]: 'Giao thất bại',
  [ORDER_STATUS.DA_HUY]: 'Đã hủy',
  [ORDER_STATUS.YEU_CAU_DOI_TRA]: 'Yêu cầu đổi trả',
  [ORDER_STATUS.DA_HOAN_TIEN]: 'Đã hoàn tiền',
};

const ALIAS_MAP = {
  chothanhtoan: ORDER_STATUS.CHO_THANH_TOAN,
  'chờ thanh toán': ORDER_STATUS.CHO_THANH_TOAN,
  'cho thanh toan': ORDER_STATUS.CHO_THANH_TOAN,

  choxacnhan: ORDER_STATUS.CHO_XAC_NHAN,
  'chờ xác nhận': ORDER_STATUS.CHO_XAC_NHAN,
  'cho xac nhan': ORDER_STATUS.CHO_XAC_NHAN,
  choduyet: ORDER_STATUS.CHO_XAC_NHAN,

  daxacnhan: ORDER_STATUS.DA_XAC_NHAN,
  'đã xác nhận': ORDER_STATUS.DA_XAC_NHAN,
  'da xac nhan': ORDER_STATUS.DA_XAC_NHAN,
  'đang xử lý': ORDER_STATUS.DA_XAC_NHAN,
  dangxuly: ORDER_STATUS.DA_XAC_NHAN,

  dangdonggoi: ORDER_STATUS.DANG_DONG_GOI,
  'đang đóng gói': ORDER_STATUS.DANG_DONG_GOI,
  'dang dong goi': ORDER_STATUS.DANG_DONG_GOI,

  chogiaohang: ORDER_STATUS.CHO_GIAO_HANG,
  'chờ giao hàng': ORDER_STATUS.CHO_GIAO_HANG,
  'cho giao hang': ORDER_STATUS.CHO_GIAO_HANG,
  'chờ shipper nhận': ORDER_STATUS.CHO_GIAO_HANG,
  'chờ shipper': ORDER_STATUS.CHO_GIAO_HANG,
  'cho shipper': ORDER_STATUS.CHO_GIAO_HANG,

  danggiao: ORDER_STATUS.DANG_GIAO,
  'đang giao': ORDER_STATUS.DANG_GIAO,
  'đang giao hàng': ORDER_STATUS.DANG_GIAO,
  'dang giao': ORDER_STATUS.DANG_GIAO,

  dagiao: ORDER_STATUS.DA_GIAO,
  'đã giao': ORDER_STATUS.DA_GIAO,
  'da giao': ORDER_STATUS.DA_GIAO,
  'đã hoàn thành': ORDER_STATUS.DA_GIAO,
  hoantat: ORDER_STATUS.DA_GIAO,

  giaothatbai: ORDER_STATUS.GIAO_THAT_BAI,
  'giao thất bại': ORDER_STATUS.GIAO_THAT_BAI,
  'giao that bai': ORDER_STATUS.GIAO_THAT_BAI,
  'hoàn hàng': ORDER_STATUS.GIAO_THAT_BAI,
  'hoan hang': ORDER_STATUS.GIAO_THAT_BAI,

  dahuy: ORDER_STATUS.DA_HUY,
  'đã hủy': ORDER_STATUS.DA_HUY,
  'da huy': ORDER_STATUS.DA_HUY,

  yeucaudoitra: ORDER_STATUS.YEU_CAU_DOI_TRA,
  'yêu cầu đổi trả': ORDER_STATUS.YEU_CAU_DOI_TRA,

  dahoantien: ORDER_STATUS.DA_HOAN_TIEN,
  'đã hoàn tiền': ORDER_STATUS.DA_HOAN_TIEN,
};

// Nhóm giá trị lưu trong DB (mã chuẩn + chuỗi cũ) để truy vấn WHERE ... IN (?) tương thích ngược
const STATUS_DB_GROUPS = {
  [ORDER_STATUS.CHO_THANH_TOAN]: [ORDER_STATUS.CHO_THANH_TOAN, 'Chờ thanh toán'],
  [ORDER_STATUS.CHO_XAC_NHAN]: [ORDER_STATUS.CHO_XAC_NHAN, 'Chờ xác nhận', 'ChoDuyet'],
  [ORDER_STATUS.DA_XAC_NHAN]: [ORDER_STATUS.DA_XAC_NHAN, 'Đã xác nhận', 'Đang xử lý', 'DangXuLy'],
  [ORDER_STATUS.DANG_DONG_GOI]: [ORDER_STATUS.DANG_DONG_GOI, 'Đang đóng gói'],
  [ORDER_STATUS.CHO_GIAO_HANG]: [ORDER_STATUS.CHO_GIAO_HANG, 'Chờ giao hàng', 'Chờ Shipper nhận'],
  [ORDER_STATUS.DANG_GIAO]: [ORDER_STATUS.DANG_GIAO, 'Đang giao', 'Đang giao hàng'],
  [ORDER_STATUS.DA_GIAO]: [ORDER_STATUS.DA_GIAO, 'Đã giao', 'Đã hoàn thành', 'HoanTat'],
  [ORDER_STATUS.GIAO_THAT_BAI]: [ORDER_STATUS.GIAO_THAT_BAI, 'Giao thất bại', 'Hoàn hàng'],
  [ORDER_STATUS.DA_HUY]: [ORDER_STATUS.DA_HUY, 'Đã hủy'],
  [ORDER_STATUS.YEU_CAU_DOI_TRA]: [ORDER_STATUS.YEU_CAU_DOI_TRA, 'Yêu cầu đổi trả'],
  [ORDER_STATUS.DA_HOAN_TIEN]: [ORDER_STATUS.DA_HOAN_TIEN, 'Đã hoàn tiền'],
};

const USER_TAB_STATUS_GROUPS = {
  UNPAID: STATUS_DB_GROUPS[ORDER_STATUS.CHO_THANH_TOAN],
  WAITING_PAYMENT: STATUS_DB_GROUPS[ORDER_STATUS.CHO_THANH_TOAN],
  PENDING: STATUS_DB_GROUPS[ORDER_STATUS.CHO_XAC_NHAN],
  PROCESSING: [
    ...STATUS_DB_GROUPS[ORDER_STATUS.DA_XAC_NHAN],
    ...STATUS_DB_GROUPS[ORDER_STATUS.DANG_DONG_GOI],
    ...STATUS_DB_GROUPS[ORDER_STATUS.CHO_GIAO_HANG],
  ],
  SHIPPING: STATUS_DB_GROUPS[ORDER_STATUS.DANG_GIAO],
  DELIVERED: STATUS_DB_GROUPS[ORDER_STATUS.DA_GIAO],
  RETURN: [
    ...STATUS_DB_GROUPS[ORDER_STATUS.YEU_CAU_DOI_TRA],
    ...STATUS_DB_GROUPS[ORDER_STATUS.DA_HOAN_TIEN],
  ],
  CANCELLED: [
    ...STATUS_DB_GROUPS[ORDER_STATUS.DA_HUY],
    ...STATUS_DB_GROUPS[ORDER_STATUS.GIAO_THAT_BAI],
  ],
  CANCELED: [
    ...STATUS_DB_GROUPS[ORDER_STATUS.DA_HUY],
    ...STATUS_DB_GROUPS[ORDER_STATUS.GIAO_THAT_BAI],
  ],
};

// Luật chuyển trạng thái hợp lệ (từng nấc chuẩn, không nhảy cóc; đơn ChoThanhToan không thể duyệt bởi Admin)
const ALLOWED_TRANSITIONS = {
  [ORDER_STATUS.CHO_THANH_TOAN]: [ORDER_STATUS.DA_HUY],
  [ORDER_STATUS.CHO_XAC_NHAN]: [ORDER_STATUS.DA_XAC_NHAN, ORDER_STATUS.DA_HUY],
  [ORDER_STATUS.DA_XAC_NHAN]: [ORDER_STATUS.DANG_DONG_GOI, ORDER_STATUS.DA_HUY],
  [ORDER_STATUS.DANG_DONG_GOI]: [ORDER_STATUS.CHO_GIAO_HANG],
  [ORDER_STATUS.CHO_GIAO_HANG]: [ORDER_STATUS.DANG_GIAO],
  [ORDER_STATUS.DANG_GIAO]: [ORDER_STATUS.DA_GIAO, ORDER_STATUS.GIAO_THAT_BAI],
  // Nghiệp vụ Đổi trả / Bảo hành sau giao hàng đã bị loại bỏ: 'DaGiao' là trạng thái cuối.
  // 'YeuCauDoiTra' chỉ còn để tương thích dữ liệu cũ (cho phép đưa về 'DaGiao').
  [ORDER_STATUS.DA_GIAO]: [],
  [ORDER_STATUS.YEU_CAU_DOI_TRA]: [ORDER_STATUS.DA_GIAO],
  [ORDER_STATUS.GIAO_THAT_BAI]: [],
  [ORDER_STATUS.DA_HOAN_TIEN]: [],
  [ORDER_STATUS.DA_HUY]: [],
};

/**
 * Chuẩn hóa chuỗi trạng thái bất kỳ (code chuẩn hoặc chuỗi tiếng Việt cũ) về mã chuẩn.
 * @param {string} rawStatus
 * @returns {string|null}
 */
const normalizeOrderStatus = (rawStatus) => {
  if (rawStatus === undefined || rawStatus === null) return null;
  const trimmed = String(rawStatus).trim();
  if (!trimmed) return null;
  if (ORDER_STATUS_LABELS[trimmed]) return trimmed;
  return ALIAS_MAP[trimmed.toLowerCase()] || null;
};

/**
 * Kiểm tra việc chuyển từ fromRawStatus sang toRawStatus có hợp lệ theo luồng chuẩn hay không.
 * @param {string} fromRawStatus
 * @param {string} toRawStatus
 */
const canTransitionOrderStatus = (fromRawStatus, toRawStatus) => {
  const fromStatus = normalizeOrderStatus(fromRawStatus);
  const toStatus = normalizeOrderStatus(toRawStatus);

  if (!toStatus) {
    return {
      valid: false,
      fromStatus,
      toStatus: null,
      allowedNextStatuses: fromStatus ? ALLOWED_TRANSITIONS[fromStatus] || [] : [],
      message: `Trạng thái đích '${toRawStatus}' không hợp lệ.`,
    };
  }

  if (!fromStatus) {
    return {
      valid: false,
      fromStatus: null,
      toStatus,
      allowedNextStatuses: [],
      message: `Trạng thái hiện tại '${fromRawStatus}' không hợp lệ.`,
    };
  }

  if (fromStatus === toStatus) {
    return {
      valid: true,
      fromStatus,
      toStatus,
      allowedNextStatuses: ALLOWED_TRANSITIONS[fromStatus] || [],
      message: 'Giữ nguyên trạng thái hiện tại',
    };
  }

  const allowedNextStatuses = ALLOWED_TRANSITIONS[fromStatus] || [];
  const valid = allowedNextStatuses.includes(toStatus);

  if (!valid) {
    const allowedText =
      allowedNextStatuses.length > 0
        ? allowedNextStatuses.join(', ')
        : 'Không thể chuyển tiếp';
    return {
      valid: false,
      fromStatus,
      toStatus,
      allowedNextStatuses,
      message: `Không thể chuyển từ '${fromStatus}' sang '${toStatus}'. Thứ tự chuẩn tiếp theo cho phép: ${allowedText}.`,
    };
  }

  return {
    valid: true,
    fromStatus,
    toStatus,
    allowedNextStatuses,
    message: 'Hợp lệ',
  };
};

/**
 * Lấy nhãn tiếng Việt hiển thị thân thiện cho mã trạng thái.
 * @param {string} rawStatus
 * @returns {string}
 */
const getOrderStatusLabel = (rawStatus) => {
  const normalized = normalizeOrderStatus(rawStatus);
  if (normalized && ORDER_STATUS_LABELS[normalized]) {
    return ORDER_STATUS_LABELS[normalized];
  }
  return rawStatus ? String(rawStatus) : 'Chờ xác nhận';
};

module.exports = {
  ORDER_STATUS,
  STANDARD_ORDER_FLOW,
  CANCELLABLE_RAW_STATUSES,
  ORDER_STATUS_LABELS,
  STATUS_DB_GROUPS,
  USER_TAB_STATUS_GROUPS,
  ALLOWED_TRANSITIONS,
  normalizeOrderStatus,
  canTransitionOrderStatus,
  getOrderStatusLabel,
};

