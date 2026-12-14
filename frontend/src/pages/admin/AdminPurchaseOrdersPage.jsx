import { useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ClipboardList,
  Plus,
  RefreshCw,
  Search,
  AlertTriangle,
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
  Eye,
  X,
  ChevronDown,
  ChevronUp,
  Barcode,
  Loader2,
  FileText,
  Sparkles,
  Pencil,
  Ban,
  ZoomIn,
  ZoomOut,
  ExternalLink,
  Image as ImageIcon,
  Trash2,
  Save,
  Receipt,
  FileCheck2,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import api from '../../services/api';
import { formatVND, formatDateTime } from '../../utils/formatters';

const PO_STATUS_CONFIG = {
  ChoNCCXacNhan: {
    label: 'Chờ NCC xác nhận',
    badgeClass: 'bg-status-warning-bg text-status-warning-text border-status-warning-border',
    icon: Clock,
  },
  NCCDaXacNhan: {
    label: 'NCC đã xác nhận',
    badgeClass: 'bg-brand-50 text-brand-700 border-brand-200',
    icon: CheckCircle2,
  },
  NCCDangGiao: {
    label: 'NCC đang giao hàng',
    badgeClass: 'bg-accent-50 text-accent-700 border-accent-200',
    icon: Truck,
  },
  NCCDaGiaoKho: {
    label: 'Đã giao tới kho',
    badgeClass: 'bg-status-info-bg text-status-info-text border-status-info-border',
    icon: Package,
  },
  DaNhapKho: {
    label: 'Đã nhập kho',
    badgeClass: 'bg-status-success-bg text-status-success-text border-status-success-border',
    icon: PackageCheck,
  },
  TuChoi: {
    label: 'NCC từ chối',
    badgeClass: 'bg-status-danger-bg text-status-danger-text border-status-danger-border',
    icon: XCircle,
  },
};

const STATUS_TABS = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'ChoNCCXacNhan', label: 'Chờ NCC xác nhận' },
  { id: 'NCCDaXacNhan', label: 'NCC đã xác nhận' },
  { id: 'NCCDangGiao', label: 'NCC đang giao hàng' },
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
    trimmed.startsWith('data:')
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
  if (/\/raw\/upload\//i.test(trimmed)) return true;
  const cleanPath = trimmed.split('?')[0].split('#')[0];
  return cleanPath.endsWith('.pdf');
};

const parseMaybeJsonObject = (rawValue) => {
  if (rawValue && typeof rawValue === 'object' && !Array.isArray(rawValue)) {
    return rawValue;
  }
  if (typeof rawValue === 'string') {
    const trimmed = rawValue.trim();
    if (!trimmed || !trimmed.startsWith('{')) return null;
    try {
      const parsed = JSON.parse(trimmed);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  return null;
};

const parseSupplierDeliveryDocument = (rawAnhHoaDonNCC, explicitChungTu = null) => {
  const doc = parseMaybeJsonObject(explicitChungTu) || parseMaybeJsonObject(rawAnhHoaDonNCC);
  if (doc) {
    const rawAttachment = doc.TepDinhKemUrl || null;
    const attachmentUrl = rawAttachment ? formatImageUrl(rawAttachment) : '';
    return {
      isElectronicDoc: true,
      electronicDoc: doc,
      legacyUrl: attachmentUrl,
      isLegacyPdf: isPdfDocumentUrl(attachmentUrl),
    };
  }

  const rawText = typeof rawAnhHoaDonNCC === 'string' ? rawAnhHoaDonNCC.trim() : '';
  if (!rawText || rawText.startsWith('{')) {
    return {
      isElectronicDoc: false,
      electronicDoc: null,
      legacyUrl: '',
      isLegacyPdf: false,
    };
  }

  const legacyUrl = formatImageUrl(rawText);
  return {
    isElectronicDoc: false,
    electronicDoc: null,
    legacyUrl,
    isLegacyPdf: isPdfDocumentUrl(legacyUrl),
  };
};

const buildElectronicDocumentViewData = (po) => {
  if (!po) return null;
  const parsed = parseSupplierDeliveryDocument(po.AnhHoaDonNCC, po.ChungTuDienTu);
  const doc = parsed.electronicDoc;
  if (!doc) return null;

  const rawItems =
    Array.isArray(doc.DanhSachHangGiao) && doc.DanhSachHangGiao.length > 0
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
    doc.TongSoLuongGiao !== undefined && doc.TongSoLuongGiao !== null
      ? Number(doc.TongSoLuongGiao) || 0
      : items.reduce((sum, i) => sum + i.SoLuongGiao, 0);

  const tongTienChungTu =
    doc.TongTienChungTu !== undefined && doc.TongTienChungTu !== null
      ? Number(doc.TongTienChungTu) || 0
      : items.reduce((sum, i) => sum + i.ThanhTien, 0);

  return {
    isStructured: true,
    SoHoaDonNCC: doc.SoHoaDonNCC || po.SoHoaDonNCC || `CT-${po.MaPO}`,
    MaPO: doc.MaPO || po.MaPO,
    MaDonDatHang: doc.MaDonDatHang || po.MaDonDatHang,
    TenNhaCungCap: doc.TenNhaCungCap || po.TenNhaCungCap || 'Đơn vị Nhà cung cấp',
    MaSoThueNCC: doc.MaSoThueNCC || po.MaSoThueNCC || '',
    DiaChiNCC: po.DiaChiNCC || doc.DiaChiNCC || '',
    SoDienThoaiNCC: po.SoDienThoaiNCC || doc.SoDienThoaiNCC || '',
    EmailNCC: po.EmailNCC || doc.EmailNCC || '',
    NguoiXuatChungTu: doc.NguoiXuatChungTu || po.NguoiLienHeNCC || '',
    NgayXuatChungTu:
      doc.NgayXuatChungTu || po.NgayGiaoKho || po.NgayTao || new Date().toISOString(),
    GhiChuBanGiao: doc.GhiChuBanGiao ?? po.GhiChuNCC ?? '',
    TenAdminTao: po.TenAdminTao || 'SmartZone Admin',
    NgayGiaoKho: po.NgayGiaoKho || doc.NgayXuatChungTu || null,
    TrangThai: po.TrangThai,
    DanhSachHangGiao: items,
    TongSoMatHang: doc.TongSoMatHang ?? items.length,
    TongSoLuongGiao: tongSoLuongGiao,
    TongTienChungTu: tongTienChungTu,
    TepDinhKemUrl: doc.TepDinhKemUrl || null,
  };
};

const renderStatusBadge = (status) => {
  const cfg = PO_STATUS_CONFIG[status] || {
    label: status || 'Không rõ',
    badgeClass: 'bg-surface-subtle text-ink-secondary border-line',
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

const AdminPurchaseOrdersPage = () => {
  const navigate = useNavigate();

  // ── Danh sách PO & thống kê ──
  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [summary, setSummary] = useState({
    ALL: 0,
    ChoNCCXacNhan: 0,
    NCCDaXacNhan: 0,
    NCCDangGiao: 0,
    NCCDaGiaoKho: 0,
    DaNhapKho: 0,
    TuChoi: 0,
  });
  const [loadingPOs, setLoadingPOs] = useState(true);

  // ── Dữ liệu NCC & Biến thể (bao gồm cảnh báo tồn kho thấp) ──
  const [suppliers, setSuppliers] = useState([]);
  const [variants, setVariants] = useState([]);
  const [lowStockThreshold, setLowStockThreshold] = useState(5);
  const [loadingOptions, setLoadingOptions] = useState(true);

  // ── Bộ lọc danh sách PO ──
  const [activeStatus, setActiveStatus] = useState('ALL');
  const [filterSupplierId, setFilterSupplierId] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  // ── Khu vực cảnh báo tồn kho thấp ──
  const [showLowStockPanel, setShowLowStockPanel] = useState(true);
  const [lowStockSearch, setLowStockSearch] = useState('');

  // ── Modal xem chi tiết PO & Lightbox ảnh hóa đơn NCC / Chứng từ điện tử ──
  const [selectedPO, setSelectedPO] = useState(null);
  const [eDocModal, setEDocModal] = useState(null);
  const [invoiceLightbox, setInvoiceLightbox] = useState(null);
  const [isLightboxZoomed, setIsLightboxZoomed] = useState(false);

  // ── Modal sửa đơn PO (ChoNCCXacNhan) ──
  const [editModalPO, setEditModalPO] = useState(null);
  const [editNote, setEditNote] = useState('');
  const [editItems, setEditItems] = useState([]);
  const [editSkuOptions, setEditSkuOptions] = useState([]);
  const [loadingEditSkus, setLoadingEditSkus] = useState(false);
  const [editSkuSearch, setEditSkuSearch] = useState('');
  const [editSubmitting, setEditSubmitting] = useState(false);

  // ── Modal hủy đơn PO (ChoNCCXacNhan) ──
  const [cancelModalPO, setCancelModalPO] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelSubmitting, setCancelSubmitting] = useState(false);

  const fetchPurchaseOrders = useCallback(async () => {
    setLoadingPOs(true);
    try {
      const params = {};
      if (activeStatus !== 'ALL') params.status = activeStatus;
      if (filterSupplierId) params.maNhaCungCap = filterSupplierId;
      if (searchTerm.trim()) params.search = searchTerm.trim();

      const res = await api.get('/admin/purchase-orders', { params });
      const list = res.data?.data || [];
      setPurchaseOrders(list);
      if (res.data?.summary) {
        setSummary(res.data.summary);
      }
      return list;
    } catch (err) {
      toast.error(
        err.response?.data?.message || 'Không thể tải danh sách đơn đặt hàng nhà cung cấp'
      );
      return null;
    } finally {
      setLoadingPOs(false);
    }
  }, [activeStatus, filterSupplierId, searchTerm]);

  const fetchOptions = useCallback(async () => {
    setLoadingOptions(true);
    try {
      const res = await api.get('/admin/purchase-orders/options');
      const payload = res.data?.data || {};
      setSuppliers(payload.suppliers || []);
      setVariants(payload.variants || []);
      if (payload.threshold !== undefined) {
        setLowStockThreshold(Number(payload.threshold));
      }
    } catch (err) {
      toast.error(
        err.response?.data?.message || 'Không thể tải danh sách nhà cung cấp và biến thể sản phẩm'
      );
    } finally {
      setLoadingOptions(false);
    }
  }, []);

  useEffect(() => {
    fetchPurchaseOrders();
  }, [fetchPurchaseOrders]);

  useEffect(() => {
    fetchOptions();
  }, [fetchOptions]);

  const handleRefreshAll = () => {
    fetchPurchaseOrders();
    fetchOptions();
  };

  // ── Danh sách biến thể đang cảnh báo tồn thấp ──
  const lowStockVariants = useMemo(() => {
    const q = lowStockSearch.trim().toLowerCase();
    return variants.filter((v) => {
      if (!v.CanhBaoTonThap) return false;
      if (!q) return true;
      return (
        (v.TenSanPham || '').toLowerCase().includes(q) ||
        (v.MaSKU || '').toLowerCase().includes(q) ||
        (v.MauSac || '').toLowerCase().includes(q) ||
        (v.DungLuong || '').toLowerCase().includes(q) ||
        (v.TenNhaSanXuat || '').toLowerCase().includes(q)
      );
    });
  }, [variants, lowStockSearch]);

  const totalLowStockCount = useMemo(
    () => variants.filter((v) => v.CanhBaoTonThap).length,
    [variants]
  );

  // ── Điều hướng sang trang tạo PO độc lập ──
  const handleNavigateCreateEmpty = () => {
    navigate('/admin/purchase-orders/new');
  };

  const handleNavigateCreateForVariant = (variant) => {
    navigate('/admin/purchase-orders/new', {
      state: { presetVariant: variant },
    });
  };

  const handleNavigateCreateForManufacturerLowStock = (manufacturerId) => {
    navigate(
      `/admin/purchase-orders/new?manufacturerId=${encodeURIComponent(manufacturerId)}`
    );
  };

  // Nhóm số lượng biến thể sắp hết theo từng hãng sản xuất để hiện nút đặt nhanh
  const lowStockByManufacturer = useMemo(() => {
    const map = new Map();
    for (const v of variants) {
      if (!v.CanhBaoTonThap || !v.MaNhaSanXuat) continue;
      const key = v.MaNhaSanXuat;
      if (!map.has(key)) {
        map.set(key, {
          MaNhaSanXuat: key,
          TenNhaSanXuat: v.TenNhaSanXuat,
          count: 0,
        });
      }
      map.get(key).count += 1;
    }
    return Array.from(map.values());
  }, [variants]);

  const inProgressCount =
    (summary.NCCDaXacNhan || 0) + (summary.NCCDangGiao || 0) + (summary.NCCDaGiaoKho || 0);

  // ── Khóa cuộn nền & đóng modal trên cùng khi bấm Escape ──
  const hasOpenModal = Boolean(
    invoiceLightbox || eDocModal || cancelModalPO || editModalPO || selectedPO
  );

  useEffect(() => {
    if (!hasOpenModal) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (invoiceLightbox) {
        setInvoiceLightbox(null);
        setIsLightboxZoomed(false);
      } else if (eDocModal) {
        setEDocModal(null);
      } else if (cancelModalPO && !cancelSubmitting) {
        setCancelModalPO(null);
      } else if (editModalPO && !editSubmitting) {
        setEditModalPO(null);
      } else if (selectedPO) {
        setSelectedPO(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [
    hasOpenModal,
    invoiceLightbox,
    eDocModal,
    cancelModalPO,
    cancelSubmitting,
    editModalPO,
    editSubmitting,
    selectedPO,
  ]);

  const openInvoiceLightbox = (po) => {
    const parsedDoc = parseSupplierDeliveryDocument(po?.AnhHoaDonNCC, po?.ChungTuDienTu);
    const targetUrl = parsedDoc.legacyUrl;
    if (!targetUrl) return;
    setIsLightboxZoomed(false);
    setInvoiceLightbox({
      url: targetUrl,
      title: `Hóa đơn / Chứng từ NCC — ${po.MaPO}`,
      subtitle: `${po.TenNhaCungCap} • Số HĐ: ${po.SoHoaDonNCC || 'Chưa cập nhật'}`,
    });
  };

  // ── Sửa đơn PO (ChoNCCXacNhan) ──
  const openEditModal = async (po) => {
    if (!po || po.TrangThai !== 'ChoNCCXacNhan') return;
    setEditModalPO(po);
    setEditNote(po.GhiChuAdmin || '');
    setEditSkuSearch('');
    setEditItems(
      (po.ChiTiet || []).map((item) => ({
        MaBienThe: Number(item.MaBienThe),
        TenSanPham: item.TenSanPham,
        MaSKU: item.MaSKU,
        MauSac: item.MauSac || null,
        DungLuong: item.DungLuong || null,
        Anh: item.Anh || null,
        SoLuongDat: Number(item.SoLuongDat) || 1,
        DonGiaNhap: Number(item.DonGiaNhap) || 0,
        TonKhoHienTai: Number(item.TonKhoHienTai) || 0,
        GiaNhapGanNhat: Number(item.GiaNhapGanNhat) || 0,
      }))
    );

    setLoadingEditSkus(true);
    setEditSkuOptions([]);
    try {
      const res = await api.get('/admin/purchase-orders/skus', {
        params: { maNhaCungCap: po.MaNhaCungCap },
      });
      setEditSkuOptions(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (err) {
      toast.error(
        err.response?.data?.message ||
          'Không thể tải danh sách biến thể SKU của nhà cung cấp'
      );
    } finally {
      setLoadingEditSkus(false);
    }
  };

  const editSkuMap = useMemo(() => {
    const map = new Map();
    for (const sku of editSkuOptions) {
      map.set(Number(sku.MaBienThe), sku);
    }
    return map;
  }, [editSkuOptions]);

  const availableAddSkus = useMemo(() => {
    const existingIds = new Set(editItems.map((i) => Number(i.MaBienThe)));
    const q = editSkuSearch.trim().toLowerCase();
    return editSkuOptions.filter((sku) => {
      if (existingIds.has(Number(sku.MaBienThe))) return false;
      if (!q) return true;
      return (
        (sku.TenSanPham || '').toLowerCase().includes(q) ||
        (sku.MaSKU || '').toLowerCase().includes(q) ||
        (sku.MauSac || '').toLowerCase().includes(q) ||
        (sku.DungLuong || '').toLowerCase().includes(q) ||
        (sku.TenNhaSanXuat || '').toLowerCase().includes(q)
      );
    });
  }, [editSkuOptions, editItems, editSkuSearch]);

  const editTotals = useMemo(() => {
    const totalQty = editItems.reduce(
      (sum, item) => sum + (Number(item.SoLuongDat) > 0 ? Number(item.SoLuongDat) : 0),
      0
    );
    const totalValue = editItems.reduce((sum, item) => {
      const qty = Number(item.SoLuongDat) > 0 ? Number(item.SoLuongDat) : 0;
      const price = Number(item.DonGiaNhap) > 0 ? Number(item.DonGiaNhap) : 0;
      return sum + qty * price;
    }, 0);
    return { totalQty, totalValue };
  }, [editItems]);

  const handleUpdateEditItemField = (maBienThe, field, value) => {
    setEditItems((prev) =>
      prev.map((item) =>
        Number(item.MaBienThe) === Number(maBienThe)
          ? { ...item, [field]: value }
          : item
      )
    );
  };

  const handleRemoveEditItem = (maBienThe) => {
    setEditItems((prev) =>
      prev.filter((item) => Number(item.MaBienThe) !== Number(maBienThe))
    );
  };

  const handleAddEditSku = (sku) => {
    const variantId = Number(sku.MaBienThe);
    if (editItems.some((item) => Number(item.MaBienThe) === variantId)) {
      return;
    }
    const suggestedQty = Math.max(
      10,
      (Number(sku.TonToiThieu) || lowStockThreshold) * 2 - (Number(sku.TonKho) || 0)
    );
    const suggestedPrice =
      Number(sku.GiaBaoGia) > 0
        ? Number(sku.GiaBaoGia)
        : Number(sku.GiaNhapGanNhat) > 0
          ? Number(sku.GiaNhapGanNhat)
          : '';

    setEditItems((prev) => [
      ...prev,
      {
        MaBienThe: variantId,
        TenSanPham: sku.TenSanPham,
        MaSKU: sku.MaSKU,
        MauSac: sku.MauSac || null,
        DungLuong: sku.DungLuong || null,
        Anh: sku.Anh || null,
        SoLuongDat: suggestedQty,
        DonGiaNhap: suggestedPrice,
        TonKhoHienTai: Number(sku.TonKho) || 0,
        GiaNhapGanNhat: Number(sku.GiaNhapGanNhat) || 0,
      },
    ]);
  };

  const handleSubmitEdit = async (e) => {
    e.preventDefault();
    if (!editModalPO) return;

    if (editItems.length === 0) {
      toast.error('Đơn đặt hàng phải có ít nhất 1 biến thể sản phẩm');
      return;
    }

    const normalizedItems = [];
    for (let idx = 0; idx < editItems.length; idx += 1) {
      const item = editItems[idx];
      const qty = Number(item.SoLuongDat);
      const price = Number(item.DonGiaNhap);
      if (!Number.isInteger(qty) || qty <= 0) {
        toast.error(
          `SKU ${item.MaSKU || `#${item.MaBienThe}`}: Số lượng đặt phải là số nguyên lớn hơn 0`
        );
        return;
      }
      if (!Number.isFinite(price) || price <= 0) {
        toast.error(
          `SKU ${item.MaSKU || `#${item.MaBienThe}`}: Đơn giá nhập phải lớn hơn 0`
        );
        return;
      }
      normalizedItems.push({
        MaBienThe: Number(item.MaBienThe),
        SoLuongDat: qty,
        DonGiaNhap: price,
      });
    }

    setEditSubmitting(true);
    try {
      const targetId = editModalPO.MaDonDatHang;
      const res = await api.put(`/admin/purchase-orders/${targetId}`, {
        items: normalizedItems,
        GhiChuAdmin: editNote.trim(),
      });

      toast.success(
        res.data?.message || `Cập nhật đơn ${editModalPO.MaPO} thành công`
      );
      setEditModalPO(null);

      const freshList = await fetchPurchaseOrders();
      if (selectedPO && Number(selectedPO.MaDonDatHang) === Number(targetId)) {
        const updatedPO = Array.isArray(freshList)
          ? freshList.find((po) => Number(po.MaDonDatHang) === Number(targetId))
          : null;
        if (updatedPO) {
          setSelectedPO(updatedPO);
        }
      }
    } catch (err) {
      toast.error(
        err.response?.data?.message || 'Không thể cập nhật đơn đặt hàng NCC'
      );
    } finally {
      setEditSubmitting(false);
    }
  };

  // ── Hủy đơn PO (ChoNCCXacNhan) ──
  const openCancelModal = (po) => {
    if (!po || po.TrangThai !== 'ChoNCCXacNhan') return;
    setCancelModalPO(po);
    setCancelReason('');
  };

  const handleSubmitCancel = async (e) => {
    e.preventDefault();
    if (!cancelModalPO) return;

    setCancelSubmitting(true);
    try {
      const targetId = cancelModalPO.MaDonDatHang;
      const res = await api.put(`/admin/purchase-orders/${targetId}/cancel`, {
        LyDoHuy: cancelReason.trim(),
      });

      toast.success(
        res.data?.message || `Đã hủy đơn ${cancelModalPO.MaPO} thành công`
      );
      setCancelModalPO(null);

      const freshList = await fetchPurchaseOrders();
      if (selectedPO && Number(selectedPO.MaDonDatHang) === Number(targetId)) {
        const updatedPO = Array.isArray(freshList)
          ? freshList.find((po) => Number(po.MaDonDatHang) === Number(targetId))
          : null;
        if (updatedPO) {
          setSelectedPO(updatedPO);
        } else {
          const returnedData = res.data?.data || {};
          setSelectedPO((prev) =>
            prev
              ? {
                  ...prev,
                  TrangThai: returnedData.TrangThai || 'TuChoi',
                  LyDoTuChoi:
                    returnedData.LyDoTuChoi ||
                    prev.LyDoTuChoi ||
                    'Admin thu hồi / hủy đơn đặt hàng trước khi NCC xác nhận',
                }
              : null
          );
        }
      }
    } catch (err) {
      toast.error(
        err.response?.data?.message || 'Không thể hủy đơn đặt hàng NCC'
      );
    } finally {
      setCancelSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto w-full space-y-6">
      {/* ── Top Header & Actions ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-brand-700 text-white flex items-center justify-center shrink-0">
            <ClipboardList className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-ink tracking-tight">
              Đặt hàng nhập
            </h2>
            <p className="text-xs sm:text-sm text-ink-muted mt-0.5">
              Kiểm tra tồn kho thấp, tạo đơn đặt hàng nhập theo báo giá và gửi trực tiếp sang cổng Nhà cung cấp.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleRefreshAll}
            disabled={loadingPOs || loadingOptions}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-line bg-surface-card text-ink-secondary text-xs font-semibold hover:bg-surface-subtle hover:border-line-strong transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingPOs || loadingOptions ? 'animate-spin text-brand-600' : ''}`} aria-hidden="true" />
            <span className="hidden sm:inline">Làm mới</span>
          </button>

          <button
            type="button"
            onClick={handleNavigateCreateEmpty}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-700 text-white text-xs sm:text-sm font-semibold hover:bg-brand-800 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Tạo đơn đặt hàng NCC</span>
          </button>
        </div>
      </div>

      {/* ── KPI Summary Cards ── */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <div className="bg-surface-card rounded-2xl border border-line p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-ink-muted">Tổng đơn đặt hàng</span>
            <ClipboardList className="w-4 h-4 text-brand-700" aria-hidden="true" />
          </div>
          <p className="font-display text-2xl font-extrabold text-ink tabular-nums">{summary.ALL}</p>
          <p className="text-xs text-ink-muted mt-1">Tất cả đơn đặt hàng NCC</p>
        </div>

        <div className="bg-surface-card rounded-2xl border border-line p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-status-warning-text">Chờ NCC xác nhận</span>
            <Clock className="w-4 h-4 text-status-warning" aria-hidden="true" />
          </div>
          <p className="font-display text-2xl font-extrabold text-status-warning-text tabular-nums">{summary.ChoNCCXacNhan}</p>
          <p className="text-xs text-ink-muted mt-1">Vừa gửi sang cổng NCC</p>
        </div>

        <div className="bg-surface-card rounded-2xl border border-line p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-brand-700">Đang xử lý / Giao hàng</span>
            <Truck className="w-4 h-4 text-brand-700" aria-hidden="true" />
          </div>
          <p className="font-display text-2xl font-extrabold text-brand-700 tabular-nums">{inProgressCount}</p>
          <p className="text-xs text-ink-muted mt-1">Đã xác nhận &amp; đang giao kho</p>
        </div>

        <div className="bg-surface-card rounded-2xl border border-line p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-status-success-text">Đã nhập kho</span>
            <PackageCheck className="w-4 h-4 text-status-success" aria-hidden="true" />
          </div>
          <p className="font-display text-2xl font-extrabold text-status-success-text tabular-nums">{summary.DaNhapKho}</p>
          <p className="text-xs text-ink-muted mt-1">Hoàn tất nhập hàng</p>
        </div>

        <div className="col-span-2 lg:col-span-1 bg-status-danger-bg/60 rounded-2xl border border-status-danger-border p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-status-danger-text">SKU sắp hết hàng</span>
            <AlertTriangle className="w-4 h-4 text-status-danger" aria-hidden="true" />
          </div>
          <p className="font-display text-2xl font-extrabold text-status-danger-text tabular-nums">{totalLowStockCount}</p>
          <p className="text-xs text-status-danger-text/80 mt-1 tabular-nums">
            Tồn kho ≤ {lowStockThreshold} sản phẩm
          </p>
        </div>
      </div>

      {/* ── Cảnh báo Tồn kho thấp (Biến thể sắp hết hàng) ── */}
      <div className="bg-surface-card rounded-2xl border border-status-danger-border overflow-hidden">
        <div className="px-5 py-4 bg-status-danger-bg/55 border-b border-status-danger-border/70 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-status-danger-bg border border-status-danger-border text-status-danger flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-display text-base font-bold text-ink">
                  Cảnh báo biến thể sắp hết hàng
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-status-danger-bg text-status-danger-text border border-status-danger-border tabular-nums">
                  {totalLowStockCount} SKU cần nhập
                </span>
              </div>
              <p className="text-xs text-ink-muted mt-0.5 tabular-nums">
                Hiển thị các biến thể có tồn kho ≤ {lowStockThreshold}. Bấm đặt nhập nhanh để tạo đơn đặt hàng gửi Nhà cung cấp.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {lowStockByManufacturer.map((grp) => (
              <button
                key={grp.MaNhaSanXuat}
                type="button"
                onClick={() => handleNavigateCreateForManufacturerLowStock(grp.MaNhaSanXuat)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-status-danger text-white text-xs font-semibold hover:bg-status-danger-strong transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                Đặt nhanh {grp.TenNhaSanXuat} ({grp.count} SKU)
              </button>
            ))}

            <button
              type="button"
              onClick={() => setShowLowStockPanel((prev) => !prev)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-line bg-surface-card text-ink-secondary text-xs font-semibold hover:bg-surface-subtle transition-colors cursor-pointer"
            >
              {showLowStockPanel ? (
                <>
                  Thu gọn <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                </>
              ) : (
                <>
                  Mở rộng <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                </>
              )}
            </button>
          </div>
        </div>

        {showLowStockPanel && (
          <div>
            {loadingOptions ? (
              <div className="py-8 flex items-center justify-center gap-2 text-ink-muted text-sm">
                <Loader2 className="w-4 h-4 animate-spin text-brand-600" aria-hidden="true" />
                Đang kiểm tra tồn kho biến thể...
              </div>
            ) : totalLowStockCount === 0 ? (
              <div className="p-5">
                <div className="py-5 text-center text-sm text-status-success-text bg-status-success-bg rounded-xl">
                  <CheckCircle2 className="w-5 h-5 mx-auto mb-1 text-status-success" aria-hidden="true" />
                  Hiện không có biến thể SKU nào dưới mức tồn tối thiểu ({lowStockThreshold}).
                </div>
              </div>
            ) : (
              <>
                <div className="px-5 py-3.5 border-b border-line-subtle">
                  <div className="relative max-w-sm">
                    <Search className="w-4 h-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                    <input
                      type="text"
                      value={lowStockSearch}
                      onChange={(e) => setLowStockSearch(e.target.value)}
                      placeholder="Lọc biến thể sắp hết theo tên, SKU, hãng..."
                      className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-line bg-surface-subtle/50 text-ink placeholder-ink-subtle focus:bg-surface-card focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 outline-none transition-colors"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto lg:overflow-x-visible">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-surface-subtle/70 border-b border-line text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                        <th className="py-2.5 px-5">Sản phẩm / Biến thể SKU</th>
                        <th className="py-2.5 px-4 whitespace-nowrap">Hãng sản xuất</th>
                        <th className="py-2.5 px-4 text-right whitespace-nowrap">Tồn kho</th>
                        <th className="py-2.5 px-4 text-right whitespace-nowrap">Giá nhập gần nhất</th>
                        <th className="py-2.5 px-5 text-right whitespace-nowrap">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line-subtle text-sm">
                      {lowStockVariants.map((v) => (
                        <tr key={v.MaBienThe} className="hover:bg-surface-subtle/50 transition-colors">
                          <td className="py-3 px-5">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-lg bg-surface-subtle overflow-hidden shrink-0 flex items-center justify-center">
                                {v.Anh ? (
                                  <img
                                    src={formatImageUrl(v.Anh)}
                                    alt={v.TenSanPham}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <Package className="w-4 h-4 text-ink-subtle" aria-hidden="true" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="font-semibold text-ink truncate max-w-[260px]">
                                  {v.TenSanPham}
                                </p>
                                <div className="flex items-center gap-2 text-xs text-ink-muted flex-wrap mt-0.5">
                                  <span className="inline-flex items-center gap-1 font-mono bg-surface-subtle px-1.5 py-0.5 rounded text-[11px] text-ink-secondary">
                                    <Barcode className="w-3 h-3" aria-hidden="true" />
                                    {v.MaSKU}
                                  </span>
                                  {(v.MauSac || v.DungLuong) && (
                                    <span>
                                      {[v.MauSac, v.DungLuong].filter(Boolean).join(' · ')}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <span className="inline-flex items-center gap-1.5 text-ink-secondary font-medium text-xs bg-surface-subtle px-2.5 py-1 rounded-lg">
                              <Building2 className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
                              {v.TenNhaSanXuat}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right tabular-nums">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border ${
                                v.TonKho === 0
                                  ? 'bg-status-danger-bg text-status-danger-text border-status-danger-border'
                                  : 'bg-status-warning-bg text-status-warning-text border-status-warning-border'
                              }`}
                            >
                              {v.TonKho === 0 ? 'Hết hàng (0)' : `Còn ${v.TonKho}`}
                              <span className="font-normal opacity-80">/ {v.TonToiThieu}</span>
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-semibold text-ink-secondary whitespace-nowrap tabular-nums">
                            {v.GiaNhapGanNhat > 0 ? formatVND(v.GiaNhapGanNhat) : (
                              <span className="text-xs text-ink-subtle font-normal">Chưa có giá nhập</span>
                            )}
                          </td>
                          <td className="py-3 px-5 text-right">
                            <button
                              type="button"
                              onClick={() => handleNavigateCreateForVariant(v)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-50 text-brand-700 border border-brand-200 text-xs font-semibold hover:bg-brand-700 hover:text-white hover:border-brand-700 transition-colors cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                              Tạo PO nhập
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* ── Danh sách Đơn Đặt Hàng Nhà Cung Cấp ── */}
      <div className="bg-surface-card rounded-2xl border border-line overflow-hidden">
        {/* Tabs trạng thái */}
        <div className="px-4 sm:px-5 pt-3.5 border-b border-line flex items-center gap-1.5 overflow-x-auto">
          {STATUS_TABS.map((tab) => {
            const active = activeStatus === tab.id;
            const count = summary[tab.id] ?? 0;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveStatus(tab.id)}
                className={`relative pb-3 px-3 text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer border-b-2 ${
                  active
                    ? 'text-brand-700 border-brand-700'
                    : 'text-ink-muted border-transparent hover:text-ink'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`ml-1.5 px-1.5 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                    active ? 'bg-brand-100 text-brand-700' : 'bg-surface-subtle text-ink-muted'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Filter bar */}
        <div className="p-4 sm:p-5 border-b border-line-subtle flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm theo mã đơn đặt, nhà cung cấp, tên sản phẩm, SKU..."
              className="w-full pl-10 pr-4 py-2 text-sm rounded-xl border border-line bg-surface-subtle/50 text-ink placeholder-ink-subtle focus:bg-surface-card focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 outline-none transition-colors"
            />
          </div>

          <select
            value={filterSupplierId}
            onChange={(e) => setFilterSupplierId(e.target.value)}
            className="px-3.5 py-2 text-sm rounded-xl border border-line bg-surface-card text-ink-secondary font-medium focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 outline-none sm:w-64"
          >
            <option value="">Tất cả Nhà cung cấp</option>
            {suppliers.map((s) => (
              <option key={s.MaNhaCungCap} value={s.MaNhaCungCap}>
                {s.TenNhaCungCap}
              </option>
            ))}
          </select>
        </div>

        {/* Table */}
        <div className="overflow-x-auto lg:overflow-x-visible">
          {loadingPOs ? (
            <div className="py-14 flex flex-col items-center justify-center gap-2 text-ink-muted">
              <Loader2 className="w-6 h-6 animate-spin text-brand-600" aria-hidden="true" />
              <span className="text-sm">Đang tải danh sách đơn đặt hàng NCC...</span>
            </div>
          ) : purchaseOrders.length === 0 ? (
            <div className="py-14 px-4 text-center">
              <div className="w-12 h-12 rounded-xl bg-surface-subtle text-ink-subtle flex items-center justify-center mx-auto mb-3">
                <ClipboardList className="w-6 h-6" aria-hidden="true" />
              </div>
              <h4 className="font-display text-base font-bold text-ink mb-1">
                Chưa có đơn đặt hàng nhà cung cấp nào
              </h4>
              <p className="text-sm text-ink-muted mb-4 max-w-md mx-auto">
                Bắt đầu tạo đơn đặt hàng nhập từ cảnh báo tồn kho thấp hoặc bấm nút bên dưới để gửi yêu cầu nhập hàng tới NCC.
              </p>
              <button
                type="button"
                onClick={handleNavigateCreateEmpty}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-700 text-white text-sm font-semibold hover:bg-brand-800 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Tạo đơn đặt hàng NCC đầu tiên
              </button>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-subtle/70 border-b border-line text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="py-3 pl-5 pr-3 whitespace-nowrap">Mã đơn đặt</th>
                  <th className="py-3 px-3">Nhà cung cấp</th>
                  <th className="py-3 px-3">Biến thể đặt nhập</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Tổng giá trị</th>
                  <th className="py-3 px-3 whitespace-nowrap">Trạng thái</th>
                  <th className="py-3 px-3 whitespace-nowrap">Ngày tạo</th>
                  <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-subtle text-sm">
                {purchaseOrders.map((po) => (
                  <tr key={po.MaDonDatHang} className="hover:bg-surface-subtle/50 transition-colors">
                    <td className="py-3.5 pl-5 pr-3 whitespace-nowrap">
                      <span className="font-mono font-bold text-brand-700 bg-brand-50 px-2.5 py-1 rounded-lg border border-brand-200 text-xs">
                        {po.MaPO}
                      </span>
                      {po.SoHoaDonNCC && (
                        <p className="text-[11px] text-ink-muted mt-1">
                          HĐ NCC: <span className="font-mono font-semibold text-ink-secondary">{po.SoHoaDonNCC}</span>
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-3">
                      <p className="font-semibold text-ink">{po.TenNhaCungCap}</p>
                      <div className="flex items-center gap-2 text-xs text-ink-muted mt-0.5 tabular-nums">
                        {po.SoDienThoaiNCC && <span>{po.SoDienThoaiNCC}</span>}
                        {po.EmailNCC && <span className="truncate max-w-[160px]">{po.EmailNCC}</span>}
                      </div>
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="space-y-1">
                        <p className="text-xs font-semibold text-ink-secondary tabular-nums">
                          {po.SoMatHang} biến thể · Tổng SL: {po.TongSoLuongDat}
                        </p>
                        <div className="flex flex-wrap gap-1">
                          {po.ChiTiet.slice(0, 2).map((item) => (
                            <span
                              key={item.MaCT}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-surface-subtle text-ink-secondary text-[11px]"
                            >
                              <span className="font-medium truncate max-w-[150px]">
                                {item.TenSanPham}
                              </span>
                              <span className="text-ink-muted tabular-nums">×{item.SoLuongDat}</span>
                            </span>
                          ))}
                          {po.ChiTiet.length > 2 && (
                            <span className="px-2 py-0.5 rounded-md bg-brand-50 text-brand-700 text-[11px] font-semibold">
                              +{po.ChiTiet.length - 2} SKU khác
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-3 text-right whitespace-nowrap tabular-nums">
                      <p className="font-bold text-ink">{formatVND(po.TongGiaTri)}</p>
                    </td>
                    <td className="py-3.5 px-3">{renderStatusBadge(po.TrangThai)}</td>
                    <td className="py-3.5 px-3 whitespace-nowrap text-xs text-ink-muted tabular-nums">
                      <p className="font-medium text-ink-secondary">{formatDateTime(po.NgayTao)}</p>
                      <p className="text-ink-subtle mt-0.5">Bởi: {po.TenAdminTao}</p>
                    </td>
                    <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {po.TrangThai === 'ChoNCCXacNhan' && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditModal(po)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-status-warning-border bg-status-warning-bg text-status-warning-text text-xs font-semibold hover:bg-status-warning-border/35 transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                              Sửa đơn
                            </button>
                            <button
                              type="button"
                              onClick={() => openCancelModal(po)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-status-danger-border bg-status-danger-bg text-status-danger-text text-xs font-semibold hover:bg-status-danger-border/35 transition-colors cursor-pointer"
                            >
                              <Ban className="w-3.5 h-3.5" aria-hidden="true" />
                              Hủy đơn
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedPO(po)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line bg-surface-card text-ink-secondary text-xs font-semibold hover:bg-brand-50 hover:text-brand-700 hover:border-brand-200 transition-colors cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          Xem
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* MODAL XEM CHI TIẾT ĐƠN ĐẶT HÀNG NCC */}
      {selectedPO &&
        createPortal(
          <div
            className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4 animate-backdrop-in"
            role="dialog"
            aria-modal="true"
            onClick={() => setSelectedPO(null)}
          >
          <div
            className="bg-surface-card rounded-2xl shadow-modal w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden animate-modal-in"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-line flex items-center justify-between bg-surface-subtle/50">
              <div className="flex items-center gap-3 flex-wrap">
                <span className="font-mono text-sm font-bold text-brand-700 bg-brand-50 border border-brand-200 px-3 py-1 rounded-lg">
                  {selectedPO.MaPO}
                </span>
                {renderStatusBadge(selectedPO.TrangThai)}
                <span className="text-xs text-ink-muted tabular-nums">
                  Tạo lúc {formatDateTime(selectedPO.NgayTao)} bởi <strong className="text-ink-secondary">{selectedPO.TenAdminTao}</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPO(null)}
                aria-label="Đóng"
                className="p-2 rounded-lg text-ink-subtle hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto space-y-5 custom-scrollbar">
              {/* Tiến độ đơn PO */}
              {(() => {
                const rejected = selectedPO.TrangThai === 'TuChoi';
                const steps = [
                  { label: 'Tạo đơn', time: selectedPO.NgayTao },
                  { label: 'NCC xác nhận', time: selectedPO.NgayXacNhan },
                  { label: 'NCC giao kho', time: selectedPO.NgayGiaoKho },
                ];
                return (
                  <div className="p-4 rounded-xl bg-surface-subtle/75">
                    <p className="text-xs font-semibold text-ink-muted mb-3">
                      Tiến độ đơn hàng
                    </p>
                    <div className="grid grid-cols-3 gap-3">
                      {steps.map((s, idx) => {
                        const done = !!s.time;
                        return (
                          <div key={idx} className="flex flex-col items-center text-center gap-1">
                            <span
                              className={`w-3 h-3 rounded-full ${
                                done ? 'bg-status-success' : 'bg-line-strong'
                              }`}
                            />
                            <span className="text-xs font-semibold text-ink">{s.label}</span>
                            <span className="text-[11px] text-ink-muted tabular-nums">
                              {done ? formatDateTime(s.time) : 'Chưa có'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                    {rejected && (
                      <p className="mt-3 text-xs text-status-danger-text bg-status-danger-bg border border-status-danger-border rounded-lg px-3 py-2">
                        <strong>Đơn bị từ chối/hủy.</strong> Lý do: {selectedPO.LyDoTuChoi || 'Không có'}
                      </p>
                    )}
                  </div>
                );
              })()}

              {/* Thông tin NCC & Ghi chú */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-surface-subtle/75 space-y-1.5">
                  <p className="text-xs font-semibold text-ink-muted">Nhà cung cấp</p>
                  <p className="font-display text-base font-bold text-ink flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-brand-700" aria-hidden="true" />
                    {selectedPO.TenNhaCungCap}
                  </p>
                  {selectedPO.SoDienThoaiNCC && (
                    <p className="text-xs text-ink-secondary flex items-center gap-2 tabular-nums">
                      <Phone className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
                      {selectedPO.SoDienThoaiNCC}
                    </p>
                  )}
                  {selectedPO.EmailNCC && (
                    <p className="text-xs text-ink-secondary flex items-center gap-2">
                      <Mail className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
                      {selectedPO.EmailNCC}
                    </p>
                  )}
                  {selectedPO.DiaChiNCC && (
                    <p className="text-xs text-ink-secondary flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-ink-subtle shrink-0" aria-hidden="true" />
                      <span>{selectedPO.DiaChiNCC}</span>
                    </p>
                  )}
                </div>

                <div className="p-4 rounded-xl bg-surface-subtle/75 space-y-2">
                  <p className="text-xs font-semibold text-ink-muted">Thông tin đơn &amp; Hóa đơn NCC</p>
                  <div className="text-xs text-ink-secondary space-y-1.5">
                    <p>
                      <span className="text-ink-muted">Ghi chú Admin:</span>{' '}
                      <span className="font-medium text-ink">
                        {selectedPO.GhiChuAdmin || 'Không có ghi chú'}
                      </span>
                    </p>
                    <p>
                      <span className="text-ink-muted">Phản hồi từ NCC:</span>{' '}
                      <span className="font-medium text-ink">
                        {selectedPO.GhiChuNCC || 'Chưa có phản hồi'}
                      </span>
                    </p>
                    <p>
                      <span className="text-ink-muted">Số hóa đơn NCC:</span>{' '}
                      <span className="font-mono font-semibold text-ink">
                        {selectedPO.SoHoaDonNCC || 'Chưa cập nhật'}
                      </span>
                    </p>
                  </div>
                </div>
              </div>

              {/* Lý do từ chối / thu hồi (nếu có) */}
              {selectedPO.LyDoTuChoi && (
                <div className="p-3.5 rounded-xl bg-status-danger-bg border border-status-danger-border flex items-start gap-2.5 text-xs text-status-danger-text">
                  <XCircle className="w-4 h-4 text-status-danger shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="font-bold">Lý do hủy / từ chối đơn</p>
                    <p className="mt-0.5 leading-relaxed">{selectedPO.LyDoTuChoi}</p>
                  </div>
                </div>
              )}

              {/* Khu vực xem trực tiếp chứng từ giao hàng điện tử hoặc tệp hóa đơn NCC */}
              {(selectedPO.AnhHoaDonNCC || selectedPO.ChungTuDienTu || selectedPO.SoHoaDonNCC) && (() => {
                const parsedDoc = parseSupplierDeliveryDocument(
                  selectedPO.AnhHoaDonNCC,
                  selectedPO.ChungTuDienTu
                );
                const eDocData = parsedDoc.isElectronicDoc
                  ? buildElectronicDocumentViewData(selectedPO)
                  : null;
                const invoiceUrl = parsedDoc.legacyUrl;
                const isPdf = parsedDoc.isLegacyPdf;

                if (eDocData) {
                  return (
                    <div className="rounded-xl bg-status-success-bg/55 border border-status-success-border overflow-hidden">
                      <div className="px-4 py-3 border-b border-status-success-border/70 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-status-success-bg border border-status-success-border text-status-success flex items-center justify-center shrink-0">
                            <FileCheck2 className="w-4 h-4" aria-hidden="true" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="text-xs font-bold text-ink">
                                Chứng từ giao hàng / Hóa đơn điện tử NCC
                              </p>
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-status-success-bg border border-status-success-border text-[10px] font-bold text-status-success-text">
                                <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                                HĐĐT
                              </span>
                            </div>
                            <p className="text-[11px] text-ink-secondary tabular-nums">
                              Số HĐĐT:{' '}
                              <span className="font-mono font-bold text-brand-800">
                                {eDocData.SoHoaDonNCC}
                              </span>
                              {eDocData.NguoiXuatChungTu && ` · Người lập: ${eDocData.NguoiXuatChungTu}`}
                              {eDocData.NgayXuatChungTu && ` · ${formatDateTime(eDocData.NgayXuatChungTu)}`}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setEDocModal(eDocData)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-700 hover:bg-brand-800 text-white text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                            Xem chứng từ điện tử
                          </button>
                          {invoiceUrl && (
                            <button
                              type="button"
                              onClick={() => openInvoiceLightbox(selectedPO)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-card border border-line text-ink-secondary hover:bg-surface-subtle text-xs font-semibold transition-colors cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                              Tệp gốc
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="px-4 py-3 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
                        <div>
                          <span className="text-ink-muted block">Mã số thuế NCC</span>
                          <strong className="font-mono text-ink">
                            {eDocData.MaSoThueNCC || 'Chưa cập nhật'}
                          </strong>
                        </div>
                        <div>
                          <span className="text-ink-muted block">Số mặt hàng</span>
                          <strong className="text-ink">{eDocData.TongSoMatHang} biến thể</strong>
                        </div>
                        <div>
                          <span className="text-ink-muted block">Tổng SL bàn giao</span>
                          <strong className="font-mono text-ink">{eDocData.TongSoLuongGiao} máy</strong>
                        </div>
                        <div>
                          <span className="text-ink-muted block">Tổng tiền chứng từ</span>
                          <strong className="text-status-success-text font-bold">
                            {formatVND(eDocData.TongTienChungTu)}
                          </strong>
                        </div>
                      </div>
                    </div>
                  );
                }

                return (
                  <div className="rounded-xl bg-brand-50/60 overflow-hidden">
                    <div className="px-4 py-3 border-b border-brand-200/70 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-brand-100 text-brand-700 flex items-center justify-center shrink-0">
                          <Receipt className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-ink">
                            Chứng từ / Hóa đơn Nhà cung cấp
                          </p>
                          <p className="text-[11px] text-ink-secondary">
                            Số hóa đơn:{' '}
                            <span className="font-mono font-bold text-brand-800">
                              {selectedPO.SoHoaDonNCC || 'Chưa cập nhật'}
                            </span>
                          </p>
                        </div>
                      </div>

                      {invoiceUrl && (
                        <div className="flex items-center gap-2 shrink-0">
                          {!isPdf && (
                            <button
                              type="button"
                              onClick={() => openInvoiceLightbox(selectedPO)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-700 hover:bg-brand-800 text-white text-xs font-semibold transition-colors cursor-pointer"
                            >
                              <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                              Phóng to ảnh
                            </button>
                          )}
                          <a
                            href={invoiceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-card border border-brand-200 text-brand-700 hover:bg-brand-50 text-xs font-semibold transition-colors"
                          >
                            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                            Mở tab mới
                          </a>
                        </div>
                      )}
                    </div>

                    <div className="p-4">
                      {!invoiceUrl ? (
                        <p className="text-xs text-status-warning-text">
                          NCC chưa tải lên tệp chứng từ / ảnh hóa đơn.
                        </p>
                      ) : isPdf ? (
                        <div className="space-y-2.5">
                          <div className="rounded-xl overflow-hidden border border-line bg-surface-card">
                            <iframe
                              src={invoiceUrl}
                              title={`Chứng từ PDF ${selectedPO.MaPO}`}
                              className="w-full h-80 sm:h-96"
                            />
                          </div>
                          <p className="text-[11px] text-ink-muted flex items-center justify-between gap-2 flex-wrap">
                            <span>
                              Tệp chứng từ định dạng PDF — nếu trình duyệt chặn xem nhúng, vui lòng dùng nút &ldquo;Mở tab mới&rdquo;.
                            </span>
                            <a
                              href={invoiceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-semibold text-brand-700 hover:underline inline-flex items-center gap-1"
                            >
                              <ExternalLink className="w-3 h-3" aria-hidden="true" />
                              Mở PDF ở tab mới
                            </a>
                          </p>
                        </div>
                      ) : (
                        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                          <button
                            type="button"
                            onClick={() => openInvoiceLightbox(selectedPO)}
                            className="group relative rounded-xl overflow-hidden border border-line bg-surface-card hover:border-brand-400 transition-colors cursor-zoom-in shrink-0 self-start"
                            title="Bấm để phóng to ảnh hóa đơn"
                          >
                            <img
                              src={invoiceUrl}
                              alt={`Hóa đơn ${selectedPO.SoHoaDonNCC || selectedPO.MaPO}`}
                              className="w-full sm:w-44 h-36 object-cover"
                            />
                            <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-ink/80 text-white text-[11px] font-semibold">
                              <ZoomIn className="w-3 h-3" aria-hidden="true" />
                              Phóng to
                            </span>
                          </button>

                          <div className="space-y-1.5 text-xs text-ink-secondary">
                            <p className="font-semibold text-ink">
                              Ảnh chụp hóa đơn / phiếu giao hàng từ {selectedPO.TenNhaCungCap}
                            </p>
                            <p className="text-ink-muted leading-relaxed">
                              Admin có thể đối chiếu trực tiếp chứng từ ngay trên đơn PO mà không cần đợi Kho lập phiếu nhập.
                            </p>
                            <button
                              type="button"
                              onClick={() => openInvoiceLightbox(selectedPO)}
                              className="inline-flex items-center gap-1.5 text-brand-700 font-semibold hover:underline cursor-pointer pt-0.5"
                            >
                              <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                              Xem ảnh kích thước lớn
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Bảng chi tiết biến thể */}
              <div>
                <h4 className="font-display text-sm font-bold text-ink mb-2.5 flex items-center gap-2 tabular-nums">
                  <FileText className="w-4 h-4 text-brand-700" aria-hidden="true" />
                  Danh sách biến thể đặt nhập ({selectedPO.ChiTiet.length} SKU)
                </h4>
                <div className="overflow-x-auto border-y border-line">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-surface-subtle/70 border-b border-line text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                        <th className="py-2.5 px-3.5">Sản phẩm / SKU</th>
                        <th className="py-2.5 px-3.5 text-right">SL đặt</th>
                        <th className="py-2.5 px-3.5 text-right">Đơn giá nhập</th>
                        <th className="py-2.5 px-3.5 text-right">Thành tiền</th>
                        <th className="py-2.5 px-3.5 text-right">Thực nhận / Đạt / Lỗi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line-subtle">
                      {selectedPO.ChiTiet.map((item) => (
                        <tr key={item.MaCT}>
                          <td className="py-2.5 px-3.5">
                            <p className="font-semibold text-ink">{item.TenSanPham}</p>
                            <p className="text-xs text-ink-muted">
                              <span className="font-mono">{item.MaSKU}</span>
                              {(item.MauSac || item.DungLuong) &&
                                ` · ${[item.MauSac, item.DungLuong].filter(Boolean).join(' - ')}`}
                            </p>
                          </td>
                          <td className="py-2.5 px-3.5 text-right font-bold text-ink tabular-nums">
                            {item.SoLuongDat}
                          </td>
                          <td className="py-2.5 px-3.5 text-right text-ink-secondary whitespace-nowrap tabular-nums">
                            {formatVND(item.DonGiaNhap)}
                          </td>
                          <td className="py-2.5 px-3.5 text-right font-semibold text-ink whitespace-nowrap tabular-nums">
                            {formatVND(item.ThanhTien)}
                          </td>
                          <td className="py-2.5 px-3.5 text-right text-xs tabular-nums">
                            <span className="text-ink-secondary font-medium">{item.SoLuongThucNhan}</span>
                            {' / '}
                            <span className="text-status-success-text font-semibold">{item.SoLuongDatYeuCau}</span>
                            {' / '}
                            <span className="text-status-danger-text font-semibold">{item.SoLuongLoi}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-surface-subtle/60 border-t border-line font-bold tabular-nums">
                        <td className="py-3 px-3.5 text-ink-secondary">Tổng cộng</td>
                        <td className="py-3 px-3.5 text-right text-ink">
                          {selectedPO.TongSoLuongDat}
                        </td>
                        <td className="py-3 px-3.5" />
                        <td className="py-3 px-3.5 text-right text-brand-700 text-base whitespace-nowrap">
                          {formatVND(selectedPO.TongGiaTri)}
                        </td>
                        <td className="py-3 px-3.5" />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-3.5 border-t border-line bg-canvas flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {selectedPO.TrangThai === 'ChoNCCXacNhan' && (
                  <>
                    <button
                      type="button"
                      onClick={() => openEditModal(selectedPO)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-status-warning-border bg-status-warning-bg text-status-warning-text text-sm font-semibold hover:bg-status-warning-border/35 transition-colors cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" aria-hidden="true" />
                      Sửa đơn
                    </button>
                    <button
                      type="button"
                      onClick={() => openCancelModal(selectedPO)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-status-danger-border bg-status-danger-bg text-status-danger-text text-sm font-semibold hover:bg-status-danger-border/35 transition-colors cursor-pointer"
                    >
                      <Ban className="w-4 h-4" aria-hidden="true" />
                      Hủy đơn
                    </button>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={() => setSelectedPO(null)}
                className="px-4 py-2 rounded-xl border border-line bg-surface-card text-ink-secondary text-sm font-semibold hover:bg-surface-subtle transition-colors cursor-pointer ml-auto"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL SỬA ĐƠN ĐẶT HÀNG NCC (CHỈ KHI ChoNCCXacNhan) */}
      {editModalPO &&
        createPortal(
          <div
            className="fixed inset-0 z-[55] bg-ink/55 flex items-center justify-center p-4 animate-backdrop-in"
            role="dialog"
            aria-modal="true"
            onClick={() => !editSubmitting && setEditModalPO(null)}
          >
          <div
            className="bg-surface-card rounded-2xl shadow-modal w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-modal-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-line flex items-center justify-between bg-status-warning-bg/50">
              <div className="min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h3 className="font-display text-base font-bold text-ink">
                    Chỉnh sửa đơn đặt hàng {editModalPO.MaPO}
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-status-warning-bg text-status-warning-text border border-status-warning-border">
                    Chờ NCC xác nhận
                  </span>
                </div>
                <p className="text-xs text-ink-muted mt-0.5">
                  Nhà cung cấp: <strong className="text-ink-secondary">{editModalPO.TenNhaCungCap}</strong> — Thay đổi SKU, số lượng, đơn giá nhập hoặc ghi chú trước khi NCC xác nhận.
                </p>
              </div>
              <button
                type="button"
                disabled={editSubmitting}
                onClick={() => setEditModalPO(null)}
                aria-label="Đóng"
                className="p-2 rounded-lg text-ink-subtle hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer disabled:opacity-50"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSubmitEdit} className="flex flex-col flex-1 overflow-hidden">
              <div className="p-6 overflow-y-auto space-y-5 custom-scrollbar">
                <div>
                  <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                    Ghi chú gửi Nhà cung cấp (GhiChuAdmin)
                  </label>
                  <textarea
                    rows={2}
                    value={editNote}
                    onChange={(e) => setEditNote(e.target.value)}
                    placeholder="Nhập yêu cầu giao hàng, thời gian dự kiến hoặc lưu ý cho NCC..."
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-line bg-surface-card text-ink placeholder-ink-subtle focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 outline-none transition-colors"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <h4 className="font-display text-sm font-bold text-ink flex items-center gap-2 tabular-nums">
                      <FileText className="w-4 h-4 text-brand-700" aria-hidden="true" />
                      Biến thể đặt nhập ({editItems.length} SKU)
                    </h4>
                    <div className="text-xs text-ink-secondary tabular-nums">
                      Tổng SL: <strong className="text-ink">{editTotals.totalQty}</strong> · Tổng tiền:{' '}
                      <strong className="text-brand-700 text-sm">{formatVND(editTotals.totalValue)}</strong>
                    </div>
                  </div>

                  {editItems.length === 0 ? (
                    <div className="py-6 px-4 text-center rounded-xl border border-dashed border-status-danger-border bg-status-danger-bg/60 text-xs text-status-danger-text font-medium">
                      Đơn đặt hàng chưa có biến thể nào. Vui lòng chọn thêm ít nhất 1 SKU của nhà cung cấp bên dưới.
                    </div>
                  ) : (
                    <div className="overflow-x-auto border-y border-line">
                      <table className="w-full text-left border-collapse text-sm">
                        <thead>
                          <tr className="bg-surface-subtle/70 border-b border-line text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                            <th className="py-2.5 px-3">Sản phẩm / SKU</th>
                            <th className="py-2.5 px-3 w-28 text-right">Số lượng</th>
                            <th className="py-2.5 px-3 w-44 text-right">Đơn giá nhập (₫)</th>
                            <th className="py-2.5 px-3 text-right">Thành tiền</th>
                            <th className="py-2.5 px-3 w-14 text-center">Xóa</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line-subtle">
                          {editItems.map((item) => {
                            const skuInfo = editSkuMap.get(Number(item.MaBienThe));
                            const quotePrice =
                              skuInfo && Number(skuInfo.GiaBaoGia) > 0
                                ? Number(skuInfo.GiaBaoGia)
                                : null;
                            const lineQty = Number(item.SoLuongDat) > 0 ? Number(item.SoLuongDat) : 0;
                            const linePrice = Number(item.DonGiaNhap) > 0 ? Number(item.DonGiaNhap) : 0;

                            return (
                              <tr key={item.MaBienThe} className="hover:bg-surface-subtle/50">
                                <td className="py-2.5 px-3">
                                  <div className="flex items-center gap-2.5">
                                    <div className="w-9 h-9 rounded-lg bg-surface-subtle overflow-hidden shrink-0 flex items-center justify-center">
                                      {item.Anh ? (
                                        <img
                                          src={formatImageUrl(item.Anh)}
                                          alt={item.TenSanPham}
                                          className="w-full h-full object-cover"
                                        />
                                      ) : (
                                        <Package className="w-4 h-4 text-ink-subtle" aria-hidden="true" />
                                      )}
                                    </div>
                                    <div className="min-w-0">
                                      <p className="font-semibold text-ink text-xs sm:text-sm truncate max-w-[230px]">
                                        {item.TenSanPham}
                                      </p>
                                      <p className="text-[11px] text-ink-muted">
                                        <span className="font-mono">{item.MaSKU}</span>
                                        {(item.MauSac || item.DungLuong) &&
                                          ` · ${[item.MauSac, item.DungLuong].filter(Boolean).join(' - ')}`}
                                      </p>
                                      {quotePrice && Number(item.DonGiaNhap) !== quotePrice && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleUpdateEditItemField(
                                              item.MaBienThe,
                                              'DonGiaNhap',
                                              quotePrice
                                            )
                                          }
                                          className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700 hover:underline cursor-pointer tabular-nums"
                                        >
                                          Áp dụng giá báo giá NCC: {formatVND(quotePrice)}
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                </td>
                                <td className="py-2.5 px-3">
                                  <input
                                    type="number"
                                    min={1}
                                    step={1}
                                    value={item.SoLuongDat}
                                    onChange={(e) =>
                                      handleUpdateEditItemField(
                                        item.MaBienThe,
                                        'SoLuongDat',
                                        e.target.value
                                      )
                                    }
                                    className="w-24 ml-auto block px-2.5 py-1.5 text-right font-bold text-ink tabular-nums rounded-lg border border-line focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 outline-none"
                                  />
                                </td>
                                <td className="py-2.5 px-3">
                                  <input
                                    type="number"
                                    min={1}
                                    step={1000}
                                    value={item.DonGiaNhap}
                                    onChange={(e) =>
                                      handleUpdateEditItemField(
                                        item.MaBienThe,
                                        'DonGiaNhap',
                                        e.target.value
                                      )
                                    }
                                    className="w-40 ml-auto block px-2.5 py-1.5 text-right font-semibold text-ink tabular-nums rounded-lg border border-line focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 outline-none"
                                  />
                                </td>
                                <td className="py-2.5 px-3 text-right font-bold text-ink whitespace-nowrap tabular-nums">
                                  {formatVND(lineQty * linePrice)}
                                </td>
                                <td className="py-2.5 px-3 text-center">
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveEditItem(item.MaBienThe)}
                                    title="Xóa SKU khỏi đơn"
                                    aria-label="Xóa SKU khỏi đơn"
                                    className="p-1.5 rounded-lg text-ink-subtle hover:bg-status-danger-bg hover:text-status-danger transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Thêm biến thể SKU khác của NCC */}
                <div className="rounded-xl bg-surface-subtle/75 p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-ink-secondary">
                      Thêm biến thể SKU khác từ {editModalPO.TenNhaCungCap}
                    </h4>
                    <div className="relative sm:w-72">
                      <Search className="w-3.5 h-3.5 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                      <input
                        type="text"
                        value={editSkuSearch}
                        onChange={(e) => setEditSkuSearch(e.target.value)}
                        placeholder="Tìm tên sản phẩm, SKU để thêm..."
                        className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-line bg-surface-card text-ink placeholder-ink-subtle focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 outline-none"
                      />
                    </div>
                  </div>

                  {loadingEditSkus ? (
                    <div className="py-4 flex items-center justify-center gap-2 text-xs text-ink-muted">
                      <Loader2 className="w-4 h-4 animate-spin text-brand-600" aria-hidden="true" />
                      Đang tải danh sách SKU của nhà cung cấp...
                    </div>
                  ) : availableAddSkus.length === 0 ? (
                    <p className="text-xs text-ink-muted py-2 text-center">
                      {editSkuSearch.trim()
                        ? 'Không tìm thấy SKU phù hợp chưa có trong đơn.'
                        : 'Tất cả SKU hợp lệ của nhà cung cấp này đã có trong đơn.'}
                    </p>
                  ) : (
                    <div className="max-h-48 overflow-y-auto divide-y divide-line-subtle rounded-lg bg-surface-card custom-scrollbar">
                      {availableAddSkus.slice(0, 30).map((sku) => (
                        <div
                          key={sku.MaBienThe}
                          className="px-3 py-2 flex items-center justify-between gap-3 hover:bg-brand-50/40"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-ink truncate">
                              {sku.TenSanPham}
                            </p>
                            <div className="flex items-center gap-2 text-[11px] text-ink-muted flex-wrap tabular-nums">
                              <span className="font-mono bg-surface-subtle px-1.5 py-0.2 rounded">
                                {sku.MaSKU}
                              </span>
                              {(sku.MauSac || sku.DungLuong) && (
                                <span>
                                  {[sku.MauSac, sku.DungLuong].filter(Boolean).join(' · ')}
                                </span>
                              )}
                              <span>Tồn: {sku.TonKho}</span>
                              {Number(sku.GiaBaoGia) > 0 ? (
                                <span className="text-status-success-text font-semibold">
                                  Báo giá: {formatVND(sku.GiaBaoGia)}
                                </span>
                              ) : Number(sku.GiaNhapGanNhat) > 0 ? (
                                <span>Nhập gần nhất: {formatVND(sku.GiaNhapGanNhat)}</span>
                              ) : null}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleAddEditSku(sku)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-brand-50 border border-brand-200 text-brand-700 text-xs font-semibold hover:bg-brand-700 hover:text-white transition-colors shrink-0 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                            Thêm
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="px-6 py-3.5 border-t border-line bg-canvas flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={editSubmitting}
                  onClick={() => setEditModalPO(null)}
                  className="px-4 py-2 rounded-xl border border-line bg-surface-card text-ink-secondary text-sm font-semibold hover:bg-surface-subtle transition-colors cursor-pointer disabled:opacity-60"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={editSubmitting || editItems.length === 0}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
                >
                  {editSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Save className="w-4 h-4" aria-hidden="true" />
                  )}
                  Lưu thay đổi
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL XÁC NHẬN HỦY ĐƠN PO (CHỈ KHI ChoNCCXacNhan) */}
      {cancelModalPO &&
        createPortal(
          <div
            className="fixed inset-0 z-[55] bg-ink/55 flex items-center justify-center p-4 animate-backdrop-in"
            role="dialog"
            aria-modal="true"
            onClick={() => !cancelSubmitting && setCancelModalPO(null)}
          >
          <div
            className="bg-surface-card rounded-2xl shadow-modal w-full max-w-lg overflow-hidden animate-modal-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-line flex items-center justify-between bg-status-danger-bg/60">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-status-danger-bg border border-status-danger-border text-status-danger flex items-center justify-center shrink-0">
                  <Ban className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-ink">
                    Hủy &amp; Thu hồi đơn {cancelModalPO.MaPO}
                  </h3>
                  <p className="text-xs text-ink-muted">
                    Nhà cung cấp: {cancelModalPO.TenNhaCungCap}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={cancelSubmitting}
                onClick={() => setCancelModalPO(null)}
                aria-label="Đóng"
                className="p-2 rounded-lg text-ink-subtle hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer disabled:opacity-50"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSubmitCancel}>
              <div className="p-6 space-y-4">
                <div className="p-3.5 rounded-xl bg-status-warning-bg text-xs text-status-warning-text space-y-1">
                  <p className="font-bold">Lưu ý trước khi thu hồi đơn:</p>
                  <p className="leading-relaxed tabular-nums">
                    Đơn <strong>{cancelModalPO.MaPO}</strong> ({cancelModalPO.SoMatHang} SKU · tổng giá trị{' '}
                    <strong>{formatVND(cancelModalPO.TongGiaTri)}</strong>) sẽ chuyển sang trạng thái{' '}
                    <strong>Từ chối / Đã hủy</strong> và hệ thống sẽ gửi thông báo thu hồi đến cổng Nhà cung cấp.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                    Lý do hủy / thu hồi đơn (tùy chọn)
                  </label>
                  <textarea
                    rows={3}
                    maxLength={200}
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="Nhập lý do hủy hoặc thu hồi đơn đặt hàng..."
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-line bg-surface-card text-ink placeholder-ink-subtle focus:border-status-danger focus:ring-2 focus:ring-status-danger/15 outline-none transition-colors"
                  />
                </div>
              </div>

              <div className="px-6 py-3.5 border-t border-line bg-canvas flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={cancelSubmitting}
                  onClick={() => setCancelModalPO(null)}
                  className="px-4 py-2 rounded-xl border border-line bg-surface-card text-ink-secondary text-sm font-semibold hover:bg-surface-subtle transition-colors cursor-pointer disabled:opacity-60"
                >
                  Quay lại
                </button>
                <button
                  type="submit"
                  disabled={cancelSubmitting}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-status-danger hover:bg-status-danger-strong text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
                >
                  {cancelSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Ban className="w-4 h-4" aria-hidden="true" />
                  )}
                  Xác nhận hủy đơn
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL XEM & IN CHỨNG TỪ ĐIỆN TỬ NCC */}
      {eDocModal &&
        createPortal(
          <div
            className="sz-edoc-print-backdrop fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-5 bg-ink/75 animate-backdrop-in"
            onClick={() => setEDocModal(null)}
          >
            <style>{`
              @media print {
                @page { size: A4 portrait; margin: 12mm; }
                html, body {
                  background: #ffffff !important;
                  overflow: visible !important;
                  height: auto !important;
                  -webkit-print-color-adjust: exact;
                  print-color-adjust: exact;
                }
                body > *:not(.sz-edoc-print-backdrop) { display: none !important; }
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
                .sz-edoc-no-print { display: none !important; }
              }
            `}</style>
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="po-edoc-modal-title"
              onClick={(e) => e.stopPropagation()}
              className="sz-edoc-print-modal bg-surface-card rounded-2xl border border-line shadow-modal w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-modal-in"
            >
              <div className="sz-edoc-no-print px-5 sm:px-6 py-3.5 bg-ink text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <h3 id="po-edoc-modal-title" className="font-display text-sm sm:text-base font-bold truncate">
                    Chứng từ điện tử NCC — {eDocModal.MaPO}
                  </h3>
                  <p className="text-xs text-slate-300 mt-0.5 truncate">
                    Số chứng từ: <strong className="font-mono text-white">{eDocModal.SoHoaDonNCC}</strong>
                    {eDocModal.MaSoThueNCC ? ` · MST: ${eDocModal.MaSoThueNCC}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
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
                    onClick={() => setEDocModal(null)}
                    aria-label="Đóng chứng từ điện tử"
                    className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="sz-edoc-print-scroll flex-1 overflow-y-auto bg-surface-subtle/70 p-4 sm:p-6">
                <div className="sz-edoc-print-sheet bg-white border border-line rounded-xl p-6 sm:p-8 text-ink space-y-6">
                  <div className="pb-5 border-b-2 border-ink flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex items-center gap-3">
                        <img src="/assets/logo.png" alt="SmartZone" className="h-9 w-auto object-contain" />
                        <span className="h-6 w-px bg-line-strong" aria-hidden="true" />
                        <span className="text-xs font-bold text-ink-secondary uppercase tracking-wider">
                          SmartZone Supply Chain
                        </span>
                      </div>
                      <h2 className="font-display text-xl sm:text-2xl font-extrabold text-ink tracking-tight">
                        CHỨNG TỪ GIAO HÀNG / HÓA ĐƠN ĐIỆN TỬ
                      </h2>
                    </div>
                    <div className="sm:text-right space-y-1.5 text-xs shrink-0">
                      <div>
                        <span className="text-ink-muted">Số HĐĐT: </span>
                        <span className="font-mono font-bold text-sm text-brand-700">{eDocModal.SoHoaDonNCC}</span>
                      </div>
                      <div>
                        <span className="text-ink-muted">Mã đơn đặt hàng: </span>
                        <span className="font-mono font-bold text-ink">{eDocModal.MaPO}</span>
                      </div>
                      <div className="tabular-nums">
                        <span className="text-ink-muted">Ngày lập: </span>
                        <span className="font-semibold text-ink">{formatDateTime(eDocModal.NgayXuatChungTu)}</span>
                      </div>
                      <div className="pt-1">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                            eDocModal.TrangThai === 'DaNhapKho'
                              ? 'bg-status-success-bg text-status-success-text border-status-success-border'
                              : eDocModal.TrangThai === 'TuChoi'
                              ? 'bg-status-danger-bg text-status-danger-text border-status-danger-border'
                              : 'bg-brand-50 text-brand-700 border-brand-200'
                          }`}
                        >
                          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                          {eDocModal.TrangThai === 'DaNhapKho'
                            ? 'Đã nhập kho'
                            : eDocModal.TrangThai === 'TuChoi'
                            ? 'Từ chối / Trả hàng'
                            : 'Đã giao tới kho'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-line border border-line rounded-xl">
                    <div className="p-4 space-y-1.5 text-xs">
                      <h4 className="font-display text-xs font-extrabold uppercase tracking-wider text-brand-700">
                        Đơn vị phát hành (Bên giao hàng)
                      </h4>
                      <p className="font-display text-sm font-bold text-ink">{eDocModal.TenNhaCungCap}</p>
                      <p className="text-ink-secondary">
                        <span className="text-ink-muted">Mã số thuế: </span>
                        <strong className="font-mono font-semibold text-ink">{eDocModal.MaSoThueNCC || 'Chưa cập nhật'}</strong>
                      </p>
                      <p className="text-ink-secondary">
                        <span className="text-ink-muted">Người lập chứng từ: </span>
                        <strong className="font-semibold text-ink">{eDocModal.NguoiXuatChungTu || '—'}</strong>
                      </p>
                      {eDocModal.DiaChiNCC && (
                        <p className="text-ink-secondary">
                          <span className="text-ink-muted">Địa chỉ: </span>
                          {eDocModal.DiaChiNCC}
                        </p>
                      )}
                    </div>
                    <div className="p-4 space-y-1.5 text-xs">
                      <h4 className="font-display text-xs font-extrabold uppercase tracking-wider text-status-success-text">
                        Đơn vị nhận hàng (Bên tiếp nhận)
                      </h4>
                      <p className="font-display text-sm font-bold text-ink">Kho trung tâm SmartZone</p>
                      <p className="text-ink-secondary">
                        <span className="text-ink-muted">Người lập đơn PO: </span>
                        <strong className="font-semibold text-ink">{eDocModal.TenAdminTao}</strong>
                      </p>
                      <p className="text-ink-secondary tabular-nums">
                        <span className="text-ink-muted">Thời điểm bàn giao kho: </span>
                        <strong className="font-semibold text-ink">
                          {formatDateTime(eDocModal.NgayGiaoKho || eDocModal.NgayXuatChungTu)}
                        </strong>
                      </p>
                    </div>
                  </div>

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
                          {eDocModal.DanhSachHangGiao.map((item, idx) => (
                            <tr key={item.key}>
                              <td className="py-2.5 px-3 text-center font-semibold text-ink-muted tabular-nums">{idx + 1}</td>
                              <td className="py-2.5 px-3">
                                <p className="font-semibold text-ink">{item.TenSanPham}</p>
                                {(item.MauSac || item.DungLuong) && (
                                  <p className="text-xs text-ink-muted mt-0.5">
                                    {[item.MauSac, item.DungLuong].filter(Boolean).join(' · ')}
                                  </p>
                                )}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-xs font-semibold text-ink-secondary">{item.MaSKU}</td>
                              <td className="py-2.5 px-3 text-center font-bold text-ink tabular-nums">{item.SoLuongGiao}</td>
                              <td className="py-2.5 px-3 text-right text-ink-secondary whitespace-nowrap tabular-nums">{formatVND(item.DonGiaNhap)}</td>
                              <td className="py-2.5 px-4 text-right font-bold text-ink whitespace-nowrap tabular-nums">{formatVND(item.ThanhTien)}</td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr className="bg-surface-subtle/80 border-t-2 border-line-strong">
                            <td colSpan={3} className="py-3 px-4 font-bold text-ink">
                              Tổng cộng ({eDocModal.TongSoMatHang} biến thể sản phẩm)
                            </td>
                            <td className="py-3 px-3 text-center font-extrabold text-ink tabular-nums">{eDocModal.TongSoLuongGiao}</td>
                            <td className="py-3 px-3 text-right text-xs font-semibold text-ink-muted">Tổng tiền:</td>
                            <td className="py-3 px-4 text-right font-display text-base sm:text-lg font-extrabold text-brand-700 whitespace-nowrap tabular-nums">
                              {formatVND(eDocModal.TongTienChungTu)}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>

                  {eDocModal.GhiChuBanGiao && (
                    <div className="px-4 py-3 rounded-xl bg-surface-subtle/60 border border-line text-xs">
                      <span className="font-bold text-ink">Ghi chú bàn giao: </span>
                      <span className="text-ink-secondary">{eDocModal.GhiChuBanGiao}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* LIGHTBOX PHÓNG TO ẢNH HÓA ĐƠN / CHỨNG TỪ NCC */}
      {invoiceLightbox &&
        createPortal(
          <div
            className="fixed inset-0 z-[60] bg-ink/85 flex items-center justify-center p-4 animate-backdrop-in"
            onClick={() => {
              setInvoiceLightbox(null);
              setIsLightboxZoomed(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-5xl bg-surface-card rounded-2xl shadow-modal overflow-hidden flex flex-col max-h-[92vh] animate-modal-in"
            >
            <div className="px-5 py-3.5 bg-ink text-white flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h4 className="font-display font-bold text-sm sm:text-base truncate flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-brand-300 shrink-0" aria-hidden="true" />
                  {invoiceLightbox.title}
                </h4>
                {invoiceLightbox.subtitle && (
                  <p className="text-xs text-white/75 truncate mt-0.5">
                    {invoiceLightbox.subtitle}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsLightboxZoomed((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  {isLightboxZoomed ? (
                    <>
                      <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Thu gọn</span>
                    </>
                  ) : (
                    <>
                      <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Phóng to</span>
                    </>
                  )}
                </button>
                <a
                  href={invoiceLightbox.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Mở ảnh gốc</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setInvoiceLightbox(null);
                    setIsLightboxZoomed(false);
                  }}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                  aria-label="Đóng ảnh hóa đơn"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-ink p-4 flex items-center justify-center">
              <img
                src={invoiceLightbox.url}
                alt={invoiceLightbox.title}
                onClick={() => setIsLightboxZoomed((prev) => !prev)}
                title={isLightboxZoomed ? 'Bấm để thu gọn' : 'Bấm để phóng to'}
                className={`rounded-lg transition-transform duration-200 ${
                  isLightboxZoomed
                    ? 'w-auto max-w-none scale-125 sm:scale-150 origin-top cursor-zoom-out my-8'
                    : 'max-w-full max-h-[75vh] object-contain cursor-zoom-in'
                }`}
              />
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default AdminPurchaseOrdersPage;
