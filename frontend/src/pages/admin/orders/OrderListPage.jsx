import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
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

// ── Map Badge Trạng thái (Pill bo tròn màu sắc tương ứng từng trạng thái) ──
const STATUS_BADGE_MAP = {
  [ORDER_STATUS.CHO_THANH_TOAN]: {
    label: 'Chờ thanh toán',
    style: 'bg-orange-100 text-orange-700 border-orange-300',
  },
  [ORDER_STATUS.CHO_XAC_NHAN]: {
    label: 'Chờ xác nhận',
    style: 'bg-purple-50 text-purple-700 border-purple-200',
  },
  [ORDER_STATUS.DA_XAC_NHAN]: {
    label: 'Đã xác nhận',
    style: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  [ORDER_STATUS.DANG_DONG_GOI]: {
    label: 'Đang đóng gói',
    style: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  [ORDER_STATUS.CHO_GIAO_HANG]: {
    label: 'Chờ giao hàng',
    style: 'bg-cyan-50 text-cyan-700 border-cyan-200',
  },
  [ORDER_STATUS.DANG_GIAO]: {
    label: 'Đang giao',
    style: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  [ORDER_STATUS.DA_GIAO]: {
    label: 'Đã giao',
    style: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  [ORDER_STATUS.GIAO_THAT_BAI]: {
    label: 'Giao thất bại',
    style: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  [ORDER_STATUS.YEU_CAU_DOI_TRA]: {
    label: 'Yêu cầu đổi trả',
    style: 'bg-orange-50 text-orange-700 border-orange-200',
  },
  [ORDER_STATUS.DA_HOAN_TIEN]: {
    label: 'Đã hoàn tiền',
    style: 'bg-teal-50 text-teal-700 border-teal-200',
  },
  [ORDER_STATUS.DA_HUY]: {
    label: 'Đã hủy',
    style: 'bg-rose-50 text-rose-700 border-rose-200',
  },
};

const getStatusBadge = (rawStatus) => {
  const canonical = normalizeOrderStatus(rawStatus);
  return (
    STATUS_BADGE_MAP[canonical] || {
      label: getOrderStatusDisplayLabel(canonical) || rawStatus || 'Chờ xác nhận',
      style: 'bg-slate-100 text-slate-700 border-slate-200',
    }
  );
};

// ── Màu Tab khi active (Tông màu sáng) ──
const TAB_ACTIVE_STYLE = {
  ALL:        'text-sky-700 border-b-2 border-sky-600 bg-sky-50/70 font-semibold',
  UNPAID:     'text-orange-700 border-b-2 border-orange-500 bg-orange-50/70 font-semibold',
  PENDING:    'text-purple-700 border-b-2 border-purple-600 bg-purple-50/70 font-semibold',
  PROCESSING: 'text-sky-700 border-b-2 border-sky-600 bg-sky-50/70 font-semibold',
  SHIPPING:   'text-amber-700 border-b-2 border-amber-600 bg-amber-50/70 font-semibold',
  DELIVERED:  'text-emerald-700 border-b-2 border-emerald-600 bg-emerald-50/70 font-semibold',
  CANCELLED:  'text-rose-700 border-b-2 border-rose-600 bg-rose-50/70 font-semibold',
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

  useEffect(() => {
    if (!proofLightbox) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setProofLightbox(null);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [proofLightbox]);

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
    <div className="flex-1 p-6 space-y-6 overflow-auto">

      {/* ── Top Header & Action Bar ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 tracking-tight flex items-center gap-2.5">
            <ShoppingCart className="w-7 h-7 text-sky-600" />
            Quản lý Đơn Hàng
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Theo dõi danh sách, tra cứu chi tiết và cập nhật tiến độ giao dịch
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => fetchOrders()}
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:border-slate-300 hover:bg-slate-50 text-xs font-semibold transition-all shadow-sm"
            title="Tải lại danh sách đơn hàng"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-sky-600' : ''}`} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {/* ── 4 Card Thống Kê Chỉ Số (Light Theme) ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Tổng đơn hàng */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex items-center justify-between hover:shadow-md transition-shadow">
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Tổng đơn hàng</p>
            <h3 className="text-2xl font-bold text-slate-800 mt-1">{orders.length}</h3>
            <span className="text-[11px] text-slate-400 mt-0.5 block">Tất cả giao dịch phát sinh</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-sky-50 border border-sky-100 flex items-center justify-center text-sky-600">
            <Package className="w-6 h-6" />
          </div>
        </div>

        {/* Card 2: Chờ xử lý */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex items-center justify-between hover:shadow-md transition-shadow">
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Chờ xác nhận</p>
            <h3 className="text-2xl font-bold text-purple-600 mt-1">{stats.counts.PENDING}</h3>
            <span className="text-[11px] text-purple-500 font-medium mt-0.5 block">Cần nhân viên duyệt</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-purple-50 border border-purple-100 flex items-center justify-center text-purple-600">
            <Clock className="w-6 h-6" />
          </div>
        </div>

        {/* Card 3: Đang giao hàng */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex items-center justify-between hover:shadow-md transition-shadow">
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Đang vận chuyển</p>
            <h3 className="text-2xl font-bold text-amber-600 mt-1">{stats.counts.SHIPPING}</h3>
            <span className="text-[11px] text-amber-500 font-medium mt-0.5 block">Đang trên đường giao</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600">
            <Truck className="w-6 h-6" />
          </div>
        </div>

        {/* Card 4: Đã hoàn thành & Doanh thu */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex items-center justify-between hover:shadow-md transition-shadow">
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Đã giao thành công</p>
            <h3 className="text-2xl font-bold text-emerald-600 mt-1">{stats.counts.DELIVERED}</h3>
            <span className="text-[11px] text-emerald-600 font-medium mt-0.5 block">
              Thu về: {formatVND(stats.totalDeliveredRevenue)}
            </span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* ── Search Bar (Tông sáng) ── */}
      <div className="flex items-center gap-3 bg-white border border-slate-200 rounded-2xl p-3 shadow-sm">
        <Search className="w-5 h-5 text-slate-400 ml-1 shrink-0" />
        <input
          type="text"
          placeholder="Tìm kiếm theo mã đơn (SZ... / #123), tên khách hàng hoặc số điện thoại..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="flex-1 bg-transparent border-none text-slate-800 text-sm focus:outline-none placeholder-slate-400"
        />
        {searchTerm && (
          <button
            onClick={() => setSearchTerm('')}
            className="text-xs text-slate-400 hover:text-slate-600 px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors shrink-0"
          >
            Xóa tìm kiếm
          </button>
        )}
      </div>

      {/* ── 6 Tabs Phân Loại Trạng Thái (Tông sáng) ── */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
        <div className="flex items-stretch overflow-x-auto divide-x divide-slate-100">
          {ORDER_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            const count = stats.counts[tab.id] || 0;
            const TabIcon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 min-w-[120px] flex flex-col items-center justify-center gap-1 px-3 py-3 text-xs transition-all border-b-2 whitespace-nowrap ${
                  isActive
                    ? TAB_ACTIVE_STYLE[tab.id]
                    : 'text-slate-500 hover:text-slate-800 border-b-2 border-transparent hover:bg-slate-50'
                }`}
              >
                <TabIcon className="w-4 h-4" />
                <span className="font-medium">{tab.label}</span>
                {count > 0 && (
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    isActive ? 'bg-white text-slate-800 shadow-sm border border-slate-200' : 'bg-slate-100 text-slate-600'
                  }`}>
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Table Section (Tông sáng) ── */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
        {error ? (
          <div className="p-8 text-center space-y-3">
            <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
            <p className="text-slate-700 font-medium">{error}</p>
            <button
              onClick={fetchOrders}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition-colors"
            >
              Thử lại
            </button>
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <table className="w-full text-left text-slate-700">
              <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-6 py-4 w-44">Mã đơn hàng</th>
                  <th className="px-6 py-4 w-44">Ngày đặt</th>
                  <th className="px-6 py-4">Khách hàng / SĐT</th>
                  <th className="px-6 py-4 text-right w-44">Tổng tiền</th>
                  <th className="px-6 py-4 text-center w-48">Trạng thái</th>
                  <th className="px-6 py-4 text-center w-56">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i} className="animate-pulse">
                      <td className="px-6 py-4"><div className="h-4 bg-slate-200 rounded w-24" /></td>
                      <td className="px-6 py-4"><div className="h-4 bg-slate-200 rounded w-32" /></td>
                      <td className="px-6 py-4"><div className="h-4 bg-slate-200 rounded w-40" /></td>
                      <td className="px-6 py-4 text-right"><div className="h-4 bg-slate-200 rounded w-24 ml-auto" /></td>
                      <td className="px-6 py-4 text-center"><div className="h-8 bg-slate-200 rounded-xl w-36 mx-auto" /></td>
                      <td className="px-6 py-4 text-center"><div className="h-8 bg-slate-200 rounded-xl w-24 mx-auto" /></td>
                    </tr>
                  ))
                ) : filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-14 text-center text-slate-400">
                      <ShoppingCart className="w-12 h-12 mx-auto mb-2 opacity-30 text-slate-400" />
                      <p className="text-slate-500 font-medium">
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
                      <tr key={order.MaDonHang} className="hover:bg-slate-50/80 transition-colors">
                        {/* Mã đơn (Clickable để mở xem chi tiết) */}
                        <td className="px-6 py-4">
                          <button
                            onClick={() => handleOpenDetailModal(order)}
                            className="font-bold text-sky-600 hover:text-sky-700 font-mono tracking-wider text-xs sm:text-sm hover:underline flex items-center gap-1.5"
                            title="Bấm để xem chi tiết đơn hàng"
                          >
                            <span>{orderCode}</span>
                          </button>
                        </td>

                        {/* Ngày đặt */}
                        <td className="px-6 py-4 text-xs text-slate-600 font-medium">
                          {formatDate(order.NgayMuaHang)}
                        </td>

                        {/* Khách hàng & SĐT */}
                        <td className="px-6 py-4">
                          <div className="font-semibold text-slate-800">
                            {order.KhachHang || order.TenNguoiNhan || 'Khách hàng'}
                          </div>
                          {order.SoDienThoai && (
                            <div className="text-xs text-slate-400 font-mono mt-0.5 flex items-center gap-1">
                              <Phone className="w-3 h-3 text-slate-400" />
                              <span>{order.SoDienThoai}</span>
                            </div>
                          )}
                        </td>

                        {/* Tổng tiền */}
                        <td className="px-6 py-4 text-right font-bold text-emerald-600 text-sm">
                          {formatVND(order.TongTien)}
                        </td>

                        {/* Cột TRẠNG THÁI: Pill Badge bo tròn tương ứng từng trạng thái */}
                        <td className="px-6 py-4 text-center whitespace-nowrap">
                          <span
                            className={`inline-flex items-center justify-center px-3 py-1 rounded-full text-xs font-semibold border ${statusBadge.style}`}
                          >
                            {statusBadge.label}
                          </span>
                        </td>

                        {/* Cột THAO TÁC: Chỉ hiển thị đúng nút hợp lệ theo quy trình 3 Role */}
                        <td className="px-6 py-4 text-center whitespace-nowrap">
                          <div className="inline-flex items-center justify-center gap-2">
                            {currentCanonical === ORDER_STATUS.CHO_XAC_NHAN && (
                              <button
                                type="button"
                                onClick={() => handleStatusChange(order.MaDonHang, ORDER_STATUS.DA_XAC_NHAN)}
                                disabled={isUpdating}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-all shadow-sm hover:scale-105 active:scale-95 disabled:opacity-50 whitespace-nowrap"
                                title="Xác nhận đơn -> chuyển sang Đã xác nhận để đẩy xuống Kho"
                              >
                                {isUpdating ? (
                                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Check className="w-3.5 h-3.5" />
                                )}
                                <span>Xác nhận</span>
                              </button>
                            )}

                            {currentCanonical === ORDER_STATUS.DANG_GIAO && (
                              <button
                                type="button"
                                onClick={() => handleStatusChange(order.MaDonHang, ORDER_STATUS.DA_GIAO)}
                                disabled={isUpdating}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-all shadow-sm hover:scale-105 active:scale-95 disabled:opacity-50 whitespace-nowrap"
                                title="Xác nhận đã giao hàng thành công"
                              >
                                {isUpdating ? (
                                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Check className="w-3.5 h-3.5" />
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
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-semibold transition-all shadow-sm whitespace-nowrap cursor-pointer"
                                title="Xem ảnh bằng chứng giao hàng từ Shipper"
                              >
                                <Camera className="w-3.5 h-3.5" />
                                <span>Ảnh giao</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => handleOpenDetailModal(order)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200/80 text-xs font-semibold transition-all hover:scale-105 active:scale-95 shadow-sm whitespace-nowrap"
                              title="Xem chi tiết đơn hàng"
                            >
                              <Eye className="w-3.5 h-3.5" />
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
            className="border-t border-slate-200"
          />
        )}
      </div>
    </div>

      {/* ── MODAL XEM CHI TIẾT ĐƠN HÀNG (Tông màu sáng cao cấp) ── */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-3xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col animate-in zoom-in-95 duration-200">

            {/* Header Modal */}
            <div className="flex items-center justify-between p-5 border-b border-slate-200 bg-slate-50/70">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-100 border border-sky-200 flex items-center justify-center text-sky-600">
                  <Package className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-bold text-slate-800 font-mono tracking-wide">
                      {formatOrderCode(selectedOrder.MaDonHang, selectedOrder.NgayMuaHang)}
                    </h3>
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                      getStatusBadge(selectedOrder.TrangThaiDonHang).style
                    }`}>
                      {getStatusBadge(selectedOrder.TrangThaiDonHang).label}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Thời gian đặt: {formatDate(selectedOrder.NgayMuaHang)}
                  </p>
                </div>
              </div>

              <button
                onClick={handleCloseModal}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors"
                title="Đóng modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body Modal (Scrollable) */}
            <div className="p-6 overflow-y-auto space-y-6 text-slate-700 text-sm">
              {modalLoading ? (
                <div className="flex flex-col items-center justify-center py-16 space-y-3 text-slate-400">
                  <RefreshCw className="w-8 h-8 animate-spin text-sky-600" />
                  <p className="text-sm font-medium">Đang tải thông tin chi tiết đơn hàng...</p>
                </div>
              ) : (
                <>
                  {/* Grid 2 Thẻ: Thông tin nhận hàng & Thanh toán */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Thẻ 1: Khách hàng & Giao hàng */}
                    <div className="bg-slate-50/60 border border-slate-200/80 rounded-xl p-4 space-y-2.5">
                      <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5 pb-1 border-b border-slate-200">
                        <User className="w-3.5 h-3.5 text-sky-600" />
                        Thông tin giao nhận
                      </h4>
                      <div className="space-y-1.5 text-xs">
                        <p className="flex items-center gap-2">
                          <span className="text-slate-500 w-24 shrink-0">Người nhận:</span>
                          <span className="font-semibold text-slate-800">
                            {modalDetail?.TenNguoiNhan || selectedOrder.KhachHang || 'Khách hàng'}
                          </span>
                        </p>
                        <p className="flex items-center gap-2">
                          <span className="text-slate-500 w-24 shrink-0">Điện thoại:</span>
                          <span className="font-semibold text-slate-800 font-mono">
                            {modalDetail?.SoDienThoai || selectedOrder.SoDienThoai || 'Chưa cập nhật'}
                          </span>
                        </p>
                        <p className="flex items-start gap-2">
                          <span className="text-slate-500 w-24 shrink-0">Địa chỉ:</span>
                          <span className="font-medium text-slate-700">
                            {modalDetail?.DiaChiGiaoHang || selectedOrder.DiaChiGiaoHang || 'Tại cửa hàng / Chưa nhập địa chỉ'}
                          </span>
                        </p>
                        <p className="flex items-start gap-2 pt-1 border-t border-slate-200">
                          <span className="text-slate-500 w-24 shrink-0">Ghi chú:</span>
                          <span className="text-slate-600 italic">
                            {modalDetail?.GhiChu && String(modalDetail.GhiChu).trim()
                              ? String(modalDetail.GhiChu).trim()
                              : 'Không có ghi chú'}
                          </span>
                        </p>
                      </div>
                    </div>

                    {/* Thẻ 2: Thanh toán & Vận chuyển */}
                    <div className="bg-slate-50/60 border border-slate-200/80 rounded-xl p-4 space-y-2.5">
                      <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5 pb-1 border-b border-slate-200">
                        <CreditCard className="w-3.5 h-3.5 text-emerald-600" />
                        Thanh toán & Vận chuyển
                      </h4>
                      <div className="space-y-1.5 text-xs">
                        <p className="flex items-center gap-2">
                          <span className="text-slate-500 w-28 shrink-0">Hình thức:</span>
                          <span className="font-semibold text-slate-800">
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
                              <span className="text-slate-500 w-28 shrink-0">Thanh toán:</span>
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                                  isPaid
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-amber-50 text-amber-700 border-amber-200'
                                }`}
                              >
                                {isPaid ? 'Đã thanh toán' : 'Chưa thanh toán'}
                              </span>
                            </p>
                          );
                        })()}
                        <p className="flex items-center gap-2">
                          <span className="text-slate-500 w-28 shrink-0">Phí vận chuyển:</span>
                          <span className="font-medium text-slate-700">
                            {formatVND(modalDetail?.PhiShip || selectedOrder.PhiShip || 0)}
                          </span>
                        </p>
                        <p className="flex items-center gap-2">
                          <span className="text-slate-500 w-28 shrink-0">Giảm giá voucher:</span>
                          <span className="font-semibold text-rose-600">
                            {Number(modalDetail?.SoTienGiam ?? selectedOrder.SoTienGiam ?? 0) > 0
                              ? `-${formatVND(modalDetail?.SoTienGiam ?? selectedOrder.SoTienGiam ?? 0)}`
                              : '0 ₫'}
                          </span>
                        </p>
                        {Array.isArray(modalDetail?.vouchers) && modalDetail.vouchers.length > 0 && (
                          <div className="pl-2 border-l-2 border-slate-200 space-y-1">
                            {modalDetail.vouchers.map((v) => {
                              const isShip = v.NhomVoucher === 'FreeShip' || v.LoaiGiam === 'freeship';
                              return (
                                <div key={v.MaVoucher || v.Code} className="flex items-center justify-between gap-2 text-[11px]">
                                  <span className="flex items-center gap-1">
                                    <span
                                      className={`px-1.5 py-0.5 rounded font-mono font-bold border ${
                                        isShip
                                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                          : 'bg-blue-50 text-blue-700 border-blue-200'
                                      }`}
                                    >
                                      {v.Code || `#${v.MaVoucher}`}
                                    </span>
                                    <span className="text-slate-500">
                                      {isShip ? 'Freeship' : 'Giảm đơn'}
                                    </span>
                                  </span>
                                  <span className={`font-semibold ${isShip ? 'text-emerald-600' : 'text-rose-600'}`}>
                                    -{formatVND(v.SoTienGiam || 0)}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                        <p className="flex items-center gap-2 pt-1 border-t border-slate-200">
                          <span className="text-slate-500 w-28 shrink-0 font-bold">Tổng thanh toán:</span>
                          <span className="font-bold text-emerald-600 text-sm">
                            {formatVND(modalDetail?.TongTien || selectedOrder.TongTien)}
                          </span>
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Thông tin Shipper & Bằng chứng giao hàng (nếu có) */}
                  {(modalDetail?.TenShipper || modalDetail?.NgayGiaoThanhCong || modalDetail?.AnhBangChungGiao) && (
                    <div className="bg-emerald-50/60 border border-emerald-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
                      <div className="space-y-1">
                        <h4 className="font-bold text-emerald-900 uppercase tracking-wider flex items-center gap-1.5">
                          <Truck className="w-3.5 h-3.5 text-emerald-600" />
                          Thông tin Shipper &amp; Giao nhận
                        </h4>
                        {modalDetail?.TenShipper && (
                          <p className="text-emerald-900">
                            <span className="text-emerald-700">Shipper phụ trách:</span>{' '}
                            <strong>{modalDetail.TenShipper}</strong>
                            {modalDetail.SoDienThoaiShipper ? ` (${modalDetail.SoDienThoaiShipper})` : ''}
                          </p>
                        )}
                        {modalDetail?.NgayGiaoThanhCong && (
                          <p className="text-emerald-900">
                            <span className="text-emerald-700">Giao thành công lúc:</span>{' '}
                            <strong>{formatDate(modalDetail.NgayGiaoThanhCong)}</strong>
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
                          className="inline-flex items-center gap-2 p-1.5 rounded-xl bg-white border border-emerald-200 hover:border-emerald-400 transition-colors shrink-0 cursor-pointer"
                        >
                          <div className="relative w-12 h-12 rounded-lg overflow-hidden border border-emerald-100 bg-slate-50 shrink-0">
                            <img
                              src={modalDetail.AnhBangChungGiao}
                              alt="Ảnh bằng chứng giao hàng"
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                              }}
                            />
                            <span className="absolute inset-0 bg-slate-900/20 opacity-0 hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                              <ZoomIn className="w-4 h-4" />
                            </span>
                          </div>
                          <span className="font-semibold text-emerald-700 pr-2">Xem bằng chứng giao</span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* Danh sách Sản phẩm Chi Tiết */}
                  <div>
                    <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-3 flex items-center justify-between">
                      <span className="flex items-center gap-2">
                        <ShoppingCart className="w-4 h-4 text-sky-600" />
                        Danh sách sản phẩm trong đơn
                      </span>
                      <span className="text-xs text-slate-500 font-normal">
                        ({(Array.isArray(modalDetail?.chitietdonhang) ? modalDetail.chitietdonhang : modalDetail?.items)?.length || 0} sản phẩm)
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
                          <div className="bg-slate-50 border border-slate-200 rounded-xl p-8 text-center text-slate-400">
                            <Package className="w-8 h-8 mx-auto mb-1.5 opacity-40" />
                            <p className="text-xs text-slate-500">Chưa có thông tin chi tiết sản phẩm cho đơn hàng này.</p>
                          </div>
                        );
                      }

                      return (
                        <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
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
                              <div key={item.MaChiTietDonHang || index} className="p-3.5 bg-white hover:bg-slate-50/60 transition-colors flex items-center gap-4">
                                {/* Ảnh sản phẩm theo biến thể màu sắc */}
                                <div className="w-14 h-14 rounded-xl bg-slate-50 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center p-1">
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
                                  <div className={`w-full h-full items-center justify-center text-slate-400 ${itemImg ? 'hidden' : 'flex'}`}>
                                    <Package className="w-6 h-6 text-slate-300" />
                                  </div>
                                </div>

                                {/* Tên & Dòng Phân Loại Nổi Bật */}
                                <div className="flex-1 min-w-0">
                                  <h5 className="font-semibold text-slate-800 text-sm truncate">
                                    {itemName}
                                  </h5>

                                  {/* DÒNG PHÂN LOẠI: Màu sắc | Dung lượng từ chitietdonhang / fallback */}
                                  <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                                    {item.MaSKU && (
                                      <span className="inline-flex items-center text-[11px] font-mono font-semibold text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-lg">
                                        SKU: {item.MaSKU}
                                      </span>
                                    )}
                                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 bg-sky-50 border border-sky-200/80 px-2 py-0.5 rounded-lg shadow-2xs">
                                      {`Màu: ${itemColor} | Dung lượng: ${itemStorage}`}
                                    </span>
                                  </div>
                                </div>

                                {/* Số lượng & Đơn giá */}
                                <div className="text-right shrink-0">
                                  <div className="font-semibold text-slate-800 text-sm">
                                    {formatVND(item.TongGia || item.DonGia * item.SoLuong)}
                                  </div>
                                  <div className="text-xs text-slate-400 mt-0.5">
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
            <div className="p-4 border-t border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 whitespace-nowrap">Trạng thái hiện tại:</span>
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
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-50 text-orange-700 border border-orange-200 text-xs font-medium">
                    <CreditCard className="w-3.5 h-3.5 shrink-0" />
                    <span>Chờ khách thanh toán online — không thể duyệt</span>
                  </span>
                )}

                {normalizeOrderStatus(selectedOrder.TrangThaiDonHang) === ORDER_STATUS.CHO_XAC_NHAN && (
                  <button
                    type="button"
                    disabled={updatingId === selectedOrder.MaDonHang}
                    onClick={() => handleStatusChange(selectedOrder.MaDonHang, ORDER_STATUS.DA_XAC_NHAN)}
                    className="w-full sm:w-auto px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-all shadow-sm flex items-center justify-center gap-1.5 disabled:opacity-50 hover:scale-105 active:scale-95 whitespace-nowrap"
                    title="Xác nhận đơn -> chuyển sang Đã xác nhận để đẩy xuống Kho"
                  >
                    {updatingId === selectedOrder.MaDonHang ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Check className="w-3.5 h-3.5" />
                    )}
                    <span>Xác nhận</span>
                  </button>
                )}

                {normalizeOrderStatus(selectedOrder.TrangThaiDonHang) === ORDER_STATUS.DANG_GIAO && (
                  <button
                    type="button"
                    disabled={updatingId === selectedOrder.MaDonHang}
                    onClick={() => handleStatusChange(selectedOrder.MaDonHang, ORDER_STATUS.DA_GIAO)}
                    className="w-full sm:w-auto px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-all shadow-sm flex items-center justify-center gap-1.5 disabled:opacity-50 hover:scale-105 active:scale-95 whitespace-nowrap"
                    title="Xác nhận đã giao hàng thành công"
                  >
                    {updatingId === selectedOrder.MaDonHang ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Check className="w-3.5 h-3.5" />
                    )}
                    <span>Xác nhận đã giao</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="w-full sm:w-auto px-5 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-semibold transition-colors"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL XEM ẢNH BẰNG CHỨNG GIAO HÀNG ── */}
      {proofLightbox && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/75 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={() => setProofLightbox(null)}
        >
          <div
            className="relative w-full max-w-2xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50">
              <div>
                <p className="font-mono text-xs font-bold text-sky-700">#{proofLightbox.orderCode}</p>
                <h3 className="text-sm font-bold text-slate-800">
                  Ảnh bằng chứng giao hàng từ Shipper
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={proofLightbox.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-sky-300 text-xs font-semibold text-slate-700 hover:text-sky-700 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Mở ảnh gốc</span>
                </a>
                <button
                  type="button"
                  onClick={() => setProofLightbox(null)}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer"
                  aria-label="Đóng ảnh bằng chứng"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 bg-slate-100 flex items-center justify-center overflow-auto min-h-[260px]">
              {proofImgError ? (
                <div className="text-center py-8 space-y-2 text-xs text-slate-500">
                  <Camera className="w-8 h-8 mx-auto text-slate-400" />
                  <p>Không thể tải trực tiếp ảnh bằng chứng.</p>
                  <a
                    href={proofLightbox.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-sky-600 hover:underline"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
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
        </div>
      )}
    </>
  );
};

export default OrderListPage;
