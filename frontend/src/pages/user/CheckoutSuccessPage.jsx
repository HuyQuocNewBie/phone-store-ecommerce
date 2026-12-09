import { useEffect, useState } from 'react';
import { useLocation, Link } from 'react-router-dom';
import confetti from 'canvas-confetti';
import toast from 'react-hot-toast';
import {
  CheckCircle2,
  Package,
  ArrowRight,
  ShoppingBag,
  Truck,
  MapPin,
  CreditCard,
  Copy,
  Check,
  Home,
  ChevronRight,
  Smartphone,
  Clock,
} from 'lucide-react';
import Navbar from '../../components/user/Navbar';
import Footer from '../../components/user/Footer';
import { formatOrderCode, formatVND } from '../../utils/formatters';

const getOrderItemImage = (item) =>
  item?.AnhHienThi || item?.AnhBienThe || item?.AnhSnapshot || item?.Anh || item?.HinhAnh || item?.image || '';

const getDeliveryEstimate = (shippingMethod = '') => {
  const lower = String(shippingMethod).toLowerCase();
  if (lower.includes('cửa hàng') || lower.includes('pickup')) {
    return 'Sẵn sàng nhận tại cửa hàng sau khi xác nhận';
  }
  if (lower.includes('hỏa tốc') || lower.includes('2h')) {
    return 'Dự kiến giao trong 2 giờ (khu vực nội thành)';
  }
  return 'Dự kiến giao trong 1 – 3 ngày làm việc';
};

const getPaymentDisplayMeta = (rawMethod = '') => {
  const upper = String(rawMethod).trim().toUpperCase();
  if (upper.includes('VNPAY')) {
    return {
      label: rawMethod,
      badgeText: 'Đã thanh toán',
      isOnlinePaid: true,
    };
  }
  if (upper.includes('ZALOPAY') || upper.includes('ZALO')) {
    return {
      label: rawMethod,
      badgeText: 'Đã thanh toán',
      isOnlinePaid: true,
    };
  }
  return {
    label: rawMethod || 'Thanh toán khi nhận hàng (COD)',
    badgeText: 'Thanh toán khi nhận hàng',
    isOnlinePaid: false,
  };
};

const CheckoutSuccessPage = () => {
  const location = useLocation();
  const [copied, setCopied] = useState(false);

  const orderData = location.state?.orderData || null;
  const orderSummary = location.state?.orderSummary || null;

  const rawOrderIdentifier = orderData?.CodeDonHang || orderData?.MaDonHang || null;
  const orderCode = rawOrderIdentifier
    ? formatOrderCode(rawOrderIdentifier, orderData?.NgayMuaHang)
    : null;

  const items = orderSummary?.items || orderData?.items || [];
  const calculatedSubtotal = items.reduce(
    (sum, it) => sum + Number(it.DonGia || it.Gia || 0) * Number(it.SoLuong || 1),
    0
  );
  const subtotal = Number(orderSummary?.subtotal ?? orderData?.subtotal ?? calculatedSubtotal);
  const totalAmount = Number(orderData?.TongTien ?? orderSummary?.total ?? 0);
  const receiverName = orderSummary?.formData?.fullName || orderData?.TenNguoiNhan || 'Quý khách';
  const phone = orderSummary?.formData?.phone || orderData?.SoDienThoai || '';
  const fullAddress = orderSummary?.formData?.fullAddress || orderData?.DiaChiGiaoHang || '';
  const shippingFee = Number(orderSummary?.shippingFee ?? orderData?.PhiShip ?? 0);
  const discountAmount = Number(orderSummary?.discount ?? orderData?.SoTienGiam ?? 0);
  const productDiscount = Number(orderSummary?.productDiscount ?? orderData?.soTienGiamDon ?? 0);
  const shippingDiscount = Number(orderSummary?.shippingDiscount ?? orderData?.soTienGiamShip ?? 0);
  const appliedVouchers =
    orderSummary?.appliedVouchers || orderData?.appliedVouchers || orderData?.vouchers || [];
  const paymentMethod =
    orderSummary?.paymentMethod || orderData?.PhuongThucThanhToan || 'Thanh toán khi nhận hàng (COD)';
  const shippingMethod = orderSummary?.shippingMethod || '';
  const deliveryEstimate = getDeliveryEstimate(shippingMethod);
  const paymentMeta = getPaymentDisplayMeta(paymentMethod);
  const hasOrderDetails = Boolean(orderData || orderSummary);

  // Giữ nguyên hiệu ứng Confetti ăn mừng khi đặt hàng thành công
  const triggerCelebration = () => {
    const count = 160;
    const defaults = {
      origin: { y: 0.65 },
      zIndex: 9999,
    };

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
  };

  useEffect(() => {
    triggerCelebration();

    const end = Date.now() + 2200;
    const interval = setInterval(() => {
      if (Date.now() > end) {
        return clearInterval(interval);
      }
      confetti({
        startVelocity: 26,
        spread: 360,
        ticks: 60,
        origin: { x: Math.random() < 0.5 ? 0.15 : 0.85, y: Math.random() * 0.35 + 0.25 },
        colors: ['#059669', '#1D4ED8', '#EA580C', '#3B82F6'],
        zIndex: 9999,
        particleCount: 20,
      });
    }, 380);

    return () => {
      clearInterval(interval);
      confetti.reset();
    };
  }, []);

  const handleCopyOrderId = async () => {
    if (!orderCode) return;
    try {
      await navigator.clipboard.writeText(String(orderCode));
      setCopied(true);
      toast.success('Đã sao chép mã đơn hàng!');
      setTimeout(() => setCopied(false), 2200);
    } catch {
      toast.error('Không thể sao chép tự động');
    }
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
            <Link to="/cart" className="hover:text-brand-700 transition-colors font-medium">
              Giỏ hàng
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
            <span className="text-ink font-semibold">Đặt hàng thành công</span>
          </nav>

          {/* ── SINGLE UNIFIED SUCCESS CARD (DIVIDE-Y, ZERO CARD-IN-CARD) ── */}
          <section className="max-w-3xl mx-auto bg-surface-card border border-line rounded-2xl shadow-card overflow-hidden animate-fade-in-up divide-y divide-line">
            {/* 1. Khối tiêu đề & biểu tượng xác nhận + Mã đơn hàng */}
            <div className="px-5 sm:px-8 py-8 sm:py-9 text-center space-y-5">
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={triggerCelebration}
                  title="Nhấn để chúc mừng lại"
                  aria-label="Đặt hàng thành công"
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-status-success-bg border border-status-success-border text-status-success flex items-center justify-center animate-scale-in hover:scale-105 active:scale-95 transition-transform duration-300 ease-smooth cursor-pointer"
                >
                  <CheckCircle2 className="w-9 h-9 sm:w-10 sm:h-10 stroke-[2.25]" aria-hidden="true" />
                </button>
              </div>

              <div className="space-y-2">
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
                  Đặt hàng thành công!
                </h1>
                <p className="text-sm sm:text-[15px] text-ink-secondary max-w-lg mx-auto leading-relaxed">
                  Cảm ơn bạn đã tin chọn <strong className="text-ink">SmartZone</strong>. Đơn hàng của bạn đã được hệ thống tiếp nhận và đang chuyển sang bước xác nhận.
                </p>
              </div>

              {orderCode && (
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

            {/* 2. Thông tin nhận hàng & Thanh toán (2 cột trên Desktop, xếp dọc trên Mobile) */}
            {hasOrderDetails && (
              <div className="px-5 sm:px-8 py-6 grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Cột 1: Thông tin nhận hàng */}
                <div className="space-y-3 min-w-0">
                  <h2 className="font-display text-sm font-bold text-ink flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                    <span>Thông tin nhận hàng</span>
                  </h2>
                  <div className="space-y-2 text-sm">
                    <p className="font-semibold text-ink">
                      {receiverName}
                      {phone && (
                        <span className="text-ink-muted font-medium tabular-nums"> · {phone}</span>
                      )}
                    </p>
                    {fullAddress && (
                      <p className="text-xs sm:text-sm text-ink-secondary leading-relaxed break-words">
                        {fullAddress}
                      </p>
                    )}
                    <div className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-700 bg-brand-50 px-2.5 py-1 rounded-lg">
                      <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{deliveryEstimate}</span>
                    </div>
                  </div>
                </div>

                {/* Cột 2: Phương thức & trạng thái thanh toán */}
                <div className="space-y-3 min-w-0 md:border-l md:border-line-subtle md:pl-6">
                  <h2 className="font-display text-sm font-bold text-ink flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                    <span>Phương thức thanh toán</span>
                  </h2>
                  <div className="space-y-2.5">
                    <p className="text-sm font-semibold text-ink leading-snug">{paymentMeta.label}</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                          paymentMeta.isOnlinePaid
                            ? 'bg-status-success-bg text-status-success-text border-status-success-border'
                            : 'bg-brand-50 text-brand-700 border-brand-200'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{paymentMeta.badgeText}</span>
                      </span>
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-canvas text-ink-secondary border border-line">
                        Trạng thái: Chờ xác nhận
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 3. Danh sách sản phẩm & Chi tiết tiền */}
            {hasOrderDetails && (
              <div className="px-5 sm:px-8 py-6 space-y-5">
                {items.length > 0 && (
                  <div className="space-y-3">
                    <h2 className="font-display text-sm font-bold text-ink flex items-center gap-2">
                      <Package className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                      <span>Sản phẩm đã đặt ({items.length})</span>
                    </h2>

                    <div className="divide-y divide-line-subtle">
                      {items.map((it, idx) => {
                        const itemImg = getOrderItemImage(it);
                        const unitPrice = Number(it.DonGia || it.Gia || 0);
                        const qty = Number(it.SoLuong || 1);
                        const lineTotal = unitPrice * qty;

                        return (
                          <div
                            key={it.MaChiTietDonHang || it.MaGioHang || it.MaSanPham || idx}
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

                {/* Chi tiết thanh toán */}
                <div className="pt-4 border-t border-line space-y-2 text-sm">
                  {subtotal > 0 && (
                    <div className="flex items-center justify-between gap-4 text-ink-secondary">
                      <span>Tạm tính</span>
                      <span className="font-semibold text-ink tabular-nums">
                        {formatVND(subtotal)}
                      </span>
                    </div>
                  )}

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

                  {appliedVouchers.length > 0 ? (
                    appliedVouchers.map((v) => {
                      const isShip = v.NhomVoucher === 'FreeShip' || v.LoaiGiam === 'freeship';
                      return (
                        <div
                          key={v.MaVoucher || v.Code}
                          className="flex items-center justify-between gap-4 text-status-success-text"
                        >
                          <span>
                            {isShip ? 'Giảm phí vận chuyển' : 'Giảm giá Voucher'} ({v.Code})
                          </span>
                          <span className="font-semibold tabular-nums">
                            -{formatVND(v.SoTienGiam || 0)}
                          </span>
                        </div>
                      );
                    })
                  ) : (
                    <>
                      {productDiscount > 0 && (
                        <div className="flex items-center justify-between gap-4 text-status-success-text">
                          <span>Giảm giá sản phẩm</span>
                          <span className="font-semibold tabular-nums">
                            -{formatVND(productDiscount)}
                          </span>
                        </div>
                      )}
                      {shippingDiscount > 0 && (
                        <div className="flex items-center justify-between gap-4 text-status-success-text">
                          <span>Giảm phí vận chuyển</span>
                          <span className="font-semibold tabular-nums">
                            -{formatVND(shippingDiscount)}
                          </span>
                        </div>
                      )}
                      {productDiscount === 0 && shippingDiscount === 0 && discountAmount > 0 && (
                        <div className="flex items-center justify-between gap-4 text-status-success-text">
                          <span>Giảm giá Voucher</span>
                          <span className="font-semibold tabular-nums">
                            -{formatVND(discountAmount)}
                          </span>
                        </div>
                      )}
                    </>
                  )}

                  <div className="pt-3 border-t border-line-subtle flex items-baseline justify-between gap-4">
                    <span className="font-display text-base font-bold text-ink">
                      Tổng thanh toán
                    </span>
                    <span className="font-display text-xl sm:text-2xl font-extrabold text-accent-600 tabular-nums tracking-tight">
                      {formatVND(totalAmount)}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* 4. Lưu ý giao nhận & Cụm 2 nút điều hướng */}
            <div className="px-5 sm:px-8 py-6 bg-canvas/50 space-y-5">
              <div className="flex items-start sm:items-center gap-3 px-4 py-3 rounded-xl bg-brand-50 border border-brand-200 text-xs sm:text-sm text-brand-800">
                <Truck className="w-4 h-4 text-brand-700 shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
                <p className="leading-relaxed">
                  Nhân viên giao hàng sẽ liên hệ qua số điện thoại{' '}
                  <strong className="font-semibold tabular-nums">{phone || 'đăng ký'}</strong>{' '}
                  trước khi giao. Bạn có thể theo dõi trạng thái xử lý bất kỳ lúc nào trong mục Đơn hàng.
                </p>
              </div>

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
                  <ShoppingBag className="w-4 h-4 shrink-0 text-ink-secondary" aria-hidden="true" />
                  <span className="whitespace-nowrap">Tiếp tục mua sắm</span>
                </Link>
              </div>
            </div>
          </section>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default CheckoutSuccessPage;

