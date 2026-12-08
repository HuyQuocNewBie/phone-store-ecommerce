import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { formatOrderCode, formatVND, formatDateTime } from '../../utils/formatters';
import { notifyOrderStatusChanged, subscribeOrderStatusChanges } from '../../utils/orderSync';

/* ─── Helper Lấy Ảnh Sản Phẩm Theo Biến Thể Màu Sắc ─────────────────────── */
const getOrderItemImage = (item) =>
  item?.AnhHienThi || item?.AnhBienThe || item?.AnhSnapshot || item?.Anh || '';

/* ─── Tabs Trạng Thái Đơn Hàng ────────────────────────────────────────────── */
const ORDER_TABS = [
  { id: 'ALL',        label: 'Tất cả',         icon: 'receipt_long' },
  { id: 'UNPAID',     label: 'Chờ thanh toán', icon: 'credit_card' },
  { id: 'PENDING',    label: 'Chờ xác nhận',   icon: 'schedule' },
  { id: 'PROCESSING', label: 'Đang xử lý',     icon: 'inventory_2' },
  { id: 'SHIPPING',   label: 'Đang giao',      icon: 'local_shipping' },
  { id: 'DELIVERED',  label: 'Hoàn thành',     icon: 'task_alt' },
  { id: 'RETURN',     label: 'Đổi trả',        icon: 'assignment_return' },
  { id: 'CANCELLED',  label: 'Đã hủy',         icon: 'cancel' },
];

/* ─── 5 Bước Stepper Timeline Theo TrangThaiDonHang ──────────────────────── */
const TIMELINE_STEPS = [
  { step: 1, label: 'Đặt hàng',       subLabel: 'Đã tạo đơn',      icon: 'receipt_long' },
  { step: 2, label: 'Đã xác nhận',    subLabel: 'Đã duyệt đơn',    icon: 'verified' },
  { step: 3, label: 'Đang đóng gói',  subLabel: 'Kho xử lý',       icon: 'inventory_2' },
  { step: 4, label: 'Đang giao hàng', subLabel: 'Đang vận chuyển', icon: 'local_shipping' },
  { step: 5, label: 'Hoàn tất',       subLabel: 'Giao thành công', icon: 'task_alt' },
];

/* ─── Lý Do Đổi Trả / Bảo Hành ───────────────────────────────────────────── */
const RETURN_REASONS = [
  'Sản phẩm bị lỗi kỹ thuật / Không hoạt động',
  'Sản phẩm bị trầy xước, móp méo khi nhận hàng',
  'Giao sai mẫu mã / Màu sắc / Dung lượng',
  'Thiếu phụ kiện hoặc quà tặng kèm theo',
  'Lỗi màn hình / Pin / Phần mềm cần bảo hành',
  'Lý do khác',
];

const MAX_RETURN_PROOF_FILES = 5;
const MAX_RETURN_PROOF_SIZE_BYTES = 10 * 1024 * 1024; // 10MB
const ORDERS_PER_PAGE = 5;

const getVisiblePageNumbers = (currentPage, totalPages) => {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }
  if (currentPage <= 4) {
    return [1, 2, 3, 4, 5, 'ellipsis-end', totalPages];
  }
  if (currentPage >= totalPages - 3) {
    return [1, 'ellipsis-start', totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
  }
  return [1, 'ellipsis-start', currentPage - 1, currentPage, currentPage + 1, 'ellipsis-end', totalPages];
};

/* ─── Lý Do Hủy Đơn Hàng Online ──────────────────────────────────────────── */
const CANCEL_ONLINE_REASONS = [
  'Thay đổi ý định, không còn nhu cầu mua nữa',
  'Muốn thay đổi phiên bản / màu sắc / dung lượng khác',
  'Muốn thay đổi địa chỉ hoặc thông tin người nhận',
  'Muốn áp dụng lại mã giảm giá / phương thức thanh toán khác',
  'Thời gian giao hàng dự kiến chưa phù hợp',
  'Lý do khác',
];

const POPULAR_VIETNAM_BANKS = [
  'Vietcombank (VCB)',
  'Techcombank (TCB)',
  'MB Bank (Quân Đội)',
  'BIDV',
  'VietinBank',
  'ACB (Á Châu)',
  'VPBank',
  'TPBank',
  'Sacombank',
  'Agribank',
  'VIB',
  'HDBank',
  'SHB',
  'OCB',
  'MSB',
];

/* ─── Status Helpers ─────────────────────────────────────────────────────── */
const isOrderWaitingPayment = (status) =>
  ['Chờ thanh toán', 'ChoThanhToan'].includes(status);

// CHỈ trạng thái ChoXacNhan mới được phép hiển thị nút Hủy đơn
// (ChoThanhToan được xử lý bởi cron job tự động hủy sau 30 phút; từ DaXacNhan trở đi khóa hoàn toàn)
const isOrderCancellable = (status) =>
  ['Chờ xác nhận', 'ChoXacNhan', 'ChoDuyet'].includes(status);

const isOrderOnlinePaid = (order) => {
  if (!order) return false;
  if (typeof order.isOnlinePaid === 'boolean') return order.isOnlinePaid;
  const method = String(
    order.PhuongThucThanhToan || order.phuongThucThanhToan || order.paymentMethod || 'COD'
  ).toUpperCase();
  const isOnline = method.includes('VNPAY') || method.includes('VN PAY') || method.includes('ZALO');
  return isOnline && order.TrangThaiThanhToan === 'DaThanhToan';
};

const isOrderDelivered = (status) =>
  ['DaGiao', 'Đã giao', 'Đã hoàn thành', 'HoanTat'].includes(status);

const RETURN_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

const canRequestReturn = (status) =>
  ['DaGiao', 'Đã giao', 'Đã hoàn thành', 'HoanTat'].includes(status);

const isWithinSevenDayReturnWindow = (order) => {
  if (!order || !canRequestReturn(order.TrangThaiDonHang)) return false;
  if (!order.NgayGiaoThanhCong) return true;
  const deliveredMs = new Date(order.NgayGiaoThanhCong).getTime();
  if (Number.isNaN(deliveredMs)) return true;
  return Date.now() - deliveredMs <= RETURN_WINDOW_MS;
};

const isOrderFailedDelivery = (status) =>
  ['GiaoThatBai', 'Giao thất bại', 'Hoàn hàng'].includes(status);

const isOrderCancelled = (status) =>
  ['Đã hủy', 'DaHuy'].includes(status) || isOrderFailedDelivery(status);

const getTabKeyForStatus = (status) => {
  if (['Chờ thanh toán', 'ChoThanhToan'].includes(status)) {
    return 'UNPAID';
  }
  if (['Chờ xác nhận', 'ChoXacNhan', 'ChoDuyet'].includes(status)) {
    return 'PENDING';
  }
  if ([
    'Đang xử lý',
    'DangXuLy',
    'DaXacNhan',
    'Đã xác nhận',
    'DangDongGoi',
    'Đang đóng gói',
    'ChoGiaoHang',
    'Chờ giao hàng',
    'Chờ Shipper nhận',
  ].includes(status)) {
    return 'PROCESSING';
  }
  if (['Đang giao', 'DangGiao', 'Đang giao hàng'].includes(status)) {
    return 'SHIPPING';
  }
  if (['Đã giao', 'DaGiao', 'Đã hoàn thành', 'HoanTat'].includes(status)) {
    return 'DELIVERED';
  }
  if (['YeuCauDoiTra', 'Yêu cầu đổi trả', 'DaHoanTien', 'Đã hoàn tiền'].includes(status)) {
    return 'RETURN';
  }
  if (['Đã hủy', 'DaHuy', 'GiaoThatBai', 'Giao thất bại', 'Hoàn hàng'].includes(status)) {
    return 'CANCELLED';
  }
  return 'ALL';
};

const getTimelineProgress = (status) => {
  if (isOrderFailedDelivery(status)) {
    return {
      step: 4,
      isCancelled: true,
      isFailedDelivery: true,
      isCompleted: false,
      hint: 'Đơn hàng giao thất bại và đang được hoàn về kho',
    };
  }
  if (isOrderCancelled(status)) {
    return {
      step: 1,
      isCancelled: true,
      isFailedDelivery: false,
      isCompleted: false,
      hint: 'Đơn hàng đã bị hủy',
    };
  }
  if (['Chờ thanh toán', 'ChoThanhToan'].includes(status)) {
    return {
      step: 1,
      isCancelled: false,
      isCompleted: false,
      hint: 'Đơn hàng đang chờ thanh toán (tự động hủy sau 30 phút nếu chưa thanh toán)',
    };
  }
  if (['Chờ xác nhận', 'ChoXacNhan', 'ChoDuyet'].includes(status)) {
    return {
      step: 1,
      isCancelled: false,
      isCompleted: false,
      hint: 'Đơn hàng đã đặt thành công, đang chờ cửa hàng xác nhận',
    };
  }
  if (['DaXacNhan', 'Đã xác nhận', 'Đang xử lý', 'DangXuLy'].includes(status)) {
    return {
      step: 2,
      isCancelled: false,
      isCompleted: false,
      hint: 'Đơn hàng đã được xác nhận và chuyển sang bộ phận kho',
    };
  }
  if (['DangDongGoi', 'Đang đóng gói'].includes(status)) {
    return {
      step: 3,
      isCancelled: false,
      isCompleted: false,
      hint: 'Nhân viên kho đang kiểm tra và đóng gói kiện hàng',
    };
  }
  if (['ChoGiaoHang', 'Chờ giao hàng', 'Chờ Shipper nhận'].includes(status)) {
    return {
      step: 3,
      isCancelled: false,
      isCompleted: false,
      hint: 'Kho đã đóng gói xong — đang chờ nhân viên giao hàng (Shipper) nhận đơn',
    };
  }
  if (['DangGiao', 'Đang giao', 'Đang giao hàng'].includes(status)) {
    return {
      step: 4,
      isCancelled: false,
      isCompleted: false,
      hint: 'Shipper đã nhận kiện hàng và đang trên đường giao đến bạn',
    };
  }
  if (['DaGiao', 'Đã giao', 'Đã hoàn thành', 'HoanTat'].includes(status)) {
    return {
      step: 5,
      isCancelled: false,
      isCompleted: true,
      hint: 'Shipper đã xác nhận giao hàng thành công',
    };
  }
  if (['YeuCauDoiTra', 'Yêu cầu đổi trả'].includes(status)) {
    return {
      step: 5,
      isCancelled: false,
      isCompleted: true,
      returnStatus: 'YeuCauDoiTra',
      hint: 'Đơn hàng đã giao — đang xử lý yêu cầu Đổi trả / Bảo hành',
    };
  }
  if (['DaHoanTien', 'Đã hoàn tiền'].includes(status)) {
    return {
      step: 5,
      isCancelled: false,
      isCompleted: true,
      returnStatus: 'DaHoanTien',
      hint: 'Đơn hàng đã được phê duyệt đổi trả và hoàn tiền thành công',
    };
  }
  return {
    step: 1,
    isCancelled: false,
    isCompleted: false,
    hint: 'Đang cập nhật tiến độ đơn hàng',
  };
};

/* ─── Status Info Helper ─────────────────────────────────────────────────── */
const getStatusInfo = (status) => {
  switch (status) {
    case 'Chờ xác nhận':
    case 'ChoXacNhan':
    case 'ChoDuyet':
      return {
        label: 'CHỜ XÁC NHẬN',
        icon: 'schedule',
        badgeClass: 'bg-amber-500/10 text-amber-600 border border-amber-500/20',
        dotClass: 'bg-amber-500 animate-pulse',
      };
    case 'Chờ thanh toán':
    case 'ChoThanhToan':
      return {
        label: 'Chờ thanh toán',
        icon: 'credit_card',
        badgeClass: 'bg-orange-500/15 text-orange-700 border border-orange-500/30',
        dotClass: 'bg-orange-500 animate-pulse',
      };
    case 'DaXacNhan':
    case 'Đã xác nhận':
    case 'DangDongGoi':
    case 'Đang đóng gói':
    case 'Đang xử lý':
    case 'DangXuLy':
      return {
        label: 'ĐANG XỬ LÝ',
        icon: 'inventory_2',
        badgeClass: 'bg-sky-500/10 text-sky-600 border border-sky-500/20',
        dotClass: 'bg-sky-500 animate-pulse',
      };
    case 'ChoGiaoHang':
    case 'Chờ giao hàng':
    case 'Chờ Shipper nhận':
      return {
        label: 'CHỜ GIAO HÀNG',
        icon: 'package_2',
        badgeClass: 'bg-indigo-500/10 text-indigo-700 border border-indigo-500/25',
        dotClass: 'bg-indigo-500 animate-pulse',
      };
    case 'Đang giao':
    case 'DangGiao':
    case 'Đang giao hàng':
      return {
        label: 'ĐANG GIAO HÀNG',
        icon: 'local_shipping',
        badgeClass: 'bg-primary-container/10 text-primary border border-primary/20',
        dotClass: 'bg-primary animate-pulse',
      };
    case 'Đã giao':
    case 'DaGiao':
    case 'Đã hoàn thành':
    case 'HoanTat':
      return {
        label: 'HOÀN TẤT',
        icon: 'task_alt',
        badgeClass: 'bg-emerald-500/10 text-emerald-700 border border-emerald-500/20',
        dotClass: 'bg-emerald-500',
      };
    case 'GiaoThatBai':
    case 'Giao thất bại':
    case 'Hoàn hàng':
      return {
        label: 'GIAO THẤT BẠI',
        icon: 'assignment_return',
        badgeClass: 'bg-rose-500/15 text-rose-700 border border-rose-500/30',
        dotClass: 'bg-rose-500',
      };
    case 'YeuCauDoiTra':
    case 'Yêu cầu đổi trả':
      return {
        label: 'YÊU CẦU ĐỔI TRẢ',
        icon: 'assignment_return',
        badgeClass: 'bg-orange-500/10 text-orange-700 border border-orange-500/25',
        dotClass: 'bg-orange-500 animate-pulse',
      };
    case 'DaHoanTien':
    case 'Đã hoàn tiền':
      return {
        label: 'ĐÃ HOÀN TIỀN',
        icon: 'currency_exchange',
        badgeClass: 'bg-teal-500/10 text-teal-700 border border-teal-500/25',
        dotClass: 'bg-teal-500',
      };
    case 'Đã hủy':
    case 'DaHuy':
      return {
        label: 'ĐÃ HỦY',
        icon: 'cancel',
        badgeClass: 'bg-error-container/20 text-error border border-error/20',
        dotClass: 'bg-error',
      };
    default:
      return {
        label: status || 'CHỜ CẬP NHẬT',
        icon: 'receipt_long',
        badgeClass: 'bg-surface-container text-on-surface-variant border border-outline/20',
        dotClass: 'bg-outline',
      };
  }
};

/* ─── OrderTimelineStepper (5 Bước Trực Quan) ────────────────────────────── */
const OrderTimelineStepper = ({ status }) => {
  const { step: currentStep, isCancelled, isFailedDelivery, isCompleted, returnStatus, hint } = getTimelineProgress(status);
  const progressPercent = isCancelled ? 0 : Math.min(100, Math.max(0, ((currentStep - 1) / 4) * 100));

  return (
    <div className="rounded-2xl border border-surface-container bg-surface-container-low/70 p-4 sm:p-5">
      {/* Top Status Hint */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2">
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              isCancelled
                ? 'bg-error'
                : isCompleted
                ? 'bg-emerald-500'
                : 'bg-primary animate-pulse'
            }`}
          />
          <span className="text-xs font-bold uppercase tracking-wider text-on-surface">
            Tiến trình đơn hàng
          </span>
        </div>
        <p
          className={`text-xs font-medium ${
            isCancelled
              ? 'text-error'
              : returnStatus === 'YeuCauDoiTra'
              ? 'text-orange-700'
              : returnStatus === 'DaHoanTien'
              ? 'text-teal-700'
              : isCompleted
              ? 'text-emerald-700'
              : 'text-primary'
          }`}
        >
          {hint}
        </p>
      </div>

      {isCancelled ? (
        <div className="flex items-center gap-3 p-3.5 rounded-xl bg-error-container/20 border border-error/20 text-error">
          <div className="w-9 h-9 rounded-full bg-error text-on-error flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-lg leading-none">
              {isFailedDelivery ? 'assignment_return' : 'cancel'}
            </span>
          </div>
          <div>
            <p className="text-sm font-bold">
              {isFailedDelivery ? 'Giao hàng thất bại / Hoàn hàng' : 'Đơn hàng đã hủy'}
            </p>
            <p className="text-xs opacity-90">
              {isFailedDelivery
                ? 'Shipper không thể giao kiện hàng thành công; đơn hàng được hoàn về kho.'
                : 'Đơn hàng đã dừng xử lý tại bước đặt hàng.'}
            </p>
          </div>
        </div>
      ) : (
        <>
          {/* Desktop / Tablet Horizontal 5-Step Stepper */}
          <div className="hidden sm:block relative pt-1 pb-1">
            {/* Connector Track */}
            <div
              className="absolute top-6 left-[10%] right-[10%] h-1 bg-surface-container-highest rounded-full overflow-hidden"
              aria-hidden="true"
            >
              <div
                className={`h-full rounded-full transition-all duration-500 ease-out ${
                  isCompleted ? 'bg-emerald-500' : 'bg-gradient-to-r from-primary to-primary-container'
                }`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            <div className="grid grid-cols-5 gap-2 relative z-10">
              {TIMELINE_STEPS.map((item) => {
                const isDone = item.step < currentStep || (currentStep === 5 && item.step === 5);
                const isCurrent = item.step === currentStep && currentStep < 5;

                return (
                  <div key={item.step} className="flex flex-col items-center text-center">
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center transition-all duration-300 ${
                        isDone
                          ? isCompleted
                            ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/25'
                            : 'bg-primary text-on-primary shadow-sm shadow-primary/25'
                          : isCurrent
                          ? 'bg-primary text-on-primary ring-4 ring-primary/20 shadow-md scale-110'
                          : 'bg-surface-container-lowest text-outline border-2 border-outline-variant/60'
                      }`}
                    >
                      <span
                        className="material-symbols-outlined text-lg leading-none"
                        style={{ fontVariationSettings: isDone || isCurrent ? "'FILL' 1" : "'FILL' 0" }}
                      >
                        {isDone && item.step < 5 ? 'check' : item.icon}
                      </span>
                    </div>

                    <span
                      className={`mt-2.5 text-xs font-bold leading-tight ${
                        isDone
                          ? isCompleted
                            ? 'text-emerald-700'
                            : 'text-on-surface'
                          : isCurrent
                          ? 'text-primary'
                          : 'text-outline'
                      }`}
                    >
                      {item.step}. {item.label}
                    </span>

                    <span
                      className={`mt-0.5 text-[11px] leading-tight ${
                        isCurrent ? 'text-primary font-semibold' : 'text-on-surface-variant/80'
                      }`}
                    >
                      {item.subLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Mobile Vertical 5-Step Stepper */}
          <div className="sm:hidden space-y-3">
            {TIMELINE_STEPS.map((item, idx) => {
              const isDone = item.step < currentStep || (currentStep === 5 && item.step === 5);
              const isCurrent = item.step === currentStep && currentStep < 5;
              const isLast = idx === TIMELINE_STEPS.length - 1;

              return (
                <div key={item.step} className="flex items-start gap-3 relative">
                  {!isLast && (
                    <div
                      className={`absolute left-4 top-9 bottom-[-12px] w-0.5 ${
                        item.step < currentStep
                          ? isCompleted
                            ? 'bg-emerald-500'
                            : 'bg-primary'
                          : 'bg-surface-container-highest'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 relative z-10 ${
                      isDone
                        ? isCompleted
                          ? 'bg-emerald-600 text-white'
                          : 'bg-primary text-on-primary'
                        : isCurrent
                        ? 'bg-primary text-on-primary ring-4 ring-primary/20'
                        : 'bg-surface-container-lowest text-outline border border-outline-variant'
                    }`}
                  >
                    <span className="material-symbols-outlined text-base leading-none">
                      {isDone && item.step < 5 ? 'check' : item.icon}
                    </span>
                  </div>
                  <div className="pt-0.5">
                    <p
                      className={`text-xs font-bold ${
                        isCurrent ? 'text-primary' : isDone ? 'text-on-surface' : 'text-outline'
                      }`}
                    >
                      {item.step}. {item.label}
                    </p>
                    <p className="text-[11px] text-on-surface-variant">{item.subLabel}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Return / Refund Status Callout */}
      {returnStatus === 'YeuCauDoiTra' && (
        <div className="mt-4 p-3 rounded-xl bg-orange-500/10 border border-orange-500/25 text-orange-800 text-xs flex items-center gap-2.5">
          <span className="material-symbols-outlined text-lg leading-none text-orange-600 shrink-0">
            assignment_return
          </span>
          <span>
            <strong>Yêu cầu Đổi trả / Bảo hành đã được tiếp nhận.</strong> Nhân viên kho đang tiến hành kiểm định sản phẩm và ảnh minh họa của bạn.
          </span>
        </div>
      )}

      {returnStatus === 'DaHoanTien' && (
        <div className="mt-4 p-3 rounded-xl bg-teal-500/10 border border-teal-500/25 text-teal-800 text-xs flex items-center gap-2.5">
          <span className="material-symbols-outlined text-lg leading-none text-teal-600 shrink-0">
            currency_exchange
          </span>
          <span>
            <strong>Đã phê duyệt hoàn tiền.</strong> Yêu cầu đổi trả / bảo hành của bạn đã được Admin xác nhận hoàn tất.
          </span>
        </div>
      )}
    </div>
  );
};

/* ─── ReviewModal ────────────────────────────────────────────────────────── */
const ReviewModal = ({ isOpen, onClose, order, onSubmitSuccess }) => {
  const [selectedRating, setSelectedRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState('');
  const [selectedTags, setSelectedTags] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const quickTags = [
    'Chất lượng tuyệt vời',
    'Đúng như mô tả',
    'Đóng gói cẩn thận',
    'Giao hàng nhanh',
    'Nhân viên thân thiện',
    'Giá cả hợp lý',
  ];

  const ratingDescriptions = {
    1: 'Rất tệ - Không hài lòng',
    2: 'Tệ - Cần cải thiện nhiều',
    3: 'Bình thường - Tạm ổn',
    4: 'Hài lòng - Sản phẩm tốt',
    5: 'Tuyệt vời - Rất hài lòng',
  };

  useEffect(() => {
    if (isOpen) {
      setSelectedRating(5);
      setHoverRating(0);
      setComment('');
      setSelectedTags([]);
      setIsSubmitting(false);
    }
  }, [isOpen]);

  if (!isOpen || !order) return null;
  const toggleTag = (tag) =>
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );

  const currentDisplayRating = hoverRating || selectedRating;
  const items = order.ChiTietDonHang || order.chitietdonhang || [];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 600));
      toast.success('Cảm ơn bạn đã gửi đánh giá sản phẩm!');
      if (onSubmitSuccess) onSubmitSuccess(order.MaDonHang);
      onClose();
    } catch {
      toast.error('Có lỗi xảy ra. Vui lòng thử lại!');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-md animate-fade-in">
      <div
        className="relative w-full max-w-lg bg-surface-container-lowest border border-surface-container rounded-3xl p-6 sm:p-7 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-surface-container">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-tertiary-container bg-tertiary-fixed/40 px-2.5 py-0.5 rounded-full mb-1">
              <span className="material-symbols-outlined text-xs leading-none" style={{ fontVariationSettings: "'FILL' 1" }}>star</span>
              Đánh giá đơn hàng #{formatOrderCode(order.MaDonHang, order.NgayMuaHang)}
            </span>
            <h3 className="font-title-card text-title-card font-bold text-on-surface">Chia sẻ trải nghiệm của bạn</h3>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-outline hover:text-on-surface hover:bg-surface-container-low transition-colors"
          >
            <span className="material-symbols-outlined text-lg leading-none">close</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto py-4 space-y-4 pr-1">
          {/* Products */}
          <div className="bg-surface-container-low rounded-2xl p-3 space-y-2">
            <p className="font-label-spec text-label-spec text-on-surface-variant font-semibold uppercase">
              Sản phẩm trong đơn:
            </p>
            {items.map((item, idx) => {
              const itemImg = getOrderItemImage(item);
              return (
                <div key={idx} className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-surface-container-lowest border border-surface-container overflow-hidden shrink-0 flex items-center justify-center p-1">
                    {itemImg ? (
                      <img
                        src={itemImg}
                        alt={item.TenSanPham || 'Sản phẩm'}
                        className="w-full h-full object-contain"
                        onError={(e) => { e.target.style.display = 'none'; }}
                      />
                    ) : (
                      <span className="material-symbols-outlined text-outline text-lg">phone_iphone</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-body-md text-body-md font-semibold text-on-surface truncate">
                      {item.TenSanPham}
                    </p>
                    <p className="text-xs text-on-surface-variant mt-0.5">
                      <span className="text-outline">Màu:</span> <span className="font-medium text-on-surface">{item.MauSac || 'N/A'}</span>
                      <span className="mx-1 text-outline">·</span>
                      <span className="text-outline">Dung lượng:</span> <span className="font-medium text-on-surface">{item.DungLuong || 'N/A'}</span>
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Star Rating */}
          <div className="text-center py-2 space-y-2">
            <p className="font-label-spec text-label-spec uppercase tracking-wider text-outline font-semibold">
              Mức độ hài lòng
            </p>
            <div className="flex items-center justify-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setSelectedRating(star)}
                  onMouseEnter={() => setHoverRating(star)}
                  onMouseLeave={() => setHoverRating(0)}
                  className="p-1 focus:outline-none transition-transform hover:scale-125 active:scale-95 text-3xl"
                >
                  <span
                    className={`material-symbols-outlined leading-none ${
                      star <= currentDisplayRating
                        ? 'text-tertiary-container'
                        : 'text-outline/40 hover:text-outline'
                    }`}
                    style={{ fontVariationSettings: star <= currentDisplayRating ? "'FILL' 1" : "'FILL' 0" }}
                  >
                    star
                  </span>
                </button>
              ))}
            </div>
            <p className="font-body-sm text-body-sm font-semibold text-tertiary-container h-5">
              {ratingDescriptions[currentDisplayRating]}
            </p>
          </div>

          {/* Quick Tags */}
          <div className="space-y-2">
            <p className="font-body-sm text-body-sm text-on-surface-variant font-medium">
              Chọn nhanh điểm nổi bật:
            </p>
            <div className="flex flex-wrap gap-2">
              {quickTags.map((tag) => {
                const isSel = selectedTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                      isSel
                        ? 'bg-primary-container text-on-primary-container shadow-sm'
                        : 'bg-surface-container-low text-on-surface hover:bg-surface-container'
                    }`}
                  >
                    {isSel ? '✓ ' : '+ '}
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Comment */}
          <div className="space-y-2">
            <label className="font-body-sm text-body-sm text-on-surface-variant font-medium flex justify-between">
              <span>Đánh giá chi tiết:</span>
              <span className="font-label-spec text-label-spec text-outline">{comment.length}/500</span>
            </label>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value.slice(0, 500))}
              rows={3}
              placeholder="Chia sẻ trải nghiệm sử dụng thực tế, tốc độ giao hàng, thái độ phục vụ..."
              className="w-full border border-surface-container bg-surface-container-low rounded-xl p-3 font-body-md text-body-md text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary focus:bg-surface-container-lowest transition-all resize-none"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="pt-4 border-t border-surface-container flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-5 py-2.5 rounded-xl font-body-md text-body-md font-semibold text-on-surface-variant hover:text-on-surface bg-surface-container-low hover:bg-surface-container transition-colors"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="px-6 py-2.5 rounded-xl font-body-md text-body-md font-bold text-on-primary bg-primary hover:bg-primary-container transition-all flex items-center gap-2 shadow-sm active:scale-95 disabled:opacity-50"
          >
            {isSubmitting ? (
              <span>Đang gửi...</span>
            ) : (
              <>
                <span className="material-symbols-outlined text-base leading-none">send</span>
                <span>Gửi đánh giá</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

/* ─── CancelOrderConfirmModal ────────────────────────────────────────────── */
const CancelOrderConfirmModal = ({ isOpen, onClose, order, onConfirm, isCancelling }) => {
  const onlinePaid = useMemo(() => isOrderOnlinePaid(order), [order]);
  const [selectedReason, setSelectedReason] = useState(CANCEL_ONLINE_REASONS[0]);
  const [customReason, setCustomReason] = useState('');
  const [tenNganHang, setTenNganHang] = useState('');
  const [soTaiKhoan, setSoTaiKhoan] = useState('');
  const [chuTaiKhoan, setChuTaiKhoan] = useState('');
  const [qrImage, setQrImage] = useState(null); // { file, previewUrl, name, size }
  const [fieldErrors, setFieldErrors] = useState({});

  const qrInputRef = useRef(null);
  const qrRef = useRef(null);

  useEffect(() => {
    qrRef.current = qrImage;
  }, [qrImage]);

  useEffect(() => {
    return () => {
      if (qrRef.current?.previewUrl) {
        URL.revokeObjectURL(qrRef.current.previewUrl);
      }
    };
  }, []);

  useEffect(() => {
    if (isOpen && order) {
      setSelectedReason(CANCEL_ONLINE_REASONS[0]);
      setCustomReason('');
      setTenNganHang('');
      setSoTaiKhoan('');
      setChuTaiKhoan('');
      setFieldErrors({});
      if (qrRef.current?.previewUrl) {
        URL.revokeObjectURL(qrRef.current.previewUrl);
      }
      setQrImage(null);
      if (qrInputRef.current) qrInputRef.current.value = '';
    }
  }, [isOpen, order]);

  if (!isOpen || !order) return null;

  const orderCode = formatOrderCode(order.MaDonHang, order.NgayMuaHang);

  const handleQrSelected = (file) => {
    if (!file) return;
    if (!file.type || !file.type.startsWith('image/')) {
      toast.error(`File "${file.name}" không phải định dạng ảnh hợp lệ.`);
      return;
    }
    if (file.size > MAX_RETURN_PROOF_SIZE_BYTES) {
      toast.error(`Ảnh "${file.name}" vượt quá giới hạn 10MB.`);
      return;
    }
    if (qrImage?.previewUrl) {
      URL.revokeObjectURL(qrImage.previewUrl);
    }
    setQrImage({
      file,
      previewUrl: URL.createObjectURL(file),
      name: file.name,
      size: file.size,
    });
    setFieldErrors((prev) => ({ ...prev, refundInfo: '' }));
    if (qrInputRef.current) qrInputRef.current.value = '';
  };

  const handleRemoveQr = () => {
    if (qrImage?.previewUrl) {
      URL.revokeObjectURL(qrImage.previewUrl);
    }
    setQrImage(null);
    if (qrInputRef.current) qrInputRef.current.value = '';
  };

  const handleOnlineSubmit = (e) => {
    e.preventDefault();
    const errors = {};
    const trimmedCustom = customReason.trim();
    const finalReason =
      selectedReason === 'Lý do khác'
        ? trimmedCustom
        : trimmedCustom
        ? `${selectedReason} — ${trimmedCustom}`
        : selectedReason;

    if (!finalReason || finalReason.length < 3) {
      errors.reason = 'Vui lòng nhập lý do hủy đơn hàng (tối thiểu 3 ký tự)';
    }

    const bank = tenNganHang.trim();
    const account = soTaiKhoan.trim();
    const holder = chuTaiKhoan.trim();
    const hasFullBank = Boolean(bank && account && holder);
    const hasPartialBank = Boolean(bank || account || holder) && !hasFullBank;
    const hasQr = Boolean(qrImage?.file);

    if (!hasFullBank && !hasQr) {
      errors.refundInfo = hasPartialBank
        ? 'Vui lòng điền đầy đủ cả 3 thông tin: Tên ngân hàng, Số tài khoản và Chủ tài khoản (hoặc tải lên ảnh mã VietQR)'
        : 'Vui lòng nhập Thông tin ngân hàng (Tên ngân hàng, Số tài khoản, Chủ tài khoản) hoặc tải lên ảnh mã VietQR để nhận tiền hoàn';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      toast.error('Vui lòng hoàn thiện đầy đủ thông tin nhận tiền hoàn và lý do hủy');
      return;
    }

    onConfirm(order.MaDonHang, {
      isOnlinePaid: true,
      lyDo: finalReason,
      tenNganHang: bank,
      soTaiKhoan: account,
      chuTaiKhoan: holder,
      qrFile: qrImage?.file || null,
    });
  };

  // Trường hợp 1: Đơn COD hoặc chưa thanh toán -> Modal xác nhận hủy ngay (không yêu cầu hoàn tiền)
  if (!onlinePaid) {
    return createPortal(
      <div
        className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-md animate-fade-in"
        onClick={() => !isCancelling && onClose()}
      >
        <div
          className="relative w-full max-w-md bg-surface-container-lowest border border-surface-container rounded-3xl p-6 sm:p-7 shadow-2xl overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header with Icon */}
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-error-container/30 border border-error/20 flex items-center justify-center shrink-0 text-error">
              <span className="material-symbols-outlined text-2xl leading-none">warning</span>
            </div>
            <div className="flex-1">
              <h3 className="font-title-card text-title-card font-bold text-on-surface">Xác nhận hủy đơn hàng</h3>
              <p className="font-body-sm text-body-sm text-on-surface-variant mt-1">
                Bạn có chắc chắn muốn hủy đơn hàng <strong className="text-on-surface font-mono">#{orderCode}</strong> không?
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={isCancelling}
              className="p-1.5 rounded-xl text-outline hover:text-on-surface hover:bg-surface-container-low transition-colors"
            >
              <span className="material-symbols-outlined text-lg leading-none">close</span>
            </button>
          </div>

          {/* Order Brief Info */}
          <div className="mt-5 p-4 rounded-2xl bg-surface-container-low text-body-sm space-y-2">
            <div className="flex justify-between text-on-surface-variant">
              <span>Mã đơn hàng:</span>
              <span className="font-bold text-on-surface font-mono">#{orderCode}</span>
            </div>
            <div className="flex justify-between text-on-surface-variant">
              <span>Thanh toán:</span>
              <span className="font-semibold text-on-surface">{order.PhuongThucThanhToan || 'COD'}</span>
            </div>
            <div className="flex justify-between text-on-surface-variant">
              <span>Ngày đặt:</span>
              <span className="text-on-surface">{formatDateTime(order.NgayMuaHang)}</span>
            </div>
            <div className="flex justify-between text-on-surface-variant">
              <span>Tổng thanh toán:</span>
              <span className="font-bold text-primary">{formatVND(order.TongTien)}</span>
            </div>
          </div>

          <div className="mt-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-800 text-xs flex items-center gap-2">
            <span className="material-symbols-outlined text-base leading-none text-amber-600 shrink-0">inventory_2</span>
            <span>Đơn hàng COD sẽ được hủy ngay lập tức. Tồn kho và voucher (nếu có) sẽ được tự động hoàn lại.</span>
          </div>

          {/* Action Buttons */}
          <div className="mt-6 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isCancelling}
              className="px-5 py-2.5 rounded-xl font-body-md text-body-md font-semibold text-on-surface-variant hover:text-on-surface bg-surface-container-low hover:bg-surface-container transition-colors disabled:opacity-50"
            >
              Giữ lại đơn
            </button>
            <button
              type="button"
              onClick={() => onConfirm(order.MaDonHang, { isOnlinePaid: false })}
              disabled={isCancelling}
              className="px-5 py-2.5 rounded-xl font-body-md text-body-md font-bold text-on-error bg-error hover:opacity-90 shadow-md transition-all flex items-center gap-2 active:scale-95 disabled:opacity-50"
            >
              {isCancelling ? (
                <span>Đang xử lý...</span>
              ) : (
                <>
                  <span className="material-symbols-outlined text-base leading-none">cancel</span>
                  <span>Xác nhận hủy đơn</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>,
      document.body
    );
  }

  // Trường hợp 2: Đơn VNPay / ZaloPay ĐÃ THANH TOÁN -> Modal nhập Thông tin nhận tiền hoàn & Lý do hủy
  const gatewayName = String(order.PhuongThucThanhToan || '').toUpperCase().includes('ZALO')
    ? 'ZaloPay'
    : 'VNPay';

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cancel-online-modal-title"
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-fade-in"
      onClick={() => !isCancelling && onClose()}
    >
      <div
        className="relative w-full max-w-xl bg-surface-container-lowest border border-surface-container rounded-3xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-surface-container flex items-center justify-between bg-gradient-to-r from-rose-50 via-surface-container-lowest to-blue-50/40 shrink-0">
          <div>
            <div className="flex items-center gap-2 mb-1.5 flex-wrap">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-error bg-error-container/25 border border-error/20 px-2.5 py-0.5 rounded-full">
                <span className="material-symbols-outlined text-sm leading-none">cancel</span>
                Đơn hàng #{orderCode}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-800 bg-blue-500/15 border border-blue-500/25 px-2.5 py-0.5 rounded-full">
                <span className="material-symbols-outlined text-xs leading-none">verified</span>
                Đã thanh toán qua {gatewayName}
              </span>
            </div>
            <h3
              id="cancel-online-modal-title"
              className="font-title-card text-title-card font-bold text-on-surface"
            >
              Hủy đơn &amp; Yêu cầu hoàn tiền Online
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isCancelling}
            aria-label="Đóng modal hủy đơn hoàn tiền"
            className="p-2 rounded-xl text-outline hover:text-on-surface hover:bg-surface-container transition-colors disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-xl leading-none">close</span>
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleOnlineSubmit} className="flex-1 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto p-6 space-y-5 custom-scrollbar">
            {/* Số tiền hoàn trả */}
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-base leading-none text-emerald-600">
                    account_balance_wallet
                  </span>
                  Số tiền sẽ được hoàn trả 100%
                </p>
                <p className="text-[11px] text-emerald-700 mt-0.5">
                  Admin sẽ đối soát và chuyển khoản hoàn trả sau khi bạn xác nhận hủy đơn.
                </p>
              </div>
              <span className="text-lg font-extrabold text-emerald-700 shrink-0">
                {formatVND(order.TongTien)}
              </span>
            </div>

            {/* 1. Lý do hủy đơn */}
            <div className="space-y-2">
              <label
                htmlFor="cancel-online-reason-select"
                className="block text-xs font-bold uppercase tracking-wider text-on-surface-variant"
              >
                Lý do hủy đơn hàng <span className="text-error">*</span>
              </label>
              <select
                id="cancel-online-reason-select"
                value={selectedReason}
                onChange={(e) => {
                  setSelectedReason(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, reason: '' }));
                }}
                disabled={isCancelling}
                className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant/60 bg-surface-container-lowest text-sm font-medium text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all"
              >
                {CANCEL_ONLINE_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>

              <textarea
                rows={2}
                value={customReason}
                onChange={(e) => {
                  setCustomReason(e.target.value.slice(0, 300));
                  setFieldErrors((prev) => ({ ...prev, reason: '' }));
                }}
                disabled={isCancelling}
                placeholder={
                  selectedReason === 'Lý do khác'
                    ? 'Vui lòng nhập lý do hủy đơn cụ thể (bắt buộc)...'
                    : 'Ghi chú thêm về lý do hủy đơn (không bắt buộc)...'
                }
                className={`w-full border rounded-xl p-3 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 transition-all resize-none ${
                  fieldErrors.reason
                    ? 'border-error bg-error-container/10 focus:ring-error/30'
                    : 'border-outline-variant/60 bg-surface-container-low/50 focus:ring-primary/30 focus:bg-surface-container-lowest focus:border-primary'
                }`}
              />
              {fieldErrors.reason && (
                <p className="text-xs text-error font-medium flex items-center gap-1">
                  <span className="material-symbols-outlined text-sm leading-none">error</span>
                  <span>{fieldErrors.reason}</span>
                </p>
              )}
            </div>

            {/* 2. Thông tin nhận tiền hoàn (Ngân hàng HOẶC ảnh mã VietQR) */}
            <div className="space-y-4 p-4 rounded-2xl bg-blue-50/50 border border-blue-200/80">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-blue-950 flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-base leading-none text-blue-600">
                    account_balance
                  </span>
                  Thông tin nhận tiền hoàn <span className="text-error">*</span>
                </h4>
                <p className="text-[11px] text-blue-800/85 mt-0.5">
                  Vui lòng nhập <strong>Thông tin tài khoản ngân hàng</strong> bên dưới <strong>hoặc tải lên ảnh mã VietQR</strong> (có thể cung cấp cả hai để Admin xử lý nhanh hơn).
                </p>
              </div>

              {/* Thông tin ngân hàng */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <label htmlFor="refund-bank-name" className="block text-xs font-semibold text-on-surface">
                    Tên ngân hàng
                  </label>
                  <input
                    id="refund-bank-name"
                    list="vietnam-banks-list"
                    type="text"
                    value={tenNganHang}
                    onChange={(e) => {
                      setTenNganHang(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, refundInfo: '' }));
                    }}
                    disabled={isCancelling}
                    placeholder="VD: Vietcombank, MB Bank, Techcombank, BIDV..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant/60 bg-surface-container-lowest text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                  />
                  <datalist id="vietnam-banks-list">
                    {POPULAR_VIETNAM_BANKS.map((bank) => (
                      <option key={bank} value={bank} />
                    ))}
                  </datalist>
                </div>

                <div className="space-y-1">
                  <label htmlFor="refund-account-number" className="block text-xs font-semibold text-on-surface">
                    Số tài khoản
                  </label>
                  <input
                    id="refund-account-number"
                    type="text"
                    value={soTaiKhoan}
                    onChange={(e) => {
                      setSoTaiKhoan(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, refundInfo: '' }));
                    }}
                    disabled={isCancelling}
                    placeholder="VD: 0123456789"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant/60 bg-surface-container-lowest text-sm font-mono text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="refund-account-holder" className="block text-xs font-semibold text-on-surface">
                    Tên chủ tài khoản
                  </label>
                  <input
                    id="refund-account-holder"
                    type="text"
                    value={chuTaiKhoan}
                    onChange={(e) => {
                      setChuTaiKhoan(e.target.value.toUpperCase());
                      setFieldErrors((prev) => ({ ...prev, refundInfo: '' }));
                    }}
                    disabled={isCancelling}
                    placeholder="VD: NGUYEN VAN A"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant/60 bg-surface-container-lowest text-sm uppercase text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                  />
                </div>
              </div>

              {/* Divider HOẶC */}
              <div className="relative flex items-center py-0.5">
                <div className="flex-grow border-t border-blue-200" />
                <span className="shrink-0 mx-3 text-[11px] font-bold uppercase tracking-wider text-blue-700/80">
                  Hoặc / Kèm ảnh mã VietQR
                </span>
                <div className="flex-grow border-t border-blue-200" />
              </div>

              {/* Upload VietQR */}
              {!qrImage ? (
                <div
                  onClick={() => !isCancelling && qrInputRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (!isCancelling && e.dataTransfer.files?.[0]) {
                      handleQrSelected(e.dataTransfer.files[0]);
                    }
                  }}
                  className={`border-2 border-dashed rounded-2xl p-4 text-center cursor-pointer transition-all group bg-surface-container-lowest/90 ${
                    fieldErrors.refundInfo
                      ? 'border-error/70 hover:border-error'
                      : 'border-blue-300 hover:border-blue-500 hover:bg-blue-50/40'
                  }`}
                >
                  <div className="w-10 h-10 mx-auto mb-1.5 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                    <span className="material-symbols-outlined text-2xl leading-none">qr_code_2</span>
                  </div>
                  <p className="text-xs font-bold text-on-surface">
                    Tải lên ảnh mã VietQR nhận tiền hoàn
                  </p>
                  <p className="text-[11px] text-on-surface-variant mt-0.5">
                    PNG, JPG, WEBP (tối đa 10MB) — Admin quét mã để chuyển khoản chính xác
                  </p>
                </div>
              ) : (
                <div className="flex items-center gap-3 p-3 rounded-xl border border-blue-300 bg-surface-container-lowest shadow-xs">
                  <div className="w-16 h-16 rounded-lg overflow-hidden bg-white shrink-0 border border-surface-container flex items-center justify-center p-1">
                    <img
                      src={qrImage.previewUrl}
                      alt="Ảnh mã VietQR nhận hoàn tiền"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-emerald-600 text-sm leading-none">
                        check_circle
                      </span>
                      <p className="text-xs font-bold text-on-surface truncate">
                        {qrImage.name || 'Ảnh mã VietQR'}
                      </p>
                    </div>
                    <p className="text-[11px] text-on-surface-variant mt-0.5">
                      {qrImage.size ? `${(qrImage.size / (1024 * 1024)).toFixed(2)} MB` : 'Đã chọn'} · Sẵn sàng gửi
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => !isCancelling && qrInputRef.current?.click()}
                      disabled={isCancelling}
                      className="px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50 rounded-lg transition-colors"
                    >
                      Đổi ảnh
                    </button>
                    <button
                      type="button"
                      onClick={handleRemoveQr}
                      disabled={isCancelling}
                      title="Xóa ảnh mã QR"
                      className="w-7 h-7 rounded-lg text-outline hover:text-error hover:bg-error-container/20 flex items-center justify-center transition-colors"
                    >
                      <span className="material-symbols-outlined text-base leading-none">delete</span>
                    </button>
                  </div>
                </div>
              )}

              <input
                ref={qrInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => {
                  if (e.target.files?.[0]) {
                    handleQrSelected(e.target.files[0]);
                  }
                }}
                disabled={isCancelling}
                className="hidden"
              />

              {fieldErrors.refundInfo && (
                <p className="text-xs text-error font-medium flex items-start gap-1.5 pt-0.5">
                  <span className="material-symbols-outlined text-sm leading-none shrink-0 mt-0.5">error</span>
                  <span>{fieldErrors.refundInfo}</span>
                </p>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="px-6 py-4 border-t border-surface-container bg-surface-container-low/60 flex items-center justify-end gap-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={isCancelling}
              className="px-5 py-2.5 rounded-xl font-body-md text-body-md font-semibold text-on-surface-variant hover:text-on-surface bg-surface-container-lowest border border-surface-container hover:bg-surface-container transition-colors disabled:opacity-50"
            >
              Giữ lại đơn
            </button>
            <button
              type="submit"
              disabled={isCancelling}
              className="px-5 py-2.5 rounded-xl font-body-md text-body-md font-bold text-on-error bg-error hover:opacity-90 shadow-md transition-all flex items-center gap-2 active:scale-95 disabled:opacity-60"
            >
              {isCancelling ? (
                <>
                  <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                  <span>Đang hủy &amp; tạo phiếu hoàn...</span>
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-base leading-none">cancel</span>
                  <span>Xác nhận hủy &amp; Yêu cầu hoàn tiền</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

/* ─── OrderPaymentBreakdown (Chi Tiết Thanh Toán & Từng Mã Voucher) ────────── */
const OrderPaymentBreakdown = ({ order, items }) => {
  const orderItems = items || order.ChiTietDonHang || order.chitietdonhang || order.items || [];
  const subtotal = orderItems.reduce(
    (sum, it) => sum + Number(it.TongGia ?? Number(it.DonGia || 0) * Number(it.SoLuong || 0)),
    0
  );
  const shippingFee = Number(order.PhiShip || 0);
  const appliedVouchers =
    Array.isArray(order.vouchers) && order.vouchers.length > 0
      ? order.vouchers
      : Array.isArray(order.appliedVouchers)
      ? order.appliedVouchers
      : [];
  const voucherSum = appliedVouchers.reduce((sum, v) => sum + Number(v.SoTienGiam || 0), 0);
  const totalDiscount = Math.max(Number(order.SoTienGiam || 0), voucherSum);

  return (
    <div className="space-y-2 text-xs">
      <div className="flex justify-between text-on-surface-variant">
        <span>Tổng tiền hàng ({orderItems.length} sản phẩm):</span>
        <span className="font-semibold text-on-surface">{formatVND(subtotal)}</span>
      </div>

      <div className="flex justify-between text-on-surface-variant">
        <span>Phí vận chuyển:</span>
        <span className={`font-semibold ${shippingFee === 0 ? 'text-emerald-600' : 'text-on-surface'}`}>
          {shippingFee === 0 ? 'Miễn phí (0 ₫)' : formatVND(shippingFee)}
        </span>
      </div>

      {appliedVouchers.length > 0 ? (
        <div className="space-y-1.5 pt-1.5 border-t border-surface-container/70">
          {appliedVouchers.map((v, idx) => {
            const isShip = v.NhomVoucher === 'FreeShip' || v.LoaiGiam === 'freeship';
            const discountAmount = Number(v.SoTienGiam || 0);
            return (
              <div
                key={v.MaVoucher || v.Code || idx}
                className="flex items-center justify-between gap-2"
              >
                <span className="flex items-center gap-1.5 text-on-surface-variant min-w-0">
                  <span
                    className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold border shrink-0 ${
                      isShip
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-blue-50 text-blue-700 border-blue-200'
                    }`}
                  >
                    {v.Code || `#${v.MaVoucher}`}
                  </span>
                  <span className="truncate">
                    {isShip ? 'Freeship (Giảm phí ship)' : 'Voucher giảm giá đơn'}:
                  </span>
                </span>
                <span className={`font-semibold shrink-0 ${isShip ? 'text-emerald-600' : 'text-error'}`}>
                  -{formatVND(discountAmount)}
                </span>
              </div>
            );
          })}
          <div className="flex justify-between pt-1 border-t border-dashed border-surface-container">
            <span className="text-on-surface-variant font-medium">Tổng giảm giá:</span>
            <span className="font-bold text-error">
              {totalDiscount > 0 ? `-${formatVND(totalDiscount)}` : '0 ₫'}
            </span>
          </div>
        </div>
      ) : (
        <div className="flex justify-between text-on-surface-variant">
          <span>Tổng giảm giá:</span>
          <span className={`font-semibold ${totalDiscount > 0 ? 'text-error' : 'text-on-surface'}`}>
            {totalDiscount > 0 ? `-${formatVND(totalDiscount)}` : '0 ₫'}
          </span>
        </div>
      )}

      <div className="flex justify-between items-baseline pt-2 border-t border-surface-container text-sm font-bold">
        <span className="text-on-surface">Tổng thanh toán:</span>
        <span className="text-primary text-base font-extrabold">{formatVND(order.TongTien)}</span>
      </div>
    </div>
  );
};

/* ─── OrderAccordionDetail (Khung Chi Tiết Mở Rộng Ngay Dưới Thẻ Đơn Hàng) ── */
const OrderAccordionDetail = ({ order, user }) => {
  if (!order) return null;

  const items = order.ChiTietDonHang || order.chitietdonhang || order.items || [];

  return (
    <div className="mt-2 pt-4 border-t border-surface-container space-y-4 animate-fade-in">
      {/* 1. Stepper Timeline 5 bước */}
      <OrderTimelineStepper status={order.TrangThaiDonHang} />

      {/* 2. Danh sách sản phẩm biến thể chi tiết */}
      <div className="rounded-2xl border border-surface-container bg-surface-container-low/50 p-4 space-y-3">
        <h4 className="font-bold text-on-surface text-xs uppercase tracking-wider flex items-center gap-1.5">
          <span className="material-symbols-outlined text-sm text-primary">shopping_bag</span>
          Chi tiết sản phẩm biến thể ({items.length})
        </h4>
        <div className="rounded-xl border border-surface-container overflow-hidden divide-y divide-surface-container bg-surface-container-lowest">
          {items.map((it, idx) => {
            const itemImg = getOrderItemImage(it);
            return (
              <div
                key={it.MaChiTietDonHang || idx}
                className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-surface-container-low/40 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-14 h-14 rounded-xl bg-surface-container-low border border-surface-container overflow-hidden shrink-0 flex items-center justify-center p-1">
                    {itemImg ? (
                      <img
                        src={itemImg}
                        alt={it.TenSanPham || 'Sản phẩm'}
                        className="w-full h-full object-contain"
                        onError={(e) => { e.currentTarget.style.display = 'none'; }}
                      />
                    ) : (
                      <span className="material-symbols-outlined text-2xl text-outline">devices</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <Link
                      to={it.MaSanPham ? `/products/${it.MaSanPham}` : '#'}
                      className="font-semibold text-on-surface hover:text-primary transition-colors text-xs sm:text-sm line-clamp-1"
                    >
                      {it.TenSanPham || 'Sản phẩm SmartZone'}
                    </Link>
                    <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-md">
                        Màu: {it.MauSac || 'N/A'}
                      </span>
                      <span className="text-[11px] font-semibold text-on-surface-variant bg-surface-container px-2 py-0.5 rounded-md">
                        Dung lượng: {it.DungLuong || 'N/A'}
                      </span>
                      <span className="text-[11px] font-bold text-on-surface bg-surface-container-low px-2 py-0.5 rounded-md">
                        SL: x{it.SoLuong}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0 self-end sm:self-center">
                  <div className="font-bold text-primary text-xs sm:text-sm">
                    {formatVND(it.TongGia ?? Number(it.DonGia || 0) * Number(it.SoLuong || 0))}
                  </div>
                  <div className="text-[11px] text-on-surface-variant mt-0.5">
                    Đơn giá: {formatVND(it.DonGia)} &times; {it.SoLuong}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Grid 2 Thẻ: Thông tin nhận hàng & Chi tiết thanh toán / Voucher */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded-2xl bg-surface-container-low/60 border border-surface-container space-y-2 text-xs">
          <div className="flex items-center justify-between pb-1.5 border-b border-surface-container">
            <h4 className="font-bold text-on-surface uppercase tracking-wider flex items-center gap-1.5">
              <span className="material-symbols-outlined text-sm text-primary">home_pin</span>
              Thông tin nhận hàng
            </h4>
            <span className="px-2 py-0.5 bg-secondary-fixed text-on-secondary-fixed-variant text-[10px] rounded-full font-bold">
              {order.PhuongThucThanhToan || 'COD'}
            </span>
          </div>
          <p>
            <span className="text-on-surface-variant">Người nhận:</span>{' '}
            <strong className="text-on-surface">{order.TenNguoiNhan || user?.HoTen || 'Khách hàng'}</strong>
          </p>
          <p>
            <span className="text-on-surface-variant">Số điện thoại:</span>{' '}
            <strong className="text-on-surface font-mono">{order.SoDienThoai || user?.SoDienThoai || 'Chưa cập nhật'}</strong>
          </p>
          <p>
            <span className="text-on-surface-variant">Địa chỉ:</span>{' '}
            <span className="text-on-surface">{order.DiaChiGiaoHang || 'Tại cửa hàng'}</span>
          </p>
          {order.GhiChu && (
            <p className="pt-1 border-t border-surface-container italic text-on-surface-variant">
              Ghi chú: {order.GhiChu}
            </p>
          )}
        </div>

        <div className="p-4 rounded-2xl bg-surface-container-low/60 border border-surface-container space-y-2.5">
          <h4 className="font-bold text-on-surface text-xs uppercase tracking-wider flex items-center gap-1.5 pb-1.5 border-b border-surface-container">
            <span className="material-symbols-outlined text-sm text-emerald-600">payments</span>
            Thanh toán &amp; Voucher đã áp dụng
          </h4>
          <OrderPaymentBreakdown order={order} items={items} />
        </div>
      </div>

      {/* 4. Thông tin giao hàng từ Shipper (nếu có) */}
      {(order.TenShipper || order.NgayGiaoThanhCong || order.AnhBangChungGiao) && (
        <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
          <div className="space-y-1.5">
            <h4 className="font-bold text-emerald-900 uppercase tracking-wider flex items-center gap-1.5">
              <span className="material-symbols-outlined text-sm text-emerald-600">local_shipping</span>
              Thông tin vận chuyển &amp; Giao nhận
            </h4>
            {order.TenShipper && (
              <p className="text-emerald-900">
                <span className="text-emerald-700">Nhân viên giao hàng:</span>{' '}
                <strong>{order.TenShipper}</strong>
                {order.SoDienThoaiShipper ? ` (${order.SoDienThoaiShipper})` : ''}
              </p>
            )}
            {order.NgayGiaoThanhCong && (
              <p className="text-emerald-900">
                <span className="text-emerald-700">Thời gian giao thành công:</span>{' '}
                <strong>{formatDateTime(order.NgayGiaoThanhCong)}</strong>
              </p>
            )}
          </div>
          {order.AnhBangChungGiao && (
            <a
              href={order.AnhBangChungGiao}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2.5 p-2 rounded-xl bg-white border border-emerald-200 hover:border-emerald-400 transition-colors shrink-0"
            >
              <img
                src={order.AnhBangChungGiao}
                alt="Bằng chứng giao hàng"
                className="w-12 h-12 rounded-lg object-cover border border-emerald-100"
              />
              <span className="font-semibold text-emerald-700 pr-1">Xem ảnh giao hàng</span>
            </a>
          )}
        </div>
      )}
    </div>
  );
};

/* ─── ReturnRequestModal (Modal Yêu Cầu Đổi Trả / Bảo Hành) ───────────────── */
const ReturnRequestModal = ({ isOpen, onClose, order, onSubmitSuccess }) => {
  const items = useMemo(
    () => (order ? order.ChiTietDonHang || order.chitietdonhang || [] : []),
    [order]
  );

  const isCOD = useMemo(() => {
    if (!order) return false;
    if (typeof order.isCOD === 'boolean') return order.isCOD;
    const method = String(
      order.PhuongThucThanhToan ||
      order.phuongThucThanhToan ||
      order.paymentMethod ||
      'COD'
    ).toUpperCase();
    return !method.includes('VNPAY') && !method.includes('VN PAY') && !method.includes('ZALO');
  }, [order]);

  const [selectedProductId, setSelectedProductId] = useState('');
  const [selectedReason, setSelectedReason] = useState(RETURN_REASONS[0]);
  const [description, setDescription] = useState('');
  const [proofImage, setProofImage] = useState(null); // { file, previewUrl, name, size }
  const [qrImage, setQrImage] = useState(null);       // { file, previewUrl, name, size }
  const [fieldErrors, setFieldErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const proofInputRef = useRef(null);
  const qrInputRef = useRef(null);
  const proofRef = useRef(null);
  const qrRef = useRef(null);

  useEffect(() => {
    proofRef.current = proofImage;
  }, [proofImage]);

  useEffect(() => {
    qrRef.current = qrImage;
  }, [qrImage]);

  const cleanupPreviews = useCallback(() => {
    if (proofRef.current?.previewUrl) {
      URL.revokeObjectURL(proofRef.current.previewUrl);
    }
    if (qrRef.current?.previewUrl) {
      URL.revokeObjectURL(qrRef.current.previewUrl);
    }
  }, []);

  useEffect(() => {
    return () => {
      cleanupPreviews();
    };
  }, [cleanupPreviews]);

  useEffect(() => {
    if (isOpen && order) {
      const firstItem = items[0];
      setSelectedProductId(firstItem?.MaSanPham ? String(firstItem.MaSanPham) : '');
      setSelectedReason(RETURN_REASONS[0]);
      setDescription('');
      setFieldErrors({});
      setFormError('');
      setIsSubmitting(false);

      if (proofRef.current?.previewUrl) {
        URL.revokeObjectURL(proofRef.current.previewUrl);
      }
      if (qrRef.current?.previewUrl) {
        URL.revokeObjectURL(qrRef.current.previewUrl);
      }
      setProofImage(null);
      setQrImage(null);

      if (proofInputRef.current) proofInputRef.current.value = '';
      if (qrInputRef.current) qrInputRef.current.value = '';
    }
  }, [isOpen, order, items]);

  if (!isOpen || !order) return null;

  const handleProofSelected = (file) => {
    if (!file) return;
    if (!file.type || !file.type.startsWith('image/')) {
      toast.error(`File "${file.name}" không phải định dạng ảnh hợp lệ.`);
      return;
    }
    if (file.size > MAX_RETURN_PROOF_SIZE_BYTES) {
      toast.error(`Ảnh "${file.name}" vượt quá giới hạn 10MB.`);
      return;
    }

    if (proofImage?.previewUrl) {
      URL.revokeObjectURL(proofImage.previewUrl);
    }

    setProofImage({
      file,
      previewUrl: URL.createObjectURL(file),
      name: file.name,
      size: file.size,
    });
    setFieldErrors((prev) => ({ ...prev, proofImage: '' }));
    if (proofInputRef.current) proofInputRef.current.value = '';
  };

  const handleRemoveProof = () => {
    if (proofImage?.previewUrl) {
      URL.revokeObjectURL(proofImage.previewUrl);
    }
    setProofImage(null);
    if (proofInputRef.current) proofInputRef.current.value = '';
  };

  const handleQrSelected = (file) => {
    if (!file) return;
    if (!file.type || !file.type.startsWith('image/')) {
      toast.error(`File "${file.name}" không phải định dạng ảnh hợp lệ.`);
      return;
    }
    if (file.size > MAX_RETURN_PROOF_SIZE_BYTES) {
      toast.error(`Ảnh "${file.name}" vượt quá giới hạn 10MB.`);
      return;
    }

    if (qrImage?.previewUrl) {
      URL.revokeObjectURL(qrImage.previewUrl);
    }

    setQrImage({
      file,
      previewUrl: URL.createObjectURL(file),
      name: file.name,
      size: file.size,
    });
    setFieldErrors((prev) => ({ ...prev, qrImage: '' }));
    if (qrInputRef.current) qrInputRef.current.value = '';
  };

  const handleRemoveQr = () => {
    if (qrImage?.previewUrl) {
      URL.revokeObjectURL(qrImage.previewUrl);
    }
    setQrImage(null);
    if (qrInputRef.current) qrInputRef.current.value = '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    const errors = {};
    const trimmedDesc = description.trim();

    // 1. Bắt buộc nhập Mô tả chi tiết lỗi (tối thiểu 10 ký tự)
    if (!trimmedDesc) {
      errors.description = 'Vui lòng nhập mô tả chi tiết lỗi (tối thiểu 10 ký tự)';
    } else if (trimmedDesc.length < 10) {
      errors.description = `Mô tả chi tiết lỗi phải có ít nhất 10 ký tự (hiện có ${trimmedDesc.length}/10 ký tự)`;
    }

    // 2. Bắt buộc chọn Ảnh minh họa lỗi
    if (!proofImage?.file) {
      errors.proofImage = 'Vui lòng chọn ảnh minh họa lỗi';
    }

    // 3. Với đơn COD: Bắt buộc chọn Ảnh mã QR ngân hàng nhận hoàn tiền
    if (isCOD && !qrImage?.file) {
      errors.qrImage = 'Đơn hàng COD bắt buộc phải tải lên ảnh mã QR ngân hàng nhận hoàn tiền';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      toast.error('Vui lòng kiểm tra và hoàn thiện các trường bắt buộc');
      return;
    }

    const finalLyDo =
      selectedReason === 'Lý do khác'
        ? trimmedDesc
        : `${selectedReason} — ${trimmedDesc}`;

    const formData = new FormData();
    formData.append('maDonHang', String(order.MaDonHang));
    if (selectedProductId) {
      formData.append('maSanPham', String(selectedProductId));
    }
    formData.append('lyDo', finalLyDo);
    formData.append('moTa', trimmedDesc);
    formData.append('hinhAnhProof', proofImage.file);

    if (isCOD && qrImage?.file) {
      formData.append('anhQRHoanTien', qrImage.file);
    }

    setIsSubmitting(true);
    try {
      const res = await api.post('/user/returns', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
        timeout: 30000,
      });

      if (res.data?.success) {
        toast.success(res.data?.message || 'Gửi yêu cầu đổi trả thành công!');
        cleanupPreviews();
        setProofImage(null);
        setQrImage(null);
        if (onSubmitSuccess) {
          onSubmitSuccess(order.MaDonHang, res.data.data);
        }
        onClose();
      } else {
        const msg = res.data?.message || 'Không thể gửi yêu cầu đổi trả.';
        setFormError(msg);
        toast.error(msg);
      }
    } catch (error) {
      const msg =
        error.response?.data?.message ||
        'Gửi yêu cầu đổi trả thất bại. Vui lòng thử lại!';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="return-request-modal-title"
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-fade-in"
      onClick={() => !isSubmitting && onClose()}
    >
      <div
        className="relative w-full max-w-xl bg-surface-container-lowest border border-surface-container rounded-3xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-surface-container flex items-center justify-between bg-gradient-to-r from-orange-50 via-surface-container-lowest to-surface-container-low shrink-0">
          <div>
            <div className="flex items-center gap-2 mb-1.5 flex-wrap">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-orange-700 bg-orange-500/15 border border-orange-500/20 px-2.5 py-0.5 rounded-full">
                <span className="material-symbols-outlined text-sm leading-none">assignment_return</span>
                Đơn hàng #{formatOrderCode(order.MaDonHang, order.NgayMuaHang)}
              </span>
              {isCOD ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 bg-amber-500/15 border border-amber-500/25 px-2 py-0.5 rounded-full">
                  <span className="material-symbols-outlined text-xs leading-none">payments</span>
                  Thanh toán COD
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 bg-emerald-500/15 border border-emerald-500/25 px-2 py-0.5 rounded-full">
                  <span className="material-symbols-outlined text-xs leading-none">credit_card</span>
                  {order.PhuongThucThanhToan || 'Thanh toán Online'}
                </span>
              )}
            </div>
            <h3
              id="return-request-modal-title"
              className="font-title-card text-title-card font-bold text-on-surface"
            >
              Yêu cầu Đổi trả / Bảo hành
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Đóng modal yêu cầu đổi trả"
            className="p-2 rounded-xl text-outline hover:text-on-surface hover:bg-surface-container transition-colors disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-xl leading-none">close</span>
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto p-6 space-y-5 custom-scrollbar">
            {/* 1. Chọn sản phẩm trong đơn */}
            {items.length > 0 && (
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                  Sản phẩm cần đổi trả / bảo hành
                </label>
                <div className="space-y-2">
                  {items.map((item, idx) => {
                    const itemProdId = String(item.MaSanPham || '');
                    const isChecked = selectedProductId === itemProdId;
                    const itemImg = getOrderItemImage(item);
                    return (
                      <label
                        key={item.MaChiTietDonHang || idx}
                        className={`flex items-center gap-3 p-3 rounded-2xl border transition-all cursor-pointer ${
                          isChecked
                            ? 'border-primary bg-primary-fixed/25 shadow-xs'
                            : 'border-surface-container bg-surface-container-low/60 hover:bg-surface-container-low'
                        }`}
                      >
                        <input
                          type="radio"
                          name="returnProductId"
                          value={itemProdId}
                          checked={isChecked}
                          onChange={(e) => setSelectedProductId(e.target.value)}
                          disabled={isSubmitting}
                          className="accent-primary w-4 h-4 shrink-0"
                        />
                        <div className="w-12 h-12 rounded-xl bg-surface-container-lowest border border-surface-container p-1 shrink-0 flex items-center justify-center">
                          {itemImg ? (
                            <img
                              src={itemImg}
                              alt={item.TenSanPham || 'Sản phẩm'}
                              className="w-full h-full object-contain"
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                              }}
                            />
                          ) : (
                            <span className="material-symbols-outlined text-outline text-lg">
                              phone_iphone
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-on-surface truncate">
                            {item.TenSanPham || 'Sản phẩm SmartZone'}
                          </p>
                          <p className="text-xs text-on-surface-variant mt-0.5">
                            {item.MauSac || 'Tiêu chuẩn'} · {item.DungLuong || 'Tiêu chuẩn'} · SL: x{item.SoLuong}
                          </p>
                        </div>
                        <span className="text-xs font-bold text-primary shrink-0">
                          {formatVND(item.TongGia || item.DonGia * item.SoLuong)}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 2. Chọn lý do đổi trả */}
            <div className="space-y-2">
              <label
                htmlFor="return-reason-select"
                className="block text-xs font-bold uppercase tracking-wider text-on-surface-variant"
              >
                Lý do đổi trả / bảo hành <span className="text-error">*</span>
              </label>
              <select
                id="return-reason-select"
                value={selectedReason}
                onChange={(e) => {
                  setSelectedReason(e.target.value);
                  setFormError('');
                }}
                disabled={isSubmitting}
                className="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant/60 bg-surface-container-lowest text-sm font-medium text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all"
              >
                {RETURN_REASONS.map((reason) => (
                  <option key={reason} value={reason}>
                    {reason}
                  </option>
                ))}
              </select>
            </div>

            {/* 3. Mô tả chi tiết lỗi (Bắt buộc tối thiểu 10 ký tự) */}
            <div className="space-y-1.5">
              <label
                htmlFor="return-description-input"
                className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-on-surface-variant"
              >
                <span>
                  Mô tả chi tiết lỗi <span className="text-error">*</span>
                </span>
                <span className={`text-[11px] font-medium ${description.trim().length >= 10 ? 'text-emerald-600' : 'text-outline'}`}>
                  {description.trim().length}/500 (tối thiểu 10 ký tự)
                </span>
              </label>
              <textarea
                id="return-description-input"
                rows={3}
                value={description}
                onChange={(e) => {
                  const val = e.target.value.slice(0, 500);
                  setDescription(val);
                  setFormError('');
                  if (fieldErrors.description && val.trim().length >= 10) {
                    setFieldErrors((prev) => ({ ...prev, description: '' }));
                  }
                }}
                disabled={isSubmitting}
                placeholder="Mô tả chi tiết tình trạng lỗi (ví dụ: máy không lên nguồn, sọc màn hình, liệt cảm ứng góc phải...) để kỹ thuật viên kiểm định nhanh chóng."
                className={`w-full border rounded-xl p-3 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 transition-all resize-none ${
                  fieldErrors.description
                    ? 'border-error bg-error-container/10 focus:ring-error/30 focus:border-error'
                    : 'border-outline-variant/60 bg-surface-container-low/50 focus:ring-primary/30 focus:bg-surface-container-lowest focus:border-primary'
                }`}
              />
              {fieldErrors.description && (
                <p className="text-xs text-error font-medium flex items-center gap-1.5 pt-0.5 animate-fade-in">
                  <span className="material-symbols-outlined text-sm leading-none shrink-0">error</span>
                  <span>{fieldErrors.description}</span>
                </p>
              )}
            </div>

            {/* 4. Chọn ảnh minh họa lỗi (Bắt buộc) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                  Ảnh minh họa lỗi <span className="text-error">*</span>
                </label>
                <span className="text-xs font-semibold text-outline">
                  Tối đa 10MB (JPG, PNG, WEBP)
                </span>
              </div>

              {!proofImage ? (
                <div
                  onClick={() => !isSubmitting && proofInputRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (!isSubmitting && e.dataTransfer.files?.[0]) {
                      handleProofSelected(e.dataTransfer.files[0]);
                    }
                  }}
                  className={`border-2 border-dashed rounded-2xl p-5 text-center cursor-pointer transition-all group ${
                    fieldErrors.proofImage
                      ? 'border-error/70 bg-error-container/10 hover:border-error'
                      : 'border-primary/35 hover:border-primary bg-primary-fixed/15 hover:bg-primary-fixed/25'
                  }`}
                >
                  <div className={`w-11 h-11 mx-auto mb-2 rounded-2xl flex items-center justify-center group-hover:scale-105 transition-transform ${
                    fieldErrors.proofImage ? 'bg-error/15 text-error' : 'bg-primary/10 text-primary'
                  }`}>
                    <span className="material-symbols-outlined text-2xl leading-none">
                      add_photo_alternate
                    </span>
                  </div>
                  <p className="text-sm font-bold text-on-surface">
                    Bấm để chọn ảnh minh họa lỗi hoặc kéo thả vào đây
                  </p>
                  <p className="text-xs text-on-surface-variant mt-1">
                    Chụp rõ vết trầy xước, tem vỡ, màn hình hoặc phụ kiện đi kèm
                  </p>
                </div>
              ) : (
                <div className="relative flex items-center gap-3 p-3 rounded-2xl border border-surface-container bg-surface-container-low/70 shadow-xs">
                  <div className="w-16 h-16 rounded-xl overflow-hidden bg-surface-container shrink-0 border border-surface-container">
                    <img
                      src={proofImage.previewUrl}
                      alt="Ảnh minh họa lỗi"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-emerald-600 text-sm leading-none">
                        check_circle
                      </span>
                      <p className="text-xs font-bold text-on-surface truncate">
                        {proofImage.name || 'Ảnh minh họa lỗi'}
                      </p>
                    </div>
                    <p className="text-[11px] text-on-surface-variant mt-0.5">
                      {proofImage.size ? `${(proofImage.size / (1024 * 1024)).toFixed(2)} MB` : 'Đã chọn'} · Sẵn sàng gửi
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => !isSubmitting && proofInputRef.current?.click()}
                      disabled={isSubmitting}
                      className="px-2.5 py-1 text-xs font-semibold text-primary hover:bg-primary/10 rounded-lg transition-colors"
                    >
                      Đổi ảnh
                    </button>
                    <button
                      type="button"
                      onClick={handleRemoveProof}
                      disabled={isSubmitting}
                      title="Xóa ảnh"
                      className="w-7 h-7 rounded-lg text-outline hover:text-error hover:bg-error-container/20 flex items-center justify-center transition-colors"
                    >
                      <span className="material-symbols-outlined text-base leading-none">delete</span>
                    </button>
                  </div>
                </div>
              )}

              <input
                ref={proofInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => {
                  if (e.target.files?.[0]) {
                    handleProofSelected(e.target.files[0]);
                  }
                }}
                disabled={isSubmitting}
                className="hidden"
              />

              {fieldErrors.proofImage && (
                <p className="text-xs text-error font-medium flex items-center gap-1.5 pt-0.5 animate-fade-in">
                  <span className="material-symbols-outlined text-sm leading-none shrink-0">error</span>
                  <span>{fieldErrors.proofImage}</span>
                </p>
              )}
            </div>

            {/* 5. Khung upload Ảnh mã QR ngân hàng nhận hoàn tiền (Bắt buộc với đơn COD) */}
            {isCOD && (
              <div className="space-y-2 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-amber-700 text-lg leading-none shrink-0">
                    qr_code_2
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <label className="text-xs font-bold uppercase tracking-wider text-amber-950">
                        Ảnh mã QR ngân hàng nhận hoàn tiền <span className="text-error">*</span>
                      </label>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-200/90 text-amber-900 border border-amber-300">
                        Đơn hàng COD
                      </span>
                    </div>
                    <p className="text-[11px] text-amber-800/90 mt-0.5">
                      Đơn thanh toán khi nhận hàng (COD) cần cung cấp mã QR ngân hàng để shop chuyển khoản hoàn tiền sau kiểm định.
                    </p>
                  </div>
                </div>

                {!qrImage ? (
                  <div
                    onClick={() => !isSubmitting && qrInputRef.current?.click()}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (!isSubmitting && e.dataTransfer.files?.[0]) {
                        handleQrSelected(e.dataTransfer.files[0]);
                      }
                    }}
                    className={`border-2 border-dashed rounded-2xl p-4 text-center cursor-pointer transition-all group bg-surface-container-lowest/80 ${
                      fieldErrors.qrImage
                        ? 'border-error bg-error-container/10 hover:border-error'
                        : 'border-amber-400 hover:border-amber-600 hover:bg-amber-100/40'
                    }`}
                  >
                    <div className={`w-10 h-10 mx-auto mb-1.5 rounded-xl flex items-center justify-center group-hover:scale-105 transition-transform ${
                      fieldErrors.qrImage ? 'bg-error/15 text-error' : 'bg-amber-500/15 text-amber-700'
                    }`}>
                      <span className="material-symbols-outlined text-2xl leading-none">
                        qr_code_scanner
                      </span>
                    </div>
                    <p className="text-xs font-bold text-on-surface">
                      Tải lên ảnh mã QR ngân hàng nhận hoàn tiền
                    </p>
                    <p className="text-[11px] text-on-surface-variant mt-0.5">
                      Hỗ trợ ảnh QR VietQR, MoMo, ZaloPay hoặc hình chụp mã QR tài khoản ngân hàng
                    </p>
                  </div>
                ) : (
                  <div className="relative flex items-center gap-3 p-3 rounded-xl border border-amber-300 bg-surface-container-lowest shadow-xs">
                    <div className="w-16 h-16 rounded-lg overflow-hidden bg-white shrink-0 border border-surface-container flex items-center justify-center p-1">
                      <img
                        src={qrImage.previewUrl}
                        alt="Mã QR nhận hoàn tiền"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-emerald-600 text-sm leading-none">
                          check_circle
                        </span>
                        <p className="text-xs font-bold text-on-surface truncate">
                          {qrImage.name || 'Ảnh mã QR hoàn tiền'}
                        </p>
                      </div>
                      <p className="text-[11px] text-on-surface-variant mt-0.5">
                        {qrImage.size ? `${(qrImage.size / (1024 * 1024)).toFixed(2)} MB` : 'Đã chọn'} · Đã sẵn sàng
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => !isSubmitting && qrInputRef.current?.click()}
                        disabled={isSubmitting}
                        className="px-2.5 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100 rounded-lg transition-colors"
                      >
                        Đổi ảnh
                      </button>
                      <button
                        type="button"
                        onClick={handleRemoveQr}
                        disabled={isSubmitting}
                        title="Xóa mã QR"
                        className="w-7 h-7 rounded-lg text-outline hover:text-error hover:bg-error-container/20 flex items-center justify-center transition-colors"
                      >
                        <span className="material-symbols-outlined text-base leading-none">delete</span>
                      </button>
                    </div>
                  </div>
                )}

                <input
                  ref={qrInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    if (e.target.files?.[0]) {
                      handleQrSelected(e.target.files[0]);
                    }
                  }}
                  disabled={isSubmitting}
                  className="hidden"
                />

                {fieldErrors.qrImage && (
                  <p className="text-xs text-error font-medium flex items-center gap-1.5 pt-0.5 animate-fade-in">
                    <span className="material-symbols-outlined text-sm leading-none shrink-0">error</span>
                    <span>{fieldErrors.qrImage}</span>
                  </p>
                )}
              </div>
            )}

            {formError && (
              <div className="p-3 rounded-xl bg-error-container/25 border border-error/25 text-error text-xs font-medium flex items-center gap-2">
                <span className="material-symbols-outlined text-base leading-none shrink-0">
                  error
                </span>
                <span>{formError}</span>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-6 py-4 border-t border-surface-container bg-surface-container-low/60 flex items-center justify-end gap-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-5 py-2.5 rounded-xl font-body-md text-body-md font-semibold text-on-surface-variant hover:text-on-surface bg-surface-container-lowest border border-surface-container hover:bg-surface-container transition-colors disabled:opacity-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 rounded-xl font-body-md text-body-md font-bold text-white bg-orange-600 hover:bg-orange-700 shadow-sm transition-all flex items-center gap-2 active:scale-95 disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                  <span>Đang gửi yêu cầu...</span>
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-base leading-none">send</span>
                  <span>Gửi yêu cầu đổi trả</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

/* ─── EmptyOrderState ────────────────────────────────────────────────────── */
const EmptyOrderState = ({ activeTab }) => {
  const currentTab = ORDER_TABS.find((t) => t.id === activeTab);
  const tabLabel = currentTab ? currentTab.label : 'mục này';

  return (
    <div className="bg-surface-container-lowest rounded-3xl shadow-sm p-unit-xl flex flex-col items-center justify-center text-center py-unit-3xl border border-surface-container/50">
      <div className="w-16 h-16 rounded-2xl bg-surface-container-high flex items-center justify-center text-primary mb-unit-sm shadow-sm">
        <span className="material-symbols-outlined text-3xl">inbox</span>
      </div>
      <h3 className="font-title-card text-title-card text-on-surface font-bold mb-unit-2xs">
        Không có đơn hàng nào
      </h3>
      <p className="font-body-sm text-body-sm text-on-surface-variant max-w-md mb-unit-md">
        {activeTab === 'ALL'
          ? 'Bạn chưa có đơn hàng nào trong tài khoản. Hãy khám phá ngay các sản phẩm công nghệ chính hãng mới nhất tại SmartZone!'
          : `Hiện tại bạn không có đơn hàng nào ở trạng thái "${tabLabel}".`}
      </p>
      {activeTab === 'ALL' && (
        <Link
          to="/products"
          className="inline-flex items-center gap-unit-xs px-unit-lg py-unit-xs bg-primary text-on-primary font-body-md text-body-md font-bold rounded-xl hover:bg-primary-container transition-all shadow-sm active:scale-95"
        >
          <span className="material-symbols-outlined leading-none">storefront</span>
          <span>Mua sắm ngay</span>
          <span className="material-symbols-outlined leading-none">arrow_forward</span>
        </Link>
      )}
    </div>
  );
};

/* ─── Main Component: OrderHistoryPage ───────────────────────────────────── */
const OrderHistoryPage = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { fetchCart } = useCart();
  const [searchParams, setSearchParams] = useSearchParams();

  const currentTabParam = (searchParams.get('tab') || 'ALL').toUpperCase();
  const validTab = ORDER_TABS.some((t) => t.id === currentTabParam) ? currentTabParam : 'ALL';

  const [activeTab, setActiveTab] = useState(validTab);
  const [orders, setOrders] = useState([]);
  const [allOrdersForCounts, setAllOrdersForCounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [returnTargetOrder, setReturnTargetOrder] = useState(null);
  const [copiedCode, setCopiedCode] = useState(null);
  const [reorderingOrderId, setReorderingOrderId] = useState(null);
  const [retryingPaymentOrderId, setRetryingPaymentOrderId] = useState(null);
  const [reviewOrder, setReviewOrder] = useState(null);
  const [cancelTargetOrder, setCancelTargetOrder] = useState(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [expandedOrderIds, setExpandedOrderIds] = useState([]);

  const historySectionRef = useRef(null);
  const isFetchingRef = useRef(false);
  const latestRequestIdRef = useRef(0);

  useEffect(() => {
    setActiveTab(validTab);
    setCurrentPage(1);
  }, [validTab]);

  /* ── 1. Fetch Toàn Bộ Danh Sách Đơn Hàng (Đồng bộ mọi trạng thái Kho & Đổi trả) ── */
  const fetchOrders = useCallback(async ({ silent = false, force = false } = {}) => {
    if (silent && !force && isFetchingRef.current) {
      return;
    }

    const requestId = ++latestRequestIdRef.current;
    isFetchingRef.current = true;

    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    try {
      const res = await api.get('/orders', { params: { tab: 'ALL' } });
      if (requestId !== latestRequestIdRef.current) return;

      if (res.data?.success) {
        const fetchedList = res.data.data || [];
        setOrders(fetchedList);
        setAllOrdersForCounts(fetchedList);
      } else if (!silent) {
        setOrders([]);
        setAllOrdersForCounts([]);
      }
    } catch (error) {
      if (requestId !== latestRequestIdRef.current) return;
      if (!silent) {
        toast.error(error.response?.data?.message || 'Không thể tải danh sách đơn hàng. Vui lòng thử lại!');
        setOrders([]);
      }
    } finally {
      if (requestId === latestRequestIdRef.current) {
        isFetchingRef.current = false;
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchOrders({ force: true });
  }, [fetchOrders]);

  // Tự động đồng bộ trạng thái ngay lập tức khi có thao tác từ Kho/Admin hoặc khi quay lại tab
  useEffect(() => {
    const handleSyncTrigger = () => {
      fetchOrders({ silent: true, force: true });
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        fetchOrders({ silent: true, force: true });
      }
    };

    const unsubscribe = subscribeOrderStatusChanges(() => {
      fetchOrders({ silent: true, force: true });
    });

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchOrders({ silent: true });
      }
    }, 5000);

    window.addEventListener('focus', handleSyncTrigger);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      unsubscribe();
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleSyncTrigger);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [fetchOrders]);

  // Khóa cuộn body khi có bất kỳ modal nào đang mở
  useEffect(() => {
    const hasOpenModal = !!(returnTargetOrder || reviewOrder || cancelTargetOrder);
    document.body.style.overflow = hasOpenModal ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [returnTargetOrder, reviewOrder, cancelTargetOrder]);

  // Đóng modal trên cùng bằng phím Escape
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (returnTargetOrder) {
        setReturnTargetOrder(null);
      } else if (cancelTargetOrder && !isCancelling) {
        setCancelTargetOrder(null);
      } else if (reviewOrder) {
        setReviewOrder(null);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [returnTargetOrder, cancelTargetOrder, isCancelling, reviewOrder]);

  const handleSelectTab = (tabId) => {
    setActiveTab(tabId);
    setSearchParams(tabId === 'ALL' ? {} : { tab: tabId.toLowerCase() });
    setExpandedOrderIds([]);
    setCurrentPage(1);
  };

  /* ── 2. Tab Counts Calculation ── */
  const tabCounts = useMemo(() => {
    const counts = {
      ALL: allOrdersForCounts.length,
      UNPAID: 0,
      PENDING: 0,
      PROCESSING: 0,
      SHIPPING: 0,
      DELIVERED: 0,
      RETURN: 0,
      CANCELLED: 0,
    };
    allOrdersForCounts.forEach((o) => {
      const key = getTabKeyForStatus(o.TrangThaiDonHang);
      if (key && counts[key] !== undefined && key !== 'ALL') {
        counts[key]++;
      }
    });
    return counts;
  }, [allOrdersForCounts]);

  /* ── 3. Lọc đơn hàng theo Tab ── */
  const tabOrders = useMemo(() => {
    if (activeTab === 'ALL') return orders;
    return orders.filter((o) => getTabKeyForStatus(o.TrangThaiDonHang) === activeTab);
  }, [orders, activeTab]);

  const filteredOrders = useMemo(() => {
    if (!searchQuery.trim()) return tabOrders;
    const q = searchQuery.toLowerCase().trim();
    return tabOrders.filter((order) => {
      const orderCode = formatOrderCode(order.MaDonHang, order.NgayMuaHang).toLowerCase();
      if (String(order.MaDonHang).includes(q) || orderCode.includes(q)) return true;
      const items = order.ChiTietDonHang || order.chitietdonhang || [];
      return items.some((it) => it.TenSanPham?.toLowerCase().includes(q));
    });
  }, [tabOrders, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / ORDERS_PER_PAGE));

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const paginatedOrders = useMemo(() => {
    const startIdx = (currentPage - 1) * ORDERS_PER_PAGE;
    return filteredOrders.slice(startIdx, startIdx + ORDERS_PER_PAGE);
  }, [filteredOrders, currentPage]);

  const handlePageChange = (nextPage) => {
    if (nextPage < 1 || nextPage > totalPages || nextPage === currentPage) return;
    setCurrentPage(nextPage);
    historySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  /* ── 4. Sao chép mã đơn ── */
  const handleCopyOrderCode = (code) => {
    if (!code) return;
    navigator.clipboard?.writeText(code);
    setCopiedCode(code);
    toast.success(`Đã sao chép mã đơn: ${code}`);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  /* ── 5. Đóng/Mở Accordion Xem Chi Tiết ngay dưới thẻ đơn hàng ── */
  const handleToggleOrderDetail = (order) => {
    const orderId = order.MaDonHang;
    const willExpand = !expandedOrderIds.includes(orderId);
    setExpandedOrderIds((prev) =>
      willExpand ? [...prev, orderId] : prev.filter((id) => id !== orderId)
    );
    if (willExpand) {
      fetchOrders({ silent: true, force: true });
    }
  };

  /* ── 7. Mua lại đơn hàng ── */
  const handleReorder = async (orderId) => {
    setReorderingOrderId(orderId);
    try {
      const res = await api.post(`/orders/${orderId}/reorder`);
      if (res.data?.success) {
        await fetchCart();
        toast.success('Đã thêm toàn bộ sản phẩm vào giỏ hàng thành công!');
        setTimeout(() => navigate('/cart'), 500);
      } else {
        toast.error(res.data?.message || 'Không thể mua lại đơn hàng này.');
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Sản phẩm hiện không khả dụng để mua lại.');
    } finally {
      setReorderingOrderId(null);
    }
  };

  /* ── 8. Thanh toán lại đơn hàng Online (ZaloPay / VNPay) khi ở trạng thái ChoThanhToan ── */
  const handleRetryPayment = async (order) => {
    if (!order || !order.MaDonHang) return;
    const orderId = order.MaDonHang;
    const methodUpper = String(order.PhuongThucThanhToan || '').toUpperCase();
    const isVnpay = methodUpper.includes('VNPAY') || methodUpper.includes('VN PAY');
    const gatewayLabel = isVnpay ? 'VNPay' : 'ZaloPay';
    const endpoint = isVnpay ? '/payment/create-vnpay' : '/payment/create-zalopay';

    setRetryingPaymentOrderId(orderId);
    toast.loading(`Đang tạo liên kết thanh toán ${gatewayLabel}...`, { id: `retry-pay-${orderId}` });

    try {
      const res = await api.post(endpoint, {
        orderId,
        amount: Number(order.TongTien) > 0 ? Number(order.TongTien) : undefined,
        orderInfo: `Thanh toan don hang #${orderId}`,
      });
      toast.dismiss(`retry-pay-${orderId}`);

      const payUrl =
        res.data?.payUrl ||
        res.data?.paymentUrl ||
        res.data?.order_url ||
        res.data?.data?.payUrl ||
        res.data?.url;

      if (res.data?.success && payUrl) {
        toast.success(`Đang chuyển hướng tới cổng thanh toán ${gatewayLabel}...`);
        window.location.href = payUrl;
      } else {
        toast.error(res.data?.message || `Không thể khởi tạo liên kết thanh toán ${gatewayLabel}.`);
      }
    } catch (error) {
      toast.dismiss(`retry-pay-${orderId}`);
      console.error('Lỗi khi thanh toán lại:', error);
      toast.error(
        error.response?.data?.message || `Không thể kết nối cổng thanh toán ${gatewayLabel}. Vui lòng thử lại!`
      );
    } finally {
      setRetryingPaymentOrderId(null);
    }
  };

  /* ── 9. Hủy đơn hàng (Phân luồng COD vs VNPay/ZaloPay đã thanh toán) ── */
  const handleCancelOrder = async (orderId, payload = null) => {
    setIsCancelling(true);
    try {
      let res;
      if (payload?.isOnlinePaid) {
        const formData = new FormData();
        formData.append('lyDo', payload.lyDo || '');
        if (payload.tenNganHang) formData.append('tenNganHang', payload.tenNganHang);
        if (payload.soTaiKhoan) formData.append('soTaiKhoan', payload.soTaiKhoan);
        if (payload.chuTaiKhoan) formData.append('chuTaiKhoan', payload.chuTaiKhoan);
        if (payload.qrFile) formData.append('anhQRHoanTien', payload.qrFile);

        res = await api.post(`/orders/${orderId}/cancel`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
          timeout: 30000,
        });
      } else {
        res = await api.post(`/orders/${orderId}/cancel`);
      }

      if (res.data?.success) {
        toast.success(
          res.data?.message ||
            (payload?.isOnlinePaid
              ? 'Đã hủy đơn và gửi yêu cầu hoàn tiền cho Admin!'
              : 'Hủy đơn hàng thành công!')
        );
        setCancelTargetOrder(null);
        handleSelectTab('CANCELLED');
        notifyOrderStatusChanged({ orderId, status: 'DaHuy', source: 'user' });
        await fetchOrders({ silent: true, force: true });
      } else {
        toast.error(res.data?.message || 'Không thể hủy đơn hàng này.');
      }
    } catch (error) {
      console.error('Lỗi khi hủy đơn hàng:', error);
      toast.error(error.response?.data?.message || 'Hủy đơn hàng thất bại. Vui lòng thử lại!');
    } finally {
      setIsCancelling(false);
    }
  };

  /* ── 9. Callback sau khi gửi Yêu cầu Đổi trả thành công ── */
  const handleReturnSuccess = async (orderId) => {
    setOrders((prev) =>
      prev.map((o) =>
        o.MaDonHang === orderId ? { ...o, TrangThaiDonHang: 'YeuCauDoiTra' } : o
      )
    );
    setAllOrdersForCounts((prev) =>
      prev.map((o) =>
        o.MaDonHang === orderId ? { ...o, TrangThaiDonHang: 'YeuCauDoiTra' } : o
      )
    );

    if (activeTab === 'DELIVERED') {
      setActiveTab('RETURN');
      setSearchParams({ tab: 'return' });
    }
    notifyOrderStatusChanged({ orderId, status: 'YeuCauDoiTra', source: 'user' });

    await fetchOrders({ silent: true, force: true });
  };

  return (
    <>
      {/* ── Order History Content (content-only, layout managed by AccountLayout) ── */}
      <div className="flex flex-col gap-unit-xl">

        {/* Status Filter Tabs */}
        <div className="bg-surface-container-lowest rounded-2xl shadow-sm p-1.5 border border-surface-container/60">
          <div className="flex items-center justify-between flex-nowrap overflow-x-auto gap-1.5">
            {ORDER_TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              const count = tabCounts[tab.id] || 0;
              return (
                <button
                  key={tab.id}
                  onClick={() => handleSelectTab(tab.id)}
                  className={`flex-auto shrink-0 justify-center px-2.5 py-2 rounded-xl text-xs leading-5 transition-all flex items-center gap-1 whitespace-nowrap ${
                    isActive
                      ? 'bg-primary-container text-on-primary-container font-bold shadow-sm'
                      : 'text-on-surface-variant font-medium hover:text-on-surface hover:bg-surface-container'
                  }`}
                  type="button"
                >
                  {isActive && (
                    <span className="material-symbols-outlined text-[16px] leading-none">
                      {tab.icon}
                    </span>
                  )}
                  <span>{tab.label}</span>
                  {isActive ? (
                    <span className="px-1.5 py-0.5 bg-on-primary-container text-primary-container text-[11px] leading-none font-bold rounded-full">
                      {count}
                    </span>
                  ) : (
                    <span className="text-xs font-semibold text-outline/90">({count})</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Loading Skeleton */}
        {loading ? (
          <div className="space-y-4">
            {[1, 2].map((n) => (
              <div
                key={n}
                className="bg-surface-container-lowest rounded-3xl p-unit-lg shadow-sm animate-pulse space-y-4"
              >
                <div className="flex justify-between items-center pb-4 border-b border-surface-container">
                  <div className="h-6 bg-surface-container rounded-lg w-48" />
                  <div className="h-6 bg-surface-container rounded-full w-28" />
                </div>
                <div className="flex gap-4 items-center py-3">
                  <div className="w-16 h-16 bg-surface-container rounded-2xl shrink-0" />
                  <div className="space-y-2 flex-1">
                    <div className="h-4 bg-surface-container rounded-md w-3/4" />
                    <div className="h-3 bg-surface-container rounded-md w-1/3" />
                  </div>
                </div>
                <div className="flex justify-between items-center pt-3 border-t border-surface-container">
                  <div className="h-4 bg-surface-container rounded-md w-40" />
                  <div className="h-8 bg-surface-container rounded-xl w-32" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredOrders.length === 0 ? (
          <EmptyOrderState activeTab={activeTab} />
        ) : (
          <>
            {/* ══════════════════════════════════════════════════════════════
                ORDERS LIST SECTION (Lọc theo các Tab trạng thái phía trên)
            ══════════════════════════════════════════════════════════════ */}
            <section
              ref={historySectionRef}
              className="flex flex-col gap-unit-md scroll-mt-24"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-unit-xs">
                  <span className="material-symbols-outlined text-on-surface leading-none">history</span>
                  <h2 className="font-headline-sm text-headline-sm text-on-surface font-bold tracking-tight">
                    Danh sách đơn hàng
                  </h2>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-body-sm text-body-sm text-on-surface-variant">
                    {totalPages > 1
                      ? `Trang ${currentPage}/${totalPages} · Tổng số ${filteredOrders.length} đơn hàng`
                      : `Tổng số ${filteredOrders.length} đơn hàng`}
                  </span>
                  <button
                    type="button"
                    onClick={() => fetchOrders({ silent: true, force: true })}
                    disabled={refreshing || loading}
                    title="Cập nhật trạng thái đơn hàng mới nhất"
                    className="px-2.5 py-1.5 rounded-xl bg-surface-container-lowest border border-surface-container hover:border-primary/40 hover:text-primary text-xs font-semibold text-on-surface-variant transition-colors flex items-center gap-1 shadow-2xs disabled:opacity-50"
                  >
                    <span
                      className={`material-symbols-outlined text-sm leading-none ${
                        refreshing ? 'animate-spin text-primary' : ''
                      }`}
                    >
                      refresh
                    </span>
                    <span>Cập nhật</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-unit-md">
                {paginatedOrders.map((order) => {
                  const orderItems = order.ChiTietDonHang || order.chitietdonhang || [];
                  const status = getStatusInfo(order.TrangThaiDonHang);
                  const isExpanded = expandedOrderIds.includes(order.MaDonHang);
                  const orderCode = formatOrderCode(order.MaDonHang, order.NgayMuaHang);

                  return (
                    <article
                      key={order.MaDonHang}
                      className={`bg-surface-container-lowest rounded-2xl shadow-sm p-unit-lg flex flex-col gap-unit-md transition-all hover:shadow-md border ${
                        isExpanded ? 'border-primary shadow-md' : 'border-surface-container/50'
                      }`}
                    >
                      {/* Header Row */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-unit-xs pb-unit-sm bg-surface-container-low/50 p-unit-sm rounded-xl">
                        <div className="flex flex-wrap items-center gap-unit-sm">
                          <div className="flex items-center gap-1">
                            <span className="font-title-card text-title-card font-bold text-on-surface font-mono">
                              #{orderCode}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyOrderCode(orderCode)}
                              title="Sao chép mã đơn"
                              className="text-outline hover:text-primary transition-colors flex items-center p-1 rounded-lg"
                            >
                              <span className="material-symbols-outlined text-sm leading-none">
                                {copiedCode === orderCode ? 'check' : 'content_copy'}
                              </span>
                            </button>
                          </div>
                          <span className="text-outline hidden sm:inline">•</span>
                          <span className="font-body-sm text-body-sm text-on-surface-variant">
                            Ngày đặt: {formatDateTime(order.NgayMuaHang)}
                          </span>
                        </div>
                        <div className="flex items-center gap-unit-xs">
                          <span className={`px-unit-sm py-1 rounded-full font-label-spec text-label-spec font-bold flex items-center gap-unit-2xs uppercase ${status.badgeClass}`}>
                            <span className="material-symbols-outlined text-xs leading-none">
                              {status.icon}
                            </span>
                            {status.label}
                          </span>
                        </div>
                      </div>

                      {/* Danh Sách Sản Phẩm Tóm Tắt */}
                      <div className="flex flex-col gap-unit-sm py-unit-xs divide-y divide-surface-container-low">
                        {orderItems.map((it, idx) => {
                          const itemImg = getOrderItemImage(it);
                          return (
                            <div
                              key={it.MaChiTietDonHang || idx}
                              className="flex flex-col md:flex-row md:items-center justify-between gap-unit-md pt-unit-xs first:pt-0"
                            >
                              <div className="flex items-center gap-unit-md min-w-0">
                                <div className="w-16 h-16 bg-surface-container-low rounded-xl p-2 shrink-0 flex items-center justify-center">
                                  {itemImg ? (
                                    <img
                                      className="h-full w-auto object-contain"
                                      src={itemImg}
                                      alt={it.TenSanPham || 'Sản phẩm'}
                                      onError={(e) => { e.target.style.display = 'none'; }}
                                    />
                                  ) : (
                                    <span className="material-symbols-outlined text-outline text-2xl">phone_iphone</span>
                                  )}
                                </div>
                                <div className="flex flex-col min-w-0">
                                  <h3 className="font-title-card text-title-card font-bold text-on-surface line-clamp-1">
                                    {it.TenSanPham || 'Sản phẩm SmartZone'}
                                  </h3>
                                  <p className="text-xs text-on-surface-variant mt-0.5">
                                    <span className="text-outline">Màu:</span> <span className="font-medium text-on-surface">{it.MauSac || 'N/A'}</span>
                                    <span className="mx-1 text-outline">·</span>
                                    <span className="text-outline">Dung lượng:</span> <span className="font-medium text-on-surface">{it.DungLuong || 'N/A'}</span>
                                    <span className="mx-1 text-outline">·</span>
                                    <span className="text-outline">Số lượng:</span> <strong className="font-medium text-on-surface">x{it.SoLuong}</strong>
                                  </p>
                                </div>
                              </div>
                              <div className="flex flex-col md:items-end justify-between self-end md:self-center shrink-0">
                                <div className="text-right">
                                  <span className="font-price-regular text-price-regular text-on-surface font-bold">
                                    {formatVND(it.TongGia || it.DonGia * it.SoLuong)}
                                  </span>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Trạng thái hoàn tiền hủy đơn Online (nếu có) */}
                      {order.refundRequest && (
                        <div
                          className={`px-3.5 py-2.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                            order.refundRequest.TrangThaiHoanTien === 'DaHoanTien'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                              : order.refundRequest.TrangThaiHoanTien === 'DangHoanTien'
                              ? 'bg-indigo-50 border-indigo-200 text-indigo-900'
                              : 'bg-amber-50 border-amber-200 text-amber-900'
                          }`}
                        >
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="material-symbols-outlined text-base leading-none shrink-0">
                              {order.refundRequest.TrangThaiHoanTien === 'DaHoanTien'
                                ? 'check_circle'
                                : order.refundRequest.TrangThaiHoanTien === 'DangHoanTien'
                                ? 'sync'
                                : 'account_balance_wallet'}
                            </span>
                            <span>
                              <strong>
                                {order.refundRequest.TrangThaiHoanTien === 'DaHoanTien'
                                  ? 'Đã hoàn tiền hủy đơn Online:'
                                  : order.refundRequest.TrangThaiHoanTien === 'DangHoanTien'
                                  ? 'Admin đang chuyển khoản hoàn tiền:'
                                  : 'Đang chờ Admin duyệt hoàn tiền hủy đơn Online:'}
                              </strong>{' '}
                              <span className="font-bold">
                                {formatVND(order.refundRequest.SoTienHoan ?? order.TongTien)}
                              </span>
                              {order.refundRequest.MaGiaoDichHoanTien && (
                                <span className="ml-1.5 font-mono text-[11px] opacity-90">
                                  (Mã GD: {order.refundRequest.MaGiaoDichHoanTien})
                                </span>
                              )}
                            </span>
                          </div>
                          {order.refundRequest.AnhBienLaiHoanTien && (
                            <a
                              href={order.refundRequest.AnhBienLaiHoanTien}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-emerald-300 text-emerald-700 font-semibold hover:bg-emerald-100/60 transition-colors"
                            >
                              <span className="material-symbols-outlined text-sm leading-none">receipt</span>
                              <span>Xem biên lai hoàn tiền</span>
                            </a>
                          )}
                        </div>
                      )}

                      {/* Action Buttons Footer */}
                      <div className="flex flex-wrap items-center justify-between gap-unit-sm pt-unit-sm border-t border-surface-container-low">
                        <div className="flex items-center gap-unit-xs text-on-surface-variant font-body-sm text-body-sm">
                          <span>Tổng thanh toán:</span>
                          <span className="font-title-card text-title-card font-bold text-primary">
                            {formatVND(order.TongTien)}
                          </span>
                        </div>

                        <div className="flex items-center gap-unit-sm flex-wrap">
                          {/* Xem chi tiết (Mở rộng Accordion trực tiếp ngay bên dưới thẻ đơn hàng) */}
                          <button
                            type="button"
                            onClick={() => handleToggleOrderDetail(order)}
                            aria-expanded={isExpanded}
                            className={`px-unit-md py-unit-xs font-body-md text-body-md font-semibold rounded-xl transition-colors flex items-center gap-unit-2xs shadow-sm ${
                              isExpanded
                                ? 'bg-primary/10 text-primary border border-primary/30'
                                : 'bg-surface-container-high hover:bg-surface-container-highest text-on-surface'
                            }`}
                          >
                            <span className="material-symbols-outlined text-base leading-none text-primary">receipt_long</span>
                            <span>{isExpanded ? 'Thu gọn' : 'Xem chi tiết'}</span>
                            <span className="material-symbols-outlined text-base leading-none">
                              {isExpanded ? 'expand_less' : 'expand_more'}
                            </span>
                          </button>

                          {/* Thanh toán ngay khi đơn đang Chờ thanh toán (ZaloPay / VNPay) — KHÔNG có nút Hủy đơn (Cron job tự hủy sau 30 phút) */}
                          {isOrderWaitingPayment(order.TrangThaiDonHang) && (
                            <button
                              type="button"
                              onClick={() => handleRetryPayment(order)}
                              disabled={retryingPaymentOrderId === order.MaDonHang}
                              className="px-unit-md py-unit-xs bg-orange-500 hover:bg-orange-600 text-white font-body-md text-body-md font-bold rounded-xl transition-all flex items-center gap-unit-2xs shadow-sm active:scale-95 disabled:opacity-60"
                              title="Thanh toán ngay đơn hàng trực tuyến (tự động hủy sau 30 phút nếu chưa thanh toán)"
                            >
                              <span
                                className={`material-symbols-outlined text-base leading-none ${
                                  retryingPaymentOrderId === order.MaDonHang ? 'animate-spin' : ''
                                }`}
                              >
                                {retryingPaymentOrderId === order.MaDonHang ? 'progress_activity' : 'credit_card'}
                              </span>
                              <span>
                                {retryingPaymentOrderId === order.MaDonHang ? 'Đang kết nối...' : 'Thanh toán ngay'}
                              </span>
                            </button>
                          )}

                          {/* Hủy đơn — CHỈ hiển thị duy nhất khi đơn ở trạng thái Chờ xác nhận (ChoXacNhan) */}
                          {isOrderCancellable(order.TrangThaiDonHang) && (
                            <button
                              type="button"
                              onClick={() => setCancelTargetOrder(order)}
                              className="px-unit-md py-unit-xs bg-error-container/20 text-error hover:bg-error-container/40 rounded-xl font-body-md text-body-md font-semibold flex items-center gap-unit-2xs transition-colors shadow-sm"
                            >
                              <span className="material-symbols-outlined text-base leading-none">cancel</span>
                              Hủy đơn
                            </button>
                          )}

                          {/* Yêu cầu Đổi trả / Bảo hành khi đơn đã giao trong vòng 7 ngày */}
                          {canRequestReturn(order.TrangThaiDonHang) && (
                            isWithinSevenDayReturnWindow(order) ? (
                              <button
                                type="button"
                                onClick={() => setReturnTargetOrder(order)}
                                className="px-unit-md py-unit-xs bg-orange-500/15 hover:bg-orange-500/25 text-orange-700 border border-orange-500/30 font-body-md text-body-md font-bold rounded-xl transition-colors flex items-center gap-unit-2xs shadow-xs"
                              >
                                <span className="material-symbols-outlined text-base leading-none">assignment_return</span>
                                Yêu cầu Đổi trả / Bảo hành
                              </button>
                            ) : (
                              <span
                                className="px-unit-md py-unit-xs bg-surface-container-low text-outline border border-surface-container font-body-sm text-body-sm font-medium rounded-xl flex items-center gap-unit-2xs"
                                title="Đã quá thời hạn đổi trả 7 ngày kể từ ngày giao thành công"
                              >
                                <span className="material-symbols-outlined text-base leading-none">event_busy</span>
                                Hết hạn đổi trả (7 ngày)
                              </span>
                            )
                          )}

                          {/* Đánh giá khi Đã giao */}
                          {isOrderDelivered(order.TrangThaiDonHang) && (
                            <button
                              type="button"
                              onClick={() => setReviewOrder(order)}
                              className="px-unit-md py-unit-xs bg-surface-container-high hover:bg-surface-container-highest text-on-surface font-body-md text-body-md font-semibold rounded-xl transition-colors flex items-center gap-unit-2xs"
                            >
                              <span className="material-symbols-outlined text-base leading-none text-tertiary-container" style={{ fontVariationSettings: "'FILL' 1" }}>
                                star
                              </span>
                              Đánh giá
                            </button>
                          )}

                          {/* Mua lại khi Đã giao */}
                          {isOrderDelivered(order.TrangThaiDonHang) && (
                            <button
                              type="button"
                              onClick={() => handleReorder(order.MaDonHang)}
                              disabled={reorderingOrderId === order.MaDonHang}
                              className="px-unit-md py-unit-xs bg-primary text-on-primary font-body-md text-body-md font-bold rounded-xl hover:bg-primary-container transition-all flex items-center gap-unit-2xs shadow-sm"
                            >
                              <span className="material-symbols-outlined text-base leading-none">replay</span>
                              {reorderingOrderId === order.MaDonHang ? 'Đang thêm...' : 'Mua lại'}
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Accordion Chi Tiết Đơn Hàng Mở Rộng Trực Tiếp */}
                      {isExpanded && <OrderAccordionDetail order={order} user={user} />}
                    </article>
                  );
                })}
              </div>

              {/* Phân Trang (Pagination) */}
              {totalPages > 1 && (
                <div className="flex flex-col sm:flex-row items-center justify-between gap-unit-sm pt-unit-sm">
                  <span className="font-body-sm text-body-sm text-on-surface-variant">
                    Hiển thị {(currentPage - 1) * ORDERS_PER_PAGE + 1}–{Math.min(currentPage * ORDERS_PER_PAGE, filteredOrders.length)} trong tổng {filteredOrders.length} đơn hàng
                  </span>

                  <nav
                    aria-label="Phân trang lịch sử đơn hàng"
                    className="flex items-center gap-unit-2xs font-body-md text-body-md text-on-surface flex-wrap justify-center"
                  >
                    <button
                      type="button"
                      disabled={currentPage <= 1}
                      onClick={() => handlePageChange(currentPage - 1)}
                      className="w-10 h-10 rounded-xl bg-surface-container-lowest hover:bg-surface-container flex items-center justify-center text-outline disabled:opacity-40 disabled:cursor-not-allowed transition-colors border border-surface-container"
                      aria-label="Trang trước"
                    >
                      <span className="material-symbols-outlined">chevron_left</span>
                    </button>

                    {getVisiblePageNumbers(currentPage, totalPages).map((item, idx) =>
                      typeof item === 'string' ? (
                        <span
                          key={`${item}-${idx}`}
                          className="w-8 h-10 flex items-center justify-center text-outline select-none"
                        >
                          …
                        </span>
                      ) : (
                        <button
                          key={item}
                          type="button"
                          onClick={() => handlePageChange(item)}
                          aria-current={item === currentPage ? 'page' : undefined}
                          className={`w-10 h-10 rounded-xl font-bold flex items-center justify-center transition-all ${
                            item === currentPage
                              ? 'bg-primary text-on-primary shadow-sm'
                              : 'bg-surface-container-lowest hover:bg-surface-container text-on-surface border border-surface-container'
                          }`}
                        >
                          {item}
                        </button>
                      )
                    )}

                    <button
                      type="button"
                      disabled={currentPage >= totalPages}
                      onClick={() => handlePageChange(currentPage + 1)}
                      className="w-10 h-10 rounded-xl bg-surface-container-lowest hover:bg-surface-container flex items-center justify-center text-primary font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-colors border border-surface-container"
                      aria-label="Trang tiếp"
                    >
                      <span className="material-symbols-outlined">chevron_right</span>
                    </button>
                  </nav>
                </div>
              )}
            </section>
          </>
        )}
      </div>

      {/* ── Modals ── */}
      <ReturnRequestModal
        isOpen={!!returnTargetOrder}
        onClose={() => setReturnTargetOrder(null)}
        order={returnTargetOrder}
        onSubmitSuccess={handleReturnSuccess}
      />

      <ReviewModal
        isOpen={!!reviewOrder}
        onClose={() => setReviewOrder(null)}
        order={reviewOrder}
        onSubmitSuccess={() => fetchOrders({ silent: true })}
      />

      <CancelOrderConfirmModal
        isOpen={!!cancelTargetOrder}
        onClose={() => setCancelTargetOrder(null)}
        order={cancelTargetOrder}
        onConfirm={handleCancelOrder}
        isCancelling={isCancelling}
      />
    </>
  );
};

export default OrderHistoryPage;
