import { useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Boxes,
  Package,
  PackagePlus,
  ClipboardCheck,
  AlertTriangle,
  AlertCircle,
  Search,
  RefreshCw,
  Building2,
  Smartphone,
  HardDrive,
  Palette,
  Barcode,
  Calculator,
  CheckCircle2,
  Clock,
  XCircle,
  X,
  Loader2,
  FileText,
  TrendingUp,
  TrendingDown,
  Minus,
  Truck,
  Eye,
  ZoomIn,
  ExternalLink,
  Image as ImageIcon,
  Receipt,
  ShieldCheck,
  PackageCheck,
  Phone,
  Mail,
  History,
  Calendar,
  ArrowDownLeft,
  ArrowUpRight,
  RotateCcw,
} from 'lucide-react';
import api from '../../services/api';
import Pagination from '../../components/common/Pagination';
import { useAuth } from '../../context/AuthContext';
import { formatVND, formatDateTime } from '../../utils/formatters';

const STOCK_FILTERS = [
  { id: 'all', label: 'Tất cả biến thể' },
  { id: 'in_stock', label: 'Còn hàng (≥ 5)' },
  { id: 'low_stock', label: 'Sắp hết (1 – 4)' },
  { id: 'out_of_stock', label: 'Hết hàng (0)' },
];

const INCOMING_PO_FILTERS = [
  { id: 'all', label: 'Tất cả đơn PO' },
  { id: 'upcoming', label: 'Đang chuẩn bị / Vận chuyển' },
  { id: 'delivered', label: 'Đã tới kho (Kiểm đếm)' },
  { id: 'imported', label: 'Đã nhập kho' },
];

const HISTORY_TYPE_FILTERS = [
  { id: 'ALL', label: 'Tất cả giao dịch' },
  { id: 'NhapKho', label: 'Nhập kho' },
  { id: 'XuatBan', label: 'Xuất bán' },
  { id: 'CapNhatThuCong', label: 'Điều chỉnh kho' },
  { id: 'HuyDon', label: 'Hoàn tồn / Hủy đơn' },
];

const QUICK_ADJUST_REASONS = [
  'Kiểm kê định kỳ phát hiện chênh lệch thực tế trên kệ theo biến thể SKU',
  'Hàng bị trầy xước / móp hộp chuyển khu vực kiểm định',
  'Nhập bổ sung kiểm đếm thừa khi đối soát lô hàng biến thể',
];

const isPdfDocumentUrl = (url) => {
  if (!url) return false;
  const normalized = String(url).trim().toLowerCase();
  if (normalized.startsWith('data:application/pdf')) return true;
  const cleanPath = normalized.split('?')[0].split('#')[0];
  return cleanPath.endsWith('.pdf');
};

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

/**
 * Định dạng nhãn dropdown biến thể chuẩn: TenSanPham (DungLuong - MauSac)
 */
const formatVariantDropdownLabel = (variant) => {
  if (!variant) return '';
  const name = variant.TenSanPham || `Sản phẩm #${variant.MaSanPham || ''}`;
  const dungLuong = variant.DungLuong ? String(variant.DungLuong).trim() : '';
  const mauSac = variant.MauSac ? String(variant.MauSac).trim() : '';
  const attrs = [dungLuong || 'Tiêu chuẩn', mauSac || 'Mặc định'].join(' - ');
  return `${name} (${attrs})`;
};

const getStockBadge = (tonKho, variantStatus) => {
  const qty = Number(tonKho) || 0;
  if (variantStatus === 'NgungBan') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200">
        <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
        Ngừng bán ({qty})
      </span>
    );
  }
  if (qty >= 5) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
        Còn hàng
      </span>
    );
  }
  if (qty > 0) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
        Sắp hết
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-600 border border-rose-200">
      <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
      Hết hàng
    </span>
  );
};

const getAdjustStatusBadge = (status) => {
  if (status === 'DaDuyet') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
        Admin đã duyệt
      </span>
    );
  }
  if (status === 'TuChoi') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
        <XCircle className="w-3.5 h-3.5 text-rose-600" />
        Từ chối
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
      <Clock className="w-3.5 h-3.5 text-amber-600" />
      Chờ Admin duyệt
    </span>
  );
};

const getPOStatusBadge = (trangThai) => {
  if (trangThai === 'NCCDaXacNhan') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
        <Clock className="w-3.5 h-3.5 text-indigo-600" />
        NCC đã xác nhận — Đang chuẩn bị hàng
      </span>
    );
  }
  if (trangThai === 'NCCDangGiao') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
        <Truck className="w-3.5 h-3.5 text-blue-600" />
        NCC đang vận chuyển tới kho
      </span>
    );
  }
  if (trangThai === 'NCCDaGiaoKho') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-cyan-50 text-cyan-700 border border-cyan-200">
        <PackageCheck className="w-3.5 h-3.5 text-cyan-600" />
        NCC đã giao tới kho
      </span>
    );
  }
  if (trangThai === 'DaNhapKho') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
        Đã nhập kho
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200">
      {trangThai || 'Không xác định'}
    </span>
  );
};

const getHistoryTypeBadge = (loaiBienDong) => {
  if (loaiBienDong === 'NhapKho') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
        <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600" />
        Nhập kho
      </span>
    );
  }
  if (loaiBienDong === 'XuatBan') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
        <ArrowUpRight className="w-3.5 h-3.5 text-blue-600" />
        Xuất bán
      </span>
    );
  }
  if (loaiBienDong === 'CapNhatThuCong') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
        <ClipboardCheck className="w-3.5 h-3.5 text-amber-600" />
        Điều chỉnh kho
      </span>
    );
  }
  if (loaiBienDong === 'HuyDon') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-purple-50 text-purple-700 border border-purple-200">
        <RotateCcw className="w-3.5 h-3.5 text-purple-600" />
        Hoàn tồn / Hủy đơn
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200">
      {loaiBienDong || 'Khác'}
    </span>
  );
};

const SECTION_HEADERS = {
  inventory: {
    title: 'Danh sách Tồn kho theo Biến thể SKU',
    subtitle:
      'Theo dõi tồn kho thực tế theo từng phiên bản Màu sắc & Dung lượng và lập phiếu báo lệch khi kiểm kê.',
  },
  incoming_pos: {
    title: 'Đơn hàng chờ về từ Nhà cung cấp (PO)',
    subtitle:
      'Nắm lịch hàng đang chuẩn bị / đang vận chuyển, xem chứng từ PDF/Ảnh và kiểm đếm lập phiếu nhập khi hàng tới kho.',
  },
  import_receipts: {
    title: 'Phiếu nhập kho hàng',
    subtitle:
      'Theo dõi danh sách phiếu nhập kho được lập từ đơn đặt hàng PO và tiến độ đối chiếu, phê duyệt từ Admin.',
  },
  adjust_requests: {
    title: 'Phiếu báo lệch kho',
    subtitle:
      'Quản lý các phiếu đề nghị điều chỉnh chênh lệch tồn kho theo từng Biến thể SKU gửi Admin phê duyệt.',
  },
  history: {
    title: 'Lịch sử nhập – xuất kho',
    subtitle:
      'Tra cứu toàn bộ nhật ký biến động nhập kho, xuất bán, hoàn tồn hủy đơn và điều chỉnh tồn kho theo biến thể SKU.',
  },
};

const WarehouseInventoryPage = ({ section = 'inventory' }) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const activeTab = section;
  const headerMeta = SECTION_HEADERS[activeTab] || SECTION_HEADERS.inventory;

  // Core data state (danh sách Biến thể SKU từ sanpham_bienthe)
  const [products, setProducts] = useState([]);
  const [adjustRequests, setAdjustRequests] = useState([]);
  const [importReceipts, setImportReceipts] = useState([]);
  const [incomingPOs, setIncomingPOs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  // Page view & filter state
  const [searchTerm, setSearchTerm] = useState('');
  const [stockFilter, setStockFilter] = useState('all');
  const [incomingPOFilter, setIncomingPOFilter] = useState('all'); // 'all' | 'upcoming' | 'delivered' | 'imported'
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 5;

  // Tab Lịch sử nhập – xuất kho (GET /api/v1/warehouse/inventory/history)
  const [historyLogs, setHistoryLogs] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState(null);
  const [historySearch, setHistorySearch] = useState('');
  const [historyType, setHistoryType] = useState('ALL');
  const [historyFromDate, setHistoryFromDate] = useState('');
  const [historyToDate, setHistoryToDate] = useState('');
  const [historyPage, setHistoryPage] = useState(1);
  const HISTORY_ITEMS_PER_PAGE = 10;

  // Modal Báo lệch kho (theo MaBienThe)
  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState(false);
  const [adjustForm, setAdjustForm] = useState({
    maBienThe: '',
    soLuongThucTe: '',
    lyDoGiaiTrinh: '',
  });
  const [adjustError, setAdjustError] = useState(null);
  const [isSubmittingAdjust, setIsSubmittingAdjust] = useState(false);

  // Modal Kiểm đếm & Lập phiếu nhập kho từ đơn đặt hàng NCC (PO)
  const [inspectingPO, setInspectingPO] = useState(null);
  const [inspectItems, setInspectItems] = useState([]);
  const [inspectNote, setInspectNote] = useState('');
  const [inspectError, setInspectError] = useState(null);
  const [isSubmittingInspect, setIsSubmittingInspect] = useState(false);

  // Lightbox xem chứng từ PDF / Ảnh hóa đơn NCC
  const [invoiceLightbox, setInvoiceLightbox] = useState(null);

  // Fetch danh sách Biến thể SKU (TonKho từ bảng sanpham_bienthe), NSX, PO chờ về từ NCC, phiếu lệch kho & phiếu nhập kho
  const fetchInventoryData = useCallback(async ({ silent = false } = {}) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const fetchStockPromise = api
        .get('/warehouse/inventory/stock-list')
        .catch(async (err) => {
          if (err.response?.status === 404) {
            return api.get('/warehouse/variants');
          }
          throw err;
        });

      const fetchManufacturersPromise = api
        .get('/manufacturers')
        .catch(() => ({ data: { data: [] } }));

      const fetchAdjustmentsPromise = api
        .get('/warehouse/inventory/adjust-requests')
        .catch((err) => {
          if (err.response?.status === 404) {
            return { data: { data: null } };
          }
          throw err;
        });

      const fetchImportsPromise = api
        .get('/warehouse/inventory/import-receipts')
        .catch((err) => {
          if (err.response?.status === 404) {
            return { data: { data: null } };
          }
          throw err;
        });

      const fetchIncomingPOsPromise = api
        .get('/warehouse/inventory/incoming-purchase-orders')
        .catch((err) => {
          if (err.response?.status === 404) {
            return { data: { data: [] } };
          }
          throw err;
        });

      const [stockRes, manuRes, adjRes, importsRes, incomingPOsRes] = await Promise.all([
        fetchStockPromise,
        fetchManufacturersPromise,
        fetchAdjustmentsPromise,
        fetchImportsPromise,
        fetchIncomingPOsPromise,
      ]);

      const rawVariants = Array.isArray(stockRes.data?.data) ? stockRes.data.data : [];
      const manuList = Array.isArray(manuRes.data?.data) ? manuRes.data.data : [];
      const manuMap = new Map(manuList.map((m) => [Number(m.MaNhaSanXuat), m.TenNhaSanXuat]));

      const normalizedVariants = rawVariants.map((item, idx) => {
        const maBienThe = Number(item.MaBienThe || item.MaSanPham || idx + 1);
        const maSanPham = Number(item.MaSanPham || maBienThe);
        const giaBan = Number(item.GiaBan ?? item.Gia) || 0;
        const giaNhapGanNhat = Number(item.GiaNhapGanNhat) || 0;
        const tonKho = Number(item.TonKho) || 0;
        const mauSac =
          item.MauSac && String(item.MauSac).trim() !== ''
            ? String(item.MauSac).trim()
            : 'Mặc định';
        const dungLuong =
          item.DungLuong && String(item.DungLuong).trim() !== ''
            ? String(item.DungLuong).trim()
            : 'Tiêu chuẩn';

        return {
          ...item,
          MaBienThe: maBienThe,
          MaSanPham: maSanPham,
          MaSKU:
            item.MaSKU ||
            `SP${String(maSanPham).padStart(4, '0')}-${String(maBienThe).padStart(2, '0')}`,
          TenSanPham: item.TenSanPham || `Sản phẩm #${maSanPham}`,
          AnhBienThe: item.AnhBienThe || item.Anh || null,
          Anh: item.AnhBienThe || item.Anh || null,
          MauSac: mauSac,
          DungLuong: dungLuong,
          GiaBan: giaBan,
          Gia: giaBan,
          GiaNhapGanNhat: giaNhapGanNhat,
          TonKho: tonKho,
          TrangThai: item.TrangThaiBienThe || item.TrangThai || 'DangBan',
          MaNhaSanXuat: item.MaNhaSanXuat ? Number(item.MaNhaSanXuat) : null,
          TenNhaSanXuat:
            item.TenNhaSanXuat ||
            (item.MaNhaSanXuat ? manuMap.get(Number(item.MaNhaSanXuat)) || null : null),
        };
      });

      setProducts(normalizedVariants);

      if (Array.isArray(adjRes.data?.data)) {
        setAdjustRequests(adjRes.data.data);
      }

      if (Array.isArray(importsRes.data?.data)) {
        setImportReceipts(importsRes.data.data);
      }

      if (Array.isArray(incomingPOsRes.data?.data)) {
        setIncomingPOs(incomingPOsRes.data.data);
      }
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        'Không thể tải dữ liệu tồn kho biến thể từ hệ thống. Vui lòng thử lại.';
      setError(msg);
      if (silent) {
        toast.error(msg, { id: 'warehouse-inv-fetch-err' });
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Fetch lịch sử nhập – xuất kho theo bộ lọc
  const fetchInventoryHistory = useCallback(
    async ({ silent = false } = {}) => {
      if (historyFromDate && historyToDate && historyFromDate > historyToDate) {
        setHistoryError('Ngày bắt đầu không được lớn hơn ngày kết thúc.');
        return;
      }

      if (!silent) {
        setHistoryLoading(true);
      }
      setHistoryError(null);

      try {
        const params = { limit: 200 };
        if (historyType && historyType !== 'ALL') {
          params.type = historyType;
        }
        if (historySearch.trim()) {
          params.search = historySearch.trim();
        }
        if (historyFromDate) {
          params.fromDate = historyFromDate;
        }
        if (historyToDate) {
          params.toDate = historyToDate;
        }

        const res = await api.get('/warehouse/inventory/history', { params });
        setHistoryLogs(Array.isArray(res.data?.data) ? res.data.data : []);
        setHistoryPage(1);
      } catch (err) {
        const msg =
          err.response?.data?.message ||
          'Không thể tải lịch sử nhập – xuất kho. Vui lòng thử lại.';
        setHistoryError(msg);
        if (silent) {
          toast.error(msg, { id: 'warehouse-history-fetch-err' });
        }
      } finally {
        setHistoryLoading(false);
      }
    },
    [historyType, historySearch, historyFromDate, historyToDate]
  );

  useEffect(() => {
    fetchInventoryData();
  }, [fetchInventoryData]);

  // Tự động tải lịch sử nhập – xuất khi mở Tab Lịch sử hoặc thay đổi bộ lọc (debounce cho ô tìm kiếm)
  useEffect(() => {
    if (activeTab !== 'history') return undefined;
    const timer = setTimeout(() => {
      fetchInventoryHistory();
    }, 250);
    return () => clearTimeout(timer);
  }, [activeTab, fetchInventoryHistory]);

  // Escape key to close active modal (when not submitting)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (invoiceLightbox) {
        setInvoiceLightbox(null);
      } else if (inspectingPO && !isSubmittingInspect) {
        setInspectingPO(null);
      } else if (isAdjustModalOpen && !isSubmittingAdjust) {
        setIsAdjustModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    invoiceLightbox,
    inspectingPO,
    isSubmittingInspect,
    isAdjustModalOpen,
    isSubmittingAdjust,
  ]);

  // Lookup map theo MaBienThe
  const variantMap = useMemo(() => {
    const map = new Map();
    products.forEach((v) => map.set(String(v.MaBienThe), v));
    return map;
  }, [products]);

  // Summary metrics trên toàn bộ Biến thể SKU & đơn PO chờ về từ NCC
  const summaryStats = useMemo(() => {
    const totalVariants = products.length;
    const totalUnits = products.reduce((sum, v) => sum + (Number(v.TonKho) || 0), 0);
    const outOfStockCount = products.filter((v) => Number(v.TonKho) <= 0).length;
    const lowStockCount = products.filter((v) => {
      const qty = Number(v.TonKho);
      return qty > 0 && qty < 5;
    }).length;
    const pendingAdjustCount = adjustRequests.filter(
      (req) => req.TrangThai === 'ChoDuyet'
    ).length;
    const pendingImportCount = importReceipts.filter(
      (req) => req.TrangThai === 'ChoDuyet'
    ).length;
    const incomingPOTotal = incomingPOs.length;
    const upcomingPOs = incomingPOs.filter(
      (po) => po.TrangThai === 'NCCDaXacNhan' || po.TrangThai === 'NCCDangGiao'
    ).length;
    const deliveredPOs = incomingPOs.filter(
      (po) => po.TrangThai === 'NCCDaGiaoKho'
    ).length;
    const readyToInspectPOs = incomingPOs.filter(
      (po) => po.TrangThai === 'NCCDaGiaoKho' && !po.HasPendingReceipt && !po.HasApprovedReceipt
    ).length;

    return {
      totalVariants,
      totalUnits,
      outOfStockCount,
      lowStockCount,
      attentionCount: outOfStockCount + lowStockCount,
      pendingAdjustCount,
      pendingImportCount,
      incomingPOTotal,
      upcomingPOs,
      deliveredPOs,
      readyToInspectPOs,
    };
  }, [products, adjustRequests, importReceipts, incomingPOs]);

  // Filtered SKU variants
  const filteredProducts = useMemo(() => {
    const keyword = searchTerm.trim().toLowerCase();

    return products.filter((v) => {
      const qty = Number(v.TonKho) || 0;
      if (stockFilter === 'in_stock' && qty < 5) return false;
      if (stockFilter === 'low_stock' && (qty <= 0 || qty >= 5)) return false;
      if (stockFilter === 'out_of_stock' && qty > 0) return false;

      if (!keyword) return true;

      const name = String(v.TenSanPham || '').toLowerCase();
      const variantLabel = formatVariantDropdownLabel(v).toLowerCase();
      const btIdStr = String(v.MaBienThe || '');
      const spIdStr = String(v.MaSanPham || '');
      const sku = String(v.MaSKU || '').toLowerCase();
      const color = String(v.MauSac || '').toLowerCase();
      const storage = String(v.DungLuong || '').toLowerCase();
      const manu = String(v.TenNhaSanXuat || '').toLowerCase();

      return (
        name.includes(keyword) ||
        variantLabel.includes(keyword) ||
        sku.includes(keyword) ||
        btIdStr.includes(keyword) ||
        spIdStr.includes(keyword) ||
        `#${btIdStr}`.includes(keyword) ||
        color.includes(keyword) ||
        storage.includes(keyword) ||
        manu.includes(keyword)
      );
    });
  }, [products, searchTerm, stockFilter]);

  // Filtered import receipts
  const filteredImportReceipts = useMemo(() => {
    const keyword = searchTerm.trim().toLowerCase();
    if (!keyword) return importReceipts;

    return importReceipts.filter((item) => {
      const idStr = String(item.MaPhieuNhap || '');
      const codeStr = `#pn${String(item.MaPhieuNhap || '').padStart(4, '0')}`.toLowerCase();
      const manu = String(item.TenNhaSanXuat || '').toLowerCase();
      const note = String(item.GhiChu || '').toLowerCase();
      const creator = String(item.TaiKhoanKho || '').toLowerCase();
      const matchProduct = (item.ChiTiet || []).some(
        (ct) =>
          String(ct.TenSanPham || '').toLowerCase().includes(keyword) ||
          String(ct.MauSac || '').toLowerCase().includes(keyword) ||
          String(ct.DungLuong || '').toLowerCase().includes(keyword) ||
          String(ct.MaSKU || '').toLowerCase().includes(keyword) ||
          String(ct.MaBienThe || '').includes(keyword) ||
          String(ct.MaSanPham || '').includes(keyword)
      );

      return (
        idStr.includes(keyword) ||
        codeStr.includes(keyword) ||
        String(item.MaPO || '').toLowerCase().includes(keyword) ||
        String(item.SoHoaDonNCC || '').toLowerCase().includes(keyword) ||
        manu.includes(keyword) ||
        note.includes(keyword) ||
        creator.includes(keyword) ||
        matchProduct
      );
    });
  }, [importReceipts, searchTerm]);

  // Filtered incoming purchase orders from Suppliers (NCCDaXacNhan, NCCDangGiao, NCCDaGiaoKho, DaNhapKho)
  const filteredIncomingPOs = useMemo(() => {
    const keyword = searchTerm.trim().toLowerCase();

    return incomingPOs.filter((po) => {
      if (
        incomingPOFilter === 'upcoming' &&
        po.TrangThai !== 'NCCDaXacNhan' &&
        po.TrangThai !== 'NCCDangGiao'
      ) {
        return false;
      }
      if (incomingPOFilter === 'delivered' && po.TrangThai !== 'NCCDaGiaoKho') {
        return false;
      }
      if (incomingPOFilter === 'imported' && po.TrangThai !== 'DaNhapKho') {
        return false;
      }

      if (!keyword) return true;

      const poCode = String(po.MaPO || '').toLowerCase();
      const poId = String(po.MaDonDatHang || '');
      const supplierName = String(po.TenNhaCungCap || '').toLowerCase();
      const invoiceNo = String(po.SoHoaDonNCC || '').toLowerCase();
      const noteNcc = String(po.GhiChuNCC || '').toLowerCase();
      const noteAdmin = String(po.GhiChuAdmin || '').toLowerCase();
      const matchItem = (po.ChiTiet || []).some(
        (ct) =>
          String(ct.TenSanPham || '').toLowerCase().includes(keyword) ||
          String(ct.MaSKU || '').toLowerCase().includes(keyword) ||
          String(ct.MauSac || '').toLowerCase().includes(keyword) ||
          String(ct.DungLuong || '').toLowerCase().includes(keyword)
      );

      return (
        poCode.includes(keyword) ||
        poId.includes(keyword) ||
        supplierName.includes(keyword) ||
        invoiceNo.includes(keyword) ||
        noteNcc.includes(keyword) ||
        noteAdmin.includes(keyword) ||
        matchItem
      );
    });
  }, [incomingPOs, incomingPOFilter, searchTerm]);

  // Filtered adjustment requests
  const filteredAdjustRequests = useMemo(() => {
    const keyword = searchTerm.trim().toLowerCase();
    if (!keyword) return adjustRequests;

    return adjustRequests.filter((item) => {
      const name = String(item.TenSanPham || '').toLowerCase();
      const color = String(item.MauSac || '').toLowerCase();
      const storage = String(item.DungLuong || '').toLowerCase();
      const sku = String(item.MaSKU || '').toLowerCase();
      const idStr = String(item.MaPhieuAdjust || '');
      const btIdStr = String(item.MaBienThe || '');
      const prodIdStr = String(item.MaSanPham || '');
      const reason = String(item.LyDoGiaiTrinh || '').toLowerCase();
      const creator = String(item.NguoiTaoKho || '').toLowerCase();

      return (
        name.includes(keyword) ||
        color.includes(keyword) ||
        storage.includes(keyword) ||
        sku.includes(keyword) ||
        idStr.includes(keyword) ||
        btIdStr.includes(keyword) ||
        prodIdStr.includes(keyword) ||
        reason.includes(keyword) ||
        creator.includes(keyword)
      );
    });
  }, [adjustRequests, searchTerm]);

  // Reset từ khóa tìm kiếm và trang về 1 khi chuyển mục trên sidebar
  useEffect(() => {
    setSearchTerm('');
    setCurrentPage(1);
  }, [activeTab]);

  // Reset trang về 1 khi đổi bộ lọc hoặc từ khóa tìm kiếm
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, stockFilter, incomingPOFilter]);

  const totalHistoryPages = Math.ceil(historyLogs.length / HISTORY_ITEMS_PER_PAGE) || 1;
  const paginatedHistoryLogs = useMemo(() => {
    const startIndex = (historyPage - 1) * HISTORY_ITEMS_PER_PAGE;
    return historyLogs.slice(startIndex, startIndex + HISTORY_ITEMS_PER_PAGE);
  }, [historyLogs, historyPage]);

  const totalProductPages = Math.ceil(filteredProducts.length / ITEMS_PER_PAGE) || 1;
  const paginatedProducts = useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredProducts.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredProducts, currentPage]);

  const totalIncomingPOPages = Math.ceil(filteredIncomingPOs.length / ITEMS_PER_PAGE) || 1;
  const paginatedIncomingPOs = useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredIncomingPOs.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredIncomingPOs, currentPage]);

  const totalReceiptPages = Math.ceil(filteredImportReceipts.length / ITEMS_PER_PAGE) || 1;
  const paginatedImportReceipts = useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredImportReceipts.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredImportReceipts, currentPage]);

  const totalAdjustPages = Math.ceil(filteredAdjustRequests.length / ITEMS_PER_PAGE) || 1;
  const paginatedAdjustRequests = useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredAdjustRequests.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredAdjustRequests, currentPage]);

  // ── Open Modal 3: Kiểm đếm & Lập phiếu nhập kho từ đơn đặt hàng NCC (PO) ──
  const openInspectModal = (po) => {
    if (!po) return;
    const rows = (po.ChiTiet || []).map((item) => {
      const ordered = Number(item.SoLuongDat) || 0;
      const hasPrevCount = Number(item.SoLuongThucNhan) > 0;
      const thucNhan = hasPrevCount ? Number(item.SoLuongThucNhan) : ordered;
      const datYeuCau = hasPrevCount ? Number(item.SoLuongDatYeuCau) : ordered;
      const loi = hasPrevCount ? Number(item.SoLuongLoi) : 0;

      return {
        MaCT: item.MaCT,
        MaBienThe: item.MaBienThe,
        MaSanPham: item.MaSanPham,
        TenSanPham: item.TenSanPham,
        MaSKU: item.MaSKU,
        MauSac: item.MauSac || 'Mặc định',
        DungLuong: item.DungLuong || 'Tiêu chuẩn',
        Anh: item.Anh || null,
        SoLuongDat: ordered,
        DonGiaNhap: Number(item.DonGiaNhap) || 0,
        TonKhoHienTai: Number(item.TonKhoHienTai) || 0,
        SoLuongThucNhan: String(thucNhan),
        SoLuongDatYeuCau: String(datYeuCau),
        SoLuongLoi: String(loi),
      };
    });

    setInspectingPO(po);
    setInspectItems(rows);
    setInspectNote('');
    setInspectError(null);
  };

  // Cập nhật số liệu kiểm đếm từng biến thể (tự động đồng bộ SL Đạt + SL Lỗi = SL Thực nhận)
  const handleInspectFieldChange = (rowIndex, field, rawValue) => {
    const cleanVal = rawValue === '' ? '' : String(Math.max(0, Math.floor(Number(rawValue) || 0)));

    setInspectItems((prev) =>
      prev.map((row, idx) => {
        if (idx !== rowIndex) return row;

        if (field === 'SoLuongThucNhan') {
          if (cleanVal === '') {
            return {
              ...row,
              SoLuongThucNhan: '',
              SoLuongDatYeuCau: '0',
              SoLuongLoi: '0',
            };
          }
          const nextThucNhan = Number(cleanVal);
          const prevThucNhan = Number(row.SoLuongThucNhan) || 0;
          const prevLoi = Number(row.SoLuongLoi) || 0;
          // Giữ nguyên số lỗi hiện có (clamp <= thực nhận), phần còn lại là đạt yêu cầu
          const nextLoi = prevThucNhan === 0 ? 0 : Math.min(prevLoi, nextThucNhan);
          const nextDat = Math.max(0, nextThucNhan - nextLoi);
          return {
            ...row,
            SoLuongThucNhan: String(nextThucNhan),
            SoLuongDatYeuCau: String(nextDat),
            SoLuongLoi: String(nextLoi),
          };
        }

        if (field === 'SoLuongDatYeuCau') {
          const thucNhan = Number(row.SoLuongThucNhan) || 0;
          if (cleanVal === '') {
            return {
              ...row,
              SoLuongDatYeuCau: '',
              SoLuongLoi: String(thucNhan),
            };
          }
          const nextDat = Math.min(Number(cleanVal), thucNhan);
          const nextLoi = Math.max(0, thucNhan - nextDat);
          return {
            ...row,
            SoLuongDatYeuCau: String(nextDat),
            SoLuongLoi: String(nextLoi),
          };
        }

        if (field === 'SoLuongLoi') {
          const thucNhan = Number(row.SoLuongThucNhan) || 0;
          if (cleanVal === '') {
            return {
              ...row,
              SoLuongLoi: '',
              SoLuongDatYeuCau: String(thucNhan),
            };
          }
          const nextLoi = Math.min(Number(cleanVal), thucNhan);
          const nextDat = Math.max(0, thucNhan - nextLoi);
          return {
            ...row,
            SoLuongLoi: String(nextLoi),
            SoLuongDatYeuCau: String(nextDat),
          };
        }

        return row;
      })
    );
    if (inspectError) setInspectError(null);
  };

  const inspectSummary = useMemo(() => {
    return inspectItems.reduce(
      (acc, item) => {
        const dat = Number(item.SoLuongDat) || 0;
        const thucNhan = Number(item.SoLuongThucNhan) || 0;
        const datYC = Number(item.SoLuongDatYeuCau) || 0;
        const loi = Number(item.SoLuongLoi) || 0;
        const price = Number(item.DonGiaNhap) || 0;

        acc.tongDat += dat;
        acc.tongThucNhan += thucNhan;
        acc.tongDatYeuCau += datYC;
        acc.tongLoi += loi;
        acc.tongTienPO += dat * price;
        acc.tongTienNhap += datYC * price;
        return acc;
      },
      {
        tongDat: 0,
        tongThucNhan: 0,
        tongDatYeuCau: 0,
        tongLoi: 0,
        tongTienPO: 0,
        tongTienNhap: 0,
      }
    );
  }, [inspectItems]);

  // Submit Kiểm đếm & Lập phiếu nhập kho từ PO -> POST /api/v1/warehouse/inventory/purchase-orders/:id/receive
  const handleSubmitInspect = async (e) => {
    e.preventDefault();
    if (!inspectingPO || isSubmittingInspect) return;
    setInspectError(null);

    const payloadItems = [];
    let totalReceived = 0;
    let totalPassed = 0;
    let totalDefective = 0;

    for (let i = 0; i < inspectItems.length; i += 1) {
      const row = inspectItems[i];
      const thucNhan = Number(row.SoLuongThucNhan);
      const datYeuCau = Number(row.SoLuongDatYeuCau);
      const loi = Number(row.SoLuongLoi);

      if (!Number.isInteger(thucNhan) || thucNhan < 0) {
        setInspectError(`${row.TenSanPham} (${row.MaSKU}): SL thực nhận phải là số nguyên ≥ 0`);
        return;
      }
      if (!Number.isInteger(datYeuCau) || datYeuCau < 0) {
        setInspectError(`${row.TenSanPham} (${row.MaSKU}): SL đạt yêu cầu phải là số nguyên ≥ 0`);
        return;
      }
      if (!Number.isInteger(loi) || loi < 0) {
        setInspectError(`${row.TenSanPham} (${row.MaSKU}): SL lỗi phải là số nguyên ≥ 0`);
        return;
      }
      if (datYeuCau + loi !== thucNhan) {
        setInspectError(
          `${row.TenSanPham} (${row.MaSKU}): SL đạt (${datYeuCau}) + SL lỗi (${loi}) phải bằng SL thực nhận (${thucNhan})`
        );
        return;
      }

      totalReceived += thucNhan;
      totalPassed += datYeuCau;
      totalDefective += loi;
      payloadItems.push({
        MaCT: row.MaCT,
        MaBienThe: row.MaBienThe,
        SoLuongThucNhan: thucNhan,
        SoLuongDatYeuCau: datYeuCau,
        SoLuongLoi: loi,
      });
    }

    if (totalReceived <= 0) {
      setInspectError(
        'Tổng số lượng thực nhận phải lớn hơn 0 để lập biên bản kiểm đếm'
      );
      return;
    }

    const isAllDefective = totalPassed === 0 && totalDefective === totalReceived;

    setIsSubmittingInspect(true);
    try {
      const res = await api.post(
        `/warehouse/inventory/purchase-orders/${inspectingPO.MaDonDatHang}/receive`,
        {
          items: payloadItems,
          GhiChu: inspectNote.trim() || null,
        }
      );

      const isReturnedAllDefective =
        Boolean(res.data?.data?.AllDefectiveReturned) || isAllDefective;

      toast.success(
        res.data?.message ||
          (isReturnedAllDefective
            ? `Đã ghi nhận biên bản trả hàng toàn bộ (lỗi 100%) cho đơn ${inspectingPO.MaPO}!`
            : `Đã lập phiếu nhập kho cho đơn ${inspectingPO.MaPO} — Chờ Admin đối chiếu & phê duyệt!`),
        { duration: 4500 }
      );

      setInspectingPO(null);
      if (!isReturnedAllDefective) {
        navigate('/warehouse/import-receipts');
      }
      fetchInventoryData({ silent: true });
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        'Không thể gửi biên bản kiểm đếm cho đơn đặt hàng NCC. Vui lòng kiểm tra lại.';
      setInspectError(msg);
      toast.error(msg, { id: 'inspect-po-err' });
    } finally {
      setIsSubmittingInspect(false);
    }
  };

  // ── Open Modal: Báo lệch kho (theo Biến thể SKU - MaBienThe) ──
  const openAdjustModal = (preselectedVariant = null) => {
    const targetVariant = preselectedVariant || products[0] || null;
    setAdjustForm({
      maBienThe: targetVariant ? String(targetVariant.MaBienThe) : '',
      soLuongThucTe: targetVariant ? String(targetVariant.TonKho ?? 0) : '',
      lyDoGiaiTrinh: '',
    });
    setAdjustError(null);
    setIsAdjustModalOpen(true);
  };

  const handleAdjustVariantChange = (newVariantId) => {
    const selected = variantMap.get(String(newVariantId));
    setAdjustForm((prev) => ({
      ...prev,
      maBienThe: newVariantId,
      soLuongThucTe: selected ? String(selected.TonKho ?? 0) : '',
    }));
    if (adjustError) setAdjustError(null);
  };

  const selectedAdjustVariant = variantMap.get(String(adjustForm.maBienThe)) || null;
  const systemTonKho = selectedAdjustVariant ? Number(selectedAdjustVariant.TonKho) || 0 : 0;
  const hasActualQtyInput =
    adjustForm.soLuongThucTe !== '' &&
    adjustForm.soLuongThucTe !== null &&
    adjustForm.soLuongThucTe !== undefined;
  const parsedActualQty = hasActualQtyInput ? Number(adjustForm.soLuongThucTe) : NaN;
  const isActualQtyValid = Number.isInteger(parsedActualQty) && parsedActualQty >= 0;
  const discrepancyQty = isActualQtyValid ? parsedActualQty - systemTonKho : null;

  // Submit Báo lệch kho -> POST /api/v1/warehouse/inventory/adjust-request
  const handleSubmitAdjust = async (e) => {
    e.preventDefault();
    if (isSubmittingAdjust) return;
    setAdjustError(null);

    if (!adjustForm.maBienThe) {
      setAdjustError('Vui lòng chọn Biến thể SKU cần báo lệch kho');
      return;
    }

    if (!hasActualQtyInput || !Number.isInteger(parsedActualQty) || parsedActualQty < 0) {
      setAdjustError('Số lượng đếm thực tế phải là số nguyên không âm (≥ 0)');
      return;
    }

    const reason = adjustForm.lyDoGiaiTrinh.trim();
    if (!reason) {
      setAdjustError('Vui lòng nhập lý do giải trình chênh lệch kho');
      return;
    }

    const payload = {
      MaBienThe: Number(adjustForm.maBienThe),
      maBienThe: Number(adjustForm.maBienThe),
      maSanPham: Number(selectedAdjustVariant?.MaSanPham || 0),
      soLuongThucTe: parsedActualQty,
      soLuongChechLech: parsedActualQty - systemTonKho,
      lyDoGiaiTrinh: reason,
    };

    setIsSubmittingAdjust(true);
    try {
      const res = await api.post('/warehouse/inventory/adjust-request', payload);
      const createdTicket = res.data?.data;

      if (createdTicket) {
        const enrichedTicket = {
          ...createdTicket,
          MaBienThe: createdTicket.MaBienThe || payload.MaBienThe,
          MaSKU: createdTicket.MaSKU || selectedAdjustVariant?.MaSKU || null,
          TenSanPham:
            createdTicket.TenSanPham ||
            selectedAdjustVariant?.TenSanPham ||
            `Sản phẩm #${payload.maSanPham}`,
          AnhSanPham: createdTicket.AnhSanPham || selectedAdjustVariant?.Anh || null,
          DungLuong: createdTicket.DungLuong || selectedAdjustVariant?.DungLuong || null,
          MauSac: createdTicket.MauSac || selectedAdjustVariant?.MauSac || null,
          NguoiTaoKho:
            createdTicket.NguoiTaoKho || user?.TaiKhoan || user?.HoTen || 'Nhân viên Kho',
        };
        setAdjustRequests((prev) => [enrichedTicket, ...prev]);
      }

      toast.success(
        `Đã gửi phiếu báo lệch kho cho biến thể "${formatVariantDropdownLabel(
          selectedAdjustVariant
        )}" tới Admin`
      );

      setIsAdjustModalOpen(false);
      if (activeTab !== 'adjust_requests') {
        navigate('/warehouse/adjustments');
      }
      fetchInventoryData({ silent: true });
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        'Không thể gửi phiếu đề nghị điều chỉnh lệch kho. Vui lòng thử lại.';
      setAdjustError(msg);
      toast.error(msg, { id: 'adjust-err' });
    } finally {
      setIsSubmittingAdjust(false);
    }
  };

  return (
    <div className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
      {/* ── Section Header Banner ── */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
            {headerMeta.title}
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">{headerMeta.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (activeTab === 'history') {
                fetchInventoryHistory({ silent: true });
              } else {
                fetchInventoryData({ silent: true });
              }
            }}
            disabled={loading || refreshing || historyLoading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-300 text-slate-700 text-xs font-semibold transition-all shadow-2xs disabled:opacity-60 cursor-pointer"
            title="Tải lại dữ liệu"
          >
            <RefreshCw
              className={`w-4 h-4 text-blue-600 ${
                loading || refreshing || historyLoading ? 'animate-spin' : ''
              }`}
            />
            <span>Làm mới</span>
          </button>

          {(activeTab === 'inventory' || activeTab === 'adjust_requests') && (
            <button
              type="button"
              id="btn-warehouse-adjust"
              onClick={() => openAdjustModal()}
              disabled={loading || products.length === 0}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-bold shadow-md shadow-amber-500/20 active:scale-[0.99] transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <AlertTriangle className="w-4 h-4" />
              <span>Báo lệch kho</span>
            </button>
          )}
        </div>
      </div>

      {/* ── Contextual KPI Cards theo từng mục nghiệp vụ ── */}
      {activeTab === 'inventory' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => setStockFilter('all')}
            className={`text-left bg-white rounded-2xl p-4 sm:p-5 border transition-all flex items-center justify-between cursor-pointer ${
              stockFilter === 'all'
                ? 'border-blue-400 ring-2 ring-blue-500/15 shadow-md'
                : 'border-slate-200 hover:border-slate-300 shadow-sm'
            }`}
          >
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Tổng Biến thể SKU
              </p>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-extrabold text-blue-600">
                  {summaryStats.totalVariants}
                </span>
                <span className="text-xs font-medium text-slate-500">biến thể</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Tổng tồn:{' '}
                <strong className="text-slate-800">
                  {summaryStats.totalUnits.toLocaleString('vi-VN')}
                </strong>{' '}
                máy
              </p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
              <Boxes className="w-5 h-5" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setStockFilter('low_stock')}
            className={`text-left bg-white rounded-2xl p-4 sm:p-5 border transition-all flex items-center justify-between cursor-pointer ${
              stockFilter === 'low_stock'
                ? 'border-amber-400 ring-2 ring-amber-500/15 shadow-md'
                : 'border-slate-200 hover:border-slate-300 shadow-sm'
            }`}
          >
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Sắp hết hàng (1 – 4)
              </p>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-extrabold text-amber-600">
                  {summaryStats.lowStockCount}
                </span>
                <span className="text-xs font-medium text-slate-500">biến thể</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">Cần theo dõi kế hoạch nhập PO</p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600 shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setStockFilter('out_of_stock')}
            className={`text-left bg-white rounded-2xl p-4 sm:p-5 border transition-all flex items-center justify-between cursor-pointer ${
              stockFilter === 'out_of_stock'
                ? 'border-rose-400 ring-2 ring-rose-500/15 shadow-md'
                : 'border-slate-200 hover:border-slate-300 shadow-sm'
            }`}
          >
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Hết hàng (0 máy)
              </p>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-extrabold text-rose-600">
                  {summaryStats.outOfStockCount}
                </span>
                <span className="text-xs font-medium text-slate-500">biến thể</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">Không còn tồn khả dụng trên kệ</p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600 shrink-0">
              <XCircle className="w-5 h-5" />
            </div>
          </button>
        </div>
      )}

      {activeTab === 'incoming_pos' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => setIncomingPOFilter('upcoming')}
            className={`text-left bg-white rounded-2xl p-4 sm:p-5 border transition-all flex items-center justify-between cursor-pointer ${
              incomingPOFilter === 'upcoming'
                ? 'border-indigo-400 ring-2 ring-indigo-500/15 shadow-md'
                : 'border-slate-200 hover:border-slate-300 shadow-sm'
            }`}
          >
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Đang chuẩn bị / Vận chuyển
              </p>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-extrabold text-indigo-600">
                  {summaryStats.upcomingPOs}
                </span>
                <span className="text-xs font-medium text-slate-500">đơn PO</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">Chỉ xem trước hàng sắp về</p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0">
              <Truck className="w-5 h-5" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setIncomingPOFilter('delivered')}
            className={`text-left bg-white rounded-2xl p-4 sm:p-5 border transition-all flex items-center justify-between cursor-pointer ${
              incomingPOFilter === 'delivered'
                ? 'border-cyan-400 ring-2 ring-cyan-500/15 shadow-md'
                : 'border-slate-200 hover:border-slate-300 shadow-sm'
            }`}
          >
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Đã tới kho — Chờ kiểm đếm
              </p>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-extrabold text-cyan-600">
                  {summaryStats.readyToInspectPOs}
                </span>
                <span className="text-xs font-medium text-slate-500">đơn PO</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Tổng đã giao kho: <strong className="text-slate-700">{summaryStats.deliveredPOs}</strong>
              </p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-cyan-50 border border-cyan-100 flex items-center justify-center text-cyan-600 shrink-0">
              <PackageCheck className="w-5 h-5" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setIncomingPOFilter('all')}
            className={`text-left bg-white rounded-2xl p-4 sm:p-5 border transition-all flex items-center justify-between cursor-pointer ${
              incomingPOFilter === 'all'
                ? 'border-blue-400 ring-2 ring-blue-500/15 shadow-md'
                : 'border-slate-200 hover:border-slate-300 shadow-sm'
            }`}
          >
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Tổng đơn PO theo dõi
              </p>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-extrabold text-slate-800">
                  {summaryStats.incomingPOTotal}
                </span>
                <span className="text-xs font-medium text-slate-500">đơn PO</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">Bao gồm đơn sắp về, tới kho &amp; đã nhập</p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600 shrink-0">
              <Package className="w-5 h-5" />
            </div>
          </button>
        </div>
      )}

      {activeTab === 'import_receipts' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Tổng phiếu nhập kho
              </p>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-extrabold text-indigo-600">
                  {importReceipts.length}
                </span>
                <span className="text-xs font-medium text-slate-500">phiếu</span>
              </div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0">
              <PackagePlus className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Chờ Admin duyệt
              </p>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-extrabold text-amber-600">
                  {summaryStats.pendingImportCount}
                </span>
                <span className="text-xs font-medium text-slate-500">phiếu</span>
              </div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600 shrink-0">
              <Clock className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Admin đã duyệt
              </p>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-extrabold text-emerald-600">
                  {importReceipts.filter((r) => r.TrangThai === 'DaDuyet').length}
                </span>
                <span className="text-xs font-medium text-slate-500">phiếu</span>
              </div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>
        </div>
      )}

      {activeTab === 'adjust_requests' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Tổng phiếu báo lệch
              </p>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-extrabold text-slate-800">
                  {adjustRequests.length}
                </span>
                <span className="text-xs font-medium text-slate-500">phiếu</span>
              </div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600 shrink-0">
              <ClipboardCheck className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Chờ Admin duyệt
              </p>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-extrabold text-amber-600">
                  {summaryStats.pendingAdjustCount}
                </span>
                <span className="text-xs font-medium text-slate-500">phiếu</span>
              </div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600 shrink-0">
              <Clock className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Admin đã duyệt
              </p>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-extrabold text-emerald-600">
                  {adjustRequests.filter((r) => r.TrangThai === 'DaDuyet').length}
                </span>
                <span className="text-xs font-medium text-slate-500">phiếu</span>
              </div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>
        </div>
      )}

      {/* ── Search & Filter Bar ── */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">

        {activeTab === 'history' ? (
          <div className="p-3.5 sm:p-4 bg-slate-50/60 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {HISTORY_TYPE_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setHistoryType(f.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      historyType === f.id
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {(historySearch || historyType !== 'ALL' || historyFromDate || historyToDate) && (
                <button
                  type="button"
                  onClick={() => {
                    setHistorySearch('');
                    setHistoryType('ALL');
                    setHistoryFromDate('');
                    setHistoryToDate('');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  Đặt lại bộ lọc
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="relative md:col-span-6">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Tìm tên sản phẩm, mã SKU, màu sắc, dung lượng, mã tham chiếu, ghi chú..."
                  className="w-full pl-9 pr-9 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition-all"
                />
                {historySearch && (
                  <button
                    type="button"
                    onClick={() => setHistorySearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                    aria-label="Xóa từ khóa tìm kiếm lịch sử"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="md:col-span-3">
                <div className="relative flex items-center">
                  <Calendar className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                  <input
                    type="date"
                    value={historyFromDate}
                    onChange={(e) => setHistoryFromDate(e.target.value)}
                    aria-label="Từ ngày"
                    title="Từ ngày"
                    className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-700 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition-all"
                  />
                </div>
              </div>

              <div className="md:col-span-3">
                <div className="relative flex items-center">
                  <Calendar className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                  <input
                    type="date"
                    value={historyToDate}
                    onChange={(e) => setHistoryToDate(e.target.value)}
                    aria-label="Đến ngày"
                    title="Đến ngày"
                    className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-700 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition-all"
                  />
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-3.5 sm:p-4 bg-slate-50/60 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {activeTab === 'inventory' ? (
              <div className="flex flex-wrap items-center gap-2">
                {STOCK_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStockFilter(f.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      stockFilter === f.id
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            ) : activeTab === 'incoming_pos' ? (
              <div className="flex flex-wrap items-center gap-2">
                {INCOMING_PO_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setIncomingPOFilter(f.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      incomingPOFilter === f.id
                        ? 'bg-cyan-600 text-white border-cyan-600 shadow-xs'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            ) : activeTab === 'import_receipts' ? (
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <AlertCircle className="w-4 h-4 text-indigo-500 shrink-0" />
                <span>
                  Mọi phiếu nhập kho đều được lập từ đơn đặt hàng <strong>PO</strong> và chỉ cộng{' '}
                  <strong>TonKho</strong> (đúng số lượng đạt chuẩn) sau khi Admin đối chiếu và phê duyệt.
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" />
                <span>
                  Phiếu báo lệch gắn với đúng <strong>Biến thể SKU (Màu sắc &amp; Dung lượng)</strong>{' '}
                  — chỉ cập nhật tồn kho sau khi Admin phê duyệt.
                </span>
              </div>
            )}

            <div className="relative w-full lg:w-96">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={
                  activeTab === 'inventory'
                    ? 'Tìm tên SP, mã SKU, màu sắc, dung lượng, NSX...'
                    : activeTab === 'incoming_pos'
                    ? 'Tìm mã PO, nhà cung cấp, số hóa đơn NCC, SKU...'
                    : 'Tìm mã phiếu, mã PO, tên sản phẩm, màu sắc...'
                }
                className="w-full pl-9 pr-9 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all"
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
        )}
      </div>

      {/* ── Tab Content Area ── */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="flex items-center gap-4 animate-pulse">
              <div className="w-12 h-12 rounded-xl bg-slate-200 shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-56 bg-slate-200 rounded" />
                <div className="h-3 w-36 bg-slate-100 rounded" />
              </div>
              <div className="h-6 w-20 bg-slate-200 rounded-lg" />
              <div className="h-8 w-28 bg-slate-100 rounded-xl" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="bg-white border border-rose-200 rounded-2xl p-10 text-center space-y-3 shadow-sm">
          <AlertCircle className="w-11 h-11 text-rose-500 mx-auto" />
          <h3 className="text-base font-bold text-slate-800">
            Không tải được dữ liệu tồn kho biến thể
          </h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto">{error}</p>
          <button
            type="button"
            onClick={() => fetchInventoryData()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Thử lại
          </button>
        </div>
      ) : activeTab === 'inventory' ? (
        /* ── Tab 1: SKU Variant Inventory Table ── */
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
          {filteredProducts.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <Boxes className="w-12 h-12 text-slate-300 mx-auto" />
              <h3 className="text-base font-bold text-slate-800">
                {searchTerm || stockFilter !== 'all'
                  ? 'Không có biến thể SKU phù hợp với bộ lọc'
                  : 'Chưa có biến thể SKU nào trong kho'}
              </h3>
              {(searchTerm || stockFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm('');
                    setStockFilter('all');
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  Đặt lại bộ lọc
                </button>
              )}
            </div>
          ) : (
            <div className="w-full overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-3.5 px-4 min-w-[320px]">
                      Biến thể Sản phẩm (Màu sắc &amp; Dung lượng)
                    </th>
                    <th className="py-3.5 px-4 hidden md:table-cell">Nhà sản xuất</th>
                    <th className="py-3.5 px-4 text-right whitespace-nowrap">Giá bán / Giá nhập</th>
                    <th className="py-3.5 px-4 text-center whitespace-nowrap">
                      Tồn kho biến thể
                    </th>
                    <th className="py-3.5 px-4 text-center whitespace-nowrap">Trạng thái</th>
                    <th className="py-3.5 px-4 text-right whitespace-nowrap">Thao tác nhanh</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {paginatedProducts.map((variant) => {
                    return (
                      <tr
                        key={variant.MaBienThe}
                        className="transition-colors hover:bg-slate-50/80"
                      >
                        <td className="py-4 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-12 h-12 rounded-xl bg-slate-50 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center p-1">
                              {variant.Anh ? (
                                <img
                                  src={formatImageUrl(variant.Anh)}
                                  alt={variant.TenSanPham}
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
                              <div
                                className={`w-full h-full items-center justify-center text-slate-300 ${
                                  variant.Anh ? 'hidden' : 'flex'
                                }`}
                              >
                                <Smartphone className="w-5 h-5" />
                              </div>
                            </div>

                            <div className="min-w-0 space-y-1.5">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="font-bold text-slate-900 leading-snug">
                                  {variant.TenSanPham}
                                </p>
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 font-mono text-[11px] font-bold text-slate-700">
                                  <Barcode className="w-3 h-3 text-slate-500" />
                                  {variant.MaSKU}
                                </span>
                              </div>

                              {/* Pills DungLuong & MauSac riêng của từng Biến thể SKU */}
                              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 font-semibold">
                                  <span
                                    className={`w-2 h-2 rounded-full shrink-0 ${getColorDotClass(
                                      variant.MauSac
                                    )}`}
                                  />
                                  <Palette className="w-3 h-3" />
                                  <span>Màu: {variant.MauSac || 'Mặc định'}</span>
                                </span>

                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200 font-semibold">
                                  <HardDrive className="w-3 h-3" />
                                  <span>Dung lượng: {variant.DungLuong || 'Tiêu chuẩn'}</span>
                                </span>

                                {variant.TenLoaiSanPham && (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-medium">
                                    {variant.TenLoaiSanPham}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-4 px-4 hidden md:table-cell">
                          {variant.TenNhaSanXuat ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                              <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              {variant.TenNhaSanXuat}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>

                        <td className="py-4 px-4 text-right whitespace-nowrap">
                          <div className="font-bold text-slate-800">
                            {formatVND(variant.GiaBan)}
                          </div>
                          {variant.GiaNhapGanNhat > 0 && (
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              Giá nhập gần nhất:{' '}
                              <span className="font-semibold text-emerald-600">
                                {formatVND(variant.GiaNhapGanNhat)}
                              </span>
                            </div>
                          )}
                        </td>

                        <td className="py-4 px-4 text-center">
                          <span
                            className={`inline-flex items-center justify-center min-w-[68px] px-3 py-1 rounded-xl font-extrabold text-sm border ${
                              variant.TonKho >= 5
                                ? 'bg-blue-50 text-blue-700 border-blue-200'
                                : variant.TonKho > 0
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}
                          >
                            {variant.TonKho.toLocaleString('vi-VN')}
                          </span>
                        </td>

                        <td className="py-4 px-4 text-center whitespace-nowrap">
                          {getStockBadge(variant.TonKho, variant.TrangThai)}
                        </td>

                        <td className="py-4 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => openAdjustModal(variant)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 text-xs font-semibold transition-colors cursor-pointer"
                              title={`Báo lệch kho cho ${formatVariantDropdownLabel(variant)}`}
                            >
                              <AlertTriangle className="w-3.5 h-3.5" />
                              <span>Báo lệch</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {filteredProducts.length > 0 && (
            <Pagination
              currentPage={currentPage}
              totalPages={totalProductPages}
              totalItems={filteredProducts.length}
              itemsPerPage={ITEMS_PER_PAGE}
              onPageChange={setCurrentPage}
              className="border-t border-slate-200"
            />
          )}
        </div>
      ) : activeTab === 'incoming_pos' ? (
        /* ── Tab 2: Đơn hàng chờ về từ Nhà cung cấp (NCCDaXacNhan, NCCDangGiao, NCCDaGiaoKho, DaNhapKho) ── */
        <div className="space-y-4">
          {filteredIncomingPOs.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-3 shadow-sm">
              <div className="w-14 h-14 rounded-2xl bg-cyan-50 text-cyan-500 border border-cyan-100 flex items-center justify-center mx-auto">
                <Truck className="w-7 h-7" />
              </div>
              <h3 className="text-base font-bold text-slate-800">
                {searchTerm || incomingPOFilter !== 'all'
                  ? 'Không tìm thấy đơn hàng NCC phù hợp'
                  : 'Chưa có đơn hàng nào từ Nhà cung cấp'}
              </h3>
              <p className="text-sm text-slate-500 max-w-lg mx-auto">
                Các đơn đặt hàng PO đang được Nhà cung cấp chuẩn bị, đang vận chuyển hoặc đã giao tới
                kho SmartZone sẽ xuất hiện tại đây để Kho nắm lịch hàng về, kiểm đếm và lập phiếu nhập
                kho theo quy trình khép kín.
              </p>
              {(searchTerm || incomingPOFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchTerm('');
                    setIncomingPOFilter('all');
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  Đặt lại bộ lọc
                </button>
              )}
            </div>
          ) : (
            <>
              {paginatedIncomingPOs.map((po) => {
                const items = Array.isArray(po.ChiTiet) ? po.ChiTiet : [];
                const linkedReceipt = po.PhieuNhapLienKet || null;
                const isRejectedReceipt = linkedReceipt?.TrangThai === 'TuChoi';
                const isUpcoming =
                  po.TrangThai === 'NCCDaXacNhan' || po.TrangThai === 'NCCDangGiao';
                const isDelivered = po.TrangThai === 'NCCDaGiaoKho';
                const isImported = po.TrangThai === 'DaNhapKho';
                const canInspect =
                  isDelivered && !po.HasPendingReceipt && !po.HasApprovedReceipt;
                const invoiceUrl = po.AnhHoaDonNCC ? formatImageUrl(po.AnhHoaDonNCC) : '';
                const isInvoicePdf = isPdfDocumentUrl(invoiceUrl);

                return (
                  <div
                    key={po.MaDonDatHang}
                    className={`bg-white border rounded-2xl shadow-sm overflow-hidden transition-all ${
                      canInspect
                        ? 'border-cyan-200 hover:border-cyan-300'
                        : isUpcoming
                        ? 'border-indigo-200/80 hover:border-indigo-300/80'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    {/* PO Card Header */}
                    <div
                      className={`px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                        isUpcoming
                          ? 'bg-gradient-to-r from-indigo-50/50 via-white to-blue-50/40'
                          : isImported
                          ? 'bg-gradient-to-r from-emerald-50/40 via-white to-slate-50/40'
                          : 'bg-gradient-to-r from-slate-50 via-white to-cyan-50/40'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cyan-50 border border-cyan-200 font-mono text-xs font-extrabold text-cyan-800">
                            <Package className="w-3.5 h-3.5 text-cyan-600" />
                            {po.MaPO}
                          </span>
                          {getPOStatusBadge(po.TrangThai)}
                          {po.HasPendingReceipt && linkedReceipt && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                              <Clock className="w-3.5 h-3.5 text-amber-600 animate-pulse" />
                              Đã lập {linkedReceipt.MaPhieuNhapCode} — Chờ Admin duyệt
                            </span>
                          )}
                          <span className="text-xs text-slate-400">
                            Ngày tạo PO: {formatDateTime(po.NgayTao)}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                          <span className="inline-flex items-center gap-1.5 font-bold text-slate-900 text-sm">
                            <Building2 className="w-4 h-4 text-cyan-600 shrink-0" />
                            {po.TenNhaCungCap}
                          </span>
                          {po.SoDienThoaiNCC && (
                            <span className="inline-flex items-center gap-1 text-slate-500">
                              <Phone className="w-3.5 h-3.5 text-slate-400" />
                              {po.SoDienThoaiNCC}
                            </span>
                          )}
                          {po.EmailNCC && (
                            <span className="inline-flex items-center gap-1 text-slate-500">
                              <Mail className="w-3.5 h-3.5 text-slate-400" />
                              {po.EmailNCC}
                            </span>
                          )}
                          <span className="text-slate-500">
                            Admin tạo: <strong className="text-slate-700">{po.TenAdminTao}</strong>
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {invoiceUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setInvoiceLightbox({
                                url: invoiceUrl,
                                isPdf: isInvoicePdf,
                                title: `Hóa đơn / Chứng từ NCC — ${po.MaPO}`,
                                subtitle: `${po.TenNhaCungCap} · Số HĐ: ${po.SoHoaDonNCC || 'N/A'}`,
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-cyan-50 text-cyan-700 border border-cyan-200 text-xs font-bold transition-all shadow-2xs cursor-pointer"
                          >
                            {isInvoicePdf ? (
                              <FileText className="w-3.5 h-3.5 text-rose-600" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {isInvoicePdf ? 'Xem chứng từ PDF NCC' : 'Xem ảnh hóa đơn NCC'}
                            </span>
                          </button>
                        )}

                        {isUpcoming ? (
                          <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 text-slate-600 border border-slate-200 text-xs font-semibold">
                            <Clock className="w-3.5 h-3.5 text-indigo-500" />
                            <span>
                              {po.TrangThai === 'NCCDangGiao'
                                ? 'Đang vận chuyển — Chờ tới kho để kiểm đếm'
                                : 'Đang chuẩn bị — Chưa bật kiểm đếm'}
                            </span>
                          </span>
                        ) : isImported ? (
                          linkedReceipt ? (
                            <button
                              type="button"
                              onClick={() => navigate('/warehouse/import-receipts')}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold transition-all cursor-pointer"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              <span>Đã nhập ({linkedReceipt.MaPhieuNhapCode})</span>
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold">
                              <CheckCircle2 className="w-4 h-4" />
                              <span>Đã hoàn tất nhập kho</span>
                            </span>
                          )
                        ) : po.HasPendingReceipt ? (
                          <button
                            type="button"
                            onClick={() => navigate('/warehouse/import-receipts')}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold transition-all cursor-pointer"
                          >
                            <PackagePlus className="w-4 h-4" />
                            <span>Theo dõi phiếu {linkedReceipt?.MaPhieuNhapCode}</span>
                          </button>
                        ) : canInspect ? (
                          <button
                            type="button"
                            onClick={() => openInspectModal(po)}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white text-xs sm:text-sm font-bold shadow-md shadow-cyan-600/20 active:scale-[0.99] transition-all cursor-pointer"
                          >
                            <ClipboardCheck className="w-4 h-4" />
                            <span>Kiểm đếm &amp; Lập phiếu nhập</span>
                          </button>
                        ) : null}
                      </div>
                    </div>

                    {/* Thông báo xem trước cho đơn đang chuẩn bị / đang vận chuyển */}
                    {isUpcoming && (
                      <div className="px-5 py-2.5 bg-indigo-50/70 border-b border-indigo-200/80 flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-800">
                        <div className="flex items-center gap-2 font-medium">
                          <Truck className="w-4 h-4 text-indigo-600 shrink-0" />
                          <span>
                            {po.TrangThai === 'NCCDangGiao'
                              ? 'Nhà cung cấp đang vận chuyển lô hàng tới kho SmartZone. Bạn có thể xem trước danh sách hàng sắp về; nút Kiểm đếm & Lập phiếu nhập sẽ tự mở khi NCC xác nhận đã giao tới kho.'
                              : 'Nhà cung cấp đã xác nhận đơn hàng và đang chuẩn bị xuất kho. Bạn có thể xem trước danh sách hàng sắp về để chủ động sắp xếp vị trí lưu kho.'}
                          </span>
                        </div>
                        {po.NgayXacNhan && (
                          <span className="text-[11px] text-indigo-600 font-semibold shrink-0">
                            NCC xác nhận: {formatDateTime(po.NgayXacNhan)}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Cảnh báo nếu phiếu trước bị từ chối */}
                    {isDelivered && isRejectedReceipt && !po.HasPendingReceipt && (
                      <div className="px-5 py-2.5 bg-rose-50 border-b border-rose-200 flex items-center gap-2 text-xs text-rose-700 font-medium">
                        <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                        <span>
                          Phiếu nhập kho <strong>{linkedReceipt.MaPhieuNhapCode}</strong> trước đó bị Admin từ chối. Vui lòng kiểm đếm lại và lập phiếu nhập kho mới.
                        </span>
                      </div>
                    )}

                    {/* Chứng từ giao hàng NCC + Ghi chú */}
                    <div className="px-5 py-3.5 bg-slate-50/70 border-b border-slate-200/80 flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-3 text-xs">
                        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 shadow-2xs">
                          <Receipt className="w-3.5 h-3.5 text-cyan-600" />
                          <span className="text-slate-500">Số hóa đơn / Phiếu giao NCC:</span>
                          <strong className="font-mono text-slate-900">
                            {po.SoHoaDonNCC || (isUpcoming ? 'Cập nhật khi giao kho' : 'Chưa cập nhật')}
                          </strong>
                        </div>

                        {po.NgayGiaoKho && (
                          <span className="text-slate-500">
                            Giao tới kho:{' '}
                            <strong className="text-slate-700">
                              {formatDateTime(po.NgayGiaoKho)}
                            </strong>
                          </span>
                        )}

                        {po.GhiChuNCC && (
                          <span className="text-slate-600 italic">
                            Ghi chú NCC: &ldquo;{po.GhiChuNCC}&rdquo;
                          </span>
                        )}
                        {po.GhiChuAdmin && (
                          <span className="text-slate-500">
                            Ghi chú Admin: &ldquo;{po.GhiChuAdmin}&rdquo;
                          </span>
                        )}
                      </div>

                      {invoiceUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setInvoiceLightbox({
                              url: invoiceUrl,
                              isPdf: isInvoicePdf,
                              title: `Hóa đơn / Chứng từ NCC — ${po.MaPO}`,
                              subtitle: `${po.TenNhaCungCap} · Số HĐ: ${po.SoHoaDonNCC || 'N/A'}`,
                            })
                          }
                          className="inline-flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-cyan-400 transition-all group cursor-pointer shrink-0 self-start md:self-auto"
                        >
                          {isInvoicePdf ? (
                            <div className="w-9 h-9 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
                              <FileText className="w-5 h-5" />
                            </div>
                          ) : (
                            <img
                              src={invoiceUrl}
                              alt={`Hóa đơn ${po.SoHoaDonNCC || po.MaPO}`}
                              className="w-9 h-9 rounded-lg object-cover border border-slate-200"
                            />
                          )}
                          <div className="text-left">
                            <p className="text-[11px] font-bold text-slate-800 group-hover:text-cyan-700 flex items-center gap-1">
                              {isInvoicePdf ? (
                                <FileText className="w-3 h-3 text-rose-600" />
                              ) : (
                                <ZoomIn className="w-3 h-3" />
                              )}
                              {isInvoicePdf ? 'Chứng từ PDF NCC' : 'Ảnh chứng từ NCC'}
                            </p>
                            <p className="text-[10px] text-slate-400">
                              {isInvoicePdf ? 'Bấm để xem tài liệu PDF' : 'Bấm để phóng to'}
                            </p>
                          </div>
                        </button>
                      )}
                    </div>

                    {/* Danh sách biến thể trong PO */}
                    <div className="w-full overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-50/70 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                            <th className="py-2.5 px-5 min-w-[280px]">Biến thể SKU trong đơn PO</th>
                            <th className="py-2.5 px-4 text-center whitespace-nowrap">SL đặt (PO)</th>
                            <th className="py-2.5 px-4 text-right whitespace-nowrap">Đơn giá nhập</th>
                            <th className="py-2.5 px-4 text-right whitespace-nowrap">Thành tiền PO</th>
                            <th className="py-2.5 px-5 text-center whitespace-nowrap">Tồn kho hiện tại</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                          {items.map((item) => (
                            <tr key={item.MaCT} className="hover:bg-slate-50/70">
                              <td className="py-3 px-5">
                                <div className="flex items-center gap-3">
                                  <div className="w-10 h-10 rounded-lg bg-slate-50 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center p-0.5">
                                    {item.Anh ? (
                                      <img
                                        src={formatImageUrl(item.Anh)}
                                        alt={item.TenSanPham}
                                        className="w-full h-full object-contain"
                                      />
                                    ) : (
                                      <Smartphone className="w-4 h-4 text-slate-300" />
                                    )}
                                  </div>
                                  <div className="min-w-0 space-y-1">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <p className="font-bold text-slate-900">{item.TenSanPham}</p>
                                      <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 font-mono text-[11px] font-bold text-slate-600">
                                        {item.MaSKU}
                                      </span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 font-semibold">
                                        <span
                                          className={`w-2 h-2 rounded-full ${getColorDotClass(
                                            item.MauSac
                                          )}`}
                                        />
                                        {item.MauSac || 'Mặc định'}
                                      </span>
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200 font-semibold">
                                        <HardDrive className="w-3 h-3" />
                                        {item.DungLuong || 'Tiêu chuẩn'}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-4 text-center">
                                <span className="inline-flex items-center justify-center min-w-[44px] px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 font-mono font-extrabold text-xs">
                                  {item.SoLuongDat}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right font-semibold text-slate-700 whitespace-nowrap">
                                {formatVND(item.DonGiaNhap)}
                              </td>
                              <td className="py-3 px-4 text-right font-bold text-emerald-700 whitespace-nowrap">
                                {formatVND(item.ThanhTien)}
                              </td>
                              <td className="py-3 px-5 text-center font-bold text-slate-600 whitespace-nowrap">
                                {item.TonKhoHienTai} máy
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr className="bg-slate-50/90 border-t border-slate-200 text-xs font-bold text-slate-700">
                            <td className="py-2.5 px-5">
                              Tổng cộng ({po.SoMatHang} biến thể SKU)
                            </td>
                            <td className="py-2.5 px-4 text-center text-blue-700 font-mono">
                              {po.TongSoLuongDat} máy
                            </td>
                            <td className="py-2.5 px-4" />
                            <td className="py-2.5 px-4 text-right text-emerald-700 text-sm">
                              {formatVND(po.TongGiaTri)}
                            </td>
                            <td className="py-2.5 px-5" />
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>
                );
              })}

              {filteredIncomingPOs.length > ITEMS_PER_PAGE && (
                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
                  <Pagination
                    currentPage={currentPage}
                    totalPages={totalIncomingPOPages}
                    totalItems={filteredIncomingPOs.length}
                    itemsPerPage={ITEMS_PER_PAGE}
                    onPageChange={setCurrentPage}
                  />
                </div>
              )}
            </>
          )}
        </div>
      ) : activeTab === 'import_receipts' ? (
        /* ── Tab 3: Submitted Import Receipts History ── */
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
          {filteredImportReceipts.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <PackagePlus className="w-12 h-12 text-slate-300 mx-auto" />
              <h3 className="text-base font-bold text-slate-800">
                {searchTerm
                  ? 'Không tìm thấy phiếu nhập kho phù hợp'
                  : 'Chưa có phiếu nhập kho nào'}
              </h3>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                Tất cả các phiếu nhập kho theo biến thể SKU đều hiển thị tại đây để theo dõi tiến độ phê duyệt từ Admin.
              </p>
              {!searchTerm && (
                <button
                  type="button"
                  onClick={() => navigate('/warehouse/incoming-orders')}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  <Truck className="w-3.5 h-3.5" />
                  Xem đơn hàng chờ về từ NCC
                </button>
              )}
            </div>
          ) : (
            <div className="w-full overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-3.5 px-4 w-32 text-center">Mã phiếu / PO</th>
                    <th className="py-3.5 px-4 min-w-[180px]">Nhà cung cấp / Chứng từ</th>
                    <th className="py-3.5 px-4 min-w-[340px]">Biến thể SKU nhập &amp; Kết quả kiểm đếm</th>
                    <th className="py-3.5 px-4 text-right whitespace-nowrap">Tổng tiền nhập</th>
                    <th className="py-3.5 px-4 whitespace-nowrap hidden md:table-cell">
                      Thời gian lập
                    </th>
                    <th className="py-3.5 px-4 text-center whitespace-nowrap">Trạng thái</th>
                    <th className="py-3.5 px-4 whitespace-nowrap hidden lg:table-cell">
                      Admin duyệt
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {paginatedImportReceipts.map((receipt) => {
                    const items = Array.isArray(receipt.ChiTiet) ? receipt.ChiTiet : [];

                    return (
                      <tr key={receipt.MaPhieuNhap} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-4 px-4 text-center align-top">
                          <div className="flex flex-col items-center gap-1.5">
                            <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 font-mono text-xs font-bold text-indigo-700">
                              #PN{String(receipt.MaPhieuNhap).padStart(4, '0')}
                            </span>
                            {receipt.MaPO && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-cyan-50 border border-cyan-200 font-mono text-[11px] font-bold text-cyan-800">
                                {receipt.MaPO}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-4 px-4 align-top">
                          <div className="space-y-1.5">
                            <p className="font-bold text-slate-900">
                              {receipt.TenNhaSanXuat || 'Nhà sản xuất đối tác'}
                            </p>
                            {receipt.SoHoaDonNCC && (
                              <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
                                <Receipt className="w-3 h-3 text-cyan-600 shrink-0" />
                                <span>HĐ NCC: <strong className="font-mono text-slate-800">{receipt.SoHoaDonNCC}</strong></span>
                              </div>
                            )}
                            {receipt.AnhHoaDonNCC && (() => {
                              const receiptInvoiceUrl = formatImageUrl(receipt.AnhHoaDonNCC);
                              const receiptIsPdf = isPdfDocumentUrl(receiptInvoiceUrl);
                              return (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setInvoiceLightbox({
                                      url: receiptInvoiceUrl,
                                      isPdf: receiptIsPdf,
                                      title: `Hóa đơn NCC — ${receipt.MaPO || `#PN${String(receipt.MaPhieuNhap).padStart(4, '0')}`}`,
                                      subtitle: `${receipt.TenNhaSanXuat || ''} · Số HĐ: ${receipt.SoHoaDonNCC || 'N/A'}`,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-cyan-50 hover:bg-cyan-100 text-cyan-700 border border-cyan-200 text-[11px] font-semibold transition-colors cursor-pointer"
                                >
                                  {receiptIsPdf ? (
                                    <FileText className="w-3 h-3 text-rose-600" />
                                  ) : (
                                    <Eye className="w-3 h-3" />
                                  )}
                                  {receiptIsPdf ? 'Xem PDF HĐ' : 'Xem ảnh HĐ'}
                                </button>
                              );
                            })()}
                            {receipt.GhiChu && (
                              <p className="text-xs text-slate-500 line-clamp-2 italic">
                                &ldquo;{receipt.GhiChu}&rdquo;
                              </p>
                            )}
                          </div>
                        </td>

                        <td className="py-4 px-4 align-top">
                          {items.length > 0 ? (
                            <div className="space-y-2">
                              {items.map((ct, idx) => {
                                const sellPrice = Number(ct.GiaBan ?? ct.Gia) || 0;
                                const hasQc = ct.SoLuongDat !== null && ct.SoLuongDat !== undefined;
                                return (
                                  <div
                                    key={ct.MaChiTietNhap || `${ct.MaBienThe || ct.MaSanPham}-${idx}`}
                                    className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5"
                                  >
                                    <div className="flex items-center justify-between gap-2 flex-wrap">
                                      <span className="font-bold text-slate-900">
                                        {ct.TenSanPham}
                                      </span>
                                      <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono text-xs font-bold">
                                        +{ct.SoLuongNhap} máy đạt chuẩn
                                      </span>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                      {ct.MauSac && (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 font-semibold">
                                          <Palette className="w-3 h-3" />
                                          Màu: {ct.MauSac}
                                        </span>
                                      )}
                                      {ct.DungLuong && (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200 font-semibold">
                                          <HardDrive className="w-3 h-3" />
                                          Dung lượng: {ct.DungLuong}
                                        </span>
                                      )}
                                      {ct.MaSKU && (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-slate-200 font-mono text-[11px] text-slate-600">
                                          {ct.MaSKU}
                                        </span>
                                      )}
                                    </div>

                                    {hasQc && (
                                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] pt-1">
                                        <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 font-semibold">
                                          PO đặt: {ct.SoLuongDat}
                                        </span>
                                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 font-semibold">
                                          Thực nhận: {ct.SoLuongThucNhan}
                                        </span>
                                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">
                                          Đạt: {ct.SoLuongDatYeuCau}
                                        </span>
                                        {Number(ct.SoLuongLoi) > 0 && (
                                          <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 font-bold">
                                            Lỗi: {ct.SoLuongLoi}
                                          </span>
                                        )}
                                      </div>
                                    )}

                                    <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-0.5 pt-1 border-t border-slate-200/60">
                                      <span>
                                        Giá nhập lô mới:{' '}
                                        <strong className="text-emerald-600">
                                          {formatVND(ct.DonGiaNhap)}
                                        </strong>
                                      </span>
                                      {sellPrice > 0 && (
                                        <span className="text-slate-500">
                                          Giá bán hiện tại:{' '}
                                          <strong className="text-blue-700">
                                            {formatVND(sellPrice)}
                                          </strong>
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400 italic">Không có chi tiết</span>
                          )}
                        </td>

                        <td className="py-4 px-4 text-right font-bold text-emerald-600 whitespace-nowrap align-top">
                          {formatVND(receipt.TongTienNhap)}
                        </td>

                        <td className="py-4 px-4 whitespace-nowrap text-xs text-slate-500 hidden md:table-cell align-top">
                          {formatDateTime(receipt.NgayNhap)}
                        </td>

                        <td className="py-4 px-4 text-center whitespace-nowrap align-top">
                          {getAdjustStatusBadge(receipt.TrangThai)}
                        </td>

                        <td className="py-4 px-4 whitespace-nowrap text-xs text-slate-500 hidden lg:table-cell align-top">
                          {receipt.TaiKhoanAdmin ? (
                            <div>
                              <span className="font-semibold text-slate-700">
                                {receipt.TaiKhoanAdmin}
                              </span>
                              {receipt.NgayDuyet && (
                                <p className="text-[11px] text-slate-400">
                                  {formatDateTime(receipt.NgayDuyet)}
                                </p>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400 italic">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {filteredImportReceipts.length > 0 && (
            <Pagination
              currentPage={currentPage}
              totalPages={totalReceiptPages}
              totalItems={filteredImportReceipts.length}
              itemsPerPage={ITEMS_PER_PAGE}
              onPageChange={setCurrentPage}
              className="border-t border-slate-200"
            />
          )}
        </div>
      ) : activeTab === 'adjust_requests' ? (
        /* ── Tab 4: Submitted Adjust Requests History ── */
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
          {filteredAdjustRequests.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <ClipboardCheck className="w-12 h-12 text-slate-300 mx-auto" />
              <h3 className="text-base font-bold text-slate-800">
                {searchTerm
                  ? 'Không tìm thấy phiếu báo lệch phù hợp'
                  : 'Chưa có phiếu đề nghị điều chỉnh lệch kho nào'}
              </h3>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                Khi kiểm kê phát hiện số lượng thực tế của biến thể SKU khác tồn kho hệ thống, bấm nút &quot;Báo lệch kho&quot; để lập phiếu gửi Admin phê duyệt.
              </p>
              {!searchTerm && (
                <button
                  type="button"
                  onClick={() => openAdjustModal()}
                  disabled={products.length === 0}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Lập phiếu báo lệch kho
                </button>
              )}
            </div>
          ) : (
            <div className="w-full overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-3.5 px-4 w-24 text-center">Mã phiếu</th>
                    <th className="py-3.5 px-4 min-w-[260px]">Biến thể SKU</th>
                    <th className="py-3.5 px-4 text-center whitespace-nowrap">Đếm thực tế</th>
                    <th className="py-3.5 px-4 text-center whitespace-nowrap">Chênh lệch</th>
                    <th className="py-3.5 px-4 min-w-[240px]">Lý do giải trình</th>
                    <th className="py-3.5 px-4 whitespace-nowrap hidden md:table-cell">
                      Thời gian lập
                    </th>
                    <th className="py-3.5 px-4 text-center whitespace-nowrap">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {paginatedAdjustRequests.map((req) => {
                    const diff = Number(req.SoLuongChechLech) || 0;
                    return (
                      <tr key={req.MaPhieuAdjust} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-4 px-4 text-center">
                          <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 font-mono text-xs font-bold text-slate-700">
                            #ADJ{String(req.MaPhieuAdjust).padStart(4, '0')}
                          </span>
                        </td>

                        <td className="py-4 px-4">
                          <div className="space-y-1.5">
                            <p className="font-bold text-slate-900">
                              {req.TenSanPham || 'Sản phẩm'}
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                              {req.MauSac && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 font-semibold">
                                  <Palette className="w-3 h-3" />
                                  Màu: {req.MauSac}
                                </span>
                              )}
                              {req.DungLuong && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200 font-semibold">
                                  <HardDrive className="w-3 h-3" />
                                  Dung lượng: {req.DungLuong}
                                </span>
                              )}
                              {req.MaSKU && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 font-mono text-[11px] text-slate-600">
                                  {req.MaSKU}
                                </span>
                              )}
                            </div>
                            {req.TonKhoHeThong !== undefined && (
                              <p className="text-xs text-slate-500">
                                Tồn HT của biến thể: <strong className="text-slate-700">{req.TonKhoHeThong}</strong> máy
                              </p>
                            )}
                          </div>
                        </td>

                        <td className="py-4 px-4 text-center font-extrabold text-slate-800">
                          {Number(req.SoLuongThucTe).toLocaleString('vi-VN')}
                        </td>

                        <td className="py-4 px-4 text-center">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-mono text-xs font-bold border ${
                              diff < 0
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : diff > 0
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}
                          >
                            {diff < 0 ? (
                              <TrendingDown className="w-3.5 h-3.5" />
                            ) : diff > 0 ? (
                              <TrendingUp className="w-3.5 h-3.5" />
                            ) : (
                              <Minus className="w-3.5 h-3.5" />
                            )}
                            {diff > 0 ? `+${diff}` : diff}
                          </span>
                        </td>

                        <td className="py-4 px-4 text-xs text-slate-700 leading-relaxed max-w-xs">
                          {req.LyDoGiaiTrinh}
                        </td>

                        <td className="py-4 px-4 text-xs text-slate-500 whitespace-nowrap hidden md:table-cell">
                          <div>{formatDateTime(req.NgayTao)}</div>
                          {req.NguoiTaoKho && (
                            <div className="text-[11px] text-slate-400">
                              bởi {req.NguoiTaoKho}
                            </div>
                          )}
                        </td>

                        <td className="py-4 px-4 text-center whitespace-nowrap">
                          {getAdjustStatusBadge(req.TrangThai)}
                          {req.TrangThai === 'TuChoi' && req.LyDoTuChoi && (
                            <div
                              className="text-[11px] text-rose-600 mt-1 max-w-[160px] truncate mx-auto font-medium"
                              title={`Lý do từ chối: ${req.LyDoTuChoi}`}
                            >
                              Lý do: {req.LyDoTuChoi}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {filteredAdjustRequests.length > 0 && (
            <Pagination
              currentPage={currentPage}
              totalPages={totalAdjustPages}
              totalItems={filteredAdjustRequests.length}
              itemsPerPage={ITEMS_PER_PAGE}
              onPageChange={setCurrentPage}
              className="border-t border-slate-200"
            />
          )}
        </div>
      ) : (
        /* ── Tab 5: Lịch sử nhập – xuất kho (GET /api/v1/warehouse/inventory/history) ── */
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
          {historyLoading ? (
            <div className="p-6 space-y-4">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="flex items-center gap-4 animate-pulse">
                  <div className="w-10 h-10 rounded-xl bg-slate-200 shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-56 bg-slate-200 rounded" />
                    <div className="h-3 w-40 bg-slate-100 rounded" />
                  </div>
                  <div className="h-6 w-24 bg-slate-200 rounded-lg" />
                  <div className="h-6 w-16 bg-slate-100 rounded-lg" />
                </div>
              ))}
            </div>
          ) : historyError ? (
            <div className="p-10 text-center space-y-3">
              <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
              <h3 className="text-base font-bold text-slate-800">
                Không tải được lịch sử nhập – xuất kho
              </h3>
              <p className="text-sm text-slate-500 max-w-md mx-auto">{historyError}</p>
              <button
                type="button"
                onClick={() => fetchInventoryHistory()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Thử lại
              </button>
            </div>
          ) : historyLogs.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-500 border border-emerald-100 flex items-center justify-center mx-auto">
                <History className="w-7 h-7" />
              </div>
              <h3 className="text-base font-bold text-slate-800">
                {historySearch || historyType !== 'ALL' || historyFromDate || historyToDate
                  ? 'Không có giao dịch kho phù hợp với bộ lọc'
                  : 'Chưa có dữ liệu lịch sử nhập – xuất kho'}
              </h3>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                Mọi biến động nhập kho từ PO, xuất bán đơn hàng, hoàn tồn hủy đơn và điều chỉnh tồn
                kho theo từng biến thể SKU sẽ được ghi nhận đầy đủ tại đây.
              </p>
              {(historySearch || historyType !== 'ALL' || historyFromDate || historyToDate) && (
                <button
                  type="button"
                  onClick={() => {
                    setHistorySearch('');
                    setHistoryType('ALL');
                    setHistoryFromDate('');
                    setHistoryToDate('');
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  Đặt lại bộ lọc
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="w-full overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                      <th className="py-3.5 px-4 whitespace-nowrap">Thời gian</th>
                      <th className="py-3.5 px-4 min-w-[260px]">Biến thể SKU</th>
                      <th className="py-3.5 px-4 text-center whitespace-nowrap">Loại giao dịch</th>
                      <th className="py-3.5 px-4 text-center whitespace-nowrap">Biến động SL</th>
                      <th className="py-3.5 px-4 text-center whitespace-nowrap">Tồn sau GD</th>
                      <th className="py-3.5 px-4 min-w-[220px]">Tham chiếu / Ghi chú</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {paginatedHistoryLogs.map((log) => {
                      const delta = Number(log.SoLuongThayDoi) || 0;
                      return (
                        <tr
                          key={log.MaLichSuTon}
                          className="hover:bg-slate-50/80 transition-colors"
                        >
                          <td className="py-3.5 px-4 whitespace-nowrap text-xs text-slate-600">
                            <div className="font-semibold text-slate-800">
                              {formatDateTime(log.NgayThucHien)}
                            </div>
                            <div className="text-[11px] text-slate-400 font-mono">
                              #LS{String(log.MaLichSuTon).padStart(5, '0')}
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-lg bg-slate-50 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center p-0.5">
                                {log.Anh ? (
                                  <img
                                    src={formatImageUrl(log.Anh)}
                                    alt={log.TenSanPham}
                                    className="w-full h-full object-contain"
                                  />
                                ) : (
                                  <Smartphone className="w-4 h-4 text-slate-300" />
                                )}
                              </div>
                              <div className="min-w-0 space-y-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <p className="font-bold text-slate-900 leading-snug">
                                    {log.TenSanPham}
                                  </p>
                                  {log.MaSKU && (
                                    <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 font-mono text-[11px] font-bold text-slate-600">
                                      {log.MaSKU}
                                    </span>
                                  )}
                                </div>
                                {(log.MauSac || log.DungLuong) && (
                                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                    {log.MauSac && (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 font-semibold">
                                        <span
                                          className={`w-2 h-2 rounded-full ${getColorDotClass(
                                            log.MauSac
                                          )}`}
                                        />
                                        {log.MauSac}
                                      </span>
                                    )}
                                    {log.DungLuong && (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200 font-semibold">
                                        <HardDrive className="w-3 h-3" />
                                        {log.DungLuong}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            {getHistoryTypeBadge(log.LoaiBienDong)}
                          </td>

                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-mono text-xs font-extrabold border ${
                                delta > 0
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : delta < 0
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : 'bg-slate-100 text-slate-600 border-slate-200'
                              }`}
                            >
                              {delta > 0 ? (
                                <TrendingUp className="w-3.5 h-3.5" />
                              ) : delta < 0 ? (
                                <TrendingDown className="w-3.5 h-3.5" />
                              ) : (
                                <Minus className="w-3.5 h-3.5" />
                              )}
                              {delta > 0 ? `+${delta}` : delta}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <span className="inline-flex items-center justify-center min-w-[52px] px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 border border-slate-200 font-mono text-xs font-extrabold">
                              {Number(log.TonThucTeSauDoi).toLocaleString('vi-VN')}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 text-xs text-slate-600 leading-relaxed max-w-sm">
                            {log.MaThamChieu && (
                              <div className="mb-1">
                                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 font-mono text-[11px] font-bold text-slate-700">
                                  Mã tham chiếu: #{log.MaThamChieu}
                                </span>
                              </div>
                            )}
                            <p className="text-slate-700">{log.GhiChu || '—'}</p>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <Pagination
                currentPage={historyPage}
                totalPages={totalHistoryPages}
                totalItems={historyLogs.length}
                itemsPerPage={HISTORY_ITEMS_PER_PAGE}
                onPageChange={setHistoryPage}
                className="border-t border-slate-200"
              />
            </>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════════════ */}
      {/* ── MODAL: BÁO LỆCH KHO (POST /api/v1/warehouse/inventory/adjust-request) ── */}
      {/* ══════════════════════════════════════════════════════════════════════════════ */}
      {isAdjustModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs"
          onClick={() => !isSubmittingAdjust && setIsAdjustModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="adjust-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden"
          >
            {/* Modal Header */}
            <div className="px-6 py-4 bg-amber-50/70 border-b border-amber-200/80 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shadow-sm shadow-amber-500/20 shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 id="adjust-modal-title" className="text-base font-bold text-slate-900">
                    Báo lệch kho theo Biến thể SKU
                  </h3>
                  <p className="text-xs text-slate-600">
                    Chọn đúng biến thể <strong>Dung lượng - Màu sắc</strong> để ghi nhận số đếm thực tế
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => !isSubmittingAdjust && setIsAdjustModalOpen(false)}
                disabled={isSubmittingAdjust}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-amber-100/70 transition-colors cursor-pointer disabled:opacity-50"
                aria-label="Đóng modal báo lệch kho"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSubmitAdjust} className="p-6 space-y-4">
              {adjustError && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                  <span>{adjustError}</span>
                </div>
              )}

              {/* 1. Chọn Biến thể SKU: TenSanPham (DungLuong - MauSac) */}
              <div>
                <label
                  htmlFor="adjust-product"
                  className="block text-xs font-bold text-slate-700 mb-1.5"
                >
                  Biến thể SKU kiểm kê <span className="text-rose-500">*</span>
                </label>
                <select
                  id="adjust-product"
                  value={adjustForm.maBienThe}
                  onChange={(e) => handleAdjustVariantChange(e.target.value)}
                  disabled={isSubmittingAdjust}
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 transition-all"
                >
                  <option value="">-- Chọn Biến thể: Tên sản phẩm (Dung lượng - Màu sắc) --</option>
                  {products.map((v) => (
                    <option key={v.MaBienThe} value={v.MaBienThe}>
                      {formatVariantDropdownLabel(v)}
                    </option>
                  ))}
                </select>

                {selectedAdjustVariant && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200 font-semibold">
                      <HardDrive className="w-3 h-3" />
                      {selectedAdjustVariant.DungLuong}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 font-semibold">
                      <Palette className="w-3 h-3" />
                      {selectedAdjustVariant.MauSac}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 font-mono text-[11px] font-bold text-slate-700">
                      SKU: {selectedAdjustVariant.MaSKU}
                    </span>
                  </div>
                )}
              </div>

              {/* 2. Số lượng đếm thực tế & Chênh lệch tự động */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Tồn kho biến thể trên hệ thống
                  </label>
                  <div className="px-3.5 py-2.5 bg-slate-100 border border-slate-200 rounded-xl text-sm font-extrabold text-slate-700">
                    {selectedAdjustVariant ? `${systemTonKho} máy` : '—'}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="adjust-actual-qty"
                    className="block text-xs font-bold text-slate-700 mb-1.5"
                  >
                    Số lượng đếm thực tế <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="adjust-actual-qty"
                    type="number"
                    min="0"
                    step="1"
                    value={adjustForm.soLuongThucTe}
                    onChange={(e) => {
                      setAdjustForm((prev) => ({ ...prev, soLuongThucTe: e.target.value }));
                      if (adjustError) setAdjustError(null);
                    }}
                    disabled={isSubmittingAdjust}
                    placeholder="Nhập số đếm thực tế..."
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-900 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 transition-all"
                  />
                </div>
              </div>

              {/* Live Discrepancy Summary */}
              {selectedAdjustVariant && discrepancyQty !== null && (
                <div
                  className={`p-3.5 rounded-xl border flex items-center justify-between text-xs ${
                    discrepancyQty < 0
                      ? 'bg-rose-50 border-rose-200 text-rose-800'
                      : discrepancyQty > 0
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-amber-50 border-amber-200 text-amber-800'
                  }`}
                >
                  <span className="font-semibold">
                    Chênh lệch dự kiến (Thực tế − Hệ thống):
                  </span>
                  <span className="font-mono text-sm font-extrabold">
                    {discrepancyQty > 0
                      ? `+${discrepancyQty} máy (Thừa)`
                      : discrepancyQty < 0
                      ? `-${Math.abs(discrepancyQty)} máy (Thiếu)`
                      : '0 máy (Khớp kho)'}
                  </span>
                </div>
              )}

              {/* 3. Lý do giải trình */}
              <div>
                <label
                  htmlFor="adjust-reason"
                  className="block text-xs font-bold text-slate-700 mb-1.5"
                >
                  Lý do giải trình <span className="text-rose-500">*</span>
                </label>
                <textarea
                  id="adjust-reason"
                  rows={3}
                  value={adjustForm.lyDoGiaiTrinh}
                  onChange={(e) => {
                    setAdjustForm((prev) => ({ ...prev, lyDoGiaiTrinh: e.target.value }));
                    if (adjustError) setAdjustError(null);
                  }}
                  disabled={isSubmittingAdjust}
                  placeholder="Mô tả chi tiết nguyên nhân lệch kho của biến thể SKU này..."
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 transition-all resize-none"
                />

                {/* Quick Reason Chips */}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {QUICK_ADJUST_REASONS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() =>
                        setAdjustForm((prev) => ({ ...prev, lyDoGiaiTrinh: preset }))
                      }
                      className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-amber-50 hover:text-amber-800 border border-slate-200 hover:border-amber-200 text-[11px] text-slate-600 font-medium transition-colors cursor-pointer"
                    >
                      + {preset}
                    </button>
                  ))}
                </div>
              </div>

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAdjustModalOpen(false)}
                  disabled={isSubmittingAdjust}
                  className="px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingAdjust}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shadow-sm shadow-amber-500/20 transition-all disabled:opacity-60 cursor-pointer"
                >
                  {isSubmittingAdjust ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Đang gửi phiếu...</span>
                    </>
                  ) : (
                    <>
                      <ClipboardCheck className="w-4 h-4" />
                      <span>Gửi phiếu báo lệch kho</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════════════ */}
      {/* ── MODAL 3: KIỂM ĐẾM & LẬP PHIẾU NHẬP KHO TỪ ĐƠN ĐẶT HÀNG NCC (PO) ── */}
      {/* ══════════════════════════════════════════════════════════════════════════════ */}
      {inspectingPO &&
        createPortal(
          <div
            className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => !isSubmittingInspect && setInspectingPO(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="inspect-po-modal-title"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-4xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
            >
              {/* Header */}
              <div className="px-6 py-4 bg-gradient-to-r from-cyan-50 via-white to-blue-50 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-600 to-blue-600 text-white flex items-center justify-center shadow-sm shadow-cyan-600/20 shrink-0">
                    <ClipboardCheck className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3
                        id="inspect-po-modal-title"
                        className="text-base font-extrabold text-slate-900"
                      >
                        Kiểm đếm &amp; Lập phiếu nhập kho — {inspectingPO.MaPO}
                      </h3>
                      {inspectingPO.SoHoaDonNCC && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-cyan-200 font-mono text-[11px] font-bold text-cyan-800">
                          <Receipt className="w-3 h-3 text-cyan-600" />
                          HĐ: {inspectingPO.SoHoaDonNCC}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      NCC: <strong className="text-slate-700">{inspectingPO.TenNhaCungCap}</strong> ·
                      Nhập số lượng thực nhận, tách rõ <strong>SL đạt yêu cầu</strong> &amp;{' '}
                      <strong>SL lỗi</strong> (hàng lỗi sẽ không cộng vào tồn kho)
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {inspectingPO.AnhHoaDonNCC && (() => {
                    const modalInvoiceUrl = formatImageUrl(inspectingPO.AnhHoaDonNCC);
                    const modalInvoiceIsPdf = isPdfDocumentUrl(modalInvoiceUrl);
                    return (
                      <button
                        type="button"
                        onClick={() =>
                          setInvoiceLightbox({
                            url: modalInvoiceUrl,
                            isPdf: modalInvoiceIsPdf,
                            title: `Hóa đơn / Chứng từ NCC — ${inspectingPO.MaPO}`,
                            subtitle: `${inspectingPO.TenNhaCungCap} · Số HĐ: ${inspectingPO.SoHoaDonNCC || 'N/A'}`,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-cyan-50 text-cyan-700 border border-cyan-200 text-xs font-bold transition-colors cursor-pointer"
                      >
                        {modalInvoiceIsPdf ? (
                          <FileText className="w-3.5 h-3.5 text-rose-600" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                        <span className="hidden sm:inline">
                          {modalInvoiceIsPdf ? 'Xem PDF chứng từ NCC' : 'Xem hóa đơn NCC'}
                        </span>
                      </button>
                    );
                  })()}

                  <button
                    type="button"
                    onClick={() => !isSubmittingInspect && setInspectingPO(null)}
                    disabled={isSubmittingInspect}
                    className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer disabled:opacity-50"
                    aria-label="Đóng modal kiểm đếm"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Scrollable Form Body */}
              <form
                onSubmit={handleSubmitInspect}
                className="flex-1 overflow-y-auto p-6 space-y-5"
              >
                {inspectError && (
                  <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                    <span>{inspectError}</span>
                  </div>
                )}

                {/* Hướng dẫn quy tắc kiểm đếm */}
                <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200/80 text-xs text-blue-800 flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <span>
                    Quy tắc kiểm đếm: <strong>SL Đạt yêu cầu + SL Lỗi = SL Thực nhận</strong>. Khi bạn
                    nhập <strong>SL Đạt yêu cầu</strong> hoặc <strong>SL Lỗi</strong>, ô còn lại sẽ tự
                    động tính khớp với <strong>SL Thực nhận</strong>. Admin sẽ đối chiếu biên bản này với
                    PO &amp; Chứng từ NCC và <strong>chỉ cộng SL Đạt yêu cầu vào tồn kho</strong>. Nếu
                    toàn bộ lô hàng lỗi 100% (SL Đạt = 0), bạn vẫn có thể gửi biên bản để ghi nhận trả
                    hàng toàn bộ cho NCC.
                  </span>
                </div>

                {/* Cảnh báo trả hàng toàn bộ nếu lỗi 100% */}
                {inspectSummary.tongThucNhan > 0 && inspectSummary.tongDatYeuCau === 0 && (
                  <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>
                      <strong>Lô hàng lỗi 100% (0 sản phẩm đạt yêu cầu):</strong> Khi gửi biên bản,
                      hệ thống sẽ lưu kết quả kiểm đếm, chuyển đơn <strong>{inspectingPO.MaPO}</strong>{' '}
                      sang trạng thái <strong>Từ chối (Trả hàng toàn bộ)</strong>, thông báo tới Admin
                      &amp; NCC và <strong>không tạo phiếu nhập kho</strong>.
                    </span>
                  </div>
                )}

                {/* Bảng kiểm đếm từng biến thể SKU */}
                <div className="border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="w-full overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                          <th className="py-3 px-4 min-w-[230px]">Biến thể SKU</th>
                          <th className="py-3 px-3 text-center whitespace-nowrap">SL đặt (PO)</th>
                          <th className="py-3 px-3 text-center whitespace-nowrap">
                            SL thực nhận <span className="text-rose-500">*</span>
                          </th>
                          <th className="py-3 px-3 text-center whitespace-nowrap">
                            SL đạt yêu cầu <span className="text-rose-500">*</span>
                          </th>
                          <th className="py-3 px-3 text-center whitespace-nowrap">
                            SL lỗi / không đạt
                          </th>
                          <th className="py-3 px-4 text-right whitespace-nowrap">Thành tiền đạt</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                        {inspectItems.map((row, idx) => {
                          const thucNhan = Number(row.SoLuongThucNhan) || 0;
                          const datYC = Number(row.SoLuongDatYeuCau) || 0;
                          const loi = Number(row.SoLuongLoi) || 0;
                          const diffFromPO = thucNhan - row.SoLuongDat;

                          return (
                            <tr key={row.MaCT || row.MaBienThe} className="hover:bg-slate-50/50">
                              <td className="py-3.5 px-4 align-top">
                                <div className="flex items-start gap-2.5">
                                  <div className="w-10 h-10 rounded-lg bg-slate-50 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center p-0.5">
                                    {row.Anh ? (
                                      <img
                                        src={formatImageUrl(row.Anh)}
                                        alt={row.TenSanPham}
                                        className="w-full h-full object-contain"
                                      />
                                    ) : (
                                      <Smartphone className="w-4 h-4 text-slate-300" />
                                    )}
                                  </div>
                                  <div className="min-w-0 space-y-1">
                                    <p className="font-bold text-slate-900 leading-snug">
                                      {row.TenSanPham}
                                    </p>
                                    <div className="flex flex-wrap items-center gap-1 text-[11px]">
                                      <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono font-semibold text-slate-600">
                                        {row.MaSKU}
                                      </span>
                                      <span className="px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 font-semibold">
                                        {row.MauSac}
                                      </span>
                                      <span className="px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200 font-semibold">
                                        {row.DungLuong}
                                      </span>
                                    </div>
                                    <p className="text-[11px] text-slate-500">
                                      Đơn giá nhập:{' '}
                                      <strong className="text-slate-700">
                                        {formatVND(row.DonGiaNhap)}
                                      </strong>
                                    </p>
                                  </div>
                                </div>
                              </td>

                              <td className="py-3.5 px-3 text-center align-top pt-5">
                                <span className="inline-flex items-center justify-center min-w-[40px] px-2.5 py-1.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 font-mono font-extrabold text-xs">
                                  {row.SoLuongDat}
                                </span>
                              </td>

                              <td className="py-3.5 px-3 text-center align-top">
                                <input
                                  type="number"
                                  min="0"
                                  step="1"
                                  value={row.SoLuongThucNhan}
                                  onChange={(e) =>
                                    handleInspectFieldChange(
                                      idx,
                                      'SoLuongThucNhan',
                                      e.target.value
                                    )
                                  }
                                  disabled={isSubmittingInspect}
                                  aria-label={`SL thực nhận ${row.TenSanPham}`}
                                  className="w-24 mx-auto text-center px-2.5 py-2 bg-white border border-slate-300 rounded-xl text-sm font-bold text-slate-900 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                                />
                                {diffFromPO !== 0 && (
                                  <p
                                    className={`text-[10px] font-semibold mt-1 ${
                                      diffFromPO < 0 ? 'text-amber-600' : 'text-blue-600'
                                    }`}
                                  >
                                    {diffFromPO < 0
                                      ? `Thiếu ${Math.abs(diffFromPO)} so với PO`
                                      : `Thừa +${diffFromPO} so với PO`}
                                  </p>
                                )}
                              </td>

                              <td className="py-3.5 px-3 text-center align-top">
                                <input
                                  type="number"
                                  min="0"
                                  max={thucNhan}
                                  step="1"
                                  value={row.SoLuongDatYeuCau}
                                  onChange={(e) =>
                                    handleInspectFieldChange(
                                      idx,
                                      'SoLuongDatYeuCau',
                                      e.target.value
                                    )
                                  }
                                  disabled={isSubmittingInspect}
                                  aria-label={`SL đạt yêu cầu ${row.TenSanPham}`}
                                  className="w-24 mx-auto text-center px-2.5 py-2 bg-emerald-50/50 border border-emerald-300 rounded-xl text-sm font-extrabold text-emerald-700 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                                />
                                <p className="text-[10px] text-emerald-600 font-medium mt-1">
                                  Sẽ cộng +{datYC} tồn kho
                                </p>
                              </td>

                              <td className="py-3.5 px-3 text-center align-top">
                                <input
                                  type="number"
                                  min="0"
                                  max={thucNhan}
                                  step="1"
                                  value={row.SoLuongLoi}
                                  onChange={(e) =>
                                    handleInspectFieldChange(idx, 'SoLuongLoi', e.target.value)
                                  }
                                  disabled={isSubmittingInspect}
                                  aria-label={`SL lỗi ${row.TenSanPham}`}
                                  className={`w-24 mx-auto text-center px-2.5 py-2 border rounded-xl text-sm font-extrabold focus:outline-none ${
                                    loi > 0
                                      ? 'bg-rose-50 border-rose-300 text-rose-700 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20'
                                      : 'bg-slate-50 border-slate-200 text-slate-600 focus:border-rose-400 focus:ring-2 focus:ring-rose-500/15'
                                  }`}
                                />
                                {loi > 0 && (
                                  <p className="text-[10px] text-rose-600 font-semibold mt-1">
                                    Không cộng tồn kho
                                  </p>
                                )}
                              </td>

                              <td className="py-3.5 px-4 text-right align-top pt-5 whitespace-nowrap">
                                <span className="font-extrabold text-emerald-700">
                                  {formatVND(datYC * row.DonGiaNhap)}
                                </span>
                                {loi > 0 && (
                                  <p className="text-[10px] text-slate-400 line-through">
                                    PO: {formatVND(row.SoLuongDat * row.DonGiaNhap)}
                                  </p>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Ghi chú biên bản kiểm đếm */}
                <div>
                  <label
                    htmlFor="inspect-po-note"
                    className="block text-xs font-bold text-slate-700 mb-1.5"
                  >
                    Ghi chú biên bản kiểm đếm{' '}
                    <span className="text-slate-400 font-normal">
                      (Tùy chọn — ghi rõ tình trạng trầy xước/móp hộp nếu có máy lỗi)
                    </span>
                  </label>
                  <textarea
                    id="inspect-po-note"
                    rows={2}
                    value={inspectNote}
                    onChange={(e) => setInspectNote(e.target.value)}
                    disabled={isSubmittingInspect}
                    placeholder="Ví dụ: Đã đối chiếu hóa đơn NCC, phát hiện 2 máy trầy viền tách riêng không nhập kho..."
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20 resize-none"
                  />
                </div>

                {/* Khung tổng kết 4 chỉ số kiểm đếm */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                    <div className="p-2.5 rounded-xl bg-white border border-blue-200">
                      <p className="text-[11px] font-semibold text-slate-500">Tổng SL đặt (PO)</p>
                      <p className="text-lg font-extrabold text-blue-700 mt-0.5">
                        {inspectSummary.tongDat}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                      <p className="text-[11px] font-semibold text-slate-500">Tổng thực nhận</p>
                      <p className="text-lg font-extrabold text-slate-800 mt-0.5">
                        {inspectSummary.tongThucNhan}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                      <p className="text-[11px] font-semibold text-emerald-700">
                        SL đạt chuẩn (Nhập kho)
                      </p>
                      <p className="text-lg font-extrabold text-emerald-700 mt-0.5">
                        {inspectSummary.tongDatYeuCau}
                      </p>
                    </div>
                    <div
                      className={`p-2.5 rounded-xl border ${
                        inspectSummary.tongLoi > 0
                          ? 'bg-rose-50 border-rose-200'
                          : 'bg-white border-slate-200'
                      }`}
                    >
                      <p
                        className={`text-[11px] font-semibold ${
                          inspectSummary.tongLoi > 0 ? 'text-rose-700' : 'text-slate-500'
                        }`}
                      >
                        SL lỗi (Loại trừ)
                      </p>
                      <p
                        className={`text-lg font-extrabold mt-0.5 ${
                          inspectSummary.tongLoi > 0 ? 'text-rose-700' : 'text-slate-600'
                        }`}
                      >
                        {inspectSummary.tongLoi}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-200 text-xs">
                    <span className="text-slate-500">
                      Tổng giá trị đơn PO ban đầu:{' '}
                      <strong className="text-slate-700">
                        {formatVND(inspectSummary.tongTienPO)}
                      </strong>
                    </span>
                    <span className="text-slate-700 font-semibold flex items-center gap-1.5">
                      <Calculator className="w-4 h-4 text-emerald-600" />
                      Tổng giá trị phiếu nhập (theo SL đạt chuẩn):{' '}
                      <strong className="text-base font-extrabold text-emerald-700">
                        {formatVND(inspectSummary.tongTienNhap)}
                      </strong>
                    </span>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setInspectingPO(null)}
                    disabled={isSubmittingInspect}
                    className="px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingInspect || inspectSummary.tongThucNhan <= 0}
                    className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-white text-xs sm:text-sm font-bold shadow-md transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
                      inspectSummary.tongThucNhan > 0 && inspectSummary.tongDatYeuCau === 0
                        ? 'bg-gradient-to-r from-rose-600 to-amber-600 hover:from-rose-500 hover:to-amber-500 shadow-rose-600/20'
                        : 'bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 shadow-cyan-600/20'
                    }`}
                  >
                    {isSubmittingInspect ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>
                          {inspectSummary.tongDatYeuCau === 0
                            ? 'Đang gửi biên bản trả hàng...'
                            : 'Đang lưu phiếu nhập kho...'}
                        </span>
                      </>
                    ) : inspectSummary.tongThucNhan > 0 && inspectSummary.tongDatYeuCau === 0 ? (
                      <>
                        <AlertTriangle className="w-4 h-4" />
                        <span>Gửi biên bản trả hàng (Lỗi 100%)</span>
                      </>
                    ) : (
                      <>
                        <PackageCheck className="w-4 h-4" />
                        <span>Gửi phiếu nhập kho chờ Admin duyệt</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* ══════════════════════════════════════════════════════════════════════════════ */}
      {/* ── LIGHTBOX: XEM CHỨNG TỪ PDF / PHÓNG TO ẢNH HÓA ĐƠN NCC ── */}
      {/* ══════════════════════════════════════════════════════════════════════════════ */}
      {invoiceLightbox &&
        createPortal(
          <div
            className="fixed inset-0 z-[60] bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setInvoiceLightbox(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-4xl bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
            >
              <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h4 className="font-bold text-sm sm:text-base truncate flex items-center gap-2">
                    {invoiceLightbox.isPdf || isPdfDocumentUrl(invoiceLightbox.url) ? (
                      <FileText className="w-4 h-4 text-rose-400 shrink-0" />
                    ) : (
                      <ImageIcon className="w-4 h-4 text-cyan-400 shrink-0" />
                    )}
                    {invoiceLightbox.title}
                  </h4>
                  {invoiceLightbox.subtitle && (
                    <p className="text-xs text-slate-300 truncate mt-0.5">
                      {invoiceLightbox.subtitle}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={invoiceLightbox.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Mở tab mới</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setInvoiceLightbox(null)}
                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                    aria-label="Đóng chứng từ hóa đơn"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-auto bg-slate-950/95 p-4 flex items-center justify-center">
                {invoiceLightbox.isPdf || isPdfDocumentUrl(invoiceLightbox.url) ? (
                  <iframe
                    src={invoiceLightbox.url}
                    title={invoiceLightbox.title}
                    className="w-full h-[76vh] rounded-lg bg-white border border-slate-700 shadow-lg"
                  />
                ) : (
                  <img
                    src={invoiceLightbox.url}
                    alt={invoiceLightbox.title}
                    className="max-w-full max-h-[75vh] object-contain rounded-lg shadow-lg"
                  />
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export default WarehouseInventoryPage;
