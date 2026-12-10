import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Boxes,
  RefreshCw,
  Search,
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  History,
  ArrowDownLeft,
  ArrowUpRight,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  HardDrive,
  Palette,
  Barcode,
  AlertTriangle,
  Package,
  XCircle,
  X,
  Calendar,
} from 'lucide-react';
import api from '../../services/api';
import Pagination from '../../components/common/Pagination';
import { formatVND, formatDateTime } from '../../utils/formatters';

const STOCK_FILTERS = [
  { id: 'all', label: 'Tất cả biến thể' },
  { id: 'in_stock', label: 'Còn hàng (≥ 5)' },
  { id: 'low_stock', label: 'Sắp hết (1–4)' },
  { id: 'out_of_stock', label: 'Hết hàng (0)' },
];

const HISTORY_TYPES = [
  { id: 'ALL', label: 'Tất cả biến động' },
  { id: 'NhapKho', label: 'Nhập kho' },
  { id: 'XuatBan', label: 'Xuất bán' },
  { id: 'HuyDon', label: 'Hoàn tồn hủy đơn' },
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

const toLocalDateKey = (value) => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const getColorDotClass = (colorName) => {
  if (!colorName) return 'bg-slate-400';
  const c = String(colorName).toLowerCase();
  if (c.includes('đen') || c.includes('black') || c.includes('midnight') || c.includes('obsidian')) {
    return 'bg-slate-900';
  }
  if (c.includes('trắng') || c.includes('white') || c.includes('starlight') || c.includes('bạc') || c.includes('silver')) {
    return 'bg-slate-100 ring-1 ring-slate-300';
  }
  if (c.includes('titan tự nhiên') || c.includes('natural') || c.includes('xám') || c.includes('gray') || c.includes('grey')) {
    return 'bg-stone-400';
  }
  if (c.includes('xanh dương') || c.includes('xanh biển') || c.includes('blue') || c.includes('navy')) {
    return 'bg-blue-600';
  }
  if (c.includes('xanh lá') || c.includes('green') || c.includes('mint') || c.includes('emerald')) {
    return 'bg-emerald-500';
  }
  if (c.includes('tím') || c.includes('purple') || c.includes('violet')) {
    return 'bg-purple-500';
  }
  if (c.includes('hồng') || c.includes('pink') || c.includes('rose')) {
    return 'bg-pink-400';
  }
  if (c.includes('đỏ') || c.includes('red')) {
    return 'bg-rose-600';
  }
  if (c.includes('vàng') || c.includes('gold') || c.includes('yellow') || c.includes('sa mạc') || c.includes('desert')) {
    return 'bg-amber-400';
  }
  if (c.includes('cam') || c.includes('orange')) {
    return 'bg-orange-500';
  }
  return 'bg-purple-500';
};

const ProductThumb = ({ src, alt }) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div className="w-10 h-10 rounded-xl bg-surface-subtle flex items-center justify-center shrink-0">
        <Smartphone className="w-4 h-4 text-ink-subtle" aria-hidden="true" />
      </div>
    );
  }

  return (
    <img
      src={formatImageUrl(src)}
      alt={alt}
      onError={() => setFailed(true)}
      className="w-10 h-10 rounded-xl object-contain bg-surface-subtle p-0.5 shrink-0"
    />
  );
};

// ── Badges trạng thái tồn kho ──
const getStatusBadge = (trangThai, tonKho) => {
  const qty = Number(tonKho) || 0;
  if (qty >= 5 || trangThai === 'Còn hàng') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-status-success-bg text-status-success-text border border-status-success-border">
        <span className="w-1.5 h-1.5 rounded-full bg-status-success" />
        Còn hàng
      </span>
    );
  }
  if (qty > 0 || trangThai === 'Sắp hết') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-status-warning-bg text-status-warning-text border border-status-warning-border">
        <span className="w-1.5 h-1.5 rounded-full bg-status-warning" />
        Sắp hết
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-status-danger-bg text-status-danger-text border border-status-danger-border">
      <span className="w-1.5 h-1.5 rounded-full bg-status-danger" />
      Hết hàng
    </span>
  );
};

const getMovementBadge = (type) => {
  switch (type) {
    case 'NhapKho':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-status-success-bg text-status-success-text border border-status-success-border">
          <ArrowDownLeft className="w-3.5 h-3.5 text-status-success" aria-hidden="true" />
          Nhập kho
        </span>
      );
    case 'XuatBan':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-brand-50 text-brand-700 border border-brand-200">
          <ArrowUpRight className="w-3.5 h-3.5 text-brand-700" aria-hidden="true" />
          Xuất bán
        </span>
      );
    case 'HuyDon':
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-accent-50 text-accent-700 border border-accent-200">
          <RotateCcw className="w-3.5 h-3.5 text-accent-600" aria-hidden="true" />
          Hoàn tồn hủy đơn
        </span>
      );
    case 'CapNhatThuCong':
    default:
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-status-warning-bg text-status-warning-text border border-status-warning-border">
          <SlidersHorizontal className="w-3.5 h-3.5 text-status-warning" aria-hidden="true" />
          Điều chỉnh kho
        </span>
      );
  }
};

/**
 * AdminInventoryPage
 * Trang Theo dõi Tồn kho theo Biến thể SKU & Lịch sử Biến động Nhập/Xuất dành cho Admin.
 */
const AdminInventoryPage = () => {
  const location = useLocation();
  const initialStockFilter = location.state?.stockFilter || 'all';

  const [activeTab, setActiveTab] = useState('stock'); // 'stock' | 'history'
  const [stockList, setStockList] = useState([]);
  const [historyList, setHistoryList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [stockFilter, setStockFilter] = useState(initialStockFilter);
  const [historyType, setHistoryType] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [historyLoading, setHistoryLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 5;
  const isFirstDateEffect = useRef(true);
  const isDateRangeInvalid = Boolean(fromDate && toDate && fromDate > toDate);

  useEffect(() => {
    if (location.state?.stockFilter) {
      setActiveTab('stock');
      setStockFilter(location.state.stockFilter);
    }
  }, [location.state?.stockFilter]);

  // Lấy danh sách tồn kho theo Biến thể SKU & lịch sử biến động nhập/xuất
  const fetchInventoryOverview = useCallback(async ({ silent = false } = {}) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const historyParams = { limit: 250 };
      if (!isDateRangeInvalid) {
        if (fromDate) historyParams.fromDate = fromDate;
        if (toDate) historyParams.toDate = toDate;
      }

      const fetchVariantsPromise = api
        .get('/warehouse/inventory/stock-list')
        .catch(() => api.get('/admin/inventory/stock-list'));

      const fetchHistoryPromise = api
        .get('/admin/inventory/history', { params: historyParams })
        .catch(() => ({ data: { data: [] } }));

      const [stockRes, historyRes] = await Promise.all([
        fetchVariantsPromise,
        fetchHistoryPromise,
      ]);

      const rawStock = Array.isArray(stockRes.data?.data) ? stockRes.data.data : [];
      const normalizedStock = rawStock.map((item, idx) => {
        const maBienThe = Number(item.MaBienThe || item.MaSanPham || idx + 1);
        const maSanPham = Number(item.MaSanPham || maBienThe);
        const giaBan = Number(item.GiaBan ?? item.Gia) || 0;
        const giaNhapGanNhat = Number(item.GiaNhapGanNhat) || 0;
        const tonKho = Number(item.TonKho) || 0;

        return {
          ...item,
          MaBienThe: maBienThe,
          MaSanPham: maSanPham,
          MaSKU:
            item.MaSKU ||
            `SP${String(maSanPham).padStart(4, '0')}-${String(maBienThe).padStart(2, '0')}`,
          MauSac:
            item.MauSac && String(item.MauSac).trim()
              ? String(item.MauSac).trim()
              : 'Mặc định',
          DungLuong:
            item.DungLuong && String(item.DungLuong).trim()
              ? String(item.DungLuong).trim()
              : 'Tiêu chuẩn',
          GiaBan: giaBan,
          Gia: giaBan,
          GiaNhapGanNhat: giaNhapGanNhat,
          TonKho: tonKho,
        };
      });

      setStockList(normalizedStock);
      setHistoryList(Array.isArray(historyRes.data?.data) ? historyRes.data.data : []);
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể tải dữ liệu theo dõi tồn kho');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fetchInventoryOverview();
  }, [fetchInventoryOverview]);

  // Tải lại lịch sử biến động khi Admin thay đổi bộ lọc Từ ngày - Đến ngày
  useEffect(() => {
    if (isFirstDateEffect.current) {
      isFirstDateEffect.current = false;
      return;
    }
    if (isDateRangeInvalid) {
      return;
    }

    let cancelled = false;
    const fetchFilteredHistory = async () => {
      setHistoryLoading(true);
      try {
        const params = { limit: 250 };
        if (fromDate) params.fromDate = fromDate;
        if (toDate) params.toDate = toDate;
        const res = await api.get('/admin/inventory/history', { params });
        if (!cancelled) {
          setHistoryList(Array.isArray(res.data?.data) ? res.data.data : []);
        }
      } catch {
        // Giữ nguyên danh sách hiện tại nếu lỗi mạng tạm thời
      } finally {
        if (!cancelled) {
          setHistoryLoading(false);
        }
      }
    };

    fetchFilteredHistory();
    return () => {
      cancelled = true;
    };
  }, [fromDate, toDate, isDateRangeInvalid]);

  // Summary metrics
  const summary = useMemo(() => {
    const totalVariants = stockList.length;
    const totalUnits = stockList.reduce((sum, item) => sum + (Number(item.TonKho) || 0), 0);
    const inStockCount = stockList.filter((item) => (Number(item.TonKho) || 0) >= 5).length;
    const lowStockCount = stockList.filter((item) => {
      const qty = Number(item.TonKho) || 0;
      return qty > 0 && qty < 5;
    }).length;
    const outOfStockCount = stockList.filter((item) => (Number(item.TonKho) || 0) <= 0).length;
    const importCount = historyList.filter((h) => h.LoaiBienDong === 'NhapKho').length;
    const exportCount = historyList.filter((h) => h.LoaiBienDong === 'XuatBan').length;

    return {
      totalVariants,
      totalUnits,
      inStockCount,
      lowStockCount,
      outOfStockCount,
      totalHistory: historyList.length,
      importCount,
      exportCount,
    };
  }, [stockList, historyList]);

  // Filtered Stock List (by SKU Variant)
  const filteredStock = useMemo(() => {
    const keyword = searchTerm.trim().toLowerCase();
    return stockList.filter((item) => {
      const qty = Number(item.TonKho) || 0;
      if (stockFilter === 'in_stock' && qty < 5) return false;
      if (stockFilter === 'low_stock' && (qty <= 0 || qty >= 5)) return false;
      if (stockFilter === 'out_of_stock' && qty > 0) return false;

      if (!keyword) return true;
      return (
        item.TenSanPham?.toLowerCase().includes(keyword) ||
        String(item.MauSac || '').toLowerCase().includes(keyword) ||
        String(item.DungLuong || '').toLowerCase().includes(keyword) ||
        String(item.MaSKU || '').toLowerCase().includes(keyword) ||
        String(item.MaBienThe || '').includes(keyword) ||
        String(item.MaSanPham).includes(keyword) ||
        `#${item.MaSanPham}`.includes(keyword) ||
        (item.TenNhaSanXuat || '').toLowerCase().includes(keyword) ||
        (item.TenLoaiSanPham || '').toLowerCase().includes(keyword)
      );
    });
  }, [stockList, searchTerm, stockFilter]);

  // Filtered History List
  const filteredHistory = useMemo(() => {
    if (isDateRangeInvalid) return [];

    const keyword = searchTerm.trim().toLowerCase();
    return historyList.filter((item) => {
      if (historyType !== 'ALL' && item.LoaiBienDong !== historyType) return false;

      if (fromDate || toDate) {
        const dateKey = toLocalDateKey(item.NgayThucHien);
        if (!dateKey) return false;
        if (fromDate && dateKey < fromDate) return false;
        if (toDate && dateKey > toDate) return false;
      }

      if (!keyword) return true;
      return (
        (item.TenSanPham || '').toLowerCase().includes(keyword) ||
        String(item.MaSKU || '').toLowerCase().includes(keyword) ||
        String(item.MauSac || '').toLowerCase().includes(keyword) ||
        String(item.DungLuong || '').toLowerCase().includes(keyword) ||
        String(item.MaBienThe || '').includes(keyword) ||
        String(item.MaSanPham || '').includes(keyword) ||
        (item.GhiChu || '').toLowerCase().includes(keyword) ||
        String(item.MaThamChieu || '').includes(keyword)
      );
    });
  }, [historyList, searchTerm, historyType, fromDate, toDate, isDateRangeInvalid]);

  // Reset về trang 1 khi đổi tab, bộ lọc hoặc từ khóa tìm kiếm
  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, searchTerm, stockFilter, historyType, fromDate, toDate]);

  const totalStockPages = Math.ceil(filteredStock.length / ITEMS_PER_PAGE) || 1;
  const paginatedStock = useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredStock.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredStock, currentPage]);

  const totalHistoryPages = Math.ceil(filteredHistory.length / ITEMS_PER_PAGE) || 1;
  const paginatedHistory = useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredHistory.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredHistory, currentPage]);

  return (
    <div className="max-w-7xl mx-auto w-full space-y-6">
      {/* ── Page Header ── */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-ink tracking-tight flex items-center gap-2.5">
            <Boxes className="w-6 h-6 text-brand-600 shrink-0" aria-hidden="true" />
            <span>Theo dõi Tồn kho</span>
          </h2>
          <p className="text-xs sm:text-sm text-ink-muted mt-1">
            Giám sát tồn kho theo từng mã SKU, màu sắc, dung lượng và đối chiếu lịch sử biến động nhập/xuất toàn hệ thống.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            to="/admin/inventory/adjustments"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-xs font-semibold transition-colors"
          >
            <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
            <span>Duyệt phiếu nhập kho</span>
          </Link>

          <button
            type="button"
            onClick={() => fetchInventoryOverview({ silent: true })}
            disabled={loading || refreshing}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-surface-card border border-line text-ink-secondary hover:text-ink hover:border-line-strong hover:bg-surface-subtle text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer"
            title="Tải lại dữ liệu tồn kho"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading || refreshing ? 'animate-spin text-brand-600' : ''}`} aria-hidden="true" />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {/* ── 4 Summary KPI Cards: Tổng SKU, Còn hàng, Sắp hết hàng, Hết hàng ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => {
            setActiveTab('stock');
            setStockFilter('all');
          }}
          className={`text-left bg-surface-card rounded-2xl p-4 sm:p-5 border transition-colors flex items-center justify-between gap-3 cursor-pointer ${
            activeTab === 'stock' && stockFilter === 'all'
              ? 'border-brand-600 ring-2 ring-brand-600/15'
              : 'border-line hover:border-line-strong'
          }`}
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold text-ink-muted">Tổng SKU</p>
            <div className="flex items-baseline gap-1.5 mt-1 tabular-nums">
              <span className="font-display text-2xl font-extrabold text-ink">
                {summary.totalVariants}
              </span>
              <span className="text-xs text-ink-muted font-medium">SKU</span>
            </div>
            <p className="text-xs text-ink-muted mt-1 tabular-nums truncate">
              Tổng tồn:{' '}
              <strong className="text-brand-700">{summary.totalUnits.toLocaleString('vi-VN')}</strong> máy
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-brand-50 flex items-center justify-center text-brand-700 shrink-0">
            <Package className="w-5 h-5" aria-hidden="true" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('stock');
            setStockFilter('in_stock');
          }}
          className={`text-left bg-surface-card rounded-2xl p-4 sm:p-5 border transition-colors flex items-center justify-between gap-3 cursor-pointer ${
            activeTab === 'stock' && stockFilter === 'in_stock'
              ? 'border-status-success ring-2 ring-status-success/20'
              : 'border-line hover:border-status-success-border'
          }`}
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold text-status-success-text">Còn hàng</p>
            <div className="flex items-baseline gap-1.5 mt-1 tabular-nums">
              <span className="font-display text-2xl font-extrabold text-status-success-strong">
                {summary.inStockCount}
              </span>
              <span className="text-xs text-ink-muted font-medium">SKU</span>
            </div>
            <p className="text-xs text-ink-muted mt-1 truncate">
              Tồn kho từ 5 máy trở lên
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-status-success-bg flex items-center justify-center text-status-success-strong shrink-0">
            <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('stock');
            setStockFilter('low_stock');
          }}
          className={`text-left bg-surface-card rounded-2xl p-4 sm:p-5 border transition-colors flex items-center justify-between gap-3 cursor-pointer ${
            activeTab === 'stock' && stockFilter === 'low_stock'
              ? 'border-status-warning ring-2 ring-status-warning/20'
              : 'border-line hover:border-status-warning-border'
          }`}
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold text-status-warning-text">Sắp hết hàng</p>
            <div className="flex items-baseline gap-1.5 mt-1 tabular-nums">
              <span className="font-display text-2xl font-extrabold text-status-warning-strong">
                {summary.lowStockCount}
              </span>
              <span className="text-xs text-ink-muted font-medium">SKU</span>
            </div>
            <p className="text-xs text-status-warning-text font-medium mt-1 truncate">
              Tồn 1–4 máy · cần nhập thêm
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-status-warning-bg flex items-center justify-center text-status-warning-strong shrink-0">
            <AlertTriangle className="w-5 h-5" aria-hidden="true" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('stock');
            setStockFilter('out_of_stock');
          }}
          className={`text-left bg-surface-card rounded-2xl p-4 sm:p-5 border transition-colors flex items-center justify-between gap-3 cursor-pointer ${
            activeTab === 'stock' && stockFilter === 'out_of_stock'
              ? 'border-status-danger ring-2 ring-status-danger/20'
              : 'border-line hover:border-status-danger-border'
          }`}
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold text-status-danger-text">Hết hàng</p>
            <div className="flex items-baseline gap-1.5 mt-1 tabular-nums">
              <span className="font-display text-2xl font-extrabold text-status-danger-strong">
                {summary.outOfStockCount}
              </span>
              <span className="text-xs text-ink-muted font-medium">SKU</span>
            </div>
            <p className="text-xs text-status-danger-text font-medium mt-1 truncate">
              Tồn bằng 0 · hết khả dụng
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-status-danger-bg flex items-center justify-center text-status-danger-strong shrink-0">
            <XCircle className="w-5 h-5" aria-hidden="true" />
          </div>
        </button>
      </div>

      {/* ── Main Card: Tabs + Filters + Table ── */}
      <div className="bg-surface-card border border-line rounded-2xl overflow-hidden">
        {/* Tabs Header */}
        <div className="grid grid-cols-1 sm:grid-cols-2 border-b border-line">
          <button
            type="button"
            onClick={() => setActiveTab('stock')}
            className={`flex items-center justify-center gap-2 px-4 py-3.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'stock'
                ? 'border-brand-700 text-brand-700 bg-brand-50/45'
                : 'border-transparent text-ink-muted hover:text-ink hover:bg-surface-subtle/60'
            }`}
          >
            <Boxes className="w-4 h-4" aria-hidden="true" />
            <span>Danh sách tồn kho theo SKU</span>
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-bold tabular-nums ${
                activeTab === 'stock' ? 'bg-brand-700 text-white' : 'bg-surface-subtle text-ink-muted'
              }`}
            >
              {stockList.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`flex items-center justify-center gap-2 px-4 py-3.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'history'
                ? 'border-brand-700 text-brand-700 bg-brand-50/45'
                : 'border-transparent text-ink-muted hover:text-ink hover:bg-surface-subtle/60'
            }`}
          >
            <History className="w-4 h-4" aria-hidden="true" />
            <span>Lịch sử biến động kho</span>
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-bold tabular-nums ${
                activeTab === 'history' ? 'bg-brand-700 text-white' : 'bg-surface-subtle text-ink-muted'
              }`}
            >
              {historyList.length}
            </span>
          </button>
        </div>

        {/* Toolbar */}
        <div className="p-4 bg-canvas/50 border-b border-line space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {activeTab === 'stock' ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {STOCK_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStockFilter(f.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      stockFilter === f.id
                        ? 'bg-brand-700 text-white border-brand-700'
                        : 'bg-surface-card text-ink-secondary border-line hover:bg-surface-subtle'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                {HISTORY_TYPES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setHistoryType(t.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      historyType === t.id
                        ? 'bg-brand-700 text-white border-brand-700'
                        : 'bg-surface-card text-ink-secondary border-line hover:bg-surface-subtle'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            )}

            <div className="relative w-full lg:w-80">
              <Search className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input
                type="text"
                placeholder={
                  activeTab === 'stock'
                    ? 'Tìm tên SP, màu sắc, dung lượng, mã SKU...'
                    : 'Tìm sản phẩm, mã SKU, màu, dung lượng, ghi chú...'
                }
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-9 py-2 bg-surface-card border border-line rounded-xl text-xs sm:text-sm text-ink placeholder-ink-subtle focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-ink-subtle hover:text-ink hover:bg-surface-subtle cursor-pointer"
                  aria-label="Xóa tìm kiếm"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {activeTab === 'history' && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-line-subtle">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
                  <Calendar className="w-3.5 h-3.5 text-brand-700" aria-hidden="true" />
                  <span>Khoảng thời gian:</span>
                </span>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 text-xs text-ink-secondary">
                    <span className="font-medium text-ink-muted">Từ ngày</span>
                    <input
                      type="date"
                      value={fromDate}
                      max={toDate || undefined}
                      onChange={(e) => setFromDate(e.target.value)}
                      className="px-2.5 py-1.5 bg-surface-card border border-line rounded-xl text-xs font-medium text-ink tabular-nums focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
                    />
                  </label>

                  <span className="text-ink-subtle text-xs">–</span>

                  <label className="inline-flex items-center gap-1.5 text-xs text-ink-secondary">
                    <span className="font-medium text-ink-muted">Đến ngày</span>
                    <input
                      type="date"
                      value={toDate}
                      min={fromDate || undefined}
                      onChange={(e) => setToDate(e.target.value)}
                      className="px-2.5 py-1.5 bg-surface-card border border-line rounded-xl text-xs font-medium text-ink tabular-nums focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
                    />
                  </label>

                  {(fromDate || toDate) && (
                    <button
                      type="button"
                      onClick={() => {
                        setFromDate('');
                        setToDate('');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-surface-card border border-line text-ink-secondary hover:text-ink hover:bg-surface-subtle text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Xóa ngày</span>
                    </button>
                  )}
                </div>
              </div>

              {isDateRangeInvalid ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-status-danger-text">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Từ ngày không được lớn hơn Đến ngày</span>
                </span>
              ) : (
                <span className="text-xs text-ink-muted tabular-nums">
                  Hiển thị <strong className="text-brand-700">{filteredHistory.length}</strong> bản ghi biến động
                </span>
              )}
            </div>
          )}
        </div>

        {/* Table Content */}
        {error ? (
          <div className="p-10 text-center space-y-3">
            <AlertCircle className="w-10 h-10 text-status-danger mx-auto" aria-hidden="true" />
            <p className="text-ink-secondary font-medium">{error}</p>
            <button
              type="button"
              onClick={() => fetchInventoryOverview()}
              className="px-4 py-2 bg-surface-subtle hover:bg-surface-hover text-ink-secondary rounded-xl text-xs font-semibold transition-colors cursor-pointer"
            >
              Thử lại
            </button>
          </div>
        ) : activeTab === 'stock' ? (
          /* Tab 1: Danh sách tồn kho theo từng Biến thể SKU */
          <>
            <div className="w-full overflow-x-auto lg:overflow-x-visible">
              <table className="w-full text-left text-ink-secondary">
                <thead className="bg-surface-subtle/70 text-[11px] font-semibold text-ink-muted uppercase tracking-wider border-b border-line">
                  <tr>
                    <th className="pl-5 pr-2 py-3.5 w-12 text-center whitespace-nowrap">STT</th>
                    <th className="px-2.5 py-3.5 w-36 whitespace-nowrap">Mã SKU</th>
                    <th className="px-3 py-3.5">Sản phẩm &amp; Màu / Dung lượng</th>
                    <th className="px-3 py-3.5 text-right w-32 whitespace-nowrap">Giá nhập</th>
                    <th className="px-3 py-3.5 text-right w-32 whitespace-nowrap">Giá bán</th>
                    <th className="px-3 py-3.5 text-right w-24 whitespace-nowrap">Tồn kho</th>
                    <th className="pl-2.5 pr-5 py-3.5 text-center w-28 whitespace-nowrap">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-subtle text-sm">
                  {loading ? (
                    Array.from({ length: 5 }).map((_, i) => (
                      <tr key={i} className="animate-pulse">
                        <td className="pl-5 pr-2 py-4 text-center"><div className="h-4 bg-surface-hover rounded w-6 mx-auto" /></td>
                        <td className="px-2.5 py-4"><div className="h-5 bg-surface-hover rounded w-24" /></td>
                        <td className="px-3 py-4"><div className="h-4 bg-surface-hover rounded w-52" /></td>
                        <td className="px-3 py-4 text-right"><div className="h-4 bg-surface-hover rounded w-20 ml-auto" /></td>
                        <td className="px-3 py-4 text-right"><div className="h-4 bg-surface-hover rounded w-20 ml-auto" /></td>
                        <td className="px-3 py-4 text-right"><div className="h-4 bg-surface-hover rounded w-12 ml-auto" /></td>
                        <td className="pl-2.5 pr-5 py-4 text-center"><div className="h-6 bg-surface-hover rounded-full w-24 mx-auto" /></td>
                      </tr>
                    ))
                  ) : filteredStock.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-6 py-12 text-center text-ink-muted">
                        <Boxes className="w-10 h-10 mx-auto mb-2 opacity-35" aria-hidden="true" />
                        <p className="text-sm font-medium text-ink-secondary">
                          {searchTerm || stockFilter !== 'all'
                            ? 'Không tìm thấy biến thể SKU khớp bộ lọc'
                            : 'Chưa có biến thể SKU nào trong hệ thống'}
                        </p>
                      </td>
                    </tr>
                  ) : (
                    paginatedStock.map((item, index) => (
                      <tr key={item.MaBienThe || `${item.MaSanPham}-${index}`} className="hover:bg-surface-subtle/50 transition-colors">
                        <td className="pl-5 pr-2 py-3.5 text-center font-medium text-ink-subtle text-xs tabular-nums">
                          {(currentPage - 1) * ITEMS_PER_PAGE + index + 1}
                        </td>
                        <td className="px-2.5 py-3.5 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-surface-subtle font-mono text-[11px] font-bold text-ink-secondary">
                            <Barcode className="w-3 h-3 text-ink-subtle shrink-0" aria-hidden="true" />
                            <span>{item.MaSKU}</span>
                          </span>
                        </td>
                        <td className="px-3 py-3.5">
                          <div className="flex items-center gap-3 min-w-0">
                            <ProductThumb src={item.Anh} alt={item.TenSanPham} />
                            <div className="min-w-0 space-y-1">
                              <p className="font-semibold text-ink truncate" title={item.TenSanPham}>
                                {item.TenSanPham}
                              </p>
                              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface-subtle text-ink-secondary font-semibold whitespace-nowrap">
                                  <span
                                    className={`w-2 h-2 rounded-full shrink-0 ${getColorDotClass(
                                      item.MauSac
                                    )}`}
                                  />
                                  <Palette className="w-3 h-3 text-ink-subtle shrink-0" aria-hidden="true" />
                                  <span>{item.MauSac}</span>
                                </span>
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 font-semibold whitespace-nowrap">
                                  <HardDrive className="w-3 h-3 shrink-0" aria-hidden="true" />
                                  <span>{item.DungLuong}</span>
                                </span>
                                {item.TenNhaSanXuat && (
                                  <span className="text-xs text-ink-muted whitespace-nowrap">
                                    · {item.TenNhaSanXuat}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3.5 text-right font-semibold text-status-success-text whitespace-nowrap tabular-nums">
                          {item.GiaNhapGanNhat > 0 ? (
                            formatVND(item.GiaNhapGanNhat)
                          ) : (
                            <span className="text-xs text-ink-subtle font-normal">Chưa nhập</span>
                          )}
                        </td>
                        <td className="px-3 py-3.5 text-right font-bold text-ink whitespace-nowrap tabular-nums">
                          {formatVND(item.GiaBan)}
                        </td>
                        <td className="px-3 py-3.5 text-right tabular-nums whitespace-nowrap">
                          <span
                            className={`inline-flex items-center justify-center min-w-[44px] px-2.5 py-1 rounded-lg font-bold text-sm ${
                              item.TonKho <= 0
                                ? 'bg-status-danger-bg text-status-danger-text'
                                : item.TonKho < 5
                                ? 'bg-status-warning-bg text-status-warning-text'
                                : 'bg-surface-subtle text-ink'
                            }`}
                          >
                            {item.TonKho.toLocaleString('vi-VN')}
                          </span>
                        </td>
                        <td className="pl-2.5 pr-5 py-3.5 text-center whitespace-nowrap">
                          {getStatusBadge(item.TrangThaiTonKho, item.TonKho)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {filteredStock.length > 0 && (
              <Pagination
                currentPage={currentPage}
                totalPages={totalStockPages}
                totalItems={filteredStock.length}
                itemsPerPage={ITEMS_PER_PAGE}
                onPageChange={setCurrentPage}
                className="border-t border-line"
              />
            )}
          </>
        ) : (
          /* Tab 2: Lịch sử biến động kho */
          <>
            <div className="w-full overflow-x-auto lg:overflow-x-visible">
              <table className="w-full text-left text-ink-secondary">
                <thead className="bg-surface-subtle/70 text-[11px] font-semibold text-ink-muted uppercase tracking-wider border-b border-line">
                  <tr>
                    <th className="pl-5 pr-2.5 py-3.5 w-32 whitespace-nowrap">Thời gian</th>
                    <th className="px-2.5 py-3.5 w-32 whitespace-nowrap">Mã SKU</th>
                    <th className="px-2.5 py-3.5">Sản phẩm &amp; Màu / Dung lượng</th>
                    <th className="px-2.5 py-3.5 w-36 text-center whitespace-nowrap">Loại biến động</th>
                    <th className="px-2.5 py-3.5 w-20 text-right whitespace-nowrap">Biến động</th>
                    <th className="px-2.5 py-3.5 w-20 text-right whitespace-nowrap">Tồn sau</th>
                    <th className="pl-2.5 pr-5 py-3.5 w-44 xl:w-56">Ghi chú</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-subtle text-sm">
                  {loading || historyLoading ? (
                    Array.from({ length: 6 }).map((_, i) => (
                      <tr key={i} className="animate-pulse">
                        <td className="pl-5 pr-2.5 py-4"><div className="h-4 bg-surface-hover rounded w-24" /></td>
                        <td className="px-2.5 py-4"><div className="h-5 bg-surface-hover rounded w-24" /></td>
                        <td className="px-2.5 py-4">
                          <div className="h-4 bg-surface-hover rounded w-44 mb-2" />
                          <div className="h-4 bg-surface-hover rounded-full w-32" />
                        </td>
                        <td className="px-2.5 py-4 text-center"><div className="h-6 bg-surface-hover rounded-full w-24 mx-auto" /></td>
                        <td className="px-2.5 py-4 text-right"><div className="h-4 bg-surface-hover rounded w-10 ml-auto" /></td>
                        <td className="px-2.5 py-4 text-right"><div className="h-4 bg-surface-hover rounded w-10 ml-auto" /></td>
                        <td className="pl-2.5 pr-5 py-4"><div className="h-4 bg-surface-hover rounded w-36" /></td>
                      </tr>
                    ))
                  ) : filteredHistory.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-6 py-12 text-center text-ink-muted">
                        <History className="w-10 h-10 mx-auto mb-2 opacity-35" aria-hidden="true" />
                        <p className="text-sm font-medium text-ink-secondary">
                          {isDateRangeInvalid
                            ? 'Khoảng ngày không hợp lệ — Từ ngày phải nhỏ hơn hoặc bằng Đến ngày'
                            : 'Chưa có dữ liệu lịch sử biến động kho phù hợp'}
                        </p>
                        {(historyType !== 'ALL' || searchTerm || fromDate || toDate) && (
                          <button
                            type="button"
                            onClick={() => {
                              setHistoryType('ALL');
                              setSearchTerm('');
                              setFromDate('');
                              setToDate('');
                            }}
                            className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-surface-subtle hover:bg-surface-hover text-ink-secondary text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Đặt lại bộ lọc</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ) : (
                    paginatedHistory.map((log) => {
                      const delta = Number(log.SoLuongThayDoi) || 0;
                      const isPositive = delta > 0;
                      const noteText = log.GhiChu || 'Biến động tồn kho hệ thống';
                      return (
                        <tr key={log.MaLichSuTon} className="hover:bg-surface-subtle/50 transition-colors">
                          <td className="pl-5 pr-2.5 py-3.5 text-xs text-ink-muted font-medium whitespace-nowrap tabular-nums">
                            {formatDateTime(log.NgayThucHien)}
                          </td>
                          <td className="px-2.5 py-3.5 whitespace-nowrap">
                            {log.MaSKU ? (
                              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-surface-subtle font-mono text-[11px] font-bold text-ink-secondary">
                                <Barcode className="w-3 h-3 text-ink-subtle shrink-0" aria-hidden="true" />
                                <span>{log.MaSKU}</span>
                              </span>
                            ) : log.MaBienThe ? (
                              <span className="inline-flex items-center px-2 py-1 rounded-lg bg-surface-subtle font-mono text-[11px] font-semibold text-ink-muted">
                                #BT{log.MaBienThe}
                              </span>
                            ) : (
                              <span className="text-xs text-ink-subtle">—</span>
                            )}
                          </td>
                          <td className="px-2.5 py-3.5 min-w-0">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <ProductThumb src={log.AnhBienThe || log.Anh} alt={log.TenSanPham} />
                              <div className="min-w-0 space-y-1">
                                <p className="font-semibold text-ink truncate max-w-[210px]" title={log.TenSanPham}>
                                  {log.TenSanPham}
                                </p>
                                {log.MauSac || log.DungLuong ? (
                                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface-subtle text-ink-secondary font-semibold whitespace-nowrap">
                                      <span
                                        className={`w-2 h-2 rounded-full shrink-0 ${getColorDotClass(
                                          log.MauSac
                                        )}`}
                                      />
                                      <span>{log.MauSac || 'Mặc định'}</span>
                                    </span>
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 font-semibold whitespace-nowrap">
                                      <HardDrive className="w-3 h-3 shrink-0" aria-hidden="true" />
                                      <span>{log.DungLuong || 'Tiêu chuẩn'}</span>
                                    </span>
                                  </div>
                                ) : (
                                  <span className="text-xs text-ink-subtle">Mặc định</span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="px-2.5 py-3.5 text-center whitespace-nowrap">
                            {getMovementBadge(log.LoaiBienDong)}
                          </td>
                          <td className="px-2.5 py-3.5 text-right whitespace-nowrap tabular-nums">
                            <span
                              className={`inline-flex items-center justify-center min-w-[44px] px-2 py-0.5 rounded-lg font-mono text-xs font-bold ${
                                isPositive
                                  ? 'bg-status-success-bg text-status-success-text'
                                  : delta < 0
                                  ? 'bg-status-danger-bg text-status-danger-text'
                                  : 'bg-surface-subtle text-ink-secondary'
                              }`}
                            >
                              {isPositive ? `+${delta}` : delta}
                            </span>
                          </td>
                          <td className="px-2.5 py-3.5 text-right font-bold text-ink whitespace-nowrap tabular-nums">
                            {Number(log.TonThucTeSauDoi).toLocaleString('vi-VN')}
                          </td>
                          <td className="pl-2.5 pr-5 py-3.5 text-xs text-ink-secondary">
                            <p className="leading-relaxed line-clamp-2" title={noteText}>
                              {noteText}
                            </p>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            {filteredHistory.length > 0 && (
              <Pagination
                currentPage={currentPage}
                totalPages={totalHistoryPages}
                totalItems={filteredHistory.length}
                itemsPerPage={ITEMS_PER_PAGE}
                onPageChange={setCurrentPage}
                className="border-t border-line"
              />
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default AdminInventoryPage;
