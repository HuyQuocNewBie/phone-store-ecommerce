import React, { useEffect, useState, useRef, useMemo } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import confetti from 'canvas-confetti';
import toast from 'react-hot-toast';
import {
  CheckCircle2,
  XCircle,
  Loader2,
  ArrowRight,
  ShoppingBag,
  Package,
  Copy,
  Check,
  RotateCcw,
  Tag,
  CreditCard,
  MapPin,
  Home,
  ChevronRight,
  Smartphone,
  Clock,
  AlertTriangle,
} from 'lucide-react';
import Navbar from '../../components/user/Navbar';
import Footer from '../../components/user/Footer';
import api from '../../services/api';
import { useCart } from '../../context/CartContext';
import { formatOrderCode, formatVND, formatDateTime } from '../../utils/formatters';
import {
  ORDER_STATUS,
  getOrderStatusDisplayLabel,
  notifyOrderStatusChanged,
} from '../../utils/orderSync';

const getOrderItemImage = (item) =>
  item?.AnhHienThi || item?.AnhBienThe || item?.AnhSnapshot || item?.Anh || item?.HinhAnh || item?.image || '';

/* ─────────────────────────────────────────────
   ZaloPay Logo Component
───────────────────────────────────────────── */
const ZaloPayLogo = ({ className = 'h-5 w-auto' }) => (
  <svg
    viewBox="0 0 130 36"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-label="Logo ZaloPay"
  >
    <rect x="1" y="2" width="32" height="32" rx="8" fill="#0068FF" />
    <path
      d="M10 11H24L12 24H24"
      stroke="#FFFFFF"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="23" cy="11.5" r="1.5" fill="#00BA51" />
    <text
      x="39"
      y="24"
      fontFamily="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
      fontSize="18"
      fontWeight="800"
      fill="#0068FF"
      letterSpacing="-0.5"
    >
      Zalo
    </text>
    <text
      x="80"
      y="24"
      fontFamily="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
      fontSize="18"
      fontWeight="800"
      fill="#00BA51"
      letterSpacing="-0.5"
    >
      Pay
    </text>
  </svg>
);

const PaymentReturnPage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { clearCart } = useCart();

  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);

  // Ngăn chặn duplicate call trong React 18 StrictMode
  const hasCalled = useRef(false);

  // 1. Phân tích và trích xuất các tham số từ URL ZaloPay / VNPay
  const searchParams = useMemo(() => new URLSearchParams(location.search), [location.search]);

  const zaloStatus = searchParams.get('status');
  const apptransid = searchParams.get('apptransid') || searchParams.get('app_trans_id');
  const discountamount = searchParams.get('discountamount') || searchParams.get('discount_amount');
  const rawAmount = searchParams.get('amount');
  const pmcid = searchParams.get('pmcid');
  const bankcode = searchParams.get('bankcode') || searchParams.get('bankCode');
  const appid = searchParams.get('appid');
  const checksum = searchParams.get('checksum');

  void bankcode;
  void checksum;

  // Xác định cổng thanh toán
  const isZaloPay = Boolean(
    apptransid ||
    discountamount !== null ||
    appid ||
    pmcid ||
    searchParams.get('gateway')?.toLowerCase() === 'zalopay' ||
    result?.data?.gateway?.toLowerCase() === 'zalopay' ||
    result?.method?.toLowerCase() === 'zalopay'
  );

  const isVNPay = Boolean(
    searchParams.get('vnp_ResponseCode') ||
    searchParams.get('vnp_TxnRef') ||
    searchParams.get('vnp_SecureHash') ||
    searchParams.get('gateway')?.toLowerCase() === 'vnpay' ||
    result?.data?.gateway?.toLowerCase() === 'vnpay'
  );

  const extractOrderIdFromAppTransId = (transId) => {
    if (!transId) return null;
    const parts = String(transId).split('_');
    if (parts.length >= 3 && /^\d{6}$/.test(parts[0])) {
      return parts[1];
    } else if (parts.length === 2) {
      return parts[0];
    }
    return transId;
  };

  const triggerCelebration = () => {
    try {
      const count = 160;
      const defaults = { origin: { y: 0.65 }, zIndex: 9999 };
      const fire = (particleRatio, opts) => {
        confetti({
          ...defaults,
          ...opts,
          particleCount: Math.floor(count * particleRatio),
        });
      };
      fire(0.25, { spread: 26, startVelocity: 55, colors: ['#059669', '#10B981', '#34D399'] });
      fire(0.25, { spread: 60, colors: ['#1D4ED8', '#3B82F6', '#60A5FA'] });
      fire(0.35, { spread: 95, decay: 0.91, scalar: 0.85, colors: ['#EA580C', '#F59E0B', '#34D399'] });
      fire(0.15, { spread: 120, startVelocity: 40, colors: ['#1D4ED8', '#059669', '#EA580C'] });
    } catch {
      // Bỏ qua nếu confetti không thể chạy
    }
  };

  const startCelebrationLoop = () => {
    triggerCelebration();
    const end = Date.now() + 2200;
    const interval = setInterval(() => {
      if (Date.now() > end) {
        return clearInterval(interval);
      }
      try {
        confetti({
          startVelocity: 26,
          spread: 360,
          ticks: 60,
          origin: { x: Math.random() < 0.5 ? 0.15 : 0.85, y: Math.random() * 0.35 + 0.25 },
          colors: ['#059669', '#1D4ED8', '#EA580C', '#3B82F6'],
          zIndex: 9999,
          particleCount: 20,
        });
      } catch {
        // ignore
      }
    }, 380);

    return () => {
      clearInterval(interval);
      try {
        confetti.reset();
      } catch {
        // ignore
      }
    };
  };

  // 2. Gọi API GET /api/v1/payment/verify-payment để kiểm tra kết quả giao dịch với Backend
  useEffect(() => {
    if (hasCalled.current) return;
    hasCalled.current = true;

    let cleanupConfetti = null;

    const verify = async () => {
      try {
        setLoading(true);
        const search = location.search;

        if (!search) {
          setError('Không tìm thấy tham số kết quả giao dịch từ cổng thanh toán.');
          setLoading(false);
          return;
        }

        const response = await api.get(`/payment/verify-payment${search}`);
        const resData = response.data;

        setResult(resData);

        const paymentOk = Boolean(
          resData?.success &&
          (resData?.isSuccess !== undefined ? resData?.isSuccess : resData?.success)
        );

        if (resData?.data?.orderId || resData?.orderId) {
          notifyOrderStatusChanged({
            orderId: resData?.data?.orderId || resData?.orderId,
            status:
              resData?.data?.orderStatus ||
              (paymentOk ? ORDER_STATUS.CHO_XAC_NHAN : ORDER_STATUS.CHO_THANH_TOAN),
            source: 'payment_return',
          });
        }
        if (paymentOk) {
          if (typeof clearCart === 'function') {
            clearCart();
          }
          cleanupConfetti = startCelebrationLoop();
        }
      } catch (err) {
        console.error('Lỗi xác thực thanh toán:', err);
        const errData = err.response?.data;
        if (errData) {
          setResult(errData);
        } else {
          setError(
            err.message || 'Có lỗi xảy ra khi xác thực kết quả thanh toán với máy chủ.'
          );
        }
      } finally {
        setLoading(false);
      }
    };

    verify();

    return () => {
      if (cleanupConfetti) {
        cleanupConfetti();
      }
    };
  }, [location.search, clearCart]);

  const gatewayName = useMemo(() => {
    if (isZaloPay) return 'ZaloPay';
    if (isVNPay) return 'VNPay';
    const gw = result?.data?.gateway || result?.method;
    if (gw) {
      const str = String(gw).toUpperCase();
      if (str.includes('ZALO')) return 'ZaloPay';
      if (str.includes('VNPAY')) return 'VNPay';
      return gw;
    }
    return 'VNPay / ZaloPay';
  }, [isZaloPay, isVNPay, result]);

  const isSuccess = Boolean(
    result?.success &&
    (result?.isSuccess !== undefined ? result?.isSuccess : result?.success)
  );

  const data = result?.data || {};
  const orderInfo = data.order || null;
  const orderItems = Array.isArray(data.items) ? data.items : [];

  const rawOrderId =
    data.orderId ||
    result?.orderId ||
    searchParams.get('orderId') ||
    extractOrderIdFromAppTransId(apptransid);
  const orderCode = rawOrderId
    ? formatOrderCode(rawOrderId, orderInfo?.NgayMuaHang)
    : data.orderCode || null;

  const transactionNo =
    data.transactionNo ||
    data.transId ||
    result?.transId ||
    apptransid ||
    searchParams.get('vnp_TransactionNo') ||
    null;

  const paymentAmount = Number(
    data.amount || result?.amount || rawAmount || orderInfo?.TongTien || 0
  );
  const itemsSubtotal = orderItems.reduce(
    (sum, it) => sum + Number(it.TongGia || (Number(it.SoLuong || 1) * Number(it.DonGia || 0))),
    0
  );
  const shippingFee = Number(orderInfo?.PhiShip ?? 0);
  const orderDiscount = Number(orderInfo?.SoTienGiam ?? 0);
  const discountAmountNum = Number(discountamount || data.discountAmount || 0);

  const rawOrderStatus =
    data.orderStatus ||
    orderInfo?.TrangThaiDonHang ||
    (isSuccess ? ORDER_STATUS.CHO_XAC_NHAN : ORDER_STATUS.CHO_THANH_TOAN);
  const orderStatus = getOrderStatusDisplayLabel(rawOrderStatus);

  const getPmcLabel = (code) => {
    switch (String(code)) {
      case '36': return 'Ví điện tử ZaloPay';
      case '37': return 'Thẻ Visa / MasterCard / JCB';
      case '38': return 'Thẻ ATM nội địa (Napas)';
      case '39': return 'Tài khoản trả sau ZaloPay';
      case '41': return 'Mã QR đa năng ZaloPay';
      default: return 'Ví ZaloPay / ZaloPay QR';
    }
  };

  const handleCopyOrderId = async () => {
    if (!orderCode || orderCode === 'N/A') return;
    try {
      await navigator.clipboard.writeText(String(orderCode));
      setCopied(true);
      toast.success('Đã sao chép mã đơn hàng!');
      setTimeout(() => setCopied(false), 2200);
    } catch {
      toast.error('Không thể sao chép tự động');
    }
  };

  const handleRetryPayment = async () => {
    if (!rawOrderId) {
      toast.error('Không tìm thấy mã đơn hàng để thử lại. Đang chuyển về trang thanh toán...');
      navigate('/checkout');
      return;
    }

    try {
      setRetrying(true);
      toast.loading('Đang khởi tạo lại liên kết thanh toán...', { id: 'retry-pay' });

      if (isZaloPay || gatewayName === 'ZaloPay') {
        const res = await api.post('/payment/create-zalopay', {
          orderId: rawOrderId,
          amount: paymentAmount > 0 ? paymentAmount : undefined,
          orderInfo: `Thanh toan don hang #${rawOrderId}`,
        });
        toast.dismiss('retry-pay');

        const payUrl = res.data?.payUrl || res.data?.order_url || res.data?.data?.payUrl;
        if (res.data?.success && payUrl) {
          toast.success('Đang chuyển hướng tới cổng thanh toán ZaloPay...');
          window.location.href = payUrl;
          return;
        } else {
          toast.error(res.data?.message || 'Không thể tạo liên kết thanh toán ZaloPay mới');
        }
      } else if (isVNPay || gatewayName === 'VNPay') {
        const res = await api.post('/payment/create-vnpay', {
          orderId: rawOrderId,
          amount: paymentAmount > 0 ? paymentAmount : undefined,
          orderInfo: `Thanh toan don hang #${rawOrderId}`,
        });
        toast.dismiss('retry-pay');

        const payUrl = res.data?.payUrl || res.data?.paymentUrl || res.data?.url;
        if (res.data?.success && payUrl) {
          toast.success('Đang chuyển hướng tới cổng thanh toán VNPay...');
          window.location.href = payUrl;
          return;
        } else {
          toast.error(res.data?.message || 'Không thể tạo liên kết thanh toán VNPay mới');
        }
      } else {
        toast.dismiss('retry-pay');
        navigate('/checkout');
      }
    } catch (err) {
      toast.dismiss('retry-pay');
      console.error('Lỗi khi thử lại thanh toán:', err);
      const errMsg =
        err.response?.data?.message || err.message || 'Không thể kết nối lại cổng thanh toán';
      toast.error(errMsg);
      setTimeout(() => {
        navigate('/user/orders');
      }, 1500);
    } finally {
      setRetrying(false);
    }
  };

  const getFailureReason = () => {
    if (zaloStatus === '-49' || String(zaloStatus) === '-49') {
      return 'Giao dịch đã bị hủy trên ứng dụng ZaloPay. Đơn hàng của bạn vẫn được lưu lại với trạng thái "Chờ thanh toán" để bạn có thể tiếp tục thanh toán bất kỳ lúc nào.';
    }
    if (result?.message) return result.message;
    if (error) return error;
    return `Giao dịch qua cổng thanh toán ${gatewayName} chưa hoàn tất hoặc bị gián đoạn. Đơn hàng của bạn được giữ ở trạng thái "Chờ thanh toán".`;
  };

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col font-sans">
      <Navbar />

      <main className="flex-1 w-full">
        <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 pt-5 pb-16 space-y-6">
          {/* ── Breadcrumb ── */}
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-ink-muted flex-wrap">
            <Link
              to="/"
              className="hover:text-brand-700 transition-colors inline-flex items-center gap-1 font-medium"
            >
              <Home className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Trang chủ</span>
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
            <Link to="/checkout" className="hover:text-brand-700 transition-colors font-medium">
              Thanh toán
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
            <span className="text-ink font-semibold">Kết quả thanh toán</span>
          </nav>

          {/* ── 1. TRẠNG THÁI ĐANG XÁC THỰC ── */}
          {loading ? (
            <section className="max-w-3xl mx-auto bg-surface-card border border-line rounded-2xl shadow-card p-8 sm:p-12 text-center space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-brand-50 border border-brand-200 text-brand-700 flex items-center justify-center mx-auto">
                <Loader2 className="w-8 h-8 animate-spin" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <h1 className="font-display text-xl sm:text-2xl font-extrabold text-ink tracking-tight">
                  Đang xác thực kết quả thanh toán...
                </h1>
                <p className="text-sm text-ink-secondary max-w-md mx-auto leading-relaxed">
                  Hệ thống đang đối soát giao dịch với cổng thanh toán {gatewayName}. Vui lòng giữ nguyên trang trong giây lát.
                </p>
              </div>
            </section>
          ) : (
            /* ── 2. CARD KẾT QUẢ THANH TOÁN THỐNG NHẤT ── */
            <section className="max-w-3xl mx-auto bg-surface-card border border-line rounded-2xl shadow-card overflow-hidden animate-fade-in-up divide-y divide-line">
              {/* 1. Header Trạng thái & Mã đơn hàng */}
              <div className="px-5 sm:px-8 py-8 sm:py-9 text-center space-y-5">
                <div className="flex justify-center">
                  {isSuccess ? (
                    <button
                      type="button"
                      onClick={triggerCelebration}
                      title="Nhấn để chúc mừng lại"
                      aria-label="Thanh toán thành công"
                      className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-status-success-bg border border-status-success-border text-status-success flex items-center justify-center animate-scale-in hover:scale-105 active:scale-95 transition-transform duration-300 ease-smooth cursor-pointer"
                    >
                      <CheckCircle2
                        className="w-9 h-9 sm:w-10 sm:h-10 stroke-[2.25]"
                        aria-hidden="true"
                      />
                    </button>
                  ) : (
                    <div
                      aria-label="Thanh toán chưa hoàn tất"
                      className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-status-danger-bg border border-status-danger-border text-status-danger flex items-center justify-center animate-scale-in"
                    >
                      <XCircle
                        className="w-9 h-9 sm:w-10 sm:h-10 stroke-[2.25]"
                        aria-hidden="true"
                      />
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex justify-center">
                    <span
                      id={isSuccess ? 'payment-success-badge' : 'payment-failed-badge'}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${
                        isSuccess
                          ? 'bg-status-success-bg text-status-success-text border-status-success-border'
                          : 'bg-status-danger-bg text-status-danger-text border-status-danger-border'
                      }`}
                    >
                      {isSuccess ? (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span>
                        {isSuccess
                          ? `Giao dịch ${gatewayName} hoàn tất`
                          : `Giao dịch ${gatewayName} chưa thành công`}
                      </span>
                    </span>
                  </div>

                  <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
                    {isSuccess ? 'Thanh toán thành công!' : `Thanh toán ${gatewayName} thất bại`}
                  </h1>

                  <p className="text-sm sm:text-[15px] text-ink-secondary max-w-lg mx-auto leading-relaxed">
                    {isSuccess
                      ? `Cảm ơn bạn đã lựa chọn SmartZone. Giao dịch qua ${gatewayName} đã được ghi nhận và đơn hàng đang được chuẩn bị giao.`
                      : getFailureReason()}
                  </p>
                </div>

                {orderCode && orderCode !== 'N/A' && (
                  <div className="flex justify-center pt-1">
                    <div className="inline-flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 px-4 py-2.5 rounded-xl bg-canvas border border-line max-w-full">
                      <span className="text-xs font-semibold text-ink-muted">Mã đơn hàng:</span>
                      <span className="font-mono font-bold text-base text-brand-700 tracking-wide tabular-nums">
                        #{orderCode}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyOrderId}
                        className={`inline-flex items-center gap-1.5 px-3 h-8 rounded-lg text-xs font-semibold border transition-all duration-200 cursor-pointer whitespace-nowrap ${
                          copied
                            ? 'bg-status-success-bg text-status-success-text border-status-success-border'
                            : 'bg-surface-card text-ink-secondary border-line-strong hover:border-brand-400 hover:text-brand-700'
                        }`}
                      >
                        {copied ? (
                          <>
                            <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Đã sao chép</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Sao chép mã</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* 2. Thông tin nhận hàng & Giao dịch thanh toán (2 cột Desktop, xếp dọc Mobile) */}
              <div className="px-5 sm:px-8 py-6 grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Cột 1: Thông tin nhận hàng */}
                <div className="space-y-3 min-w-0">
                  <h2 className="font-display text-sm font-bold text-ink flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                    <span>Thông tin nhận hàng</span>
                  </h2>
                  {orderInfo ? (
                    <div className="space-y-2 text-sm">
                      <p className="font-semibold text-ink">
                        {orderInfo.TenNguoiNhan || 'Quý khách'}
                        {orderInfo.SoDienThoai && (
                          <span className="text-ink-muted font-medium tabular-nums">
                            {' '}
                            · {orderInfo.SoDienThoai}
                          </span>
                        )}
                      </p>
                      {orderInfo.DiaChiGiaoHang && (
                        <p className="text-xs sm:text-sm text-ink-secondary leading-relaxed break-words">
                          {orderInfo.DiaChiGiaoHang}
                        </p>
                      )}
                      <div className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-700 bg-brand-50 px-2.5 py-1 rounded-lg">
                        <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          {isSuccess
                            ? 'Dự kiến giao trong 1 – 3 ngày làm việc'
                            : `Trạng thái đơn: ${orderStatus}`}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2 text-xs sm:text-sm text-ink-secondary leading-relaxed">
                      <p>Thông tin người nhận và địa chỉ giao hàng được lưu trong mục Đơn hàng của tài khoản.</p>
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${
                          isSuccess
                            ? 'bg-status-success-bg text-status-success-text border-status-success-border'
                            : 'bg-status-warning-bg text-status-warning-text border-status-warning-border'
                        }`}
                      >
                        Trạng thái đơn: {orderStatus}
                      </span>
                    </div>
                  )}
                </div>

                {/* Cột 2: Chi tiết thanh toán cổng VNPay / ZaloPay */}
                <div className="space-y-3 min-w-0 md:border-l md:border-line-subtle md:pl-6">
                  <h2 className="font-display text-sm font-bold text-ink flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                    <span>Chi tiết thanh toán</span>
                  </h2>
                  <div className="space-y-2.5 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      {isZaloPay ? (
                        <>
                          <ZaloPayLogo className="h-5 w-auto" />
                          {pmcid && (
                            <span className="text-xs text-ink-muted">({getPmcLabel(pmcid)})</span>
                          )}
                        </>
                      ) : (
                        <span className="font-semibold text-ink">{gatewayName}</span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                          isSuccess
                            ? 'bg-status-success-bg text-status-success-text border-status-success-border'
                            : 'bg-status-warning-bg text-status-warning-text border-status-warning-border'
                        }`}
                      >
                        {isSuccess ? (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        )}
                        <span>{isSuccess ? 'Đã thanh toán' : 'Chờ thanh toán'}</span>
                      </span>
                      <span className="text-xs text-ink-muted tabular-nums">
                        {formatDateTime(new Date())}
                      </span>
                    </div>

                    {transactionNo && transactionNo !== 'N/A' && (
                      <div className="text-xs text-ink-muted flex flex-wrap items-center gap-1.5">
                        <span>{isZaloPay ? 'Mã GD ZaloPay:' : 'Mã giao dịch:'}</span>
                        <span className="font-mono font-semibold text-ink bg-canvas px-2 py-0.5 rounded border border-line break-all">
                          {transactionNo}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* 3. Danh sách sản phẩm & Chi tiết tiền */}
              {(orderItems.length > 0 || paymentAmount > 0) && (
                <div className="px-5 sm:px-8 py-6 space-y-5">
                  {orderItems.length > 0 && (
                    <div className="space-y-3">
                      <h2 className="font-display text-sm font-bold text-ink flex items-center gap-2">
                        <Package className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                        <span>Sản phẩm trong đơn ({orderItems.length})</span>
                      </h2>

                      <div className="divide-y divide-line-subtle">
                        {orderItems.map((it, idx) => {
                          const itemImg = getOrderItemImage(it);
                          const unitPrice = Number(it.DonGia || it.Gia || 0);
                          const qty = Number(it.SoLuong || 1);
                          const lineTotal = Number(it.TongGia || unitPrice * qty);

                          return (
                            <div
                              key={it.MaChiTietDonHang || it.MaSanPham || idx}
                              className="py-3 first:pt-1 last:pb-1 flex items-start sm:items-center justify-between gap-3"
                            >
                              <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
                                <div className="w-16 h-16 rounded-xl bg-white border border-line-subtle p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
                                  {itemImg ? (
                                    <img
                                      src={itemImg}
                                      alt={it.TenSanPham || 'Sản phẩm SmartZone'}
                                      className="w-full h-full object-contain"
                                      onError={(e) => {
                                        e.currentTarget.onerror = null;
                                        e.currentTarget.style.display = 'none';
                                      }}
                                    />
                                  ) : (
                                    <Smartphone
                                      className="w-6 h-6 text-line-strong"
                                      aria-hidden="true"
                                    />
                                  )}
                                </div>

                                <div className="min-w-0 flex-1 space-y-1">
                                  <p
                                    className="font-display text-sm font-bold text-ink line-clamp-2 leading-snug"
                                    title={it.TenSanPham}
                                  >
                                    {it.TenSanPham || 'Sản phẩm SmartZone'}
                                  </p>
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
                                    {it.MauSac && (
                                      <span className="px-2 py-0.5 rounded-md bg-canvas border border-line-subtle font-medium text-ink-secondary">
                                        Màu: {it.MauSac}
                                      </span>
                                    )}
                                    {it.DungLuong && (
                                      <span className="px-2 py-0.5 rounded-md bg-canvas border border-line-subtle font-medium text-ink-secondary">
                                        {it.DungLuong}
                                      </span>
                                    )}
                                    <span className="font-semibold text-ink tabular-nums">
                                      SL: ×{qty}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="text-right shrink-0">
                                <p className="font-display text-sm font-bold text-ink tabular-nums">
                                  {formatVND(lineTotal)}
                                </p>
                                {qty > 1 && (
                                  <p className="text-[11px] text-ink-subtle tabular-nums mt-0.5">
                                    {formatVND(unitPrice)} / máy
                                  </p>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Chi tiết tiền */}
                  <div className="pt-4 border-t border-line space-y-2 text-sm">
                    {itemsSubtotal > 0 && (
                      <div className="flex items-center justify-between gap-4 text-ink-secondary">
                        <span>Tạm tính</span>
                        <span className="font-semibold text-ink tabular-nums">
                          {formatVND(itemsSubtotal)}
                        </span>
                      </div>
                    )}

                    {orderInfo && (
                      <div className="flex items-center justify-between gap-4 text-ink-secondary">
                        <span>Phí vận chuyển</span>
                        <span
                          className={`font-semibold tabular-nums ${
                            shippingFee === 0 ? 'text-status-success-text' : 'text-ink'
                          }`}
                        >
                          {shippingFee === 0 ? 'Miễn phí' : formatVND(shippingFee)}
                        </span>
                      </div>
                    )}

                    {orderDiscount > 0 && (
                      <div className="flex items-center justify-between gap-4 text-status-success-text">
                        <span>Giảm giá Voucher</span>
                        <span className="font-semibold tabular-nums">
                          -{formatVND(orderDiscount)}
                        </span>
                      </div>
                    )}

                    {discountAmountNum > 0 && (
                      <div className="flex items-center justify-between gap-4 text-status-success-text">
                        <span className="inline-flex items-center gap-1.5">
                          <Tag className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>Giảm giá từ {gatewayName}</span>
                        </span>
                        <span className="font-semibold tabular-nums">
                          -{formatVND(discountAmountNum)}
                        </span>
                      </div>
                    )}

                    {paymentAmount > 0 && (
                      <div className="pt-3 border-t border-line-subtle flex items-baseline justify-between gap-4">
                        <span className="font-display text-base font-bold text-ink">
                          {isSuccess ? 'Tổng đã thanh toán' : 'Tổng cần thanh toán'}
                        </span>
                        <span className="font-display text-xl sm:text-2xl font-extrabold text-accent-600 tabular-nums tracking-tight">
                          {formatVND(paymentAmount)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 4. Cụm nút điều hướng */}
              <div className="px-5 sm:px-8 py-6 bg-canvas/50">
                {isSuccess ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Link
                      to="/user/orders"
                      id="order-history-btn"
                      className="h-12 px-3.5 md:px-5 rounded-xl bg-brand-700 hover:bg-brand-800 active:scale-[0.99] text-white font-display text-[13px] md:text-sm font-bold transition-all duration-300 ease-smooth inline-flex items-center justify-center gap-2 group shadow-sm"
                    >
                      <Package className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="whitespace-nowrap">Xem chi tiết / Theo dõi đơn hàng</span>
                      <ArrowRight
                        className="w-4 h-4 shrink-0 group-hover:translate-x-0.5 transition-transform"
                        aria-hidden="true"
                      />
                    </Link>

                    <Link
                      to="/"
                      id="continue-shopping-btn"
                      className="h-12 px-4 md:px-5 rounded-xl bg-surface-card hover:bg-surface-subtle border border-line-strong text-ink font-display text-[13px] md:text-sm font-semibold transition-all duration-300 ease-smooth inline-flex items-center justify-center gap-2 active:scale-[0.99]"
                    >
                      <ShoppingBag
                        className="w-4 h-4 shrink-0 text-ink-secondary"
                        aria-hidden="true"
                      />
                      <span className="whitespace-nowrap">Tiếp tục mua sắm</span>
                    </Link>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        id="retry-payment-btn"
                        onClick={handleRetryPayment}
                        disabled={retrying}
                        className="h-12 px-4 md:px-5 rounded-xl bg-brand-700 hover:bg-brand-800 active:scale-[0.99] text-white font-display text-[13px] md:text-sm font-bold transition-all duration-300 ease-smooth inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed shadow-sm"
                      >
                        {retrying ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                            <span className="whitespace-nowrap">
                              Đang kết nối {gatewayName}...
                            </span>
                          </>
                        ) : (
                          <>
                            <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span className="whitespace-nowrap">Thử thanh toán lại</span>
                          </>
                        )}
                      </button>

                      <Link
                        to="/user/orders"
                        id="order-history-btn"
                        className="h-12 px-4 md:px-5 rounded-xl bg-surface-card hover:bg-surface-subtle border border-line-strong text-ink font-display text-[13px] md:text-sm font-semibold transition-all duration-300 ease-smooth inline-flex items-center justify-center gap-2 active:scale-[0.99]"
                      >
                        <Package
                          className="w-4 h-4 shrink-0 text-ink-secondary"
                          aria-hidden="true"
                        />
                        <span className="whitespace-nowrap">Theo dõi đơn hàng</span>
                      </Link>
                    </div>

                    <div className="text-center">
                      <Link
                        to="/"
                        id="continue-shopping-btn"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-brand-700 transition-colors"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Tiếp tục mua sắm tại SmartZone</span>
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default PaymentReturnPage;
