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
  Banknote,
  CreditCard,
  CheckCircle2,
  XCircle,
  Upload,
  Camera,
  Image as ImageIcon,
  Copy,
  Check,
  AlertCircle,
  X,
  Loader2,
  Trash2,
  Navigation,
  ShieldCheck,
  History,
  ZoomIn,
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
    shortLabel: 'Chờ nhận',
    status: ORDER_STATUS.CHO_GIAO_HANG,
    statuses: [ORDER_STATUS.CHO_GIAO_HANG],
    icon: Clock,
  },
  {
    id: 'delivering',
    label: 'Đơn đang đi giao',
    shortLabel: 'Đang giao',
    status: ORDER_STATUS.DANG_GIAO,
    statuses: [ORDER_STATUS.DANG_GIAO],
    icon: Truck,
  },
  {
    id: 'history',
    label: 'Lịch sử đã giao',
    shortLabel: 'Lịch sử',
    status: ORDER_STATUS.DA_GIAO,
    statuses: [ORDER_STATUS.DA_GIAO, ORDER_STATUS.GIAO_THAT_BAI],
    icon: History,
  },
];

const TAB_STATUS_SETS = Object.fromEntries(
  TABS.map((tab) => [tab.id, new Set(tab.statuses)])
);

const FAIL_DELIVERY_REASONS = [
  'Khách hàng từ chối nhận hàng',
  'Không liên lạc được với khách hàng sau nhiều lần gọi',
  'Khách hẹn giao lại / thay đổi ý định mua hàng',
  'Địa chỉ giao hàng không chính xác hoặc không có người nhận',
];

const MAX_PROOF_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

const foldSearchText = (value) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .trim();

const STATUS_FOLDED_MAP = {
  chogiaohang: ORDER_STATUS.CHO_GIAO_HANG,
  'cho giao hang': ORDER_STATUS.CHO_GIAO_HANG,
  'cho shipper nhan': ORDER_STATUS.CHO_GIAO_HANG,
  'cho shipper': ORDER_STATUS.CHO_GIAO_HANG,
  'cho nhan giao': ORDER_STATUS.CHO_GIAO_HANG,
  danggiao: ORDER_STATUS.DANG_GIAO,
  'dang giao': ORDER_STATUS.DANG_GIAO,
  'dang giao hang': ORDER_STATUS.DANG_GIAO,
  'dang di giao': ORDER_STATUS.DANG_GIAO,
  dagiao: ORDER_STATUS.DA_GIAO,
  'da giao': ORDER_STATUS.DA_GIAO,
  'da giao hang': ORDER_STATUS.DA_GIAO,
  'da giao thanh cong': ORDER_STATUS.DA_GIAO,
  'da hoan thanh': ORDER_STATUS.DA_GIAO,
  hoantat: ORDER_STATUS.DA_GIAO,
  'hoan tat': ORDER_STATUS.DA_GIAO,
  giaothatbai: ORDER_STATUS.GIAO_THAT_BAI,
  'giao that bai': ORDER_STATUS.GIAO_THAT_BAI,
  'hoan hang': ORDER_STATUS.GIAO_THAT_BAI,
  'giao that bai / hoan hang': ORDER_STATUS.GIAO_THAT_BAI,
};

const getNormalizedOrderStatus = (order) => {
  const raw =
    [order?.TrangThai, order?.TrangThaiDonHang, order?.trangThai, order?.trangThaiDonHang].find(
      (value) => value !== undefined && value !== null && String(value).trim() !== ''
    ) || '';
  const normalized = normalizeOrderStatus(raw);
  if (Object.values(ORDER_STATUS).includes(normalized)) {
    return normalized;
  }
  const folded = foldSearchText(normalized || raw);
  return STATUS_FOLDED_MAP[folded] || normalized || '';
};

const normalizeShipperOrder = (order) => {
  const normalizedStatus = getNormalizedOrderStatus(order);
  return {
    ...order,
    TrangThai: normalizedStatus || order?.TrangThai || order?.TrangThaiDonHang || '',
    TrangThaiDonHang:
      normalizedStatus || order?.TrangThaiDonHang || order?.TrangThai || '',
    normalizedStatus,
  };
};

const getOrderDisplayCode = (order) =>
  order?.CodeDonHang ||
  order?.MaDonHienThi ||
  formatOrderCode(order?.MaDonHang, order?.NgayMuaHang);

const getOrderAddress = (order) =>
  order?.DiaChiGiaoHang || order?.DiaChiGiao || '';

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
  const [sessionHistory, setSessionHistory] = useState([]);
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
  const [isDraggingProof, setIsDraggingProof] = useState(false);
  const [completing, setCompleting] = useState(false);
  const proofInputRef = useRef(null);
  const cameraInputRef = useRef(null);

  // Modal: Giao thất bại / Hoàn hàng
  const [failTarget, setFailTarget] = useState(null);
  const [failPreset, setFailPreset] = useState(FAIL_DELIVERY_REASONS[0]);
  const [failCustomReason, setFailCustomReason] = useState('');
  const [failing, setFailing] = useState(false);

  // Lightbox xem ảnh bằng chứng giao hàng
  const [lightboxImage, setLightboxImage] = useState(null);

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
      const serverIds = new Set(
        list
          .filter((item) => item?.MaDonHang !== undefined && item?.MaDonHang !== null)
          .map((item) => String(item.MaDonHang))
      );
      setDeliveries(list);
      setSessionHistory((prev) =>
        prev.filter((item) => !serverIds.has(String(item?.MaDonHang)))
      );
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

  // Hỗ trợ phím Escape và khóa cuộn nền khi mở modal / xem ảnh
  useEffect(() => {
    if (!completeTarget && !failTarget && !lightboxImage) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (lightboxImage) {
        setLightboxImage(null);
      } else if (completeTarget && !completing) {
        if (proofPreview && proofPreview.startsWith('blob:')) {
          URL.revokeObjectURL(proofPreview);
        }
        setProofFile(null);
        setProofPreview('');
        setIsDraggingProof(false);
        setCompleteTarget(null);
      } else if (failTarget && !failing) {
        setFailTarget(null);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [completeTarget, completing, failTarget, failing, lightboxImage, proofPreview]);

  const normalizedOrders = useMemo(() => {
    const byId = new Map();
    const serverOrderKeys = new Set();

    deliveries.forEach((order, index) => {
      if (!order) return;
      const key =
        order.MaDonHang !== undefined && order.MaDonHang !== null
          ? String(order.MaDonHang)
          : `server-${index}`;
      byId.set(key, normalizeShipperOrder(order));
      serverOrderKeys.add(key);
    });

    const optimisticSessionOrders = [];
    sessionHistory.forEach((order) => {
      if (!order || order.MaDonHang === undefined || order.MaDonHang === null) return;
      const key = String(order.MaDonHang);
      if (serverOrderKeys.has(key) || byId.has(key)) return;
      const normalizedOrder = normalizeShipperOrder(order);
      byId.set(key, normalizedOrder);
      optimisticSessionOrders.push(normalizedOrder);
    });

    const serverOrders = [];
    byId.forEach((order, key) => {
      if (serverOrderKeys.has(key)) {
        serverOrders.push(order);
      }
    });

    return [...optimisticSessionOrders, ...serverOrders];
  }, [deliveries, sessionHistory]);

  const waitingOrders = useMemo(
    () =>
      normalizedOrders.filter((d) =>
        TAB_STATUS_SETS.waiting.has(d.normalizedStatus)
      ),
    [normalizedOrders]
  );

  const deliveringOrders = useMemo(
    () =>
      normalizedOrders.filter((d) =>
        TAB_STATUS_SETS.delivering.has(d.normalizedStatus)
      ),
    [normalizedOrders]
  );

  const historyOrders = useMemo(
    () =>
      normalizedOrders.filter((d) =>
        TAB_STATUS_SETS.history.has(d.normalizedStatus)
      ),
    [normalizedOrders]
  );

  const deliveredOrders = useMemo(
    () =>
      historyOrders.filter(
        (d) => d.normalizedStatus === ORDER_STATUS.DA_GIAO
      ),
    [historyOrders]
  );

  const failedOrders = useMemo(
    () =>
      historyOrders.filter(
        (d) => d.normalizedStatus === ORDER_STATUS.GIAO_THAT_BAI
      ),
    [historyOrders]
  );

  const liveTotalCodToCollect = useMemo(
    () => deliveringOrders.reduce((sum, d) => sum + getCodAmount(d), 0),
    [deliveringOrders]
  );

  const kpiSummary = useMemo(
    () => ({
      waitingCount: waitingOrders.length,
      deliveringCount: deliveringOrders.length,
      deliveredCount: deliveredOrders.length,
      failedCount: failedOrders.length,
      historyCount: historyOrders.length,
      totalCodToCollect: liveTotalCodToCollect,
    }),
    [
      waitingOrders.length,
      deliveringOrders.length,
      deliveredOrders.length,
      failedOrders.length,
      historyOrders.length,
      liveTotalCodToCollect,
    ]
  );

  const tabBadgeCount = useMemo(
    () => ({
      waiting: kpiSummary.waitingCount,
      delivering: kpiSummary.deliveringCount,
      history: kpiSummary.historyCount,
    }),
    [kpiSummary]
  );

  const tabOrders = useMemo(() => {
    if (activeTab === 'delivering') return deliveringOrders;
    if (activeTab === 'history') return historyOrders;
    return waitingOrders;
  }, [activeTab, waitingOrders, deliveringOrders, historyOrders]);

  const filteredOrders = useMemo(() => {
    const keyword = searchTerm.trim().toLowerCase();
    if (!keyword) return tabOrders;

    const foldedKeyword = foldSearchText(searchTerm);
    const compactKeyword = keyword.replace(/^#/, '').replace(/[\s.-]+/g, '');

    return tabOrders.filter((order) => {
      const code = getOrderDisplayCode(order).toLowerCase();
      const idStr = String(order.MaDonHang || '').toLowerCase();
      const name = String(order.TenNguoiNhan || '').toLowerCase();
      const foldedName = foldSearchText(order.TenNguoiNhan);
      const phone = String(order.SoDienThoai || '').toLowerCase();
      const compactPhone = phone.replace(/[\s.-]+/g, '');
      const address = getOrderAddress(order);
      const addr = address.toLowerCase();
      const foldedAddr = foldSearchText(address);

      if (
        code.includes(keyword) ||
        idStr.includes(keyword) ||
        name.includes(keyword) ||
        (foldedKeyword && foldedName.includes(foldedKeyword)) ||
        phone.includes(keyword) ||
        addr.includes(keyword) ||
        (foldedKeyword && foldedAddr.includes(foldedKeyword)) ||
        (compactKeyword &&
          (code.includes(compactKeyword) ||
            idStr === compactKeyword ||
            compactPhone.includes(compactKeyword)))
      ) {
        return true;
      }

      return getOrderItems(order).some((it) => {
        const pName = String(it.TenSanPham || '').toLowerCase();
        const foldedPName = foldSearchText(it.TenSanPham);
        const sku = String(it.MaSKU || it.SKU || it.sku || '').toLowerCase();
        const variantText = `${it.MauSac || ''} ${it.DungLuong || ''}`.toLowerCase();
        const foldedVariant = foldSearchText(variantText);
        return (
          pName.includes(keyword) ||
          (foldedKeyword && foldedPName.includes(foldedKeyword)) ||
          sku.includes(keyword) ||
          (compactKeyword && sku.includes(compactKeyword)) ||
          variantText.includes(keyword) ||
          (foldedKeyword && foldedVariant.includes(foldedKeyword))
        );
      });
    });
  }, [tabOrders, searchTerm]);

  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, searchTerm]);

  const totalPages = Math.ceil(filteredOrders.length / ITEMS_PER_PAGE) || 1;

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const paginatedOrders = useMemo(() => {
    const safePage = Math.min(currentPage, totalPages);
    const start = (safePage - 1) * ITEMS_PER_PAGE;
    return filteredOrders.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredOrders, currentPage, totalPages]);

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
            ? {
                ...(updated || o),
                TrangThai: updated?.TrangThai || ORDER_STATUS.DANG_GIAO,
                TrangThaiDonHang: updated?.TrangThaiDonHang || ORDER_STATUS.DANG_GIAO,
              }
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
    setIsDraggingProof(false);
    if (proofInputRef.current) proofInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
    setCompleteTarget(order);
  };

  const closeCompleteModal = () => {
    if (completing) return;
    if (proofPreview && proofPreview.startsWith('blob:')) {
      URL.revokeObjectURL(proofPreview);
    }
    setProofFile(null);
    setProofPreview('');
    setIsDraggingProof(false);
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
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  const handleClearProofFile = () => {
    if (proofPreview && proofPreview.startsWith('blob:')) {
      URL.revokeObjectURL(proofPreview);
    }
    setProofFile(null);
    setProofPreview('');
    if (proofInputRef.current) proofInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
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

      const completedOrder = {
        ...completeTarget,
        ...(res.data?.data || {}),
        TrangThai: res.data?.data?.TrangThai || ORDER_STATUS.DA_GIAO,
        TrangThaiDonHang: res.data?.data?.TrangThaiDonHang || ORDER_STATUS.DA_GIAO,
        NgayGiaoThanhCong:
          res.data?.data?.NgayGiaoThanhCong || new Date().toISOString(),
      };

      setDeliveries((prev) => prev.filter((o) => o.MaDonHang !== orderId));
      setSessionHistory((prev) => [
        completedOrder,
        ...prev.filter((o) => o.MaDonHang !== orderId),
      ]);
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

      const failedOrder = {
        ...failTarget,
        ...(res.data?.data || {}),
        TrangThai: res.data?.data?.TrangThai || ORDER_STATUS.GIAO_THAT_BAI,
        TrangThaiDonHang: res.data?.data?.TrangThaiDonHang || ORDER_STATUS.GIAO_THAT_BAI,
      };

      setDeliveries((prev) => prev.filter((o) => o.MaDonHang !== orderId));
      setSessionHistory((prev) => [
        failedOrder,
        ...prev.filter((o) => o.MaDonHang !== orderId),
      ]);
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

  const activeTabMeta = TABS.find((t) => t.id === activeTab) || TABS[0];

  return (
    <div className="flex-1 px-3.5 sm:px-6 pt-4 sm:pt-6 pb-24 sm:pb-10 max-w-6xl w-full mx-auto space-y-5">
      {/* ── Top Action Header & Shift Operational Summary Strip ── */}
      <section className="bg-surface-card border border-line rounded-2xl overflow-hidden">
        <div className="px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-lg sm:text-xl font-bold text-ink tracking-tight leading-snug">
              Quản lý giao hàng &amp; thu hộ COD
            </h2>
            <p className="text-xs sm:text-sm text-ink-muted mt-0.5">
              Nhận kiện từ kho, kiểm tra chính xác số tiền COD và chụp ảnh bàn giao cho khách.
            </p>
          </div>

          <button
            type="button"
            onClick={() => fetchDeliveries({ silent: true, force: true })}
            disabled={loading || refreshing}
            className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] sm:min-h-[40px] rounded-xl bg-surface-card hover:bg-surface-subtle border border-line-strong text-ink-secondary text-xs sm:text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer shrink-0 self-stretch sm:self-auto"
          >
            <RefreshCw
              aria-hidden="true"
              className={`w-4 h-4 text-brand-700 ${
                loading || refreshing ? 'animate-spin' : ''
              }`}
            />
            <span>{refreshing ? 'Đang cập nhật...' : 'Làm mới đơn'}</span>
          </button>
        </div>

        {/* Compact Single-Strip Operational Metrics (gap-px prevents stray cell borders at every breakpoint) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-line-subtle border-t border-line-subtle">
          <button
            type="button"
            onClick={() => setActiveTab('waiting')}
            className={`px-3.5 sm:px-4 py-3 text-left transition-colors cursor-pointer ${
              activeTab === 'waiting'
                ? 'bg-accent-50'
                : 'bg-surface-card hover:bg-canvas'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-ink-muted">Chờ nhận giao</span>
              <Clock className="w-4 h-4 text-accent-700 shrink-0" aria-hidden="true" />
            </div>
            <p className="mt-1 font-display text-lg sm:text-xl font-extrabold text-ink tabular-nums leading-tight">
              {kpiSummary.waitingCount}
              <span className="ml-1.5 text-xs font-medium text-ink-subtle">đơn</span>
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('delivering')}
            className={`px-3.5 sm:px-4 py-3 text-left transition-colors cursor-pointer ${
              activeTab === 'delivering'
                ? 'bg-brand-50'
                : 'bg-surface-card hover:bg-canvas'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-ink-muted">Đang đi giao</span>
              <Truck className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
            </div>
            <p className="mt-1 font-display text-lg sm:text-xl font-extrabold text-brand-700 tabular-nums leading-tight">
              {kpiSummary.deliveringCount}
              <span className="ml-1.5 text-xs font-medium text-ink-subtle">đơn</span>
            </p>
          </button>

          <div className="px-3.5 sm:px-4 py-3 text-left bg-surface-card">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-ink-muted">COD đang cần thu</span>
              <Banknote className="w-4 h-4 text-status-warning-strong shrink-0" aria-hidden="true" />
            </div>
            <p className="mt-1 font-display text-lg sm:text-xl font-extrabold text-status-warning-text tabular-nums leading-tight break-words">
              {formatVND(kpiSummary.totalCodToCollect)}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`px-3.5 sm:px-4 py-3 text-left transition-colors cursor-pointer ${
              activeTab === 'history'
                ? 'bg-status-success-bg'
                : 'bg-surface-card hover:bg-canvas'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-ink-muted">Đã giao thành công</span>
              <PackageCheck className="w-4 h-4 text-status-success-strong shrink-0" aria-hidden="true" />
            </div>
            <p className="mt-1 font-display text-lg sm:text-xl font-extrabold text-status-success-text tabular-nums leading-tight">
              {kpiSummary.deliveredCount}
              <span className="ml-1.5 text-xs font-medium text-ink-subtle">đơn</span>
            </p>
          </button>
        </div>
      </section>

      {/* ── Navigation Tabs (Desktop Inline Segmented Control · Mobile Fixed Thumb Bar) ── */}
      <div
        role="tablist"
        aria-label="Trạng thái đơn giao hàng"
        className="
          fixed bottom-0 inset-x-0 z-30
          bg-surface-card border-t border-line shadow-sticky-bar
          px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]
          grid grid-cols-3 gap-1.5
          sm:static sm:z-auto sm:shadow-none sm:border sm:border-line sm:rounded-2xl sm:p-1.5
        "
      >
        {TABS.map((tab) => {
          const TabIcon = tab.icon;
          const isActive = activeTab === tab.id;
          const count = tabBadgeCount[tab.id] || 0;

          const activeClasses =
            tab.id === 'waiting'
              ? 'bg-accent-700 text-white'
              : tab.id === 'delivering'
              ? 'bg-brand-700 text-white'
              : 'bg-status-success-strong text-white';

          const badgeClasses = isActive
            ? 'bg-white/20 text-white'
            : 'bg-surface-subtle text-ink-secondary';

          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`
                flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2
                min-h-[54px] sm:min-h-[46px] px-1.5 sm:px-2.5 md:px-4 pt-2 pb-1.5 sm:py-2.5
                rounded-xl text-[11px] sm:text-xs md:text-sm font-semibold
                transition-colors duration-150 cursor-pointer
                ${
                  isActive
                    ? activeClasses
                    : 'text-ink-muted hover:text-ink hover:bg-surface-subtle'
                }
              `}
            >
              <div className="relative flex items-center justify-center">
                <TabIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span
                  className={`sm:hidden absolute -top-1.5 -right-3 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center tabular-nums ${
                    isActive
                      ? 'bg-white text-ink'
                      : 'bg-ink text-white'
                  }`}
                >
                  {count}
                </span>
              </div>
              <span className="sm:hidden leading-tight text-center truncate max-w-full">
                {tab.shortLabel}
              </span>
              <span className="hidden sm:inline whitespace-nowrap truncate">{tab.label}</span>
              <span
                className={`hidden sm:inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 md:px-2 rounded-full text-xs font-bold tabular-nums shrink-0 ${badgeClasses}`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* ── Active Section Bar + Search Input ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
          <h3 className="font-display text-base font-bold text-ink truncate">
            {activeTabMeta.label}
          </h3>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-surface-subtle text-ink-secondary border border-line tabular-nums shrink-0">
            {filteredOrders.length}
          </span>
          {activeTab === 'history' && !loading && !error && (
            <span className="text-xs font-medium text-ink-muted tabular-nums">
              · Giao thất bại / hoàn hàng:{' '}
              <strong className="font-semibold text-status-danger-text">
                {kpiSummary.failedCount} đơn
              </strong>
            </span>
          )}
        </div>

        <div className="relative w-full sm:w-80 md:w-96">
          <Search
            aria-hidden="true"
            className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            aria-label="Tìm kiếm đơn giao hàng"
            placeholder="Tìm mã đơn, tên khách, SĐT, địa chỉ, sản phẩm..."
            className="w-full pl-10 pr-10 min-h-[44px] bg-surface-card border border-line-strong rounded-xl text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-500/20 transition-colors"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] rounded-lg text-ink-subtle hover:text-ink hover:bg-surface-subtle flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Xóa từ khóa tìm kiếm"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* ── Orders Content ── */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((idx) => (
            <div
              key={idx}
              className="bg-surface-card border border-line rounded-2xl p-5 animate-pulse space-y-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-line-subtle">
                <div className="h-5 w-44 bg-surface-subtle rounded-lg" />
                <div className="h-6 w-28 bg-surface-subtle rounded-full" />
              </div>
              <div className="h-16 bg-surface-subtle rounded-xl" />
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-5 h-32 bg-surface-subtle rounded-xl" />
                <div className="lg:col-span-7 h-32 bg-surface-subtle rounded-xl" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="bg-surface-card border border-status-danger-border rounded-2xl p-8 sm:p-10 text-center space-y-3">
          <AlertCircle className="w-10 h-10 text-status-danger mx-auto" aria-hidden="true" />
          <h3 className="font-display text-base font-bold text-ink">
            Không tải được danh sách giao hàng
          </h3>
          <p className="text-sm text-ink-muted max-w-md mx-auto">{error}</p>
          <button
            type="button"
            onClick={() => fetchDeliveries({ force: true })}
            className="inline-flex items-center gap-2 px-4 min-h-[44px] rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            <span>Thử tải lại</span>
          </button>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="bg-surface-card border border-line rounded-2xl p-8 sm:p-12 text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-surface-subtle text-ink-muted flex items-center justify-center">
            {activeTab === 'waiting' ? (
              <Clock className="w-6 h-6" aria-hidden="true" />
            ) : activeTab === 'delivering' ? (
              <Truck className="w-6 h-6" aria-hidden="true" />
            ) : (
              <History className="w-6 h-6" aria-hidden="true" />
            )}
          </div>
          <h3 className="font-display text-base font-bold text-ink">
            {searchTerm.trim()
              ? 'Không tìm thấy đơn giao hàng phù hợp'
              : activeTab === 'waiting'
              ? 'Hiện chưa có đơn nào chờ nhận giao'
              : activeTab === 'delivering'
              ? 'Bạn chưa có đơn nào đang đi giao'
              : 'Chưa có lịch sử giao hàng'}
          </h3>
          <p className="text-sm text-ink-muted max-w-lg mx-auto leading-relaxed">
            {searchTerm.trim()
              ? `Không có đơn nào khớp với từ khóa "${searchTerm.trim()}".`
              : activeTab === 'waiting'
              ? 'Khi nhân viên kho đóng gói xong và chuyển sang Shipper, đơn hàng mới sẽ tự động hiển thị tại đây.'
              : activeTab === 'delivering'
              ? 'Chuyển sang mục "Đơn chờ nhận giao" để tiếp nhận các kiện hàng mới từ kho.'
              : 'Sau khi bạn xác nhận giao hàng thành công hoặc báo hoàn hàng, đơn hàng và ảnh bằng chứng giao sẽ được lưu hiển thị tại đây.'}
          </p>
          {!searchTerm.trim() && activeTab !== 'waiting' && (
            <div className="pt-2">
              <button
                type="button"
                onClick={() =>
                  setActiveTab(activeTab === 'history' && deliveringOrders.length > 0 ? 'delivering' : 'waiting')
                }
                className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <Truck className="w-4 h-4" aria-hidden="true" />
                <span>
                  {activeTab === 'history' && deliveringOrders.length > 0
                    ? `Xem ${deliveringOrders.length} đơn đang đi giao`
                    : 'Xem đơn chờ nhận giao'}
                </span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {paginatedOrders.map((order) => {
            const items = getOrderItems(order);
            const orderCode = getOrderDisplayCode(order);
            const shippingAddress = getOrderAddress(order);
            const codAmount = getCodAmount(order);
            const isCOD = codAmount > 0 && !order.DaThanhToanOnline;
            const totalUnits = items.reduce((sum, it) => sum + Number(it.SoLuong || 0), 0);
            const normalizedStatus = order.normalizedStatus || getNormalizedOrderStatus(order);
            const isWaitingTab = normalizedStatus === ORDER_STATUS.CHO_GIAO_HANG;
            const isDelivering = normalizedStatus === ORDER_STATUS.DANG_GIAO;
            const isDelivered = normalizedStatus === ORDER_STATUS.DA_GIAO;
            const isFailed = normalizedStatus === ORDER_STATUS.GIAO_THAT_BAI;
            const isAccepting = acceptingId === order.MaDonHang;
            const mapsUrl = shippingAddress
              ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                  shippingAddress
                )}`
              : null;

            return (
              <article
                key={order.MaDonHang}
                className="bg-surface-card border border-line rounded-2xl overflow-hidden"
              >
                {/* 1. Card Top Row: Order Code + Timestamp + Status Pill */}
                <div className="px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
                    <div className="flex items-center gap-1">
                      <span className="font-mono text-base font-bold text-ink tracking-tight">
                        {orderCode}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyText(orderCode, `code-${order.MaDonHang}`)}
                        className="min-w-[36px] min-h-[36px] rounded-lg text-ink-subtle hover:text-brand-700 hover:bg-brand-50 flex items-center justify-center transition-colors cursor-pointer"
                        aria-label={`Sao chép mã đơn ${orderCode}`}
                        title="Sao chép mã đơn hàng"
                      >
                        {copiedKey === `code-${order.MaDonHang}` ? (
                          <Check className="w-4 h-4 text-status-success" aria-hidden="true" />
                        ) : (
                          <Copy className="w-4 h-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>

                    <span className="inline-flex items-center gap-1.5 text-xs text-ink-subtle tabular-nums">
                      <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      {formatDateTime(order.NgayMuaHang)}
                    </span>

                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-ink-secondary tabular-nums">
                      <Smartphone className="w-3.5 h-3.5 text-ink-subtle shrink-0" aria-hidden="true" />
                      {totalUnits} máy
                    </span>
                  </div>

                  <div className="shrink-0">
                    {isWaitingTab && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-accent-50 text-accent-700 border border-accent-200">
                        <span className="w-1.5 h-1.5 rounded-full bg-accent-600" aria-hidden="true" />
                        Chờ nhận giao
                      </span>
                    )}
                    {isDelivering && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-status-info-bg text-status-info-text border border-status-info-border">
                        <span className="w-1.5 h-1.5 rounded-full bg-brand-600" aria-hidden="true" />
                        Đang đi giao
                      </span>
                    )}
                    {isDelivered && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-status-success-bg text-status-success-text border border-status-success-border">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Đã giao thành công
                      </span>
                    )}
                    {isFailed && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-status-danger-bg text-status-danger-text border border-status-danger-border">
                        <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        Giao thất bại / Hoàn hàng
                      </span>
                    )}
                  </div>
                </div>

                {/* 2. High-Contrast Payment / COD Strip (Zero ambiguity for outdoor collection) */}
                <div
                  className={`px-4 sm:px-5 py-3.5 border-y flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                    isCOD
                      ? 'bg-status-warning-bg border-status-warning-border text-status-warning-text'
                      : 'bg-status-success-bg border-status-success-border text-status-success-text'
                  }`}
                >
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        isCOD
                          ? 'bg-amber-200/75 text-status-warning-text'
                          : 'bg-emerald-200/75 text-status-success-text'
                      }`}
                    >
                      {isCOD ? (
                        <Banknote className="w-5 h-5" aria-hidden="true" />
                      ) : (
                        <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="font-display text-xs sm:text-sm font-bold uppercase tracking-wide">
                        {isCOD ? 'Thu hộ tiền mặt (COD)' : 'Đã thanh toán Online'}
                      </p>
                      <p className="text-xs font-medium leading-snug mt-0.5">
                        {isCOD
                          ? 'Thu đủ tiền mặt từ khách trước khi hoàn tất giao hàng'
                          : `Không thu tiền mặt · Đã thanh toán qua ${
                              order.PhuongThucThanhToan || 'cổng trực tuyến'
                            }`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-baseline sm:flex-col sm:items-end justify-between gap-1 shrink-0 pl-[52px] sm:pl-0">
                    <span className="text-xs font-semibold sm:hidden">
                      Số tiền cần thu:
                    </span>
                    <span className="font-display text-xl sm:text-2xl font-extrabold tabular-nums tracking-tight whitespace-nowrap">
                      {isCOD ? formatVND(codAmount) : '0 ₫'}
                    </span>
                  </div>
                </div>

                {/* 3. Card Body: Customer Contact & Delivery Items (Stacks cleanly on small laptops 1024-1279px, side-by-side on xl) */}
                <div className="grid grid-cols-1 xl:grid-cols-12 divide-y xl:divide-y-0 xl:divide-x divide-line-subtle">
                  {/* Left 5 cols: Customer Info + Fast Call + Clear Address */}
                  <div className="xl:col-span-5 p-4 sm:p-5 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start gap-2 text-ink">
                          <User className="w-4 h-4 text-ink-subtle mt-1 shrink-0" aria-hidden="true" />
                          <h4 className="font-display text-base font-bold text-ink leading-snug line-clamp-2 break-words">
                            {order.TenNguoiNhan || 'Khách hàng'}
                          </h4>
                        </div>
                        {order.SoDienThoai ? (
                          <p className="mt-1 pl-6 font-mono text-sm font-semibold text-ink-secondary">
                            {order.SoDienThoai}
                          </p>
                        ) : (
                          <p className="mt-1 pl-6 text-xs text-ink-subtle">
                            Chưa cập nhật số điện thoại
                          </p>
                        )}
                      </div>

                      {order.SoDienThoai && (
                        <a
                          href={`tel:${order.SoDienThoai}`}
                          className="inline-flex items-center justify-center gap-2 px-3.5 min-h-[44px] rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors shrink-0"
                          aria-label={`Gọi khách hàng ${order.TenNguoiNhan || ''} số ${order.SoDienThoai}`}
                        >
                          <Phone className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>Gọi khách</span>
                        </a>
                      )}
                    </div>

                    {/* Delivery Address */}
                    <div className="pt-3 border-t border-line-subtle space-y-2.5">
                      <div className="flex items-start gap-2.5">
                        <MapPin
                          className="w-4 h-4 text-accent-600 mt-0.5 shrink-0"
                          aria-hidden="true"
                        />
                        <p className="text-sm font-medium text-ink leading-relaxed break-words">
                          {shippingAddress || 'Chưa có địa chỉ giao hàng'}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pl-6">
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText(
                              `${order.TenNguoiNhan || ''} - ${order.SoDienThoai || ''} - ${
                                shippingAddress
                              }`,
                              `addr-${order.MaDonHang}`
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-lg bg-surface-subtle hover:bg-surface-hover text-ink-secondary text-xs font-semibold transition-colors cursor-pointer"
                        >
                          {copiedKey === `addr-${order.MaDonHang}` ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-status-success" aria-hidden="true" />
                              <span className="text-status-success-text">Đã sao chép</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Sao chép thông tin</span>
                            </>
                          )}
                        </button>

                        {mapsUrl && (
                          <a
                            href={mapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-lg bg-brand-50 hover:bg-brand-100 text-brand-800 text-xs font-semibold transition-colors"
                          >
                            <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Chỉ đường</span>
                          </a>
                        )}
                      </div>
                    </div>

                    {/* Customer Note (if any) */}
                    {order.GhiChu && (
                      <div className="pt-3 border-t border-line-subtle flex items-start gap-2 text-xs text-ink-secondary leading-relaxed">
                        <FileText
                          className="w-4 h-4 text-status-warning shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <p className="break-words">
                          <span className="font-bold text-ink">Ghi chú: </span>
                          {order.GhiChu}
                        </p>
                      </div>
                    )}

                    {/* Delivery Proof Thumbnail (History Tab) */}
                    {order.AnhBangChungGiao && (
                      <div className="pt-3 border-t border-line-subtle flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            setLightboxImage({
                              url: order.AnhBangChungGiao,
                              title: `Ảnh bằng chứng giao đơn ${orderCode}`,
                            })
                          }
                          className="relative group w-16 h-16 rounded-xl overflow-hidden bg-surface-subtle border border-line shrink-0 cursor-pointer"
                          aria-label={`Xem ảnh bằng chứng giao đơn ${orderCode}`}
                        >
                          <img
                            src={order.AnhBangChungGiao}
                            alt={`Bằng chứng giao đơn ${orderCode}`}
                            className="w-full h-full object-cover"
                          />
                          <span className="absolute inset-0 bg-ink/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                            <ZoomIn className="w-4 h-4" aria-hidden="true" />
                          </span>
                        </button>
                        <div className="min-w-0 text-xs">
                          <p className="font-bold text-ink">Ảnh bằng chứng đã lưu</p>
                          {order.NgayGiaoThanhCong && (
                            <p className="text-ink-subtle tabular-nums mt-0.5">
                              Giao lúc: {formatDateTime(order.NgayGiaoThanhCong)}
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Right 7 cols: Device Items List */}
                  <div className="xl:col-span-7 p-4 sm:p-5 flex flex-col">
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 mb-3">
                      <h4 className="font-display text-xs font-bold text-ink-muted uppercase tracking-wider">
                        Kiện hàng cần bàn giao ({items.length} dòng · {totalUnits} máy)
                      </h4>
                      <span className="text-xs font-semibold text-ink-secondary tabular-nums whitespace-nowrap">
                        Tổng đơn: {formatVND(order.TongTien)}
                      </span>
                    </div>

                    {items.length === 0 ? (
                      <p className="text-xs text-ink-subtle py-6 text-center">
                        Không có dữ liệu chi tiết sản phẩm.
                      </p>
                    ) : (
                      <ul className="divide-y divide-line-subtle">
                        {items.map((item, idx) => (
                          <li
                            key={item.MaChiTietDonHang || `${item.MaSanPham}-${idx}`}
                            className="py-3 first:pt-0 last:pb-0 flex items-start sm:items-center justify-between gap-3"
                          >
                            <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-canvas border border-line-subtle overflow-hidden shrink-0 flex items-center justify-center p-1">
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
                                  <Smartphone
                                    className="w-5 h-5 text-ink-subtle"
                                    aria-hidden="true"
                                  />
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-bold text-ink leading-snug line-clamp-2 break-words">
                                  {item.TenSanPham || 'Thiết bị di động'}
                                </p>
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1 text-xs text-ink-muted">
                                  {item.MaSKU && (
                                    <span className="font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded bg-surface-subtle text-ink-secondary whitespace-nowrap">
                                      {item.MaSKU}
                                    </span>
                                  )}
                                  <span>{item.MauSac || 'Mặc định'}</span>
                                  <span aria-hidden="true">·</span>
                                  <span>{item.DungLuong || 'Tiêu chuẩn'}</span>
                                </div>
                              </div>
                            </div>

                            <div className="text-right shrink-0 whitespace-nowrap">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-brand-50 text-brand-800 text-xs font-bold tabular-nums">
                                &times;{item.SoLuong}
                              </span>
                              <p className="text-xs font-semibold text-ink-secondary mt-1 tabular-nums">
                                {formatVND(item.TongGia)}
                              </p>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                {/* 4. Card Footer: Action Buttons (Thumb-friendly 48px height on mobile) */}
                {(isWaitingTab || isDelivering) && (
                  <div className="px-4 sm:px-5 py-3.5 bg-canvas/70 border-t border-line-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <p className="text-xs text-ink-muted">
                      {isWaitingTab ? (
                        <>
                          Kiểm tra đúng kiện hàng và địa chỉ trước khi nhận giao.
                        </>
                      ) : isCOD ? (
                        <span className="font-semibold text-status-warning-text">
                          Lưu ý thu đủ {formatVND(codAmount)} tiền mặt trước khi bấm hoàn tất.
                        </span>
                      ) : (
                        <span className="font-semibold text-status-success-text">
                          Đơn đã thanh toán Online — giao hàng &amp; chụp ảnh bàn giao.
                        </span>
                      )}
                    </p>

                    <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 shrink-0">
                      {isWaitingTab ? (
                        <button
                          type="button"
                          onClick={() => handleAcceptOrder(order)}
                          disabled={isAccepting}
                          className="inline-flex items-center justify-center gap-2 px-5 min-h-[48px] sm:min-h-[44px] rounded-xl bg-accent-700 hover:bg-accent-800 text-white text-sm font-bold transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap"
                        >
                          {isAccepting ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                              <span>Đang nhận đơn...</span>
                            </>
                          ) : (
                            <>
                              <Truck className="w-4 h-4" aria-hidden="true" />
                              <span>Nhận đơn đi giao</span>
                            </>
                          )}
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => openFailModal(order)}
                            className="inline-flex items-center justify-center gap-2 px-4 min-h-[48px] sm:min-h-[44px] rounded-xl bg-surface-card hover:bg-status-danger-bg text-status-danger-text border border-status-danger-border text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span>Giao thất bại / Hoàn hàng</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => openCompleteModal(order)}
                            className="inline-flex items-center justify-center gap-2 px-5 min-h-[48px] sm:min-h-[44px] rounded-xl bg-status-success-strong hover:bg-emerald-800 text-white text-sm font-bold transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span>Xác nhận giao thành công</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </article>
            );
          })}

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

      {/* ════════════════════════════════════════════════════════════════════════
          MODAL 1: XÁC NHẬN ĐÃ GIAO HÀNG THÀNH CÔNG (Upload AnhBangChungGiao)
         ════════════════════════════════════════════════════════════════════════ */}
      {completeTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="complete-modal-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-ink/55"
          onClick={closeCompleteModal}
        >
          <div
            className="bg-surface-card rounded-t-2xl sm:rounded-2xl border border-line shadow-modal w-full max-w-lg max-h-[92vh] overflow-y-auto animate-sheet-up"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-5 sm:px-6 py-4 border-b border-line flex items-center justify-between gap-3 sticky top-0 bg-surface-card z-10">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-status-success-bg text-status-success-text border border-status-success-border flex items-center justify-center shrink-0">
                  <PackageCheck className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3
                    id="complete-modal-title"
                    className="font-display text-base font-bold text-ink truncate"
                  >
                    Xác nhận giao hàng thành công
                  </h3>
                  <p className="text-xs text-ink-muted truncate">
                    <span className="font-mono font-semibold text-ink-secondary">
                      {completeTarget.CodeDonHang ||
                        formatOrderCode(completeTarget.MaDonHang, completeTarget.NgayMuaHang)}
                    </span>{' '}
                    · {completeTarget.TenNguoiNhan}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeCompleteModal}
                disabled={completing}
                aria-label="Đóng hộp thoại xác nhận giao hàng"
                className="min-w-[40px] min-h-[40px] rounded-xl text-ink-subtle hover:text-ink hover:bg-surface-subtle flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {/* Flush COD Confirmation Band (Matches order card visual grammar, no box-in-box) */}
            {(() => {
              const cod = getCodAmount(completeTarget);
              const needCollect = cod > 0 && !completeTarget.DaThanhToanOnline;
              return (
                <div
                  className={`px-5 sm:px-6 py-3.5 border-b flex items-center justify-between gap-3 ${
                    needCollect
                      ? 'bg-status-warning-bg border-status-warning-border text-status-warning-text'
                      : 'bg-status-success-bg border-status-success-border text-status-success-text'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {needCollect ? (
                      <Banknote className="w-5 h-5 shrink-0" aria-hidden="true" />
                    ) : (
                      <CreditCard className="w-5 h-5 shrink-0" aria-hidden="true" />
                    )}
                    <span className="text-xs sm:text-sm font-semibold leading-snug">
                      {needCollect
                        ? 'Xác nhận đã thu đủ tiền COD:'
                        : `Đơn đã thanh toán Online (${
                            completeTarget.PhuongThucThanhToan || 'Trực tuyến'
                          }):`}
                    </span>
                  </div>
                  <strong className="font-display text-base sm:text-lg font-extrabold tabular-nums whitespace-nowrap shrink-0">
                    {needCollect ? formatVND(cod) : '0 ₫'}
                  </strong>
                </div>
              );
            })()}

            <form onSubmit={handleConfirmComplete} className="p-5 sm:p-6 space-y-5">
              {/* Upload / Capture Proof Image (AnhBangChungGiao) */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-sm font-bold text-ink flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4 text-brand-700" aria-hidden="true" />
                    <span>Ảnh bằng chứng giao hàng</span>
                    <span className="text-xs font-normal text-ink-subtle">(tùy chọn)</span>
                  </label>
                  <span className="text-xs text-ink-subtle">JPG, PNG, WEBP · ≤ 10MB</span>
                </div>

                {!proofPreview ? (
                  <div className="space-y-3">
                    {/* Interactive Dropzone */}
                    <div
                      onClick={() => !completing && proofInputRef.current?.click()}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        if (!completing) setIsDraggingProof(true);
                      }}
                      onDragLeave={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setIsDraggingProof(false);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setIsDraggingProof(false);
                        if (!completing && e.dataTransfer.files?.[0]) {
                          handleSelectProofFile(e.dataTransfer.files[0]);
                        }
                      }}
                      className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-colors ${
                        isDraggingProof
                          ? 'border-brand-600 bg-brand-50'
                          : 'border-line-strong hover:border-brand-500 bg-canvas/70 hover:bg-brand-50/40'
                      }`}
                    >
                      <div className="w-12 h-12 rounded-2xl bg-brand-50 text-brand-700 flex items-center justify-center mx-auto mb-3">
                        <Upload className="w-6 h-6" aria-hidden="true" />
                      </div>
                      <p className="font-display text-sm font-bold text-ink">
                        Chạm để chọn ảnh hoặc kéo thả vào đây
                      </p>
                      <p className="text-xs text-ink-muted mt-1">
                        Chụp rõ kiện hàng tại điểm giao hoặc chữ ký nhận hàng của khách
                      </p>
                    </div>

                    {/* Dual Quick Actions for Field Shippers (Camera + Gallery) */}
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        disabled={completing}
                        onClick={() => !completing && cameraInputRef.current?.click()}
                        className="inline-flex items-center justify-center gap-2 px-3 min-h-[44px] rounded-xl bg-brand-50 hover:bg-brand-100 text-brand-800 border border-brand-200 text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <Camera className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Chụp ảnh ngay</span>
                      </button>

                      <button
                        type="button"
                        disabled={completing}
                        onClick={() => !completing && proofInputRef.current?.click()}
                        className="inline-flex items-center justify-center gap-2 px-3 min-h-[44px] rounded-xl bg-surface-card hover:bg-surface-subtle text-ink-secondary border border-line-strong text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Chọn từ thư viện</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  /* Clear Full-Width Preview Before Submission */
                  <div className="rounded-2xl border border-status-success-border bg-canvas overflow-hidden">
                    <div className="relative bg-ink/5 flex items-center justify-center p-2">
                      <img
                        src={proofPreview}
                        alt="Xem trước ảnh bằng chứng giao hàng"
                        className="w-full max-h-64 object-contain rounded-xl"
                      />
                    </div>

                    <div className="px-4 py-3 bg-surface-card border-t border-line-subtle flex flex-wrap items-center justify-between gap-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-ink truncate">
                          {proofFile?.name || 'AnhBangChungGiao'}
                        </p>
                        <p className="text-xs text-status-success-text font-medium mt-0.5 tabular-nums">
                          {proofFile?.size
                            ? `${(proofFile.size / (1024 * 1024)).toFixed(2)} MB`
                            : 'Đã chọn'}{' '}
                          · Sẵn sàng gửi lên hệ thống
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => !completing && cameraInputRef.current?.click()}
                          disabled={completing}
                          className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg bg-surface-subtle hover:bg-surface-hover text-ink-secondary text-xs font-semibold transition-colors cursor-pointer"
                        >
                          <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Chụp lại</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => !completing && proofInputRef.current?.click()}
                          disabled={completing}
                          className="px-3 min-h-[38px] rounded-lg bg-brand-50 hover:bg-brand-100 text-brand-800 text-xs font-semibold transition-colors cursor-pointer"
                        >
                          Đổi ảnh
                        </button>
                        <button
                          type="button"
                          onClick={handleClearProofFile}
                          disabled={completing}
                          className="min-w-[38px] min-h-[38px] rounded-lg text-ink-subtle hover:text-status-danger-text hover:bg-status-danger-bg flex items-center justify-center transition-colors cursor-pointer"
                          aria-label="Xóa ảnh bằng chứng đã chọn"
                          title="Xóa ảnh"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* File picker (gallery / desktop) */}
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

                {/* Direct rear camera capture (mobile field use) */}
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => {
                    if (e.target.files?.[0]) {
                      handleSelectProofFile(e.target.files[0]);
                    }
                  }}
                  className="hidden"
                />
              </div>

              {/* Modal Footer */}
              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-3 border-t border-line-subtle">
                <button
                  type="button"
                  onClick={closeCompleteModal}
                  disabled={completing}
                  className="px-4 min-h-[46px] sm:min-h-[44px] rounded-xl bg-surface-subtle hover:bg-surface-hover text-ink-secondary text-sm font-semibold transition-colors cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={completing}
                  className="inline-flex items-center justify-center gap-2 px-5 min-h-[48px] sm:min-h-[44px] rounded-xl bg-status-success-strong hover:bg-emerald-800 text-white text-sm font-bold transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {completing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>Đang xác nhận...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      <span>Hoàn tất &amp; Xác nhận đã giao</span>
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
          role="dialog"
          aria-modal="true"
          aria-labelledby="fail-modal-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-ink/55"
          onClick={closeFailModal}
        >
          <div
            className="bg-surface-card rounded-t-2xl sm:rounded-2xl border border-line shadow-modal w-full max-w-lg max-h-[92vh] overflow-y-auto animate-sheet-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 sm:px-6 py-4 border-b border-line flex items-center justify-between gap-3 sticky top-0 bg-surface-card z-10">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-status-danger-bg text-status-danger-text border border-status-danger-border flex items-center justify-center shrink-0">
                  <XCircle className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3
                    id="fail-modal-title"
                    className="font-display text-base font-bold text-ink truncate"
                  >
                    Báo giao thất bại / Hoàn hàng
                  </h3>
                  <p className="text-xs text-ink-muted truncate">
                    <span className="font-mono font-semibold text-ink-secondary">
                      {failTarget.CodeDonHang ||
                        formatOrderCode(failTarget.MaDonHang, failTarget.NgayMuaHang)}
                    </span>{' '}
                    · {failTarget.TenNguoiNhan}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeFailModal}
                disabled={failing}
                aria-label="Đóng hộp thoại báo giao thất bại"
                className="min-w-[40px] min-h-[40px] rounded-xl text-ink-subtle hover:text-ink hover:bg-surface-subtle flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleConfirmFail} className="p-5 sm:p-6 space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="fail-reason-select"
                  className="block text-sm font-bold text-ink"
                >
                  Lý do giao thất bại <span className="text-status-danger">*</span>
                </label>
                <select
                  id="fail-reason-select"
                  value={failPreset}
                  onChange={(e) => setFailPreset(e.target.value)}
                  disabled={failing}
                  className="w-full px-3.5 min-h-[44px] rounded-xl border border-line-strong bg-surface-card text-sm text-ink focus:outline-none focus:ring-2 focus:ring-status-danger/20 focus:border-status-danger"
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
                  className="block text-sm font-bold text-ink"
                >
                  Ghi chú thêm <span className="text-xs font-normal text-ink-subtle">(tùy chọn)</span>
                </label>
                <textarea
                  id="fail-reason-note"
                  rows={3}
                  value={failCustomReason}
                  onChange={(e) => setFailCustomReason(e.target.value.slice(0, 300))}
                  disabled={failing}
                  placeholder="Ví dụ: Đã gọi 3 cuộc lúc 14h30 nhưng khách báo hủy không nhận..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-line-strong bg-canvas/60 text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:ring-2 focus:ring-status-danger/20 focus:bg-surface-card focus:border-status-danger resize-none"
                />
              </div>

              <div className="p-3.5 rounded-xl bg-status-warning-bg border border-status-warning-border text-status-warning-text text-xs leading-relaxed">
                Sau khi xác nhận, đơn hàng sẽ chuyển sang{' '}
                <strong>Giao thất bại / Hoàn hàng</strong>, tồn kho sản phẩm được hoàn lại cho Kho và thông báo cho Admin xử lý.
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-3 border-t border-line-subtle">
                <button
                  type="button"
                  onClick={closeFailModal}
                  disabled={failing}
                  className="px-4 min-h-[46px] sm:min-h-[44px] rounded-xl bg-surface-subtle hover:bg-surface-hover text-ink-secondary text-sm font-semibold transition-colors cursor-pointer"
                >
                  Quay lại
                </button>
                <button
                  type="submit"
                  disabled={failing}
                  className="inline-flex items-center justify-center gap-2 px-5 min-h-[48px] sm:min-h-[44px] rounded-xl bg-status-danger hover:bg-status-danger-strong text-white text-sm font-bold transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {failing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>Đang xử lý...</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-4 h-4" aria-hidden="true" />
                      <span>Xác nhận giao thất bại</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          LIGHTBOX: XEM ẢNH BẰNG CHỨNG GIAO HÀNG
         ════════════════════════════════════════════════════════════════════════ */}
      {lightboxImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightboxImage.title}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/80"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="bg-surface-card rounded-2xl border border-line shadow-modal max-w-2xl w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-line flex items-center justify-between gap-2">
              <p className="font-display text-sm font-bold text-ink truncate">
                {lightboxImage.title}
              </p>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                aria-label="Đóng ảnh bằng chứng"
                className="min-w-[36px] min-h-[36px] rounded-lg text-ink-subtle hover:text-ink hover:bg-surface-subtle flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <div className="p-3 bg-canvas flex items-center justify-center">
              <img
                src={lightboxImage.url}
                alt={lightboxImage.title}
                className="max-h-[75vh] w-full object-contain rounded-xl"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ShipperDeliveriesPage;
