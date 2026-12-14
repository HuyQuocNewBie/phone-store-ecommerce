import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import {
  ShoppingCart, RefreshCw, Search, AlertCircle,
  CheckCircle2, Clock, Settings, Truck, XCircle, Package,
  Eye, X, User, Phone, CreditCard, Check, Camera, ExternalLink, ZoomIn
} from 'lucide-react';
import api from '../../../services/api';
import Pagination from '../../../components/common/Pagination';
import { formatOrderCode } from '../../../utils/formatters';
import {
  ORDER_STATUS,
  normalizeOrderStatus,
  getOrderStatusDisplayLabel,
  notifyOrderStatusChanged,
  subscribeOrderStatusChanges,
} from '../../../utils/orderSync';

// ── Helper Format VNĐ ──
const formatVND = (value) => {
  if (value === null || value === undefined || isNaN(value)) return '0 ₫';
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value);
};

// ── Helper Format Ngày Giờ (dd/mm/yyyy HH:mm) ──
const formatDate = (dateStr) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${day}/${month}/${year} ${hours}:${minutes}`;
};

// ── 7 Tabs: Tất cả + nhóm trạng thái đồng bộ với User ──
const ORDER_TABS = [
  { id: 'ALL',        label: 'Tất cả',         icon: Package,      statuses: null },
  { id: 'UNPAID',     label: 'Chờ thanh toán', icon: CreditCard,   statuses: [ORDER_STATUS.CHO_THANH_TOAN] },
  { id: 'PENDING',    label: 'Chờ xác nhận',   icon: Clock,        statuses: [ORDER_STATUS.CHO_XAC_NHAN] },
  { id: 'PROCESSING', label: 'Đang xử lý',     icon: Settings,     statuses: [ORDER_STATUS.DA_XAC_NHAN, ORDER_STATUS.DANG_DONG_GOI, ORDER_STATUS.CHO_GIAO_HANG] },
  { id: 'SHIPPING',   label: 'Đang giao',      icon: Truck,        statuses: [ORDER_STATUS.DANG_GIAO] },
  { id: 'DELIVERED',  label: 'Đã giao',        icon: CheckCircle2, statuses: [ORDER_STATUS.DA_GIAO, ORDER_STATUS.YEU_CAU_DOI_TRA, ORDER_STATUS.DA_HOAN_TIEN] },
  { id: 'CANCELLED',  label: 'Đã hủy',         icon: XCircle,      statuses: [ORDER_STATUS.DA_HUY, ORDER_STATUS.GIAO_THAT_BAI] },
];

// ── Map Badge Trạng thái (SmartZone Semantic Tokens) ──
const STATUS_BADGE_MAP = {
  [ORDER_STATUS.CHO_THANH_TOAN]: {
    label: 'Chờ thanh toán',
    style: 'bg-accent-50 text-accent-700 border-accent-200',
  },
  [ORDER_STATUS.CHO_XAC_NHAN]: {
    label: 'Chờ xác nhận',
    style: 'bg-status-warning-bg text-status-warning-text border-status-warning-border',
  },
  [ORDER_STATUS.DA_XAC_NHAN]: {
    label: 'Đã xác nhận',
    style: 'bg-brand-50 text-brand-700 border-brand-200',
  },
  [ORDER_STATUS.DANG_DONG_GOI]: {
    label: 'Đang đóng gói',
    style: 'bg-brand-50 text-brand-800 border-brand-200',
  },
  [ORDER_STATUS.CHO_GIAO_HANG]: {
    label: 'Chờ giao hàng',
    style: 'bg-status-info-bg text-status-info-text border-status-info-border',
  },
  [ORDER_STATUS.DANG_GIAO]: {
    label: 'Đang giao',
    style: 'bg-accent-50 text-accent-700 border-accent-200',
  },
  [ORDER_STATUS.DA_GIAO]: {
    label: 'Đã giao',
    style: 'bg-status-success-bg text-status-success-text border-status-success-border',
  },
  [ORDER_STATUS.GIAO_THAT_BAI]: {
    label: 'Giao thất bại',
    style: 'bg-status-danger-bg text-status-danger-text border-status-danger-border',
  },
  [ORDER_STATUS.YEU_CAU_DOI_TRA]: {
    label: 'Yêu cầu đổi trả',
    style: 'bg-accent-50 text-accent-700 border-accent-200',
  },
  [ORDER_STATUS.DA_HOAN_TIEN]: {
    label: 'Đã hoàn tiền',
    style: 'bg-status-success-bg text-status-success-text border-status-success-border',
  },
  [ORDER_STATUS.DA_HUY]: {
    label: 'Đã hủy',
    style: 'bg-status-danger-bg text-status-danger-text border-status-danger-border',
  },
};

const getStatusBadge = (rawStatus) => {
  const canonical = normalizeOrderStatus(rawStatus);
  return (
    STATUS_BADGE_MAP[canonical] || {
      label: getOrderStatusDisplayLabel(canonical) || rawStatus || 'Chờ xác nhận',
      style: 'bg-surface-subtle text-ink-secondary border-line',
    }
  );
};

// ── Màu Tab khi active ──
const TAB_ACTIVE_STYLE = {
  ALL:        'text-brand-700 border-b-2 border-brand-700 bg-brand-50/50 font-semibold',
  UNPAID:     'text-accent-700 border-b-2 border-accent-600 bg-accent-50/50 font-semibold',
  PENDING:    'text-status-warning-text border-b-2 border-status-warning bg-status-warning-bg/50 font-semibold',
  PROCESSING: 'text-brand-700 border-b-2 border-brand-700 bg-brand-50/50 font-semibold',
  SHIPPING:   'text-accent-700 border-b-2 border-accent-600 bg-accent-50/50 font-semibold',
  DELIVERED:  'text-status-success-text border-b-2 border-status-success bg-status-success-bg/50 font-semibold',
  CANCELLED:  'text-status-danger-text border-b-2 border-status-danger bg-status-danger-bg/50 font-semibold',
};

const OrderListPage = () => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 5;
  const [updatingId, setUpdatingId] = useState(null);

  // Modal Chi tiết Đơn Hàng State
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalDetail, setModalDetail] = useState(null);
  const [proofLightbox, setProofLightbox] = useState(null);
  const [proofImgError, setProofImgError] = useState(false);

  const isFetchingRef = useRef(false);
  const latestRequestIdRef = useRef(0);
  const selectedOrderRef = useRef(null);

  useEffect(() => {
    selectedOrderRef.current = selectedOrder;
  }, [selectedOrder]);

  useEffect(() => {
    setProofImgError(false);
  }, [proofLightbox?.url]);

  // Khóa cuộn nền & đóng modal / lightbox khi bấm Escape
  const hasOpenOverlay = Boolean(selectedOrder || proofLightbox);
  useEffect(() => {
    if (!hasOpenOverlay) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (proofLightbox) {
        setProofLightbox(null);
      } else if (selectedOrder) {
        setSelectedOrder(null);
        setModalDetail(null);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [hasOpenOverlay, proofLightbox, selectedOrder]);

  // 1. Tải danh sách đơn hàng từ API
  const fetchOrders = useCallback(async ({ silent = false, force = false } = {}) => {
    if (silent && !force && isFetchingRef.current) return;

    const requestId = ++latestRequestIdRef.current;
    isFetchingRef.current = true;

    if (!silent) {
      setLoading(true);
    }
    setError(null);
    try {
      const res = await api.get('/admin/orders');
      if (requestId !== latestRequestIdRef.current) return;

      const nextOrders = res.data?.data || [];
      setOrders(nextOrders);

      // Tự động đồng bộ modal Chi tiết nếu Admin đang mở đơn hàng vừa thay đổi
      const openOrder = selectedOrderRef.current;
      if (openOrder) {
        const refreshed = nextOrders.find((o) => o.MaDonHang === openOrder.MaDonHang);
        if (refreshed) {
          const hasChanged =
            refreshed.TrangThaiDonHang !== openOrder.TrangThaiDonHang ||
            refreshed.AnhBangChungGiao !== openOrder.AnhBangChungGiao ||
            refreshed.NgayGiaoThanhCong !== openOrder.NgayGiaoThanhCong ||
            refreshed.TenShipper !== openOrder.TenShipper ||
            refreshed.TrangThaiThanhToan !== openOrder.TrangThaiThanhToan;

          setSelectedOrder(refreshed);
          if (hasChanged) {
            try {
              const detailRes = await api.get(`/admin/orders/${openOrder.MaDonHang}`);
              if (detailRes.data?.success && detailRes.data.data) {
                setModalDetail(detailRes.data.data);
              }
            } catch {
              setModalDetail((prev) => (prev ? { ...prev, ...refreshed } : prev));
            }
          }
        }
      }
    } catch (err) {
      if (requestId !== latestRequestIdRef.current) return;
      if (!silent) {
        setError(err.response?.data?.message || 'Không thể tải danh sách đơn hàng');
      }
    } finally {
      if (requestId === latestRequestIdRef.current) {
        isFetchingRef.current = false;
        if (!silent) {
          setLoading(false);
        }
      }
    }
  }, []);

  useEffect(() => {
    fetchOrders({ force: true });
  }, [fetchOrders]);

  // Tự động đồng bộ khi Shipper, Kho hoặc User thao tác trên tab/thiết bị khác
  useEffect(() => {
    const syncOrders = () => fetchOrders({ silent: true, force: true });
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncOrders();
      }
    };
    const unsubscribe = subscribeOrderStatusChanges(syncOrders);
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchOrders({ silent: true });
      }
    }, 5000);

    window.addEventListener('focus', syncOrders);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      unsubscribe();
      window.clearInterval(intervalId);
      window.removeEventListener('focus', syncOrders);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [fetchOrders]);

  // 2. Mở Modal Xem Chi Tiết Đơn Hàng
  const handleOpenDetailModal = async (order) => {
    setSelectedOrder(order);
    setModalLoading(true);
    setModalDetail(null);

    try {
      const res = await api.get(`/admin/orders/${order.MaDonHang}`);
      if (res.data?.success && res.data.data) {
        setModalDetail(res.data.data);
      } else {
        // Fallback dùng dữ liệu hiện có trong danh sách nếu API detail không trả về
        setModalDetail({
          ...order,
          chitietdonhang: []
        });
      }
    } catch (err) {
      console.warn('Lỗi tải chi tiết đơn hàng qua API:', err);
      // Fallback lấy thông tin cơ bản
      setModalDetail({
        ...order,
        chitietdonhang: []
      });
    } finally {
      setModalLoading(false);
    }
  };

  const handleCloseModal = () => {
    setSelectedOrder(null);
    setModalDetail(null);
  };

  // 3. Đổi nhanh trạng thái đơn hàng
  const handleStatusChange = async (orderId, newStatus) => {
    setUpdatingId(orderId);
    try {
      const res = await api.put(`/admin/orders/${orderId}/status`, {
        TrangThaiDonHang: newStatus
      });

      const resolvedStatus = res.data?.data?.TrangThaiDonHang || newStatus;
      const statusLabel = getOrderStatusDisplayLabel(resolvedStatus);
      const msg = res.data?.message || `Đã cập nhật đơn hàng #${orderId} sang "${statusLabel}"`;
      toast.success(msg, { id: `order-status-${orderId}` });

      // Update state tại chỗ trong danh sách
      const nextPayPatch =
        normalizeOrderStatus(resolvedStatus) === ORDER_STATUS.DA_GIAO
          ? { TrangThaiThanhToan: 'DaThanhToan' }
          : {};
      setOrders((prev) =>
        prev.map((order) =>
          order.MaDonHang === orderId
            ? { ...order, TrangThaiDonHang: resolvedStatus, ...nextPayPatch }
            : order
        )
      );

      // Cập nhật cả trong modal nếu đang mở đơn này
      if (selectedOrder && selectedOrder.MaDonHang === orderId) {
        setSelectedOrder((prev) => ({ ...prev, TrangThaiDonHang: resolvedStatus, ...nextPayPatch }));
        setModalDetail((prev) =>
          prev ? { ...prev, TrangThaiDonHang: resolvedStatus, ...nextPayPatch } : null
        );
      }

      notifyOrderStatusChanged({ orderId, status: resolvedStatus, source: 'admin' });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Cập nhật trạng thái thất bại', { id: `order-status-${orderId}` });
    } finally {
      setUpdatingId(null);
    }
  };

  // 4. Thống kê số lượng theo tab và doanh thu
  const stats = useMemo(() => {
    const counts = { ALL: orders.length, UNPAID: 0, PENDING: 0, PROCESSING: 0, SHIPPING: 0, DELIVERED: 0, CANCELLED: 0 };
    let totalDeliveredRevenue = 0;

    orders.forEach((o) => {
      const st = normalizeOrderStatus(o.TrangThaiDonHang);
      if (st === ORDER_STATUS.CHO_THANH_TOAN) counts.UNPAID++;
      else if (st === ORDER_STATUS.CHO_XAC_NHAN) counts.PENDING++;
      else if (st === ORDER_STATUS.DA_XAC_NHAN || st === ORDER_STATUS.DANG_DONG_GOI || st === ORDER_STATUS.CHO_GIAO_HANG) counts.PROCESSING++;
      else if (st === ORDER_STATUS.DANG_GIAO) counts.SHIPPING++;
      else if (st === ORDER_STATUS.DA_GIAO || st === ORDER_STATUS.YEU_CAU_DOI_TRA || st === ORDER_STATUS.DA_HOAN_TIEN) {
        counts.DELIVERED++;
        if (st === ORDER_STATUS.DA_GIAO) {
          totalDeliveredRevenue += Number(o.TongTien || 0);
        }
      }
      else if (st === ORDER_STATUS.DA_HUY || st === ORDER_STATUS.GIAO_THAT_BAI) counts.CANCELLED++;
    });

    return { counts, totalDeliveredRevenue };
  }, [orders]);

  // 5. Lọc đơn hàng theo tab + search
  const filteredOrders = useMemo(() => {
    const activeTabObj = ORDER_TABS.find((t) => t.id === activeTab);
    const tabStatuses = activeTabObj?.statuses;

    return orders.filter((order) => {
      const orderCode = formatOrderCode(order.MaDonHang, order.NgayMuaHang);
      const searchLower = searchTerm.toLowerCase().trim();
      const matchesSearch =
        !searchLower ||
        String(order.MaDonHang).includes(searchLower) ||
        orderCode.toLowerCase().includes(searchLower) ||
        (order.KhachHang || order.TenNguoiNhan || '').toLowerCase().includes(searchLower) ||
        (order.SoDienThoai || '').includes(searchLower);

      const canonical = normalizeOrderStatus(order.TrangThaiDonHang);
      const matchesTab = !tabStatuses || tabStatuses.includes(canonical);

      return matchesSearch && matchesTab;
    });
  }, [orders, searchTerm, activeTab]);

  // Reset về trang 1 khi đổi tab hoặc nhập từ khóa tìm kiếm
  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, searchTerm]);

  const totalPages = Math.ceil(filteredOrders.length / ITEMS_PER_PAGE) || 1;
  const paginatedOrders = useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredOrders.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredOrders, currentPage]);

  return (
    <>
    <div className="max-w-7xl mx-auto w-full space-y-6">

      {/* ── Top Header & Action Bar ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-ink tracking-tight">
            Quản lý đơn hàng
          </h2>
          <p className="text-xs sm:text-sm text-ink-muted mt-0.5">
            Theo dõi danh sách, tra cứu chi tiết và cập nhật tiến độ xử lý giao dịch
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => fetchOrders()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-surface-card border border-line text-ink-secondary hover:text-ink hover:border-line-strong hover:bg-surface-subtle text-xs font-semibold transition-colors cursor-pointer"
            title="Tải lại danh sách đơn hàng"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-brand-600' : ''}`} aria-hidden="true" />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {/* ── 4 Card Thống Kê Chỉ Số ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface-card border border-line rounded-2xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-ink-muted">Tổng đơn hàng</p>
            <h3 className="font-display text-2xl font-extrabold text-ink mt-1 tabular-nums">{orders.length}</h3>
            <span className="text-xs text-ink-muted mt-0.5 block">Tất cả giao dịch phát sinh</span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-brand-50 flex items-center justify-center text-brand-700 shrink-0">
            <Package className="w-5 h-5" aria-hidden="true" />
          </div>
        </div>

        <div className="bg-surface-card border border-line rounded-2xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-ink-muted">Chờ xác nhận</p>
            <h3 className="font-display text-2xl font-extrabold text-status-warning-text mt-1 tabular-nums">{stats.counts.PENDING}</h3>
            <span className="text-xs text-status-warning-text font-medium mt-0.5 block">Cần nhân viên duyệt</span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-status-warning-bg flex items-center justify-center text-status-warning shrink-0">
            <Clock className="w-5 h-5" aria-hidden="true" />
          </div>
        </div>

        <div className="bg-surface-card border border-line rounded-2xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-ink-muted">Đang vận chuyển</p>
            <h3 className="font-display text-2xl font-extrabold text-accent-700 mt-1 tabular-nums">{stats.counts.SHIPPING}</h3>
            <span className="text-xs text-accent-700 font-medium mt-0.5 block">Đang trên đường giao</span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-accent-50 flex items-center justify-center text-accent-600 shrink-0">
            <Truck className="w-5 h-5" aria-hidden="true" />
          </div>
        </div>

        <div className="bg-surface-card border border-line rounded-2xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-ink-muted">Đã giao thành công</p>
            <h3 className="font-display text-2xl font-extrabold text-status-success-text mt-1 tabular-nums">{stats.counts.DELIVERED}</h3>
            <span className="text-xs text-status-success-text font-medium mt-0.5 block tabular-nums">
              Thu về: {formatVND(stats.totalDeliveredRevenue)}
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-status-success-bg flex items-center justify-center text-status-success shrink-0">
            <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
          </div>
        </div>
      </div>

      {/* ── Unified Tabs + Search + Table Container ── */}
      <div className="bg-surface-card border border-line rounded-2xl overflow-hidden">
        {/* Status Tabs */}
        <div className="flex items-stretch overflow-x-auto border-b border-line divide-x divide-line-subtle">
          {ORDER_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            const count = stats.counts[tab.id] || 0;
            const TabIcon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 min-w-[116px] flex flex-col items-center justify-center gap-1 px-3 py-3 text-xs transition-colors border-b-2 whitespace-nowrap cursor-pointer ${
                  isActive
                    ? TAB_ACTIVE_STYLE[tab.id]
                    : 'text-ink-muted hover:text-ink border-transparent hover:bg-surface-subtle/60'
                }`}
              >
                <TabIcon className="w-4 h-4" aria-hidden="true" />
                <span className="font-semibold">{tab.label}</span>
                {count > 0 && (
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                    isActive ? 'bg-surface-card text-ink border border-line' : 'bg-surface-subtle text-ink-muted'
                  }`}>
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Search Toolbar */}
        <div className="p-4 border-b border-line-subtle bg-canvas/45 flex items-center gap-3">
          <div className="relative flex-1 max-w-xl">
            <Search className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            <input
              type="text"
              placeholder="Tìm kiếm theo mã đơn (SZ... / #123), tên khách hàng hoặc số điện thoại..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-9 py-2 bg-surface-card border border-line rounded-xl text-ink text-sm placeholder-ink-subtle focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                aria-label="Xóa tìm kiếm"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-ink-subtle hover:text-ink rounded-lg hover:bg-surface-subtle transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
          <span className="hidden sm:inline-block text-xs text-ink-muted ml-auto tabular-nums">
            Hiển thị <strong className="text-ink">{filteredOrders.length}</strong> đơn hàng
          </span>
        </div>

        {error ? (
          <div className="p-8 text-center space-y-3">
            <AlertCircle className="w-10 h-10 text-status-danger mx-auto" aria-hidden="true" />
            <p className="text-ink-secondary font-medium">{error}</p>
            <button
              type="button"
              onClick={fetchOrders}
              className="px-4 py-2 bg-surface-subtle hover:bg-surface-hover text-ink-secondary rounded-xl text-xs font-semibold transition-colors cursor-pointer"
            >
              Thử lại
            </button>
          </div>
        ) : (
          <div className="w-full overflow-x-auto lg:overflow-x-visible">
            <table className="w-full text-left text-ink-secondary">
              <thead className="bg-surface-subtle/70 text-[11px] font-semibold text-ink-muted uppercase tracking-wider border-b border-line">
                <tr>
                  <th className="pl-5 pr-3 py-3.5 whitespace-nowrap">Mã đơn hàng</th>
                  <th className="px-3 py-3.5 whitespace-nowrap">Ngày đặt</th>
                  <th className="px-3 py-3.5">Khách hàng / SĐT</th>
                  <th className="px-3 py-3.5 text-right whitespace-nowrap">Tổng tiền</th>
                  <th className="px-3 py-3.5 text-center whitespace-nowrap">Trạng thái</th>
                  <th className="pl-3 pr-5 py-3.5 text-right whitespace-nowrap">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-subtle text-sm">
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i} className="animate-pulse">
                      <td className="pl-5 pr-3 py-4"><div className="h-4 bg-surface-hover rounded w-24" /></td>
                      <td className="px-3 py-4"><div className="h-4 bg-surface-hover rounded w-28" /></td>
                      <td className="px-3 py-4"><div className="h-4 bg-surface-hover rounded w-36" /></td>
                      <td className="px-3 py-4 text-right"><div className="h-4 bg-surface-hover rounded w-24 ml-auto" /></td>
                      <td className="px-3 py-4 text-center"><div className="h-6 bg-surface-hover rounded-full w-24 mx-auto" /></td>
                      <td className="pl-3 pr-5 py-4 text-right"><div className="h-8 bg-surface-hover rounded-xl w-24 ml-auto" /></td>
                    </tr>
                  ))
                ) : filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-14 text-center text-ink-muted">
                      <ShoppingCart className="w-10 h-10 mx-auto mb-2 opacity-30" aria-hidden="true" />
                      <p className="text-ink-secondary font-medium">
                        {searchTerm || activeTab !== 'ALL' ? 'Không tìm thấy đơn hàng nào phù hợp với bộ lọc' : 'Chưa có đơn hàng nào trong hệ thống'}
                      </p>
                    </td>
                  </tr>
                ) : (
                  paginatedOrders.map((order) => {
                    const currentCanonical = normalizeOrderStatus(order.TrangThaiDonHang) || ORDER_STATUS.CHO_XAC_NHAN;
                    const statusBadge = getStatusBadge(currentCanonical);
                    const isUpdating = updatingId === order.MaDonHang;
                    const orderCode = formatOrderCode(order.MaDonHang, order.NgayMuaHang);

                    return (
                      <tr key={order.MaDonHang} className="hover:bg-surface-subtle/50 transition-colors">
                        <td className="pl-5 pr-3 py-3.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleOpenDetailModal(order)}
                            className="font-bold text-brand-700 hover:text-brand-800 font-mono tracking-wider text-xs sm:text-sm hover:underline flex items-center gap-1.5 cursor-pointer tabular-nums"
                            title="Bấm để xem chi tiết đơn hàng"
                          >
                            <span>{orderCode}</span>
                          </button>
                        </td>

                        <td className="px-3 py-3.5 text-xs text-ink-muted font-medium tabular-nums whitespace-nowrap">
                          {formatDate(order.NgayMuaHang)}
                        </td>

                        <td className="px-3 py-3.5 min-w-0">
                          <div className="font-semibold text-ink truncate max-w-[180px] xl:max-w-[240px]" title={order.KhachHang || order.TenNguoiNhan || 'Khách hàng'}>
                            {order.KhachHang || order.TenNguoiNhan || 'Khách hàng'}
                          </div>
                          {order.SoDienThoai && (
                            <div className="text-xs text-ink-muted font-mono mt-0.5 flex items-center gap-1 tabular-nums whitespace-nowrap">
                              <Phone className="w-3 h-3 text-ink-subtle shrink-0" aria-hidden="true" />
                              <span>{order.SoDienThoai}</span>
                            </div>
                          )}
                        </td>

                        <td className="px-3 py-3.5 text-right font-bold text-ink text-sm whitespace-nowrap tabular-nums">
                          {formatVND(order.TongTien)}
                        </td>

                        <td className="px-3 py-3.5 text-center whitespace-nowrap">
                          <span
                            className={`inline-flex items-center justify-center px-2.5 py-1 rounded-full text-xs font-semibold border ${statusBadge.style}`}
                          >
                            {statusBadge.label}
                          </span>
                        </td>

                        <td className="pl-3 pr-5 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {currentCanonical === ORDER_STATUS.CHO_XAC_NHAN && (
                              <button
                                type="button"
                                onClick={() => handleStatusChange(order.MaDonHang, ORDER_STATUS.DA_XAC_NHAN)}
                                disabled={isUpdating}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-status-success hover:bg-status-success-strong text-white text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
                                title="Xác nhận đơn -> chuyển sang Đã xác nhận để đẩy xuống Kho"
                              >
                                {isUpdating ? (
                                  <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                ) : (
                                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                                <span>Xác nhận</span>
                              </button>
                            )}

                            {currentCanonical === ORDER_STATUS.DANG_GIAO && (
                              <button
                                type="button"
                                onClick={() => handleStatusChange(order.MaDonHang, ORDER_STATUS.DA_GIAO)}
                                disabled={isUpdating}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-status-success hover:bg-status-success-strong text-white text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
                                title="Xác nhận đã giao hàng thành công"
                              >
                                {isUpdating ? (
                                  <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                ) : (
                                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                                <span>Xác nhận đã giao</span>
                              </button>
                            )}

                            {order.AnhBangChungGiao && (
                              <button
                                type="button"
                                onClick={() =>
                                  setProofLightbox({
                                    url: order.AnhBangChungGiao,
                                    orderCode,
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-status-success-bg hover:bg-status-success-border/35 text-status-success-text border border-status-success-border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                                title="Xem ảnh bằng chứng giao hàng từ Shipper"
                              >
                                <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Ảnh giao</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => handleOpenDetailModal(order)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-surface-card hover:bg-brand-50 text-ink-secondary hover:text-brand-700 border border-line hover:border-brand-200 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                              title="Xem chi tiết đơn hàng"
                            >
                              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Chi tiết</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {filteredOrders.length > 0 && (
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={filteredOrders.length}
            itemsPerPage={ITEMS_PER_PAGE}
            onPageChange={setCurrentPage}
            className="border-t border-line"
          />
        )}
      </div>
    </div>

      {/* MODAL XEM CHI TIẾT ĐƠN HÀNG */}
      {selectedOrder &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/55 animate-backdrop-in"
            role="dialog"
            aria-modal="true"
            onClick={handleCloseModal}
          >
          <div
            className="relative w-full max-w-3xl bg-surface-card rounded-2xl shadow-modal overflow-hidden max-h-[90vh] flex flex-col animate-modal-in"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header Modal */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-line bg-surface-subtle/50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center shrink-0">
                  <Package className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-display text-base sm:text-lg font-bold text-ink font-mono tracking-wide">
                      {formatOrderCode(selectedOrder.MaDonHang, selectedOrder.NgayMuaHang)}
                    </h3>
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                      getStatusBadge(selectedOrder.TrangThaiDonHang).style
                    }`}>
                      {getStatusBadge(selectedOrder.TrangThaiDonHang).label}
                    </span>
                  </div>
                  <p className="text-xs text-ink-muted mt-0.5 tabular-nums">
                    Thời gian đặt: {formatDate(selectedOrder.NgayMuaHang)}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCloseModal}
                className="p-2 rounded-lg text-ink-subtle hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
                title="Đóng modal"
                aria-label="Đóng"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {/* Body Modal */}
            <div className="p-6 overflow-y-auto space-y-5 text-ink-secondary text-sm custom-scrollbar">
              {modalLoading ? (
                <div className="flex flex-col items-center justify-center py-16 space-y-3 text-ink-muted">
                  <RefreshCw className="w-8 h-8 animate-spin text-brand-600" aria-hidden="true" />
                  <p className="text-sm font-medium">Đang tải thông tin chi tiết đơn hàng...</p>
                </div>
              ) : (
                <>
                  {/* Grid 2 cột thông tin (flat tonal panels — no nested card borders) */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-surface-subtle/70 rounded-xl p-4 space-y-2.5">
                      <h4 className="text-xs font-bold text-ink flex items-center gap-1.5 pb-2 border-b border-line-subtle">
                        <User className="w-3.5 h-3.5 text-brand-700" aria-hidden="true" />
                        Thông tin giao nhận
                      </h4>
                      <div className="space-y-1.5 text-xs">
                        <p className="flex items-center gap-2">
                          <span className="text-ink-muted w-24 shrink-0">Người nhận:</span>
                          <span className="font-semibold text-ink">
                            {modalDetail?.TenNguoiNhan || selectedOrder.KhachHang || 'Khách hàng'}
                          </span>
                        </p>
                        <p className="flex items-center gap-2">
                          <span className="text-ink-muted w-24 shrink-0">Điện thoại:</span>
                          <span className="font-semibold text-ink font-mono tabular-nums">
                            {modalDetail?.SoDienThoai || selectedOrder.SoDienThoai || 'Chưa cập nhật'}
                          </span>
                        </p>
                        <p className="flex items-start gap-2">
                          <span className="text-ink-muted w-24 shrink-0">Địa chỉ:</span>
                          <span className="font-medium text-ink-secondary">
                            {modalDetail?.DiaChiGiaoHang || selectedOrder.DiaChiGiaoHang || 'Tại cửa hàng / Chưa nhập địa chỉ'}
                          </span>
                        </p>
                        <p className="flex items-start gap-2 pt-1.5 border-t border-line-subtle">
                          <span className="text-ink-muted w-24 shrink-0">Ghi chú:</span>
                          <span className="text-ink-muted">
                            {modalDetail?.GhiChu && String(modalDetail.GhiChu).trim()
                              ? String(modalDetail.GhiChu).trim()
                              : 'Không có ghi chú'}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="bg-surface-subtle/70 rounded-xl p-4 space-y-2.5">
                      <h4 className="text-xs font-bold text-ink flex items-center gap-1.5 pb-2 border-b border-line-subtle">
                        <CreditCard className="w-3.5 h-3.5 text-status-success" aria-hidden="true" />
                        Thanh toán &amp; Vận chuyển
                      </h4>
                      <div className="space-y-1.5 text-xs tabular-nums">
                        <p className="flex items-center gap-2">
                          <span className="text-ink-muted w-28 shrink-0">Hình thức:</span>
                          <span className="font-semibold text-ink">
                            {modalDetail?.PhuongThucThanhToan || selectedOrder?.PhuongThucThanhToan || 'Thanh toán khi nhận hàng (COD)'}
                          </span>
                        </p>
                        {(() => {
                          const effectivePayStatus =
                            modalDetail?.TrangThaiThanhToan ||
                            selectedOrder?.TrangThaiThanhToan ||
                            (normalizeOrderStatus(selectedOrder?.TrangThaiDonHang) === ORDER_STATUS.DA_GIAO
                              ? 'DaThanhToan'
                              : 'ChuaThanhToan');
                          const isPaid = effectivePayStatus === 'DaThanhToan';
                          return (
                            <p className="flex items-center gap-2">
                              <span className="text-ink-muted w-28 shrink-0">Thanh toán:</span>
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                                  isPaid
                                    ? 'bg-status-success-bg text-status-success-text border-status-success-border'
                                    : 'bg-status-warning-bg text-status-warning-text border-status-warning-border'
                                }`}
                              >
                                {isPaid ? 'Đã thanh toán' : 'Chưa thanh toán'}
                              </span>
                            </p>
                          );
                        })()}
                        <p className="flex items-center gap-2">
                          <span className="text-ink-muted w-28 shrink-0">Phí vận chuyển:</span>
                          <span className="font-medium text-ink">
                            {formatVND(modalDetail?.PhiShip || selectedOrder.PhiShip || 0)}
                          </span>
                        </p>
                        <p className="flex items-center gap-2">
                          <span className="text-ink-muted w-28 shrink-0">Giảm giá voucher:</span>
                          <span className="font-semibold text-status-danger-text">
                            {Number(modalDetail?.SoTienGiam ?? selectedOrder.SoTienGiam ?? 0) > 0
                              ? `-${formatVND(modalDetail?.SoTienGiam ?? selectedOrder.SoTienGiam ?? 0)}`
                              : '0 ₫'}
                          </span>
                        </p>
                        {Array.isArray(modalDetail?.vouchers) && modalDetail.vouchers.length > 0 && (
                          <div className="pt-1 space-y-1">
                            {modalDetail.vouchers.map((v) => {
                              const isShip = v.NhomVoucher === 'FreeShip' || v.LoaiGiam === 'freeship';
                              return (
                                <div key={v.MaVoucher || v.Code} className="flex items-center justify-between gap-2 text-[11px]">
                                  <span className="flex items-center gap-1.5">
                                    <span
                                      className={`px-1.5 py-0.5 rounded font-mono font-bold border ${
                                        isShip
                                          ? 'bg-status-success-bg text-status-success-text border-status-success-border'
                                          : 'bg-brand-50 text-brand-700 border-brand-200'
                                      }`}
                                    >
                                      {v.Code || `#${v.MaVoucher}`}
                                    </span>
                                    <span className="text-ink-muted">
                                      {isShip ? 'Freeship' : 'Giảm đơn'}
                                    </span>
                                  </span>
                                  <span className={`font-semibold ${isShip ? 'text-status-success-text' : 'text-status-danger-text'}`}>
                                    -{formatVND(v.SoTienGiam || 0)}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                        <p className="flex items-center gap-2 pt-2 border-t border-line-subtle">
                          <span className="text-ink-secondary w-28 shrink-0 font-bold">Tổng thanh toán:</span>
                          <span className="font-display font-extrabold text-brand-700 text-sm">
                            {formatVND(modalDetail?.TongTien || selectedOrder.TongTien)}
                          </span>
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Thông tin Shipper & Bằng chứng giao hàng */}
                  {(modalDetail?.TenShipper || modalDetail?.NgayGiaoThanhCong || modalDetail?.AnhBangChungGiao) && (
                    <div className="bg-status-success-bg/70 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
                      <div className="space-y-1">
                        <h4 className="font-bold text-status-success-text flex items-center gap-1.5">
                          <Truck className="w-3.5 h-3.5 text-status-success" aria-hidden="true" />
                          Thông tin Shipper &amp; Giao nhận
                        </h4>
                        {modalDetail?.TenShipper && (
                          <p className="text-ink-secondary">
                            <span className="text-ink-muted">Shipper phụ trách:</span>{' '}
                            <strong className="text-ink">{modalDetail.TenShipper}</strong>
                            {modalDetail.SoDienThoaiShipper ? ` (${modalDetail.SoDienThoaiShipper})` : ''}
                          </p>
                        )}
                        {modalDetail?.NgayGiaoThanhCong && (
                          <p className="text-ink-secondary tabular-nums">
                            <span className="text-ink-muted">Giao thành công lúc:</span>{' '}
                            <strong className="text-ink">{formatDate(modalDetail.NgayGiaoThanhCong)}</strong>
                          </p>
                        )}
                      </div>
                      {modalDetail?.AnhBangChungGiao && (
                        <button
                          type="button"
                          onClick={() =>
                            setProofLightbox({
                              url: modalDetail.AnhBangChungGiao,
                              orderCode: formatOrderCode(selectedOrder.MaDonHang, selectedOrder.NgayMuaHang),
                            })
                          }
                          className="inline-flex items-center gap-2 p-1.5 rounded-xl bg-surface-card border border-status-success-border hover:border-status-success transition-colors shrink-0 cursor-pointer"
                        >
                          <div className="relative w-11 h-11 rounded-lg overflow-hidden bg-surface-subtle shrink-0">
                            <img
                              src={modalDetail.AnhBangChungGiao}
                              alt="Ảnh bằng chứng giao hàng"
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                              }}
                            />
                            <span className="absolute inset-0 bg-ink/25 opacity-0 hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                              <ZoomIn className="w-4 h-4" aria-hidden="true" />
                            </span>
                          </div>
                          <span className="font-semibold text-status-success-text pr-2">Xem bằng chứng giao</span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* Danh sách Sản phẩm Chi Tiết */}
                  <div>
                    <h4 className="font-display text-sm font-bold text-ink mb-2.5 flex items-center justify-between">
                      <span className="flex items-center gap-2">
                        <ShoppingCart className="w-4 h-4 text-brand-700" aria-hidden="true" />
                        Danh sách sản phẩm trong đơn
                      </span>
                      <span className="text-xs text-ink-muted font-medium tabular-nums">
                        {(Array.isArray(modalDetail?.chitietdonhang) ? modalDetail.chitietdonhang : modalDetail?.items)?.length || 0} sản phẩm
                      </span>
                    </h4>

                    {(() => {
                      const detailItems = Array.isArray(modalDetail?.chitietdonhang)
                        ? modalDetail.chitietdonhang
                        : Array.isArray(modalDetail?.items)
                        ? modalDetail.items
                        : [];

                      if (detailItems.length === 0) {
                        return (
                          <div className="bg-surface-subtle/60 rounded-xl p-8 text-center text-ink-muted">
                            <Package className="w-8 h-8 mx-auto mb-1.5 opacity-40" aria-hidden="true" />
                            <p className="text-xs">Chưa có thông tin chi tiết sản phẩm cho đơn hàng này.</p>
                          </div>
                        );
                      }

                      return (
                        <div className="border-y border-line divide-y divide-line-subtle">
                          {detailItems.map((item, index) => {
                            const itemImg =
                              item.AnhHienThi ||
                              item.AnhBienThe ||
                              item.AnhSnapshot ||
                              item.Anh ||
                              '';
                            const itemName =
                              (item.TenSanPham && String(item.TenSanPham).trim()) ||
                              (item.TenSanPhamSnapshot && String(item.TenSanPhamSnapshot).trim()) ||
                              (item.TenSanPhamGoc && String(item.TenSanPhamGoc).trim()) ||
                              (item.MaSanPham ? `Sản phẩm #${item.MaSanPham}` : 'Sản phẩm');
                            const itemColor =
                              (item.MauSac && String(item.MauSac).trim()) ||
                              (item.MauSacSnapshot && String(item.MauSacSnapshot).trim()) ||
                              'N/A';
                            const itemStorage =
                              (item.DungLuong && String(item.DungLuong).trim()) ||
                              (item.DungLuongSnapshot && String(item.DungLuongSnapshot).trim()) ||
                              'N/A';

                            return (
                              <div key={item.MaChiTietDonHang || index} className="py-3.5 hover:bg-surface-subtle/40 transition-colors flex items-center gap-4">
                                <div className="w-14 h-14 rounded-xl bg-surface-subtle overflow-hidden shrink-0 flex items-center justify-center p-1">
                                  {itemImg ? (
                                    <img
                                      key={itemImg}
                                      src={itemImg}
                                      alt={itemName}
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
                                  <div className={`w-full h-full items-center justify-center text-ink-subtle ${itemImg ? 'hidden' : 'flex'}`}>
                                    <Package className="w-6 h-6 opacity-50" aria-hidden="true" />
                                  </div>
                                </div>

                                <div className="flex-1 min-w-0">
                                  <h5 className="font-semibold text-ink text-sm truncate">
                                    {itemName}
                                  </h5>

                                  <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                                    {item.MaSKU && (
                                      <span className="inline-flex items-center text-[11px] font-mono font-semibold text-ink-secondary bg-surface-subtle px-2 py-0.5 rounded-md">
                                        SKU: {item.MaSKU}
                                      </span>
                                    )}
                                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 bg-brand-50 px-2 py-0.5 rounded-md">
                                      {`Màu: ${itemColor} · Dung lượng: ${itemStorage}`}
                                    </span>
                                  </div>
                                </div>

                                <div className="text-right shrink-0 tabular-nums">
                                  <div className="font-bold text-ink text-sm">
                                    {formatVND(item.TongGia || item.DonGia * item.SoLuong)}
                                  </div>
                                  <div className="text-xs text-ink-muted mt-0.5">
                                    {formatVND(item.DonGia)} &times; {item.SoLuong}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>
                </>
              )}
            </div>

            {/* Footer Modal */}
            <div className="px-6 py-4 border-t border-line bg-canvas flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs text-ink-muted whitespace-nowrap">Trạng thái hiện tại:</span>
                {(() => {
                  const modalBadge = getStatusBadge(selectedOrder.TrangThaiDonHang);
                  return (
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${modalBadge.style}`}>
                      {modalBadge.label}
                    </span>
                  );
                })()}
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                {normalizeOrderStatus(selectedOrder.TrangThaiDonHang) === ORDER_STATUS.CHO_THANH_TOAN && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-accent-50 text-accent-700 border border-accent-200 text-xs font-medium">
                    <CreditCard className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Chờ khách thanh toán online — không thể duyệt</span>
                  </span>
                )}

                {normalizeOrderStatus(selectedOrder.TrangThaiDonHang) === ORDER_STATUS.CHO_XAC_NHAN && (
                  <button
                    type="button"
                    disabled={updatingId === selectedOrder.MaDonHang}
                    onClick={() => handleStatusChange(selectedOrder.MaDonHang, ORDER_STATUS.DA_XAC_NHAN)}
                    className="w-full sm:w-auto px-4 py-2 rounded-xl bg-status-success hover:bg-status-success-strong text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                    title="Xác nhận đơn -> chuyển sang Đã xác nhận để đẩy xuống Kho"
                  >
                    {updatingId === selectedOrder.MaDonHang ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>Xác nhận</span>
                  </button>
                )}

                {normalizeOrderStatus(selectedOrder.TrangThaiDonHang) === ORDER_STATUS.DANG_GIAO && (
                  <button
                    type="button"
                    disabled={updatingId === selectedOrder.MaDonHang}
                    onClick={() => handleStatusChange(selectedOrder.MaDonHang, ORDER_STATUS.DA_GIAO)}
                    className="w-full sm:w-auto px-4 py-2 rounded-xl bg-status-success hover:bg-status-success-strong text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                    title="Xác nhận đã giao hàng thành công"
                  >
                    {updatingId === selectedOrder.MaDonHang ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>Xác nhận đã giao</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="w-full sm:w-auto px-5 py-2 rounded-xl border border-line bg-surface-card hover:bg-surface-subtle text-ink-secondary text-xs font-semibold transition-colors cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL XEM ẢNH BẰNG CHỨNG GIAO HÀNG */}
      {proofLightbox &&
        createPortal(
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-ink/80 animate-backdrop-in"
            role="dialog"
            aria-modal="true"
            onClick={() => setProofLightbox(null)}
          >
            <div
              className="relative w-full max-w-2xl bg-surface-card rounded-2xl shadow-modal overflow-hidden flex flex-col max-h-[90vh] animate-modal-in"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-line bg-surface-subtle/60">
              <div>
                <p className="font-mono text-xs font-bold text-brand-700">#{proofLightbox.orderCode}</p>
                <h3 className="font-display text-sm font-bold text-ink">
                  Ảnh bằng chứng giao hàng từ Shipper
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={proofLightbox.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-card border border-line hover:border-brand-300 text-xs font-semibold text-ink-secondary hover:text-brand-700 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Mở ảnh gốc</span>
                </a>
                <button
                  type="button"
                  onClick={() => setProofLightbox(null)}
                  className="p-1.5 rounded-lg text-ink-subtle hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
                  aria-label="Đóng ảnh bằng chứng"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="p-4 bg-canvas flex items-center justify-center overflow-auto min-h-[260px]">
              {proofImgError ? (
                <div className="text-center py-8 space-y-2 text-xs text-ink-muted">
                  <Camera className="w-8 h-8 mx-auto text-ink-subtle" aria-hidden="true" />
                  <p>Không thể tải trực tiếp ảnh bằng chứng.</p>
                  <a
                    href={proofLightbox.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline"
                  >
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Mở liên kết ảnh trong tab mới</span>
                  </a>
                </div>
              ) : (
                <img
                  src={proofLightbox.url}
                  alt={`Bằng chứng giao đơn ${proofLightbox.orderCode}`}
                  onError={() => setProofImgError(true)}
                  className="max-h-[70vh] w-auto rounded-xl object-contain"
                />
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
};

export default OrderListPage;
