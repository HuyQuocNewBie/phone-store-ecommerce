import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Ticket,
  Truck,
  Tag,
  Banknote,
  Copy,
  Check,
  Clock,
  ShoppingBag,
  ArrowRight,
  Search,
  Percent,
  Gift,
  RefreshCw,
  AlertCircle,
  Home,
  ChevronRight,
  Bookmark,
  BookmarkCheck,
  X,
} from 'lucide-react';
import Navbar from '../../components/user/Navbar';
import Footer from '../../components/user/Footer';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';

const SAVED_VOUCHERS_KEY = 'smartzone_saved_vouchers';

const formatVND = (amount) =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(Number(amount) || 0);

const formatCompactVND = (amount) => {
  const num = Number(amount) || 0;
  if (num >= 1000000) {
    const millions = num / 1000000;
    return `${Number.isInteger(millions) ? millions : millions.toFixed(1)}TR`;
  }
  if (num >= 1000) {
    const thousands = num / 1000;
    return `${Number.isInteger(thousands) ? thousands : thousands.toFixed(0)}K`;
  }
  return `${num}đ`;
};

const formatDateVN = (dateString) => {
  if (!dateString) return 'Không giới hạn';
  const d = new Date(dateString);
  if (Number.isNaN(d.getTime())) return 'Không giới hạn';
  return d.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
};

const getDaysRemaining = (dateString) => {
  if (!dateString) return null;
  const expiry = new Date(dateString);
  if (Number.isNaN(expiry.getTime())) return null;
  const diffMs = expiry.getTime() - Date.now();
  return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
};

const copyTextToClipboard = async (text) => {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
};

/* ─── VoucherCard (Perforated Coupon Ticket Design) ────────────────────────── */
const VoucherCard = ({ voucher, isCopied, isSaved, onCopy, onToggleSave, onUseNow }) => {
  const isFreeShip = voucher.NhomVoucher === 'FreeShip' || voucher.LoaiGiam === 'freeship';
  const isPercent = !isFreeShip && voucher.LoaiGiam === 'phantram';
  const daysLeft = getDaysRemaining(voucher.NgayHetHan);
  const isExpiringSoon = daysLeft !== null && daysLeft <= 3;
  const remainingQty = Math.max(0, Number(voucher.SoLuong) || 0);
  const isLowStock = remainingQty <= 10;

  // Thanh tiến trình mức độ tiêu thụ / khan hiếm dựa trên lượt còn lại thực tế
  const usageProgressPct = (() => {
    if (remainingQty <= 0) return 100;
    if (remainingQty <= 5) return 90;
    if (remainingQty <= 10) return 78;
    if (remainingQty <= 25) return 60;
    if (remainingQty <= 50) return 42;
    return 24;
  })();

  // Cấu hình màu sắc & biểu tượng phân loại rõ: Giảm %, Giảm tiền mặt, Freeship
  const theme = isFreeShip
    ? {
      stubBg: 'bg-status-success-strong',
      stubBadgeBg: 'bg-white/15 text-white',
      typeLabel: 'Freeship',
      typeChip: 'bg-status-success-bg text-status-success-text border-status-success-border',
      codeIcon: 'text-status-success',
      progressFill: isLowStock ? 'bg-accent-600' : 'bg-status-success',
      ctaBtn: 'bg-status-success hover:bg-status-success-strong text-white',
      Icon: Truck,
    }
    : isPercent
      ? {
        stubBg: 'bg-brand-800',
        stubBadgeBg: 'bg-white/15 text-white',
        typeLabel: 'Giảm theo %',
        typeChip: 'bg-brand-50 text-brand-700 border-brand-200',
        codeIcon: 'text-brand-700',
        progressFill: isLowStock ? 'bg-accent-600' : 'bg-brand-600',
        ctaBtn: 'bg-brand-700 hover:bg-brand-800 text-white',
        Icon: Percent,
      }
      : {
        stubBg: 'bg-accent-600',
        stubBadgeBg: 'bg-white/15 text-white',
        typeLabel: 'Giảm tiền mặt',
        typeChip: 'bg-accent-50 text-accent-700 border-accent-200',
        codeIcon: 'text-accent-600',
        progressFill: isLowStock ? 'bg-status-danger' : 'bg-accent-500',
        ctaBtn: 'bg-brand-700 hover:bg-brand-800 text-white',
        Icon: Banknote,
      };

  const StubIcon = theme.Icon;

  // Nhãn giá trị chính bên trái
  const primaryValue = (() => {
    if (isFreeShip) {
      if (voucher.LoaiGiam === 'phantram') return `-${voucher.GiaTriGiam}%`;
      if (voucher.LoaiGiam === 'tien' || Number(voucher.GiaTriGiam) > 0) {
        return formatCompactVND(voucher.GiaTriGiam);
      }
      return 'FREE';
    }
    if (voucher.LoaiGiam === 'phantram') return `-${voucher.GiaTriGiam}%`;
    return formatCompactVND(voucher.GiaTriGiam);
  })();

  // Tiêu đề chi tiết bên phải
  const titleText = (() => {
    if (isFreeShip) {
      if (voucher.LoaiGiam === 'phantram') {
        return `Giảm ${voucher.GiaTriGiam}% phí vận chuyển${voucher.GiamToiDa ? ` (tối đa ${formatVND(voucher.GiamToiDa)})` : ''
          }`;
      }
      if (Number(voucher.GiaTriGiam) > 0) {
        return `Giảm ${formatVND(voucher.GiaTriGiam)} phí vận chuyển`;
      }
      return `Miễn phí vận chuyển${voucher.GiamToiDa ? ` (tối đa ${formatVND(voucher.GiamToiDa)})` : ' toàn quốc'
        }`;
    }
    if (voucher.LoaiGiam === 'phantram') {
      return `Giảm ${voucher.GiaTriGiam}% giá trị đơn${voucher.GiamToiDa ? ` (tối đa ${formatVND(voucher.GiamToiDa)})` : ''
        }`;
    }
    return `Giảm trực tiếp ${formatVND(voucher.GiaTriGiam)}`;
  })();

  return (
    <article className="group relative flex flex-col sm:flex-row bg-surface-card rounded-2xl border border-line hover:border-brand-300 hover:-translate-y-0.5 hover:shadow-card-hover shadow-card transition-all duration-300 ease-smooth overflow-hidden">
      {/* ── CUỐNG VÉ TRÁI: Mức giảm & Phân loại ── */}
      <div
        className={`relative sm:w-44 shrink-0 px-5 py-5 flex sm:flex-col items-center justify-between sm:justify-center text-white select-none ${theme.stubBg}`}
      >
        {/* Đường răng cưa đục lỗ tinh tế phía cạnh trái (desktop) */}
        <div
          aria-hidden="true"
          className="hidden sm:flex flex-col justify-between absolute left-0 top-3 bottom-3 -translate-x-1/2 pointer-events-none"
        >
          {[0, 1, 2, 3, 4].map((dot) => (
            <span key={dot} className="w-2.5 h-2.5 rounded-full bg-canvas" />
          ))}
        </div>

        <div className="relative z-10 flex sm:flex-col items-center gap-3 sm:gap-2 text-left sm:text-center">
          <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
            <StubIcon className="w-5 h-5 text-white" aria-hidden="true" />
          </div>
          <div>
            <span
              className={`inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full mb-1.5 ${theme.stubBadgeBg}`}
            >
              {theme.typeLabel}
            </span>
            <p className="font-display text-2xl sm:text-[26px] font-extrabold tracking-tight leading-none tabular-nums">
              {primaryValue}
            </p>
            {voucher.GiamToiDa > 0 && (
              <p className="text-[11px] text-white/90 font-medium mt-1.5 tabular-nums">
                Tối đa {formatCompactVND(voucher.GiamToiDa)}
              </p>
            )}
          </div>
        </div>

        {/* Rãnh đục lỗ kiểu Coupon Ticket (desktop: trên/dưới đường cắt) */}
        <span
          aria-hidden="true"
          className="hidden sm:block absolute -top-3 -right-3 w-6 h-6 rounded-full bg-canvas border border-line z-20"
        />
        <span
          aria-hidden="true"
          className="hidden sm:block absolute -bottom-3 -right-3 w-6 h-6 rounded-full bg-canvas border border-line z-20"
        />
      </div>

      {/* Đường cắt nét đứt giữa cuống vé và thân vé */}
      <div
        aria-hidden="true"
        className="hidden sm:block w-0 border-l-2 border-dashed border-line-strong my-4 shrink-0"
      />
      <div aria-hidden="true" className="relative block sm:hidden">
        <div className="h-0 border-t-2 border-dashed border-line-strong mx-4" />
        <span className="absolute -left-3 -top-3 w-6 h-6 rounded-full bg-canvas border border-line" />
        <span className="absolute -right-3 -top-3 w-6 h-6 rounded-full bg-canvas border border-line" />
      </div>

      {/* ── THÂN VÉ PHẢI: Mã Code, Điều kiện, Thanh tiến trình lượt & Nút thao tác ── */}
      <div className="flex-1 p-4 sm:p-5 flex flex-col justify-between gap-3.5 min-w-0">
        <div className="space-y-2.5">
          {/* Dòng trên: Mã Code + Trạng thái hạn/lượt */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-subtle border border-line">
              <Ticket className={`w-3.5 h-3.5 shrink-0 ${theme.codeIcon}`} aria-hidden="true" />
              <span className="font-mono text-xs font-bold tracking-wider text-ink">
                {voucher.Code}
              </span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {isExpiringSoon && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-status-danger-bg text-status-danger-text border border-status-danger-border">
                  Sắp hết hạn
                </span>
              )}
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${theme.typeChip}`}
              >
                {theme.typeLabel}
              </span>
            </div>
          </div>

          {/* Tiêu đề mức giảm */}
          <h3 className="font-display text-[15px] font-bold text-ink leading-snug">
            {titleText}
          </h3>

          {/* Điều kiện đơn tối thiểu & Hạn sử dụng */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-4 text-xs text-ink-muted">
            <span className="inline-flex items-center gap-1.5">
              <ShoppingBag className="w-3.5 h-3.5 text-ink-subtle shrink-0" aria-hidden="true" />
              {Number(voucher.GiaTriToiThieu) > 0 ? (
                <span>
                  Đơn tối thiểu{' '}
                  <strong className="text-ink font-semibold tabular-nums">
                    {formatVND(voucher.GiaTriToiThieu)}
                  </strong>
                </span>
              ) : (
                <span className="text-status-success-text font-medium">Áp dụng mọi đơn hàng</span>
              )}
            </span>

            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-ink-subtle shrink-0" aria-hidden="true" />
              <span>
                HSD:{' '}
                <strong
                  className={`font-semibold tabular-nums ${isExpiringSoon ? 'text-status-danger' : 'text-ink'
                    }`}
                >
                  {formatDateVN(voucher.NgayHetHan)}
                </strong>
              </span>
            </span>
          </div>

          {/* Thanh tiến trình lượt còn lại */}
          <div className="space-y-1 pt-0.5">
            <div className="flex items-center justify-between text-[11px]">
              <span
                className={`font-semibold ${isLowStock ? 'text-accent-700' : 'text-ink-muted'
                  }`}
              >
                {isLowStock ? 'Sắp hết lượt sử dụng' : 'Đang phát hành'}
              </span>
              <span className="font-semibold text-ink tabular-nums">
                Còn {remainingQty} lượt
              </span>
            </div>
            <div className="w-full h-1.5 bg-surface-subtle rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${theme.progressFill}`}
                style={{ width: `${usageProgressPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Nút Lưu mã, Sao chép mã & Dùng ngay */}
        <div className="flex items-center gap-2 pt-3 border-t border-line-subtle">
          <button
            type="button"
            onClick={() => onToggleSave(voucher)}
            aria-pressed={isSaved}
            className={`inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer shrink-0 ${isSaved
                ? 'bg-brand-50 border-brand-300 text-brand-700'
                : 'bg-surface-card border-line-strong text-ink-secondary hover:bg-surface-subtle hover:text-ink'
              }`}
            title={isSaved ? 'Đã lưu vào danh sách ưu tiên' : 'Lưu mã để dùng khi thanh toán'}
          >
            {isSaved ? (
              <>
                <BookmarkCheck className="w-3.5 h-3.5 text-brand-700" aria-hidden="true" />
                <span>Đã lưu</span>
              </>
            ) : (
              <>
                <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Lưu mã</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onCopy(voucher.Code)}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${isCopied
                ? 'bg-status-success-bg border-status-success-border text-status-success-text'
                : 'bg-surface-card border-line-strong text-ink-secondary hover:bg-surface-subtle hover:text-ink'
              }`}
          >
            {isCopied ? (
              <>
                <Check className="w-3.5 h-3.5 text-status-success" aria-hidden="true" />
                <span>Đã sao chép</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sao chép mã</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onUseNow(voucher)}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl text-xs font-bold transition-colors cursor-pointer ${theme.ctaBtn}`}
          >
            <span>Dùng ngay</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
};

/* ─── Skeleton Loading ─────────────────────────────────────────────────────── */
const VoucherSkeleton = () => (
  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
    {[1, 2, 3, 4].map((i) => (
      <div
        key={i}
        className="flex flex-col sm:flex-row bg-surface-card rounded-2xl border border-line overflow-hidden animate-pulse"
      >
        <div className="sm:w-44 h-28 sm:h-44 bg-surface-subtle shrink-0" />
        <div className="flex-1 p-5 space-y-3">
          <div className="flex justify-between">
            <div className="h-6 w-28 bg-surface-subtle rounded-lg" />
            <div className="h-5 w-20 bg-surface-subtle rounded-full" />
          </div>
          <div className="h-5 w-3/4 bg-surface-subtle rounded" />
          <div className="h-4 w-2/3 bg-canvas rounded" />
          <div className="h-1.5 w-full bg-surface-subtle rounded-full" />
          <div className="flex gap-2 pt-2">
            <div className="h-9 w-24 bg-surface-subtle rounded-xl" />
            <div className="h-9 flex-1 bg-surface-subtle rounded-xl" />
            <div className="h-9 flex-1 bg-surface-subtle rounded-xl" />
          </div>
        </div>
      </div>
    ))}
  </div>
);

/* ─── VouchersPage ─────────────────────────────────────────────────────────── */
const VouchersPage = () => {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { totalCartCount } = useCart();

  const [giamGiaDon, setGiamGiaDon] = useState([]);
  const [freeShip, setFreeShip] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'discount' | 'freeship'
  const [searchCode, setSearchCode] = useState('');
  const [copiedCode, setCopiedCode] = useState('');
  const [savedCodes, setSavedCodes] = useState(() => {
    try {
      const raw = sessionStorage.getItem(SAVED_VOUCHERS_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const fetchAvailableVouchers = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.get('/vouchers/available');
      if (res.data?.success && res.data?.data) {
        const data = res.data.data;
        setGiamGiaDon(Array.isArray(data.giamGiaDon) ? data.giamGiaDon : []);
        setFreeShip(Array.isArray(data.freeShip) ? data.freeShip : []);
      } else {
        setGiamGiaDon([]);
        setFreeShip([]);
      }
    } catch (err) {
      console.error('Lỗi khi tải kho voucher:', err);
      setError('Không thể tải danh sách ưu đãi lúc này. Vui lòng thử lại sau.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAvailableVouchers();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const normalizedSearch = searchCode.trim().toLowerCase();

  const filteredDiscount = useMemo(() => {
    if (!normalizedSearch) return giamGiaDon;
    return giamGiaDon.filter(
      (v) =>
        String(v.Code || '').toLowerCase().includes(normalizedSearch) ||
        String(v.GiaTriGiam || '').includes(normalizedSearch)
    );
  }, [giamGiaDon, normalizedSearch]);

  const filteredFreeShip = useMemo(() => {
    if (!normalizedSearch) return freeShip;
    return freeShip.filter(
      (v) =>
        String(v.Code || '').toLowerCase().includes(normalizedSearch) ||
        String(v.GiaTriGiam || '').includes(normalizedSearch)
    );
  }, [freeShip, normalizedSearch]);

  const totalCount = giamGiaDon.length + freeShip.length;

  const handleCopyCode = async (code) => {
    const ok = await copyTextToClipboard(code);
    setCopiedCode(code);
    if (ok) {
      toast.success(`Đã sao chép mã ${code}!`, { id: `copy-${code}`, duration: 2500 });
    } else {
      toast.success(`Mã ưu đãi của bạn: ${code}`, { id: `copy-${code}`, duration: 3000 });
    }
    setTimeout(() => {
      setCopiedCode((prev) => (prev === code ? '' : prev));
    }, 2200);
  };

  const handleToggleSave = (voucher) => {
    const code = voucher.Code;
    const exists = savedCodes.includes(code);
    const next = exists ? savedCodes.filter((c) => c !== code) : [...savedCodes, code];
    setSavedCodes(next);
    try {
      sessionStorage.setItem(SAVED_VOUCHERS_KEY, JSON.stringify(next));
      if (!exists) {
        sessionStorage.setItem('preferred_voucher_code', code);
      }
    } catch {
      // ignore storage errors
    }
    if (exists) {
      toast(`Đã bỏ lưu mã ${code}`, { id: `save-${code}`, duration: 2000 });
    } else {
      toast.success(`Đã lưu mã ${code} để áp dụng khi thanh toán!`, {
        id: `save-${code}`,
        duration: 2500,
      });
    }
  };

  const handleUseNow = async (voucher) => {
    await copyTextToClipboard(voucher.Code);
    try {
      sessionStorage.setItem('preferred_voucher_code', voucher.Code);
      if (!savedCodes.includes(voucher.Code)) {
        const next = [...savedCodes, voucher.Code];
        setSavedCodes(next);
        sessionStorage.setItem(SAVED_VOUCHERS_KEY, JSON.stringify(next));
      }
    } catch {
      // ignore storage errors
    }

    if (isAuthenticated && totalCartCount > 0) {
      toast.success(`Đã sao chép mã ${voucher.Code}. Chuyển sang giỏ hàng để áp dụng!`, {
        id: 'use-voucher',
        duration: 3000,
      });
      navigate('/cart', { state: { prefillVoucherCode: voucher.Code } });
    } else {
      toast.success(`Đã sao chép mã ${voucher.Code}. Hãy chọn điện thoại yêu thích để áp dụng!`, {
        id: 'use-voucher',
        duration: 3000,
      });
      navigate('/products');
    }
  };

  const showDiscountSection = activeTab === 'all' || activeTab === 'discount';
  const showFreeShipSection = activeTab === 'all' || activeTab === 'freeship';

  return (
    <div className="min-h-screen bg-canvas font-sans text-ink antialiased flex flex-col">
      <Navbar />

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* ── Breadcrumb ── */}
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-ink-muted">
          <Link
            to="/"
            className="inline-flex items-center gap-1 hover:text-brand-700 transition-colors"
          >
            <Home className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Trang chủ</span>
          </Link>
          <ChevronRight className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
          <span className="text-ink font-semibold">Ưu đãi &amp; Kho Voucher</span>
        </nav>

        {/* ── Header Banner Kho Voucher (Solid SmartZone Cobalt, không AI gradient) ── */}
        <section className="relative overflow-hidden rounded-2xl bg-brand-900 text-white p-6 sm:p-8 lg:p-10">
          <svg
            aria-hidden="true"
            className="absolute -right-12 -bottom-16 w-72 h-72 text-brand-700/40 pointer-events-none"
            viewBox="0 0 240 240"
            fill="none"
          >
            <circle cx="120" cy="120" r="108" stroke="currentColor" strokeWidth="1.25" />
            <circle cx="120" cy="120" r="72" stroke="currentColor" strokeWidth="1" strokeDasharray="6 6" />
          </svg>

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-2.5 max-w-2xl">
              <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight leading-tight text-white">
                Kho Mã Giảm Giá &amp; Miễn Phí Vận Chuyển
              </h1>
              <p className="text-sm sm:text-base text-brand-100 leading-relaxed">
                Lưu hoặc sao chép nhanh mã ưu đãi chính hãng. SmartZone hỗ trợ{' '}
                <strong className="text-white font-semibold">
                  áp dụng đồng thời 01 mã Giảm giá đơn hàng + 01 mã Freeship
                </strong>{' '}
                trên cùng một đơn thanh toán.
              </p>
            </div>

            {/* Thống kê thực tế từ API (tách bằng đường mảnh, không card lồng card) */}
            <div className="flex items-center divide-x divide-white/15 shrink-0 pt-4 lg:pt-0 border-t lg:border-t-0 border-white/15">
              <div className="pr-6">
                <p className="text-xs text-brand-200 font-medium">Mã giảm giá</p>
                <p className="font-display text-2xl sm:text-3xl font-extrabold text-white tabular-nums mt-0.5">
                  {giamGiaDon.length}
                </p>
              </div>
              <div className="px-6">
                <p className="text-xs text-brand-200 font-medium">Mã Freeship</p>
                <p className="font-display text-2xl sm:text-3xl font-extrabold text-white tabular-nums mt-0.5">
                  {freeShip.length}
                </p>
              </div>
              <div className="pl-6">
                <p className="text-xs text-brand-200 font-medium">Đã lưu</p>
                <p className="font-display text-2xl sm:text-3xl font-extrabold text-accent-300 tabular-nums mt-0.5">
                  {savedCodes.length}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ── Thanh Bộ Lọc & Tìm Kiếm Mã ── */}
        <section className="flex flex-col md:flex-row md:items-center justify-between gap-3.5 bg-surface-card p-3.5 sm:p-4 rounded-2xl border border-line">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0">
            {[
              { id: 'all', label: `Tất cả (${totalCount})`, icon: Gift },
              { id: 'discount', label: `Giảm giá đơn (${giamGiaDon.length})`, icon: Tag },
              { id: 'freeship', label: `Freeship (${freeShip.length})`, icon: Truck },
            ].map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${active
                      ? 'bg-brand-700 text-white'
                      : 'bg-surface-subtle text-ink-secondary hover:bg-surface-hover hover:text-ink'
                    }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full md:w-72">
            <Search
              className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchCode}
              onChange={(e) => setSearchCode(e.target.value)}
              aria-label="Tìm theo mã voucher"
              placeholder="Tìm mã voucher..."
              className="w-full h-9 pl-10 pr-9 rounded-xl bg-canvas border border-line-strong text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:bg-surface-card focus:border-brand-600 focus:ring-2 focus:ring-brand-500/20 transition-colors"
            />
            {searchCode && (
              <button
                type="button"
                onClick={() => setSearchCode('')}
                aria-label="Xóa từ khóa tìm mã"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 flex items-center justify-center rounded-md text-ink-subtle hover:text-ink hover:bg-surface-subtle cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </section>

        {/* ── Danh Sách Coupon Ticket ── */}
        {loading ? (
          <VoucherSkeleton />
        ) : error ? (
          <div className="bg-surface-card rounded-2xl border border-status-danger-border p-10 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-xl bg-status-danger-bg text-status-danger flex items-center justify-center">
              <AlertCircle className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold text-ink">Không thể tải ưu đãi</h2>
              <p className="text-sm text-ink-muted">{error}</p>
            </div>
            <button
              type="button"
              onClick={fetchAvailableVouchers}
              className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-sm font-bold transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span>Thử lại</span>
            </button>
          </div>
        ) : (
          <div key={activeTab} className="space-y-10 animate-tab-panel">
            {/* ── KHU VỰC 1: MÃ GIẢM GIÁ ĐIỆN THOẠI (% & TIỀN MẶT) ── */}
            {showDiscountSection && (
              <section className="space-y-4" aria-labelledby="section-discount-vouchers">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <h2
                      id="section-discount-vouchers"
                      className="font-display text-lg sm:text-xl font-extrabold text-ink tracking-tight"
                    >
                      Mã Giảm Giá Điện Thoại &amp; Phụ Kiện
                    </h2>
                    <p className="text-xs sm:text-sm text-ink-muted mt-0.5">
                      Phân loại rõ voucher giảm theo phần trăm (%) và giảm tiền mặt trực tiếp trên đơn hàng
                    </p>
                  </div>
                  <span className="hidden sm:inline-flex items-center px-3 py-1 rounded-full bg-brand-50 text-brand-700 text-xs font-bold border border-brand-200 tabular-nums shrink-0">
                    {filteredDiscount.length} mã khả dụng
                  </span>
                </div>

                {filteredDiscount.length > 0 ? (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    {filteredDiscount.map((voucher) => (
                      <VoucherCard
                        key={voucher.MaVoucher}
                        voucher={voucher}
                        isCopied={copiedCode === voucher.Code}
                        isSaved={savedCodes.includes(voucher.Code)}
                        onCopy={handleCopyCode}
                        onToggleSave={handleToggleSave}
                        onUseNow={handleUseNow}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="bg-surface-card rounded-2xl border border-dashed border-line-strong p-8 text-center text-ink-muted text-sm">
                    {normalizedSearch
                      ? `Không tìm thấy mã giảm giá nào khớp với "${searchCode}".`
                      : 'Hiện chưa có mã giảm giá đơn hàng nào đang hoạt động.'}
                  </div>
                )}
              </section>
            )}

            {/* ── KHU VỰC 2: MÃ MIỄN PHÍ VẬN CHUYỂN (FREESHIP) ── */}
            {showFreeShipSection && (
              <section className="space-y-4" aria-labelledby="section-freeship-vouchers">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <h2
                      id="section-freeship-vouchers"
                      className="font-display text-lg sm:text-xl font-extrabold text-ink tracking-tight"
                    >
                      Mã Miễn Phí Vận Chuyển (Freeship)
                    </h2>
                    <p className="text-xs sm:text-sm text-ink-muted mt-0.5">
                      Hỗ trợ phí giao hàng, có thể dùng đồng thời cùng mã giảm giá đơn hàng
                    </p>
                  </div>
                  <span className="hidden sm:inline-flex items-center px-3 py-1 rounded-full bg-status-success-bg text-status-success-text text-xs font-bold border border-status-success-border tabular-nums shrink-0">
                    {filteredFreeShip.length} mã khả dụng
                  </span>
                </div>

                {filteredFreeShip.length > 0 ? (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    {filteredFreeShip.map((voucher) => (
                      <VoucherCard
                        key={voucher.MaVoucher}
                        voucher={voucher}
                        isCopied={copiedCode === voucher.Code}
                        isSaved={savedCodes.includes(voucher.Code)}
                        onCopy={handleCopyCode}
                        onToggleSave={handleToggleSave}
                        onUseNow={handleUseNow}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="bg-surface-card rounded-2xl border border-dashed border-line-strong p-8 text-center text-ink-muted text-sm">
                    {normalizedSearch
                      ? `Không tìm thấy mã Freeship nào khớp với "${searchCode}".`
                      : 'Hiện chưa có mã miễn phí vận chuyển nào đang hoạt động.'}
                  </div>
                )}
              </section>
            )}
          </div>
        )}

        {/* ── CTA Cuối Trang ── */}
        <section className="bg-surface-card rounded-2xl border border-line p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-accent-50 border border-accent-200 text-accent-600 flex items-center justify-center shrink-0">
              <Ticket className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-ink">
                Đã chọn được mã ưu đãi phù hợp?
              </h3>
              <p className="text-xs sm:text-sm text-ink-muted mt-0.5">
                Khám phá điện thoại và phụ kiện tại SmartZone, sau đó áp dụng trực tiếp trong giỏ hàng.
              </p>
            </div>
          </div>
          <Link
            to="/products"
            className="inline-flex items-center justify-center gap-2 h-10 px-5 rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-sm font-bold transition-colors shrink-0 w-full sm:w-auto"
          >
            <span>Khám phá điện thoại</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </section>
      </main>

      <Footer />
    </div>
  );
};

export default VouchersPage;
