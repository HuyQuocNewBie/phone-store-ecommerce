import { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import {
  ClipboardList,
  RefreshCw,
  Search,
  Building2,
  Phone,
  Mail,
  MapPin,
  Package,
  Clock,
  CheckCircle2,
  Truck,
  PackageCheck,
  XCircle,
  FileText,
  Upload,
  Image as ImageIcon,
  X,
  Loader2,
  ArrowRight,
  ExternalLink,
  AlertCircle,
  Check,
  Barcode,
} from 'lucide-react';
import api from '../../services/api';
import { formatVND, formatDateTime } from '../../utils/formatters';

const PO_STATUS_CONFIG = {
  ChoNCCXacNhan: {
    label: 'Chờ xác nhận',
    badgeClass: 'bg-status-warning-bg text-status-warning-text border-status-warning-border',
    icon: Clock,
    step: 1,
  },
  NCCDaXacNhan: {
    label: 'Đã xác nhận',
    badgeClass: 'bg-brand-50 text-brand-700 border-brand-200',
    icon: CheckCircle2,
    step: 2,
  },
  NCCDangGiao: {
    label: 'Đang chuẩn bị & giao',
    badgeClass: 'bg-status-info-bg text-status-info-text border-status-info-border',
    icon: Truck,
    step: 3,
  },
  NCCDaGiaoKho: {
    label: 'Đã giao kho SmartZone',
    badgeClass: 'bg-accent-50 text-accent-700 border-accent-200',
    icon: Package,
    step: 4,
  },
  DaNhapKho: {
    label: 'Kho đã nhập hàng',
    badgeClass: 'bg-status-success-bg text-status-success-text border-status-success-border',
    icon: PackageCheck,
    step: 5,
  },
  TuChoi: {
    label: 'Đã từ chối',
    badgeClass: 'bg-status-danger-bg text-status-danger-text border-status-danger-border',
    icon: XCircle,
    step: 0,
  },
};

const WORKFLOW_STEPS = [
  { step: 1, label: 'Nhận đơn' },
  { step: 2, label: 'Xác nhận đơn' },
  { step: 3, label: 'Chuẩn bị & Giao hàng' },
  { step: 4, label: 'Giao kho & Chứng từ' },
];

const STATUS_TABS = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'ChoNCCXacNhan', label: 'Chờ xác nhận' },
  { id: 'NCCDaXacNhan', label: 'Đã xác nhận' },
  { id: 'NCCDangGiao', label: 'Đang chuẩn bị & giao' },
  { id: 'NCCDaGiaoKho', label: 'Đã giao kho' },
  { id: 'DaNhapKho', label: 'Đã nhập kho' },
  { id: 'TuChoi', label: 'Từ chối' },
];

const formatImageUrl = (url) => {
  if (!url) return '';
  const trimmed = String(url).trim();
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }
  const cleanPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  const base =
    import.meta.env.VITE_BACKEND_URL ||
    (import.meta.env.VITE_API_BASE_URL
      ? import.meta.env.VITE_API_BASE_URL.replace(/\/api\/v1\/?$/, '')
      : 'http://localhost:5000');
  return `${base}${cleanPath}`;
};

const isPdfDocumentUrl = (url) => {
  if (!url) return false;
  const trimmed = String(url).trim().toLowerCase();
  if (trimmed.startsWith('data:application/pdf')) return true;
  const cleanPath = trimmed.split('?')[0].split('#')[0];
  return cleanPath.endsWith('.pdf');
};

const renderStatusBadge = (status) => {
  const cfg = PO_STATUS_CONFIG[status] || {
    label: status || 'Không rõ',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    icon: Clock,
  };
  const Icon = cfg.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border whitespace-nowrap ${cfg.badgeClass}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      {cfg.label}
    </span>
  );
};

const SupplierOrdersPage = () => {
  const [supplierInfo, setSupplierInfo] = useState(null);
  const [orders, setOrders] = useState([]);
  const [summary, setSummary] = useState({
    ALL: 0,
    ChoNCCXacNhan: 0,
    NCCDaXacNhan: 0,
    NCCDangGiao: 0,
    NCCDaGiaoKho: 0,
    DaNhapKho: 0,
    TuChoi: 0,
  });
  const [loading, setLoading] = useState(true);
  const [activeStatus, setActiveStatus] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  // Modal 1: Xác nhận đơn & cập nhật báo giá
  const [confirmModalPO, setConfirmModalPO] = useState(null);
  const [confirmPrices, setConfirmPrices] = useState({});
  const [confirmNote, setConfirmNote] = useState('');
  const [confirmSubmitting, setConfirmSubmitting] = useState(false);

  // Modal 1b: Từ chối đơn đặt hàng
  const [rejectModalPO, setRejectModalPO] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectSubmitting, setRejectSubmitting] = useState(false);

  // Modal 2: Chuẩn bị & Giao hàng
  const [prepareModalPO, setPrepareModalPO] = useState(null);
  const [prepareNote, setPrepareNote] = useState('');
  const [prepareSubmitting, setPrepareSubmitting] = useState(false);

  // Modal 3: Giao hàng & Đính kèm chứng từ
  const [deliverModalPO, setDeliverModalPO] = useState(null);
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [invoiceFile, setInvoiceFile] = useState(null);
  const [invoicePreviewUrl, setInvoicePreviewUrl] = useState('');
  const [deliverNote, setDeliverNote] = useState('');
  const [deliverSubmitting, setDeliverSubmitting] = useState(false);
  const fileInputRef = useRef(null);

  // Lightbox xem ảnh hóa đơn
  const [previewDocument, setPreviewDocument] = useState(null);

  const fetchSupplierOrders = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (activeStatus !== 'ALL') params.status = activeStatus;
      if (searchTerm.trim()) params.search = searchTerm.trim();

      const res = await api.get('/supplier/orders', { params });
      setOrders(res.data?.data || []);
      if (res.data?.supplier) setSupplierInfo(res.data.supplier);
      if (res.data?.summary) setSummary(res.data.summary);
    } catch (err) {
      toast.error(
        err.response?.data?.message || 'Không thể tải danh sách đơn đặt hàng từ SmartZone'
      );
    } finally {
      setLoading(false);
    }
  }, [activeStatus, searchTerm]);

  useEffect(() => {
    fetchSupplierOrders();
  }, [fetchSupplierOrders]);

  // Khóa cuộn nền (overflow: hidden trên body) khi có modal hoặc lightbox đang mở
  const hasOpenModal = Boolean(
    confirmModalPO || rejectModalPO || prepareModalPO || deliverModalPO || previewDocument
  );

  useEffect(() => {
    if (!hasOpenModal) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [hasOpenModal]);

  // Đóng modal bằng phím Escape khi không đang gửi dữ liệu
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (previewDocument) {
        setPreviewDocument(null);
      } else if (deliverModalPO && !deliverSubmitting) {
        setDeliverModalPO(null);
      } else if (prepareModalPO && !prepareSubmitting) {
        setPrepareModalPO(null);
      } else if (rejectModalPO && !rejectSubmitting) {
        setRejectModalPO(null);
      } else if (confirmModalPO && !confirmSubmitting) {
        setConfirmModalPO(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    previewDocument,
    deliverModalPO,
    deliverSubmitting,
    prepareModalPO,
    prepareSubmitting,
    rejectModalPO,
    rejectSubmitting,
    confirmModalPO,
    confirmSubmitting,
  ]);

  // Giải phóng Object URL khi đổi/đóng ảnh preview
  useEffect(() => {
    return () => {
      if (invoicePreviewUrl && invoicePreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(invoicePreviewUrl);
      }
    };
  }, [invoicePreviewUrl]);

  // ── Mở Modal Xác nhận đơn (Bước 2.1) ──
  const openConfirmModal = (po) => {
    const initialPrices = {};
    (po.ChiTiet || []).forEach((item) => {
      initialPrices[item.MaCT] = String(Math.round(Number(item.DonGiaNhap) || 0));
    });
    setConfirmPrices(initialPrices);
    setConfirmNote(po.GhiChuNCC || '');
    setConfirmModalPO(po);
  };

  const handleSubmitConfirm = async (e) => {
    e.preventDefault();
    if (!confirmModalPO) return;

    const itemsPayload = [];
    for (const item of confirmModalPO.ChiTiet || []) {
      const parsedPrice = Number(confirmPrices[item.MaCT]);
      const poOriginalPrice = Number(item.DonGiaNhap) || 0;
      if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
        toast.error(`Đơn giá thực tế của "${item.TenSanPham}" phải lớn hơn 0`);
        return;
      }
      if (poOriginalPrice > 0 && parsedPrice > poOriginalPrice) {
        toast.error(
          `Đơn giá thực tế của "${item.TenSanPham}" không được vượt quá giá trên đơn đặt hàng (${formatVND(poOriginalPrice)})`
        );
        return;
      }
      itemsPayload.push({
        MaCT: item.MaCT,
        MaBienThe: item.MaBienThe,
        DonGiaNhap: parsedPrice,
      });
    }

    setConfirmSubmitting(true);
    try {
      const res = await api.put(`/supplier/orders/${confirmModalPO.MaDonDatHang}/confirm`, {
        items: itemsPayload,
        GhiChuNCC: confirmNote.trim(),
      });
      toast.success(res.data?.message || 'Xác nhận đơn đặt hàng thành công');
      setConfirmModalPO(null);
      fetchSupplierOrders();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể xác nhận đơn đặt hàng');
    } finally {
      setConfirmSubmitting(false);
    }
  };

  // ── Mở Modal Từ chối đơn ──
  const openRejectModal = (po) => {
    setRejectReason('');
    setRejectModalPO(po);
  };

  const handleSubmitReject = async (e) => {
    e.preventDefault();
    if (!rejectModalPO) return;

    const trimmedReason = rejectReason.trim();
    if (!trimmedReason) {
      toast.error('Vui lòng nhập lý do từ chối đơn đặt hàng');
      return;
    }
    if (trimmedReason.length > 255) {
      toast.error('Lý do từ chối không được vượt quá 255 ký tự');
      return;
    }

    setRejectSubmitting(true);
    try {
      const res = await api.put(`/supplier/orders/${rejectModalPO.MaDonDatHang}/reject`, {
        LyDoTuChoi: trimmedReason,
      });
      toast.success(res.data?.message || 'Đã từ chối đơn đặt hàng');
      setRejectModalPO(null);
      setRejectReason('');
      fetchSupplierOrders();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể từ chối đơn đặt hàng');
    } finally {
      setRejectSubmitting(false);
    }
  };

  // ── Mở Modal Chuẩn bị hàng (Bước 2.2) ──
  const openPrepareModal = (po) => {
    setPrepareNote(po.GhiChuNCC || '');
    setPrepareModalPO(po);
  };

  const handleSubmitPrepare = async (e) => {
    e.preventDefault();
    if (!prepareModalPO) return;

    setPrepareSubmitting(true);
    try {
      const res = await api.put(`/supplier/orders/${prepareModalPO.MaDonDatHang}/prepare`, {
        GhiChuNCC: prepareNote.trim(),
      });
      toast.success(
        res.data?.message || 'Đã chuyển sang trạng thái Đang chuẩn bị & vận chuyển tới kho'
      );
      setPrepareModalPO(null);
      fetchSupplierOrders();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể cập nhật trạng thái chuẩn bị hàng');
    } finally {
      setPrepareSubmitting(false);
    }
  };

  // ── Mở Modal Giao hàng & Chứng từ (Bước 2.3) ──
  const openDeliverModal = (po) => {
    if (invoicePreviewUrl && invoicePreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(invoicePreviewUrl);
    }
    setInvoiceNumber(po.SoHoaDonNCC || '');
    setInvoiceFile(null);
    setInvoicePreviewUrl('');
    setDeliverNote(po.GhiChuNCC || '');
    setDeliverModalPO(po);
  };

  const handleSelectInvoiceFile = (file) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Ảnh chứng từ vượt quá dung lượng tối đa 10MB');
      return;
    }
    if (invoicePreviewUrl && invoicePreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(invoicePreviewUrl);
    }
    setInvoiceFile(file);
    if (file.type.startsWith('image/')) {
      setInvoicePreviewUrl(URL.createObjectURL(file));
    } else {
      setInvoicePreviewUrl('');
    }
  };

  const handleSubmitDeliver = async (e) => {
    e.preventDefault();
    if (!deliverModalPO) return;

    const trimmedInvoice = invoiceNumber.trim();
    if (!trimmedInvoice) {
      toast.error('Vui lòng nhập Số hóa đơn / Phiếu giao hàng');
      return;
    }
    if (!invoiceFile) {
      toast.error('Vui lòng tải lên ảnh chụp hóa đơn / phiếu xuất kho');
      return;
    }

    const formData = new FormData();
    formData.append('SoHoaDonNCC', trimmedInvoice);
    formData.append('AnhHoaDonNCC', invoiceFile);
    if (deliverNote.trim()) {
      formData.append('GhiChuNCC', deliverNote.trim());
    }

    setDeliverSubmitting(true);
    try {
      const res = await api.put(
        `/supplier/orders/${deliverModalPO.MaDonDatHang}/deliver`,
        formData,
        {
          headers: { 'Content-Type': 'multipart/form-data' },
          timeout: 30000,
        }
      );
      toast.success(
        res.data?.message || 'Đã giao hàng & gửi chứng từ cho Kho SmartZone thành công'
      );
      setDeliverModalPO(null);
      setInvoiceFile(null);
      setInvoicePreviewUrl('');
      fetchSupplierOrders();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể gửi thông tin giao hàng & chứng từ');
    } finally {
      setDeliverSubmitting(false);
    }
  };

  const confirmModalTotal = (confirmModalPO?.ChiTiet || []).reduce((sum, item) => {
    const unitPrice = Number(confirmPrices[item.MaCT]) || 0;
    return sum + unitPrice * (Number(item.SoLuongDat) || 0);
  }, 0);

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
      {/* ── Partner Header Strip (B2B Identity, no gradient) ── */}
      <div className="bg-surface-card border border-line rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-brand-50 border border-brand-200 text-brand-700 flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 space-y-1">
            <h2 className="font-display text-lg sm:text-xl font-bold text-ink tracking-tight truncate">
              {supplierInfo?.TenNhaCungCap || 'Đơn vị Nhà cung cấp'}
            </h2>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted">
              {supplierInfo?.EmailNCC && (
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
                  {supplierInfo.EmailNCC}
                </span>
              )}
              {supplierInfo?.SoDienThoaiNCC && (
                <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                  <Phone className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
                  {supplierInfo.SoDienThoaiNCC}
                </span>
              )}
              {supplierInfo?.DiaChiNCC && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
                  {supplierInfo.DiaChiNCC}
                </span>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={fetchSupplierOrders}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 px-4 min-h-[40px] rounded-xl bg-surface-card hover:bg-surface-subtle border border-line hover:border-line-strong text-ink-secondary text-xs font-semibold transition-colors cursor-pointer shrink-0 disabled:opacity-60 self-start md:self-auto"
        >
          <RefreshCw className={`w-4 h-4 text-brand-700 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Làm mới đơn hàng
        </button>
      </div>

      {/* ── Unified 4-Stage KPI Strip theo luồng xử lý PO ── */}
      <div className="bg-line gap-px border border-line rounded-2xl grid grid-cols-2 lg:grid-cols-4 overflow-hidden">
        <button
          type="button"
          onClick={() => setActiveStatus('ChoNCCXacNhan')}
          className={`text-left p-4 transition-colors cursor-pointer ${
            activeStatus === 'ChoNCCXacNhan'
              ? 'bg-status-warning-bg'
              : 'bg-surface-card hover:bg-surface-subtle/70'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-ink-muted">Chờ xác nhận</span>
            <Clock className="w-4 h-4 text-status-warning shrink-0" aria-hidden="true" />
          </div>
          <p className="font-display text-2xl font-extrabold text-ink mt-1.5 tabular-nums">
            {summary.ChoNCCXacNhan}
          </p>
          <p className="text-xs text-status-warning-text font-medium mt-0.5">
            Cần xác nhận báo giá
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveStatus('NCCDaXacNhan')}
          className={`text-left p-4 transition-colors cursor-pointer ${
            activeStatus === 'NCCDaXacNhan'
              ? 'bg-brand-50'
              : 'bg-surface-card hover:bg-surface-subtle/70'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-ink-muted">Đã xác nhận</span>
            <CheckCircle2 className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
          </div>
          <p className="font-display text-2xl font-extrabold text-ink mt-1.5 tabular-nums">
            {summary.NCCDaXacNhan}
          </p>
          <p className="text-xs text-brand-700 font-medium mt-0.5">
            Sẵn sàng chuẩn bị hàng
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveStatus('NCCDangGiao')}
          className={`text-left p-4 transition-colors cursor-pointer ${
            activeStatus === 'NCCDangGiao'
              ? 'bg-status-info-bg'
              : 'bg-surface-card hover:bg-surface-subtle/70'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-ink-muted">Đang chuẩn bị &amp; giao</span>
            <Truck className="w-4 h-4 text-status-info shrink-0" aria-hidden="true" />
          </div>
          <p className="font-display text-2xl font-extrabold text-ink mt-1.5 tabular-nums">
            {summary.NCCDangGiao}
          </p>
          <p className="text-xs text-status-info-text font-medium mt-0.5">
            Cần gửi hóa đơn &amp; chứng từ
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveStatus('NCCDaGiaoKho')}
          className={`text-left p-4 transition-colors cursor-pointer ${
            activeStatus === 'NCCDaGiaoKho' || activeStatus === 'DaNhapKho'
              ? 'bg-status-success-bg'
              : 'bg-surface-card hover:bg-surface-subtle/70'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-ink-muted">Đã giao / Nhập kho</span>
            <PackageCheck className="w-4 h-4 text-status-success shrink-0" aria-hidden="true" />
          </div>
          <p className="font-display text-2xl font-extrabold text-ink mt-1.5 tabular-nums">
            {(summary.NCCDaGiaoKho || 0) + (summary.DaNhapKho || 0)}
          </p>
          <p className="text-xs text-status-success-text font-medium mt-0.5 tabular-nums">
            {summary.NCCDaGiaoKho} chờ kho kiểm · {summary.DaNhapKho} đã nhập
          </p>
        </button>
      </div>

      {/* ── Bộ lọc Trạng thái & Tìm kiếm ── */}
      <div className="bg-surface-card rounded-2xl border border-line p-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {STATUS_TABS.map((tab) => {
              const isActive = activeStatus === tab.id;
              const count = summary[tab.id] ?? 0;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveStatus(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-brand-700 text-white'
                      : 'bg-surface-subtle text-ink-secondary hover:bg-surface-hover border border-line'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                      isActive ? 'bg-white/20 text-white' : 'bg-surface-card text-ink-secondary'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full xl:w-64 shrink-0">
            <Search className="w-4 h-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm mã PO, SKU, sản phẩm, hóa đơn..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-surface-subtle/50 border border-line rounded-xl text-ink placeholder-ink-subtle focus:outline-none focus:bg-surface-card focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 transition-colors"
            />
          </div>
        </div>
      </div>

      {/* ── Danh sách Đơn đặt hàng ── */}
      {loading ? (
        <div className="bg-surface-card rounded-2xl border border-line py-16 flex flex-col items-center justify-center gap-3 text-ink-muted">
          <Loader2 className="w-7 h-7 animate-spin text-brand-700" aria-hidden="true" />
          <p className="text-sm font-medium">Đang tải danh sách đơn đặt hàng từ SmartZone...</p>
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-surface-card rounded-2xl border border-line py-16 px-4 text-center">
          <div className="w-12 h-12 mx-auto mb-3 rounded-xl bg-surface-subtle text-ink-subtle flex items-center justify-center">
            <ClipboardList className="w-6 h-6" aria-hidden="true" />
          </div>
          <h3 className="font-display text-base font-bold text-ink">Không có đơn đặt hàng nào</h3>
          <p className="text-sm text-ink-muted mt-1 max-w-md mx-auto">
            Hiện chưa có đơn đặt hàng phù hợp với bộ lọc. Khi SmartZone tạo đơn đặt hàng mới cho đơn
            vị của bạn, đơn sẽ hiển thị ngay tại đây.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {orders.map((po) => {
            const statusMeta = PO_STATUS_CONFIG[po.TrangThai] || { step: 0 };
            const currentStep = statusMeta.step;
            const stepTimestamps = {
              1: po.NgayTao ? formatDateTime(po.NgayTao) : '—',
              2: po.NgayXacNhan
                ? formatDateTime(po.NgayXacNhan)
                : currentStep === 1
                ? 'Chờ xác nhận'
                : '—',
              3:
                currentStep >= 4
                  ? 'Đã hoàn tất vận chuyển'
                  : currentStep === 3
                  ? 'Đang chuẩn bị & giao'
                  : 'Chưa thực hiện',
              4: po.NgayGiaoKho
                ? formatDateTime(po.NgayGiaoKho)
                : po.TrangThai === 'DaNhapKho'
                ? 'Kho đã nhập hàng'
                : 'Chưa giao kho',
            };

            return (
              <article
                key={po.MaDonDatHang}
                className="bg-surface-card rounded-2xl border border-line overflow-hidden"
              >
                {/* Header PO */}
                <div className="px-5 py-4 bg-surface-subtle/55 border-b border-line flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-ink text-white font-mono text-xs font-bold tracking-wide">
                      <ClipboardList className="w-3.5 h-3.5 text-brand-300" aria-hidden="true" />
                      {po.MaPO}
                    </span>
                    {renderStatusBadge(po.TrangThai)}
                    {po.TenAdminTao && (
                      <span className="text-xs text-ink-muted hidden sm:inline">
                        Người đặt: <strong className="font-semibold text-ink-secondary">{po.TenAdminTao}</strong>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-4 text-right tabular-nums">
                    <div>
                      <p className="text-xs text-ink-muted font-medium">
                        {po.SoMatHang} biến thể · {po.TongSoLuongDat} sản phẩm
                      </p>
                      <p className="font-display text-base font-extrabold text-brand-700">
                        {formatVND(po.TongGiaTri)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Thanh tiến trình 4 bước xử lý đơn PO kèm mốc thời gian (NgayTao -> NgayXacNhan -> NgayGiaoKho) */}
                {po.TrangThai !== 'TuChoi' && (
                  <div className="px-5 py-4 bg-surface-card border-b border-line-subtle">
                    <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      {WORKFLOW_STEPS.map((ws) => {
                        const isCompleted = currentStep > ws.step || po.TrangThai === 'DaNhapKho';
                        const isCurrent = currentStep === ws.step && po.TrangThai !== 'DaNhapKho';
                        const timestampLabel = stepTimestamps[ws.step];

                        return (
                          <li
                            key={ws.step}
                            className={`flex items-start gap-2.5 px-3 py-2.5 rounded-xl border transition-colors ${
                              isCompleted
                                ? 'bg-status-success-bg/60 border-status-success-border'
                                : isCurrent
                                ? 'bg-brand-50 border-brand-300'
                                : 'bg-surface-subtle/50 border-line-subtle'
                            }`}
                          >
                            <span
                              className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 tabular-nums ${
                                isCompleted
                                  ? 'bg-status-success text-white'
                                  : isCurrent
                                  ? 'bg-brand-700 text-white'
                                  : 'bg-line text-ink-muted'
                              }`}
                            >
                              {isCompleted ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : ws.step}
                            </span>
                            <div className="min-w-0 leading-snug">
                              <p
                                className={`text-xs font-bold truncate ${
                                  isCompleted
                                    ? 'text-status-success-text'
                                    : isCurrent
                                    ? 'text-brand-800'
                                    : 'text-ink-muted'
                                }`}
                              >
                                {ws.label}
                              </p>
                              <p
                                className={`text-[11px] mt-0.5 truncate tabular-nums ${
                                  isCompleted
                                    ? 'text-status-success-text/85 font-medium'
                                    : isCurrent
                                    ? 'text-brand-700 font-medium'
                                    : 'text-ink-subtle'
                                }`}
                              >
                                {timestampLabel}
                              </p>
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  </div>
                )}

                {/* Bảng chi tiết biến thể đặt hàng */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-surface-subtle/60 border-b border-line text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                        <th className="py-2.5 px-5">Sản phẩm / Biến thể</th>
                        <th className="py-2.5 px-4">Mã SKU</th>
                        <th className="py-2.5 px-4 text-center">SL đặt</th>
                        <th className="py-2.5 px-4 text-right">Đơn giá nhập</th>
                        <th className="py-2.5 px-5 text-right">Thành tiền</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line-subtle text-sm">
                      {(po.ChiTiet || []).map((item) => (
                        <tr key={item.MaCT} className="hover:bg-surface-subtle/40">
                          <td className="py-3 px-5">
                            <div className="flex items-center gap-3 min-w-[220px]">
                              <div className="w-11 h-11 rounded-xl border border-line bg-surface-subtle overflow-hidden shrink-0 flex items-center justify-center">
                                {item.Anh ? (
                                  <img
                                    src={formatImageUrl(item.Anh)}
                                    alt={item.TenSanPham}
                                    className="w-full h-full object-contain p-1"
                                  />
                                ) : (
                                  <Package className="w-5 h-5 text-ink-subtle" aria-hidden="true" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="font-semibold text-ink truncate max-w-[280px]">
                                  {item.TenSanPham}
                                </p>
                                <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                  {item.MauSac && (
                                    <span className="px-2 py-0.5 rounded-md bg-surface-subtle text-ink-secondary border border-line text-[11px] font-medium">
                                      {item.MauSac}
                                    </span>
                                  )}
                                  {item.DungLuong && (
                                    <span className="px-2 py-0.5 rounded-md bg-brand-50 text-brand-700 border border-brand-200 text-[11px] font-semibold">
                                      {item.DungLuong}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-ink-secondary bg-surface-subtle border border-line px-2 py-1 rounded-lg">
                              <Barcode className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
                              {item.MaSKU}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className="inline-flex items-center justify-center min-w-[36px] px-2.5 py-1 rounded-lg bg-surface-subtle font-bold text-ink text-xs tabular-nums">
                              {item.SoLuongDat}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-semibold text-ink-secondary whitespace-nowrap tabular-nums">
                            {formatVND(item.DonGiaNhap)}
                          </td>
                          <td className="py-3 px-5 text-right font-bold text-ink whitespace-nowrap tabular-nums">
                            {formatVND(item.ThanhTien)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Ghi chú & Khu vực Chứng từ giao hàng / Hóa đơn (Ảnh / PDF) */}
                {(po.GhiChuAdmin || po.GhiChuNCC || po.LyDoTuChoi || po.SoHoaDonNCC || po.AnhHoaDonNCC) && (
                  <div className="px-5 py-3.5 bg-surface-subtle/40 border-t border-line space-y-2.5 text-xs">
                    {(po.GhiChuAdmin || po.GhiChuNCC) && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {po.GhiChuAdmin && (
                          <div className="flex items-start gap-2 text-status-warning-text">
                            <AlertCircle className="w-4 h-4 text-status-warning shrink-0 mt-0.5" aria-hidden="true" />
                            <div>
                              <span className="font-bold">Yêu cầu từ SmartZone: </span>
                              <span>{po.GhiChuAdmin}</span>
                            </div>
                          </div>
                        )}
                        {po.GhiChuNCC && (
                          <div className="flex items-start gap-2 text-ink-secondary">
                            <FileText className="w-4 h-4 text-brand-700 shrink-0 mt-0.5" aria-hidden="true" />
                            <div>
                              <span className="font-bold text-ink">Ghi chú Nhà cung cấp: </span>
                              <span>{po.GhiChuNCC}</span>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {po.LyDoTuChoi && (
                      <div className="flex items-start gap-2 p-3 rounded-xl bg-status-danger-bg border border-status-danger-border text-status-danger-text">
                        <XCircle className="w-4 h-4 text-status-danger shrink-0 mt-0.5" aria-hidden="true" />
                        <div>
                          <span className="font-bold">Lý do từ chối đơn: </span>
                          <span>{po.LyDoTuChoi}</span>
                        </div>
                      </div>
                    )}

                    {(po.SoHoaDonNCC || po.AnhHoaDonNCC) && (
                      <div className="pt-2.5 border-t border-line-subtle flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-status-success-bg border border-status-success-border text-status-success flex items-center justify-center shrink-0">
                            {isPdfDocumentUrl(po.AnhHoaDonNCC) ? (
                              <FileText className="w-4 h-4" aria-hidden="true" />
                            ) : (
                              <ImageIcon className="w-4 h-4" aria-hidden="true" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-ink">
                              Chứng từ giao hàng / Hóa đơn NCC
                            </p>
                            <p className="text-ink-muted">
                              Số chứng từ:{' '}
                              <strong className="font-mono text-ink">{po.SoHoaDonNCC || '—'}</strong>
                              {po.AnhHoaDonNCC && (
                                <span className="ml-2 text-[11px] font-semibold text-status-success-text">
                                  · {isPdfDocumentUrl(po.AnhHoaDonNCC) ? 'Tệp PDF' : 'Hình ảnh hóa đơn'}
                                </span>
                              )}
                            </p>
                          </div>
                        </div>

                        {po.AnhHoaDonNCC && (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewDocument({
                                maPO: po.MaPO,
                                soHoaDon: po.SoHoaDonNCC,
                                url: formatImageUrl(po.AnhHoaDonNCC),
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3.5 min-h-[36px] rounded-xl bg-surface-card border border-brand-200 text-brand-700 hover:bg-brand-700 hover:text-white font-semibold transition-colors cursor-pointer shrink-0"
                          >
                            {isPdfDocumentUrl(po.AnhHoaDonNCC) ? (
                              <>
                                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                                Xem chứng từ PDF
                              </>
                            ) : (
                              <>
                                <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                                Xem ảnh hóa đơn
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Footer Thao tác tuần tự */}
                <div className="px-5 py-3.5 bg-surface-card border-t border-line flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-ink-muted">
                    {po.TrangThai === 'ChoNCCXacNhan' && (
                      <span className="inline-flex items-center gap-1.5 text-status-warning-text font-medium">
                        <AlertCircle className="w-4 h-4 text-status-warning shrink-0" aria-hidden="true" />
                        Kiểm tra số lượng &amp; xác nhận đơn giá thực tế (không vượt quá giá gốc PO).
                      </span>
                    )}
                    {po.TrangThai === 'NCCDaXacNhan' && (
                      <span className="inline-flex items-center gap-1.5 text-brand-800 font-medium">
                        <CheckCircle2 className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                        Đơn đã xác nhận. Bấm &ldquo;Chuẩn bị hàng&rdquo; khi bắt đầu đóng gói &amp; vận chuyển tới kho.
                      </span>
                    )}
                    {po.TrangThai === 'NCCDangGiao' && (
                      <span className="inline-flex items-center gap-1.5 text-status-info-text font-medium">
                        <Truck className="w-4 h-4 text-status-info shrink-0" aria-hidden="true" />
                        Đang vận chuyển tới kho SmartZone. Tải lên ảnh hoặc PDF hóa đơn khi bàn giao.
                      </span>
                    )}
                    {po.TrangThai === 'NCCDaGiaoKho' && (
                      <span className="inline-flex items-center gap-1.5 text-accent-700 font-medium">
                        <Package className="w-4 h-4 text-accent-600 shrink-0" aria-hidden="true" />
                        Đã gửi chứng từ cho Kho SmartZone. Đang chờ nhân viên kho kiểm đếm &amp; nhập kho.
                      </span>
                    )}
                    {po.TrangThai === 'DaNhapKho' && (
                      <span className="inline-flex items-center gap-1.5 text-status-success-text font-semibold">
                        <PackageCheck className="w-4 h-4 text-status-success shrink-0" aria-hidden="true" />
                        Hoàn tất — Kho SmartZone đã kiểm đếm và nhập kho thành công.
                      </span>
                    )}
                    {po.TrangThai === 'TuChoi' && (
                      <span className="inline-flex items-center gap-1.5 text-status-danger-text font-semibold">
                        <XCircle className="w-4 h-4 text-status-danger shrink-0" aria-hidden="true" />
                        Đơn đặt hàng đã bị từ chối.
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {po.TrangThai === 'ChoNCCXacNhan' && (
                      <>
                        <button
                          type="button"
                          onClick={() => openRejectModal(po)}
                          className="inline-flex items-center gap-1.5 px-4 min-h-[38px] rounded-xl border border-status-danger-border bg-status-danger-bg hover:bg-red-100 text-status-danger-text text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                        >
                          <XCircle className="w-4 h-4" aria-hidden="true" />
                          Từ chối đơn
                        </button>
                        <button
                          type="button"
                          onClick={() => openConfirmModal(po)}
                          className="inline-flex items-center gap-2 px-4 min-h-[38px] rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          Xác nhận đơn
                          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </>
                    )}

                    {po.TrangThai === 'NCCDaXacNhan' && (
                      <button
                        type="button"
                        onClick={() => openPrepareModal(po)}
                        className="inline-flex items-center gap-2 px-4 min-h-[38px] rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                      >
                        <Truck className="w-4 h-4" aria-hidden="true" />
                        Chuẩn bị hàng
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}

                    {po.TrangThai === 'NCCDangGiao' && (
                      <button
                        type="button"
                        onClick={() => openDeliverModal(po)}
                        className="inline-flex items-center gap-2 px-4 min-h-[38px] rounded-xl bg-status-success hover:bg-status-success-strong text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                      >
                        <Upload className="w-4 h-4" aria-hidden="true" />
                        Giao hàng &amp; Đính kèm chứng từ
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          MODAL 1: XÁC NHẬN ĐƠN & CẬP NHẬT BÁO GIÁ THỰC TẾ
         ════════════════════════════════════════════════════════════════════════ */}
      {confirmModalPO &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/55 animate-backdrop-in"
            onClick={() => !confirmSubmitting && setConfirmModalPO(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
              className="bg-surface-card rounded-2xl border border-line shadow-modal w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden animate-modal-in"
            >
              <div className="px-6 py-4 border-b border-line flex items-center justify-between bg-surface-card">
                <div>
                  <h3 className="font-display text-base font-bold text-ink">
                    Xác nhận đơn đặt hàng {confirmModalPO.MaPO}
                  </h3>
                  <p className="text-xs text-ink-muted mt-0.5">
                    Chỉ được giữ nguyên hoặc giảm giá chiết khấu so với đơn đặt hàng
                  </p>
                </div>
                <button
                  type="button"
                  disabled={confirmSubmitting}
                  onClick={() => !confirmSubmitting && setConfirmModalPO(null)}
                  aria-label="Đóng modal xác nhận đơn"
                  className="p-2 rounded-xl text-ink-subtle hover:text-ink hover:bg-surface-subtle cursor-pointer disabled:opacity-50"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

            <form onSubmit={handleSubmitConfirm} className="flex flex-col flex-1 overflow-hidden">
              <div className="p-6 overflow-y-auto space-y-4">
                <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-status-warning-bg border border-status-warning-border text-xs text-status-warning-text">
                  <AlertCircle className="w-4 h-4 text-status-warning shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="font-medium leading-relaxed">
                    Lưu ý báo giá: <strong>Chỉ được giữ nguyên hoặc giảm giá chiết khấu so với đơn đặt hàng</strong> (không được nhập cao hơn đơn giá gốc trên PO).
                  </p>
                </div>

                <div className="border border-line rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="bg-surface-subtle/70 border-b border-line text-[11px] font-bold uppercase text-ink-muted">
                          <th className="py-2.5 px-4">Biến thể sản phẩm</th>
                          <th className="py-2.5 px-3 text-center">SL đặt</th>
                          <th className="py-2.5 px-4 text-right">Đơn giá thực tế (VNĐ)</th>
                          <th className="py-2.5 px-4 text-right">Thành tiền</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line-subtle">
                        {(confirmModalPO.ChiTiet || []).map((item) => {
                          const val = confirmPrices[item.MaCT] ?? '';
                          const numVal = Number(val) || 0;
                          const poOriginalPrice = Number(item.DonGiaNhap) || 0;
                          const isOverOriginal = poOriginalPrice > 0 && numVal > poOriginalPrice;
                          const subTotal = numVal * (Number(item.SoLuongDat) || 0);
                          return (
                            <tr key={item.MaCT}>
                              <td className="py-3 px-4">
                                <p className="font-semibold text-ink">{item.TenSanPham}</p>
                                <p className="text-xs text-ink-muted font-mono">
                                  {item.MaSKU}
                                  {item.MauSac ? ` · ${item.MauSac}` : ''}
                                  {item.DungLuong ? ` · ${item.DungLuong}` : ''}
                                </p>
                              </td>
                              <td className="py-3 px-3 text-center font-bold text-ink tabular-nums">
                                {item.SoLuongDat}
                              </td>
                              <td className="py-3 px-4 text-right">
                                <div className="inline-flex flex-col items-end gap-1">
                                  <input
                                    type="number"
                                    min={poOriginalPrice > 0 ? Math.min(1000, poOriginalPrice) : 1}
                                    max={poOriginalPrice > 0 ? poOriginalPrice : undefined}
                                    step="any"
                                    required
                                    value={val}
                                    onChange={(e) =>
                                      setConfirmPrices((prev) => ({
                                        ...prev,
                                        [item.MaCT]: e.target.value,
                                      }))
                                    }
                                    className={`w-36 px-3 py-1.5 text-right text-sm font-semibold tabular-nums border rounded-lg focus:outline-none focus:ring-2 ${
                                      isOverOriginal
                                        ? 'border-status-danger text-status-danger-text focus:border-status-danger focus:ring-status-danger/15'
                                        : 'border-line-strong focus:border-brand-600 focus:ring-brand-600/15'
                                    }`}
                                  />
                                  <span className="text-[11px] text-ink-muted tabular-nums">
                                    Giá PO tối đa: <strong className="text-ink">{formatVND(poOriginalPrice)}</strong>
                                  </span>
                                </div>
                              </td>
                              <td className="py-3 px-4 text-right font-bold text-status-success-text whitespace-nowrap tabular-nums">
                                {formatVND(subTotal)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-status-success-bg border border-status-success-border">
                  <span className="text-sm font-bold text-status-success-text">
                    Tổng giá trị đơn sau báo giá:
                  </span>
                  <span className="font-display text-lg font-extrabold text-status-success-text tabular-nums">
                    {formatVND(confirmModalTotal)}
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-ink-secondary mb-1.5">
                    Ghi chú xác nhận gửi SmartZone (tùy chọn)
                  </label>
                  <textarea
                    rows={3}
                    value={confirmNote}
                    onChange={(e) => setConfirmNote(e.target.value)}
                    placeholder="Nhập ghi chú xác nhận tình trạng hàng và thời gian xuất giao..."
                    className="w-full px-3.5 py-2.5 text-sm border border-line rounded-xl text-ink placeholder-ink-subtle focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
                  />
                </div>
              </div>

              <div className="px-6 py-4 border-t border-line bg-surface-subtle/50 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={confirmSubmitting}
                  onClick={() => setConfirmModalPO(null)}
                  className="px-4 min-h-[40px] rounded-xl border border-line bg-surface-card text-ink-secondary text-sm font-semibold hover:bg-surface-subtle cursor-pointer disabled:opacity-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={confirmSubmitting}
                  className="inline-flex items-center gap-2 px-5 min-h-[40px] rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-sm font-bold disabled:opacity-60 cursor-pointer"
                >
                  {confirmSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  )}
                  Xác nhận đơn hàng
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          MODAL 1B: TỪ CHỐI ĐƠN ĐẶT HÀNG
         ════════════════════════════════════════════════════════════════════════ */}
      {rejectModalPO &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/55 animate-backdrop-in"
            onClick={() => !rejectSubmitting && setRejectModalPO(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
              className="bg-surface-card rounded-2xl border border-line shadow-modal w-full max-w-lg overflow-hidden animate-modal-in"
            >
              <div className="px-6 py-4 border-b border-line flex items-center justify-between bg-status-danger-bg/60">
                <div>
                  <h3 className="font-display text-base font-bold text-ink">
                    Từ chối đơn đặt hàng {rejectModalPO.MaPO}
                  </h3>
                  <p className="text-xs text-ink-muted mt-0.5">
                    Vui lòng nêu rõ lý do từ chối để bộ phận mua hàng SmartZone nắm thông tin
                  </p>
                </div>
                <button
                  type="button"
                  disabled={rejectSubmitting}
                  onClick={() => !rejectSubmitting && setRejectModalPO(null)}
                  aria-label="Đóng modal từ chối"
                  className="p-2 rounded-xl text-ink-subtle hover:text-ink hover:bg-surface-subtle cursor-pointer disabled:opacity-50"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

            <form onSubmit={handleSubmitReject}>
              <div className="p-6 space-y-4">
                <div className="p-3.5 rounded-xl bg-status-danger-bg border border-status-danger-border text-xs text-status-danger-text space-y-1 tabular-nums">
                  <p className="font-bold">
                    Đơn {rejectModalPO.MaPO} · {rejectModalPO.SoMatHang} biến thể (
                    {rejectModalPO.TongSoLuongDat} sản phẩm)
                  </p>
                  <p>
                    Tổng giá trị dự kiến: <strong>{formatVND(rejectModalPO.TongGiaTri)}</strong>
                  </p>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold text-ink-secondary">
                      Lý do từ chối đơn <span className="text-status-danger">*</span>
                    </label>
                    <span className="text-[11px] text-ink-subtle font-medium tabular-nums">
                      {rejectReason.length}/255
                    </span>
                  </div>
                  <textarea
                    rows={3}
                    required
                    maxLength={255}
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Nhập lý do từ chối đơn đặt hàng..."
                    className="w-full px-3.5 py-2.5 text-sm border border-line rounded-xl text-ink placeholder-ink-subtle focus:outline-none focus:border-status-danger focus:ring-2 focus:ring-status-danger/15"
                  />
                </div>
              </div>

              <div className="px-6 py-4 border-t border-line bg-surface-subtle/50 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={rejectSubmitting}
                  onClick={() => setRejectModalPO(null)}
                  className="px-4 min-h-[40px] rounded-xl border border-line bg-surface-card text-ink-secondary text-sm font-semibold hover:bg-surface-subtle cursor-pointer disabled:opacity-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={rejectSubmitting}
                  className="inline-flex items-center gap-2 px-5 min-h-[40px] rounded-xl bg-status-danger hover:bg-status-danger-strong text-white text-sm font-bold disabled:opacity-60 cursor-pointer"
                >
                  {rejectSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <XCircle className="w-4 h-4" aria-hidden="true" />
                  )}
                  Xác nhận từ chối
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          MODAL 2: CHUẨN BỊ & VẬN CHUYỂN HÀNG TỚI KHO SMARTZONE
         ════════════════════════════════════════════════════════════════════════ */}
      {prepareModalPO &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/55 animate-backdrop-in"
            onClick={() => !prepareSubmitting && setPrepareModalPO(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
              className="bg-surface-card rounded-2xl border border-line shadow-modal w-full max-w-lg overflow-hidden animate-modal-in"
            >
              <div className="px-6 py-4 border-b border-line flex items-center justify-between bg-surface-card">
                <div>
                  <h3 className="font-display text-base font-bold text-ink">
                    Chuẩn bị &amp; Vận chuyển {prepareModalPO.MaPO}
                  </h3>
                  <p className="text-xs text-ink-muted mt-0.5">
                    Chuyển trạng thái sang &ldquo;Đang chuẩn bị &amp; vận chuyển tới kho SmartZone&rdquo;
                  </p>
                </div>
                <button
                  type="button"
                  disabled={prepareSubmitting}
                  onClick={() => !prepareSubmitting && setPrepareModalPO(null)}
                  aria-label="Đóng modal chuẩn bị hàng"
                  className="p-2 rounded-xl text-ink-subtle hover:text-ink hover:bg-surface-subtle cursor-pointer disabled:opacity-50"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

            <form onSubmit={handleSubmitPrepare}>
              <div className="p-6 space-y-4">
                <div className="p-3.5 rounded-xl bg-brand-50 border border-brand-200 text-xs text-brand-800 space-y-1 tabular-nums">
                  <p className="font-bold">
                    Đơn {prepareModalPO.MaPO} · {prepareModalPO.SoMatHang} biến thể (
                    {prepareModalPO.TongSoLuongDat} sản phẩm)
                  </p>
                  <p>
                    Tổng giá trị: <strong>{formatVND(prepareModalPO.TongGiaTri)}</strong>
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-ink-secondary mb-1.5">
                    Ghi chú vận chuyển / dự kiến giao kho (tùy chọn)
                  </label>
                  <textarea
                    rows={3}
                    value={prepareNote}
                    onChange={(e) => setPrepareNote(e.target.value)}
                    placeholder="Nhập thông tin đóng kiện và thời gian giao kho dự kiến..."
                    className="w-full px-3.5 py-2.5 text-sm border border-line rounded-xl text-ink placeholder-ink-subtle focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
                  />
                </div>
              </div>

              <div className="px-6 py-4 border-t border-line bg-surface-subtle/50 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={prepareSubmitting}
                  onClick={() => setPrepareModalPO(null)}
                  className="px-4 min-h-[40px] rounded-xl border border-line bg-surface-card text-ink-secondary text-sm font-semibold hover:bg-surface-subtle cursor-pointer disabled:opacity-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={prepareSubmitting}
                  className="inline-flex items-center gap-2 px-5 min-h-[40px] rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-sm font-bold disabled:opacity-60 cursor-pointer"
                >
                  {prepareSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Truck className="w-4 h-4" aria-hidden="true" />
                  )}
                  Bắt đầu chuẩn bị &amp; giao hàng
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          MODAL 3: GIAO HÀNG & ĐÍNH KÈM CHỨNG TỪ (SoHoaDonNCC + AnhHoaDonNCC)
         ════════════════════════════════════════════════════════════════════════ */}
      {deliverModalPO &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/55 animate-backdrop-in"
            onClick={() => !deliverSubmitting && setDeliverModalPO(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
              className="bg-surface-card rounded-2xl border border-line shadow-modal w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden animate-modal-in"
            >
              <div className="px-6 py-4 border-b border-line flex items-center justify-between bg-surface-card">
                <div>
                  <h3 className="font-display text-base font-bold text-ink">
                    Giao hàng &amp; Gửi chứng từ — {deliverModalPO.MaPO}
                  </h3>
                  <p className="text-xs text-ink-muted mt-0.5">
                    Nhập Số hóa đơn và tải lên ảnh chụp hoặc tệp PDF hóa đơn / phiếu xuất kho
                  </p>
                </div>
                <button
                  type="button"
                  disabled={deliverSubmitting}
                  onClick={() => !deliverSubmitting && setDeliverModalPO(null)}
                  aria-label="Đóng modal giao hàng"
                  className="p-2 rounded-xl text-ink-subtle hover:text-ink hover:bg-surface-subtle cursor-pointer disabled:opacity-50"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

            <form onSubmit={handleSubmitDeliver} className="flex flex-col flex-1 overflow-hidden">
              <div className="p-6 overflow-y-auto space-y-4">
                <div>
                  <label className="block text-xs font-bold text-ink-secondary mb-1.5">
                    Số hóa đơn / Phiếu giao hàng <span className="text-status-danger">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    placeholder="HD-2026-00089 hoặc PGH-SMARTZONE-01"
                    className="w-full px-3.5 py-2.5 text-sm font-mono font-medium border border-line rounded-xl text-ink placeholder-ink-subtle focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-ink-secondary mb-1.5">
                    Chứng từ hóa đơn / Phiếu xuất kho (Ảnh hoặc PDF){' '}
                    <span className="text-status-danger">*</span>
                  </label>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,.pdf"
                    onChange={(e) => handleSelectInvoiceFile(e.target.files?.[0])}
                    className="hidden"
                  />

                  {!invoiceFile ? (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full py-8 px-4 border-2 border-dashed border-line-strong hover:border-brand-600 bg-surface-subtle/50 hover:bg-brand-50/40 rounded-xl flex flex-col items-center justify-center gap-2 text-ink-muted transition-colors cursor-pointer"
                    >
                      <div className="w-11 h-11 rounded-xl bg-brand-50 border border-brand-200 text-brand-700 flex items-center justify-center">
                        <Upload className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <p className="text-sm font-bold text-ink">
                        Nhấn để chọn ảnh hoặc tệp PDF hóa đơn
                      </p>
                      <p className="text-xs text-ink-subtle">
                        Hỗ trợ JPG, PNG, WEBP hoặc PDF (tối đa 10MB)
                      </p>
                    </button>
                  ) : (
                    <div className="border border-status-success-border bg-status-success-bg/50 rounded-xl p-3 space-y-3">
                      {invoicePreviewUrl ? (
                        <div className="rounded-lg overflow-hidden bg-surface-card border border-line max-h-56 flex items-center justify-center">
                          <img
                            src={invoicePreviewUrl}
                            alt="Xem trước hóa đơn"
                            className="max-h-56 object-contain"
                          />
                        </div>
                      ) : (
                        <div className="flex items-center gap-2.5 p-3 rounded-lg bg-surface-card border border-line">
                          <FileText className="w-5 h-5 text-status-danger shrink-0" aria-hidden="true" />
                          <span className="text-xs font-semibold text-ink truncate">
                            {invoiceFile.name}
                          </span>
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-ink-secondary truncate font-medium tabular-nums">
                          {invoiceFile.name} ({(invoiceFile.size / 1024 / 1024).toFixed(2)} MB)
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="px-2.5 py-1 rounded-lg bg-surface-card border border-line text-ink-secondary font-semibold hover:bg-surface-subtle cursor-pointer"
                          >
                            Đổi tệp
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setInvoiceFile(null);
                              setInvoicePreviewUrl('');
                              if (fileInputRef.current) fileInputRef.current.value = '';
                            }}
                            className="px-2.5 py-1 rounded-lg bg-status-danger-bg text-status-danger-text font-semibold hover:bg-red-100 cursor-pointer"
                          >
                            Xóa
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-ink-secondary mb-1.5">
                    Ghi chú bàn giao kho (tùy chọn)
                  </label>
                  <textarea
                    rows={2}
                    value={deliverNote}
                    onChange={(e) => setDeliverNote(e.target.value)}
                    placeholder="Nhập ghi chú bàn giao số kiện hàng và chứng từ..."
                    className="w-full px-3.5 py-2.5 text-sm border border-line rounded-xl text-ink placeholder-ink-subtle focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
                  />
                </div>
              </div>

              <div className="px-6 py-4 border-t border-line bg-surface-subtle/50 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={deliverSubmitting}
                  onClick={() => setDeliverModalPO(null)}
                  className="px-4 min-h-[40px] rounded-xl border border-line bg-surface-card text-ink-secondary text-sm font-semibold hover:bg-surface-subtle cursor-pointer disabled:opacity-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={deliverSubmitting}
                  className="inline-flex items-center gap-2 px-5 min-h-[40px] rounded-xl bg-status-success hover:bg-status-success-strong text-white text-sm font-bold disabled:opacity-60 cursor-pointer"
                >
                  {deliverSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <PackageCheck className="w-4 h-4" aria-hidden="true" />
                  )}
                  Xác nhận đã giao &amp; gửi chứng từ
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          LIGHTBOX / MODAL XEM CHỨNG TỪ / HÓA ĐƠN (ẢNH HOẶC PDF)
         ════════════════════════════════════════════════════════════════════════ */}
      {previewDocument &&
        (() => {
          const isPdf = isPdfDocumentUrl(previewDocument.url);
          return createPortal(
            <div
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/80 animate-backdrop-in"
              onClick={() => setPreviewDocument(null)}
            >
              <div
                role="dialog"
                aria-modal="true"
                className={`bg-surface-card rounded-2xl shadow-modal w-full overflow-hidden animate-modal-in ${
                  isPdf ? 'max-w-4xl' : 'max-w-3xl'
                }`}
                onClick={(e) => e.stopPropagation()}
              >
              <div className="px-5 py-3.5 bg-ink text-white flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h4 className="font-display text-sm font-bold truncate">
                    Chứng từ đơn {previewDocument.maPO}
                  </h4>
                  {previewDocument.soHoaDon && (
                    <p className="text-xs text-slate-300">
                      Số hóa đơn: <strong className="font-mono">{previewDocument.soHoaDon}</strong>
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={previewDocument.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    Mở tab mới
                  </a>
                  <button
                    type="button"
                    onClick={() => setPreviewDocument(null)}
                    aria-label="Đóng xem chứng từ"
                    className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
              <div className="p-4 bg-ink flex flex-col items-center justify-center max-h-[82vh] overflow-auto">
                {isPdf ? (
                  <div className="w-full space-y-2">
                    <iframe
                      src={previewDocument.url}
                      title={`Chứng từ PDF ${previewDocument.maPO}`}
                      className="w-full h-[72vh] rounded-lg border border-line bg-surface-card"
                    />
                    <p className="text-xs text-slate-300 text-center">
                      Tệp chứng từ định dạng PDF — nếu trình duyệt không hiển thị trực tiếp, vui lòng bấm &ldquo;Mở tab mới&rdquo;.
                    </p>
                  </div>
                ) : (
                  <img
                    src={previewDocument.url}
                    alt={`Chứng từ ${previewDocument.maPO}`}
                    className="max-w-full max-h-[72vh] object-contain rounded-lg"
                  />
                )}
              </div>
            </div>
          </div>,
          document.body
        );
      })()}
    </div>
  );
};

export default SupplierOrdersPage;
