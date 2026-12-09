import React, { useState, useRef } from 'react';
import {
  ExternalLink,
  Tag,
  Copy,
  Check,
  CheckCheck,
  Scale,
  Truck,
  Package,
  CheckCircle2,
  AlertCircle,
  ChevronRight,
  ChevronLeft,
  ArrowRight,
  Smartphone,
  CreditCard,
  Sparkles,
  Search,
} from 'lucide-react';
import toast from 'react-hot-toast';

const formatVND = (price) => {
  const num = Number(price);
  if (isNaN(num)) return '0 ₫';
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(num);
};

const FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1598327105666-5b89351aff97?w=300&auto=format&fit=crop&q=80';

// ============================================================================
// 1. ProductListCard: Danh sách sản phẩm nằm ngang
// ============================================================================
export const ProductListCard = ({ products = [], data, onNavigate, onSelectPrompt }) => {
  const scrollContainerRef = useRef(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const targetData = data !== undefined ? data : products;

  const rawList = Array.isArray(targetData)
    ? targetData
    : targetData?.products && Array.isArray(targetData.products)
    ? targetData.products
    : [];

  const list = rawList.slice(0, 8);

  const checkScroll = () => {
    if (scrollContainerRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = scrollContainerRef.current;
      setCanScrollLeft(scrollLeft > 10);
      setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 10);
    }
  };

  const handleScroll = (direction) => {
    if (scrollContainerRef.current) {
      const scrollAmount = direction === 'left' ? -220 : 220;
      scrollContainerRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  if (!targetData || (Array.isArray(targetData) && targetData.length === 0) || list.length === 0) {
    return (
      <div className="w-full p-4 bg-surface-card rounded-xl border border-dashed border-line-strong flex flex-col items-center justify-center text-center gap-2.5">
        <div className="w-10 h-10 rounded-xl bg-surface-subtle flex items-center justify-center text-ink-subtle">
          <Search className="w-5 h-5" aria-hidden="true" />
        </div>
        <p className="text-xs font-medium text-ink-muted leading-relaxed max-w-[260px]">
          Không tìm thấy sản phẩm phù hợp trong hệ thống
        </p>
        <button
          type="button"
          onClick={() => onNavigate?.('/products')}
          className="mt-0.5 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-xs font-semibold transition-all duration-300 ease-smooth cursor-pointer"
        >
          <span>Xem tất cả sản phẩm</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>

        <div className="w-full mt-2 pt-2.5 border-t border-line-subtle text-left">
          <p className="text-[11px] font-semibold text-ink-muted mb-2 flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-brand-700" aria-hidden="true" />
            <span>Gợi ý câu hỏi</span>
          </p>
          <div className="flex flex-wrap gap-1.5">
            {['iPhone dưới 20 triệu', 'Samsung Galaxy S24', 'Mã giảm giá hot hôm nay'].map(
              (prompt, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onSelectPrompt?.(prompt)}
                  className="rounded-full border border-brand-200 bg-brand-50 hover:bg-brand-700 hover:text-white hover:border-brand-700 transition-all duration-300 ease-smooth text-xs font-medium text-brand-700 px-3 py-1 cursor-pointer"
                >
                  {prompt}
                </button>
              )
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full min-w-0 text-ink">
      <div className="flex items-center justify-between mb-2 px-0.5">
        <div className="flex items-center gap-1.5 text-xs font-bold text-ink">
          <span className="p-1 rounded-lg bg-brand-50 text-brand-700">
            <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
          <span>Sản phẩm gợi ý ({list.length})</span>
        </div>

        {list.length > 1 && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => handleScroll('left')}
              disabled={!canScrollLeft}
              aria-label="Cuộn sang trái"
              className="w-6 h-6 rounded-lg bg-surface-card hover:bg-surface-subtle disabled:opacity-30 disabled:cursor-not-allowed border border-line text-ink-secondary flex items-center justify-center transition-colors duration-300 ease-smooth cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => handleScroll('right')}
              disabled={!canScrollRight}
              aria-label="Cuộn sang phải"
              className="w-6 h-6 rounded-lg bg-surface-card hover:bg-surface-subtle disabled:opacity-30 disabled:cursor-not-allowed border border-line text-ink-secondary flex items-center justify-center transition-colors duration-300 ease-smooth cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      <div
        ref={scrollContainerRef}
        onScroll={checkScroll}
        className="flex gap-2.5 overflow-x-auto pb-1.5 pt-0.5 scroll-smooth scrollbar-hide no-scrollbar snap-x snap-mandatory"
      >
        {list.map((item, idx) => {
          const id = item.productId || item.MaSanPham || item.id;
          const name = item.name || item.TenSanPham || 'Điện thoại thông minh';
          const price = item.priceFormatted || formatVND(item.price || item.Gia || 0);
          const image = item.imageUrl || item.Anh || FALLBACK_IMAGE;
          const isOutOfStock = item.stock !== undefined && item.stock <= 0;

          return (
            <div
              key={id || idx}
              onClick={() => id && onNavigate?.(`/products/${id}`)}
              className="min-w-[168px] w-[168px] shrink-0 snap-start bg-surface-card rounded-xl p-2.5 border border-line hover:border-brand-300 hover:-translate-y-0.5 hover:shadow-card transition-all duration-300 ease-smooth flex flex-col justify-between cursor-pointer group select-none"
            >
              <div>
                <div className="w-full h-24 bg-white rounded-lg flex items-center justify-center p-2 mb-2 overflow-hidden border border-line-subtle">
                  <img
                    src={image}
                    alt={name}
                    loading="lazy"
                    className="max-h-full max-w-full object-contain group-hover:scale-[1.03] transition-transform duration-500 ease-smooth"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = FALLBACK_IMAGE;
                    }}
                  />
                </div>

                <h4
                  className="font-display font-bold text-xs text-ink line-clamp-2 leading-snug group-hover:text-brand-700 transition-colors duration-300 ease-smooth min-h-[32px]"
                  title={name}
                >
                  {name}
                </h4>

                <div className="mt-1.5 flex items-baseline gap-1.5">
                  <span className="font-display text-[13px] font-extrabold text-accent-600 tabular-nums">
                    {price}
                  </span>
                  {isOutOfStock && (
                    <span className="text-[10px] text-status-danger-text font-semibold">
                      (Hết hàng)
                    </span>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  id && onNavigate?.(`/products/${id}`);
                }}
                className="mt-2.5 w-full h-8 px-2.5 rounded-lg bg-brand-50 border border-brand-200 group-hover:bg-brand-700 group-hover:border-brand-700 text-brand-700 group-hover:text-white text-[11px] font-bold flex items-center justify-center gap-1 transition-all duration-300 ease-smooth cursor-pointer whitespace-nowrap"
              >
                <span>Xem chi tiết</span>
                <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ============================================================================
// 2. CompareMatrixCard: Bảng so sánh 2-3 điện thoại mini
// ============================================================================
const getSpecValue = (product, searchKeys) => {
  if (!product) return '—';
  const keys = Array.isArray(searchKeys) ? searchKeys : [searchKeys];

  for (const specKey of keys) {
    const target = specKey.toLowerCase();

    if (Array.isArray(product.specifications)) {
      const found = product.specifications.find((s) => {
        const name = (s.specName || '').toLowerCase();
        const group = (s.group || '').toLowerCase();
        return name.includes(target) || group.includes(target);
      });
      if (found && found.value && String(found.value).trim()) {
        return String(found.value).trim();
      }
    }

    if (product.specificationsByGroup && typeof product.specificationsByGroup === 'object') {
      for (const groupName of Object.keys(product.specificationsByGroup)) {
        const group = product.specificationsByGroup[groupName];
        if (group && typeof group === 'object') {
          for (const [key, val] of Object.entries(group)) {
            if (key.toLowerCase().includes(target) && val && String(val).trim()) {
              return String(val).trim();
            }
          }
        }
      }
    }

    if (target === 'storage' || target === 'bộ nhớ' || target === 'dung lượng') {
      if (product.storage || product.DungLuong) return product.storage || product.DungLuong;
    }
    if (target === 'brand' || target === 'hãng' || target === 'thương hiệu') {
      if (product.brand || product.ThuongHieu) return product.brand || product.ThuongHieu;
    }
  }

  return 'Đang cập nhật';
};

export const CompareMatrixCard = ({ products = [], onNavigate }) => {
  const rawList = Array.isArray(products)
    ? products
    : products?.products && Array.isArray(products.products)
    ? products.products
    : [];

  const list = rawList.slice(0, 3);

  if (!list || list.length < 2) {
    return null;
  }

  const ids = list.map((p) => p.productId || p.MaSanPham || p.id).filter(Boolean);

  const compareCriteria = [
    {
      label: 'Giá bán',
      key: 'price',
      render: (p) => p.priceFormatted || formatVND(p.price || p.Gia || 0),
      isHighlight: true,
    },
    {
      label: 'Màn hình',
      key: 'screen',
      render: (p) => getSpecValue(p, ['kích thước', 'màn hình', 'screen']),
    },
    {
      label: 'Vi xử lý (CPU)',
      key: 'cpu',
      render: (p) => getSpecValue(p, ['chip', 'cpu', 'vi xử lý', 'bộ vi xử lý']),
    },
    {
      label: 'RAM / Lưu trữ',
      key: 'ram',
      render: (p) => {
        const ram = getSpecValue(p, ['ram', 'dung lượng ram']);
        const rom = p.storage || p.DungLuong || getSpecValue(p, ['lưu trữ', 'bộ nhớ']);
        if (ram !== 'Đang cập nhật' && rom) return `${ram} · ${rom}`;
        if (ram !== 'Đang cập nhật') return ram;
        if (rom) return rom;
        return 'Đang cập nhật';
      },
    },
    {
      label: 'Camera sau',
      key: 'camera',
      render: (p) => getSpecValue(p, ['camera sau', 'độ phân giải camera', 'camera']),
    },
    {
      label: 'Pin & Sạc',
      key: 'battery',
      render: (p) => getSpecValue(p, ['dung lượng pin', 'pin', 'battery', 'sạc']),
    },
  ];

  return (
    <div className="w-full min-w-0 my-1.5 text-ink">
      <div className="flex items-center justify-between mb-2 px-0.5">
        <div className="flex items-center gap-1.5 text-xs font-bold text-ink">
          <span className="p-1 rounded-lg bg-brand-50 text-brand-700">
            <Scale className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
          <span>Bảng so sánh nhanh ({list.length} máy)</span>
        </div>

        {ids.length >= 2 && (
          <button
            type="button"
            onClick={() => onNavigate?.(`/compare?ids=${ids.join(',')}`)}
            className="text-[11px] font-semibold text-brand-700 hover:underline flex items-center gap-0.5 cursor-pointer"
          >
            <span>Chi tiết</span>
            <ArrowRight className="w-3 h-3" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="bg-surface-card rounded-xl border border-line overflow-hidden">
        <div className="grid grid-cols-12 bg-surface-subtle border-b border-line p-2 gap-1 items-start">
          <div className="col-span-3 text-[10px] font-bold text-ink-subtle uppercase tracking-wider pt-2">
            Model
          </div>
          <div className={`col-span-9 grid ${list.length === 2 ? 'grid-cols-2' : 'grid-cols-3'} gap-2`}>
            {list.map((prod, idx) => {
              const id = prod.productId || prod.MaSanPham || prod.id;
              const name = prod.name || prod.TenSanPham || `Thiết bị ${idx + 1}`;
              const img = prod.imageUrl || prod.Anh || FALLBACK_IMAGE;
              const price = prod.priceFormatted || formatVND(prod.price || prod.Gia || 0);

              return (
                <div
                  key={id || idx}
                  onClick={() => id && onNavigate?.(`/products/${id}`)}
                  className="flex flex-col items-center text-center cursor-pointer group"
                >
                  <div className="w-11 h-11 bg-surface-card rounded-lg p-1 mb-1 flex items-center justify-center overflow-hidden">
                    <img
                      src={img}
                      alt={name}
                      className="max-h-full max-w-full object-contain group-hover:scale-105 transition-transform"
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = FALLBACK_IMAGE;
                      }}
                    />
                  </div>
                  <h5 className="text-[11px] font-bold text-ink line-clamp-1 group-hover:text-brand-700 transition-colors w-full">
                    {name}
                  </h5>
                  <span className="text-[10px] font-extrabold text-accent-600 tabular-nums mt-0.5 truncate w-full">
                    {price}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="divide-y divide-line-subtle text-[11px]">
          {compareCriteria.map((crit, idx) => (
            <div
              key={idx}
              className={`grid grid-cols-12 p-2 gap-1 items-center ${
                idx % 2 === 0 ? 'bg-surface-card' : 'bg-canvas'
              }`}
            >
              <div className="col-span-3 text-[10px] font-semibold text-ink-muted">
                {crit.label}
              </div>
              <div
                className={`col-span-9 grid ${
                  list.length === 2 ? 'grid-cols-2' : 'grid-cols-3'
                } gap-2 text-[10px]`}
              >
                {list.map((prod, pIdx) => {
                  const val = crit.render(prod);
                  return (
                    <div
                      key={pIdx}
                      className={`break-words leading-tight ${
                        crit.isHighlight
                          ? 'font-bold text-accent-600 tabular-nums'
                          : 'text-ink-secondary'
                      }`}
                    >
                      {val}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {ids.length >= 2 && (
          <div className="p-2 bg-surface-subtle border-t border-line">
            <button
              type="button"
              onClick={() => onNavigate?.(`/compare?ids=${ids.join(',')}`)}
              className="w-full py-2 px-3 rounded-lg bg-brand-700 hover:bg-brand-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Scale className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Xem bảng so sánh đầy đủ</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 3. OrderStatusCard: Timeline tiến trình đơn hàng
// ============================================================================
export const OrderStatusCard = ({ orders = [], onNavigate }) => {
  const [copiedCode, setCopiedCode] = useState(null);

  const rawList = Array.isArray(orders)
    ? orders
    : orders && typeof orders === 'object'
    ? orders.orders && Array.isArray(orders.orders)
      ? orders.orders
      : [orders]
    : [];

  const list = rawList.filter((o) => o && (o.orderId || o.orderCode || o.MaDonHang));

  const handleCopy = (code) => {
    if (!code) return;
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    toast.success(`Đã sao chép mã đơn: ${code}`);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  if (!list || list.length === 0) {
    return null;
  }

  const STEPS = [
    { key: 'placed', label: 'Đã đặt', icon: Package },
    { key: 'confirmed', label: 'Xác nhận', icon: CheckCircle2 },
    { key: 'shipping', label: 'Đang giao', icon: Truck },
    { key: 'delivered', label: 'Đã giao', icon: CheckCheck },
  ];

  const getStepStatus = (order) => {
    const status = String(order.orderStatus || order.TrangThaiDonHang || '').toLowerCase();
    const paymentStatus = String(
      order.payment?.status || order.TrangThaiThanhToan || ''
    ).toLowerCase();

    if (status.includes('hủy') || status === 'dahuy' || status.includes('cancel')) {
      return { stepIndex: -1, isCancelled: true, badgeText: 'Đã hủy', badgeTone: 'danger' };
    }

    if (
      status.includes('giao thất bại') ||
      status === 'giaothatbai' ||
      status.includes('hoàn hàng')
    ) {
      return { stepIndex: -1, isCancelled: true, badgeText: 'Giao thất bại', badgeTone: 'danger' };
    }

    if (status.includes('đã giao') || status.includes('hoàn thành') || status === 'dagiao') {
      return { stepIndex: 3, isCancelled: false, badgeText: 'Đã giao thành công', badgeTone: 'success' };
    }

    if (status.includes('chờ giao hàng') || status === 'chogiaohang' || status.includes('chờ shipper')) {
      return { stepIndex: 1, isCancelled: false, badgeText: 'Chờ giao hàng', badgeTone: 'info' };
    }

    if (
      status.includes('đang giao') ||
      status.includes('vận chuyển') ||
      status.includes('đang vận chuyển') ||
      status === 'danggiao'
    ) {
      return { stepIndex: 2, isCancelled: false, badgeText: 'Đang giao hàng', badgeTone: 'info' };
    }

    if (
      (status.includes('xác nhận') &&
        status !== 'choxacnhan' &&
        !status.includes('chờ xác nhận')) ||
      status === 'daxacnhan' ||
      status === 'dangdonggoi' ||
      status.includes('đang đóng gói') ||
      status.includes('đang xử lý') ||
      paymentStatus.includes('đã thanh toán') ||
      paymentStatus.includes('thành công')
    ) {
      return { stepIndex: 1, isCancelled: false, badgeText: 'Đã xác nhận', badgeTone: 'info' };
    }

    return { stepIndex: 0, isCancelled: false, badgeText: 'Chờ xác nhận', badgeTone: 'warning' };
  };

  return (
    <div className="w-full my-2 space-y-2.5 text-ink">
      {list.map((order, idx) => {
        const orderCode =
          order.orderCode || (order.orderId ? `#SZ${order.orderId}` : `#${idx + 1}`);
        const totalAmount =
          order.pricing?.totalAmountFormatted ||
          formatVND(order.pricing?.totalAmount || order.TongTien || 0);
        const recipientName = order.recipient?.name || order.TenNguoiNhan || 'Khách hàng';
        const recipientPhone = order.recipient?.phone || order.SoDienThoai || '';
        const recipientAddress = order.recipient?.address || order.DiaChiGiaoHang || '';
        const paymentMethod = order.payment?.method || order.PhuongThucThanhToan || 'COD';
        const paymentStatus = order.payment?.status || order.TrangThaiThanhToan || 'Chưa thanh toán';
        const items = Array.isArray(order.items) ? order.items : [];
        const isCopied = copiedCode === orderCode;

        const { stepIndex, isCancelled, badgeText, badgeTone } = getStepStatus(order);

        const dateStr = order.orderDate || order.NgayMuaHang;
        const formattedDate = dateStr
          ? new Date(dateStr).toLocaleDateString('vi-VN', {
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })
          : '';

        const badgeClasses =
          badgeTone === 'danger'
            ? 'bg-status-danger-bg text-status-danger-text border-status-danger-border'
            : badgeTone === 'success'
            ? 'bg-status-success-bg text-status-success-text border-status-success-border'
            : badgeTone === 'info'
            ? 'bg-brand-50 text-brand-700 border-brand-200'
            : 'bg-status-warning-bg text-status-warning-text border-status-warning-border';

        return (
          <div
            key={order.orderId || idx}
            className="bg-surface-card rounded-xl border border-line overflow-hidden p-3"
          >
            <div className="flex items-center justify-between border-b border-line-subtle pb-2 mb-2.5">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="p-1 rounded-lg bg-brand-50 text-brand-700">
                  <Package className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1">
                    <span className="font-mono font-bold text-xs text-ink tracking-wide">
                      {orderCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(orderCode)}
                      title="Sao chép mã đơn"
                      aria-label="Sao chép mã đơn"
                      className="p-1 text-ink-subtle hover:text-brand-700 rounded transition-colors cursor-pointer"
                    >
                      {isCopied ? (
                        <Check className="w-3 h-3 text-status-success-strong" aria-hidden="true" />
                      ) : (
                        <Copy className="w-3 h-3" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {formattedDate && (
                    <p className="text-[10px] text-ink-subtle tabular-nums">{formattedDate}</p>
                  )}
                </div>
              </div>

              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badgeClasses}`}>
                {badgeText}
              </span>
            </div>

            {isCancelled ? (
              <div className="my-2.5 p-2.5 rounded-xl bg-status-danger-bg border border-status-danger-border text-status-danger-text text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Đơn hàng này đã bị hủy. Vui lòng xem chi tiết trong Lịch sử đơn hàng.</span>
              </div>
            ) : (
              <div className="my-3 px-1">
                <div className="relative flex items-center justify-between">
                  <div className="absolute top-3.5 left-3 right-3 h-0.5 bg-line z-0" />
                  <div
                    className="absolute top-3.5 left-3 h-0.5 bg-status-success transition-all duration-500 z-0"
                    style={{
                      width: `${Math.min(100, (stepIndex / (STEPS.length - 1)) * 100)}%`,
                    }}
                  />

                  {STEPS.map((step, sIdx) => {
                    const isCompleted = sIdx < stepIndex;
                    const isCurrent = sIdx === stepIndex;
                    const StepIcon = step.icon;

                    return (
                      <div
                        key={step.key}
                        className="relative z-10 flex flex-col items-center flex-1 text-center"
                      >
                        <div
                          className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                            isCompleted
                              ? 'bg-status-success text-white'
                              : isCurrent
                              ? 'bg-brand-700 text-white ring-4 ring-brand-100'
                              : 'bg-surface-card text-ink-subtle border border-line'
                          }`}
                        >
                          {isCompleted ? (
                            <Check className="w-3.5 h-3.5 stroke-[3]" aria-hidden="true" />
                          ) : (
                            <StepIcon className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                        </div>

                        <span
                          className={`mt-1.5 text-[10px] leading-tight ${
                            isCurrent
                              ? 'font-bold text-brand-700'
                              : isCompleted
                              ? 'font-semibold text-ink-secondary'
                              : 'text-ink-subtle'
                          }`}
                        >
                          {step.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="pt-2.5 border-t border-line-subtle text-[11px] space-y-1.5 mt-2.5">
              <div className="flex items-center justify-between text-ink-muted">
                <span>Người nhận:</span>
                <span className="font-semibold text-ink">
                  {recipientName} {recipientPhone && `(${recipientPhone})`}
                </span>
              </div>

              {recipientAddress && (
                <div className="flex items-start justify-between text-ink-muted gap-2">
                  <span className="shrink-0">Địa chỉ:</span>
                  <span className="font-medium text-ink text-right line-clamp-1" title={recipientAddress}>
                    {recipientAddress}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between text-ink-muted">
                <span>Thanh toán:</span>
                <span className="font-semibold text-ink">
                  {paymentMethod} ·{' '}
                  <span
                    className={
                      paymentStatus.includes('đã') || paymentStatus.includes('thành công')
                        ? 'text-status-success-text'
                        : 'text-status-warning-text'
                    }
                  >
                    {paymentStatus}
                  </span>
                </span>
              </div>

              {items.length > 0 && (
                <div className="pt-1.5 border-t border-line-subtle space-y-1">
                  {items.slice(0, 2).map((prod, pIdx) => (
                    <div key={pIdx} className="flex items-center justify-between gap-1 text-[10px]">
                      <span className="text-ink-secondary truncate max-w-[190px]">
                        · {prod.productName || prod.name} (x{prod.quantity || 1})
                      </span>
                      <span className="text-ink-muted font-medium tabular-nums shrink-0">
                        {prod.totalPriceFormatted ||
                          prod.unitPriceFormatted ||
                          formatVND(prod.unitPrice || 0)}
                      </span>
                    </div>
                  ))}
                  {items.length > 2 && (
                    <p className="text-[10px] text-ink-subtle italic">
                      + và {items.length - 2} sản phẩm khác...
                    </p>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between pt-1.5 border-t border-line-subtle text-xs">
                <span className="font-semibold text-ink-secondary">Tổng thanh toán:</span>
                <span className="font-display font-extrabold text-accent-600 text-[13px] tabular-nums">
                  {totalAmount}
                </span>
              </div>
            </div>

            <div className="mt-2.5">
              <button
                type="button"
                onClick={() => onNavigate?.('/user/orders')}
                className="w-full py-1.5 px-2 rounded-lg bg-canvas hover:bg-brand-50 text-ink-secondary hover:text-brand-700 text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors duration-300 ease-smooth border border-line cursor-pointer"
              >
                <span>Xem chi tiết lịch sử đơn hàng</span>
                <ArrowRight className="w-3 h-3" aria-hidden="true" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};

// ============================================================================
// 4. VoucherListCard: Thẻ mã giảm giá kèm nút "Sao chép mã"
// ============================================================================
export const VoucherListCard = ({ vouchers = [], onCopy, onNavigate }) => {
  const [copiedCode, setCopiedCode] = useState(null);

  const rawList = Array.isArray(vouchers)
    ? vouchers
    : vouchers?.vouchers && Array.isArray(vouchers.vouchers)
    ? vouchers.vouchers
    : [];

  const list = rawList.slice(0, 4);

  const handleCopy = (code) => {
    if (!code) return;
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    if (onCopy) {
      onCopy(code);
    } else {
      toast.success(`Đã sao chép mã voucher: ${code}`);
    }
    setTimeout(() => {
      setCopiedCode(null);
    }, 2500);
  };

  if (!list || list.length === 0) {
    return null;
  }

  return (
    <div className="w-full my-2 space-y-2 text-ink">
      <div className="flex items-center justify-between mb-1.5 px-0.5">
        <div className="flex items-center gap-1.5 text-xs font-bold text-ink">
          <span className="p-1 rounded-lg bg-accent-50 text-accent-700">
            <Tag className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
          <span>Mã giảm giá SmartZone ({list.length})</span>
        </div>
        <button
          type="button"
          onClick={() => onNavigate?.('/products')}
          className="text-[11px] font-semibold text-brand-700 hover:underline cursor-pointer"
        >
          Dùng ngay
        </button>
      </div>

      <div className="space-y-2">
        {list.map((v, idx) => {
          const code = v.code || v.Code || v.MaVoucher || `VOUCHER${idx + 1}`;
          const isCopied = copiedCode === code;

          const isPercent = v.discountType === 'phantram' || v.LoaiGiam === 'phantram';
          const discountVal = Number(v.discountValue || v.GiaTriGiam || 0);
          const discountDisplay =
            v.discountDisplay ||
            (isPercent ? `Giảm ${discountVal}%` : `Giảm ${formatVND(discountVal)}`);

          const minOrder = Number(v.minOrderValue || v.GiaTriToiThieu || 0);
          const minOrderText =
            minOrder > 0 ? `Đơn từ ${formatVND(minOrder)}` : 'Cho mọi đơn hàng';

          const expiryText = v.expiryDateFormatted || v.NgayHetHan || '';
          const remaining = v.remainingQuantity !== undefined ? v.remainingQuantity : v.SoLuong;

          return (
            <div
              key={code || idx}
              className="bg-surface-card rounded-xl border border-accent-200 p-2.5 flex items-center justify-between gap-2"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-mono font-bold text-xs text-accent-800 bg-accent-50 px-1.5 py-0.5 rounded-md tracking-wider border border-accent-200">
                    {code}
                  </span>
                  <span className="text-[11px] font-bold text-accent-700">{discountDisplay}</span>
                </div>

                <div className="flex items-center gap-1.5 text-[10px] text-ink-muted mt-1 flex-wrap">
                  <span>{minOrderText}</span>
                  {expiryText && (
                    <>
                      <span>·</span>
                      <span>HSD: {expiryText}</span>
                    </>
                  )}
                  {remaining !== undefined && remaining > 0 && (
                    <>
                      <span>·</span>
                      <span className="text-accent-800 font-semibold tabular-nums">
                        Còn {remaining} lượt
                      </span>
                    </>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleCopy(code)}
                className={`py-1.5 px-2.5 rounded-lg text-[11px] font-semibold transition-colors flex items-center gap-1 shrink-0 cursor-pointer ${
                  isCopied
                    ? 'bg-status-success-strong text-white'
                    : 'bg-accent-600 hover:bg-accent-700 text-white'
                }`}
              >
                {isCopied ? (
                  <>
                    <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Đã lưu</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Sao chép</span>
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ============================================================================
// 5. PaymentGuideCard
// ============================================================================
export const PaymentGuideCard = ({ data = [] }) => {
  const methods = Array.isArray(data) ? data : [];

  return (
    <div className="w-full bg-surface-card rounded-xl border border-line p-3 text-ink">
      <div className="flex items-center gap-1.5 text-xs font-bold text-ink mb-2">
        <span className="p-1 rounded-lg bg-status-success-bg text-status-success-strong">
          <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
        </span>
        <span>Phương thức thanh toán hỗ trợ</span>
      </div>

      <div className="divide-y divide-line-subtle text-xs">
        {methods.length > 0 ? (
          methods.map((m, idx) => (
            <div key={idx} className="py-2 first:pt-0.5 last:pb-0.5 flex items-start gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-status-success mt-1.5 shrink-0" />
              <div className="min-w-0 flex-1">
                <span className="font-bold text-ink">{m.name || m.method}</span>
                <p className="text-[11px] text-ink-muted mt-0.5">{m.description || m.guide}</p>
              </div>
            </div>
          ))
        ) : (
          <div className="divide-y divide-line-subtle text-[11px] text-ink-secondary">
            <div className="py-2 first:pt-0.5">
              <span className="font-bold text-ink">1. COD (Thanh toán khi nhận hàng):</span>
              <p className="text-ink-muted mt-0.5">Kiểm tra máy trước khi thanh toán tiền mặt cho shipper.</p>
            </div>
            <div className="py-2">
              <span className="font-bold text-ink">2. VNPAY-QR:</span>
              <p className="text-ink-muted mt-0.5">Quét mã QR qua ứng dụng ngân hàng hoặc ví VNPAY nhanh chóng.</p>
            </div>
            <div className="py-2 last:pb-0.5">
              <span className="font-bold text-ink">3. ZaloPay:</span>
              <p className="text-ink-muted mt-0.5">Thanh toán tức thì qua ví điện tử ZaloPay.</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 6. QuickSuggestionsCard
// ============================================================================
export const QuickSuggestionsCard = ({ suggestions = [], onSelectPrompt }) => {
  const rawList = Array.isArray(suggestions)
    ? suggestions
    : suggestions?.suggestions && Array.isArray(suggestions.suggestions)
    ? suggestions.suggestions
    : [
        'Tư vấn iPhone dưới 20 triệu',
        'So sánh iPhone 15 vs Galaxy S24',
        'Mã giảm giá hot hôm nay',
        'Tra cứu đơn hàng gần đây',
      ];

  const list = rawList.filter(Boolean);
  if (list.length === 0) return null;

  return (
    <div className="w-full my-2 space-y-2 text-left">
      <p className="text-[11px] font-semibold text-ink-muted flex items-center gap-1.5">
        <Sparkles className="w-3.5 h-3.5 text-brand-700" aria-hidden="true" />
        <span>Gợi ý câu hỏi</span>
      </p>
      <div className="flex flex-wrap gap-1.5">
        {list.map((prompt, idx) => {
          const text = typeof prompt === 'string' ? prompt : prompt.text || prompt.label || '';
          if (!text) return null;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => onSelectPrompt?.(text)}
              className="rounded-lg border border-brand-200 bg-brand-50 hover:bg-brand-700 hover:text-white hover:border-brand-700 transition-colors text-xs font-medium text-brand-700 px-3 py-1.5 cursor-pointer inline-flex items-center text-left"
            >
              {text}
            </button>
          );
        })}
      </div>
    </div>
  );
};

// ============================================================================
// MAIN COMPONENT: ChatbotRichCards
// ============================================================================
const ChatbotRichCards = ({ type, data, onNavigate, onCopyVoucher, onSelectPrompt }) => {
  if (!type) return null;

  const normalizedType = String(type).trim().toUpperCase();

  if (
    !data &&
    normalizedType !== 'PRODUCT_LIST' &&
    normalizedType !== 'PRODUCTS' &&
    normalizedType !== 'SUGGESTIONS' &&
    normalizedType !== 'QUICK_SUGGESTIONS'
  ) {
    return null;
  }

  switch (normalizedType) {
    case 'PRODUCT_LIST':
    case 'PRODUCTS':
      return (
        <ProductListCard
          products={data}
          data={data}
          onNavigate={onNavigate}
          onSelectPrompt={onSelectPrompt}
        />
      );

    case 'COMPARE':
    case 'COMPARE_MATRIX':
    case 'COMPARE_PRODUCTS':
      return <CompareMatrixCard products={data} onNavigate={onNavigate} />;

    case 'ORDER_STATUS':
    case 'ORDER':
    case 'ORDERS':
      return <OrderStatusCard orders={data} onNavigate={onNavigate} />;

    case 'VOUCHER_LIST':
    case 'VOUCHER':
    case 'VOUCHERS':
      return (
        <VoucherListCard
          vouchers={data}
          onCopy={onCopyVoucher}
          onNavigate={onNavigate}
        />
      );

    case 'PAYMENT_GUIDE':
      return <PaymentGuideCard data={data} onNavigate={onNavigate} />;

    case 'SUGGESTIONS':
    case 'QUICK_SUGGESTIONS':
    case 'QUICK_PROMPTS':
    case 'SUGGESTION_CHIPS':
      return <QuickSuggestionsCard suggestions={data} onSelectPrompt={onSelectPrompt} />;

    default:
      return null;
  }
};

export default ChatbotRichCards;
