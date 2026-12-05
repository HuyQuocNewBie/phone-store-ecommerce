import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import toast from 'react-hot-toast';
import {
  Truck,
  PackageCheck,
  Clock,
  Search,
  RefreshCw,
  User,
  Phone,
  MapPin,
  FileText,
  Smartphone,
  Barcode,
  Banknote,
  CreditCard,
  CheckCircle2,
  XCircle,
  Upload,
  Image as ImageIcon,
  Copy,
  Check,
  AlertCircle,
  X,
  Loader2,
  Trash2,
} from 'lucide-react';
import api from '../../services/api';
import Pagination from '../../components/common/Pagination';
import { formatOrderCode, formatVND, formatDateTime } from '../../utils/formatters';
import {
  ORDER_STATUS,
  normalizeOrderStatus,
  notifyOrderStatusChanged,
  subscribeOrderStatusChanges,
} from '../../utils/orderSync';

const TABS = [
  {
    id: 'waiting',
    label: 'Đơn chờ nhận giao',
    status: ORDER_STATUS.CHO_GIAO_HANG,
    icon: Clock,
  },
  {
    id: 'delivering',
    label: 'Đơn đang đi giao',
    status: ORDER_STATUS.DANG_GIAO,
    icon: Truck,
  },
];

const FAIL_DELIVERY_REASONS = [
  'Khách hàng từ chối nhận hàng',
  'Không liên lạc được với khách hàng sau nhiều lần gọi',
  'Khách hẹn giao lại / thay đổi ý định mua hàng',
  'Địa chỉ giao hàng không chính xác hoặc không có người nhận',
];

const MAX_PROOF_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

const getOrderItems = (order) => {
  if (Array.isArray(order?.chitietdonhang)) return order.chitietdonhang;
  if (Array.isArray(order?.ChiTietDonHang)) return order.ChiTietDonHang;
  return [];
};

const getCodAmount = (order) => {
  if (order?.SoTienThuHoCOD !== undefined && order?.SoTienThuHoCOD !== null) {
    return Number(order.SoTienThuHoCOD);
  }
  const method = String(order?.PhuongThucThanhToan || 'COD').toUpperCase();
  const isOnline =
    method.includes('VNPAY') || method.includes('VN PAY') || method.includes('ZALO');
  return isOnline ? 0 : Number(order?.TongTien || 0);
};

const ShipperDeliveriesPage = () => {
  const [deliveries, setDeliveries] = useState([]);
  const [summary, setSummary] = useState({
    waitingCount: 0,
    deliveringCount: 0,
    deliveredCount: 0,
    failedCount: 0,
    totalCodToCollect: 0,
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('waiting');
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 4;

  const [acceptingId, setAcceptingId] = useState(null);
  const [copiedKey, setCopiedKey] = useState(null);

  // Modal: Xác nhận giao hàng thành công (kèm upload AnhBangChungGiao)
  const [completeTarget, setCompleteTarget] = useState(null);
  const [proofFile, setProofFile] = useState(null);
  const [proofPreview, setProofPreview] = useState('');
  const [completing, setCompleting] = useState(false);
  const proofInputRef = useRef(null);

  // Modal: Giao thất bại / Hoàn hàng
  const [failTarget, setFailTarget] = useState(null);
  const [failPreset, setFailPreset] = useState(FAIL_DELIVERY_REASONS[0]);
  const [failCustomReason, setFailCustomReason] = useState('');
  const [failing, setFailing] = useState(false);

  const isFetchingRef = useRef(false);
  const latestRequestIdRef = useRef(0);

  const fetchDeliveries = useCallback(async ({ silent = false, force = false } = {}) => {
    if (silent && !force && isFetchingRef.current) return;

    const requestId = ++latestRequestIdRef.current;
    isFetchingRef.current = true;
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const res = await api.get('/shipper/deliveries');
      if (requestId !== latestRequestIdRef.current) return;

      const list = Array.isArray(res.data?.data) ? res.data.data : [];
      setDeliveries(list);
      if (res.data?.summary) {
        setSummary(res.data.summary);
      }
    } catch (err) {
      if (requestId !== latestRequestIdRef.current) return;
      const msg =
        err.response?.data?.message ||
        'Không thể tải danh sách đơn giao hàng. Vui lòng thử lại.';
      setError(msg);
      if (silent) {
        toast.error(msg, { id: 'shipper-fetch-err' });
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
    fetchDeliveries({ force: true });
  }, [fetchDeliveries]);

  // Đồng bộ tự động khi Kho chuyển đơn hoặc quay lại tab
  useEffect(() => {
    const handleSyncTrigger = () => {
      fetchDeliveries({ silent: true, force: true });
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        fetchDeliveries({ silent: true, force: true });
      }
    };
    const unsubscribe = subscribeOrderStatusChanges(() => {
      fetchDeliveries({ silent: true, force: true });
    });
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchDeliveries({ silent: true });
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
  }, [fetchDeliveries]);

  useEffect(() => {
    return () => {
      if (proofPreview && proofPreview.startsWith('blob:')) {
        URL.revokeObjectURL(proofPreview);
      }
    };
  }, [proofPreview]);

  const waitingOrders = useMemo(
    () =>
      deliveries.filter(
        (d) => normalizeOrderStatus(d.TrangThaiDonHang) === ORDER_STATUS.CHO_GIAO_HANG
      ),
    [deliveries]
  );

  const deliveringOrders = useMemo(
    () =>
      deliveries.filter(
        (d) => normalizeOrderStatus(d.TrangThaiDonHang) === ORDER_STATUS.DANG_GIAO
      ),
    [deliveries]
  );

  const liveTotalCodToCollect = useMemo(
    () => deliveringOrders.reduce((sum, d) => sum + getCodAmount(d), 0),
    [deliveringOrders]
  );

  const tabOrdersMap = {
    waiting: waitingOrders,
    delivering: deliveringOrders,
  };

  const tabOrders = tabOrdersMap[activeTab] || waitingOrders;

  const filteredOrders = useMemo(() => {
    const keyword = searchTerm.trim().toLowerCase();
    if (!keyword) return tabOrders;

    return tabOrders.filter((order) => {
      const code = (
        order.CodeDonHang || formatOrderCode(order.MaDonHang, order.NgayMuaHang)
      ).toLowerCase();
      const idStr = String(order.MaDonHang || '').toLowerCase();
      const name = String(order.TenNguoiNhan || '').toLowerCase();
      const phone = String(order.SoDienThoai || '').toLowerCase();
      const addr = String(order.DiaChiGiaoHang || '').toLowerCase();

      if (
        code.includes(keyword) ||
        idStr.includes(keyword) ||
        name.includes(keyword) ||
        phone.includes(keyword) ||
        addr.includes(keyword)
      ) {
        return true;
      }

      return getOrderItems(order).some((it) => {
        const pName = String(it.TenSanPham || '').toLowerCase();
        const sku = String(it.MaSKU || '').toLowerCase();
        return pName.includes(keyword) || sku.includes(keyword);
      });
    });
  }, [tabOrders, searchTerm]);

  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, searchTerm]);

  const totalPages = Math.ceil(filteredOrders.length / ITEMS_PER_PAGE) || 1;
  const paginatedOrders = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredOrders.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredOrders, currentPage]);

  const handleCopyText = async (text, key) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(String(text));
      setCopiedKey(key);
      toast.success(`Đã sao chép: ${text}`, { id: `copy-${key}`, duration: 1600 });
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1600);
    } catch {
      toast.error('Không thể sao chép vào bộ nhớ tạm');
    }
  };

  // ── 1. Shipper bấm "Nhận đơn đi giao" (ChoGiaoHang -> DangGiao) ──
  const handleAcceptOrder = async (order) => {
    const orderId = order.MaDonHang;
    if (acceptingId === orderId) return;

    const orderCode =
      order.CodeDonHang || formatOrderCode(order.MaDonHang, order.NgayMuaHang);

    setAcceptingId(orderId);
    try {
      const res = await api.put(`/shipper/deliveries/${orderId}/accept`);
      const updated = res.data?.data;

      setDeliveries((prev) =>
        prev.map((o) =>
          o.MaDonHang === orderId
            ? { ...(updated || o), TrangThaiDonHang: ORDER_STATUS.DANG_GIAO }
            : o
        )
      );
      notifyOrderStatusChanged({
        orderId,
        status: ORDER_STATUS.DANG_GIAO,
        source: 'shipper',
      });
      toast.success(`Đã nhận đơn ${orderCode} đi giao!`, {
        id: `accept-${orderId}`,
      });
      setActiveTab('delivering');
      fetchDeliveries({ silent: true, force: true });
    } catch (err) {
      toast.error(
        err.response?.data?.message || `Không thể nhận giao đơn ${orderCode}`,
        { id: `accept-err-${orderId}` }
      );
      fetchDeliveries({ silent: true, force: true });
    } finally {
      setAcceptingId(null);
    }
  };

  // ── 2. Modal Xác nhận đã giao hàng thành công (kèm ảnh AnhBangChungGiao) ──
  const openCompleteModal = (order) => {
    if (proofPreview && proofPreview.startsWith('blob:')) {
      URL.revokeObjectURL(proofPreview);
    }
    setProofFile(null);
    setProofPreview('');
    if (proofInputRef.current) proofInputRef.current.value = '';
    setCompleteTarget(order);
  };

  const closeCompleteModal = () => {
    if (completing) return;
    if (proofPreview && proofPreview.startsWith('blob:')) {
      URL.revokeObjectURL(proofPreview);
    }
    setProofFile(null);
    setProofPreview('');
    setCompleteTarget(null);
  };

  const handleSelectProofFile = (file) => {
    if (!file) return;
    if (!file.type || !file.type.startsWith('image/')) {
      toast.error('Vui lòng chọn file hình ảnh hợp lệ (JPG, PNG, WEBP).');
      return;
    }
    if (file.size > MAX_PROOF_SIZE_BYTES) {
      toast.error('Ảnh bằng chứng vượt quá dung lượng tối đa 10MB.');
      return;
    }
    if (proofPreview && proofPreview.startsWith('blob:')) {
      URL.revokeObjectURL(proofPreview);
    }
    setProofFile(file);
    setProofPreview(URL.createObjectURL(file));
    if (proofInputRef.current) proofInputRef.current.value = '';
  };

  const handleClearProofFile = () => {
    if (proofPreview && proofPreview.startsWith('blob:')) {
      URL.revokeObjectURL(proofPreview);
    }
    setProofFile(null);
    setProofPreview('');
    if (proofInputRef.current) proofInputRef.current.value = '';
  };

  const handleConfirmComplete = async (e) => {
    e.preventDefault();
    if (!completeTarget || completing) return;

    const orderId = completeTarget.MaDonHang;
    const orderCode =
      completeTarget.CodeDonHang ||
      formatOrderCode(completeTarget.MaDonHang, completeTarget.NgayMuaHang);

    setCompleting(true);
    try {
      let res;
      if (proofFile) {
        const formData = new FormData();
        formData.append('AnhBangChungGiao', proofFile);
        res = await api.put(`/shipper/deliveries/${orderId}/complete`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
          timeout: 30000,
        });
      } else {
        res = await api.put(`/shipper/deliveries/${orderId}/complete`, {});
      }

      setDeliveries((prev) => prev.filter((o) => o.MaDonHang !== orderId));
      notifyOrderStatusChanged({
        orderId,
        status: ORDER_STATUS.DA_GIAO,
        source: 'shipper',
      });
      toast.success(
        res.data?.message || `Đã xác nhận giao thành công đơn ${orderCode}!`,
        { id: `complete-${orderId}` }
      );
      closeCompleteModal();
      fetchDeliveries({ silent: true, force: true });
    } catch (err) {
      toast.error(
        err.response?.data?.message ||
          `Không thể xác nhận giao thành công đơn ${orderCode}`
      );
    } finally {
      setCompleting(false);
    }
  };

  // ── 3. Modal Giao thất bại / Hoàn hàng ──
  const openFailModal = (order) => {
    setFailPreset(FAIL_DELIVERY_REASONS[0]);
    setFailCustomReason('');
    setFailTarget(order);
  };

  const closeFailModal = () => {
    if (failing) return;
    setFailTarget(null);
  };

  const handleConfirmFail = async (e) => {
    e.preventDefault();
    if (!failTarget || failing) return;

    const finalReason = failCustomReason.trim()
      ? `${failPreset} — ${failCustomReason.trim()}`
      : failPreset;

    if (!finalReason || finalReason.trim().length < 5) {
      toast.error('Vui lòng nhập lý do giao thất bại (tối thiểu 5 ký tự)');
      return;
    }

    const orderId = failTarget.MaDonHang;
    const orderCode =
      failTarget.CodeDonHang ||
      formatOrderCode(failTarget.MaDonHang, failTarget.NgayMuaHang);

    setFailing(true);
    try {
      const res = await api.put(`/shipper/deliveries/${orderId}/fail`, {
        lyDo: finalReason,
      });

      setDeliveries((prev) => prev.filter((o) => o.MaDonHang !== orderId));
      notifyOrderStatusChanged({
        orderId,
        status: ORDER_STATUS.GIAO_THAT_BAI,
        source: 'shipper',
      });
      toast.success(
        res.data?.message || `Đã báo giao thất bại & hoàn hàng đơn ${orderCode}`
      );
      setFailTarget(null);
      fetchDeliveries({ silent: true, force: true });
    } catch (err) {
      toast.error(
        err.response?.data?.message ||
          `Không thể cập nhật trạng thái giao thất bại cho đơn ${orderCode}`
      );
    } finally {
      setFailing(false);
    }
  };

  return (
    <div className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
      {/* ── Page Header ── */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 flex items-center gap-2.5">
            <Truck className="w-6 h-6 text-amber-600 shrink-0" />
            <span>Quản lý Giao hàng &amp; Thu hộ COD</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Tiếp nhận kiện hàng từ Kho, theo dõi số tiền thu hộ COD và xác nhận giao hàng kèm ảnh bằng chứng.
          </p>
        </div>

        <button
          type="button"
          onClick={() => fetchDeliveries({ silent: true, force: true })}
          disabled={loading || refreshing}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-300 text-slate-700 text-xs font-semibold transition-all shadow-2xs disabled:opacity-60 cursor-pointer shrink-0 self-start sm:self-auto"
        >
          <RefreshCw
            className={`w-4 h-4 text-amber-600 ${
              loading || refreshing ? 'animate-spin' : ''
            }`}
          />
          <span>Làm mới</span>
        </button>
      </div>

      {/* ── KPI Summary Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => setActiveTab('waiting')}
          className={`text-left bg-white rounded-2xl p-4 sm:p-5 border transition-all flex items-center justify-between cursor-pointer ${
            activeTab === 'waiting'
              ? 'border-amber-400 ring-2 ring-amber-500/15 shadow-md'
              : 'border-slate-200 hover:border-slate-300 shadow-sm'
          }`}
        >
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Đơn chờ nhận giao
            </p>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-extrabold text-amber-600">
                {waitingOrders.length}
              </span>
              <span className="text-xs font-medium text-slate-500">đơn hàng</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Kho đã đóng gói xong, chờ Shipper tiếp nhận
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600 shrink-0">
            <Clock className="w-6 h-6" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('delivering')}
          className={`text-left bg-white rounded-2xl p-4 sm:p-5 border transition-all flex items-center justify-between cursor-pointer ${
            activeTab === 'delivering'
              ? 'border-blue-400 ring-2 ring-blue-500/15 shadow-md'
              : 'border-slate-200 hover:border-slate-300 shadow-sm'
          }`}
        >
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Đơn đang đi giao
            </p>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-extrabold text-blue-600">
                {deliveringOrders.length}
              </span>
              <span className="text-xs font-medium text-slate-500">đơn hàng</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Đã giao thành công:{' '}
              <strong className="text-emerald-700">{summary.deliveredCount || 0}</strong> đơn
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
            <Truck className="w-6 h-6" />
          </div>
        </button>

        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Tổng tiền cần thu hộ COD
            </p>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-extrabold text-emerald-600">
                {formatVND(liveTotalCodToCollect)}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Chỉ tính các đơn COD đang đi giao (Online = 0 ₫)
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shrink-0">
            <Banknote className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* ── Tabs + Search Bar ── */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="grid grid-cols-2 border-b border-slate-200">
          {TABS.map((tab) => {
            const TabIcon = tab.icon;
            const isActive = activeTab === tab.id;
            const count = (tabOrdersMap[tab.id] || []).length;
            const activeColors =
              tab.id === 'waiting'
                ? {
                    tab: 'border-amber-600 text-amber-700 bg-amber-50/70',
                    badge: 'bg-amber-600 text-white',
                  }
                : {
                    tab: 'border-blue-600 text-blue-700 bg-blue-50/70',
                    badge: 'bg-blue-600 text-white',
                  };

            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center justify-center gap-2 px-3 py-4 text-xs sm:text-sm font-semibold transition-all border-b-2 cursor-pointer ${
                  isActive
                    ? activeColors.tab
                    : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-50'
                }`}
              >
                <TabIcon className="w-4 h-4 shrink-0" />
                <span className="truncate">{tab.label}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-xs font-bold shrink-0 ${
                    isActive ? activeColors.badge : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="p-3.5 sm:p-4 bg-slate-50/60 flex flex-col sm:flex-row sm:items-center justify-end gap-3">
          <div className="relative w-full sm:w-96">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm mã đơn, tên khách, SĐT, địa chỉ, sản phẩm..."
              className="w-full pl-9 pr-9 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 transition-all"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                aria-label="Xóa từ khóa tìm kiếm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── Orders Content ── */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((idx) => (
            <div
              key={idx}
              className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm animate-pulse space-y-4"
            >
              <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                <div className="h-5 w-44 bg-slate-200 rounded-lg" />
                <div className="h-6 w-32 bg-slate-200 rounded-full" />
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-5 h-40 bg-slate-100 rounded-xl" />
                <div className="lg:col-span-7 h-40 bg-slate-100 rounded-xl" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="bg-white border border-rose-200 rounded-2xl p-10 text-center space-y-3 shadow-sm">
          <AlertCircle className="w-11 h-11 text-rose-500 mx-auto" />
          <h3 className="text-base font-bold text-slate-800">
            Không tải được danh sách giao hàng
          </h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto">{error}</p>
          <button
            type="button"
            onClick={() => fetchDeliveries({ force: true })}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Thử lại
          </button>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-3 shadow-sm">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
            {activeTab === 'waiting' ? (
              <Clock className="w-7 h-7" />
            ) : (
              <Truck className="w-7 h-7" />
            )}
          </div>
          <h3 className="text-base font-bold text-slate-800">
            {searchTerm
              ? 'Không tìm thấy đơn giao hàng phù hợp'
              : activeTab === 'waiting'
              ? 'Hiện chưa có đơn nào chờ nhận giao'
              : 'Bạn chưa có đơn hàng nào đang đi giao'}
          </h3>
          <p className="text-sm text-slate-500 max-w-lg mx-auto">
            {searchTerm
              ? `Không có đơn nào khớp với từ khóa "${searchTerm}".`
              : activeTab === 'waiting'
              ? 'Khi Nhân viên Kho đóng gói xong và bấm "Sẵn sàng giao / Chuyển Shipper", đơn hàng sẽ xuất hiện tại đây.'
              : 'Chuyển sang tab "Đơn chờ nhận giao" để bấm "Nhận đơn đi giao" các kiện hàng mới.'}
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {paginatedOrders.map((order) => {
            const items = getOrderItems(order);
            const orderCode =
              order.CodeDonHang || formatOrderCode(order.MaDonHang, order.NgayMuaHang);
            const codAmount = getCodAmount(order);
            const isCOD = codAmount > 0 && !order.DaThanhToanOnline;
            const totalUnits = items.reduce((sum, it) => sum + Number(it.SoLuong || 0), 0);
            const isWaitingTab =
              normalizeOrderStatus(order.TrangThaiDonHang) === ORDER_STATUS.CHO_GIAO_HANG;
            const isAccepting = acceptingId === order.MaDonHang;

            return (
              <article
                key={order.MaDonHang}
                className="bg-white border border-slate-200 rounded-2xl shadow-sm hover:shadow-md transition-shadow overflow-hidden"
              >
                {/* Card Header */}
                <div className="px-5 py-4 bg-slate-50/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-sm sm:text-base font-extrabold text-amber-700 tracking-wide">
                        {orderCode}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyText(orderCode, `code-${order.MaDonHang}`)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-amber-600 hover:bg-amber-50 transition-colors cursor-pointer"
                        title="Sao chép mã đơn hàng"
                      >
                        {copiedKey === `code-${order.MaDonHang}` ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>

                    <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      {formatDateTime(order.NgayMuaHang)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold">
                      <Smartphone className="w-3.5 h-3.5 text-slate-500" />
                      {totalUnits} máy
                    </span>

                    {isCOD ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-xs font-extrabold">
                        <Banknote className="w-3.5 h-3.5 text-amber-600" />
                        Thu hộ COD: {formatVND(codAmount)}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-extrabold">
                        <CreditCard className="w-3.5 h-3.5 text-emerald-600" />
                        Thu hộ COD: 0 ₫ ({order.PhuongThucThanhToan || 'Đã thanh toán'})
                      </span>
                    )}

                    {isWaitingTab ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                        Chờ nhận giao
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                        <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                        Đang đi giao
                      </span>
                    )}
                  </div>
                </div>

                {/* Card Body */}
                <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {/* Left 5 cols: Thông tin khách hàng & Thu hộ COD */}
                  <div className="lg:col-span-5 space-y-3">
                    <div className="bg-slate-50/70 border border-slate-200/90 rounded-xl p-4 space-y-3">
                      <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                        <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5 text-amber-600" />
                          Thông tin khách nhận hàng
                        </h3>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText(
                              `${order.TenNguoiNhan || ''} - ${order.SoDienThoai || ''} - ${order.DiaChiGiaoHang || ''}`,
                              `addr-${order.MaDonHang}`
                            )
                          }
                          className="text-[11px] font-semibold text-amber-600 hover:text-amber-700 flex items-center gap-1 cursor-pointer"
                        >
                          {copiedKey === `addr-${order.MaDonHang}` ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span className="text-emerald-600">Đã chép</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Sao chép</span>
                            </>
                          )}
                        </button>
                      </div>

                      <div className="space-y-2.5 text-xs sm:text-sm">
                        <div className="flex items-start gap-2.5">
                          <User className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                          <div>
                            <p className="text-[11px] font-medium text-slate-400 uppercase tracking-wide">
                              Tên khách hàng
                            </p>
                            <p className="font-bold text-slate-900">
                              {order.TenNguoiNhan || 'Khách hàng'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-start gap-2.5">
                          <Phone className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                          <div>
                            <p className="text-[11px] font-medium text-slate-400 uppercase tracking-wide">
                              Số điện thoại
                            </p>
                            {order.SoDienThoai ? (
                              <a
                                href={`tel:${order.SoDienThoai}`}
                                className="font-bold font-mono text-blue-600 hover:underline"
                              >
                                {order.SoDienThoai}
                              </a>
                            ) : (
                              <p className="font-medium text-slate-500">Chưa cập nhật</p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-start gap-2.5">
                          <MapPin className="w-4 h-4 text-rose-500 mt-0.5 shrink-0" />
                          <div>
                            <p className="text-[11px] font-medium text-slate-400 uppercase tracking-wide">
                              Địa chỉ giao hàng
                            </p>
                            <p className="font-medium text-slate-700 leading-relaxed break-words">
                              {order.DiaChiGiaoHang || 'Chưa có địa chỉ giao hàng'}
                            </p>
                          </div>
                        </div>

                        {order.GhiChu && (
                          <div className="mt-2 p-2.5 rounded-lg border bg-amber-50 border-amber-200 text-amber-900 text-xs flex items-start gap-2">
                            <FileText className="w-3.5 h-3.5 mt-0.5 shrink-0 text-amber-600" />
                            <div>
                              <span className="font-bold">Ghi chú: </span>
                              <span>{order.GhiChu}</span>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* COD Box nổi bật */}
                    <div
                      className={`rounded-xl p-3.5 border flex items-center justify-between gap-3 ${
                        isCOD
                          ? 'bg-amber-50/90 border-amber-200 text-amber-950'
                          : 'bg-emerald-50/90 border-emerald-200 text-emerald-950'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                            isCOD
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {isCOD ? (
                            <Banknote className="w-5 h-5" />
                          ) : (
                            <CreditCard className="w-5 h-5" />
                          )}
                        </div>
                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-wider opacity-80">
                            Số tiền cần thu hộ (COD)
                          </p>
                          <p className="text-xs font-medium opacity-85">
                            {isCOD
                              ? 'Thanh toán tiền mặt khi giao'
                              : `Đã thanh toán trước qua ${order.PhuongThucThanhToan}`}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`text-base sm:text-lg font-extrabold shrink-0 ${
                          isCOD ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        {isCOD ? formatVND(codAmount) : '0 ₫'}
                      </span>
                    </div>
                  </div>

                  {/* Right 7 cols: Danh sách máy trong kiện hàng */}
                  <div className="lg:col-span-7 flex flex-col">
                    <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5 mb-3">
                      <Barcode className="w-4 h-4 text-amber-600" />
                      Danh sách máy trong đơn ({items.length} dòng · {totalUnits} máy)
                    </h3>

                    {items.length === 0 ? (
                      <div className="flex-1 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-6 text-center text-xs text-slate-400">
                        Không có dữ liệu chi tiết sản phẩm.
                      </div>
                    ) : (
                      <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
                        {items.map((item, idx) => (
                          <div
                            key={item.MaChiTietDonHang || `${item.MaSanPham}-${idx}`}
                            className="p-3.5 flex items-center justify-between gap-3 bg-white hover:bg-slate-50/60 transition-colors"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-14 h-14 rounded-xl bg-slate-50 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center p-1">
                                {item.Anh ? (
                                  <img
                                    src={item.Anh}
                                    alt={item.TenSanPham || 'Sản phẩm'}
                                    className="w-full h-full object-contain"
                                    onError={(e) => {
                                      e.currentTarget.style.display = 'none';
                                    }}
                                  />
                                ) : (
                                  <Smartphone className="w-6 h-6 text-slate-300" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <h4 className="text-sm font-bold text-slate-900 line-clamp-1">
                                  {item.TenSanPham || 'Thiết bị di động'}
                                </h4>
                                <div className="flex flex-wrap items-center gap-1.5 mt-1 text-xs">
                                  {item.MaSKU && (
                                    <span className="font-mono font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                                      SKU: {item.MaSKU}
                                    </span>
                                  )}
                                  <span className="px-2 py-0.5 rounded-full bg-purple-50 text-purple-800 border border-purple-200 font-semibold">
                                    Màu: {item.MauSac || 'Mặc định'}
                                  </span>
                                  <span className="px-2 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200 font-semibold">
                                    Dung lượng: {item.DungLuong || 'Tiêu chuẩn'}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 text-xs font-extrabold">
                                SL: &times;{item.SoLuong}
                              </span>
                              <p className="text-xs font-bold text-slate-700 mt-1">
                                {formatVND(item.TongGia)}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Card Footer: Action Buttons */}
                <div className="px-5 py-3.5 bg-slate-50/70 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs text-slate-500">
                    {isWaitingTab ? (
                      <span>
                        Kiểm tra địa chỉ và kiện hàng trước khi bấm{' '}
                        <strong className="text-slate-700">&quot;Nhận đơn đi giao&quot;</strong>.
                      </span>
                    ) : (
                      <span className="text-blue-700 font-medium">
                        {isCOD
                          ? `Thu đủ ${formatVND(codAmount)} tiền mặt trước khi xác nhận giao thành công.`
                          : 'Đơn đã thanh toán Online — giao hàng và chụp ảnh bằng chứng cho khách.'}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2.5">
                    {isWaitingTab ? (
                      <button
                        type="button"
                        onClick={() => handleAcceptOrder(order)}
                        disabled={isAccepting}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 active:scale-[0.99] text-white text-sm font-bold shadow-sm shadow-amber-600/20 transition-all disabled:opacity-60 cursor-pointer"
                      >
                        {isAccepting ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Đang nhận đơn...</span>
                          </>
                        ) : (
                          <>
                            <Truck className="w-4 h-4" />
                            <span>Nhận đơn đi giao</span>
                          </>
                        )}
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => openFailModal(order)}
                          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 hover:border-rose-300 text-sm font-bold transition-all cursor-pointer"
                        >
                          <XCircle className="w-4 h-4" />
                          <span>Giao thất bại / Hoàn hàng</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openCompleteModal(order)}
                          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white text-sm font-bold shadow-sm shadow-emerald-600/20 transition-all cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Xác nhận đã giao hàng thành công</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}

          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={filteredOrders.length}
            itemsPerPage={ITEMS_PER_PAGE}
            onPageChange={setCurrentPage}
            className="rounded-2xl border border-slate-200 shadow-sm"
          />
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          MODAL 1: XÁC NHẬN ĐÃ GIAO HÀNG THÀNH CÔNG (Upload AnhBangChungGiao)
         ════════════════════════════════════════════════════════════════════════ */}
      {completeTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs"
          onClick={closeCompleteModal}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-emerald-50/70">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <PackageCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    Xác nhận đã giao hàng thành công
                  </h3>
                  <p className="text-xs text-slate-600 font-mono">
                    {completeTarget.CodeDonHang ||
                      formatOrderCode(completeTarget.MaDonHang, completeTarget.NgayMuaHang)}{' '}
                    · {completeTarget.TenNguoiNhan}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeCompleteModal}
                disabled={completing}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-white transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmComplete} className="p-6 space-y-5">
              {/* COD Reminder */}
              {(() => {
                const cod = getCodAmount(completeTarget);
                const needCollect = cod > 0 && !completeTarget.DaThanhToanOnline;
                return (
                  <div
                    className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
                      needCollect
                        ? 'bg-amber-50 border-amber-200 text-amber-950'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    }`}
                  >
                    <span className="font-semibold">
                      {needCollect
                        ? 'Số tiền COD cần đã thu đủ từ khách:'
                        : `Đơn đã thanh toán trước (${completeTarget.PhuongThucThanhToan || 'Online'}):`}
                    </span>
                    <strong className="text-sm font-extrabold">
                      {needCollect ? formatVND(cod) : '0 ₫'}
                    </strong>
                  </div>
                );
              })()}

              {/* Upload Proof Image (AnhBangChungGiao) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4 text-emerald-600" />
                    Ảnh bằng chứng giao hàng (tùy chọn)
                  </label>
                  <span className="text-[11px] text-slate-400 font-medium">
                    JPG, PNG, WEBP · Tối đa 10MB
                  </span>
                </div>

                {!proofPreview ? (
                  <div
                    onClick={() => !completing && proofInputRef.current?.click()}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (!completing && e.dataTransfer.files?.[0]) {
                        handleSelectProofFile(e.dataTransfer.files[0]);
                      }
                    }}
                    className="border-2 border-dashed border-emerald-300 hover:border-emerald-500 bg-emerald-50/30 hover:bg-emerald-50/60 rounded-2xl p-6 text-center cursor-pointer transition-all"
                  >
                    <Upload className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
                    <p className="text-sm font-bold text-slate-800">
                      Tải lên ảnh bàn giao kiện hàng cho khách
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Bấm để chọn ảnh hoặc kéo thả ảnh chụp tại địa điểm giao hàng
                    </p>
                  </div>
                ) : (
                  <div className="relative rounded-2xl border border-emerald-200 bg-slate-50 p-3 flex items-center gap-3">
                    <img
                      src={proofPreview}
                      alt="Ảnh bằng chứng giao hàng"
                      className="w-20 h-20 rounded-xl object-cover border border-slate-200 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-800 truncate">
                        {proofFile?.name || 'AnhBangChungGiao'}
                      </p>
                      <p className="text-[11px] text-emerald-700 mt-0.5 font-medium">
                        {proofFile?.size
                          ? `${(proofFile.size / (1024 * 1024)).toFixed(2)} MB`
                          : 'Đã chọn'}{' '}
                        · Sẵn sàng tải lên
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => !completing && proofInputRef.current?.click()}
                        disabled={completing}
                        className="px-2.5 py-1 rounded-lg text-xs font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                      >
                        Đổi ảnh
                      </button>
                      <button
                        type="button"
                        onClick={handleClearProofFile}
                        disabled={completing}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="Xóa ảnh"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                <input
                  ref={proofInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    if (e.target.files?.[0]) {
                      handleSelectProofFile(e.target.files[0]);
                    }
                  }}
                  className="hidden"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={closeCompleteModal}
                  disabled={completing}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={completing}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-sm shadow-emerald-600/20 transition-all disabled:opacity-60 cursor-pointer"
                >
                  {completing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang xác nhận...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Xác nhận giao thành công</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          MODAL 2: BÁO GIAO THẤT BẠI / HOÀN HÀNG
         ════════════════════════════════════════════════════════════════════════ */}
      {failTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs"
          onClick={closeFailModal}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-rose-50/70">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                  <XCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    Báo giao thất bại / Hoàn hàng
                  </h3>
                  <p className="text-xs text-slate-600 font-mono">
                    {failTarget.CodeDonHang ||
                      formatOrderCode(failTarget.MaDonHang, failTarget.NgayMuaHang)}{' '}
                    · {failTarget.TenNguoiNhan}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeFailModal}
                disabled={failing}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-white transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmFail} className="p-6 space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="fail-reason-select"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-700"
                >
                  Lý do giao thất bại <span className="text-rose-500">*</span>
                </label>
                <select
                  id="fail-reason-select"
                  value={failPreset}
                  onChange={(e) => setFailPreset(e.target.value)}
                  disabled={failing}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-400"
                >
                  {FAIL_DELIVERY_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="fail-reason-note"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-700"
                >
                  Ghi chú thêm (tùy chọn)
                </label>
                <textarea
                  id="fail-reason-note"
                  rows={3}
                  value={failCustomReason}
                  onChange={(e) => setFailCustomReason(e.target.value.slice(0, 300))}
                  disabled={failing}
                  placeholder="Ví dụ: Đã gọi 3 cuộc lúc 14h30 nhưng khách báo hủy không nhận..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:bg-white focus:border-rose-400 resize-none"
                />
              </div>

              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs">
                Sau khi xác nhận, đơn hàng sẽ chuyển sang trạng thái{' '}
                <strong>Giao thất bại / Hoàn hàng</strong>, tồn kho sản phẩm được hoàn lại cho Kho và thông báo cho Admin xử lý.
              </div>

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={closeFailModal}
                  disabled={failing}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                >
                  Quay lại
                </button>
                <button
                  type="submit"
                  disabled={failing}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold shadow-sm shadow-rose-600/20 transition-all disabled:opacity-60 cursor-pointer"
                >
                  {failing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang xử lý...</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-4 h-4" />
                      <span>Xác nhận giao thất bại</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ShipperDeliveriesPage;
