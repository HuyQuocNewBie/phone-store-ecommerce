import { useState, useEffect, useCallback, useRef } from 'react';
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
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    icon: Clock,
    step: 1,
  },
  NCCDaXacNhan: {
    label: 'Đã xác nhận',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    icon: CheckCircle2,
    step: 2,
  },
  NCCDangGiao: {
    label: 'Đang chuẩn bị & giao',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    icon: Truck,
    step: 3,
  },
  NCCDaGiaoKho: {
    label: 'Đã giao kho SmartZone',
    badgeClass: 'bg-cyan-50 text-cyan-700 border-cyan-200',
    icon: Package,
    step: 4,
  },
  DaNhapKho: {
    label: 'Kho đã nhập hàng',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    icon: PackageCheck,
    step: 5,
  },
  TuChoi: {
    label: 'Đã từ chối',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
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
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      {/* ── Banner Thông tin Nhà cung cấp ── */}
      <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 rounded-2xl p-5 sm:p-6 text-white shadow-lg shadow-emerald-600/15">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/15 backdrop-blur-xs text-xs font-semibold">
              <Building2 className="w-3.5 h-3.5" />
              <span>Cổng đối tác cung ứng SmartZone</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight truncate">
              {supplierInfo?.TenNhaCungCap || 'Đơn vị Nhà cung cấp'}
            </h2>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-emerald-50/95">
              {supplierInfo?.EmailNCC && (
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5" />
                  {supplierInfo.EmailNCC}
                </span>
              )}
              {supplierInfo?.SoDienThoaiNCC && (
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5" />
                  {supplierInfo.SoDienThoaiNCC}
                </span>
              )}
              {supplierInfo?.DiaChiNCC && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" />
                  {supplierInfo.DiaChiNCC}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={fetchSupplierOrders}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-sm font-semibold transition-all cursor-pointer shrink-0 disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Làm mới đơn hàng
          </button>
        </div>
      </div>

      {/* ── KPI Summary Cards theo luồng nghiệp vụ ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => setActiveStatus('ChoNCCXacNhan')}
          className={`text-left p-4 rounded-2xl border bg-white transition-all cursor-pointer ${
            activeStatus === 'ChoNCCXacNhan'
              ? 'border-amber-400 ring-2 ring-amber-100 shadow-sm'
              : 'border-slate-200 hover:border-amber-300'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500">1. Chờ xác nhận</span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-slate-900">{summary.ChoNCCXacNhan}</p>
          <p className="text-[11px] text-amber-600 font-medium mt-0.5">Cần xác nhận báo giá</p>
        </button>

        <button
          type="button"
          onClick={() => setActiveStatus('NCCDaXacNhan')}
          className={`text-left p-4 rounded-2xl border bg-white transition-all cursor-pointer ${
            activeStatus === 'NCCDaXacNhan'
              ? 'border-blue-400 ring-2 ring-blue-100 shadow-sm'
              : 'border-slate-200 hover:border-blue-300'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500">2. Đã xác nhận</span>
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-slate-900">{summary.NCCDaXacNhan}</p>
          <p className="text-[11px] text-blue-600 font-medium mt-0.5">Sẵn sàng chuẩn bị hàng</p>
        </button>

        <button
          type="button"
          onClick={() => setActiveStatus('NCCDangGiao')}
          className={`text-left p-4 rounded-2xl border bg-white transition-all cursor-pointer ${
            activeStatus === 'NCCDangGiao'
              ? 'border-indigo-400 ring-2 ring-indigo-100 shadow-sm'
              : 'border-slate-200 hover:border-indigo-300'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500">3. Đang chuẩn bị & giao</span>
            <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Truck className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-slate-900">{summary.NCCDangGiao}</p>
          <p className="text-[11px] text-indigo-600 font-medium mt-0.5">Cần gửi hóa đơn & chứng từ</p>
        </button>

        <button
          type="button"
          onClick={() => setActiveStatus('NCCDaGiaoKho')}
          className={`text-left p-4 rounded-2xl border bg-white transition-all cursor-pointer ${
            activeStatus === 'NCCDaGiaoKho' || activeStatus === 'DaNhapKho'
              ? 'border-emerald-400 ring-2 ring-emerald-100 shadow-sm'
              : 'border-slate-200 hover:border-emerald-300'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500">4. Đã giao / Nhập kho</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <PackageCheck className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-slate-900">
            {(summary.NCCDaGiaoKho || 0) + (summary.DaNhapKho || 0)}
          </p>
          <p className="text-[11px] text-emerald-600 font-medium mt-0.5">
            {summary.NCCDaGiaoKho} chờ kho kiểm · {summary.DaNhapKho} đã nhập
          </p>
        </button>
      </div>

      {/* ── Bộ lọc Trạng thái & Tìm kiếm ── */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-2xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0">
            {STATUS_TABS.map((tab) => {
              const isActive = activeStatus === tab.id;
              const count = summary[tab.id] ?? 0;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveStatus(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                    isActive
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200/80'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                      isActive ? 'bg-white/20 text-white' : 'bg-white text-slate-600'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-72 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm mã PO, SKU, sản phẩm, hóa đơn..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 transition-all"
            />
          </div>
        </div>
      </div>

      {/* ── Danh sách Đơn đặt hàng (PO) ── */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 py-16 flex flex-col items-center justify-center gap-3 text-slate-500">
          <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
          <p className="text-sm font-medium">Đang tải danh sách đơn đặt hàng từ SmartZone...</p>
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 py-16 px-4 text-center">
          <div className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
            <ClipboardList className="w-7 h-7" />
          </div>
          <h3 className="text-base font-bold text-slate-800">Không có đơn đặt hàng nào</h3>
          <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
            Hiện chưa có đơn đặt hàng phù hợp với bộ lọc. Khi SmartZone tạo đơn đặt hàng mới cho đơn
            vị của bạn, đơn sẽ hiển thị ngay tại đây.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {orders.map((po) => {
            const statusMeta = PO_STATUS_CONFIG[po.TrangThai] || { step: 0 };
            const currentStep = statusMeta.step;

            return (
              <div
                key={po.MaDonDatHang}
                className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden hover:border-emerald-200 transition-colors"
              >
                {/* Header PO */}
                <div className="px-5 py-4 bg-slate-50/70 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-900 text-white text-xs font-extrabold tracking-wide">
                      <ClipboardList className="w-3.5 h-3.5 text-emerald-400" />
                      {po.MaPO}
                    </span>
                    {renderStatusBadge(po.TrangThai)}
                    <span className="text-xs text-slate-500 font-medium">
                      Ngày tạo: <strong className="text-slate-700">{formatDateTime(po.NgayTao)}</strong>
                    </span>
                    {po.NgayXacNhan && (
                      <span className="text-xs text-slate-500 font-medium">
                        · Xác nhận: <strong className="text-slate-700">{formatDateTime(po.NgayXacNhan)}</strong>
                      </span>
                    )}
                    {po.NgayGiaoKho && (
                      <span className="text-xs text-slate-500 font-medium">
                        · Giao kho: <strong className="text-slate-700">{formatDateTime(po.NgayGiaoKho)}</strong>
                      </span>
                    )}
                    {po.TenAdminTao && (
                      <span className="text-xs text-slate-500 hidden sm:inline">
                        · Người đặt: <strong className="text-slate-700">{po.TenAdminTao}</strong>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-4 text-right">
                    <div>
                      <p className="text-[11px] text-slate-500 font-medium">
                        {po.SoMatHang} biến thể · {po.TongSoLuongDat} sản phẩm
                      </p>
                      <p className="text-base font-extrabold text-emerald-700">
                        {formatVND(po.TongGiaTri)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Progress Stepper 4 bước của Nhà cung cấp */}
                {po.TrangThai !== 'TuChoi' && (
                  <div className="px-5 py-3.5 bg-white border-b border-slate-100">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
                      {WORKFLOW_STEPS.map((ws) => {
                        const isCompleted = currentStep > ws.step || po.TrangThai === 'DaNhapKho';
                        const isCurrent = currentStep === ws.step;
                        return (
                          <div
                            key={ws.step}
                            className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                              isCompleted
                                ? 'bg-emerald-50/80 border-emerald-200 text-emerald-700'
                                : isCurrent
                                ? 'bg-blue-50/90 border-blue-300 text-blue-700 ring-1 ring-blue-100'
                                : 'bg-slate-50 border-slate-200/70 text-slate-400'
                            }`}
                          >
                            <span
                              className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                                isCompleted
                                  ? 'bg-emerald-600 text-white'
                                  : isCurrent
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-slate-200 text-slate-500'
                              }`}
                            >
                              {isCompleted ? <Check className="w-3 h-3" /> : ws.step}
                            </span>
                            <span className="truncate">{ws.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Bảng chi tiết biến thể đặt hàng */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50/60 border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="py-2.5 px-5">Sản phẩm / Biến thể</th>
                        <th className="py-2.5 px-4">Mã SKU</th>
                        <th className="py-2.5 px-4 text-center">SL đặt</th>
                        <th className="py-2.5 px-4 text-right">Đơn giá nhập</th>
                        <th className="py-2.5 px-5 text-right">Thành tiền</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {(po.ChiTiet || []).map((item) => (
                        <tr key={item.MaCT} className="hover:bg-slate-50/50">
                          <td className="py-3 px-5">
                            <div className="flex items-center gap-3 min-w-[220px]">
                              <div className="w-11 h-11 rounded-xl border border-slate-200 bg-slate-50 overflow-hidden shrink-0 flex items-center justify-center">
                                {item.Anh ? (
                                  <img
                                    src={formatImageUrl(item.Anh)}
                                    alt={item.TenSanPham}
                                    className="w-full h-full object-contain p-1"
                                  />
                                ) : (
                                  <Package className="w-5 h-5 text-slate-300" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-900 truncate max-w-[280px]">
                                  {item.TenSanPham}
                                </p>
                                <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                  {item.MauSac && (
                                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-medium">
                                      {item.MauSac}
                                    </span>
                                  )}
                                  {item.DungLuong && (
                                    <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[11px] font-medium">
                                      {item.DungLuong}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-slate-600 bg-slate-100 px-2 py-1 rounded-lg">
                              <Barcode className="w-3.5 h-3.5 text-slate-400" />
                              {item.MaSKU}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className="inline-flex items-center justify-center min-w-[36px] px-2.5 py-1 rounded-lg bg-slate-100 font-bold text-slate-800 text-xs">
                              {item.SoLuongDat}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-semibold text-slate-700 whitespace-nowrap">
                            {formatVND(item.DonGiaNhap)}
                          </td>
                          <td className="py-3 px-5 text-right font-bold text-slate-900 whitespace-nowrap">
                            {formatVND(item.ThanhTien)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Ghi chú & Chứng từ giao hàng (nếu có) */}
                {(po.GhiChuAdmin || po.GhiChuNCC || po.LyDoTuChoi || po.SoHoaDonNCC || po.AnhHoaDonNCC) && (
                  <div className="px-5 py-3.5 bg-slate-50/50 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    {po.GhiChuAdmin && (
                      <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/70">
                        <p className="font-bold text-amber-800 mb-0.5">Yêu cầu từ SmartZone:</p>
                        <p className="text-amber-900/90 leading-relaxed">{po.GhiChuAdmin}</p>
                      </div>
                    )}

                    {po.GhiChuNCC && (
                      <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200/70">
                        <p className="font-bold text-blue-800 mb-0.5">Ghi chú Nhà cung cấp:</p>
                        <p className="text-blue-900/90 leading-relaxed">{po.GhiChuNCC}</p>
                      </div>
                    )}

                    {po.LyDoTuChoi && (
                      <div className="md:col-span-2 p-3 rounded-xl bg-rose-50/80 border border-rose-200/80">
                        <p className="font-bold text-rose-800 mb-0.5">Lý do từ chối đơn:</p>
                        <p className="text-rose-900/90 leading-relaxed">{po.LyDoTuChoi}</p>
                      </div>
                    )}

                    {(po.SoHoaDonNCC || po.AnhHoaDonNCC) && (
                      <div className="md:col-span-2 p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/80 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                            <FileText className="w-4 h-4" />
                          </div>
                          <div>
                            <p className="font-bold text-emerald-900">
                              Chứng từ giao hàng / Hóa đơn NCC
                            </p>
                            <p className="text-emerald-700 font-semibold">
                              Số chứng từ: <span className="font-mono">{po.SoHoaDonNCC || '—'}</span>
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
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-emerald-200 text-emerald-700 hover:bg-emerald-600 hover:text-white font-semibold transition-colors cursor-pointer"
                          >
                            {isPdfDocumentUrl(po.AnhHoaDonNCC) ? (
                              <>
                                <FileText className="w-3.5 h-3.5" />
                                Xem chứng từ PDF
                              </>
                            ) : (
                              <>
                                <ImageIcon className="w-3.5 h-3.5" />
                                Xem ảnh hóa đơn
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Footer Thao tác tuần tự: Xác nhận đơn -> Chuẩn bị hàng -> Giao hàng & Đính kèm chứng từ */}
                <div className="px-5 py-3.5 bg-white border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-slate-500">
                    {po.TrangThai === 'ChoNCCXacNhan' && (
                      <span className="inline-flex items-center gap-1.5 text-amber-700 font-medium">
                        <AlertCircle className="w-4 h-4" />
                        Kiểm tra số lượng & cập nhật đơn giá báo giá thực tế trước khi xác nhận.
                      </span>
                    )}
                    {po.TrangThai === 'NCCDaXacNhan' && (
                      <span className="inline-flex items-center gap-1.5 text-blue-700 font-medium">
                        <CheckCircle2 className="w-4 h-4" />
                        Đơn đã xác nhận. Bấm "Chuẩn bị hàng" khi bắt đầu đóng gói & vận chuyển tới kho.
                      </span>
                    )}
                    {po.TrangThai === 'NCCDangGiao' && (
                      <span className="inline-flex items-center gap-1.5 text-indigo-700 font-medium">
                        <Truck className="w-4 h-4" />
                        Đang vận chuyển tới kho SmartZone. Đính kèm số & ảnh hóa đơn khi bàn giao.
                      </span>
                    )}
                    {po.TrangThai === 'NCCDaGiaoKho' && (
                      <span className="inline-flex items-center gap-1.5 text-cyan-700 font-medium">
                        <Package className="w-4 h-4" />
                        Đã gửi chứng từ cho Kho SmartZone. Đang chờ nhân viên kho kiểm đếm & nhập kho.
                      </span>
                    )}
                    {po.TrangThai === 'DaNhapKho' && (
                      <span className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold">
                        <PackageCheck className="w-4 h-4" />
                        Hoàn tất — Kho SmartZone đã kiểm đếm và nhập kho thành công.
                      </span>
                    )}
                    {po.TrangThai === 'TuChoi' && (
                      <span className="inline-flex items-center gap-1.5 text-rose-700 font-semibold">
                        <XCircle className="w-4 h-4" />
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
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs sm:text-sm font-bold transition-all cursor-pointer"
                        >
                          <XCircle className="w-4 h-4" />
                          Từ chối đơn
                        </button>
                        <button
                          type="button"
                          onClick={() => openConfirmModal(po)}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-sm shadow-emerald-600/20 transition-all cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          Xác nhận đơn
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}

                    {po.TrangThai === 'NCCDaXacNhan' && (
                      <button
                        type="button"
                        onClick={() => openPrepareModal(po)}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold shadow-sm shadow-indigo-600/20 transition-all cursor-pointer"
                      >
                        <Truck className="w-4 h-4" />
                        Chuẩn bị hàng
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {po.TrangThai === 'NCCDangGiao' && (
                      <button
                        type="button"
                        onClick={() => openDeliverModal(po)}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-bold shadow-sm shadow-teal-600/20 transition-all cursor-pointer"
                      >
                        <Upload className="w-4 h-4" />
                        Giao hàng & Đính kèm chứng từ
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          MODAL 1: XÁC NHẬN ĐƠN & CẬP NHẬT BÁO GIÁ THỰC TẾ
         ════════════════════════════════════════════════════════════════════════ */}
      {confirmModalPO && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Xác nhận đơn đặt hàng {confirmModalPO.MaPO}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Chỉ được giữ nguyên hoặc giảm giá chiết khấu so với đơn đặt hàng
                </p>
              </div>
              <button
                type="button"
                onClick={() => !confirmSubmitting && setConfirmModalPO(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitConfirm} className="flex flex-col flex-1 overflow-hidden">
              <div className="p-6 overflow-y-auto space-y-4">
                <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <p className="font-medium leading-relaxed">
                    Lưu ý báo giá: <strong>Chỉ được giữ nguyên hoặc giảm giá chiết khấu so với đơn đặt hàng</strong> (không được nhập cao hơn đơn giá gốc trên PO).
                  </p>
                </div>

                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                        <th className="py-2.5 px-4">Biến thể sản phẩm</th>
                        <th className="py-2.5 px-3 text-center">SL đặt</th>
                        <th className="py-2.5 px-4 text-right">Đơn giá thực tế (VNĐ)</th>
                        <th className="py-2.5 px-4 text-right">Thành tiền</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(confirmModalPO.ChiTiet || []).map((item) => {
                        const val = confirmPrices[item.MaCT] ?? '';
                        const numVal = Number(val) || 0;
                        const poOriginalPrice = Number(item.DonGiaNhap) || 0;
                        const isOverOriginal = poOriginalPrice > 0 && numVal > poOriginalPrice;
                        const subTotal = numVal * (Number(item.SoLuongDat) || 0);
                        return (
                          <tr key={item.MaCT}>
                            <td className="py-3 px-4">
                              <p className="font-semibold text-slate-900">{item.TenSanPham}</p>
                              <p className="text-xs text-slate-500">
                                {item.MaSKU}
                                {item.MauSac ? ` · ${item.MauSac}` : ''}
                                {item.DungLuong ? ` · ${item.DungLuong}` : ''}
                              </p>
                            </td>
                            <td className="py-3 px-3 text-center font-bold text-slate-800">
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
                                  className={`w-36 px-3 py-1.5 text-right text-sm font-semibold border rounded-lg focus:outline-none focus:ring-2 ${
                                    isOverOriginal
                                      ? 'border-rose-400 text-rose-700 focus:border-rose-500 focus:ring-rose-100'
                                      : 'border-slate-300 focus:border-emerald-500 focus:ring-emerald-100'
                                  }`}
                                />
                                <span className="text-[11px] text-slate-500">
                                  Giá PO tối đa: <strong>{formatVND(poOriginalPrice)}</strong>
                                </span>
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right font-bold text-emerald-700 whitespace-nowrap">
                              {formatVND(subTotal)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200">
                  <span className="text-sm font-bold text-emerald-900">
                    Tổng giá trị đơn sau báo giá:
                  </span>
                  <span className="text-lg font-extrabold text-emerald-700">
                    {formatVND(confirmModalTotal)}
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Ghi chú xác nhận gửi SmartZone (tùy chọn)
                  </label>
                  <textarea
                    rows={3}
                    value={confirmNote}
                    onChange={(e) => setConfirmNote(e.target.value)}
                    placeholder="Ví dụ: Đã kiểm tra đủ hàng trong kho, dự kiến xuất giao trong 24h..."
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                  />
                </div>
              </div>

              <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={confirmSubmitting}
                  onClick={() => setConfirmModalPO(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-600 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={confirmSubmitting}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-sm disabled:opacity-60 cursor-pointer"
                >
                  {confirmSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  Xác nhận đơn hàng
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          MODAL 1B: TỪ CHỐI ĐƠN ĐẶT HÀNG
         ════════════════════════════════════════════════════════════════════════ */}
      {rejectModalPO && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-rose-50/70">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Từ chối đơn đặt hàng {rejectModalPO.MaPO}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Vui lòng nêu rõ lý do từ chối để bộ phận mua hàng SmartZone nắm thông tin
                </p>
              </div>
              <button
                type="button"
                onClick={() => !rejectSubmitting && setRejectModalPO(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitReject}>
              <div className="p-6 space-y-4">
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-1">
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
                    <label className="block text-xs font-bold text-slate-700">
                      Lý do từ chối đơn <span className="text-rose-500">*</span>
                    </label>
                    <span className="text-[11px] text-slate-400 font-medium">
                      {rejectReason.length}/255
                    </span>
                  </div>
                  <textarea
                    rows={3}
                    required
                    maxLength={255}
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Ví dụ: Hết hàng biến thể yêu cầu, hoặc chưa thể đáp ứng tiến độ giao hàng..."
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-100"
                  />
                </div>
              </div>

              <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={rejectSubmitting}
                  onClick={() => setRejectModalPO(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-600 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={rejectSubmitting}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold shadow-sm disabled:opacity-60 cursor-pointer"
                >
                  {rejectSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <XCircle className="w-4 h-4" />
                  )}
                  Xác nhận từ chối
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          MODAL 2: CHUẨN BỊ & VẬN CHUYỂN HÀNG TỚI KHO SMARTZONE
         ════════════════════════════════════════════════════════════════════════ */}
      {prepareModalPO && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Chuẩn bị & Vận chuyển {prepareModalPO.MaPO}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Chuyển trạng thái sang "Đang chuẩn bị & vận chuyển tới kho SmartZone"
                </p>
              </div>
              <button
                type="button"
                onClick={() => !prepareSubmitting && setPrepareModalPO(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitPrepare}>
              <div className="p-6 space-y-4">
                <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-800 space-y-1">
                  <p className="font-bold">
                    Đơn {prepareModalPO.MaPO} · {prepareModalPO.SoMatHang} biến thể (
                    {prepareModalPO.TongSoLuongDat} sản phẩm)
                  </p>
                  <p>
                    Tổng giá trị: <strong>{formatVND(prepareModalPO.TongGiaTri)}</strong>
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Ghi chú vận chuyển / dự kiến giao kho (tùy chọn)
                  </label>
                  <textarea
                    rows={3}
                    value={prepareNote}
                    onChange={(e) => setPrepareNote(e.target.value)}
                    placeholder="Ví dụ: Đã đóng kiện xong, xe tải giao hàng dự kiến đến kho lúc 14:00..."
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  />
                </div>
              </div>

              <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={prepareSubmitting}
                  onClick={() => setPrepareModalPO(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-600 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={prepareSubmitting}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold shadow-sm disabled:opacity-60 cursor-pointer"
                >
                  {prepareSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Truck className="w-4 h-4" />
                  )}
                  Bắt đầu chuẩn bị & giao hàng
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          MODAL 3: GIAO HÀNG & ĐÍNH KÈM CHỨNG TỪ (SoHoaDonNCC + AnhHoaDonNCC)
         ════════════════════════════════════════════════════════════════════════ */}
      {deliverModalPO && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Giao hàng & Gửi chứng từ — {deliverModalPO.MaPO}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Bắt buộc nhập Số hóa đơn và tải lên ảnh chụp hóa đơn / phiếu xuất kho cho Kho SmartZone
                </p>
              </div>
              <button
                type="button"
                onClick={() => !deliverSubmitting && setDeliverModalPO(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitDeliver} className="flex flex-col flex-1 overflow-hidden">
              <div className="p-6 overflow-y-auto space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Số hóa đơn / Phiếu giao hàng (SoHoaDonNCC) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    placeholder="VD: HD-2026-00089 hoặc PGH-SMARTZONE-01"
                    className="w-full px-3.5 py-2.5 text-sm font-medium border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Ảnh chụp hóa đơn / Phiếu xuất kho (AnhHoaDonNCC){' '}
                    <span className="text-rose-500">*</span>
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
                      className="w-full py-8 px-4 border-2 border-dashed border-slate-300 hover:border-teal-500 bg-slate-50/70 hover:bg-teal-50/40 rounded-2xl flex flex-col items-center justify-center gap-2 text-slate-500 transition-all cursor-pointer"
                    >
                      <div className="w-11 h-11 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center">
                        <Upload className="w-5 h-5" />
                      </div>
                      <p className="text-sm font-bold text-slate-700">
                        Nhấn để chọn ảnh hóa đơn / phiếu giao hàng
                      </p>
                      <p className="text-xs text-slate-400">
                        Hỗ trợ JPG, PNG, WEBP hoặc PDF (tối đa 10MB)
                      </p>
                    </button>
                  ) : (
                    <div className="border border-teal-200 bg-teal-50/40 rounded-2xl p-3 space-y-3">
                      {invoicePreviewUrl ? (
                        <div className="relative rounded-xl overflow-hidden bg-white border border-slate-200 max-h-56 flex items-center justify-center">
                          <img
                            src={invoicePreviewUrl}
                            alt="Xem trước hóa đơn"
                            className="max-h-56 object-contain"
                          />
                        </div>
                      ) : (
                        <div className="flex items-center gap-2.5 p-3 rounded-xl bg-white border border-slate-200">
                          <FileText className="w-5 h-5 text-teal-600 shrink-0" />
                          <span className="text-xs font-semibold text-slate-700 truncate">
                            {invoiceFile.name}
                          </span>
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-slate-600 truncate font-medium">
                          {invoiceFile.name} ({(invoiceFile.size / 1024 / 1024).toFixed(2)} MB)
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer"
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
                            className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-600 font-semibold hover:bg-rose-100 cursor-pointer"
                          >
                            Xóa
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Ghi chú bàn giao kho (tùy chọn)
                  </label>
                  <textarea
                    rows={2}
                    value={deliverNote}
                    onChange={(e) => setDeliverNote(e.target.value)}
                    placeholder="Ví dụ: Đã giao đủ số kiện hàng kèm hóa đơn VAT bản gốc tại cửa kho..."
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                  />
                </div>
              </div>

              <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={deliverSubmitting}
                  onClick={() => setDeliverModalPO(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-600 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={deliverSubmitting}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold shadow-sm disabled:opacity-60 cursor-pointer"
                >
                  {deliverSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <PackageCheck className="w-4 h-4" />
                  )}
                  Xác nhận đã giao & gửi chứng từ
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          LIGHTBOX / MODAL XEM CHỨNG TỪ / HÓA ĐƠN (ẢNH HOẶC PDF)
         ════════════════════════════════════════════════════════════════════════ */}
      {previewDocument && (() => {
        const isPdf = isPdfDocumentUrl(previewDocument.url);
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/75 backdrop-blur-xs"
            onClick={() => setPreviewDocument(null)}
          >
            <div
              className={`bg-white rounded-2xl shadow-2xl w-full overflow-hidden ${
                isPdf ? 'max-w-4xl' : 'max-w-3xl'
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-extrabold text-slate-900">
                    Chứng từ đơn {previewDocument.maPO}
                  </h4>
                  {previewDocument.soHoaDon && (
                    <p className="text-xs text-slate-500">
                      Số hóa đơn: <strong className="font-mono">{previewDocument.soHoaDon}</strong>
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={previewDocument.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Mở tab mới
                  </a>
                  <button
                    type="button"
                    onClick={() => setPreviewDocument(null)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
              <div className="p-4 bg-slate-100 flex flex-col items-center justify-center max-h-[80vh] overflow-auto">
                {isPdf ? (
                  <div className="w-full space-y-2">
                    <iframe
                      src={previewDocument.url}
                      title={`Chứng từ PDF ${previewDocument.maPO}`}
                      className="w-full h-[70vh] rounded-lg border border-slate-200 bg-white shadow-sm"
                    />
                    <p className="text-[11px] text-slate-500 text-center">
                      Tệp chứng từ định dạng PDF — nếu trình duyệt không hiển thị trực tiếp, vui lòng bấm &ldquo;Mở tab mới&rdquo;.
                    </p>
                  </div>
                ) : (
                  <img
                    src={previewDocument.url}
                    alt={`Chứng từ ${previewDocument.maPO}`}
                    className="max-w-full max-h-[70vh] object-contain rounded-lg shadow-sm"
                  />
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export default SupplierOrdersPage;
