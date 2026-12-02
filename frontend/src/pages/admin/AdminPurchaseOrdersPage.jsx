import { useState, useEffect, useCallback, useMemo } from 'react';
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
  Trash2,
  Send,
  X,
  ChevronDown,
  ChevronUp,
  Barcode,
  Loader2,
  FileText,
  Sparkles,
  UserCheck,
  AlertCircle,
} from 'lucide-react';
import api from '../../services/api';
import { formatVND, formatDateTime } from '../../utils/formatters';

const PO_STATUS_CONFIG = {
  ChoNCCXacNhan: {
    label: 'Chờ NCC xác nhận',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    icon: Clock,
  },
  NCCDaXacNhan: {
    label: 'NCC đã xác nhận',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    icon: CheckCircle2,
  },
  NCCDangGiao: {
    label: 'NCC đang giao',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    icon: Truck,
  },
  NCCDaGiaoKho: {
    label: 'Đã giao tới kho',
    badgeClass: 'bg-cyan-50 text-cyan-700 border-cyan-200',
    icon: Package,
  },
  DaNhapKho: {
    label: 'Đã nhập kho',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    icon: PackageCheck,
  },
  TuChoi: {
    label: 'NCC từ chối',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    icon: XCircle,
  },
};

const STATUS_TABS = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'ChoNCCXacNhan', label: 'Chờ NCC xác nhận' },
  { id: 'NCCDaXacNhan', label: 'NCC đã xác nhận' },
  { id: 'NCCDangGiao', label: 'NCC đang giao' },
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

const AdminPurchaseOrdersPage = () => {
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

  // ── Modal xem chi tiết PO ──
  const [selectedPO, setSelectedPO] = useState(null);

  // ── Modal tạo đơn đặt hàng NCC (PO) ──
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [formSupplierId, setFormSupplierId] = useState('');
  const [formNote, setFormNote] = useState('');
  const [formItems, setFormItems] = useState([]); // [{ MaBienThe, SoLuongDat, DonGiaNhap, variant }]
  const [onlySupplierVariants, setOnlySupplierVariants] = useState(true);
  const [onlyLowStockInModal, setOnlyLowStockInModal] = useState(false);
  const [modalVariantSearch, setModalVariantSearch] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchPurchaseOrders = useCallback(async () => {
    setLoadingPOs(true);
    try {
      const params = {};
      if (activeStatus !== 'ALL') params.status = activeStatus;
      if (filterSupplierId) params.maNhaCungCap = filterSupplierId;
      if (searchTerm.trim()) params.search = searchTerm.trim();

      const res = await api.get('/admin/purchase-orders', { params });
      setPurchaseOrders(res.data?.data || []);
      if (res.data?.summary) {
        setSummary(res.data.summary);
      }
    } catch (err) {
      toast.error(
        err.response?.data?.message || 'Không thể tải danh sách đơn đặt hàng nhà cung cấp'
      );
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

  // ── NCC đang được chọn trong Modal tạo PO ──
  const selectedSupplierObj = useMemo(
    () => suppliers.find((s) => String(s.MaNhaSanXuat) === String(formSupplierId)) || null,
    [suppliers, formSupplierId]
  );

  // ── Danh sách biến thể gợi ý hiển thị trong Modal tạo PO ──
  const modalCandidateVariants = useMemo(() => {
    const q = modalVariantSearch.trim().toLowerCase();
    const selectedIds = new Set(formItems.map((i) => i.MaBienThe));

    return variants
      .filter((v) => {
        if (onlySupplierVariants && formSupplierId) {
          if (String(v.MaNhaSanXuat) !== String(formSupplierId)) return false;
        }
        if (onlyLowStockInModal && !v.CanhBaoTonThap) return false;
        if (q) {
          const match =
            (v.TenSanPham || '').toLowerCase().includes(q) ||
            (v.MaSKU || '').toLowerCase().includes(q) ||
            (v.MauSac || '').toLowerCase().includes(q) ||
            (v.DungLuong || '').toLowerCase().includes(q) ||
            (v.TenNhaSanXuat || '').toLowerCase().includes(q);
          if (!match) return false;
        }
        return true;
      })
      .map((v) => ({
        ...v,
        isSelected: selectedIds.has(v.MaBienThe),
      }));
  }, [
    variants,
    onlySupplierVariants,
    formSupplierId,
    onlyLowStockInModal,
    modalVariantSearch,
    formItems,
  ]);

  // ── Helper tạo dòng PO mặc định từ 1 biến thể ──
  const buildDraftItem = (variant) => {
    const suggestedQty = Math.max(10, (variant.TonToiThieu || lowStockThreshold) * 2 - (variant.TonKho || 0));
    const suggestedPrice =
      variant.GiaNhapGanNhat > 0
        ? variant.GiaNhapGanNhat
        : variant.GiaBan > 0
          ? Math.round(variant.GiaBan * 0.8)
          : '';
    return {
      MaBienThe: variant.MaBienThe,
      SoLuongDat: suggestedQty,
      DonGiaNhap: suggestedPrice,
      variant,
    };
  };

  // ── Mở Modal tạo PO trống ──
  const openCreateModalEmpty = () => {
    setFormSupplierId(suppliers.length === 1 ? String(suppliers[0].MaNhaSanXuat) : '');
    setFormNote('');
    setFormItems([]);
    setOnlySupplierVariants(true);
    setOnlyLowStockInModal(false);
    setModalVariantSearch('');
    setCreateModalOpen(true);
  };

  // ── Mở Modal tạo PO từ 1 biến thể cảnh báo tồn thấp ──
  const openCreateModalForVariant = (variant) => {
    setFormSupplierId(variant.MaNhaSanXuat ? String(variant.MaNhaSanXuat) : '');
    setFormNote(`Đặt nhập bổ sung tồn kho cho SKU ${variant.MaSKU}`);
    setFormItems([buildDraftItem(variant)]);
    setOnlySupplierVariants(Boolean(variant.MaNhaSanXuat));
    setOnlyLowStockInModal(false);
    setModalVariantSearch('');
    setCreateModalOpen(true);
  };

  // ── Mở Modal tạo PO gom toàn bộ biến thể sắp hết hàng theo 1 NCC ──
  const openCreateModalForSupplierLowStock = (supplierId) => {
    const matchingLowStock = variants.filter(
      (v) => v.CanhBaoTonThap && String(v.MaNhaSanXuat) === String(supplierId)
    );
    setFormSupplierId(String(supplierId));
    setFormNote('Đặt nhập bổ sung các biến thể dưới mức tồn tối thiểu');
    setFormItems(matchingLowStock.map(buildDraftItem));
    setOnlySupplierVariants(true);
    setOnlyLowStockInModal(false);
    setModalVariantSearch('');
    setCreateModalOpen(true);
  };

  const handleToggleVariantInDraft = (variant) => {
    setFormItems((prev) => {
      const exists = prev.some((item) => item.MaBienThe === variant.MaBienThe);
      if (exists) {
        return prev.filter((item) => item.MaBienThe !== variant.MaBienThe);
      }
      // Nếu chưa chọn NCC, tự động gợi ý chọn NCC của biến thể đầu tiên
      if (!formSupplierId && variant.MaNhaSanXuat) {
        setFormSupplierId(String(variant.MaNhaSanXuat));
      }
      return [...prev, buildDraftItem(variant)];
    });
  };

  const handleAddAllLowStockOfSelectedSupplier = () => {
    if (!formSupplierId) {
      toast.error('Vui lòng chọn Nhà cung cấp trước');
      return;
    }
    const candidates = variants.filter(
      (v) => v.CanhBaoTonThap && String(v.MaNhaSanXuat) === String(formSupplierId)
    );
    if (candidates.length === 0) {
      toast('Nhà cung cấp này hiện không có biến thể nào dưới mức tồn tối thiểu', { icon: 'ℹ️' });
      return;
    }
    setFormItems((prev) => {
      const existingIds = new Set(prev.map((i) => i.MaBienThe));
      const newItems = candidates
        .filter((v) => !existingIds.has(v.MaBienThe))
        .map(buildDraftItem);
      if (newItems.length === 0) {
        toast('Tất cả biến thể sắp hết của NCC này đã có trong đơn', { icon: 'ℹ️' });
        return prev;
      }
      toast.success(`Đã thêm ${newItems.length} biến thể sắp hết hàng vào đơn PO`);
      return [...prev, ...newItems];
    });
  };

  const handleUpdateDraftItem = (maBienThe, field, value) => {
    setFormItems((prev) =>
      prev.map((item) =>
        item.MaBienThe === maBienThe ? { ...item, [field]: value } : item
      )
    );
  };

  const handleRemoveDraftItem = (maBienThe) => {
    setFormItems((prev) => prev.filter((item) => item.MaBienThe !== maBienThe));
  };

  const draftTotals = useMemo(() => {
    const totalQty = formItems.reduce((sum, i) => sum + (Number(i.SoLuongDat) || 0), 0);
    const totalAmount = formItems.reduce(
      (sum, i) => sum + (Number(i.SoLuongDat) || 0) * (Number(i.DonGiaNhap) || 0),
      0
    );
    return { totalQty, totalAmount };
  }, [formItems]);

  const handleSubmitPO = async (e) => {
    e.preventDefault();

    if (!formSupplierId) {
      toast.error('Vui lòng chọn Nhà cung cấp');
      return;
    }
    if (formItems.length === 0) {
      toast.error('Vui lòng chọn ít nhất 1 biến thể SKU cần đặt hàng');
      return;
    }

    for (const item of formItems) {
      const qty = Number(item.SoLuongDat);
      const price = Number(item.DonGiaNhap);
      if (!Number.isInteger(qty) || qty <= 0) {
        toast.error(`SKU ${item.variant?.MaSKU || item.MaBienThe}: Số lượng đặt phải là số nguyên > 0`);
        return;
      }
      if (!Number.isFinite(price) || price <= 0) {
        toast.error(`SKU ${item.variant?.MaSKU || item.MaBienThe}: Đơn giá nhập theo báo giá phải > 0`);
        return;
      }
    }

    setSubmitting(true);
    try {
      const payload = {
        MaNhaCungCap: Number(formSupplierId),
        GhiChuAdmin: formNote.trim() || undefined,
        items: formItems.map((item) => ({
          MaBienThe: item.MaBienThe,
          SoLuongDat: Number(item.SoLuongDat),
          DonGiaNhap: Number(item.DonGiaNhap),
        })),
      };

      const res = await api.post('/admin/purchase-orders', payload);
      toast.success(res.data?.message || 'Tạo đơn đặt hàng NCC thành công!');
      setCreateModalOpen(false);
      setActiveStatus('ALL');
      fetchPurchaseOrders();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể tạo đơn đặt hàng nhà cung cấp');
    } finally {
      setSubmitting(false);
    }
  };

  // Nhóm số lượng biến thể sắp hết theo từng NCC để hiện nút đặt nhanh
  const lowStockBySupplier = useMemo(() => {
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

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1440px] mx-auto space-y-6">
      {/* ── Top Header & Actions ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-sm shadow-blue-600/25">
              <ClipboardList className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                Đặt hàng Nhà cung cấp (PO)
              </h2>
              <p className="text-sm text-slate-500">
                Kiểm tra tồn kho thấp, tạo đơn đặt hàng nhập theo báo giá và gửi trực tiếp sang cổng Nhà cung cấp.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleRefreshAll}
            disabled={loadingPOs || loadingOptions}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 hover:border-slate-300 transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${loadingPOs || loadingOptions ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Làm mới</span>
          </button>

          <button
            type="button"
            onClick={openCreateModalEmpty}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 shadow-sm shadow-blue-600/25 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>+ Tạo đơn đặt hàng NCC</span>
          </button>
        </div>
      </div>

      {/* ── KPI Summary Cards ── */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
              Tổng đơn PO
            </span>
            <ClipboardList className="w-4 h-4 text-blue-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900">{summary.ALL}</p>
          <p className="text-xs text-slate-400 mt-1">Tất cả đơn đặt hàng NCC</p>
        </div>

        <div className="bg-white rounded-2xl border border-amber-200/80 p-4 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-amber-700 uppercase tracking-wide">
              Chờ NCC xác nhận
            </span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-2xl font-bold text-amber-700">{summary.ChoNCCXacNhan}</p>
          <p className="text-xs text-slate-400 mt-1">Vừa gửi sang cổng NCC</p>
        </div>

        <div className="bg-white rounded-2xl border border-indigo-200/80 p-4 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-indigo-700 uppercase tracking-wide">
              Đang xử lý / Giao
            </span>
            <Truck className="w-4 h-4 text-indigo-600" />
          </div>
          <p className="text-2xl font-bold text-indigo-700">{inProgressCount}</p>
          <p className="text-xs text-slate-400 mt-1">Đã xác nhận & đang giao kho</p>
        </div>

        <div className="bg-white rounded-2xl border border-emerald-200/80 p-4 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-emerald-700 uppercase tracking-wide">
              Đã nhập kho
            </span>
            <PackageCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-emerald-700">{summary.DaNhapKho}</p>
          <p className="text-xs text-slate-400 mt-1">Hoàn tất nhập hàng</p>
        </div>

        <div className="col-span-2 lg:col-span-1 bg-rose-50/70 rounded-2xl border border-rose-200 p-4 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-rose-700 uppercase tracking-wide">
              SKU sắp hết hàng
            </span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <p className="text-2xl font-bold text-rose-700">{totalLowStockCount}</p>
          <p className="text-xs text-rose-600/80 mt-1">
            Tồn kho ≤ {lowStockThreshold} sản phẩm
          </p>
        </div>
      </div>

      {/* ── Cảnh báo Tồn kho thấp (Biến thể sắp hết hàng) ── */}
      <div className="bg-white rounded-2xl border border-rose-200/90 shadow-sm overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-rose-50 via-amber-50/50 to-white border-b border-rose-100 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-bold text-slate-900">
                  Cảnh báo biến thể sắp hết hàng
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-700">
                  {totalLowStockCount} SKU cần nhập
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Hiển thị các biến thể có tồn kho ≤ {lowStockThreshold}. Bấm đặt nhập nhanh để tạo PO gửi Nhà cung cấp.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {lowStockBySupplier.map((grp) => (
              <button
                key={grp.MaNhaSanXuat}
                type="button"
                onClick={() => openCreateModalForSupplierLowStock(grp.MaNhaSanXuat)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition-colors shadow-sm cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Đặt nhanh {grp.TenNhaSanXuat} ({grp.count} SKU)
              </button>
            ))}

            <button
              type="button"
              onClick={() => setShowLowStockPanel((prev) => !prev)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-600 text-xs font-medium hover:bg-slate-50 transition-colors cursor-pointer"
            >
              {showLowStockPanel ? (
                <>
                  Thu gọn <ChevronUp className="w-3.5 h-3.5" />
                </>
              ) : (
                <>
                  Mở rộng <ChevronDown className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </div>
        </div>

        {showLowStockPanel && (
          <div className="p-4 sm:p-5 space-y-3">
            {loadingOptions ? (
              <div className="py-8 flex items-center justify-center gap-2 text-slate-500 text-sm">
                <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                Đang kiểm tra tồn kho biến thể...
              </div>
            ) : totalLowStockCount === 0 ? (
              <div className="py-6 text-center text-sm text-emerald-700 bg-emerald-50/70 rounded-xl border border-emerald-200">
                <CheckCircle2 className="w-5 h-5 mx-auto mb-1 text-emerald-600" />
                Tuyệt vời! Hiện không có biến thể SKU nào dưới mức tồn tối thiểu ({lowStockThreshold}).
              </div>
            ) : (
              <>
                <div className="relative max-w-sm">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={lowStockSearch}
                    onChange={(e) => setLowStockSearch(e.target.value)}
                    placeholder="Lọc biến thể sắp hết theo tên, SKU, NCC..."
                    className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 outline-none transition-all"
                  />
                </div>

                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="py-2.5 px-4">Sản phẩm / Biến thể SKU</th>
                        <th className="py-2.5 px-4">Nhà cung cấp</th>
                        <th className="py-2.5 px-4 text-center">Tồn kho</th>
                        <th className="py-2.5 px-4 text-right">Giá nhập gần nhất</th>
                        <th className="py-2.5 px-4 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {lowStockVariants.map((v) => (
                        <tr key={v.MaBienThe} className="hover:bg-rose-50/30 transition-colors">
                          <td className="py-2.5 px-4">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                                {v.Anh ? (
                                  <img
                                    src={formatImageUrl(v.Anh)}
                                    alt={v.TenSanPham}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <Package className="w-4 h-4 text-slate-400" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-900 truncate max-w-[260px]">
                                  {v.TenSanPham}
                                </p>
                                <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap mt-0.5">
                                  <span className="inline-flex items-center gap-1 font-mono bg-slate-100 px-1.5 py-0.5 rounded text-[11px] text-slate-700">
                                    <Barcode className="w-3 h-3" />
                                    {v.MaSKU}
                                  </span>
                                  {(v.MauSac || v.DungLuong) && (
                                    <span>
                                      {[v.MauSac, v.DungLuong].filter(Boolean).join(' • ')}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-4">
                            <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium text-xs bg-slate-100 px-2.5 py-1 rounded-lg">
                              <Building2 className="w-3.5 h-3.5 text-slate-500" />
                              {v.TenNhaSanXuat}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-center">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${
                                v.TonKho === 0
                                  ? 'bg-rose-100 text-rose-700'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {v.TonKho === 0 ? 'Hết hàng (0)' : `Còn ${v.TonKho}`}
                              <span className="font-normal opacity-75">/ {v.TonToiThieu}</span>
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right font-medium text-slate-700 whitespace-nowrap">
                            {v.GiaNhapGanNhat > 0 ? formatVND(v.GiaNhapGanNhat) : (
                              <span className="text-xs text-slate-400 italic">Chưa có giá nhập</span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => openCreateModalForVariant(v)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 text-xs font-semibold hover:bg-blue-600 hover:text-white hover:border-blue-600 transition-colors cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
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

      {/* ── Danh sách Đơn Đặt Hàng Nhà Cung Cấp (PO) ── */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        {/* Tabs trạng thái */}
        <div className="px-4 sm:px-5 pt-4 border-b border-slate-200 flex items-center gap-1.5 overflow-x-auto">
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
                    ? 'text-blue-600 border-blue-600'
                    : 'text-slate-500 border-transparent hover:text-slate-800'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`ml-1.5 px-1.5 py-0.5 rounded-full text-[11px] font-bold ${
                    active ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Filter bar */}
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm theo mã PO, nhà cung cấp, tên sản phẩm, SKU..."
              className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 outline-none transition-all"
            />
          </div>

          <select
            value={filterSupplierId}
            onChange={(e) => setFilterSupplierId(e.target.value)}
            className="px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-white text-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 outline-none sm:w-64"
          >
            <option value="">Tất cả Nhà cung cấp</option>
            {suppliers.map((s) => (
              <option key={s.MaNhaSanXuat} value={s.MaNhaSanXuat}>
                {s.TenNhaSanXuat}
              </option>
            ))}
          </select>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          {loadingPOs ? (
            <div className="py-14 flex flex-col items-center justify-center gap-2 text-slate-500">
              <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
              <span className="text-sm">Đang tải danh sách đơn đặt hàng NCC...</span>
            </div>
          ) : purchaseOrders.length === 0 ? (
            <div className="py-14 px-4 text-center">
              <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
                <ClipboardList className="w-7 h-7" />
              </div>
              <h4 className="text-base font-bold text-slate-800 mb-1">
                Chưa có đơn đặt hàng nhà cung cấp nào
              </h4>
              <p className="text-sm text-slate-500 mb-4 max-w-md mx-auto">
                Bắt đầu tạo đơn đặt hàng nhập (PO) từ cảnh báo tồn kho thấp hoặc bấm nút bên dưới để gửi yêu cầu báo giá/nhập hàng tới NCC.
              </p>
              <button
                type="button"
                onClick={openCreateModalEmpty}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Tạo đơn đặt hàng NCC đầu tiên
              </button>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Mã PO</th>
                  <th className="py-3 px-4">Nhà cung cấp</th>
                  <th className="py-3 px-4">Biến thể đặt nhập</th>
                  <th className="py-3 px-4 text-right">Tổng giá trị</th>
                  <th className="py-3 px-4">Trạng thái</th>
                  <th className="py-3 px-4">Ngày tạo</th>
                  <th className="py-3 px-4 text-right">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {purchaseOrders.map((po) => (
                  <tr key={po.MaDonDatHang} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="font-mono font-bold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-100">
                        {po.MaPO}
                      </span>
                      {po.SoHoaDonNCC && (
                        <p className="text-[11px] text-slate-500 mt-1">
                          HĐ NCC: <span className="font-medium">{po.SoHoaDonNCC}</span>
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-slate-900">{po.TenNhaCungCap}</p>
                      <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                        {po.SoDienThoaiNCC && <span>{po.SoDienThoaiNCC}</span>}
                        {po.EmailNCC && <span className="truncate max-w-[180px]">{po.EmailNCC}</span>}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="space-y-1">
                        <p className="text-xs font-semibold text-slate-700">
                          {po.SoMatHang} biến thể • Tổng SL: {po.TongSoLuongDat}
                        </p>
                        <div className="flex flex-wrap gap-1">
                          {po.ChiTiet.slice(0, 2).map((item) => (
                            <span
                              key={item.MaCT}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px]"
                            >
                              <span className="font-medium truncate max-w-[160px]">
                                {item.TenSanPham}
                              </span>
                              <span className="text-slate-400">×{item.SoLuongDat}</span>
                            </span>
                          ))}
                          {po.ChiTiet.length > 2 && (
                            <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[11px] font-semibold">
                              +{po.ChiTiet.length - 2} SKU khác
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <p className="font-bold text-slate-900">{formatVND(po.TongGiaTri)}</p>
                    </td>
                    <td className="py-3.5 px-4">{renderStatusBadge(po.TrangThai)}</td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-xs text-slate-600">
                      <p className="font-medium text-slate-800">{formatDateTime(po.NgayTao)}</p>
                      <p className="text-slate-400 mt-0.5">Bởi: {po.TenAdminTao}</p>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedPO(po)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200 transition-colors cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Xem
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* ════════════════════════════════════════════════════════════════════════
          MODAL XEM CHI TIẾT ĐƠN ĐẶT HÀNG NCC (PO)
         ════════════════════════════════════════════════════════════════════════ */}
      {selectedPO && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedPO(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-3 flex-wrap">
                <span className="font-mono text-base font-bold text-blue-700 bg-blue-100/70 px-3 py-1 rounded-xl">
                  {selectedPO.MaPO}
                </span>
                {renderStatusBadge(selectedPO.TrangThai)}
                <span className="text-xs text-slate-500">
                  Tạo lúc {formatDateTime(selectedPO.NgayTao)} bởi <strong>{selectedPO.TenAdminTao}</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPO(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto space-y-5">
              {/* Thông tin NCC & Ghi chú */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Nhà cung cấp
                  </p>
                  <p className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-blue-600" />
                    {selectedPO.TenNhaCungCap}
                  </p>
                  {selectedPO.SoDienThoaiNCC && (
                    <p className="text-xs text-slate-600 flex items-center gap-2">
                      <Phone className="w-3.5 h-3.5 text-slate-400" />
                      {selectedPO.SoDienThoaiNCC}
                    </p>
                  )}
                  {selectedPO.EmailNCC && (
                    <p className="text-xs text-slate-600 flex items-center gap-2">
                      <Mail className="w-3.5 h-3.5 text-slate-400" />
                      {selectedPO.EmailNCC}
                    </p>
                  )}
                  {selectedPO.DiaChiNCC && (
                    <p className="text-xs text-slate-600 flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{selectedPO.DiaChiNCC}</span>
                    </p>
                  )}
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Thông tin đơn & Hóa đơn NCC
                  </p>
                  <div className="text-xs text-slate-700 space-y-1">
                    <p>
                      <span className="text-slate-500">Ghi chú Admin:</span>{' '}
                      <span className="font-medium">
                        {selectedPO.GhiChuAdmin || 'Không có ghi chú'}
                      </span>
                    </p>
                    <p>
                      <span className="text-slate-500">Phản hồi từ NCC:</span>{' '}
                      <span className="font-medium">
                        {selectedPO.GhiChuNCC || 'Chưa có phản hồi'}
                      </span>
                    </p>
                    <p>
                      <span className="text-slate-500">Số hóa đơn NCC:</span>{' '}
                      <span className="font-mono font-semibold">
                        {selectedPO.SoHoaDonNCC || 'Chưa cập nhật'}
                      </span>
                    </p>
                  </div>
                </div>
              </div>

              {/* Bảng chi tiết biến thể */}
              <div>
                <h4 className="text-sm font-bold text-slate-900 mb-2.5 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-blue-600" />
                  Danh sách biến thể đặt nhập ({selectedPO.ChiTiet.length} SKU)
                </h4>
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                        <th className="py-2.5 px-3.5">Sản phẩm / SKU</th>
                        <th className="py-2.5 px-3.5 text-center">SL đặt</th>
                        <th className="py-2.5 px-3.5 text-right">Đơn giá nhập</th>
                        <th className="py-2.5 px-3.5 text-right">Thành tiền</th>
                        <th className="py-2.5 px-3.5 text-center">Thực nhận / Đạt / Lỗi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedPO.ChiTiet.map((item) => (
                        <tr key={item.MaCT}>
                          <td className="py-2.5 px-3.5">
                            <p className="font-semibold text-slate-900">{item.TenSanPham}</p>
                            <p className="text-xs text-slate-500">
                              <span className="font-mono">{item.MaSKU}</span>
                              {(item.MauSac || item.DungLuong) &&
                                ` • ${[item.MauSac, item.DungLuong].filter(Boolean).join(' - ')}`}
                            </p>
                          </td>
                          <td className="py-2.5 px-3.5 text-center font-bold text-slate-900">
                            {item.SoLuongDat}
                          </td>
                          <td className="py-2.5 px-3.5 text-right text-slate-700 whitespace-nowrap">
                            {formatVND(item.DonGiaNhap)}
                          </td>
                          <td className="py-2.5 px-3.5 text-right font-semibold text-slate-900 whitespace-nowrap">
                            {formatVND(item.ThanhTien)}
                          </td>
                          <td className="py-2.5 px-3.5 text-center text-xs">
                            <span className="text-slate-700 font-medium">{item.SoLuongThucNhan}</span>
                            {' / '}
                            <span className="text-emerald-700 font-semibold">{item.SoLuongDatYeuCau}</span>
                            {' / '}
                            <span className="text-rose-600 font-semibold">{item.SoLuongLoi}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-50 border-t border-slate-200 font-bold">
                        <td className="py-3 px-3.5 text-slate-700">Tổng cộng</td>
                        <td className="py-3 px-3.5 text-center text-slate-900">
                          {selectedPO.TongSoLuongDat}
                        </td>
                        <td className="py-3 px-3.5" />
                        <td className="py-3 px-3.5 text-right text-blue-700 text-base whitespace-nowrap">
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
            <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50/70 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedPO(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          MODAL "+ TẠO ĐƠN ĐẶT HÀNG NCC (PO)"
         ════════════════════════════════════════════════════════════════════════ */}
      {createModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
          onClick={() => !submitting && setCreateModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-gradient-to-r from-blue-600 to-indigo-600 text-white shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center">
                  <ClipboardList className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold leading-tight">
                    Tạo Đơn Đặt Hàng Nhà Cung Cấp (PO)
                  </h3>
                  <p className="text-xs text-blue-100">
                    Chọn NCC, thêm biến thể SKU cần nhập, nhập số lượng & đơn giá theo báo giá để gửi sang cổng NCC.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setCreateModalOpen(false)}
                className="p-2 rounded-xl text-white/80 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleSubmitPO} className="flex-1 flex flex-col overflow-hidden">
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
                {/* Bước 1: Chọn Nhà cung cấp & Thông tin liên hệ */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                  <div className="lg:col-span-5 space-y-1.5">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-600">
                      1. Chọn Nhà cung cấp <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={formSupplierId}
                      onChange={(e) => setFormSupplierId(e.target.value)}
                      required
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 bg-white text-slate-900 font-medium focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none"
                    >
                      <option value="">-- Chọn Nhà cung cấp --</option>
                      {suppliers.map((s) => (
                        <option key={s.MaNhaSanXuat} value={s.MaNhaSanXuat}>
                          {s.TenNhaSanXuat}{' '}
                          {s.SoTaiKhoanNCC > 0 ? `(Có ${s.SoTaiKhoanNCC} TK cổng NCC)` : '(Chưa gắn TK NCC)'}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Thông tin liên hệ NCC */}
                  <div className="lg:col-span-7">
                    {selectedSupplierObj ? (
                      <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-1 text-xs text-slate-700">
                          <p className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                            <Building2 className="w-4 h-4 text-blue-600" />
                            {selectedSupplierObj.TenNhaSanXuat}
                          </p>
                          <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-600">
                            {selectedSupplierObj.SoDienThoai && (
                              <span className="inline-flex items-center gap-1">
                                <Phone className="w-3.5 h-3.5 text-blue-500" />
                                {selectedSupplierObj.SoDienThoai}
                              </span>
                            )}
                            {selectedSupplierObj.Email && (
                              <span className="inline-flex items-center gap-1">
                                <Mail className="w-3.5 h-3.5 text-blue-500" />
                                {selectedSupplierObj.Email}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="shrink-0">
                          {selectedSupplierObj.SoTaiKhoanNCC > 0 ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                              <UserCheck className="w-3.5 h-3.5" />
                              Sẽ gửi thông báo tới {selectedSupplierObj.SoTaiKhoanNCC} TK NCC
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200">
                              <AlertCircle className="w-3.5 h-3.5" />
                              Chưa có TK riêng (vẫn tạo thông báo NCC)
                            </span>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-xs text-slate-500">
                        Chọn Nhà cung cấp để xem thông tin liên hệ (SĐT, Email) và lọc nhanh các biến thể thuộc nhà cung cấp đó.
                      </div>
                    )}
                  </div>
                </div>

                {/* Bước 2: Chọn nhiều biến thể SKU (trái: kho gợi ý, phải: danh sách đã chọn) */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {/* Cột trái: Danh sách biến thể gợi ý */}
                  <div className="lg:col-span-5 flex flex-col border border-slate-200 rounded-2xl overflow-hidden bg-slate-50/40">
                    <div className="p-3.5 bg-white border-b border-slate-200 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                          2. Chọn biến thể SKU
                        </span>
                        {formSupplierId && (
                          <button
                            type="button"
                            onClick={handleAddAllLowStockOfSelectedSupplier}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 px-2.5 py-1 rounded-lg border border-rose-200 transition-colors cursor-pointer"
                          >
                            <AlertTriangle className="w-3 h-3" />
                            + Tất cả SKU sắp hết
                          </button>
                        )}
                      </div>

                      <div className="relative">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={modalVariantSearch}
                          onChange={(e) => setModalVariantSearch(e.target.value)}
                          placeholder="Tìm sản phẩm, SKU, màu, dung lượng..."
                          className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-500 outline-none"
                        />
                      </div>

                      <div className="flex items-center gap-3 flex-wrap text-xs">
                        <label className="inline-flex items-center gap-1.5 text-slate-600 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={onlySupplierVariants}
                            onChange={(e) => setOnlySupplierVariants(e.target.checked)}
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          />
                          Chỉ SKU của NCC này
                        </label>
                        <label className="inline-flex items-center gap-1.5 text-rose-700 font-medium cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={onlyLowStockInModal}
                            onChange={(e) => setOnlyLowStockInModal(e.target.checked)}
                            className="rounded border-rose-300 text-rose-600 focus:ring-rose-500"
                          />
                          Chỉ SKU sắp hết (≤ {lowStockThreshold})
                        </label>
                      </div>
                    </div>

                    <div className="max-h-[340px] overflow-y-auto divide-y divide-slate-100 p-2 space-y-1">
                      {modalCandidateVariants.length === 0 ? (
                        <div className="py-10 text-center text-xs text-slate-500">
                          Không tìm thấy biến thể phù hợp. Thử bỏ chọn bộ lọc &quot;Chỉ SKU của NCC này&quot; hoặc đổi từ khóa.
                        </div>
                      ) : (
                        modalCandidateVariants.map((v) => (
                          <button
                            key={v.MaBienThe}
                            type="button"
                            onClick={() => handleToggleVariantInDraft(v)}
                            className={`w-full text-left p-2.5 rounded-xl border transition-all flex items-center justify-between gap-2.5 cursor-pointer ${
                              v.isSelected
                                ? 'bg-blue-50 border-blue-300 shadow-xs'
                                : 'bg-white border-slate-200/80 hover:border-blue-300 hover:bg-blue-50/30'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <p className="text-xs font-bold text-slate-900 truncate">
                                  {v.TenSanPham}
                                </p>
                                {v.CanhBaoTonThap && (
                                  <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold shrink-0">
                                    Tồn: {v.TonKho}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 truncate mt-0.5">
                                <span className="font-mono text-slate-600">{v.MaSKU}</span>
                                {(v.MauSac || v.DungLuong) &&
                                  ` • ${[v.MauSac, v.DungLuong].filter(Boolean).join(' / ')}`}
                              </p>
                              <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-0.5">
                                <span>{v.TenNhaSanXuat}</span>
                                {!v.CanhBaoTonThap && <span>• Tồn: {v.TonKho}</span>}
                              </div>
                            </div>

                            <span
                              className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                                v.isSelected
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {v.isSelected ? 'Đã chọn' : '+ Chọn'}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Cột phải: Bảng biến thể đã chọn trong đơn PO */}
                  <div className="lg:col-span-7 flex flex-col border border-slate-200 rounded-2xl overflow-hidden bg-white">
                    <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                        3. Chi tiết đơn đặt hàng ({formItems.length} biến thể)
                      </span>
                      <span className="text-xs font-semibold text-blue-700">
                        Tổng SL: {draftTotals.totalQty} • Tạm tính: {formatVND(draftTotals.totalAmount)}
                      </span>
                    </div>

                    {formItems.length === 0 ? (
                      <div className="flex-1 min-h-[260px] flex flex-col items-center justify-center p-6 text-center text-slate-400">
                        <Package className="w-10 h-10 mb-2 opacity-40" />
                        <p className="text-sm font-medium text-slate-600">
                          Chưa có biến thể nào được chọn
                        </p>
                        <p className="text-xs mt-1">
                          Chọn các biến thể SKU ở danh sách bên trái để thêm vào đơn đặt hàng NCC.
                        </p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto max-h-[360px] overflow-y-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                            <tr>
                              <th className="py-2.5 px-3">Biến thể SKU</th>
                              <th className="py-2.5 px-3 w-28">SL đặt *</th>
                              <th className="py-2.5 px-3 w-40">Đơn giá nhập (VNĐ) *</th>
                              <th className="py-2.5 px-3 text-right">Thành tiền</th>
                              <th className="py-2.5 px-2 w-10" />
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {formItems.map((item) => {
                              const lineTotal =
                                (Number(item.SoLuongDat) || 0) * (Number(item.DonGiaNhap) || 0);
                              return (
                                <tr key={item.MaBienThe} className="hover:bg-slate-50/70">
                                  <td className="py-2.5 px-3">
                                    <p className="font-bold text-slate-900 line-clamp-1">
                                      {item.variant?.TenSanPham}
                                    </p>
                                    <p className="text-[11px] text-slate-500">
                                      <span className="font-mono">{item.variant?.MaSKU}</span>
                                      {item.variant?.MauSac || item.variant?.DungLuong
                                        ? ` • ${[item.variant?.MauSac, item.variant?.DungLuong]
                                            .filter(Boolean)
                                            .join(' - ')}`
                                        : ''}
                                    </p>
                                    <p className="text-[10px] text-slate-400 mt-0.5">
                                      Tồn hiện tại: <strong>{item.variant?.TonKho ?? 0}</strong>
                                      {item.variant?.GiaNhapGanNhat > 0 &&
                                        ` • Giá nhập cũ: ${formatVND(item.variant.GiaNhapGanNhat)}`}
                                    </p>
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <input
                                      type="number"
                                      min={1}
                                      step={1}
                                      required
                                      value={item.SoLuongDat}
                                      onChange={(e) =>
                                        handleUpdateDraftItem(
                                          item.MaBienThe,
                                          'SoLuongDat',
                                          e.target.value
                                        )
                                      }
                                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm font-semibold text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none"
                                    />
                                  </td>
                                  <td className="py-2.5 px-3">
                                    <input
                                      type="number"
                                      min={1000}
                                      step={1000}
                                      required
                                      placeholder="Nhập báo giá..."
                                      value={item.DonGiaNhap}
                                      onChange={(e) =>
                                        handleUpdateDraftItem(
                                          item.MaBienThe,
                                          'DonGiaNhap',
                                          e.target.value
                                        )
                                      }
                                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm font-semibold text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none"
                                    />
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-bold text-slate-900 whitespace-nowrap">
                                    {formatVND(lineTotal)}
                                  </td>
                                  <td className="py-2.5 px-2 text-center">
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveDraftItem(item.MaBienThe)}
                                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                      title="Xóa khỏi đơn"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* Ghi chú Admin */}
                    <div className="p-3.5 border-t border-slate-200 bg-slate-50/70">
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Ghi chú gửi Nhà cung cấp (số báo giá, yêu cầu thời gian giao...)
                      </label>
                      <textarea
                        rows={2}
                        value={formNote}
                        onChange={(e) => setFormNote(e.target.value)}
                        placeholder="VD: Theo báo giá ngày hôm nay, giao về kho SmartZone trong 3 ngày làm việc..."
                        className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 outline-none resize-none"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                <div className="text-sm text-slate-600">
                  Tổng đơn PO:{' '}
                  <strong className="text-slate-900">{formItems.length} SKU</strong> (
                  <strong className="text-slate-900">{draftTotals.totalQty}</strong> sản phẩm) —{' '}
                  <strong className="text-blue-700 text-base">
                    {formatVND(draftTotals.totalAmount)}
                  </strong>
                </div>

                <div className="flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setCreateModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || !formSupplierId || formItems.length === 0}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 shadow-sm shadow-blue-600/25 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Đang gửi đơn PO...
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        Gửi đơn đặt hàng tới NCC
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminPurchaseOrdersPage;
