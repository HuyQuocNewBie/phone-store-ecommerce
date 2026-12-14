import { useState, useEffect, useCallback } from 'react';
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
  FileCheck2,
  Printer,
  ShieldCheck,
  Hash,
  UserCheck,
  Calendar,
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
    label: 'Đang giao hàng',
    badgeClass: 'bg-status-info-bg text-status-info-text border-status-info-border',
    icon: Truck,
    step: 2,
  },
  NCCDaGiaoKho: {
    label: 'Đã giao tới kho',
    badgeClass: 'bg-accent-50 text-accent-700 border-accent-200',
    icon: Package,
    step: 4,
  },
  DaNhapKho: {
    label: 'Đã nhập kho',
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

const getWorkflowSteps = (po) => {
  const status = po?.TrangThai;
  const confirmedDetail = po?.NgayXacNhan ? formatDateTime(po.NgayXacNhan) : 'Đã xác nhận';
  const deliveredDetail = po?.NgayGiaoKho ? formatDateTime(po.NgayGiaoKho) : 'Đã xuất chứng từ';

  if (status === 'ChoNCCXacNhan') {
    return [
      {
        step: 1,
        label: 'Chờ xác nhận',
        state: 'current',
        detail: po?.NgayTao ? formatDateTime(po.NgayTao) : 'Chờ phản hồi',
      },
      { step: 2, label: 'Chuẩn bị giao hàng', state: 'pending', detail: 'Chưa thực hiện' },
      { step: 3, label: 'Bàn giao kho & Chứng từ', state: 'pending', detail: 'Chưa thực hiện' },
      { step: 4, label: 'Kiểm đếm & Nhập kho', state: 'pending', detail: 'Chưa thực hiện' },
    ];
  }

  if (status === 'NCCDaXacNhan') {
    return [
      { step: 1, label: 'Đã xác nhận', state: 'completed', detail: confirmedDetail },
      { step: 2, label: 'Chuẩn bị giao hàng', state: 'current', detail: 'Đang thực hiện' },
      { step: 3, label: 'Bàn giao kho & Chứng từ', state: 'pending', detail: 'Chưa thực hiện' },
      { step: 4, label: 'Kiểm đếm & Nhập kho', state: 'pending', detail: 'Chưa thực hiện' },
    ];
  }

  if (status === 'NCCDangGiao') {
    return [
      { step: 1, label: 'Đã xác nhận', state: 'completed', detail: confirmedDetail },
      { step: 2, label: 'Đang giao hàng', state: 'current', detail: 'Đang thực hiện' },
      { step: 3, label: 'Bàn giao kho & Chứng từ', state: 'pending', detail: 'Bước tiếp theo' },
      { step: 4, label: 'Kiểm đếm & Nhập kho', state: 'pending', detail: 'Chưa thực hiện' },
    ];
  }

  if (status === 'NCCDaGiaoKho') {
    return [
      { step: 1, label: 'Đã xác nhận', state: 'completed', detail: confirmedDetail },
      { step: 2, label: 'Đã giao hàng', state: 'completed', detail: 'Hoàn tất vận chuyển' },
      { step: 3, label: 'Đã giao tới kho', state: 'completed', detail: deliveredDetail },
      {
        step: 4,
        label: 'Chờ kho kiểm đếm & Nhập kho',
        state: 'current',
        detail: 'Đang chờ kho xử lý',
      },
    ];
  }

  if (status === 'DaNhapKho') {
    return [
      { step: 1, label: 'Đã xác nhận', state: 'completed', detail: confirmedDetail },
      { step: 2, label: 'Đã giao hàng', state: 'completed', detail: 'Hoàn tất vận chuyển' },
      { step: 3, label: 'Đã giao tới kho', state: 'completed', detail: deliveredDetail },
      { step: 4, label: 'Đã nhập kho', state: 'completed', detail: 'Hoàn tất toàn bộ' },
    ];
  }

  return [];
};

const STATUS_TABS = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'ChoNCCXacNhan', label: 'Chờ xác nhận' },
  { id: 'NCCDaXacNhan', label: 'Đã xác nhận' },
  { id: 'NCCDangGiao', label: 'Đang giao hàng' },
  { id: 'NCCDaGiaoKho', label: 'Đã giao tới kho' },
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

const generateElectronicInvoiceCode = (orderId, date = new Date()) => {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const poPart = String(orderId || 0).padStart(4, '0');
  const randPart = String(Math.floor(1000 + Math.random() * 9000));
  return `HDDT-${yyyy}-${mm}${dd}-${poPart}-${randPart}`;
};

const buildElectronicDocumentViewData = (po, supplierInfo) => {
  if (!po) return null;
  const doc = po.ChungTuDienTu && typeof po.ChungTuDienTu === 'object' ? po.ChungTuDienTu : null;
  const rawItems =
    Array.isArray(doc?.DanhSachHangGiao) && doc.DanhSachHangGiao.length > 0
      ? doc.DanhSachHangGiao
      : po.ChiTiet || [];

  const items = rawItems.map((item, idx) => {
    const qty = Number(item.SoLuongGiao ?? item.SoLuongDat) || 0;
    const unitPrice = Number(item.DonGiaNhap) || 0;
    const lineTotal =
      item.ThanhTien !== undefined && item.ThanhTien !== null
        ? Number(item.ThanhTien) || 0
        : Math.round(qty * unitPrice * 100) / 100;
    return {
      key: item.MaCT ?? item.MaBienThe ?? item.MaSKU ?? idx,
      MaSKU: item.MaSKU || '—',
      TenSanPham: item.TenSanPham || 'Sản phẩm',
      MauSac: item.MauSac || null,
      DungLuong: item.DungLuong || null,
      SoLuongGiao: qty,
      DonGiaNhap: unitPrice,
      ThanhTien: lineTotal,
    };
  });

  const tongSoLuongGiao =
    doc?.TongSoLuongGiao !== undefined && doc?.TongSoLuongGiao !== null
      ? Number(doc.TongSoLuongGiao) || 0
      : items.reduce((sum, i) => sum + i.SoLuongGiao, 0);

  const tongTienChungTu =
    doc?.TongTienChungTu !== undefined && doc?.TongTienChungTu !== null
      ? Number(doc.TongTienChungTu) || 0
      : items.reduce((sum, i) => sum + i.ThanhTien, 0);

  return {
    isStructured: Boolean(doc),
    SoHoaDonNCC: doc?.SoHoaDonNCC || po.SoHoaDonNCC || `CT-${po.MaPO}`,
    MaPO: doc?.MaPO || po.MaPO,
    MaDonDatHang: doc?.MaDonDatHang || po.MaDonDatHang,
    TenNhaCungCap:
      doc?.TenNhaCungCap ||
      po.TenNhaCungCap ||
      supplierInfo?.TenNhaCungCap ||
      'Đơn vị Nhà cung cấp',
    MaSoThueNCC: doc?.MaSoThueNCC || po.MaSoThueNCC || supplierInfo?.MaSoThueNCC || '',
    DiaChiNCC: po.DiaChiNCC || supplierInfo?.DiaChiNCC || '',
    SoDienThoaiNCC: po.SoDienThoaiNCC || supplierInfo?.SoDienThoaiNCC || '',
    EmailNCC: po.EmailNCC || supplierInfo?.EmailNCC || '',
    NguoiXuatChungTu:
      doc?.NguoiXuatChungTu ||
      po.NguoiLienHeNCC ||
      supplierInfo?.NguoiLienHeNCC ||
      supplierInfo?.TaiKhoan ||
      po.TenNhaCungCap ||
      '',
    NgayXuatChungTu:
      doc?.NgayXuatChungTu || po.NgayGiaoKho || po.NgayTao || new Date().toISOString(),
    GhiChuBanGiao: doc?.GhiChuBanGiao ?? po.GhiChuNCC ?? '',
    TenAdminTao: po.TenAdminTao || 'SmartZone Admin',
    NgayGiaoKho: po.NgayGiaoKho || null,
    TrangThai: po.TrangThai,
    DanhSachHangGiao: items,
    TongSoMatHang: items.length,
    TongSoLuongGiao: tongSoLuongGiao,
    TongTienChungTu: tongTienChungTu,
    TepDinhKemUrl: doc?.TepDinhKemUrl || po.AnhHoaDonUrl || null,
  };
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

  // Modal 3: Phát hành Chứng từ giao hàng / Hóa đơn điện tử
  const [deliverModalPO, setDeliverModalPO] = useState(null);
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [taxCode, setTaxCode] = useState('');
  const [issuerName, setIssuerName] = useState('');
  const [issueDateIso, setIssueDateIso] = useState('');
  const [deliverNote, setDeliverNote] = useState('');
  const [deliverSubmitting, setDeliverSubmitting] = useState(false);

  // Modal 4: Xem & In Chứng từ điện tử
  const [viewDocModalPO, setViewDocModalPO] = useState(null);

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

  // Khóa cuộn nền (overflow: hidden trên body) khi có modal đang mở
  const hasOpenModal = Boolean(
    confirmModalPO || rejectModalPO || prepareModalPO || deliverModalPO || viewDocModalPO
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
      if (viewDocModalPO) {
        setViewDocModalPO(null);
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
    viewDocModalPO,
    deliverModalPO,
    deliverSubmitting,
    prepareModalPO,
    prepareSubmitting,
    rejectModalPO,
    rejectSubmitting,
    confirmModalPO,
    confirmSubmitting,
  ]);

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
        res.data?.message || 'Đã chuyển đơn hàng sang trạng thái Đang giao hàng'
      );
      setPrepareModalPO(null);
      fetchSupplierOrders();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể cập nhật trạng thái chuẩn bị hàng');
    } finally {
      setPrepareSubmitting(false);
    }
  };

  // ── Mở Modal Phát hành Chứng từ giao hàng / Hóa đơn điện tử (Bước 2.3) ──
  const openDeliverModal = (po) => {
    const now = new Date();
    setInvoiceNumber(
      po.SoHoaDonNCC || generateElectronicInvoiceCode(po.MaDonDatHang, now)
    );
    setTaxCode(po.MaSoThueNCC || supplierInfo?.MaSoThueNCC || '');
    setIssuerName(
      po.NguoiLienHeNCC ||
        supplierInfo?.NguoiLienHeNCC ||
        supplierInfo?.TaiKhoan ||
        po.TenNhaCungCap ||
        supplierInfo?.TenNhaCungCap ||
        ''
    );
    setIssueDateIso(now.toISOString());
    setDeliverNote(po.GhiChuNCC || '');
    setDeliverModalPO(po);
  };

  const handleRegenerateInvoiceCode = () => {
    if (!deliverModalPO) return;
    setInvoiceNumber(generateElectronicInvoiceCode(deliverModalPO.MaDonDatHang, new Date()));
  };

  const handleSubmitDeliver = async (e) => {
    e.preventDefault();
    if (!deliverModalPO) return;

    const trimmedInvoice = invoiceNumber.trim();
    if (!trimmedInvoice) {
      toast.error('Vui lòng nhập hoặc tự sinh Số hóa đơn điện tử');
      return;
    }
    if (trimmedInvoice.length > 100) {
      toast.error('Số hóa đơn điện tử không được vượt quá 100 ký tự');
      return;
    }

    const trimmedTaxCode = taxCode.trim();
    if (trimmedTaxCode.length > 50) {
      toast.error('Mã số thuế không được vượt quá 50 ký tự');
      return;
    }

    const trimmedIssuer = issuerName.trim();
    if (!trimmedIssuer) {
      toast.error('Vui lòng nhập tên Người lập chứng từ');
      return;
    }
    if (trimmedIssuer.length > 150) {
      toast.error('Tên người lập chứng từ không được vượt quá 150 ký tự');
      return;
    }

    const trimmedNote = deliverNote.trim();
    if (trimmedNote.length > 2000) {
      toast.error('Ghi chú bàn giao không được vượt quá 2000 ký tự');
      return;
    }

    const deliveryItemsPayload = (deliverModalPO.ChiTiet || []).map((item) => {
      const qty = Number(item.SoLuongDat) || 0;
      const unitPrice = Number(item.DonGiaNhap) || 0;
      return {
        MaCT: item.MaCT,
        MaBienThe: item.MaBienThe,
        MaDeXuat: item.MaDeXuat,
        MaSKU: item.MaSKU,
        TenSanPham: item.TenSanPham,
        MauSac: item.MauSac || null,
        DungLuong: item.DungLuong || null,
        SoLuongDat: qty,
        SoLuongGiao: qty,
        DonGiaNhap: unitPrice,
        ThanhTien: Math.round(qty * unitPrice * 100) / 100,
      };
    });

    const totalAmount = deliveryItemsPayload.reduce((sum, item) => sum + item.ThanhTien, 0);

    const payload = {
      SoHoaDonNCC: trimmedInvoice,
      MaSoThueNCC: trimmedTaxCode || null,
      NguoiXuatChungTu: trimmedIssuer,
      NgayXuatChungTu: issueDateIso || new Date().toISOString(),
      GhiChuBanGiao: trimmedNote || null,
      GhiChuNCC: trimmedNote || undefined,
      DanhSachHangGiao: deliveryItemsPayload,
      TongTienChungTu: totalAmount,
    };

    setDeliverSubmitting(true);
    try {
      const res = await api.put(
        `/supplier/orders/${deliverModalPO.MaDonDatHang}/deliver`,
        payload
      );
      toast.success(
        res.data?.message ||
          `Đã phát hành chứng từ điện tử (${trimmedInvoice}) & xác nhận giao kho thành công`
      );
      setDeliverModalPO(null);
      fetchSupplierOrders();
    } catch (err) {
      toast.error(
        err.response?.data?.message || 'Không thể phát hành chứng từ điện tử & xác nhận giao kho'
      );
    } finally {
      setDeliverSubmitting(false);
    }
  };

  const deliverModalItems = (deliverModalPO?.ChiTiet || []).map((item) => {
    const qty = Number(item.SoLuongDat) || 0;
    const unitPrice = Number(item.DonGiaNhap) || 0;
    return {
      ...item,
      SoLuongGiao: qty,
      DonGiaNhap: unitPrice,
      ThanhTien: Math.round(qty * unitPrice * 100) / 100,
    };
  });

  const deliverModalTotalQty = deliverModalItems.reduce(
    (sum, item) => sum + item.SoLuongGiao,
    0
  );
  const deliverModalTotal = deliverModalItems.reduce(
    (sum, item) => sum + item.ThanhTien,
    0
  );

  const viewDocData = buildElectronicDocumentViewData(viewDocModalPO, supplierInfo);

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

      {/* ── Unified 4-Stage KPI Strip theo luồng xử lý đơn đặt hàng ── */}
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
            Cần xác nhận đơn hàng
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
            Chuẩn bị giao hàng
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
            <span className="text-xs font-semibold text-ink-muted">Đang giao hàng</span>
            <Truck className="w-4 h-4 text-status-info shrink-0" aria-hidden="true" />
          </div>
          <p className="font-display text-2xl font-extrabold text-ink mt-1.5 tabular-nums">
            {summary.NCCDangGiao}
          </p>
          <p className="text-xs text-status-info-text font-medium mt-0.5">
            Chờ bàn giao kho &amp; chứng từ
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
            <span className="text-xs font-semibold text-ink-muted">Đã giao tới kho / Nhập kho</span>
            <PackageCheck className="w-4 h-4 text-status-success shrink-0" aria-hidden="true" />
          </div>
          <p className="font-display text-2xl font-extrabold text-ink mt-1.5 tabular-nums">
            {(summary.NCCDaGiaoKho || 0) + (summary.DaNhapKho || 0)}
          </p>
          <p className="text-xs text-status-success-text font-medium mt-0.5 tabular-nums">
            {summary.NCCDaGiaoKho} chờ kiểm đếm · {summary.DaNhapKho} đã nhập kho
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
              placeholder="Tìm mã đơn, SKU, sản phẩm, hóa đơn..."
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
            const workflowSteps = getWorkflowSteps(po);

            return (
              <article
                key={po.MaDonDatHang}
                className="bg-surface-card rounded-2xl border border-line overflow-hidden"
              >
                {/* Header đơn đặt hàng */}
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

                {/* Thanh tiến trình 4 bước xử lý đơn đặt hàng (khớp 1–1 trạng thái & hành động) */}
                {po.TrangThai !== 'TuChoi' && workflowSteps.length > 0 && (
                  <div className="px-5 py-4 bg-surface-card border-b border-line-subtle">
                    <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      {workflowSteps.map((ws) => {
                        const isCompleted = ws.state === 'completed';
                        const isCurrent = ws.state === 'current';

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
                                className={`text-xs font-bold leading-snug ${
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
                                {ws.detail}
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
                                    item.Anh ? 'hidden' : 'flex'
                                  }`}
                                >
                                  <Package className="w-5 h-5" aria-hidden="true" />
                                </div>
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

                {/* Ghi chú & Khu vực Chứng từ giao hàng / Hóa đơn điện tử */}
                {(po.GhiChuAdmin ||
                  po.GhiChuNCC ||
                  po.LyDoTuChoi ||
                  po.SoHoaDonNCC ||
                  po.ChungTuDienTu ||
                  po.AnhHoaDonNCC ||
                  po.TrangThai === 'NCCDaGiaoKho' ||
                  po.TrangThai === 'DaNhapKho') && (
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

                    {(po.SoHoaDonNCC ||
                      po.ChungTuDienTu ||
                      po.AnhHoaDonNCC ||
                      po.TrangThai === 'NCCDaGiaoKho' ||
                      po.TrangThai === 'DaNhapKho') && (
                      <div className="pt-2.5 border-t border-line-subtle flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-status-success-bg border border-status-success-border text-status-success flex items-center justify-center shrink-0">
                            <FileCheck2 className="w-4 h-4" aria-hidden="true" />
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-ink">
                              Chứng từ giao hàng / Hóa đơn điện tử
                            </p>
                            <p className="text-ink-muted flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span>
                                Số HĐĐT:{' '}
                                <strong className="font-mono text-ink">
                                  {po.ChungTuDienTu?.SoHoaDonNCC || po.SoHoaDonNCC || `CT-${po.MaPO}`}
                                </strong>
                              </span>
                              {po.ChungTuDienTu?.NguoiXuatChungTu && (
                                <span>
                                  · Người lập:{' '}
                                  <strong className="font-semibold text-ink-secondary">
                                    {po.ChungTuDienTu.NguoiXuatChungTu}
                                  </strong>
                                </span>
                              )}
                              {(po.ChungTuDienTu?.NgayXuatChungTu || po.NgayGiaoKho) && (
                                <span className="tabular-nums">
                                  ·{' '}
                                  {formatDateTime(
                                    po.ChungTuDienTu?.NgayXuatChungTu || po.NgayGiaoKho
                                  )}
                                </span>
                              )}
                            </p>
                          </div>
                        </div>

                        {po.TrangThai !== 'NCCDaGiaoKho' && po.TrangThai !== 'DaNhapKho' && (
                          <button
                            type="button"
                            onClick={() => setViewDocModalPO(po)}
                            className="inline-flex items-center gap-1.5 px-3.5 min-h-[36px] rounded-xl bg-surface-card border border-brand-200 text-brand-700 hover:bg-brand-700 hover:text-white font-semibold transition-colors cursor-pointer shrink-0"
                          >
                            <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                            Xem chứng từ điện tử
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
                        Kiểm tra số lượng &amp; xác nhận đơn giá thực tế (không vượt quá giá gốc đơn đặt hàng).
                      </span>
                    )}
                    {po.TrangThai === 'NCCDaXacNhan' && (
                      <span className="inline-flex items-center gap-1.5 text-brand-800 font-medium">
                        <CheckCircle2 className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                        Đơn đã xác nhận. Bấm &ldquo;Bắt đầu giao hàng&rdquo; khi xuất kho vận chuyển tới SmartZone.
                      </span>
                    )}
                    {po.TrangThai === 'NCCDangGiao' && (
                      <span className="inline-flex items-center gap-1.5 text-status-info-text font-medium">
                        <Truck className="w-4 h-4 text-status-info shrink-0" aria-hidden="true" />
                        Đang giao hàng tới kho SmartZone. Bấm &ldquo;Xác nhận đã giao kho &amp; Xuất chứng từ điện tử&rdquo; khi bàn giao.
                      </span>
                    )}
                    {po.TrangThai === 'NCCDaGiaoKho' && (
                      <span className="inline-flex items-center gap-1.5 text-accent-700 font-medium">
                        <Package className="w-4 h-4 text-accent-600 shrink-0" aria-hidden="true" />
                        Đã giao tới kho SmartZone &amp; xuất chứng từ điện tử. Đang chờ kho kiểm đếm &amp; nhập kho.
                      </span>
                    )}
                    {po.TrangThai === 'DaNhapKho' && (
                      <span className="inline-flex items-center gap-1.5 text-status-success-text font-semibold">
                        <PackageCheck className="w-4 h-4 text-status-success shrink-0" aria-hidden="true" />
                        Hoàn tất toàn bộ — Kho SmartZone đã kiểm đếm và nhập kho thành công.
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
                          Xác nhận đơn hàng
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
                        Bắt đầu giao hàng
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}

                    {po.TrangThai === 'NCCDangGiao' && (
                      <button
                        type="button"
                        onClick={() => openDeliverModal(po)}
                        className="inline-flex items-center gap-2 px-4 min-h-[38px] rounded-xl bg-status-success hover:bg-status-success-strong text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                      >
                        <FileCheck2 className="w-4 h-4" aria-hidden="true" />
                        Xác nhận đã giao kho &amp; Xuất chứng từ điện tử
                      </button>
                    )}

                    {(po.TrangThai === 'NCCDaGiaoKho' || po.TrangThai === 'DaNhapKho') && (
                      <button
                        type="button"
                        onClick={() => setViewDocModalPO(po)}
                        className="inline-flex items-center gap-2 px-4 min-h-[38px] rounded-xl bg-surface-card border border-brand-300 text-brand-700 hover:bg-brand-700 hover:text-white hover:border-brand-700 text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                      >
                        <FileText className="w-4 h-4" aria-hidden="true" />
                        Xem chứng từ điện tử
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
                    Lưu ý báo giá: <strong>Chỉ được giữ nguyên hoặc giảm giá chiết khấu so với đơn đặt hàng</strong> (không được nhập cao hơn đơn giá gốc trên đơn đặt hàng).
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
                                    Giá gốc tối đa: <strong className="text-ink">{formatVND(poOriginalPrice)}</strong>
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
                    Bắt đầu giao hàng {prepareModalPO.MaPO}
                  </h3>
                  <p className="text-xs text-ink-muted mt-0.5">
                    Chuyển trạng thái đơn sang &ldquo;Đang giao hàng&rdquo; tới kho SmartZone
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
                  Bắt đầu giao hàng
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          MODAL 3: PHÁT HÀNH CHỨNG TỪ GIAO HÀNG / HÓA ĐƠN ĐIỆN TỬ
         ════════════════════════════════════════════════════════════════════════ */}
      {deliverModalPO &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-ink/60 animate-backdrop-in"
            onClick={() => !deliverSubmitting && setDeliverModalPO(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="deliver-edoc-modal-title"
              onClick={(e) => e.stopPropagation()}
              className="bg-surface-card rounded-2xl border border-line shadow-modal w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-modal-in"
            >
              {/* Thanh tiêu đề Modal */}
              <div className="px-5 sm:px-6 py-4 border-b border-line flex items-center justify-between gap-3 bg-surface-card shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-status-success-bg border border-status-success-border text-status-success flex items-center justify-center shrink-0">
                    <FileCheck2 className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h3
                      id="deliver-edoc-modal-title"
                      className="font-display text-base sm:text-lg font-bold text-ink truncate"
                    >
                      Phát hành Chứng từ giao hàng / Hóa đơn điện tử
                    </h3>
                    <p className="text-xs text-ink-muted mt-0.5 truncate">
                      Lập chứng từ điện tử trực tiếp và xác nhận bàn giao hàng cho Kho trung tâm SmartZone
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={deliverSubmitting}
                  onClick={() => !deliverSubmitting && setDeliverModalPO(null)}
                  aria-label="Đóng modal phát hành chứng từ điện tử"
                  className="p-2 rounded-xl text-ink-subtle hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              <form onSubmit={handleSubmitDeliver} className="flex flex-col flex-1 overflow-hidden">
                <div className="overflow-y-auto flex-1 divide-y divide-line">
                  {/* Khung tiêu đề chuẩn chứng từ điện tử (Đơn vị phát hành / Đơn vị nhận / Mã PO / Ngày lập) */}
                  <div className="px-5 sm:px-6 py-5 bg-surface-subtle/45">
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-line">
                      <div className="flex items-center gap-3">
                        <img
                          src="/assets/logo.png"
                          alt="SmartZone"
                          className="h-8 w-auto object-contain"
                        />
                        <div className="h-6 w-px bg-line-strong" aria-hidden="true" />
                        <div>
                          <h4 className="font-display text-sm sm:text-base font-extrabold text-ink tracking-tight">
                            CHỨNG TỪ GIAO HÀNG / HÓA ĐƠN ĐIỆN TỬ
                          </h4>
                          <p className="text-xs text-ink-muted">
                            Chứng từ bàn giao hàng hóa điện tử trực tuyến SmartZone B2B
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-ink text-white font-mono font-bold">
                          <ClipboardList className="w-3.5 h-3.5 text-brand-300" aria-hidden="true" />
                          {deliverModalPO.MaPO}
                        </span>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-card border border-line text-ink-secondary font-medium tabular-nums">
                          <Calendar className="w-3.5 h-3.5 text-brand-700" aria-hidden="true" />
                          {formatDateTime(issueDateIso || new Date().toISOString())}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-line pt-4">
                      {/* Đơn vị phát hành */}
                      <div className="pb-4 md:pb-0 md:pr-5 space-y-1.5 text-xs">
                        <p className="font-bold text-ink flex items-center gap-1.5 text-xs">
                          <Building2 className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                          Đơn vị phát hành (Bên giao hàng)
                        </p>
                        <p className="font-display text-sm font-bold text-ink">
                          {deliverModalPO.TenNhaCungCap ||
                            supplierInfo?.TenNhaCungCap ||
                            'Đơn vị Nhà cung cấp'}
                        </p>
                        {(deliverModalPO.DiaChiNCC || supplierInfo?.DiaChiNCC) && (
                          <p className="text-ink-muted">
                            Địa chỉ:{' '}
                            <span className="text-ink-secondary">
                              {deliverModalPO.DiaChiNCC || supplierInfo?.DiaChiNCC}
                            </span>
                          </p>
                        )}
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-ink-muted">
                          {(deliverModalPO.SoDienThoaiNCC || supplierInfo?.SoDienThoaiNCC) && (
                            <span className="tabular-nums">
                              SĐT:{' '}
                              <strong className="font-medium text-ink-secondary">
                                {deliverModalPO.SoDienThoaiNCC || supplierInfo?.SoDienThoaiNCC}
                              </strong>
                            </span>
                          )}
                          {(deliverModalPO.EmailNCC || supplierInfo?.EmailNCC) && (
                            <span>
                              Email:{' '}
                              <strong className="font-medium text-ink-secondary">
                                {deliverModalPO.EmailNCC || supplierInfo?.EmailNCC}
                              </strong>
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Đơn vị nhận hàng */}
                      <div className="pt-4 md:pt-0 md:pl-5 space-y-1.5 text-xs">
                        <p className="font-bold text-ink flex items-center gap-1.5 text-xs">
                          <PackageCheck className="w-4 h-4 text-status-success shrink-0" aria-hidden="true" />
                          Đơn vị nhận hàng (Bên tiếp nhận)
                        </p>
                        <p className="font-display text-sm font-bold text-ink">
                          Kho trung tâm SmartZone
                        </p>
                        <p className="text-ink-muted">
                          Bộ phận:{' '}
                          <span className="text-ink-secondary">
                            Tiếp nhận, kiểm đếm &amp; nhập kho hàng hóa SmartZone
                          </span>
                        </p>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-ink-muted">
                          <span>
                            Mã đơn đặt hàng:{' '}
                            <strong className="font-mono text-ink">{deliverModalPO.MaPO}</strong>
                          </span>
                          {deliverModalPO.TenAdminTao && (
                            <span>
                              Người lập đơn:{' '}
                              <strong className="font-medium text-ink-secondary">
                                {deliverModalPO.TenAdminTao}
                              </strong>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Khu vực nhập thông tin chứng từ điện tử */}
                  <div className="px-5 sm:px-6 py-5 space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {/* Số hóa đơn điện tử */}
                      <div className="md:col-span-1">
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <label
                            htmlFor="edoc-invoice-number"
                            className="block text-xs font-bold text-ink-secondary"
                          >
                            Số hóa đơn điện tử <span className="text-status-danger">*</span>
                          </label>
                          <button
                            type="button"
                            onClick={handleRegenerateInvoiceCode}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700 hover:text-brand-800 cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" aria-hidden="true" />
                            Tự sinh mã
                          </button>
                        </div>
                        <div className="relative">
                          <Hash
                            className="w-4 h-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                            aria-hidden="true"
                          />
                          <input
                            id="edoc-invoice-number"
                            type="text"
                            required
                            maxLength={100}
                            value={invoiceNumber}
                            onChange={(e) => setInvoiceNumber(e.target.value)}
                            placeholder="HDDT-2026-1214-0001-1234"
                            className="w-full pl-9 pr-3 py-2.5 text-sm font-mono font-semibold border border-line rounded-xl text-ink placeholder-ink-subtle bg-surface-card focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
                          />
                        </div>
                      </div>

                      {/* Mã số thuế */}
                      <div>
                        <label
                          htmlFor="edoc-tax-code"
                          className="block text-xs font-bold text-ink-secondary mb-1.5"
                        >
                          Mã số thuế đơn vị phát hành
                        </label>
                        <input
                          id="edoc-tax-code"
                          type="text"
                          maxLength={50}
                          value={taxCode}
                          onChange={(e) => setTaxCode(e.target.value)}
                          placeholder="Ví dụ: 0312345678"
                          className="w-full px-3.5 py-2.5 text-sm font-mono font-medium border border-line rounded-xl text-ink placeholder-ink-subtle bg-surface-card focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
                        />
                      </div>

                      {/* Người lập chứng từ */}
                      <div>
                        <label
                          htmlFor="edoc-issuer-name"
                          className="block text-xs font-bold text-ink-secondary mb-1.5"
                        >
                          Người lập chứng từ <span className="text-status-danger">*</span>
                        </label>
                        <div className="relative">
                          <UserCheck
                            className="w-4 h-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                            aria-hidden="true"
                          />
                          <input
                            id="edoc-issuer-name"
                            type="text"
                            required
                            maxLength={150}
                            value={issuerName}
                            onChange={(e) => setIssuerName(e.target.value)}
                            placeholder="Họ tên người đại diện xuất chứng từ"
                            className="w-full pl-9 pr-3 py-2.5 text-sm font-medium border border-line rounded-xl text-ink placeholder-ink-subtle bg-surface-card focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Ghi chú bàn giao */}
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label
                          htmlFor="edoc-deliver-note"
                          className="block text-xs font-bold text-ink-secondary"
                        >
                          Ghi chú bàn giao (tùy chọn)
                        </label>
                        <span className="text-[11px] text-ink-subtle tabular-nums">
                          {deliverNote.length}/2000
                        </span>
                      </div>
                      <textarea
                        id="edoc-deliver-note"
                        rows={2}
                        maxLength={2000}
                        value={deliverNote}
                        onChange={(e) => setDeliverNote(e.target.value)}
                        placeholder="Nhập số kiện hàng nguyên seal, thông tin xe giao hoặc lưu ý kiểm đếm cho Kho SmartZone..."
                        className="w-full px-3.5 py-2.5 text-sm border border-line rounded-xl text-ink placeholder-ink-subtle bg-surface-card focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
                      />
                    </div>
                  </div>

                  {/* Bảng tự động liệt kê chi tiết hàng hóa bàn giao */}
                  <div className="px-5 sm:px-6 py-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="font-display text-sm font-bold text-ink">
                        Chi tiết hàng hóa bàn giao theo đơn {deliverModalPO.MaPO}
                      </h4>
                      <span className="text-xs font-medium text-ink-muted tabular-nums">
                        {deliverModalItems.length} biến thể · Tổng {deliverModalTotalQty} sản phẩm
                      </span>
                    </div>

                    <div className="border border-line rounded-xl overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-sm">
                          <thead>
                            <tr className="bg-surface-subtle/75 border-b border-line text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                              <th className="py-2.5 px-3 text-center w-12">STT</th>
                              <th className="py-2.5 px-3">Sản phẩm / Biến thể màu sắc</th>
                              <th className="py-2.5 px-3">Mã SKU</th>
                              <th className="py-2.5 px-3 text-center">SL giao</th>
                              <th className="py-2.5 px-3 text-right">Đơn giá sỉ</th>
                              <th className="py-2.5 px-4 text-right">Thành tiền</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-line-subtle">
                            {deliverModalItems.map((item, idx) => (
                              <tr key={item.MaCT ?? item.MaSKU ?? idx} className="hover:bg-surface-subtle/40">
                                <td className="py-2.5 px-3 text-center text-xs font-semibold text-ink-muted tabular-nums">
                                  {idx + 1}
                                </td>
                                <td className="py-2.5 px-3">
                                  <p className="font-semibold text-ink">{item.TenSanPham}</p>
                                  <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                    {item.MauSac && (
                                      <span className="px-1.5 py-0.5 rounded bg-surface-subtle border border-line text-[11px] font-medium text-ink-secondary">
                                        {item.MauSac}
                                      </span>
                                    )}
                                    {item.DungLuong && (
                                      <span className="px-1.5 py-0.5 rounded bg-brand-50 border border-brand-200 text-[11px] font-semibold text-brand-700">
                                        {item.DungLuong}
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="py-2.5 px-3">
                                  <span className="font-mono text-xs font-semibold text-ink-secondary">
                                    {item.MaSKU || '—'}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 text-center font-bold text-ink tabular-nums">
                                  {item.SoLuongGiao}
                                </td>
                                <td className="py-2.5 px-3 text-right font-medium text-ink-secondary whitespace-nowrap tabular-nums">
                                  {formatVND(item.DonGiaNhap)}
                                </td>
                                <td className="py-2.5 px-4 text-right font-bold text-ink whitespace-nowrap tabular-nums">
                                  {formatVND(item.ThanhTien)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot>
                            <tr className="bg-status-success-bg/70 border-t border-status-success-border">
                              <td
                                colSpan={3}
                                className="py-3 px-4 text-xs sm:text-sm font-bold text-status-success-text"
                              >
                                Tổng cộng thành tiền chứng từ
                              </td>
                              <td className="py-3 px-3 text-center text-sm font-extrabold text-status-success-text tabular-nums">
                                {deliverModalTotalQty}
                              </td>
                              <td className="py-3 px-3" />
                              <td className="py-3 px-4 text-right font-display text-base sm:text-lg font-extrabold text-status-success-text whitespace-nowrap tabular-nums">
                                {formatVND(deliverModalTotal)}
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </div>

                    <div className="flex items-start gap-2 text-xs text-ink-muted pt-1">
                      <ShieldCheck className="w-4 h-4 text-status-success shrink-0 mt-0.5" aria-hidden="true" />
                      <p className="leading-relaxed">
                        Chứng từ điện tử sau khi phát hành sẽ được lưu trữ trực tiếp trên hệ thống SmartZone và gửi thông báo tự động để Nhân viên Kho tiếp nhận, kiểm đếm và nhập kho.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Footer hành động Modal 3 */}
                <div className="px-5 sm:px-6 py-4 border-t border-line bg-surface-subtle/50 flex flex-wrap items-center justify-end gap-2.5 shrink-0">
                  <button
                    type="button"
                    disabled={deliverSubmitting}
                    onClick={() => setDeliverModalPO(null)}
                    className="px-4 min-h-[40px] rounded-xl border border-line bg-surface-card text-ink-secondary text-sm font-semibold hover:bg-surface-subtle transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={deliverSubmitting}
                    className="inline-flex items-center justify-center gap-2 px-5 min-h-[40px] rounded-xl bg-status-success hover:bg-status-success-strong text-white text-sm font-bold transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {deliverSubmitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <FileCheck2 className="w-4 h-4" aria-hidden="true" />
                    )}
                    Xác nhận đã giao kho &amp; Xuất chứng từ điện tử
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* ════════════════════════════════════════════════════════════════════════
          MODAL 4: XEM & IN CHỨNG TỪ ĐIỆN TỬ (PRINT-READY A4)
         ════════════════════════════════════════════════════════════════════════ */}
      {viewDocModalPO &&
        viewDocData &&
        createPortal(
          <div
            className="sz-edoc-print-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-ink/70 animate-backdrop-in"
            onClick={() => setViewDocModalPO(null)}
          >
            <style>{`
              @media print {
                @page {
                  size: A4 portrait;
                  margin: 12mm;
                }
                html, body {
                  background: #ffffff !important;
                  overflow: visible !important;
                  height: auto !important;
                  -webkit-print-color-adjust: exact;
                  print-color-adjust: exact;
                }
                body > *:not(.sz-edoc-print-backdrop) {
                  display: none !important;
                }
                .sz-edoc-print-backdrop {
                  position: static !important;
                  inset: auto !important;
                  padding: 0 !important;
                  background: #ffffff !important;
                  display: block !important;
                  overflow: visible !important;
                  animation: none !important;
                }
                .sz-edoc-print-modal {
                  position: static !important;
                  max-width: none !important;
                  max-height: none !important;
                  width: 100% !important;
                  border: none !important;
                  border-radius: 0 !important;
                  box-shadow: none !important;
                  overflow: visible !important;
                  animation: none !important;
                }
                .sz-edoc-print-scroll {
                  overflow: visible !important;
                  max-height: none !important;
                  padding: 0 !important;
                  background: #ffffff !important;
                }
                .sz-edoc-print-sheet {
                  border: none !important;
                  border-radius: 0 !important;
                  box-shadow: none !important;
                  padding: 0 !important;
                }
                .sz-edoc-no-print {
                  display: none !important;
                }
                .sz-edoc-print-sheet table {
                  page-break-inside: auto;
                }
                .sz-edoc-print-sheet tr {
                  page-break-inside: avoid;
                  page-break-after: auto;
                }
                .sz-edoc-print-sheet thead {
                  display: table-header-group;
                }
                .sz-edoc-print-sheet tfoot {
                  display: table-footer-group;
                }
              }
            `}</style>

            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="view-edoc-modal-title"
              onClick={(e) => e.stopPropagation()}
              className="sz-edoc-print-modal bg-surface-card rounded-2xl border border-line shadow-modal w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-modal-in"
            >
              {/* Toolbar Modal (ẩn khi in) */}
              <div className="sz-edoc-no-print px-5 sm:px-6 py-3.5 bg-ink text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <h3
                    id="view-edoc-modal-title"
                    className="font-display text-sm sm:text-base font-bold truncate"
                  >
                    Xem &amp; In Chứng từ điện tử — {viewDocData.MaPO}
                  </h3>
                  <p className="text-xs text-slate-300 mt-0.5 truncate">
                    Số chứng từ:{' '}
                    <strong className="font-mono text-white">{viewDocData.SoHoaDonNCC}</strong>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {viewDocData.TepDinhKemUrl && (
                    <a
                      href={formatImageUrl(viewDocData.TepDinhKemUrl)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      Tệp đính kèm gốc
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-4 min-h-[36px] rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                  >
                    <Printer className="w-4 h-4" aria-hidden="true" />
                    In chứng từ
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewDocModalPO(null)}
                    aria-label="Đóng xem chứng từ điện tử"
                    className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Khung bản chứng từ điện tử (hiển thị & in) */}
              <div className="sz-edoc-print-scroll flex-1 overflow-y-auto bg-surface-subtle/70 p-4 sm:p-6">
                <div className="sz-edoc-print-sheet bg-white border border-line rounded-xl p-6 sm:p-8 text-ink space-y-6">
                  {/* Phần đầu chứng từ */}
                  <div className="pb-5 border-b-2 border-ink flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex items-center gap-3">
                        <img
                          src="/assets/logo.png"
                          alt="SmartZone"
                          className="h-9 w-auto object-contain"
                        />
                        <span className="h-6 w-px bg-line-strong" aria-hidden="true" />
                        <span className="text-xs font-bold text-ink-secondary uppercase tracking-wider">
                          SmartZone Supply Chain
                        </span>
                      </div>
                      <h2 className="font-display text-xl sm:text-2xl font-extrabold text-ink tracking-tight">
                        CHỨNG TỪ GIAO HÀNG / HÓA ĐƠN ĐIỆN TỬ
                      </h2>
                      <p className="text-xs text-ink-muted">
                        Bản thể hiện chứng từ giao nhận hàng hóa điện tử giữa Nhà cung cấp và Kho trung tâm SmartZone
                      </p>
                    </div>

                    <div className="sm:text-right space-y-1.5 text-xs shrink-0">
                      <div>
                        <span className="text-ink-muted">Số hóa đơn điện tử: </span>
                        <span className="font-mono font-bold text-sm text-brand-700">
                          {viewDocData.SoHoaDonNCC}
                        </span>
                      </div>
                      <div>
                        <span className="text-ink-muted">Mã đơn đặt hàng: </span>
                        <span className="font-mono font-bold text-ink">{viewDocData.MaPO}</span>
                      </div>
                      <div className="tabular-nums">
                        <span className="text-ink-muted">Ngày lập chứng từ: </span>
                        <span className="font-semibold text-ink">
                          {formatDateTime(viewDocData.NgayXuatChungTu)}
                        </span>
                      </div>
                      <div className="pt-1">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                            viewDocData.TrangThai === 'DaNhapKho'
                              ? 'bg-status-success-bg text-status-success-text border-status-success-border'
                              : viewDocData.TrangThai === 'TuChoi'
                              ? 'bg-status-danger-bg text-status-danger-text border-status-danger-border'
                              : 'bg-brand-50 text-brand-700 border-brand-200'
                          }`}
                        >
                          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                          {viewDocData.TrangThai === 'DaNhapKho'
                            ? 'Đã nhập kho'
                            : viewDocData.TrangThai === 'TuChoi'
                            ? 'Từ chối / Trả hàng'
                            : 'Đã giao tới kho'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Thông tin hai bên giao - nhận */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-line border border-line rounded-xl">
                    <div className="p-4 space-y-1.5 text-xs">
                      <h4 className="font-display text-xs font-extrabold uppercase tracking-wider text-brand-700">
                        Đơn vị phát hành (Bên giao hàng)
                      </h4>
                      <p className="font-display text-sm font-bold text-ink">
                        {viewDocData.TenNhaCungCap}
                      </p>
                      <p className="text-ink-secondary">
                        <span className="text-ink-muted">Mã số thuế: </span>
                        <strong className="font-mono font-semibold text-ink">
                          {viewDocData.MaSoThueNCC || 'Chưa cập nhật'}
                        </strong>
                      </p>
                      <p className="text-ink-secondary">
                        <span className="text-ink-muted">Người lập chứng từ: </span>
                        <strong className="font-semibold text-ink">
                          {viewDocData.NguoiXuatChungTu || '—'}
                        </strong>
                      </p>
                      {viewDocData.DiaChiNCC && (
                        <p className="text-ink-secondary">
                          <span className="text-ink-muted">Địa chỉ: </span>
                          {viewDocData.DiaChiNCC}
                        </p>
                      )}
                      {(viewDocData.SoDienThoaiNCC || viewDocData.EmailNCC) && (
                        <p className="text-ink-secondary tabular-nums">
                          {viewDocData.SoDienThoaiNCC && (
                            <span>
                              <span className="text-ink-muted">SĐT: </span>
                              {viewDocData.SoDienThoaiNCC}
                            </span>
                          )}
                          {viewDocData.SoDienThoaiNCC && viewDocData.EmailNCC && ' · '}
                          {viewDocData.EmailNCC && (
                            <span>
                              <span className="text-ink-muted">Email: </span>
                              {viewDocData.EmailNCC}
                            </span>
                          )}
                        </p>
                      )}
                    </div>

                    <div className="p-4 space-y-1.5 text-xs">
                      <h4 className="font-display text-xs font-extrabold uppercase tracking-wider text-status-success-text">
                        Đơn vị nhận hàng (Bên tiếp nhận)
                      </h4>
                      <p className="font-display text-sm font-bold text-ink">
                        Kho trung tâm SmartZone
                      </p>
                      <p className="text-ink-secondary">
                        <span className="text-ink-muted">Bộ phận: </span>
                        Tiếp nhận, kiểm đếm &amp; nhập kho SmartZone
                      </p>
                      <p className="text-ink-secondary">
                        <span className="text-ink-muted">Người lập đơn đặt hàng: </span>
                        <strong className="font-semibold text-ink">{viewDocData.TenAdminTao}</strong>
                      </p>
                      <p className="text-ink-secondary tabular-nums">
                        <span className="text-ink-muted">Thời điểm bàn giao kho: </span>
                        <strong className="font-semibold text-ink">
                          {formatDateTime(viewDocData.NgayGiaoKho || viewDocData.NgayXuatChungTu)}
                        </strong>
                      </p>
                    </div>
                  </div>

                  {/* Bảng chi tiết hàng hóa chứng từ */}
                  <div className="border border-line rounded-xl overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs sm:text-sm">
                        <thead>
                          <tr className="bg-surface-subtle border-b border-line text-[11px] font-bold uppercase tracking-wider text-ink-secondary">
                            <th className="py-2.5 px-3 text-center w-12">STT</th>
                            <th className="py-2.5 px-3">Sản phẩm / Biến thể</th>
                            <th className="py-2.5 px-3">Mã SKU</th>
                            <th className="py-2.5 px-3 text-center">SL giao</th>
                            <th className="py-2.5 px-3 text-right">Đơn giá sỉ</th>
                            <th className="py-2.5 px-4 text-right">Thành tiền</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                          {viewDocData.DanhSachHangGiao.map((item, idx) => (
                            <tr key={item.key}>
                              <td className="py-2.5 px-3 text-center font-semibold text-ink-muted tabular-nums">
                                {idx + 1}
                              </td>
                              <td className="py-2.5 px-3">
                                <p className="font-semibold text-ink">{item.TenSanPham}</p>
                                {(item.MauSac || item.DungLuong) && (
                                  <p className="text-xs text-ink-muted mt-0.5">
                                    {[item.MauSac, item.DungLuong].filter(Boolean).join(' · ')}
                                  </p>
                                )}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-xs font-semibold text-ink-secondary">
                                {item.MaSKU}
                              </td>
                              <td className="py-2.5 px-3 text-center font-bold text-ink tabular-nums">
                                {item.SoLuongGiao}
                              </td>
                              <td className="py-2.5 px-3 text-right text-ink-secondary whitespace-nowrap tabular-nums">
                                {formatVND(item.DonGiaNhap)}
                              </td>
                              <td className="py-2.5 px-4 text-right font-bold text-ink whitespace-nowrap tabular-nums">
                                {formatVND(item.ThanhTien)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr className="bg-surface-subtle/80 border-t-2 border-line-strong">
                            <td colSpan={3} className="py-3 px-4 font-bold text-ink">
                              Tổng cộng ({viewDocData.TongSoMatHang} biến thể sản phẩm)
                            </td>
                            <td className="py-3 px-3 text-center font-extrabold text-ink tabular-nums">
                              {viewDocData.TongSoLuongGiao}
                            </td>
                            <td className="py-3 px-3 text-right text-xs font-semibold text-ink-muted">
                              Tổng tiền:
                            </td>
                            <td className="py-3 px-4 text-right font-display text-base sm:text-lg font-extrabold text-brand-700 whitespace-nowrap tabular-nums">
                              {formatVND(viewDocData.TongTienChungTu)}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>

                  {/* Ghi chú bàn giao */}
                  {viewDocData.GhiChuBanGiao && (
                    <div className="px-4 py-3 rounded-xl bg-surface-subtle/60 border border-line text-xs">
                      <span className="font-bold text-ink">Ghi chú bàn giao: </span>
                      <span className="text-ink-secondary">{viewDocData.GhiChuBanGiao}</span>
                    </div>
                  )}

                  {/* Khu vực xác thực điện tử & chữ ký bàn giao */}
                  <div className="grid grid-cols-2 gap-6 pt-4 border-t border-line text-center text-xs">
                    <div className="space-y-2">
                      <p className="font-bold text-ink uppercase">
                        Đại diện Đơn vị phát hành (Bên giao)
                      </p>
                      <div className="mx-auto max-w-[260px] px-3 py-2.5 rounded-lg border border-status-success-border bg-status-success-bg/70 text-status-success-text space-y-0.5">
                        <p className="inline-flex items-center justify-center gap-1 font-bold text-[11px] uppercase tracking-wide">
                          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                          Đã xác thực điện tử
                        </p>
                        <p className="font-semibold text-ink truncate">
                          {viewDocData.NguoiXuatChungTu || viewDocData.TenNhaCungCap}
                        </p>
                        <p className="text-[11px] tabular-nums">
                          {formatDateTime(viewDocData.NgayXuatChungTu)}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <p className="font-bold text-ink uppercase">
                        Đại diện Kho trung tâm SmartZone (Bên nhận)
                      </p>
                      {viewDocData.TrangThai === 'DaNhapKho' ? (
                        <div className="mx-auto max-w-[260px] px-3 py-2.5 rounded-lg border border-brand-200 bg-brand-50/70 text-brand-800 space-y-0.5">
                          <p className="inline-flex items-center justify-center gap-1 font-bold text-[11px] uppercase tracking-wide">
                            <PackageCheck className="w-3.5 h-3.5" aria-hidden="true" />
                            Đã kiểm đếm &amp; nhập kho
                          </p>
                          <p className="font-semibold text-ink">Kho trung tâm SmartZone</p>
                          <p className="text-[11px]">Hoàn tất đối soát hàng hóa</p>
                        </div>
                      ) : (
                        <div className="mx-auto max-w-[260px] pt-10 pb-2 border-b border-dashed border-line-strong text-ink-subtle italic">
                          (Ký, ghi rõ họ tên khi kiểm đếm thực tế)
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Dòng chân trang chứng từ */}
                  <div className="pt-3 border-t border-line-subtle flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-subtle">
                    <span>
                      Chứng từ điện tử được phát hành qua Cổng Nhà cung cấp SmartZone
                    </span>
                    <span className="font-mono tabular-nums">
                      Tham chiếu: {viewDocData.MaPO} · {viewDocData.SoHoaDonNCC}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export default SupplierOrdersPage;
