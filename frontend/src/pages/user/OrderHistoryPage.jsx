import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Receipt,
  CreditCard,
  Clock,
  Package,
  Truck,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RotateCcw,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Star,
  Send,
  Landmark,
  QrCode,
  Trash2,
  Wallet,
  MapPin,
  ShoppingBag,
  Smartphone,
  Store,
  ArrowRight,
  Inbox,
  History,
  Loader2,
  X,
  BadgeCheck,
  PackageCheck,
  AlertCircle,
  FileText,
} from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { formatOrderCode, formatVND, formatDateTime } from '../../utils/formatters';
import { notifyOrderStatusChanged, subscribeOrderStatusChanges } from '../../utils/orderSync';

/* ─── Helper Lấy Ảnh Sản Phẩm Theo Biến Thể Màu Sắc ─────────────────────── */
const getOrderItemImage = (item) =>
  item?.AnhHienThi || item?.AnhBienThe || item?.AnhSnapshot || item?.Anh || '';

/* ─── 7 Tabs Trạng Thái Đơn Hàng (1 Hàng Ngang flex-nowrap) ──────────────── */
const ORDER_TABS = [
  { id: 'ALL', label: 'Tất cả', icon: Receipt },
  { id: 'UNPAID', label: 'Chờ thanh toán', icon: CreditCard },
  { id: 'PENDING', label: 'Chờ xác nhận', icon: Clock },
  { id: 'PROCESSING', label: 'Đang xử lý', icon: Package },
  { id: 'SHIPPING', label: 'Đang giao', icon: Truck },
  { id: 'DELIVERED', label: 'Hoàn thành', icon: CheckCircle2 },
  { id: 'CANCELLED', label: 'Đã hủy', icon: XCircle },
];

/* ─── 5 Bước Stepper Timeline Theo TrangThaiDonHang ──────────────────────── */
const TIMELINE_STEPS = [
  { step: 1, label: 'Đặt hàng', subLabel: 'Đã tạo đơn', icon: Receipt },
  { step: 2, label: 'Đã xác nhận', subLabel: 'Đã duyệt đơn', icon: BadgeCheck },
  { step: 3, label: 'Đang đóng gói', subLabel: 'Kho xử lý', icon: Package },
  { step: 4, label: 'Đang giao hàng', subLabel: 'Đang vận chuyển', icon: Truck },
  { step: 5, label: 'Hoàn tất', subLabel: 'Giao thành công', icon: CheckCircle2 },
];

const MAX_QR_IMAGE_SIZE_BYTES = 10 * 1024 * 1024;
const ORDERS_PER_PAGE = 5;

const getVisiblePageNumbers = (currentPage, totalPages) => {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }
  if (currentPage <= 4) {
    return [1, 2, 3, 4, 5, 'ellipsis-end', totalPages];
  }
  if (currentPage >= totalPages - 3) {
    return [
      1,
      'ellipsis-start',
      totalPages - 4,
      totalPages - 3,
      totalPages - 2,
      totalPages - 1,
      totalPages,
    ];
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
const isOrderWaitingPayment = (status) => ['Chờ thanh toán', 'ChoThanhToan'].includes(status);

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

const isOrderFailedDelivery = (status) =>
  ['GiaoThatBai', 'Giao thất bại', 'Hoàn hàng'].includes(status);

const isOrderCancelled = (status) =>
  ['Đã hủy', 'DaHuy'].includes(status) || isOrderFailedDelivery(status);

const getTabKeyForStatus = (status) => {
  if (['Chờ thanh toán', 'ChoThanhToan'].includes(status)) return 'UNPAID';
  if (['Chờ xác nhận', 'ChoXacNhan', 'ChoDuyet'].includes(status)) return 'PENDING';
  if (
    [
      'Đang xử lý',
      'DangXuLy',
      'DaXacNhan',
      'Đã xác nhận',
      'DangDongGoi',
      'Đang đóng gói',
      'ChoGiaoHang',
      'Chờ giao hàng',
      'Chờ Shipper nhận',
    ].includes(status)
  ) {
    return 'PROCESSING';
  }
  if (['Đang giao', 'DangGiao', 'Đang giao hàng'].includes(status)) return 'SHIPPING';
  if (['Đã giao', 'DaGiao', 'Đã hoàn thành', 'HoanTat'].includes(status)) return 'DELIVERED';
  if (
    [
      'Đã hủy',
      'DaHuy',
      'GiaoThatBai',
      'Giao thất bại',
      'Hoàn hàng',
      'DaHoanTien',
      'Đã hoàn tiền',
    ].includes(status)
  ) {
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
      hint: 'Kho đã đóng gói xong — đang chờ nhân viên giao hàng nhận đơn',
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
        label: 'Chờ xác nhận',
        Icon: Clock,
        badgeClass: 'bg-status-warning-bg text-status-warning-text border-status-warning-border',
      };
    case 'Chờ thanh toán':
    case 'ChoThanhToan':
      return {
        label: 'Chờ thanh toán',
        Icon: CreditCard,
        badgeClass: 'bg-accent-50 text-accent-700 border-accent-200',
      };
    case 'DaXacNhan':
    case 'Đã xác nhận':
    case 'DangDongGoi':
    case 'Đang đóng gói':
    case 'Đang xử lý':
    case 'DangXuLy':
      return {
        label: 'Đang xử lý',
        Icon: Package,
        badgeClass: 'bg-brand-50 text-brand-700 border-brand-200',
      };
    case 'ChoGiaoHang':
    case 'Chờ giao hàng':
    case 'Chờ Shipper nhận':
      return {
        label: 'Chờ giao hàng',
        Icon: PackageCheck,
        badgeClass: 'bg-brand-50 text-brand-700 border-brand-200',
      };
    case 'Đang giao':
    case 'DangGiao':
    case 'Đang giao hàng':
      return {
        label: 'Đang giao hàng',
        Icon: Truck,
        badgeClass: 'bg-brand-50 text-brand-700 border-brand-200',
      };
    case 'Đã giao':
    case 'DaGiao':
    case 'Đã hoàn thành':
    case 'HoanTat':
      return {
        label: 'Hoàn thành',
        Icon: CheckCircle2,
        badgeClass: 'bg-status-success-bg text-status-success-text border-status-success-border',
      };
    case 'GiaoThatBai':
    case 'Giao thất bại':
    case 'Hoàn hàng':
      return {
        label: 'Giao thất bại',
        Icon: RotateCcw,
        badgeClass: 'bg-status-danger-bg text-status-danger-text border-status-danger-border',
      };
    case 'DaHoanTien':
    case 'Đã hoàn tiền':
      return {
        label: 'Đã hoàn tiền',
        Icon: Wallet,
        badgeClass: 'bg-status-success-bg text-status-success-text border-status-success-border',
      };
    case 'Đã hủy':
    case 'DaHuy':
      return {
        label: 'Đã hủy',
        Icon: XCircle,
        badgeClass: 'bg-status-danger-bg text-status-danger-text border-status-danger-border',
      };
    default:
      return {
        label: status || 'Chờ cập nhật',
        Icon: Receipt,
        badgeClass: 'bg-surface-subtle text-ink-secondary border-line',
      };
  }
};

/* ─── OrderTimelineStepper (5 Bước Trực Quan) ────────────────────────────── */
const OrderTimelineStepper = ({ status }) => {
  const { step: currentStep, isCancelled, isFailedDelivery, isCompleted, hint } =
    getTimelineProgress(status);
  const progressPercent = isCancelled
    ? 0
    : Math.min(100, Math.max(0, ((currentStep - 1) / 4) * 100));

  return (
    <div className="rounded-xl bg-canvas p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
        <div className="flex items-center gap-2">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              isCancelled
                ? 'bg-status-danger'
                : isCompleted
                ? 'bg-status-success'
                : 'bg-brand-600'
            }`}
          />
          <span className="font-display text-xs font-bold text-ink">Tiến trình đơn hàng</span>
        </div>
        <p
          className={`text-xs font-medium ${
            isCancelled
              ? 'text-status-danger-text'
              : isCompleted
              ? 'text-status-success-text'
              : 'text-brand-700'
          }`}
        >
          {hint}
        </p>
      </div>

      {isCancelled ? (
        <div className="flex items-center gap-3 p-3.5 rounded-xl bg-status-danger-bg border border-status-danger-border text-status-danger-text">
          <div className="w-9 h-9 rounded-xl bg-status-danger text-white flex items-center justify-center shrink-0">
            {isFailedDelivery ? (
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
            ) : (
              <XCircle className="w-4 h-4" aria-hidden="true" />
            )}
          </div>
          <div>
            <p className="text-sm font-bold">
              {isFailedDelivery ? 'Giao hàng thất bại / Hoàn hàng' : 'Đơn hàng đã hủy'}
            </p>
            <p className="text-xs opacity-90 mt-0.5">
              {isFailedDelivery
                ? 'Shipper không thể giao kiện hàng thành công; đơn hàng được hoàn về kho.'
                : 'Đơn hàng đã dừng xử lý tại bước đặt hàng.'}
            </p>
          </div>
        </div>
      ) : (
        <>
          {/* Desktop / Tablet Horizontal 5-Step Stepper */}
          <div className="hidden sm:block relative pt-1">
            <div
              className="absolute top-5 left-[10%] right-[10%] h-0.5 bg-line rounded-full overflow-hidden"
              aria-hidden="true"
            >
              <div
                className={`h-full rounded-full transition-all duration-500 ease-out ${
                  isCompleted ? 'bg-status-success' : 'bg-brand-700'
                }`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            <div className="grid grid-cols-5 gap-2 relative z-10">
              {TIMELINE_STEPS.map((item) => {
                const isDone = item.step < currentStep || (currentStep === 5 && item.step === 5);
                const isCurrent = item.step === currentStep && currentStep < 5;
                const StepIcon = item.icon;

                return (
                  <div key={item.step} className="flex flex-col items-center text-center">
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
                        isDone
                          ? isCompleted
                            ? 'bg-status-success-strong text-white'
                            : 'bg-brand-700 text-white'
                          : isCurrent
                          ? 'bg-brand-700 text-white ring-4 ring-brand-100'
                          : 'bg-surface-card text-ink-subtle border border-line-strong'
                      }`}
                    >
                      {isDone && item.step < 5 ? (
                        <Check className="w-4 h-4 stroke-[3]" aria-hidden="true" />
                      ) : (
                        <StepIcon className="w-4 h-4" aria-hidden="true" />
                      )}
                    </div>

                    <span
                      className={`mt-2 text-xs font-bold leading-tight ${
                        isDone
                          ? isCompleted
                            ? 'text-status-success-text'
                            : 'text-ink'
                          : isCurrent
                          ? 'text-brand-700'
                          : 'text-ink-subtle'
                      }`}
                    >
                      {item.label}
                    </span>

                    <span className="mt-0.5 text-[11px] leading-tight text-ink-muted">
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
              const StepIcon = item.icon;

              return (
                <div key={item.step} className="flex items-start gap-3 relative">
                  {!isLast && (
                    <div
                      className={`absolute left-4 top-8 bottom-[-12px] w-0.5 ${
                        item.step < currentStep
                          ? isCompleted
                            ? 'bg-status-success'
                            : 'bg-brand-700'
                          : 'bg-line'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 relative z-10 ${
                      isDone
                        ? isCompleted
                          ? 'bg-status-success-strong text-white'
                          : 'bg-brand-700 text-white'
                        : isCurrent
                        ? 'bg-brand-700 text-white ring-4 ring-brand-100'
                        : 'bg-surface-card text-ink-subtle border border-line-strong'
                    }`}
                  >
                    {isDone && item.step < 5 ? (
                      <Check className="w-3.5 h-3.5 stroke-[3]" aria-hidden="true" />
                    ) : (
                      <StepIcon className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </div>
                  <div className="pt-0.5">
                    <p
                      className={`text-xs font-bold ${
                        isCurrent ? 'text-brand-700' : isDone ? 'text-ink' : 'text-ink-subtle'
                      }`}
                    >
                      {item.label}
                    </p>
                    <p className="text-[11px] text-ink-muted">{item.subLabel}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </>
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

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Đánh giá đơn hàng"
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-ink/50 animate-backdrop-in"
      onClick={() => !isSubmitting && onClose()}
    >
      <div
        className="relative w-full max-w-lg bg-surface-card border border-line rounded-2xl shadow-modal overflow-hidden max-h-[90vh] flex flex-col animate-modal-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-line shrink-0">
          <div>
            <p className="font-mono text-xs font-bold text-accent-700">
              Đơn hàng #{formatOrderCode(order.MaDonHang, order.NgayMuaHang)}
            </p>
            <h3 className="font-display text-base font-bold text-ink mt-0.5">
              Chia sẻ trải nghiệm mua sắm
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="w-9 h-9 rounded-xl bg-surface-subtle hover:bg-surface-hover text-ink-muted hover:text-ink flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <div className="bg-canvas rounded-xl p-3.5 space-y-2.5">
            <p className="text-xs font-semibold text-ink-muted">Sản phẩm trong đơn</p>
            {items.map((item, idx) => {
              const itemImg = getOrderItemImage(item);
              return (
                <div key={idx} className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-surface-card border border-line-subtle overflow-hidden shrink-0 flex items-center justify-center p-1">
                    {itemImg ? (
                      <img
                        src={itemImg}
                        alt={item.TenSanPham || 'Sản phẩm'}
                        className="w-full h-full object-contain"
                        onError={(e) => {
                          e.target.style.display = 'none';
                        }}
                      />
                    ) : (
                      <Smartphone className="w-5 h-5 text-line-strong" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-ink truncate">{item.TenSanPham}</p>
                    <p className="text-xs text-ink-muted mt-0.5">
                      Màu: <span className="font-medium text-ink">{item.MauSac || 'Mặc định'}</span>
                      <span className="mx-1">·</span>
                      {item.DungLuong || 'Tiêu chuẩn'}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="text-center space-y-2">
            <p className="text-xs font-semibold text-ink-muted">Mức độ hài lòng</p>
            <div className="flex items-center justify-center gap-1.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setSelectedRating(star)}
                  onMouseEnter={() => setHoverRating(star)}
                  onMouseLeave={() => setHoverRating(0)}
                  aria-label={`${star} sao`}
                  className="p-1.5 transition-transform hover:scale-110 cursor-pointer"
                >
                  <Star
                    className={`w-7 h-7 ${
                      star <= currentDisplayRating
                        ? 'text-status-warning fill-status-warning'
                        : 'text-line-strong'
                    }`}
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>
            <p className="text-xs font-bold text-accent-700 h-4">
              {ratingDescriptions[currentDisplayRating]}
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-ink-muted">Chọn nhanh điểm nổi bật</p>
            <div className="flex flex-wrap gap-1.5">
              {quickTags.map((tag) => {
                const isSel = selectedTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer border ${
                      isSel
                        ? 'bg-brand-700 text-white border-brand-700'
                        : 'bg-canvas text-ink-secondary border-line hover:border-brand-300'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-ink-muted flex justify-between">
              <span>Đánh giá chi tiết</span>
              <span className="tabular-nums text-ink-subtle">{comment.length}/500</span>
            </label>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value.slice(0, 500))}
              rows={3}
              placeholder="Chia sẻ trải nghiệm sử dụng thực tế, đóng gói, tốc độ giao hàng..."
              className="w-full border border-line-strong bg-canvas focus:bg-surface-card rounded-xl p-3 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-600 transition-colors resize-none"
            />
          </div>
        </div>

        <div className="px-6 py-4 border-t border-line bg-canvas/50 flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-4 h-10 rounded-xl text-sm font-semibold text-ink-secondary bg-surface-card border border-line hover:bg-surface-subtle transition-colors cursor-pointer"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="px-5 h-10 rounded-xl text-sm font-bold text-white bg-brand-700 hover:bg-brand-800 transition-colors inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            {isSubmitting ? (
              <span>Đang gửi...</span>
            ) : (
              <>
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>Gửi đánh giá</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

/* ─── CancelOrderConfirmModal (COD & Online VNPay/ZaloPay + VietQR) ──────── */
const CancelOrderConfirmModal = ({ isOpen, onClose, order, onConfirm, isCancelling }) => {
  const onlinePaid = useMemo(() => isOrderOnlinePaid(order), [order]);
  const [selectedReason, setSelectedReason] = useState(CANCEL_ONLINE_REASONS[0]);
  const [customReason, setCustomReason] = useState('');
  const [tenNganHang, setTenNganHang] = useState('');
  const [soTaiKhoan, setSoTaiKhoan] = useState('');
  const [chuTaiKhoan, setChuTaiKhoan] = useState('');
  const [qrImage, setQrImage] = useState(null);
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
    if (file.size > MAX_QR_IMAGE_SIZE_BYTES) {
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

  // Trường hợp 1: Đơn COD hoặc chưa thanh toán
  if (!onlinePaid) {
    return createPortal(
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Xác nhận hủy đơn hàng"
        className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-ink/50 animate-backdrop-in"
        onClick={() => !isCancelling && onClose()}
      >
        <div
          className="relative w-full max-w-md bg-surface-card border border-line rounded-2xl p-6 shadow-modal overflow-hidden animate-modal-in"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-status-danger-bg border border-status-danger-border flex items-center justify-center shrink-0 text-status-danger-strong">
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="font-display text-base font-bold text-ink">Xác nhận hủy đơn hàng</h3>
              <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                Bạn có chắc chắn muốn hủy đơn hàng{' '}
                <strong className="text-ink font-mono">#{orderCode}</strong> không?
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={isCancelling}
              aria-label="Đóng"
              className="w-8 h-8 rounded-xl text-ink-subtle hover:text-ink hover:bg-surface-subtle flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-5 p-4 rounded-xl bg-canvas text-xs space-y-2">
            <div className="flex justify-between text-ink-muted">
              <span>Mã đơn hàng</span>
              <span className="font-bold text-ink font-mono">#{orderCode}</span>
            </div>
            <div className="flex justify-between text-ink-muted">
              <span>Thanh toán</span>
              <span className="font-semibold text-ink">{order.PhuongThucThanhToan || 'COD'}</span>
            </div>
            <div className="flex justify-between text-ink-muted">
              <span>Ngày đặt</span>
              <span className="text-ink tabular-nums">{formatDateTime(order.NgayMuaHang)}</span>
            </div>
            <div className="flex justify-between text-ink-muted pt-1.5 border-t border-line-subtle">
              <span>Tổng thanh toán</span>
              <span className="font-display font-bold text-accent-600 tabular-nums">
                {formatVND(order.TongTien)}
              </span>
            </div>
          </div>

          <div className="mt-4 p-3 rounded-xl bg-status-warning-bg border border-status-warning-border text-status-warning-text text-xs flex items-start gap-2">
            <Package className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Đơn hàng COD sẽ được hủy ngay lập tức. Tồn kho và voucher (nếu có) sẽ được tự động
              hoàn lại.
            </span>
          </div>

          <div className="mt-6 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={isCancelling}
              className="px-4 h-10 rounded-xl text-sm font-semibold text-ink-secondary bg-surface-card border border-line hover:bg-surface-subtle transition-colors disabled:opacity-50 cursor-pointer"
            >
              Giữ lại đơn
            </button>
            <button
              type="button"
              onClick={() => onConfirm(order.MaDonHang, { isOnlinePaid: false })}
              disabled={isCancelling}
              className="px-4 h-10 rounded-xl text-sm font-bold text-white bg-status-danger hover:bg-status-danger-strong transition-colors inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              {isCancelling ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Đang xử lý...</span>
                </>
              ) : (
                <>
                  <XCircle className="w-4 h-4" aria-hidden="true" />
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

  // Trường hợp 2: Đơn VNPay / ZaloPay ĐÃ THANH TOÁN -> Modal nhập Thông tin nhận tiền hoàn & VietQR
  const gatewayName = String(order.PhuongThucThanhToan || '').toUpperCase().includes('ZALO')
    ? 'ZaloPay'
    : 'VNPay';

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cancel-online-modal-title"
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-ink/50 animate-backdrop-in"
      onClick={() => !isCancelling && onClose()}
    >
      <div
        className="relative w-full max-w-xl bg-surface-card border border-line rounded-2xl shadow-modal overflow-hidden max-h-[92vh] flex flex-col animate-modal-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-line flex items-center justify-between gap-3 bg-surface-card shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <span className="inline-flex items-center gap-1 text-xs font-bold font-mono text-status-danger-text bg-status-danger-bg border border-status-danger-border px-2 py-0.5 rounded-full">
                #{orderCode}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700 bg-brand-50 border border-brand-200 px-2 py-0.5 rounded-full">
                <BadgeCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Đã thanh toán qua {gatewayName}</span>
              </span>
            </div>
            <h3
              id="cancel-online-modal-title"
              className="font-display text-base font-bold text-ink truncate"
            >
              Hủy đơn &amp; Yêu cầu hoàn tiền Online
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isCancelling}
            aria-label="Đóng modal hủy đơn hoàn tiền"
            className="w-9 h-9 rounded-xl bg-surface-subtle hover:bg-surface-hover text-ink-muted hover:text-ink flex items-center justify-center transition-colors disabled:opacity-50 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleOnlineSubmit} className="flex-1 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto p-6 space-y-5 custom-scrollbar">
            {/* Số tiền hoàn trả */}
            <div className="p-4 rounded-xl bg-status-success-bg border border-status-success-border flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-status-success-text flex items-center gap-1.5">
                  <Wallet className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Số tiền sẽ được hoàn trả 100%</span>
                </p>
                <p className="text-[11px] text-status-success-text/85 mt-0.5">
                  Admin sẽ đối soát và chuyển khoản hoàn trả sau khi bạn xác nhận hủy đơn.
                </p>
              </div>
              <span className="font-display text-lg font-extrabold text-status-success-text tabular-nums shrink-0">
                {formatVND(order.TongTien)}
              </span>
            </div>

            {/* 1. Lý do hủy đơn */}
            <div className="space-y-2">
              <label
                htmlFor="cancel-online-reason-select"
                className="block text-xs font-bold text-ink"
              >
                Lý do hủy đơn hàng <span className="text-status-danger">*</span>
              </label>
              <select
                id="cancel-online-reason-select"
                value={selectedReason}
                onChange={(e) => {
                  setSelectedReason(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, reason: '' }));
                }}
                disabled={isCancelling}
                className="w-full h-10 px-3.5 rounded-xl border border-line-strong bg-canvas focus:bg-surface-card text-sm font-medium text-ink focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-600 transition-colors"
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
                className={`w-full border rounded-xl p-3 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 transition-colors resize-none ${
                  fieldErrors.reason
                    ? 'border-status-danger bg-status-danger-bg/50 focus:ring-status-danger/20'
                    : 'border-line-strong bg-canvas focus:bg-surface-card focus:ring-brand-500/20 focus:border-brand-600'
                }`}
              />
              {fieldErrors.reason && (
                <p className="text-xs text-status-danger-text font-medium flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{fieldErrors.reason}</span>
                </p>
              )}
            </div>

            {/* 2. Thông tin nhận tiền hoàn (Ngân hàng HOẶC ảnh mã VietQR) */}
            <div className="space-y-4 p-4 rounded-xl bg-brand-50/50 border border-brand-200">
              <div>
                <h4 className="font-display text-xs font-bold text-ink flex items-center gap-1.5">
                  <Landmark className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                  <span>
                    Thông tin nhận tiền hoàn <span className="text-status-danger">*</span>
                  </span>
                </h4>
                <p className="text-[11px] text-ink-muted mt-0.5 leading-relaxed">
                  Nhập <strong>Thông tin tài khoản ngân hàng</strong> bên dưới{' '}
                  <strong>hoặc tải lên ảnh mã VietQR</strong> (có thể cung cấp cả hai để Admin xử lý
                  nhanh hơn).
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <label htmlFor="refund-bank-name" className="block text-xs font-semibold text-ink">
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
                    className="w-full h-10 px-3.5 rounded-xl border border-line-strong bg-surface-card text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-600"
                  />
                  <datalist id="vietnam-banks-list">
                    {POPULAR_VIETNAM_BANKS.map((bank) => (
                      <option key={bank} value={bank} />
                    ))}
                  </datalist>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="refund-account-number"
                    className="block text-xs font-semibold text-ink"
                  >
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
                    className="w-full h-10 px-3.5 rounded-xl border border-line-strong bg-surface-card text-sm font-mono text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-600"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="refund-account-holder"
                    className="block text-xs font-semibold text-ink"
                  >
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
                    className="w-full h-10 px-3.5 rounded-xl border border-line-strong bg-surface-card text-sm uppercase text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-600"
                  />
                </div>
              </div>

              <div className="relative flex items-center py-0.5">
                <div className="flex-grow border-t border-brand-200" />
                <span className="shrink-0 mx-3 text-[11px] font-semibold text-brand-700">
                  Hoặc / Kèm ảnh mã VietQR
                </span>
                <div className="flex-grow border-t border-brand-200" />
              </div>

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
                  className={`border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition-colors group bg-surface-card ${
                    fieldErrors.refundInfo
                      ? 'border-status-danger hover:border-status-danger-strong'
                      : 'border-brand-300 hover:border-brand-600 hover:bg-brand-50/30'
                  }`}
                >
                  <div className="w-10 h-10 mx-auto mb-1.5 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center">
                    <QrCode className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <p className="text-xs font-bold text-ink">
                    Tải lên ảnh mã VietQR nhận tiền hoàn
                  </p>
                  <p className="text-[11px] text-ink-muted mt-0.5">
                    PNG, JPG, WEBP (tối đa 10MB) — Admin quét mã để chuyển khoản chính xác
                  </p>
                </div>
              ) : (
                <div className="flex items-center gap-3 p-3 rounded-xl border border-brand-300 bg-surface-card">
                  <div className="w-16 h-16 rounded-lg overflow-hidden bg-canvas shrink-0 border border-line flex items-center justify-center p-1">
                    <img
                      src={qrImage.previewUrl}
                      alt="Ảnh mã VietQR nhận hoàn tiền"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <CheckCircle2
                        className="w-3.5 h-3.5 text-status-success-strong shrink-0"
                        aria-hidden="true"
                      />
                      <p className="text-xs font-bold text-ink truncate">
                        {qrImage.name || 'Ảnh mã VietQR'}
                      </p>
                    </div>
                    <p className="text-[11px] text-ink-muted mt-0.5 tabular-nums">
                      {qrImage.size ? `${(qrImage.size / (1024 * 1024)).toFixed(2)} MB` : 'Đã chọn'}{' '}
                      · Sẵn sàng gửi
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => !isCancelling && qrInputRef.current?.click()}
                      disabled={isCancelling}
                      className="px-2.5 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-50 rounded-lg transition-colors cursor-pointer"
                    >
                      Đổi ảnh
                    </button>
                    <button
                      type="button"
                      onClick={handleRemoveQr}
                      disabled={isCancelling}
                      title="Xóa ảnh mã QR"
                      aria-label="Xóa ảnh mã QR"
                      className="w-7 h-7 rounded-lg text-ink-subtle hover:text-status-danger-text hover:bg-status-danger-bg flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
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
                <p className="text-xs text-status-danger-text font-medium flex items-start gap-1.5 pt-0.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{fieldErrors.refundInfo}</span>
                </p>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="px-6 py-4 border-t border-line bg-canvas/60 flex items-center justify-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={isCancelling}
              className="px-4 h-10 rounded-xl text-sm font-semibold text-ink-secondary bg-surface-card border border-line hover:bg-surface-subtle transition-colors disabled:opacity-50 cursor-pointer"
            >
              Giữ lại đơn
            </button>
            <button
              type="submit"
              disabled={isCancelling}
              className="px-5 h-10 rounded-xl text-sm font-bold text-white bg-status-danger hover:bg-status-danger-strong transition-colors inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              {isCancelling ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Đang hủy &amp; tạo phiếu hoàn...</span>
                </>
              ) : (
                <>
                  <XCircle className="w-4 h-4" aria-hidden="true" />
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

/* ─── OrderPaymentBreakdown ──────────────────────────────────────────────── */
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
      <div className="flex justify-between text-ink-muted">
        <span>Tổng tiền hàng ({orderItems.length} sản phẩm)</span>
        <span className="font-semibold text-ink tabular-nums">{formatVND(subtotal)}</span>
      </div>

      <div className="flex justify-between text-ink-muted">
        <span>Phí vận chuyển</span>
        <span
          className={`font-semibold tabular-nums ${
            shippingFee === 0 ? 'text-status-success-text' : 'text-ink'
          }`}
        >
          {shippingFee === 0 ? 'Miễn phí (0 ₫)' : formatVND(shippingFee)}
        </span>
      </div>

      {appliedVouchers.length > 0 ? (
        <div className="space-y-1.5 pt-1.5 border-t border-line-subtle">
          {appliedVouchers.map((v, idx) => {
            const isShip = v.NhomVoucher === 'FreeShip' || v.LoaiGiam === 'freeship';
            const discountAmount = Number(v.SoTienGiam || 0);
            return (
              <div
                key={v.MaVoucher || v.Code || idx}
                className="flex items-center justify-between gap-2"
              >
                <span className="flex items-center gap-1.5 text-ink-muted min-w-0">
                  <span
                    className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold border shrink-0 ${
                      isShip
                        ? 'bg-status-success-bg text-status-success-text border-status-success-border'
                        : 'bg-brand-50 text-brand-700 border-brand-200'
                    }`}
                  >
                    {v.Code || `#${v.MaVoucher}`}
                  </span>
                  <span className="truncate">{isShip ? 'Freeship' : 'Voucher giảm đơn'}</span>
                </span>
                <span
                  className={`font-semibold shrink-0 tabular-nums ${
                    isShip ? 'text-status-success-text' : 'text-status-danger-text'
                  }`}
                >
                  -{formatVND(discountAmount)}
                </span>
              </div>
            );
          })}
          <div className="flex justify-between pt-1 border-t border-dashed border-line">
            <span className="text-ink-muted font-medium">Tổng giảm giá</span>
            <span className="font-bold text-status-danger-text tabular-nums">
              {totalDiscount > 0 ? `-${formatVND(totalDiscount)}` : '0 ₫'}
            </span>
          </div>
        </div>
      ) : (
        <div className="flex justify-between text-ink-muted">
          <span>Tổng giảm giá</span>
          <span
            className={`font-semibold tabular-nums ${
              totalDiscount > 0 ? 'text-status-danger-text' : 'text-ink'
            }`}
          >
            {totalDiscount > 0 ? `-${formatVND(totalDiscount)}` : '0 ₫'}
          </span>
        </div>
      )}

      <div className="flex justify-between items-baseline pt-2 border-t border-line text-sm font-bold">
        <span className="text-ink">Tổng thanh toán</span>
        <span className="font-display text-accent-600 text-base font-extrabold tabular-nums">
          {formatVND(order.TongTien)}
        </span>
      </div>
    </div>
  );
};

/* ─── OrderAccordionDetail ───────────────────────────────────────────────── */
const OrderAccordionDetail = ({ order, user }) => {
  if (!order) return null;

  const items = order.ChiTietDonHang || order.chitietdonhang || order.items || [];

  return (
    <div className="pt-4 border-t border-line-subtle space-y-4 animate-fade-in">
      {/* 1. Stepper Timeline 5 bước */}
      <OrderTimelineStepper status={order.TrangThaiDonHang} />

      {/* 2. Danh sách sản phẩm biến thể chi tiết */}
      <div className="rounded-xl bg-canvas p-4 space-y-3">
        <h4 className="font-display font-bold text-ink text-xs flex items-center gap-1.5">
          <ShoppingBag className="w-4 h-4 text-brand-700" aria-hidden="true" />
          <span>Chi tiết sản phẩm biến thể ({items.length})</span>
        </h4>

        <div className="rounded-xl bg-surface-card divide-y divide-line-subtle overflow-hidden">
          {items.map((it, idx) => {
            const itemImg = getOrderItemImage(it);
            return (
              <div
                key={it.MaChiTietDonHang || idx}
                className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-14 h-14 rounded-xl bg-white border border-line-subtle overflow-hidden shrink-0 flex items-center justify-center p-1.5">
                    {itemImg ? (
                      <img
                        src={itemImg}
                        alt={it.TenSanPham || 'Sản phẩm'}
                        className="w-full h-full object-contain"
                        onError={(e) => {
                          e.target.style.display = 'none';
                        }}
                      />
                    ) : (
                      <Smartphone className="w-6 h-6 text-line-strong" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <Link
                      to={it.MaSanPham ? `/products/${it.MaSanPham}` : '#'}
                      className="font-display font-bold text-ink hover:text-brand-700 transition-colors text-xs sm:text-sm line-clamp-1"
                    >
                      {it.TenSanPham || 'Sản phẩm SmartZone'}
                    </Link>
                    <div className="mt-1 flex items-center gap-1.5 flex-wrap text-[11px]">
                      <span className="font-semibold text-brand-700 bg-brand-50 px-2 py-0.5 rounded-md">
                        Màu: {it.MauSac || 'Mặc định'}
                      </span>
                      <span className="font-semibold text-ink-secondary bg-surface-subtle px-2 py-0.5 rounded-md">
                        {it.DungLuong || 'Tiêu chuẩn'}
                      </span>
                      <span className="font-bold text-ink bg-canvas px-2 py-0.5 rounded-md tabular-nums">
                        SL: ×{it.SoLuong}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0 self-end sm:self-center">
                  <div className="font-display font-bold text-accent-600 text-xs sm:text-sm tabular-nums">
                    {formatVND(it.TongGia ?? Number(it.DonGia || 0) * Number(it.SoLuong || 0))}
                  </div>
                  <div className="text-[11px] text-ink-muted mt-0.5 tabular-nums">
                    Đơn giá: {formatVND(it.DonGia)} × {it.SoLuong}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Grid 2 khối: Thông tin nhận hàng & Chi tiết thanh toán */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl bg-canvas space-y-2 text-xs">
          <div className="flex items-center justify-between pb-2 border-b border-line-subtle">
            <h4 className="font-display font-bold text-ink flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-brand-700" aria-hidden="true" />
              <span>Thông tin nhận hàng</span>
            </h4>
            <span className="px-2 py-0.5 bg-brand-50 text-brand-700 border border-brand-200 text-[10px] rounded-full font-bold">
              {order.PhuongThucThanhToan || 'COD'}
            </span>
          </div>
          <p className="text-ink-muted">
            Người nhận:{' '}
            <strong className="text-ink">{order.TenNguoiNhan || user?.HoTen || 'Khách hàng'}</strong>
          </p>
          <p className="text-ink-muted">
            Số điện thoại:{' '}
            <strong className="text-ink font-mono">
              {order.SoDienThoai || user?.SoDienThoai || 'Chưa cập nhật'}
            </strong>
          </p>
          <p className="text-ink-muted leading-relaxed">
            Địa chỉ: <span className="text-ink">{order.DiaChiGiaoHang || 'Tại cửa hàng'}</span>
          </p>
          {order.GhiChu && (
            <p className="pt-1.5 border-t border-line-subtle italic text-ink-muted">
              Ghi chú: {order.GhiChu}
            </p>
          )}
        </div>

        <div className="p-4 rounded-xl bg-canvas space-y-2.5">
          <h4 className="font-display font-bold text-ink text-xs flex items-center gap-1.5 pb-2 border-b border-line-subtle">
            <Wallet className="w-4 h-4 text-status-success-strong" aria-hidden="true" />
            <span>Thanh toán &amp; Voucher đã áp dụng</span>
          </h4>
          <OrderPaymentBreakdown order={order} items={items} />
        </div>
      </div>

      {/* 4. Thông tin giao hàng từ Shipper */}
      {(order.TenShipper || order.NgayGiaoThanhCong || order.AnhBangChungGiao) && (
        <div className="p-4 rounded-xl bg-status-success-bg border border-status-success-border flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
          <div className="space-y-1.5">
            <h4 className="font-display font-bold text-status-success-text flex items-center gap-1.5">
              <Truck className="w-4 h-4" aria-hidden="true" />
              <span>Thông tin vận chuyển &amp; Giao nhận</span>
            </h4>
            {order.TenShipper && (
              <p className="text-status-success-text">
                Nhân viên giao hàng: <strong>{order.TenShipper}</strong>
                {order.SoDienThoaiShipper ? ` (${order.SoDienThoaiShipper})` : ''}
              </p>
            )}
            {order.NgayGiaoThanhCong && (
              <p className="text-status-success-text tabular-nums">
                Thời gian giao thành công: <strong>{formatDateTime(order.NgayGiaoThanhCong)}</strong>
              </p>
            )}
          </div>
          {order.AnhBangChungGiao && (
            <a
              href={order.AnhBangChungGiao}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2.5 p-2 rounded-xl bg-surface-card border border-status-success-border hover:border-status-success transition-colors shrink-0"
            >
              <img
                src={order.AnhBangChungGiao}
                alt="Bằng chứng giao hàng"
                className="w-11 h-11 rounded-lg object-cover"
              />
              <span className="font-semibold text-status-success-text pr-1">Xem ảnh giao hàng</span>
            </a>
          )}
        </div>
      )}
    </div>
  );
};

/* ─── EmptyOrderState ────────────────────────────────────────────────────── */
const EmptyOrderState = ({ activeTab }) => {
  const currentTab = ORDER_TABS.find((t) => t.id === activeTab);
  const tabLabel = currentTab ? currentTab.label : 'mục này';

  return (
    <div className="bg-surface-card rounded-2xl border border-line p-8 sm:p-14 flex flex-col items-center justify-center text-center">
      <div className="w-14 h-14 rounded-2xl bg-surface-subtle flex items-center justify-center text-brand-700 mb-4">
        <Inbox className="w-7 h-7" aria-hidden="true" />
      </div>
      <h3 className="font-display text-base font-bold text-ink mb-1">Không có đơn hàng nào</h3>
      <p className="text-xs sm:text-sm text-ink-muted max-w-md mb-5 leading-relaxed">
        {activeTab === 'ALL'
          ? 'Bạn chưa có đơn hàng nào trong tài khoản. Hãy khám phá ngay các sản phẩm chính hãng tại SmartZone.'
          : `Hiện tại bạn không có đơn hàng nào ở trạng thái "${tabLabel}".`}
      </p>
      {activeTab === 'ALL' && (
        <Link
          to="/products"
          className="inline-flex items-center gap-2 px-5 h-10 bg-brand-700 hover:bg-brand-800 text-white text-sm font-semibold rounded-xl transition-colors"
        >
          <Store className="w-4 h-4" aria-hidden="true" />
          <span>Mua sắm ngay</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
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

  const fetchOrders = useCallback(async ({ silent = false, force = false } = {}) => {
    if (silent && !force && isFetchingRef.current) return;

    const requestId = ++latestRequestIdRef.current;
    isFetchingRef.current = true;

    if (silent) setRefreshing(true);
    else setLoading(true);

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
        toast.error(
          error.response?.data?.message || 'Không thể tải danh sách đơn hàng. Vui lòng thử lại!'
        );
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

  useEffect(() => {
    const hasOpenModal = !!(reviewOrder || cancelTargetOrder);
    document.body.style.overflow = hasOpenModal ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [reviewOrder, cancelTargetOrder]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (cancelTargetOrder && !isCancelling) {
        setCancelTargetOrder(null);
      } else if (reviewOrder) {
        setReviewOrder(null);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [cancelTargetOrder, isCancelling, reviewOrder]);

  const handleSelectTab = (tabId) => {
    setActiveTab(tabId);
    setSearchParams(tabId === 'ALL' ? {} : { tab: tabId.toLowerCase() });
    setExpandedOrderIds([]);
    setCurrentPage(1);
  };

  const tabCounts = useMemo(() => {
    const counts = {
      ALL: allOrdersForCounts.length,
      UNPAID: 0,
      PENDING: 0,
      PROCESSING: 0,
      SHIPPING: 0,
      DELIVERED: 0,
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

  const handleCopyOrderCode = (code) => {
    if (!code) return;
    navigator.clipboard?.writeText(code);
    setCopiedCode(code);
    toast.success(`Đã sao chép mã đơn: ${code}`);
    setTimeout(() => setCopiedCode(null), 2000);
  };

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
        error.response?.data?.message ||
          `Không thể kết nối cổng thanh toán ${gatewayLabel}. Vui lòng thử lại!`
      );
    } finally {
      setRetryingPaymentOrderId(null);
    }
  };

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

  return (
    <>
      <div className="space-y-5">
        {/* ── 7 Status Filter Tabs — Luôn nằm thẳng 1 hàng ngang (flex-nowrap) ── */}
        <div
          role="tablist"
          aria-label="Lọc đơn hàng theo trạng thái"
          className="bg-surface-card rounded-2xl border border-line p-1.5"
        >
          <div className="flex items-center justify-between flex-nowrap overflow-x-auto gap-1 no-scrollbar">
            {ORDER_TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              const count = tabCounts[tab.id] || 0;
              const TabIcon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => handleSelectTab(tab.id)}
                  className={`flex-auto shrink-0 justify-center px-2.5 h-9 rounded-xl text-xs transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-brand-700 text-white font-bold'
                      : 'text-ink-muted font-medium hover:text-ink hover:bg-surface-subtle'
                  }`}
                >
                  {isActive && <TabIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                  <span>{tab.label}</span>
                  {isActive ? (
                    <span className="px-1.5 py-0.5 bg-white/20 text-white text-[10px] leading-none font-bold rounded-full tabular-nums">
                      {count}
                    </span>
                  ) : (
                    <span className="text-[11px] font-semibold text-ink-subtle tabular-nums">
                      ({count})
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* ── Orders Content ── */}
        {loading ? (
          <div className="space-y-4">
            {[1, 2].map((n) => (
              <div
                key={n}
                className="bg-surface-card border border-line rounded-2xl p-5 animate-pulse space-y-4"
              >
                <div className="flex justify-between items-center pb-3 border-b border-line-subtle">
                  <div className="h-5 bg-surface-subtle rounded-lg w-48" />
                  <div className="h-6 bg-surface-subtle rounded-full w-28" />
                </div>
                <div className="flex gap-4 items-center py-2">
                  <div className="w-16 h-16 bg-surface-subtle rounded-xl shrink-0" />
                  <div className="space-y-2 flex-1">
                    <div className="h-4 bg-surface-subtle rounded w-3/4" />
                    <div className="h-3 bg-surface-subtle rounded w-1/3" />
                  </div>
                </div>
                <div className="flex justify-between items-center pt-3 border-t border-line-subtle">
                  <div className="h-4 bg-surface-subtle rounded w-40" />
                  <div className="h-9 bg-surface-subtle rounded-xl w-32" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredOrders.length === 0 ? (
          <EmptyOrderState activeTab={activeTab} />
        ) : (
          <section ref={historySectionRef} className="space-y-4 scroll-mt-24">
            {/* Section Header */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <History className="w-5 h-5 text-brand-700" aria-hidden="true" />
                <h1 className="font-display text-lg sm:text-xl font-bold text-ink tracking-tight">
                  Danh sách đơn hàng
                </h1>
              </div>

              <div className="flex items-center gap-3">
                <span className="text-xs text-ink-muted tabular-nums">
                  {totalPages > 1
                    ? `Trang ${currentPage}/${totalPages} · ${filteredOrders.length} đơn hàng`
                    : `${filteredOrders.length} đơn hàng`}
                </span>
                <button
                  type="button"
                  onClick={() => fetchOrders({ silent: true, force: true })}
                  disabled={refreshing || loading}
                  title="Cập nhật trạng thái đơn hàng mới nhất"
                  className="px-3 h-8 rounded-xl bg-surface-card border border-line hover:border-brand-300 hover:text-brand-700 text-xs font-semibold text-ink-secondary transition-colors inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-brand-700' : ''}`}
                    aria-hidden="true"
                  />
                  <span>Cập nhật</span>
                </button>
              </div>
            </div>

            {/* Order Cards */}
            <div key={activeTab} className="space-y-4 animate-tab-panel">
              {paginatedOrders.map((order) => {
                const orderItems = order.ChiTietDonHang || order.chitietdonhang || [];
                const status = getStatusInfo(order.TrangThaiDonHang);
                const StatusIcon = status.Icon;
                const isExpanded = expandedOrderIds.includes(order.MaDonHang);
                const orderCode = formatOrderCode(order.MaDonHang, order.NgayMuaHang);

                return (
                  <article
                    key={order.MaDonHang}
                    className={`bg-surface-card rounded-2xl border p-4 sm:p-5 space-y-4 transition-colors ${
                      isExpanded ? 'border-brand-400' : 'border-line'
                    }`}
                  >
                    {/* Header Row */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5 bg-canvas rounded-xl">
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="flex items-center gap-1">
                          <span className="font-mono text-sm font-bold text-ink">#{orderCode}</span>
                          <button
                            type="button"
                            onClick={() => handleCopyOrderCode(orderCode)}
                            title="Sao chép mã đơn"
                            aria-label={`Sao chép mã đơn ${orderCode}`}
                            className="w-7 h-7 rounded-lg text-ink-subtle hover:text-brand-700 hover:bg-surface-card flex items-center justify-center transition-colors cursor-pointer"
                          >
                            {copiedCode === orderCode ? (
                              <Check className="w-3.5 h-3.5 text-status-success-strong" aria-hidden="true" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                        <span className="text-line-strong hidden sm:inline" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-xs text-ink-muted tabular-nums">
                          Ngày đặt: {formatDateTime(order.NgayMuaHang)}
                        </span>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border self-start sm:self-auto ${status.badgeClass}`}
                      >
                        <StatusIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{status.label}</span>
                      </span>
                    </div>

                    {/* Danh Sách Sản Phẩm Tóm Tắt (Hiển thị đúng ảnh biến thể màu) */}
                    <div className="divide-y divide-line-subtle">
                      {orderItems.map((it, idx) => {
                        const itemImg = getOrderItemImage(it);
                        return (
                          <div
                            key={it.MaChiTietDonHang || idx}
                            className="flex flex-col md:flex-row md:items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                          >
                            <div className="flex items-center gap-3.5 min-w-0">
                              <div className="w-16 h-16 bg-white rounded-xl p-1.5 shrink-0 flex items-center justify-center border border-line-subtle overflow-hidden">
                                {itemImg ? (
                                  <img
                                    className="w-full h-full object-contain"
                                    src={itemImg}
                                    alt={it.TenSanPham || 'Sản phẩm'}
                                    onError={(e) => {
                                      e.target.style.display = 'none';
                                    }}
                                  />
                                ) : (
                                  <Smartphone
                                    className="w-6 h-6 text-line-strong"
                                    aria-hidden="true"
                                  />
                                )}
                              </div>

                              <div className="min-w-0 flex-1">
                                <h3 className="font-display text-sm sm:text-[15px] font-bold text-ink line-clamp-1">
                                  {it.TenSanPham || 'Sản phẩm SmartZone'}
                                </h3>
                                <p className="text-xs text-ink-muted mt-1 flex items-center flex-wrap gap-x-1.5 gap-y-0.5">
                                  <span>
                                    Màu:{' '}
                                    <strong className="font-semibold text-ink-secondary">
                                      {it.MauSac || 'Mặc định'}
                                    </strong>
                                  </span>
                                  <span>·</span>
                                  <span>
                                    Dung lượng:{' '}
                                    <strong className="font-semibold text-ink-secondary">
                                      {it.DungLuong || 'Tiêu chuẩn'}
                                    </strong>
                                  </span>
                                  <span>·</span>
                                  <span className="tabular-nums">
                                    SL: <strong className="font-semibold text-ink">×{it.SoLuong}</strong>
                                  </span>
                                </p>
                              </div>
                            </div>

                            <div className="text-right shrink-0 self-end md:self-center">
                              <span className="font-display text-sm sm:text-base font-bold text-ink tabular-nums">
                                {formatVND(it.TongGia || it.DonGia * it.SoLuong)}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Trạng thái hoàn tiền hủy đơn Online */}
                    {order.refundRequest && (
                      <div
                        className={`px-3.5 py-2.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                          order.refundRequest.TrangThaiHoanTien === 'DaHoanTien'
                            ? 'bg-status-success-bg border-status-success-border text-status-success-text'
                            : order.refundRequest.TrangThaiHoanTien === 'DangHoanTien'
                            ? 'bg-brand-50 border-brand-200 text-brand-700'
                            : 'bg-status-warning-bg border-status-warning-border text-status-warning-text'
                        }`}
                      >
                        <div className="flex items-center gap-2 flex-wrap">
                          {order.refundRequest.TrangThaiHoanTien === 'DaHoanTien' ? (
                            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                          ) : order.refundRequest.TrangThaiHoanTien === 'DangHoanTien' ? (
                            <RefreshCw className="w-4 h-4 shrink-0" aria-hidden="true" />
                          ) : (
                            <Wallet className="w-4 h-4 shrink-0" aria-hidden="true" />
                          )}
                          <span>
                            <strong>
                              {order.refundRequest.TrangThaiHoanTien === 'DaHoanTien'
                                ? 'Đã hoàn tiền hủy đơn Online:'
                                : order.refundRequest.TrangThaiHoanTien === 'DangHoanTien'
                                ? 'Admin đang chuyển khoản hoàn tiền:'
                                : 'Đang chờ Admin duyệt hoàn tiền hủy đơn Online:'}
                            </strong>{' '}
                            <span className="font-bold tabular-nums">
                              {formatVND(order.refundRequest.SoTienHoan ?? order.TongTien)}
                            </span>
                            {order.refundRequest.MaGiaoDichHoanTien && (
                              <span className="ml-1.5 font-mono text-[11px]">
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
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface-card border border-status-success-border text-status-success-text font-semibold hover:bg-status-success-bg transition-colors"
                          >
                            <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Xem biên lai hoàn tiền</span>
                          </a>
                        )}
                      </div>
                    )}

                    {/* Action Buttons Footer */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-line-subtle">
                      <div className="flex items-baseline gap-2 text-xs text-ink-muted">
                        <span>Tổng thanh toán:</span>
                        <span className="font-display text-base sm:text-lg font-extrabold text-accent-600 tabular-nums">
                          {formatVND(order.TongTien)}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => handleToggleOrderDetail(order)}
                          aria-expanded={isExpanded}
                          className={`px-3.5 h-9 text-xs font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5 border cursor-pointer ${
                            isExpanded
                              ? 'bg-brand-50 text-brand-700 border-brand-300'
                              : 'bg-canvas hover:bg-surface-subtle text-ink-secondary border-line'
                          }`}
                        >
                          <Receipt className="w-3.5 h-3.5 text-brand-700" aria-hidden="true" />
                          <span>{isExpanded ? 'Thu gọn' : 'Xem chi tiết'}</span>
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                        </button>

                        {isOrderWaitingPayment(order.TrangThaiDonHang) && (
                          <button
                            type="button"
                            onClick={() => handleRetryPayment(order)}
                            disabled={retryingPaymentOrderId === order.MaDonHang}
                            className="px-3.5 h-9 bg-accent-600 hover:bg-accent-700 text-white text-xs font-bold rounded-xl transition-colors inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                            title="Thanh toán ngay đơn hàng trực tuyến"
                          >
                            {retryingPaymentOrderId === order.MaDonHang ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                            <span>
                              {retryingPaymentOrderId === order.MaDonHang
                                ? 'Đang kết nối...'
                                : 'Thanh toán ngay'}
                            </span>
                          </button>
                        )}

                        {isOrderCancellable(order.TrangThaiDonHang) && (
                          <button
                            type="button"
                            onClick={() => setCancelTargetOrder(order)}
                            className="px-3.5 h-9 bg-status-danger-bg hover:bg-red-100 text-status-danger-text border border-status-danger-border rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Hủy đơn</span>
                          </button>
                        )}

                        {isOrderDelivered(order.TrangThaiDonHang) && (
                          <button
                            type="button"
                            onClick={() => setReviewOrder(order)}
                            className="px-3.5 h-9 bg-accent-50 hover:bg-accent-100 text-accent-700 border border-accent-200 text-xs font-semibold rounded-xl transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Star
                              className="w-3.5 h-3.5 fill-accent-600 text-accent-600"
                              aria-hidden="true"
                            />
                            <span>Đánh giá</span>
                          </button>
                        )}

                        {isOrderDelivered(order.TrangThaiDonHang) && (
                          <button
                            type="button"
                            onClick={() => handleReorder(order.MaDonHang)}
                            disabled={reorderingOrderId === order.MaDonHang}
                            className="px-3.5 h-9 bg-brand-700 hover:bg-brand-800 text-white text-xs font-bold rounded-xl transition-colors inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              {reorderingOrderId === order.MaDonHang ? 'Đang thêm...' : 'Mua lại'}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Accordion Chi Tiết Đơn Hàng */}
                    {isExpanded && <OrderAccordionDetail order={order} user={user} />}
                  </article>
                );
              })}
            </div>

            {/* Phân Trang */}
            {totalPages > 1 && (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
                <span className="text-xs text-ink-muted tabular-nums">
                  Hiển thị {(currentPage - 1) * ORDERS_PER_PAGE + 1}–
                  {Math.min(currentPage * ORDERS_PER_PAGE, filteredOrders.length)} trong tổng{' '}
                  {filteredOrders.length} đơn hàng
                </span>

                <nav
                  aria-label="Phân trang lịch sử đơn hàng"
                  className="flex items-center gap-1.5 flex-wrap justify-center"
                >
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => handlePageChange(currentPage - 1)}
                    className="w-9 h-9 rounded-xl bg-surface-card hover:bg-surface-subtle flex items-center justify-center text-ink-secondary disabled:opacity-40 disabled:cursor-not-allowed transition-colors border border-line cursor-pointer"
                    aria-label="Trang trước"
                  >
                    <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  </button>

                  {getVisiblePageNumbers(currentPage, totalPages).map((item, idx) =>
                    typeof item === 'string' ? (
                      <span
                        key={`${item}-${idx}`}
                        className="w-7 h-9 flex items-center justify-center text-ink-subtle select-none"
                      >
                        …
                      </span>
                    ) : (
                      <button
                        key={item}
                        type="button"
                        onClick={() => handlePageChange(item)}
                        aria-current={item === currentPage ? 'page' : undefined}
                        className={`w-9 h-9 rounded-xl text-xs font-bold flex items-center justify-center transition-colors tabular-nums cursor-pointer ${
                          item === currentPage
                            ? 'bg-brand-700 text-white'
                            : 'bg-surface-card hover:bg-surface-subtle text-ink-secondary border border-line'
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
                    className="w-9 h-9 rounded-xl bg-surface-card hover:bg-surface-subtle flex items-center justify-center text-ink-secondary disabled:opacity-40 disabled:cursor-not-allowed transition-colors border border-line cursor-pointer"
                    aria-label="Trang tiếp"
                  >
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </nav>
              </div>
            )}
          </section>
        )}
      </div>

      {/* Modals */}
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
