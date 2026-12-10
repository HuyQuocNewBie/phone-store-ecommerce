import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Package,
  PackageCheck,
  Truck,
  User,
  Phone,
  MapPin,
  Search,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Clock,
  Copy,
  Check,
  Smartphone,
  Barcode,
  HardDrive,
  Palette,
  CheckSquare,
  Square,
  FileText,
  X,
  Loader2,
} from 'lucide-react';
import api from '../../services/api';
import Pagination from '../../components/common/Pagination';
import { formatOrderCode, formatVND, formatDateTime } from '../../utils/formatters';
import {
  notifyOrderStatusChanged,
  subscribeOrderStatusChanges,
  normalizeOrderStatus,
} from '../../utils/orderSync';

const TABS = [
  {
    id: 'pending_pack',
    label: 'Chờ đóng gói',
    status: 'DaXacNhan',
    icon: Package,
  },
  {
    id: 'ready_ship',
    label: 'Sẵn sàng giao',
    status: 'DangDongGoi',
    icon: PackageCheck,
  },
];

const slugToken = (value) => {
  if (!value) return '';
  return String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .replace(/[^a-zA-Z0-9]+/g, '')
    .toUpperCase()
    .slice(0, 6);
};

const normalizeAttrKey = (value) => {
  if (!value) return '';
  return String(value).toLowerCase().replace(/\s+/g, '').trim();
};

const getItemSku = (item) => {
  if (item?.MaSKU) return String(item.MaSKU).trim();
  if (item?.SKU) return String(item.SKU).trim();
  if (item?.sku) return String(item.sku).trim();

  const base = `SP${String(item?.MaSanPham || 0).padStart(4, '0')}`;
  const storageCode = slugToken(item?.DungLuong);
  const colorCode = slugToken(item?.MauSac);
  return [base, storageCode, colorCode].filter(Boolean).join('-');
};

const getColorDotClass = (colorName) => {
  if (!colorName) return 'bg-slate-400';
  const c = String(colorName).toLowerCase();
  if (c.includes('đen') || c.includes('black') || c.includes('midnight') || c.includes('obsidian')) {
    return 'bg-slate-900';
  }
  if (c.includes('trắng') || c.includes('white') || c.includes('starlight') || c.includes('bạc') || c.includes('silver')) {
    return 'bg-slate-100 ring-1 ring-slate-300';
  }
  if (c.includes('titan tự nhiên') || c.includes('natural') || c.includes('xám') || c.includes('gray') || c.includes('grey')) {
    return 'bg-stone-400';
  }
  if (c.includes('xanh dương') || c.includes('xanh biển') || c.includes('blue') || c.includes('navy')) {
    return 'bg-blue-600';
  }
  if (c.includes('xanh lá') || c.includes('green') || c.includes('mint') || c.includes('emerald')) {
    return 'bg-emerald-500';
  }
  if (c.includes('tím') || c.includes('purple') || c.includes('violet')) {
    return 'bg-purple-500';
  }
  if (c.includes('hồng') || c.includes('pink') || c.includes('rose')) {
    return 'bg-pink-400';
  }
  if (c.includes('đỏ') || c.includes('red')) {
    return 'bg-rose-600';
  }
  if (c.includes('vàng') || c.includes('gold') || c.includes('yellow') || c.includes('sa mạc') || c.includes('desert')) {
    return 'bg-amber-400';
  }
  if (c.includes('cam') || c.includes('orange')) {
    return 'bg-orange-500';
  }
  return 'bg-sky-500';
};

const getOrderItems = (order) => {
  if (Array.isArray(order?.chitietdonhang)) return order.chitietdonhang;
  if (Array.isArray(order?.ChiTietDonHang)) return order.ChiTietDonHang;
  return [];
};

const WarehouseFulfillmentPage = () => {
  const [searchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') === 'ready_ship' ? 'ready_ship' : 'pending_pack';
  const [orders, setOrders] = useState([]);
  const [variants, setVariants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 2;
  const [processingIds, setProcessingIds] = useState({});
  const [copiedKey, setCopiedKey] = useState(null);
  const [pickedItems, setPickedItems] = useState({});
  const isFetchingRef = useRef(false);
  const latestRequestIdRef = useRef(0);

  const fetchFulfillmentOrders = useCallback(async ({ silent = false, force = false } = {}) => {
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
    setError(null);

    try {
      const [ordersRes, variantsRes] = await Promise.all([
        api.get('/warehouse/orders/fulfillment'),
        api
          .get('/warehouse/inventory/stock-list')
          .catch(() => ({ data: { data: [] } })),
      ]);
      if (requestId !== latestRequestIdRef.current) return;
      const data = Array.isArray(ordersRes.data?.data) ? ordersRes.data.data : [];
      const variantRows = Array.isArray(variantsRes.data?.data) ? variantsRes.data.data : [];
      setOrders(data);
      setVariants(variantRows);
    } catch (err) {
      if (requestId !== latestRequestIdRef.current) return;
      const msg =
        err.response?.data?.message ||
        'Không thể tải danh sách đơn hàng kho. Vui lòng thử lại.';
      setError(msg);
      if (silent) {
        toast.error(msg, { id: 'warehouse-fetch-err' });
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
    fetchFulfillmentOrders({ force: true });
  }, [fetchFulfillmentOrders]);

  // Đồng bộ tự động khi Admin duyệt/hủy đơn, User đặt/hủy đơn hoặc quay lại tab
  useEffect(() => {
    const handleSyncTrigger = () => {
      fetchFulfillmentOrders({ silent: true, force: true });
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        fetchFulfillmentOrders({ silent: true, force: true });
      }
    };

    const unsubscribe = subscribeOrderStatusChanges(() => {
      fetchFulfillmentOrders({ silent: true, force: true });
    });

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchFulfillmentOrders({ silent: true });
      }
    }, 8000);

    window.addEventListener('focus', handleSyncTrigger);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      unsubscribe();
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleSyncTrigger);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [fetchFulfillmentOrders]);

  // Tra cứu Biến thể SKU tương ứng cho từng dòng chi tiết đơn hàng
  const resolveOrderItemVariant = useCallback(
    (item) => {
      if (!item || variants.length === 0) return null;
      if (item.MaBienThe) {
        const byId = variants.find((v) => Number(v.MaBienThe) === Number(item.MaBienThe));
        if (byId) return byId;
      }
      const spVariants = variants.filter(
        (v) => Number(v.MaSanPham) === Number(item.MaSanPham)
      );
      if (spVariants.length === 0) return null;

      const wantMau = normalizeAttrKey(item.MauSac);
      const wantDl = normalizeAttrKey(item.DungLuong);
      if (wantMau || wantDl) {
        const exact = spVariants.find(
          (v) =>
            (!wantMau || normalizeAttrKey(v.MauSac) === wantMau) &&
            (!wantDl || normalizeAttrKey(v.DungLuong) === wantDl)
        );
        if (exact) return exact;
      }
      return spVariants.length === 1 ? spVariants[0] : null;
    },
    [variants]
  );

  // Phân loại đơn theo 2 nấc tác nghiệp chuẩn của Kho
  const pendingPackOrders = useMemo(
    () => orders.filter((order) => normalizeOrderStatus(order.TrangThaiDonHang) === 'DaXacNhan'),
    [orders]
  );

  const readyShipOrders = useMemo(
    () => orders.filter((order) => normalizeOrderStatus(order.TrangThaiDonHang) === 'DangDongGoi'),
    [orders]
  );

  const countUnits = (list) =>
    list.reduce(
      (sum, order) =>
        sum + getOrderItems(order).reduce((s, it) => s + Number(it.SoLuong || 0), 0),
      0
    );

  const totalUnitsPendingPack = useMemo(
    () => countUnits(pendingPackOrders),
    [pendingPackOrders]
  );

  const totalUnitsReadyShip = useMemo(
    () => countUnits(readyShipOrders),
    [readyShipOrders]
  );

  const currentTabConfig = useMemo(
    () => TABS.find((t) => t.id === activeTab) || TABS[0],
    [activeTab]
  );

  const tabOrdersMap = {
    pending_pack: pendingPackOrders,
    ready_ship: readyShipOrders,
  };

  const tabOrders = tabOrdersMap[activeTab] || pendingPackOrders;

  const filteredOrders = useMemo(() => {
    const keyword = searchTerm.trim().toLowerCase();
    if (!keyword) return tabOrders;

    return tabOrders.filter((order) => {
      const orderCode = (
        order.CodeDonHang || formatOrderCode(order.MaDonHang, order.NgayMuaHang)
      ).toLowerCase();
      const orderIdStr = String(order.MaDonHang || '').toLowerCase();
      const recipientName = String(order.TenNguoiNhan || '').toLowerCase();
      const phone = String(order.SoDienThoai || '').toLowerCase();
      const address = String(order.DiaChiGiaoHang || '').toLowerCase();

      if (
        orderCode.includes(keyword) ||
        orderIdStr.includes(keyword) ||
        recipientName.includes(keyword) ||
        phone.includes(keyword) ||
        address.includes(keyword)
      ) {
        return true;
      }

      const items = getOrderItems(order);
      return items.some((item) => {
        const matchedVariant = resolveOrderItemVariant(item);
        const name = String(
          item.TenSanPham || item.TenSanPhamSnapshot || item.TenSanPhamGoc || matchedVariant?.TenSanPham || ''
        ).toLowerCase();
        const sku = String(matchedVariant?.MaSKU || getItemSku(item)).toLowerCase();
        const color = String(
          item.MauSac || item.MauSacSnapshot || matchedVariant?.MauSac || ''
        ).toLowerCase();
        const storage = String(
          item.DungLuong || item.DungLuongSnapshot || matchedVariant?.DungLuong || ''
        ).toLowerCase();
        return (
          name.includes(keyword) ||
          sku.includes(keyword) ||
          color.includes(keyword) ||
          storage.includes(keyword)
        );
      });
    });
  }, [tabOrders, searchTerm, resolveOrderItemVariant]);

  // Tự động reset về trang 1 khi đổi Tab hoặc nhập từ khóa tìm kiếm
  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, searchTerm]);

  const totalPages = Math.ceil(filteredOrders.length / ITEMS_PER_PAGE) || 1;
  const paginatedOrders = useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredOrders.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredOrders, currentPage]);

  const handleCopyText = async (text, key) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(String(text));
      setCopiedKey(key);
      toast.success(`Đã sao chép: ${text}`, { id: `copy-${key}`, duration: 1800 });
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      toast.error('Không thể sao chép vào bộ nhớ tạm');
    }
  };

  const getItemPickKey = (orderId, item, idx) =>
    `${orderId}_${item.MaChiTietDonHang || `${item.MaBienThe || item.MaSanPham}_${idx}`}`;

  const togglePickItem = (orderId, item, idx) => {
    const key = getItemPickKey(orderId, item, idx);
    setPickedItems((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const togglePickAllOrderItems = (order) => {
    const items = getOrderItems(order);
    if (items.length === 0) return;

    const allPicked = items.every(
      (item, idx) => !!pickedItems[getItemPickKey(order.MaDonHang, item, idx)]
    );

    setPickedItems((prev) => {
      const next = { ...prev };
      items.forEach((item, idx) => {
        const key = getItemPickKey(order.MaDonHang, item, idx);
        if (allPicked) {
          delete next[key];
        } else {
          next[key] = true;
        }
      });
      return next;
    });
  };

  const clearOrderPickedState = (order) => {
    const items = getOrderItems(order);
    setPickedItems((prev) => {
      const next = { ...prev };
      items.forEach((item, idx) => {
        delete next[getItemPickKey(order.MaDonHang, item, idx)];
      });
      return next;
    });
  };

  // Gọi API PUT /api/v1/warehouse/orders/:id/pack (DaXacNhan -> DangDongGoi)
  const handlePackOrder = async (order) => {
    const orderId = order.MaDonHang;
    if (processingIds[orderId]) return;

    const orderCode =
      order.CodeDonHang || formatOrderCode(order.MaDonHang, order.NgayMuaHang);

    setProcessingIds((prev) => ({ ...prev, [orderId]: 'pack' }));
    try {
      const res = await api.put(`/warehouse/orders/${orderId}/pack`);
      const nextStatus = res.data?.data?.TrangThaiDonHang || 'DangDongGoi';

      setOrders((prev) =>
        prev.map((o) =>
          o.MaDonHang === orderId ? { ...o, TrangThaiDonHang: nextStatus } : o
        )
      );
      clearOrderPickedState(order);
      notifyOrderStatusChanged({ orderId, status: nextStatus, source: 'warehouse' });

      toast.success(
        `Đơn ${orderCode} đã xác nhận đóng gói — chuyển sang tab "Sẵn sàng giao"`,
        { id: `pack-${orderId}` }
      );
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        `Không thể xác nhận đóng gói đơn ${orderCode}`;
      toast.error(msg, { id: `pack-${orderId}` });
      if (err.response?.status === 400 || err.response?.status === 404) {
        fetchFulfillmentOrders({ silent: true, force: true });
      }
    } finally {
      setProcessingIds((prev) => {
        const next = { ...prev };
        delete next[orderId];
        return next;
      });
    }
  };

  // Gọi API PUT /api/v1/warehouse/orders/:id/ship (DangDongGoi -> ChoGiaoHang)
  const handleShipOrder = async (order) => {
    const orderId = order.MaDonHang;
    if (processingIds[orderId]) return;

    const orderCode =
      order.CodeDonHang || formatOrderCode(order.MaDonHang, order.NgayMuaHang);

    setProcessingIds((prev) => ({ ...prev, [orderId]: 'ship' }));
    try {
      const res = await api.put(`/warehouse/orders/${orderId}/ship`);
      const nextStatus = res.data?.data?.TrangThaiDonHang || 'ChoGiaoHang';

      setOrders((prev) => prev.filter((o) => o.MaDonHang !== orderId));
      notifyOrderStatusChanged({ orderId, status: nextStatus, source: 'warehouse' });

      toast.success(
        `Đơn ${orderCode} đã chuyển sang Chờ giao hàng và gửi thông báo cho Shipper!`,
        {
          id: `ship-${orderId}`,
        }
      );
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        `Không thể chuyển đơn ${orderCode} sang Shipper`;
      toast.error(msg, { id: `ship-${orderId}` });
      if (err.response?.status === 400 || err.response?.status === 404) {
        fetchFulfillmentOrders({ silent: true, force: true });
      }
    } finally {
      setProcessingIds((prev) => {
        const next = { ...prev };
        delete next[orderId];
        return next;
      });
    }
  };

  return (
    <div className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-5">
      {/* ── Page Header & Action Bar ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-lg sm:text-xl font-bold text-ink tracking-tight flex items-center gap-2.5">
            {activeTab === 'pending_pack' ? (
              <Package className="w-5 h-5 text-brand-700 shrink-0" aria-hidden="true" />
            ) : (
              <PackageCheck className="w-5 h-5 text-brand-700 shrink-0" aria-hidden="true" />
            )}
            <span>
              {activeTab === 'pending_pack'
                ? 'Đơn hàng chờ soạn & đóng gói theo Biến thể SKU'
                : 'Đơn hàng đã đóng gói · Sẵn sàng bàn giao Shipper'}
            </span>
          </h2>
          <p className="text-xs sm:text-sm text-ink-muted mt-0.5">
            {activeTab === 'pending_pack'
              ? 'Đối chiếu đúng hình ảnh màu sắc, dung lượng và mã SKU trên kệ trước khi niêm phong.'
              : 'Kiểm tra lại mã đơn và bàn giao kiện hàng đã niêm phong cho đội ngũ Shipper.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => fetchFulfillmentOrders({ silent: true, force: true })}
          disabled={loading || refreshing}
          className="inline-flex items-center justify-center gap-2 px-4 min-h-[40px] rounded-xl bg-surface-card hover:bg-surface-subtle border border-line hover:border-line-strong text-ink-secondary text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer shrink-0 self-start sm:self-auto"
          title="Tải lại danh sách đơn kho"
        >
          <RefreshCw
            aria-hidden="true"
            className={`w-4 h-4 text-brand-700 ${
              loading || refreshing ? 'animate-spin' : ''
            }`}
          />
          <span>Làm mới</span>
        </button>
      </div>

      {/* ── Single-Section Summary & Search Bar ── */}
      <div className="bg-surface-card border border-line rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm">
          <span className="inline-flex items-center gap-1.5 font-semibold text-ink tabular-nums">
            <strong className="font-display text-lg font-extrabold text-brand-700">
              {tabOrders.length}
            </strong>
            <span className="text-ink-muted">đơn {currentTabConfig.label.toLowerCase()}</span>
          </span>
          <span className="text-line-strong" aria-hidden="true">|</span>
          <span className="text-xs text-ink-muted tabular-nums">
            {activeTab === 'pending_pack' ? (
              <>
                Cần nhặt <strong className="font-semibold text-ink">{totalUnitsPendingPack}</strong> máy trên kệ theo đúng màu &amp; SKU
              </>
            ) : (
              <>
                Gồm <strong className="font-semibold text-ink">{totalUnitsReadyShip}</strong> máy chờ bàn giao Shipper
              </>
            )}
          </span>
        </div>

        <div className="relative w-full sm:w-96 shrink-0">
          <Search
            aria-hidden="true"
            className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm mã đơn, tên người nhận, SĐT, SKU, màu sắc, dung lượng..."
            className="w-full pl-9 pr-9 py-2 bg-surface-subtle/50 border border-line rounded-xl text-xs sm:text-sm text-ink placeholder-ink-subtle focus:outline-none focus:bg-surface-card focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 transition-colors"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-ink-subtle hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
              aria-label="Xóa từ khóa tìm kiếm"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* ── Orders Content Area ── */}
      {loading ? (
        <div className="space-y-4">
          {Array.from({ length: 2 }).map((_, idx) => (
            <div
              key={idx}
              className="bg-surface-card border border-line rounded-2xl p-6 animate-pulse space-y-4"
            >
              <div className="flex items-center justify-between pb-4 border-b border-line-subtle">
                <div className="h-5 w-44 bg-surface-subtle rounded-lg" />
                <div className="h-6 w-32 bg-surface-subtle rounded-full" />
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-4 h-36 bg-surface-subtle rounded-xl" />
                <div className="lg:col-span-8 h-36 bg-surface-subtle rounded-xl" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="bg-surface-card border border-status-danger-border rounded-2xl p-10 text-center space-y-3">
          <AlertCircle className="w-10 h-10 text-status-danger mx-auto" aria-hidden="true" />
          <h3 className="font-display text-base font-bold text-ink">
            Không tải được dữ liệu kho
          </h3>
          <p className="text-sm text-ink-muted max-w-md mx-auto">{error}</p>
          <button
            type="button"
            onClick={() => fetchFulfillmentOrders()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-surface-subtle hover:bg-surface-hover text-ink text-xs font-semibold transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            Thử lại
          </button>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="bg-surface-card border border-line rounded-2xl p-12 text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-xl bg-surface-subtle text-ink-subtle flex items-center justify-center">
            {activeTab === 'pending_pack' ? (
              <Package className="w-6 h-6" aria-hidden="true" />
            ) : (
              <PackageCheck className="w-6 h-6" aria-hidden="true" />
            )}
          </div>
          <h3 className="font-display text-base font-bold text-ink">
            {searchTerm
              ? 'Không tìm thấy đơn hàng phù hợp'
              : activeTab === 'pending_pack'
              ? 'Không có đơn hàng nào đang chờ đóng gói'
              : 'Chưa có đơn hàng nào sẵn sàng giao'}
          </h3>
          <p className="text-sm text-ink-muted max-w-lg mx-auto">
            {searchTerm
              ? `Không có đơn nào khớp với từ khóa "${searchTerm}" trong tab "${currentTabConfig.label}".`
              : activeTab === 'pending_pack'
              ? 'Các đơn hàng đã được Admin xác nhận duyệt sẽ xuất hiện tại đây để nhặt hàng & đóng gói theo từng biến thể SKU.'
              : 'Hãy xác nhận đóng gói đơn hàng ở tab "Chờ đóng gói" để chuyển đơn sang danh sách chờ bàn giao Shipper.'}
          </p>
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-surface-subtle hover:bg-surface-hover text-ink text-xs font-semibold transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              Xóa bộ lọc tìm kiếm
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="space-y-4">
            {paginatedOrders.map((order) => {
              const items = getOrderItems(order);
              const orderCode =
                order.CodeDonHang ||
                formatOrderCode(order.MaDonHang, order.NgayMuaHang);
              const totalUnits = items.reduce(
                (sum, it) => sum + Number(it.SoLuong || 0),
                0
              );
              const isProcessing = !!processingIds[order.MaDonHang];
              const canonicalStatus = normalizeOrderStatus(order.TrangThaiDonHang);
              const isPendingPack = canonicalStatus === 'DaXacNhan';
              const isReadyShip = canonicalStatus === 'DangDongGoi';

              const pickedCount = items.filter(
                (item, idx) =>
                  !!pickedItems[getItemPickKey(order.MaDonHang, item, idx)]
              ).length;
              const allItemsPicked =
                items.length > 0 && pickedCount === items.length;

              return (
                <article
                  key={order.MaDonHang}
                  className="bg-surface-card border border-line rounded-2xl overflow-hidden"
                >
                  {/* ── Card Header: Order Code, Timestamp, Status ── */}
                  <div className="px-5 py-3.5 bg-surface-subtle/60 border-b border-line flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-sm sm:text-base font-bold text-brand-700 tracking-wide">
                          {orderCode}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText(orderCode, `code-${order.MaDonHang}`)
                          }
                          className="p-1.5 rounded-lg text-ink-subtle hover:text-brand-700 hover:bg-brand-50 transition-colors cursor-pointer"
                          title="Sao chép mã đơn hàng"
                          aria-label={`Sao chép mã đơn ${orderCode}`}
                        >
                          {copiedKey === `code-${order.MaDonHang}` ? (
                            <Check className="w-3.5 h-3.5 text-status-success" aria-hidden="true" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                        </button>
                      </div>

                      <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted tabular-nums">
                        <Clock className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
                        {formatDateTime(order.NgayMuaHang)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-card border border-line text-ink-secondary text-xs font-semibold tabular-nums">
                        <Smartphone className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
                        {totalUnits} máy · {items.length} SKU
                      </span>

                      <span className="font-display text-sm font-bold text-ink tabular-nums">
                        {formatVND(order.TongTien)}
                      </span>

                      {isPendingPack ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-status-info-bg text-status-info-text border border-status-info-border">
                          <span className="w-1.5 h-1.5 rounded-full bg-status-info" aria-hidden="true" />
                          Chờ đóng gói
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-status-success-bg text-status-success-text border border-status-success-border">
                          <span className="w-1.5 h-1.5 rounded-full bg-status-success" aria-hidden="true" />
                          Đang đóng gói · Sẵn sàng giao
                        </span>
                      )}
                    </div>
                  </div>

                  {/* ── Card Body: Flat 2-Column Split (No nested cards) ── */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-line">
                    {/* Left 4 cols: Thông tin giao nhận đầy đủ */}
                    <div className="lg:col-span-4 p-5 bg-surface-subtle/25 space-y-4">
                      <div className="flex items-center justify-between pb-2.5 border-b border-line-subtle">
                        <h3 className="text-xs font-bold text-ink-secondary uppercase tracking-wider flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5 text-brand-700" aria-hidden="true" />
                          Thông tin người nhận
                        </h3>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText(
                              `${order.TenNguoiNhan || ''} - ${order.SoDienThoai || ''} - ${order.DiaChiGiaoHang || ''}`,
                              `addr-${order.MaDonHang}`
                            )
                          }
                          className="text-xs font-semibold text-brand-700 hover:text-brand-800 inline-flex items-center gap-1 cursor-pointer"
                          title="Sao chép thông tin giao hàng"
                        >
                          {copiedKey === `addr-${order.MaDonHang}` ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-status-success" aria-hidden="true" />
                              <span className="text-status-success-text">Đã chép</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Sao chép</span>
                            </>
                          )}
                        </button>
                      </div>

                      <dl className="space-y-3 text-xs sm:text-sm">
                        <div className="flex items-start gap-2.5">
                          <User className="w-4 h-4 text-ink-subtle mt-0.5 shrink-0" aria-hidden="true" />
                          <div className="min-w-0">
                            <dt className="text-[11px] font-medium text-ink-subtle">
                              Tên người nhận
                            </dt>
                            <dd className="font-bold text-ink">
                              {order.TenNguoiNhan || 'Khách hàng'}
                            </dd>
                          </div>
                        </div>

                        <div className="flex items-start gap-2.5">
                          <Phone className="w-4 h-4 text-ink-subtle mt-0.5 shrink-0" aria-hidden="true" />
                          <div className="min-w-0">
                            <dt className="text-[11px] font-medium text-ink-subtle">
                              Số điện thoại
                            </dt>
                            <dd className="font-bold font-mono text-ink tabular-nums">
                              {order.SoDienThoai || 'Chưa cập nhật'}
                            </dd>
                          </div>
                        </div>

                        <div className="flex items-start gap-2.5">
                          <MapPin className="w-4 h-4 text-accent-600 mt-0.5 shrink-0" aria-hidden="true" />
                          <div className="min-w-0">
                            <dt className="text-[11px] font-medium text-ink-subtle">
                              Địa chỉ giao hàng
                            </dt>
                            <dd className="font-medium text-ink-secondary leading-relaxed break-words">
                              {order.DiaChiGiaoHang || 'Chưa có địa chỉ giao hàng'}
                            </dd>
                          </div>
                        </div>

                        {(() => {
                          const normalizedNote =
                            order.GhiChu && String(order.GhiChu).trim()
                              ? String(order.GhiChu).trim()
                              : '';
                          return (
                            <div
                              className={`pt-2.5 border-t border-line-subtle text-xs flex items-start gap-2 ${
                                normalizedNote
                                  ? 'text-status-warning-text'
                                  : 'text-ink-subtle'
                              }`}
                            >
                              <FileText
                                aria-hidden="true"
                                className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                                  normalizedNote ? 'text-status-warning' : 'text-ink-subtle'
                                }`}
                              />
                              <div>
                                <span className="font-bold">Ghi chú: </span>
                                <span className={normalizedNote ? 'font-medium' : 'italic'}>
                                  {normalizedNote || 'Không có ghi chú'}
                                </span>
                              </div>
                            </div>
                          );
                        })()}
                      </dl>
                    </div>

                    {/* Right 8 cols: Danh sách máy cần lấy trên kệ (Nhấn mạnh ảnh đúng màu sắc) */}
                    <div className="lg:col-span-8 flex flex-col">
                      <div className="px-5 py-3.5 border-b border-line-subtle flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-xs font-bold text-ink-secondary uppercase tracking-wider flex items-center gap-1.5">
                          <Barcode className="w-4 h-4 text-brand-700" aria-hidden="true" />
                          Danh sách lấy hàng trên kệ ({items.length} biến thể SKU)
                        </h3>

                        {isPendingPack && items.length > 0 && (
                          <button
                            type="button"
                            onClick={() => togglePickAllOrderItems(order)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                              allItemsPicked
                                ? 'bg-status-success-bg text-status-success-text border-status-success-border'
                                : 'bg-surface-card text-ink-secondary border-line hover:bg-surface-subtle'
                            }`}
                          >
                            {allItemsPicked ? (
                              <CheckSquare className="w-3.5 h-3.5 text-status-success" aria-hidden="true" />
                            ) : (
                              <Square className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
                            )}
                            <span>
                              {allItemsPicked
                                ? 'Đã kiểm đủ kệ'
                                : 'Đánh dấu đã nhặt hết'}
                            </span>
                          </button>
                        )}
                      </div>

                      {items.length === 0 ? (
                        <div className="flex-1 p-8 text-center text-xs text-ink-subtle">
                          Đơn hàng chưa có dữ liệu chi tiết sản phẩm.
                        </div>
                      ) : (
                        <div className="divide-y divide-line-subtle flex-1">
                          {items.map((item, idx) => {
                            const matchedVariant = resolveOrderItemVariant(item);
                            const sku = matchedVariant?.MaSKU || getItemSku(item);
                            const displayName =
                              (item.TenSanPham && String(item.TenSanPham).trim()) ||
                              (item.TenSanPhamSnapshot && String(item.TenSanPhamSnapshot).trim()) ||
                              (item.TenSanPhamGoc && String(item.TenSanPhamGoc).trim()) ||
                              (matchedVariant?.TenSanPham && String(matchedVariant.TenSanPham).trim()) ||
                              (item.MaSanPham ? `Sản phẩm #${item.MaSanPham}` : 'Thiết bị di động');
                            const displayMauSac =
                              (item.MauSac && String(item.MauSac).trim()) ||
                              (item.MauSacSnapshot && String(item.MauSacSnapshot).trim()) ||
                              matchedVariant?.MauSac ||
                              'Mặc định';
                            const displayDungLuong =
                              (item.DungLuong && String(item.DungLuong).trim()) ||
                              (item.DungLuongSnapshot && String(item.DungLuongSnapshot).trim()) ||
                              matchedVariant?.DungLuong ||
                              'Tiêu chuẩn';
                            const itemImg =
                              item.AnhHienThi ||
                              (item.MaBienThe
                                ? item.AnhBienThe
                                : matchedVariant?.AnhBienThe || item.AnhBienThe) ||
                              item.AnhSnapshot ||
                              item.Anh ||
                              matchedVariant?.Anh ||
                              '';
                            const variantStock =
                              matchedVariant?.TonKho !== undefined
                                ? Number(matchedVariant.TonKho)
                                : item.TonKho !== undefined
                                ? Number(item.TonKho)
                                : null;

                            const pickKey = getItemPickKey(
                              order.MaDonHang,
                              item,
                              idx
                            );
                            const isPicked = isPendingPack && !!pickedItems[pickKey];
                            const qty = Number(item.SoLuong || 1);

                            return (
                              <div
                                key={item.MaChiTietDonHang || `${item.MaSanPham}-${idx}`}
                                className={`px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-4 transition-colors ${
                                  isPicked
                                    ? 'bg-status-success-bg/55'
                                    : 'bg-surface-card hover:bg-surface-subtle/40'
                                }`}
                              >
                                <div className="flex items-start sm:items-center gap-3.5 flex-1 min-w-0">
                                  {/* Pick Checklist Checkbox (Tab 1 helper, non-blocking) */}
                                  {isPendingPack && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        togglePickItem(order.MaDonHang, item, idx)
                                      }
                                      className="mt-1 sm:mt-0 p-1.5 rounded-lg text-ink-subtle hover:text-status-success transition-colors shrink-0 cursor-pointer"
                                      title={
                                        isPicked
                                          ? 'Bỏ đánh dấu đã nhặt'
                                          : 'Đánh dấu đã nhặt đúng biến thể máy trên kệ'
                                      }
                                      aria-label={`Đánh dấu đã nhặt ${displayName} màu ${displayMauSac}`}
                                    >
                                      {isPicked ? (
                                        <CheckSquare className="w-5 h-5 text-status-success" aria-hidden="true" />
                                      ) : (
                                        <Square className="w-5 h-5 text-line-strong" aria-hidden="true" />
                                      )}
                                    </button>
                                  )}

                                  {/* Prominent Color-Matched Shelf Thumbnail */}
                                  <div className="relative shrink-0">
                                    <div
                                      className={`w-20 h-20 sm:w-24 sm:h-24 rounded-xl bg-surface-subtle border-2 overflow-hidden flex items-center justify-center p-1.5 ${
                                        isPicked ? 'border-status-success' : 'border-line-strong'
                                      }`}
                                    >
                                      {itemImg ? (
                                        <img
                                          key={itemImg}
                                          src={itemImg}
                                          alt={`${displayName} - ${displayMauSac}`}
                                          className="w-full h-full object-contain"
                                          onError={(e) => {
                                            e.currentTarget.onerror = null;
                                            e.currentTarget.style.display = 'none';
                                            if (e.currentTarget.nextSibling) {
                                              e.currentTarget.nextSibling.style.display = 'flex';
                                            }
                                          }}
                                        />
                                      ) : null}
                                      <div
                                        className={`w-full h-full items-center justify-center text-ink-subtle ${
                                          itemImg ? 'hidden' : 'flex'
                                        }`}
                                      >
                                        <Smartphone className="w-7 h-7" aria-hidden="true" />
                                      </div>
                                    </div>
                                    {/* Color swatch dot overlay for instant visual verification */}
                                    <span
                                      title={`Màu cần lấy: ${displayMauSac}`}
                                      className={`w-4 h-4 rounded-full border-2 border-white shadow-xs absolute -bottom-1 -right-1 ${getColorDotClass(
                                        displayMauSac
                                      )}`}
                                    />
                                  </div>

                                  {/* Product Name + Prominent Color/Storage/SKU Spec */}
                                  <div className="flex-1 min-w-0 space-y-2">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <h4
                                        className={`font-display text-sm sm:text-[15px] font-bold leading-snug ${
                                          isPicked ? 'text-status-success-text' : 'text-ink'
                                        }`}
                                      >
                                        {displayName}
                                      </h4>
                                      {isPicked && (
                                        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-status-success-bg text-status-success-text border border-status-success-border">
                                          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                                          Đã nhặt đúng SKU
                                        </span>
                                      )}
                                    </div>

                                    {/* Color & Storage primary pick attributes */}
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-subtle border border-line-strong text-ink text-xs font-bold">
                                        <span
                                          aria-hidden="true"
                                          className={`w-2.5 h-2.5 rounded-full shrink-0 ${getColorDotClass(
                                            displayMauSac
                                          )}`}
                                        />
                                        <Palette className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
                                        <span>Màu: {displayMauSac}</span>
                                      </span>

                                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand-50 border border-brand-200 text-brand-800 text-xs font-bold">
                                        <HardDrive className="w-3.5 h-3.5 text-brand-700" aria-hidden="true" />
                                        <span>{displayDungLuong}</span>
                                      </span>
                                    </div>

                                    {/* SKU Barcode Tag */}
                                    <div className="flex flex-wrap items-center gap-2 text-xs">
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-surface-subtle border border-line font-mono text-[11px] font-semibold text-ink-secondary">
                                        <Barcode className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
                                        SKU: {sku}
                                      </span>
                                    </div>
                                  </div>
                                </div>

                                {/* Right: Quantity to Pick & Variant Stock */}
                                <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-1.5 pl-10 sm:pl-0 shrink-0 border-t sm:border-t-0 pt-2.5 sm:pt-0 border-line-subtle">
                                  <span
                                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl font-display text-sm font-extrabold border tabular-nums ${
                                      qty > 1
                                        ? 'bg-accent-50 text-accent-700 border-accent-200'
                                        : 'bg-brand-50 text-brand-700 border-brand-200'
                                    }`}
                                  >
                                    SL: &times;{qty}
                                  </span>

                                  {variantStock !== null && (
                                    <div className="text-xs text-ink-muted text-right tabular-nums">
                                      Tồn kệ:{' '}
                                      <strong className="font-bold text-ink">
                                        {variantStock}
                                      </strong>
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* ── Card Footer: Picking Progress & Primary Action Button ── */}
                  <div className="px-5 py-3.5 bg-surface-subtle/40 border-t border-line flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs text-ink-muted">
                      {isPendingPack ? (
                        pickedCount > 0 ? (
                          <span className="inline-flex items-center gap-1.5 font-semibold text-status-success-text tabular-nums">
                            <CheckCircle2 className="w-4 h-4 text-status-success shrink-0" aria-hidden="true" />
                            Đã kiểm trên kệ: {pickedCount}/{items.length} biến thể SKU
                          </span>
                        ) : (
                          <span>
                            Kiểm tra đúng <strong className="text-ink">Hình ảnh màu sắc</strong>,{' '}
                            <strong className="text-ink">Dung lượng</strong> và{' '}
                            <strong className="text-ink">Mã SKU</strong> trước khi đóng gói.
                          </span>
                        )
                      ) : (
                        <span className="inline-flex items-center gap-1.5 font-medium text-brand-800">
                          <PackageCheck className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                          Kiện hàng đã niêm phong — bấm &ldquo;Sẵn sàng giao / Chuyển Shipper&rdquo; để thông báo Shipper nhận đơn.
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-end shrink-0">
                      {isPendingPack ? (
                        <button
                          type="button"
                          onClick={() => handlePackOrder(order)}
                          disabled={isProcessing}
                          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 min-h-[42px] rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-sm font-bold transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                        >
                          {isProcessing ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                              <span>Đang cập nhật...</span>
                            </>
                          ) : (
                            <>
                              <PackageCheck className="w-4 h-4" aria-hidden="true" />
                              <span>Xác nhận Đóng gói</span>
                            </>
                          )}
                        </button>
                      ) : isReadyShip ? (
                        <button
                          type="button"
                          onClick={() => handleShipOrder(order)}
                          disabled={isProcessing}
                          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 min-h-[42px] rounded-xl bg-status-success hover:bg-status-success-strong text-white text-sm font-bold transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                        >
                          {isProcessing ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                              <span>Đang bàn giao...</span>
                            </>
                          ) : (
                            <>
                              <Truck className="w-4 h-4" aria-hidden="true" />
                              <span>Sẵn sàng giao / Chuyển Shipper</span>
                            </>
                          )}
                        </button>
                      ) : null}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={filteredOrders.length}
            itemsPerPage={ITEMS_PER_PAGE}
            onPageChange={setCurrentPage}
            className="rounded-2xl border border-line"
          />
        </div>
      )}
    </div>
  );
};

export default WarehouseFulfillmentPage;
