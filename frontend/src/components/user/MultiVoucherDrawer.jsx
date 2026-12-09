import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import {
  X,
  Ticket,
  Truck,
  Tag,
  Check,
  Clock,
  Sparkles,
  AlertCircle,
  Percent,
  Search,
  Loader2,
} from 'lucide-react';
import api from '../../services/api';

const formatVND = (price) =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(Number(price) || 0);

const formatCompactVND = (amount) => {
  const num = Number(amount) || 0;
  if (num >= 1000000) {
    const m = num / 1000000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}TR`;
  }
  if (num >= 1000) {
    const k = num / 1000;
    return `${Number.isInteger(k) ? k : k.toFixed(0)}K`;
  }
  return `${num}đ`;
};

const isFreeShipVoucher = (v) =>
  Boolean(v && (v.NhomVoucher === 'FreeShip' || String(v.LoaiGiam || '').toLowerCase() === 'freeship'));

const getVoucherHeadline = (v) => {
  const isShip = isFreeShipVoucher(v);
  const loai = String(v.LoaiGiam || '').toLowerCase();
  const val = Number(v.GiaTriGiam) || 0;
  const cap = Number(v.GiamToiDa) || 0;

  if (isShip) {
    if (loai === 'phantram') {
      return `Giảm ${val}% phí vận chuyển${cap > 0 ? ` (tối đa ${formatVND(cap)})` : ''}`;
    }
    if (val > 0) {
      return `Giảm ${formatVND(val)} phí vận chuyển${cap > 0 ? ` (tối đa ${formatVND(cap)})` : ''}`;
    }
    return `Miễn phí vận chuyển${cap > 0 ? ` (tối đa ${formatVND(cap)})` : ''}`;
  }

  if (loai === 'phantram') {
    return `Giảm ${val}% đơn hàng${cap > 0 ? ` (tối đa ${formatVND(cap)})` : ''}`;
  }
  return `Giảm ${formatVND(val)}`;
};

const getVoucherShortBadge = (v) => {
  const isShip = isFreeShipVoucher(v);
  const loai = String(v.LoaiGiam || '').toLowerCase();
  const val = Number(v.GiaTriGiam) || 0;

  if (loai === 'phantram') return `-${val}%`;
  if (isShip && val <= 0) return 'FREE';
  return formatCompactVND(val);
};

const MultiVoucherDrawer = ({
  isOpen,
  onClose,
  availableVouchers = [],
  orderSubtotal = 0,
  shippingFee = 0,
  initialGiamGiaDon = null,
  initialFreeShip = null,
  onApplySuccess,
}) => {
  const [selectedOrderCode, setSelectedOrderCode] = useState('');
  const [selectedShipCode, setSelectedShipCode] = useState('');
  const [voucherSearchTerm, setVoucherSearchTerm] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [customVouchers, setCustomVouchers] = useState([]);
  const [shouldRender, setShouldRender] = useState(isOpen);
  const [animating, setAnimating] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setShouldRender(true);
      let raf1 = 0;
      let raf2 = 0;
      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => setAnimating(true));
      });
      return () => {
        cancelAnimationFrame(raf1);
        cancelAnimationFrame(raf2);
      };
    }

    setAnimating(false);
    const timer = setTimeout(() => setShouldRender(false), 500);
    return () => clearTimeout(timer);
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      setSelectedOrderCode(initialGiamGiaDon?.Code || '');
      setSelectedShipCode(initialFreeShip?.Code || '');
      setVoucherSearchTerm('');
      const extras = [initialGiamGiaDon, initialFreeShip].filter(
        (v) => v && v.Code && !availableVouchers.some((av) => av.Code === v.Code)
      );
      setCustomVouchers(extras);
    }
  }, [isOpen, initialGiamGiaDon, initialFreeShip, availableVouchers]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  const mergedVouchers = useMemo(() => {
    const map = new Map();
    [...availableVouchers, ...customVouchers].forEach((v) => {
      if (v && v.Code) map.set(v.Code.toUpperCase(), v);
    });
    return Array.from(map.values());
  }, [availableVouchers, customVouchers]);

  const normalizedSearchTerm = voucherSearchTerm.trim().toLowerCase();

  const matchesSearch = (v) => {
    if (!normalizedSearchTerm) return true;
    const code = String(v.Code || '').toLowerCase();
    const headline = String(getVoucherHeadline(v) || '').toLowerCase();
    const desc = String(v.MoTa || v.TenVoucher || '').toLowerCase();
    return (
      code.includes(normalizedSearchTerm) ||
      headline.includes(normalizedSearchTerm) ||
      desc.includes(normalizedSearchTerm)
    );
  };

  const orderVouchers = useMemo(() => {
    const list = mergedVouchers.filter((v) => !isFreeShipVoucher(v) && matchesSearch(v));
    return list.sort((a, b) => {
      const aElig = orderSubtotal >= Number(a.GiaTriToiThieu || 0) ? 1 : 0;
      const bElig = orderSubtotal >= Number(b.GiaTriToiThieu || 0) ? 1 : 0;
      if (bElig !== aElig) return bElig - aElig;
      return Number(b.GiaTriGiam || 0) - Number(a.GiaTriGiam || 0);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mergedVouchers, orderSubtotal, normalizedSearchTerm]);

  const freeShipVouchers = useMemo(() => {
    const list = mergedVouchers.filter((v) => isFreeShipVoucher(v) && matchesSearch(v));
    return list.sort((a, b) => {
      const aElig = orderSubtotal >= Number(a.GiaTriToiThieu || 0) ? 1 : 0;
      const bElig = orderSubtotal >= Number(b.GiaTriToiThieu || 0) ? 1 : 0;
      if (bElig !== aElig) return bElig - aElig;
      return Number(b.GiaTriGiam || 0) - Number(a.GiaTriGiam || 0);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mergedVouchers, orderSubtotal, normalizedSearchTerm]);

  const selectedCount = (selectedOrderCode ? 1 : 0) + (selectedShipCode ? 1 : 0);

  const handleSearchVoucher = () => {
    const term = voucherSearchTerm.trim();
    setVoucherSearchTerm(term);
  };

  const handleConfirmApply = async () => {
    const codes = [selectedOrderCode, selectedShipCode].filter(Boolean);

    if (codes.length === 0) {
      onApplySuccess({
        soTienGiamDon: 0,
        soTienGiamShip: 0,
        tongTienGiam: 0,
        vouchers: { giamGiaDon: null, freeShip: null },
        appliedVouchers: [],
      });
      toast.success('Đã gỡ tất cả mã giảm giá.');
      onClose();
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post('/vouchers/apply-multi', {
        codes,
        tongTienHang: orderSubtotal,
        phiShip: Number(shippingFee) || 0,
      });

      if (res.data?.success && res.data.data) {
        onApplySuccess(res.data.data);
        toast.success(
          codes.length === 2
            ? `Đã áp dụng đồng thời 2 mã (${codes.join(' + ')})!`
            : `Áp dụng mã ${codes[0]} thành công!`
        );
        onClose();
      } else {
        toast.error(res.data?.message || 'Không thể áp dụng mã giảm giá');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể áp dụng mã giảm giá đã chọn');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen && !shouldRender) return null;

  const renderVoucherTicket = (voucher, group) => {
    const isShip = group === 'FreeShip';
    const minReq = Number(voucher.GiaTriToiThieu || 0);
    const isEligible = orderSubtotal >= minReq;
    const shortfall = Math.max(0, minReq - orderSubtotal);
    const isSelected = isShip
      ? selectedShipCode === voucher.Code
      : selectedOrderCode === voucher.Code;

    const handleToggle = () => {
      if (!isEligible) return;
      if (isShip) {
        setSelectedShipCode((prev) => (prev === voucher.Code ? '' : voucher.Code));
      } else {
        setSelectedOrderCode((prev) => (prev === voucher.Code ? '' : voucher.Code));
      }
    };

    return (
      <div
        key={voucher.MaVoucher || voucher.Code}
        role="button"
        tabIndex={isEligible ? 0 : -1}
        aria-disabled={!isEligible}
        onClick={handleToggle}
        onKeyDown={(e) => {
          if (isEligible && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            handleToggle();
          }
        }}
        className={`relative flex rounded-2xl border overflow-hidden transition-colors select-none ${
          !isEligible
            ? 'opacity-55 bg-canvas border-line cursor-not-allowed'
            : isSelected
            ? isShip
              ? 'bg-status-success-bg/50 border-status-success cursor-pointer'
              : 'bg-brand-50/60 border-brand-600 cursor-pointer'
            : 'bg-surface-card border-line hover:border-brand-300 cursor-pointer'
        }`}
      >
        {/* Ticket Left Stub */}
        <div
          className={`w-24 sm:w-28 shrink-0 flex flex-col items-center justify-center px-2 py-3 text-white text-center ${
            !isEligible
              ? 'bg-ink-subtle'
              : isShip
              ? 'bg-status-success-strong'
              : 'bg-brand-700'
          }`}
        >
          <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center mb-1">
            {isShip ? (
              <Truck className="w-4 h-4 text-white" aria-hidden="true" />
            ) : String(voucher.LoaiGiam).toLowerCase() === 'phantram' ? (
              <Percent className="w-4 h-4 text-white" aria-hidden="true" />
            ) : (
              <Tag className="w-4 h-4 text-white" aria-hidden="true" />
            )}
          </div>
          <span className="font-display text-base sm:text-lg font-extrabold leading-none tracking-tight tabular-nums">
            {getVoucherShortBadge(voucher)}
          </span>
          <span className="text-[10px] font-semibold mt-1 px-1.5 py-0.5 rounded bg-white/20">
            {isShip ? 'Freeship' : 'Giảm đơn'}
          </span>
        </div>

        {/* Dashed divider */}
        <div className="w-0 border-l border-dashed border-line-strong my-2.5 shrink-0" />

        {/* Ticket Body */}
        <div className="flex-1 p-3 sm:p-3.5 flex items-center justify-between gap-3 min-w-0">
          <div className="flex flex-col gap-1 min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className={`font-mono text-xs font-bold px-2 py-0.5 rounded-md border ${
                  isShip
                    ? 'bg-status-success-bg text-status-success-text border-status-success-border'
                    : 'bg-brand-50 text-brand-700 border-brand-200'
                }`}
              >
                {voucher.Code}
              </span>
              {voucher.SoLuong !== undefined && (
                <span className="text-[11px] font-medium text-ink-muted bg-surface-subtle px-1.5 py-0.5 rounded tabular-nums">
                  Còn {voucher.SoLuong}
                </span>
              )}
            </div>

            <p className="text-xs sm:text-sm font-bold text-ink leading-snug">
              {getVoucherHeadline(voucher)}
            </p>

            <div className="flex items-center flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-ink-muted tabular-nums">
              <span>
                Đơn tối thiểu:{' '}
                <strong className="text-ink-secondary">
                  {minReq > 0 ? formatVND(minReq) : '0 ₫'}
                </strong>
              </span>
              {voucher.NgayHetHan && (
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3 h-3 text-ink-subtle" aria-hidden="true" />
                  HSD: {new Date(voucher.NgayHetHan).toLocaleDateString('vi-VN')}
                </span>
              )}
            </div>

            {!isEligible && (
              <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-status-warning-text bg-status-warning-bg border border-status-warning-border px-2 py-0.5 rounded-md w-fit tabular-nums">
                <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>Mua thêm {formatVND(shortfall)} để sử dụng mã này</span>
              </p>
            )}
          </div>

          {/* Radio Indicator */}
          <div className="shrink-0">
            <div
              className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition-colors ${
                !isEligible
                  ? 'border-line-strong bg-surface-subtle'
                  : isSelected
                  ? isShip
                    ? 'border-status-success-strong bg-status-success-strong text-white'
                    : 'border-brand-700 bg-brand-700 text-white'
                  : 'border-line-strong bg-surface-card'
              }`}
            >
              {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" aria-hidden="true" />}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return createPortal(
    <div
      id="multi-voucher-drawer-overlay"
      className={`fixed inset-0 z-[1100] flex justify-end bg-ink/45 transition-opacity duration-500 ease-smooth ${
        animating ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="multi-voucher-drawer-title"
        onClick={(e) => e.stopPropagation()}
        className={`w-full sm:max-w-xl h-full bg-canvas border-l border-line shadow-modal flex flex-col overflow-hidden transform transition-transform duration-500 ease-smooth ${
          animating ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Header */}
        <div className="bg-surface-card border-b border-line px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-brand-700 text-white flex items-center justify-center shrink-0">
              <Ticket className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="multi-voucher-drawer-title"
                className="font-display text-base font-bold text-ink leading-tight truncate"
              >
                Chọn SmartZone Voucher
              </h2>
              <p className="text-xs text-ink-muted truncate mt-0.5">
                Chọn tối đa 1 mã Giảm giá đơn + 1 mã Freeship
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng ngăn kéo voucher"
            className="w-9 h-9 rounded-xl bg-surface-subtle hover:bg-surface-hover text-ink-muted hover:text-ink flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Search Bar */}
        <div className="bg-surface-card border-b border-line px-5 py-3.5 shrink-0">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="drawer-voucher-input"
                type="text"
                value={voucherSearchTerm}
                onChange={(e) => setVoucherSearchTerm(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSearchVoucher();
                  }
                }}
                placeholder="Tìm mã giảm giá hoặc mã Freeship..."
                className="w-full h-10 pl-9 pr-9 rounded-xl bg-canvas border border-line-strong text-sm font-semibold uppercase tracking-wider text-ink placeholder:text-ink-subtle placeholder:normal-case placeholder:font-normal focus:bg-surface-card focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-600"
              />
              {voucherSearchTerm && (
                <button
                  type="button"
                  onClick={() => setVoucherSearchTerm('')}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md text-ink-subtle hover:text-ink flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
            <button
              id="drawer-apply-manual-btn"
              type="button"
              onClick={handleSearchVoucher}
              disabled={!voucherSearchTerm.trim()}
              className="px-4 h-10 rounded-xl bg-ink hover:bg-ink-secondary text-white text-xs font-semibold transition-colors disabled:opacity-45 disabled:cursor-not-allowed shrink-0 cursor-pointer"
            >
              Tìm mã
            </button>
          </div>

          <div className="mt-2 flex items-center justify-between text-xs text-ink-muted">
            <span className="tabular-nums">
              Giá trị đơn hàng:{' '}
              <strong className="text-ink font-semibold">{formatVND(orderSubtotal)}</strong>
            </span>
            {selectedCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedOrderCode('');
                  setSelectedShipCode('');
                }}
                className="text-status-danger-text hover:underline font-semibold cursor-pointer"
              >
                Bỏ chọn tất cả
              </button>
            )}
          </div>
        </div>

        {/* Scrollable 2-Group Voucher List */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          <section className="space-y-3" aria-labelledby="drawer-group-order">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-brand-50 text-brand-700 flex items-center justify-center">
                  <Tag className="w-4 h-4" aria-hidden="true" />
                </span>
                <h3 id="drawer-group-order" className="font-display text-sm font-bold text-ink">
                  Mã giảm giá đơn hàng
                </h3>
              </div>
              <span className="text-[11px] font-semibold text-brand-700 bg-brand-50 border border-brand-200 px-2.5 py-0.5 rounded-full">
                Tối đa 1 mã {selectedOrderCode ? '(Đã chọn 1)' : ''}
              </span>
            </div>

            {orderVouchers.length > 0 ? (
              <div className="space-y-2.5">
                {orderVouchers.map((v) => renderVoucherTicket(v, 'GiamGiaDon'))}
              </div>
            ) : (
              <div className="bg-surface-card rounded-2xl border border-dashed border-line-strong p-6 text-center text-xs text-ink-subtle">
                {normalizedSearchTerm
                  ? 'Không tìm thấy mã giảm giá đơn hàng phù hợp'
                  : 'Hiện chưa có mã giảm giá đơn hàng khả dụng'}
              </div>
            )}
          </section>

          <section className="space-y-3" aria-labelledby="drawer-group-ship">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-status-success-bg text-status-success-strong flex items-center justify-center">
                  <Truck className="w-4 h-4" aria-hidden="true" />
                </span>
                <h3 id="drawer-group-ship" className="font-display text-sm font-bold text-ink">
                  Mã miễn phí vận chuyển
                </h3>
              </div>
              <span className="text-[11px] font-semibold text-status-success-text bg-status-success-bg border border-status-success-border px-2.5 py-0.5 rounded-full">
                Tối đa 1 mã {selectedShipCode ? '(Đã chọn 1)' : ''}
              </span>
            </div>

            {freeShipVouchers.length > 0 ? (
              <div className="space-y-2.5">
                {freeShipVouchers.map((v) => renderVoucherTicket(v, 'FreeShip'))}
              </div>
            ) : (
              <div className="bg-surface-card rounded-2xl border border-dashed border-line-strong p-6 text-center text-xs text-ink-subtle">
                {normalizedSearchTerm
                  ? 'Không tìm thấy mã miễn phí vận chuyển phù hợp'
                  : 'Hiện chưa có mã miễn phí vận chuyển khả dụng'}
              </div>
            )}
          </section>
        </div>

        {/* Sticky Footer Actions */}
        <div className="bg-surface-card border-t border-line px-5 py-4 space-y-3 shrink-0 shadow-sticky-bar">
          <div className="flex items-center gap-1.5 text-xs text-ink-secondary min-w-0">
            <Sparkles className="w-4 h-4 text-accent-600 shrink-0" aria-hidden="true" />
            {selectedCount > 0 ? (
              <span className="truncate">
                Đã chọn <strong className="text-ink">{selectedCount} mã</strong>:{' '}
                <strong className="text-brand-700 font-mono">
                  {[selectedOrderCode, selectedShipCode].filter(Boolean).join(' + ')}
                </strong>
              </span>
            ) : (
              <span>Chưa chọn mã giảm giá nào</span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 h-11 rounded-xl border border-line-strong bg-surface-card hover:bg-surface-subtle text-ink-secondary text-sm font-semibold transition-colors cursor-pointer"
            >
              Trở lại
            </button>
            <button
              id="drawer-confirm-vouchers-btn"
              type="button"
              onClick={handleConfirmApply}
              disabled={submitting}
              className="flex-1 h-11 px-5 rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-sm font-bold transition-colors disabled:opacity-60 cursor-pointer flex items-center justify-center gap-2"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Đang áp dụng...</span>
                </>
              ) : (
                <span>
                  {selectedCount > 0
                    ? `Áp dụng (${selectedCount} mã)`
                    : 'Xác nhận (Không dùng mã)'}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default MultiVoucherDrawer;
