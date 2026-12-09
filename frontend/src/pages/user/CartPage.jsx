import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Home,
  ChevronRight,
  ShoppingCart,
  CreditCard,
  CheckCircle2,
  Trash2,
  Minus,
  Plus,
  Ticket,
  Tag,
  Truck,
  X,
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
  RefreshCw,
  Package,
  Smartphone,
  Loader2,
  AlertTriangle,
  Sparkles,
} from 'lucide-react';
import Navbar from '../../components/user/Navbar';
import Footer from '../../components/user/Footer';
import DeleteConfirmModal from '../../components/user/DeleteConfirmModal';
import MultiVoucherDrawer from '../../components/user/MultiVoucherDrawer';
import api from '../../services/api';
import { useCart } from '../../context/CartContext';

const formatVND = (price) =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(price || 0);

const CartPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { cartItems, cartLoading, updateQuantity, removeFromCart } = useCart();

  const [availableVouchers, setAvailableVouchers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState([]);

  // ── Multi-voucher state (1 mã Giảm giá đơn + 1 mã Freeship) ──
  const [appliedGiamGiaDon, setAppliedGiamGiaDon] = useState(null);
  const [appliedFreeShip, setAppliedFreeShip] = useState(null);
  const [soTienGiamDon, setSoTienGiamDon] = useState(0);
  const [soTienGiamShip, setSoTienGiamShip] = useState(0);
  const [voucherDrawerOpen, setVoucherDrawerOpen] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalTarget, setModalTarget] = useState(null);
  const hasInitializedSelection = useRef(false);
  const hasAppliedPrefill = useRef(false);

  useEffect(() => {
    fetchVouchers();
    if (!cartLoading) setIsLoading(false);
  }, [cartLoading]);

  useEffect(() => {
    if (cartItems.length > 0) {
      if (!hasInitializedSelection.current) {
        setSelectedIds(cartItems.map((item) => item.id));
        hasInitializedSelection.current = true;
      } else {
        setSelectedIds((prev) => prev.filter((id) => cartItems.some((item) => item.id === id)));
      }
    } else {
      setSelectedIds([]);
      hasInitializedSelection.current = false;
    }
  }, [cartItems]);

  const fetchVouchers = async () => {
    try {
      const res = await api.get('/vouchers/available');
      if (res.data?.success && res.data?.data) {
        const list = Array.isArray(res.data.data.all)
          ? res.data.data.all
          : [
              ...(Array.isArray(res.data.data.giamGiaDon) ? res.data.data.giamGiaDon : []),
              ...(Array.isArray(res.data.data.freeShip) ? res.data.data.freeShip : []),
            ];
        setAvailableVouchers(list);
        return;
      }
    } catch {
      // Fallback sang /vouchers/active
    }

    try {
      const res = await api.get('/vouchers/active');
      if (res.data?.success && Array.isArray(res.data.data)) {
        setAvailableVouchers(res.data.data);
      }
    } catch (err) {
      console.error('Lỗi khi tải danh sách voucher:', err);
    }
  };

  const isAllSelected =
    cartItems.length > 0 && cartItems.every((item) => selectedIds.includes(item.id));
  const isIndeterminate = selectedIds.length > 0 && !isAllSelected;

  const handleToggleAll = () => {
    if (isAllSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(cartItems.map((item) => item.id));
    }
  };
  const handleToggleItem = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleQtyChange = async (id, delta) => {
    const item = cartItems.find((x) => x.id === id);
    if (!item) return;
    const newQty = Math.max(1, Math.min(item.TonKho, item.SoLuong + delta));
    if (newQty === item.SoLuong) return;
    const result = await updateQuantity(item.MaGioHang, newQty);
    if (!result.success) {
      toast.error(result.message || 'Không thể cập nhật số lượng');
    }
  };

  const openDeleteModal = (itemId = null) => {
    setModalTarget(itemId);
    setModalOpen(true);
  };

  const handleConfirmDelete = async () => {
    try {
      if (modalTarget) {
        const result = await removeFromCart(modalTarget);
        if (result.success) {
          setSelectedIds((prev) => prev.filter((x) => x !== modalTarget));
          toast.success('Đã xóa sản phẩm khỏi giỏ hàng.');
        } else {
          toast.error(result.message || 'Xóa sản phẩm thất bại.');
        }
      } else {
        const result = await removeFromCart(selectedIds);
        if (result.success) {
          const count = selectedIds.length;
          setSelectedIds([]);
          toast.success(`Đã xóa ${count} sản phẩm khỏi giỏ hàng.`);
        } else {
          toast.error(result.message || 'Xóa sản phẩm thất bại.');
        }
      }
    } catch {
      toast.error('Xóa sản phẩm thất bại.');
    } finally {
      setModalTarget(null);
      setModalOpen(false);
    }
  };

  const selectedItems = cartItems.filter((item) => selectedIds.includes(item.id));
  const subtotal = selectedItems.reduce(
    (sum, item) => sum + Number(item.Gia) * Number(item.SoLuong),
    0
  );
  const estimatedShippingFee = selectedItems.length === 0 ? 0 : 35000;

  const totalDiscount = soTienGiamDon + (appliedFreeShip ? soTienGiamShip : 0);
  const total = Math.max(0, subtotal - soTienGiamDon);

  const handleApplyMultiResult = useCallback((data) => {
    setSoTienGiamDon(Number(data?.soTienGiamDon) || 0);
    setSoTienGiamShip(Number(data?.soTienGiamShip) || 0);
    setAppliedGiamGiaDon(data?.vouchers?.giamGiaDon || null);
    setAppliedFreeShip(data?.vouchers?.freeShip || null);
  }, []);

  const evaluateCodesWithApi = useCallback(
    async (codes, currentSubtotal, currentShipFee, silent = true) => {
      if (!codes || codes.length === 0 || currentSubtotal <= 0) {
        setSoTienGiamDon(0);
        setSoTienGiamShip(0);
        if (!codes || codes.length === 0) {
          setAppliedGiamGiaDon(null);
          setAppliedFreeShip(null);
        }
        return;
      }

      try {
        const res = await api.post('/vouchers/apply-multi', {
          codes,
          tongTienHang: currentSubtotal,
          phiShip: currentShipFee,
        });
        if (res.data?.success && res.data.data) {
          handleApplyMultiResult(res.data.data);
          if (!silent) {
            toast.success(res.data.message || 'Áp dụng mã giảm giá thành công!');
          }
        }
      } catch (err) {
        if (!silent) {
          toast.error(err.response?.data?.message || 'Không thể áp dụng mã giảm giá');
        }
      }
    },
    [handleApplyMultiResult]
  );

  useEffect(() => {
    const prefill = location.state?.prefillVoucherCode;
    if (prefill && subtotal > 0 && !hasAppliedPrefill.current) {
      hasAppliedPrefill.current = true;
      evaluateCodesWithApi([prefill], subtotal, estimatedShippingFee, false);
    }
  }, [location.state, subtotal, estimatedShippingFee, evaluateCodesWithApi]);

  const orderCodeKey = appliedGiamGiaDon?.Code || '';
  const shipCodeKey = appliedFreeShip?.Code || '';

  useEffect(() => {
    if (!orderCodeKey && !shipCodeKey) return;

    if (subtotal <= 0) {
      setSoTienGiamDon(0);
      setSoTienGiamShip(0);
      return;
    }

    const validCodes = [];
    const removedMessages = [];

    if (appliedGiamGiaDon) {
      const minReq = Number(appliedGiamGiaDon.GiaTriToiThieu || 0);
      if (subtotal < minReq) {
        setAppliedGiamGiaDon(null);
        setSoTienGiamDon(0);
        removedMessages.push(
          `Mã ${appliedGiamGiaDon.Code} đã gỡ vì đơn chưa đạt tối thiểu ${formatVND(minReq)}`
        );
      } else {
        validCodes.push(appliedGiamGiaDon.Code);
      }
    }

    if (appliedFreeShip) {
      const minReq = Number(appliedFreeShip.GiaTriToiThieu || 0);
      if (subtotal < minReq) {
        setAppliedFreeShip(null);
        setSoTienGiamShip(0);
        removedMessages.push(
          `Mã ${appliedFreeShip.Code} đã gỡ vì đơn chưa đạt tối thiểu ${formatVND(minReq)}`
        );
      } else {
        validCodes.push(appliedFreeShip.Code);
      }
    }

    if (removedMessages.length > 0) {
      removedMessages.forEach((m) => toast(m, { icon: '⚠️' }));
    }

    if (validCodes.length > 0) {
      evaluateCodesWithApi(validCodes, subtotal, estimatedShippingFee, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subtotal, estimatedShippingFee, orderCodeKey, shipCodeKey]);

  const handleRemoveSingleVoucher = async (group) => {
    if (group === 'GiamGiaDon') {
      const remaining = appliedFreeShip?.Code ? [appliedFreeShip.Code] : [];
      setAppliedGiamGiaDon(null);
      setSoTienGiamDon(0);
      toast.success('Đã gỡ mã giảm giá đơn hàng.');
      if (remaining.length > 0) {
        await evaluateCodesWithApi(remaining, subtotal, estimatedShippingFee, true);
      }
    } else {
      const remaining = appliedGiamGiaDon?.Code ? [appliedGiamGiaDon.Code] : [];
      setAppliedFreeShip(null);
      setSoTienGiamShip(0);
      toast.success('Đã gỡ mã miễn phí vận chuyển.');
      if (remaining.length > 0) {
        await evaluateCodesWithApi(remaining, subtotal, estimatedShippingFee, true);
      }
    }
  };

  const handleOpenVoucherDrawer = () => {
    if (selectedItems.length === 0) {
      toast.error('Vui lòng chọn ít nhất 1 sản phẩm trước khi chọn mã giảm giá');
      return;
    }
    setVoucherDrawerOpen(true);
  };

  const handleCheckout = () => {
    if (selectedItems.length === 0) return;
    navigate('/checkout', {
      state: {
        items: selectedItems,
        voucher: appliedGiamGiaDon || appliedFreeShip || null,
        vouchers: {
          giamGiaDon: appliedGiamGiaDon,
          freeShip: appliedFreeShip,
        },
        voucherResult: {
          soTienGiamDon,
          soTienGiamShip,
        },
      },
    });
  };

  const appliedCount = (appliedGiamGiaDon ? 1 : 0) + (appliedFreeShip ? 1 : 0);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-brand-700 animate-spin" aria-label="Đang tải giỏ hàng" />
      </div>
    );
  }

  /* ── Stepper Component ── */
  const renderStepper = (countLabel) => (
    <div className="bg-surface-card border border-line rounded-2xl p-4 sm:p-5">
      <div className="max-w-3xl mx-auto grid grid-cols-3 items-center relative">
        <div className="absolute left-[16%] right-[16%] top-4 h-0.5 bg-line z-0" />
        <div className="absolute left-[16%] w-[18%] top-4 h-0.5 bg-brand-700 z-0" />

        <div className="relative z-10 flex flex-col items-center text-center gap-1.5">
          <div className="w-8 h-8 rounded-full bg-brand-700 text-white flex items-center justify-center ring-4 ring-brand-50">
            <ShoppingCart className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <span className="font-display text-xs sm:text-sm font-bold text-brand-700 block">
              1. Giỏ hàng
            </span>
            <span className="text-[11px] text-ink-muted hidden sm:block">{countLabel}</span>
          </div>
        </div>

        <div className="relative z-10 flex flex-col items-center text-center gap-1.5">
          <div className="w-8 h-8 rounded-full bg-surface-card border border-line-strong text-ink-subtle flex items-center justify-center">
            <CreditCard className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <span className="font-display text-xs sm:text-sm font-semibold text-ink-muted block">
              2. Thanh toán
            </span>
            <span className="text-[11px] text-ink-subtle hidden sm:block">
              Địa chỉ &amp; Phương thức
            </span>
          </div>
        </div>

        <div className="relative z-10 flex flex-col items-center text-center gap-1.5">
          <div className="w-8 h-8 rounded-full bg-surface-card border border-line-strong text-ink-subtle flex items-center justify-center">
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
          </div>
          <div>
            <span className="font-display text-xs sm:text-sm font-semibold text-ink-muted block">
              3. Hoàn tất
            </span>
            <span className="text-[11px] text-ink-subtle hidden sm:block">Xác nhận đơn</span>
          </div>
        </div>
      </div>
    </div>
  );

  if (cartItems.length === 0) {
    return (
      <div className="min-h-screen bg-canvas text-ink flex flex-col font-sans">
        <Navbar />
        <main className="flex-1 w-full">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-14 space-y-6">
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-ink-muted">
              <Link
                to="/"
                className="hover:text-brand-700 transition-colors inline-flex items-center gap-1 font-medium"
              >
                <Home className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Trang chủ</span>
              </Link>
              <ChevronRight className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
              <span className="text-ink font-semibold">Giỏ hàng</span>
            </nav>

            {renderStepper('0 sản phẩm')}

            <div className="w-full rounded-2xl bg-surface-card border border-line p-8 sm:p-14 flex flex-col items-center text-center">
              <img
                src="/assets/empty-cart.png"
                alt="Giỏ hàng trống"
                className="w-40 h-40 object-contain mb-5"
              />

              <h1 className="font-display text-xl sm:text-2xl text-ink font-extrabold tracking-tight">
                Giỏ hàng của bạn đang trống
              </h1>
              <p className="text-sm text-ink-muted max-w-md mx-auto mt-2 mb-6 leading-relaxed">
                Chưa có sản phẩm nào trong giỏ hàng. Khám phá danh mục smartphone và phụ kiện chính
                hãng tại SmartZone ngay hôm nay.
              </p>

              <button
                id="empty-cart-cta-btn"
                type="button"
                onClick={() => navigate('/products')}
                className="inline-flex items-center justify-center gap-2 px-6 h-11 bg-brand-700 hover:bg-brand-800 text-white rounded-xl text-sm font-bold transition-colors cursor-pointer"
              >
                <span>Khám phá sản phẩm</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col font-sans">
      <Navbar />

      <DeleteConfirmModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setModalTarget(null);
        }}
        onConfirm={handleConfirmDelete}
        title="Xác nhận xóa"
        itemCount={modalTarget ? 1 : selectedIds.length}
        message={
          modalTarget
            ? 'Bạn có chắc chắn muốn xóa sản phẩm này khỏi giỏ hàng không?'
            : `Bạn có chắc chắn muốn xóa ${selectedIds.length} sản phẩm đã chọn không?`
        }
      />

      <MultiVoucherDrawer
        isOpen={voucherDrawerOpen}
        onClose={() => setVoucherDrawerOpen(false)}
        availableVouchers={availableVouchers}
        orderSubtotal={subtotal}
        shippingFee={estimatedShippingFee}
        initialGiamGiaDon={appliedGiamGiaDon}
        initialFreeShip={appliedFreeShip}
        onApplySuccess={handleApplyMultiResult}
      />

      <main className="flex-1 w-full">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-16 space-y-5">
          {/* Breadcrumb */}
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-ink-muted">
            <Link
              to="/"
              className="hover:text-brand-700 transition-colors inline-flex items-center gap-1 font-medium"
            >
              <Home className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Trang chủ</span>
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
            <span className="text-ink font-semibold">Giỏ hàng</span>
          </nav>

          {/* Stepper */}
          {renderStepper(`${cartItems.length} sản phẩm`)}

          {/* Main Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column (8/12) */}
            <div className="lg:col-span-8 space-y-5">
              {/* Cart Items Container (Unified Card: Header Toolbar + Divided Item Rows) */}
              <div className="bg-surface-card border border-line rounded-2xl overflow-hidden divide-y divide-line-subtle">
                {/* Selection Toolbar */}
                <div className="px-4 sm:px-5 py-3.5 bg-surface-subtle/60 flex items-center justify-between flex-wrap gap-2">
                  <label className="flex items-center gap-2.5 cursor-pointer select-none">
                    <input
                      id="check-all"
                      type="checkbox"
                      checked={isAllSelected}
                      ref={(el) => {
                        if (el) el.indeterminate = isIndeterminate;
                      }}
                      onChange={handleToggleAll}
                      className="w-4 h-4 rounded accent-brand-700 cursor-pointer"
                    />
                    <span className="text-xs sm:text-sm font-bold text-ink">
                      Chọn tất cả ({selectedIds.length}/{cartItems.length} sản phẩm)
                    </span>
                  </label>

                  <button
                    id="bulk-delete-btn"
                    type="button"
                    disabled={selectedIds.length === 0}
                    onClick={() => openDeleteModal(null)}
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-lg transition-colors ${
                      selectedIds.length > 0
                        ? 'text-status-danger-text hover:bg-status-danger-bg cursor-pointer'
                        : 'text-ink-subtle cursor-not-allowed opacity-50'
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Xóa mục đã chọn</span>
                  </button>
                </div>

                {/* Product Rows */}
                {cartItems.map((item) => {
                  const isSelected = selectedIds.includes(item.id);
                  const itemImg = item.AnhHienThi || item.AnhBienThe || item.AnhSnapshot || item.Anh;
                  const discountPercent =
                    item.GiaGoc && Number(item.GiaGoc) > Number(item.Gia)
                      ? Math.round((1 - Number(item.Gia) / Number(item.GiaGoc)) * 100)
                      : null;

                  return (
                    <div
                      key={item.id}
                      className={`p-4 sm:p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 transition-colors ${
                        isSelected ? 'bg-brand-50/25' : 'bg-surface-card'
                      }`}
                    >
                      <div className="flex items-center gap-3.5 w-full md:w-auto flex-1 min-w-0">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleItem(item.id)}
                          aria-label={`Chọn ${item.TenSanPham}`}
                          className="item-checkbox w-4 h-4 rounded accent-brand-700 cursor-pointer shrink-0"
                        />

                        <div
                          className="relative w-20 h-20 rounded-xl bg-white p-2 flex items-center justify-center shrink-0 overflow-hidden cursor-pointer border border-line-subtle"
                          onClick={() => navigate(`/products/${item.MaSanPham}`)}
                        >
                          {itemImg ? (
                            <img
                              src={itemImg}
                              alt={item.TenSanPham}
                              className="w-full h-full object-contain"
                              onError={(e) => {
                                e.currentTarget.onerror = null;
                                e.currentTarget.style.display = 'none';
                              }}
                            />
                          ) : (
                            <Smartphone className="w-7 h-7 text-line-strong" aria-hidden="true" />
                          )}
                          {discountPercent && (
                            <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-accent-600 text-white text-[10px] font-bold tabular-nums">
                              -{discountPercent}%
                            </span>
                          )}
                        </div>

                        <div className="flex flex-col gap-1 flex-1 min-w-0">
                          <h3
                            onClick={() => navigate(`/products/${item.MaSanPham}`)}
                            className="font-display text-sm sm:text-[15px] font-bold text-ink hover:text-brand-700 transition-colors cursor-pointer line-clamp-2 leading-snug"
                          >
                            {item.TenSanPham}
                          </h3>

                          <div className="flex items-center flex-wrap gap-1.5 text-xs text-ink-muted">
                            <span className="px-2 py-0.5 rounded-md bg-surface-subtle text-ink-secondary font-medium">
                              Màu: {item.MauSac || 'Mặc định'}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-surface-subtle text-ink-secondary font-medium">
                              {item.DungLuong || 'Tiêu chuẩn'}
                            </span>
                          </div>

                          {item.TonKho <= 3 && (
                            <p className="text-xs text-status-danger-text font-semibold inline-flex items-center gap-1 pt-0.5">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>Chỉ còn {item.TonKho} sản phẩm trong kho</span>
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between md:justify-end gap-4 w-full md:w-auto pt-3 md:pt-0 border-t md:border-t-0 border-line-subtle">
                        <div className="flex flex-col md:text-right">
                          <span className="font-display text-sm sm:text-base text-accent-600 font-extrabold tabular-nums">
                            {formatVND(item.Gia)}
                          </span>
                          {item.GiaGoc && Number(item.GiaGoc) > Number(item.Gia) && (
                            <span className="text-xs text-ink-subtle line-through tabular-nums">
                              {formatVND(item.GiaGoc)}
                            </span>
                          )}
                        </div>

                        {/* Quantity Stepper */}
                        <div className="inline-flex items-center bg-surface-card border border-line-strong rounded-xl overflow-hidden">
                          <button
                            type="button"
                            onClick={() => handleQtyChange(item.id, -1)}
                            disabled={item.SoLuong <= 1}
                            aria-label="Giảm số lượng"
                            className="w-8 h-8 hover:bg-surface-subtle text-ink-secondary flex items-center justify-center transition-colors disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <span className="w-9 text-center text-xs sm:text-sm font-bold text-ink tabular-nums select-none">
                            {item.SoLuong}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleQtyChange(item.id, 1)}
                            disabled={item.SoLuong >= item.TonKho}
                            aria-label="Tăng số lượng"
                            className="w-8 h-8 hover:bg-surface-subtle text-ink-secondary flex items-center justify-center transition-colors disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="hidden xl:block font-display text-sm text-ink font-bold w-28 text-right tabular-nums">
                            {formatVND(Number(item.Gia) * Number(item.SoLuong))}
                          </span>
                          <button
                            type="button"
                            onClick={() => openDeleteModal(item.id)}
                            className="w-8 h-8 rounded-xl hover:bg-status-danger-bg text-ink-subtle hover:text-status-danger-text flex items-center justify-center transition-colors cursor-pointer"
                            title="Xóa sản phẩm"
                            aria-label={`Xóa ${item.TenSanPham}`}
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Multi-Voucher Panel */}
              <div className="bg-surface-card border border-line rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Ticket className="w-5 h-5 text-brand-700 shrink-0" aria-hidden="true" />
                    <h3 className="font-display text-sm sm:text-base font-bold text-ink">
                      SmartZone Voucher
                    </h3>
                    <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-brand-50 text-brand-700 border border-brand-200">
                      Áp dụng tối đa 2 mã
                    </span>
                  </div>
                  <span className="text-xs text-ink-muted">1 mã Giảm giá đơn + 1 mã Freeship</span>
                </div>

                <button
                  id="open-voucher-drawer-btn"
                  type="button"
                  onClick={handleOpenVoucherDrawer}
                  className="w-full p-3.5 rounded-xl border border-dashed border-brand-400 hover:border-brand-700 bg-brand-50/50 hover:bg-brand-50 transition-colors flex items-center justify-between gap-3 cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-brand-700 text-white flex items-center justify-center shrink-0">
                      <Tag className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div className="text-left min-w-0">
                      <span className="block text-sm font-bold text-brand-700 group-hover:underline">
                        Chọn hoặc tìm mã giảm giá
                      </span>
                      <span className="block text-xs text-ink-muted truncate">
                        {appliedCount > 0
                          ? `Đang áp dụng ${appliedCount} mã (${[appliedGiamGiaDon?.Code, appliedFreeShip?.Code].filter(Boolean).join(' + ')})`
                          : `Có ${availableVouchers.length} mã giảm giá & Freeship đang khả dụng`}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 text-brand-700 font-bold text-xs shrink-0">
                    <span>{appliedCount > 0 ? 'Thay đổi' : 'Chọn mã'}</span>
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </div>
                </button>

                {appliedCount > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    {appliedGiamGiaDon && (
                      <div className="p-3 rounded-xl bg-brand-50 border border-brand-200 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-8 h-8 rounded-lg bg-brand-700 text-white flex items-center justify-center shrink-0">
                            <Tag className="w-4 h-4" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <span className="block text-xs font-bold text-brand-700 font-mono truncate">
                              {appliedGiamGiaDon.Code}
                            </span>
                            <span className="block text-[11px] text-ink-secondary font-semibold tabular-nums">
                              Giảm sản phẩm: -{formatVND(soTienGiamDon)}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveSingleVoucher('GiamGiaDon')}
                          className="w-7 h-7 rounded-lg text-ink-subtle hover:text-status-danger-text hover:bg-status-danger-bg flex items-center justify-center transition-colors cursor-pointer shrink-0"
                          title="Gỡ mã giảm giá đơn hàng"
                          aria-label="Gỡ mã giảm giá đơn hàng"
                        >
                          <X className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    )}

                    {appliedFreeShip && (
                      <div className="p-3 rounded-xl bg-status-success-bg border border-status-success-border flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-8 h-8 rounded-lg bg-status-success-strong text-white flex items-center justify-center shrink-0">
                            <Truck className="w-4 h-4" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <span className="block text-xs font-bold text-status-success-text font-mono truncate">
                              {appliedFreeShip.Code}
                            </span>
                            <span className="block text-[11px] text-ink-secondary font-semibold tabular-nums">
                              Giảm phí ship tối đa: -{formatVND(soTienGiamShip)}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveSingleVoucher('FreeShip')}
                          className="w-7 h-7 rounded-lg text-ink-subtle hover:text-status-danger-text hover:bg-status-danger-bg flex items-center justify-center transition-colors cursor-pointer shrink-0"
                          title="Gỡ mã miễn phí vận chuyển"
                          aria-label="Gỡ mã miễn phí vận chuyển"
                        >
                          <X className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Back link & Assurance */}
              <div className="flex items-center justify-between flex-wrap gap-3 px-1">
                <Link
                  to="/products"
                  className="inline-flex items-center gap-1.5 text-brand-700 text-xs sm:text-sm font-semibold hover:underline"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  <span>Tiếp tục mua sắm</span>
                </Link>
                <div className="flex items-center gap-4 text-ink-muted text-xs">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-brand-700" aria-hidden="true" />
                    <span>Chính hãng 100%</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <RefreshCw className="w-4 h-4 text-status-success-strong" aria-hidden="true" />
                    <span>Đổi trả 30 ngày</span>
                  </span>
                </div>
              </div>
            </div>

            {/* Right Column (4/12): Sticky Order Summary */}
            <aside className="lg:col-span-4 sticky top-24">
              <div className="bg-surface-card border border-line rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-line-subtle">
                  <h2 className="font-display text-base font-bold text-ink">Tóm tắt đơn hàng</h2>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-surface-subtle text-ink-secondary font-semibold tabular-nums">
                    {selectedItems.length} món
                  </span>
                </div>

                <div className="space-y-2.5 text-sm text-ink-muted">
                  <div className="flex items-center justify-between">
                    <span>Tạm tính ({selectedItems.length} sản phẩm)</span>
                    <span className="font-semibold text-ink tabular-nums">
                      {formatVND(subtotal)}
                    </span>
                  </div>

                  {selectedItems.length > 0 && (
                    <div className="flex items-center justify-between">
                      <span>Phí vận chuyển</span>
                      <span className="text-xs font-medium text-ink-subtle">
                        Tính ở bước thanh toán
                      </span>
                    </div>
                  )}

                  {(appliedGiamGiaDon || soTienGiamDon > 0) && (
                    <div className="flex items-center justify-between text-accent-700 text-xs sm:text-sm">
                      <span className="flex items-center gap-1.5 min-w-0">
                        <Tag className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">
                          Giảm sản phẩm
                          {appliedGiamGiaDon?.Code ? ` (${appliedGiamGiaDon.Code})` : ''}
                        </span>
                      </span>
                      <span className="font-bold shrink-0 ml-2 tabular-nums">
                        -{formatVND(soTienGiamDon)}
                      </span>
                    </div>
                  )}

                  {(appliedFreeShip || soTienGiamShip > 0) && (
                    <div className="flex items-center justify-between text-status-success-text text-xs sm:text-sm">
                      <span className="flex items-center gap-1.5 min-w-0">
                        <Truck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">
                          Giảm phí ship
                          {appliedFreeShip?.Code ? ` (${appliedFreeShip.Code})` : ''}
                        </span>
                      </span>
                      <span className="font-bold shrink-0 ml-2 tabular-nums">
                        Tối đa -{formatVND(soTienGiamShip)}
                      </span>
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-line-subtle space-y-2.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-bold text-ink">Tổng tạm tính</span>
                    <div className="text-right">
                      <div className="font-display text-2xl font-extrabold text-accent-600 tabular-nums tracking-tight">
                        {formatVND(total)}
                      </div>
                      <span className="text-[11px] text-ink-subtle block">
                        (Đã bao gồm VAT)
                      </span>
                    </div>
                  </div>

                  {totalDiscount > 0 && (
                    <div className="px-3 py-2 rounded-xl bg-status-success-bg border border-status-success-border text-status-success-text text-xs flex items-center gap-2 tabular-nums">
                      <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>
                        Tiết kiệm{' '}
                        <strong className="font-bold">{formatVND(totalDiscount)}</strong> với mã ưu
                        đãi
                      </span>
                    </div>
                  )}
                </div>

                <button
                  id="checkout-btn"
                  type="button"
                  disabled={selectedItems.length === 0}
                  onClick={handleCheckout}
                  className={`w-full h-12 px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-colors tabular-nums ${
                    selectedItems.length > 0
                      ? 'bg-accent-600 hover:bg-accent-700 text-white cursor-pointer'
                      : 'bg-surface-subtle text-ink-subtle cursor-not-allowed'
                  }`}
                >
                  <span>
                    {selectedItems.length > 0
                      ? `Tiến hành thanh toán (${formatVND(total)})`
                      : 'Vui lòng chọn sản phẩm'}
                  </span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>

                <div className="space-y-2 pt-3 border-t border-line-subtle text-xs text-ink-muted">
                  <div className="flex items-center gap-2">
                    <RefreshCw className="w-3.5 h-3.5 text-brand-700 shrink-0" aria-hidden="true" />
                    <span>Bảo hành chính hãng, 1 đổi 1 trong 30 ngày</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <ShieldCheck
                      className="w-3.5 h-3.5 text-status-success-strong shrink-0"
                      aria-hidden="true"
                    />
                    <span>Thanh toán linh hoạt COD, VNPay, ZaloPay</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Package className="w-3.5 h-3.5 text-ink-subtle shrink-0" aria-hidden="true" />
                    <span>Kiểm tra hàng trước khi nhận với đơn COD</span>
                  </div>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default CartPage;
