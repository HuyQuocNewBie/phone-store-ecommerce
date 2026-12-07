import { useState, useEffect, useCallback, useMemo } from 'react';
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

  // ── Modal xem chi tiết PO ──
  const [selectedPO, setSelectedPO] = useState(null);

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
            onClick={handleNavigateCreateEmpty}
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
            {lowStockByManufacturer.map((grp) => (
              <button
                key={grp.MaNhaSanXuat}
                type="button"
                onClick={() => handleNavigateCreateForManufacturerLowStock(grp.MaNhaSanXuat)}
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
                              onClick={() => handleNavigateCreateForVariant(v)}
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
              <option key={s.MaNhaCungCap} value={s.MaNhaCungCap}>
                {s.TenNhaCungCap}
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
                onClick={handleNavigateCreateEmpty}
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
    </div>
  );
};

export default AdminPurchaseOrdersPage;
