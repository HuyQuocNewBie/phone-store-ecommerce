import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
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
  FileCheck2,
  Printer,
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
import { formatVND, formatDateTime } from '../../utils/formatters';

const STOCK_FILTERS = [
  { id: 'all', label: 'Tất cả biến thể' },
  { id: 'in_stock', label: 'Còn hàng (≥ 5)' },
  { id: 'low_stock', label: 'Sắp hết (1 – 4)' },
  { id: 'out_of_stock', label: 'Hết hàng (0)' },
];

const INCOMING_PO_FILTERS = [
  { id: 'all', label: 'Tất cả đơn PO' },
  { id: 'upcoming', label: 'Chuẩn bị / Đang giao hàng' },
  { id: 'delivered', label: 'Đã giao tới kho (Kiểm đếm)' },
  { id: 'imported', label: 'Đã nhập kho' },
];

const HISTORY_TYPE_FILTERS = [
  { id: 'ALL', label: 'Tất cả giao dịch' },
  { id: 'NhapKho', label: 'Nhập kho' },
  { id: 'XuatBan', label: 'Xuất bán' },
  { id: 'CapNhatThuCong', label: 'Điều chỉnh kho' },
  { id: 'HuyDon', label: 'Hoàn tồn / Hủy đơn' },
];

const isPdfDocumentUrl = (url) => {
  if (!url) return false;
  const normalized = String(url).trim().toLowerCase();
  if (normalized.startsWith('data:application/pdf')) return true;
  if (/\/raw\/upload\//i.test(normalized)) return true;
  const cleanPath = normalized.split('?')[0].split('#')[0];
  return cleanPath.endsWith('.pdf');
};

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

const buildElectronicDocumentViewData = ({ po = null, receipt = null } = {}) => {
  const source = po || receipt;
  if (!source) return null;

  const rawDocSource = po?.AnhHoaDonNCC ?? receipt?.AnhHoaDonNCC ?? null;
  const explicitDoc = po?.ChungTuDienTu ?? receipt?.ChungTuDienTu ?? null;
  const parsed = parseSupplierDeliveryDocument(rawDocSource, explicitDoc);
  const doc = parsed.electronicDoc;
  if (!doc) return null;

  const fallbackDetails =
    (Array.isArray(po?.ChiTiet) && po.ChiTiet.length > 0 ? po.ChiTiet : null) ||
    (Array.isArray(receipt?.ChiTiet) && receipt.ChiTiet.length > 0 ? receipt.ChiTiet : []);

  const rawItems =
    Array.isArray(doc.DanhSachHangGiao) && doc.DanhSachHangGiao.length > 0
      ? doc.DanhSachHangGiao
      : fallbackDetails;

  const items = rawItems.map((item, idx) => {
    const qty = Number(item.SoLuongGiao ?? item.SoLuongDat ?? item.SoLuongNhap) || 0;
    const unitPrice = Number(item.DonGiaNhap) || 0;
    const lineTotal =
      item.ThanhTien !== undefined && item.ThanhTien !== null
        ? Number(item.ThanhTien) || 0
        : Math.round(qty * unitPrice * 100) / 100;
    return {
      key: item.MaCT ?? item.MaBienThe ?? item.MaSKU ?? idx,
      MaCT: item.MaCT ?? null,
      MaBienThe: item.MaBienThe ?? null,
      MaSKU: item.MaSKU || '—',
      TenSanPham: item.TenSanPham || 'Sản phẩm',
      MauSac: item.MauSac || null,
      DungLuong: item.DungLuong || null,
      SoLuongDat:
        item.SoLuongDat !== undefined && item.SoLuongDat !== null
          ? Number(item.SoLuongDat)
          : null,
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

  const maPO =
    doc.MaPO ||
    po?.MaPO ||
    receipt?.MaPO ||
    (source.MaDonDatHang ? `PO-${String(source.MaDonDatHang).padStart(4, '0')}` : '—');

  return {
    isStructured: true,
    SoHoaDonNCC: doc.SoHoaDonNCC || po?.SoHoaDonNCC || receipt?.SoHoaDonNCC || `CT-${maPO}`,
    MaPO: maPO,
    MaDonDatHang: doc.MaDonDatHang || po?.MaDonDatHang || receipt?.MaDonDatHang || null,
    TenNhaCungCap:
      doc.TenNhaCungCap ||
      po?.TenNhaCungCap ||
      receipt?.TenNhaSanXuat ||
      'Đơn vị Nhà cung cấp',
    MaSoThueNCC: doc.MaSoThueNCC || po?.MaSoThueNCC || '',
    DiaChiNCC: po?.DiaChiNCC || doc.DiaChiNCC || '',
    SoDienThoaiNCC: po?.SoDienThoaiNCC || doc.SoDienThoaiNCC || '',
    EmailNCC: po?.EmailNCC || doc.EmailNCC || '',
    NguoiXuatChungTu: doc.NguoiXuatChungTu || po?.NguoiLienHeNCC || '',
    NgayXuatChungTu:
      doc.NgayXuatChungTu ||
      po?.NgayGiaoKho ||
      po?.NgayTao ||
      receipt?.NgayNhap ||
      new Date().toISOString(),
    GhiChuBanGiao: doc.GhiChuBanGiao ?? po?.GhiChuNCC ?? '',
    TenAdminTao: po?.TenAdminTao || 'SmartZone Admin',
    NgayGiaoKho: po?.NgayGiaoKho || doc.NgayXuatChungTu || null,
    TrangThai: po?.TrangThai || receipt?.TrangThaiPO || null,
    DanhSachHangGiao: items,
    TongSoMatHang: doc.TongSoMatHang ?? items.length,
    TongSoLuongGiao: tongSoLuongGiao,
    TongTienChungTu: tongTienChungTu,
    TepDinhKemUrl: doc.TepDinhKemUrl || null,
  };
};

const findMatchedDocItem = (items, target) => {
  if (!Array.isArray(items) || !target) return null;
  const targetSku = target.MaSKU ? String(target.MaSKU).trim().toLowerCase() : '';
  return (
    items.find(
      (d) =>
        (target.MaCT && d.MaCT && Number(d.MaCT) === Number(target.MaCT)) ||
        (target.MaBienThe && d.MaBienThe && Number(d.MaBienThe) === Number(target.MaBienThe)) ||
        (targetSku && d.MaSKU && String(d.MaSKU).trim().toLowerCase() === targetSku)
    ) || null
  );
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

const groupPOItemsByVersion = (items = []) => {
  if (!Array.isArray(items) || items.length === 0) return [];
  const map = new Map();

  for (const item of items) {
    const key = item.MaSanPham
      ? `sp:${Number(item.MaSanPham)}`
      : `name:${String(item.TenSanPham || '').trim().toLowerCase()}::${String(
          item.DungLuong || ''
        )
          .trim()
          .toLowerCase()}`;

    if (!map.has(key)) {
      map.set(key, {
        key,
        MaSanPham: item.MaSanPham || null,
        TenSanPham: item.TenSanPham || 'Sản phẩm',
        DungLuong: item.DungLuong || 'Tiêu chuẩn',
        Anh: item.Anh || null,
        variants: [],
      });
    }
    const group = map.get(key);
    if (!group.Anh && item.Anh) {
      group.Anh = item.Anh;
    }
    group.variants.push(item);
  }

  return Array.from(map.values()).map((group) => {
    const totalOrdered = group.variants.reduce(
      (sum, v) => sum + (Number(v.SoLuongDat) || 0),
      0
    );
    const totalAmount = group.variants.reduce((sum, v) => {
      const lineTotal =
        v.ThanhTien !== undefined && v.ThanhTien !== null
          ? Number(v.ThanhTien) || 0
          : (Number(v.SoLuongDat) || 0) * (Number(v.DonGiaNhap) || 0);
      return sum + lineTotal;
    }, 0);
    const totalCurrentStock = group.variants.reduce(
      (sum, v) => sum + (Number(v.TonKhoHienTai) || 0),
      0
    );
    const prices = group.variants
      .map((v) => Number(v.DonGiaNhap) || 0)
      .filter((p) => p > 0);

    return {
      ...group,
      totalOrdered,
      totalAmount,
      totalCurrentStock,
      minPrice: prices.length > 0 ? Math.min(...prices) : 0,
      maxPrice: prices.length > 0 ? Math.max(...prices) : 0,
    };
  });
};

const getStockBadge = (tonKho, variantStatus) => {
  const qty = Number(tonKho) || 0;
  if (variantStatus === 'NgungBan') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-surface-subtle text-ink-muted border border-line">
        <span className="w-1.5 h-1.5 rounded-full bg-ink-subtle" aria-hidden="true" />
        Ngừng bán ({qty})
      </span>
    );
  }
  if (qty >= 5) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-status-success-bg text-status-success-text border border-status-success-border">
        <span className="w-1.5 h-1.5 rounded-full bg-status-success" aria-hidden="true" />
        Còn hàng
      </span>
    );
  }
  if (qty > 0) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-status-warning-bg text-status-warning-text border border-status-warning-border">
        <span className="w-1.5 h-1.5 rounded-full bg-status-warning" aria-hidden="true" />
        Sắp hết
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-status-danger-bg text-status-danger-text border border-status-danger-border">
      <span className="w-1.5 h-1.5 rounded-full bg-status-danger" aria-hidden="true" />
      Hết hàng
    </span>
  );
};

const getAdjustStatusBadge = (status) => {
  if (status === 'DaDuyet') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-status-success-bg text-status-success-text border border-status-success-border">
        <CheckCircle2 className="w-3.5 h-3.5 text-status-success" aria-hidden="true" />
        Admin đã duyệt
      </span>
    );
  }
  if (status === 'TuChoi') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-status-danger-bg text-status-danger-text border border-status-danger-border">
        <XCircle className="w-3.5 h-3.5 text-status-danger" aria-hidden="true" />
        Từ chối
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-status-warning-bg text-status-warning-text border border-status-warning-border">
      <Clock className="w-3.5 h-3.5 text-status-warning" aria-hidden="true" />
      Chờ Admin duyệt
    </span>
  );
};

const getPOStatusBadge = (trangThai) => {
  if (trangThai === 'NCCDaXacNhan') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-surface-subtle text-ink-secondary border border-line-strong">
        <Clock className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
        Dự kiến về · Chuẩn bị giao hàng
      </span>
    );
  }
  if (trangThai === 'NCCDangGiao') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-status-info-bg text-status-info-text border border-status-info-border">
        <Truck className="w-3.5 h-3.5 text-status-info" aria-hidden="true" />
        Dự kiến về · Đang giao hàng
      </span>
    );
  }
  if (trangThai === 'NCCDaGiaoKho') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-accent-50 text-accent-700 border border-accent-200">
        <PackageCheck className="w-3.5 h-3.5 text-accent-600" aria-hidden="true" />
        Đã giao tới kho · Chờ kiểm đếm
      </span>
    );
  }
  if (trangThai === 'DaNhapKho') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-status-success-bg text-status-success-text border border-status-success-border">
        <CheckCircle2 className="w-3.5 h-3.5 text-status-success" aria-hidden="true" />
        Đã nhập kho
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-surface-subtle text-ink-muted border border-line">
      {trangThai || 'Không xác định'}
    </span>
  );
};

const getHistoryTypeBadge = (loaiBienDong) => {
  if (loaiBienDong === 'NhapKho') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-status-success-bg text-status-success-text border border-status-success-border">
        <ArrowDownLeft className="w-3.5 h-3.5 text-status-success" aria-hidden="true" />
        Nhập kho
      </span>
    );
  }
  if (loaiBienDong === 'XuatBan') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-status-info-bg text-status-info-text border border-status-info-border">
        <ArrowUpRight className="w-3.5 h-3.5 text-status-info" aria-hidden="true" />
        Xuất bán
      </span>
    );
  }
  if (loaiBienDong === 'CapNhatThuCong') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-status-warning-bg text-status-warning-text border border-status-warning-border">
        <ClipboardCheck className="w-3.5 h-3.5 text-status-warning" aria-hidden="true" />
        Điều chỉnh kho
      </span>
    );
  }
  if (loaiBienDong === 'HuyDon') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-surface-subtle text-ink-secondary border border-line-strong">
        <RotateCcw className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
        Hoàn tồn / Hủy đơn
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-surface-subtle text-ink-muted border border-line">
      {loaiBienDong || 'Khác'}
    </span>
  );
};

const SECTION_HEADERS = {
  inventory: {
    title: 'Danh sách Tồn kho theo Biến thể SKU',
    subtitle:
      'Theo dõi tồn kho thực tế theo từng phiên bản Màu sắc & Dung lượng.',
  },
  incoming_pos: {
    title: 'Đơn hàng chờ về từ Nhà cung cấp',
    subtitle:
      'Nắm lịch hàng chuẩn bị / đang giao hàng, xem chứng từ giao hàng điện tử (hoặc PDF/Ảnh) và kiểm đếm lập phiếu nhập khi hàng tới kho.',
  },
  import_receipts: {
    title: 'Phiếu nhập kho hàng',
    subtitle:
      'Theo dõi danh sách phiếu nhập kho được lập từ đơn đặt hàng PO và tiến độ đối chiếu, phê duyệt từ Admin.',
  },
  history: {
    title: 'Lịch sử nhập – xuất kho',
    subtitle:
      'Tra cứu toàn bộ nhật ký biến động nhập kho, xuất bán, hoàn tồn hủy đơn và điều chỉnh tồn kho theo biến thể SKU.',
  },
};

const WarehouseInventoryPage = ({ section = 'inventory' }) => {
  const navigate = useNavigate();
  const activeTab = section;
  const headerMeta = SECTION_HEADERS[activeTab] || SECTION_HEADERS.inventory;

  // Core data state (danh sách Biến thể SKU từ sanpham_bienthe)
  const [products, setProducts] = useState([]);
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

  // Modal Kiểm đếm & Lập phiếu nhập kho từ đơn đặt hàng NCC
  const [inspectingPO, setInspectingPO] = useState(null);
  const [inspectItems, setInspectItems] = useState([]);
  const [inspectNote, setInspectNote] = useState('');
  const [inspectError, setInspectError] = useState(null);
  const [isSubmittingInspect, setIsSubmittingInspect] = useState(false);

  // Lightbox xem chứng từ PDF / Ảnh hóa đơn NCC (dữ liệu cũ hoặc tệp đính kèm)
  const [invoiceLightbox, setInvoiceLightbox] = useState(null);

  // Modal xem & in Chứng từ giao hàng / Hóa đơn điện tử NCC
  const [eDocModal, setEDocModal] = useState(null);

  // Fetch danh sách Biến thể SKU (TonKho từ bảng sanpham_bienthe), NSX, PO chờ về từ NCC & phiếu nhập kho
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

      const [stockRes, manuRes, importsRes, incomingPOsRes] = await Promise.all([
        fetchStockPromise,
        fetchManufacturersPromise,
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

  // Tự động đồng bộ lại dữ liệu khi chuyển giữa các mục Tồn kho / Đơn chờ về / Phiếu nhập
  const prevActiveTabRef = useRef(activeTab);
  useEffect(() => {
    if (prevActiveTabRef.current === activeTab) return;
    prevActiveTabRef.current = activeTab;
    if (activeTab !== 'history') {
      fetchInventoryData({ silent: true });
    }
  }, [activeTab, fetchInventoryData]);

  // Tự động tải lịch sử nhập – xuất khi mở Tab Lịch sử hoặc thay đổi bộ lọc (debounce cho ô tìm kiếm)
  useEffect(() => {
    if (activeTab !== 'history') return undefined;
    const timer = setTimeout(() => {
      fetchInventoryHistory();
    }, 250);
    return () => clearTimeout(timer);
  }, [activeTab, fetchInventoryHistory]);

  // Lock body scroll when inspection modal, electronic doc modal, or invoice lightbox is open
  const hasOpenModal = Boolean(inspectingPO || invoiceLightbox || eDocModal);
  useEffect(() => {
    if (!hasOpenModal) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [hasOpenModal]);

  // Escape key to close topmost active modal (when not submitting)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (invoiceLightbox) {
        setInvoiceLightbox(null);
      } else if (eDocModal) {
        setEDocModal(null);
      } else if (inspectingPO && !isSubmittingInspect) {
        setInspectingPO(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [invoiceLightbox, eDocModal, inspectingPO, isSubmittingInspect]);

  // Summary metrics trên toàn bộ Biến thể SKU & đơn PO chờ về từ NCC
  const summaryStats = useMemo(() => {
    const totalVariants = products.length;
    const totalUnits = products.reduce((sum, v) => sum + (Number(v.TonKho) || 0), 0);
    const outOfStockCount = products.filter((v) => Number(v.TonKho) <= 0).length;
    const lowStockCount = products.filter((v) => {
      const qty = Number(v.TonKho);
      return qty > 0 && qty < 5;
    }).length;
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
      pendingImportCount,
      incomingPOTotal,
      upcomingPOs,
      deliveredPOs,
      readyToInspectPOs,
    };
  }, [products, importReceipts, incomingPOs]);

  // Gom nhóm biến thể SKU theo từng phiên bản sản phẩm (MaSanPham) để hiển thị gọn gàng
  const groupedProducts = useMemo(() => {
    const groupsMap = new Map();

    for (const v of products) {
      const pid = Number(v.MaSanPham || v.MaBienThe);
      if (!groupsMap.has(pid)) {
        groupsMap.set(pid, {
          MaSanPham: pid,
          TenSanPham: v.TenSanPham,
          Anh: v.Anh || v.AnhBienThe || null,
          DungLuong: v.DungLuong || 'Tiêu chuẩn',
          TenLoaiSanPham: v.TenLoaiSanPham || null,
          MaNhaSanXuat: v.MaNhaSanXuat || null,
          TenNhaSanXuat: v.TenNhaSanXuat || null,
          variants: [],
        });
      }
      const group = groupsMap.get(pid);
      if (!group.Anh && (v.Anh || v.AnhBienThe)) {
        group.Anh = v.Anh || v.AnhBienThe;
      }
      group.variants.push(v);
    }

    return Array.from(groupsMap.values()).map((group) => {
      const totalStock = group.variants.reduce(
        (sum, v) => sum + (Number(v.TonKho) || 0),
        0
      );
      const sellPrices = group.variants
        .map((v) => Number(v.GiaBan) || 0)
        .filter((p) => p > 0);
      const importPrices = group.variants
        .map((v) => Number(v.GiaNhapGanNhat) || 0)
        .filter((p) => p > 0);
      const allStopped =
        group.variants.length > 0 &&
        group.variants.every((v) => v.TrangThai === 'NgungBan');

      return {
        ...group,
        totalStock,
        minPrice: sellPrices.length > 0 ? Math.min(...sellPrices) : 0,
        maxPrice: sellPrices.length > 0 ? Math.max(...sellPrices) : 0,
        minImportPrice: importPrices.length > 0 ? Math.min(...importPrices) : 0,
        maxImportPrice: importPrices.length > 0 ? Math.max(...importPrices) : 0,
        allStopped,
      };
    });
  }, [products]);

  // Filtered product groups
  const filteredProducts = useMemo(() => {
    const keyword = searchTerm.trim().toLowerCase();

    return groupedProducts.filter((group) => {
      if (stockFilter === 'in_stock' && !group.variants.some((v) => Number(v.TonKho) >= 5)) {
        return false;
      }
      if (
        stockFilter === 'low_stock' &&
        !group.variants.some((v) => {
          const qty = Number(v.TonKho) || 0;
          return qty > 0 && qty < 5;
        })
      ) {
        return false;
      }
      if (stockFilter === 'out_of_stock' && !group.variants.some((v) => (Number(v.TonKho) || 0) <= 0)) {
        return false;
      }

      if (!keyword) return true;

      const name = String(group.TenSanPham || '').toLowerCase();
      const spIdStr = String(group.MaSanPham || '');
      const storage = String(group.DungLuong || '').toLowerCase();
      const category = String(group.TenLoaiSanPham || '').toLowerCase();
      const manu = String(group.TenNhaSanXuat || '').toLowerCase();

      if (
        name.includes(keyword) ||
        spIdStr.includes(keyword) ||
        storage.includes(keyword) ||
        category.includes(keyword) ||
        manu.includes(keyword)
      ) {
        return true;
      }

      return group.variants.some((v) => {
        const variantLabel = formatVariantDropdownLabel(v).toLowerCase();
        const btIdStr = String(v.MaBienThe || '');
        const sku = String(v.MaSKU || '').toLowerCase();
        const color = String(v.MauSac || '').toLowerCase();
        return (
          variantLabel.includes(keyword) ||
          sku.includes(keyword) ||
          btIdStr.includes(keyword) ||
          `#${btIdStr}`.includes(keyword) ||
          color.includes(keyword)
        );
      });
    });
  }, [groupedProducts, searchTerm, stockFilter]);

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

      const parsedDoc = parseSupplierDeliveryDocument(item.AnhHoaDonNCC, item.ChungTuDienTu);
      const eDoc = parsedDoc.electronicDoc;

      return (
        idStr.includes(keyword) ||
        codeStr.includes(keyword) ||
        String(item.MaPO || '').toLowerCase().includes(keyword) ||
        String(item.SoHoaDonNCC || eDoc?.SoHoaDonNCC || '').toLowerCase().includes(keyword) ||
        String(eDoc?.MaSoThueNCC || '').toLowerCase().includes(keyword) ||
        String(eDoc?.NguoiXuatChungTu || '').toLowerCase().includes(keyword) ||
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

      const parsedDoc = parseSupplierDeliveryDocument(po.AnhHoaDonNCC, po.ChungTuDienTu);
      const eDoc = parsedDoc.electronicDoc;
      const poCode = String(po.MaPO || '').toLowerCase();
      const poId = String(po.MaDonDatHang || '');
      const supplierName = String(po.TenNhaCungCap || '').toLowerCase();
      const invoiceNo = String(po.SoHoaDonNCC || eDoc?.SoHoaDonNCC || '').toLowerCase();
      const taxCode = String(eDoc?.MaSoThueNCC || '').toLowerCase();
      const issuerName = String(eDoc?.NguoiXuatChungTu || '').toLowerCase();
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
        taxCode.includes(keyword) ||
        issuerName.includes(keyword) ||
        noteNcc.includes(keyword) ||
        noteAdmin.includes(keyword) ||
        matchItem
      );
    });
  }, [incomingPOs, incomingPOFilter, searchTerm]);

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

  // ── Open Modal 3: Kiểm đếm & Lập phiếu nhập kho từ đơn đặt hàng NCC ──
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

  const inspectDocInfo = useMemo(() => {
    if (!inspectingPO) {
      return {
        isElectronicDoc: false,
        eDocData: null,
        legacyUrl: '',
        isLegacyPdf: false,
      };
    }
    const parsed = parseSupplierDeliveryDocument(
      inspectingPO.AnhHoaDonNCC,
      inspectingPO.ChungTuDienTu
    );
    const eDocData = parsed.isElectronicDoc
      ? buildElectronicDocumentViewData({ po: inspectingPO })
      : null;
    return {
      isElectronicDoc: parsed.isElectronicDoc,
      eDocData,
      legacyUrl: parsed.legacyUrl,
      isLegacyPdf: parsed.isLegacyPdf,
    };
  }, [inspectingPO]);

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

  return (
    <div className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-5">
      {/* ── Section Header ── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-lg sm:text-xl font-bold text-ink tracking-tight">
            {headerMeta.title}
          </h2>
          <p className="text-xs sm:text-sm text-ink-muted mt-0.5">{headerMeta.subtitle}</p>
        </div>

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
          className="inline-flex items-center justify-center gap-2 px-4 min-h-[40px] rounded-xl bg-surface-card hover:bg-surface-subtle border border-line hover:border-line-strong text-ink-secondary text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer shrink-0 self-start md:self-auto"
          title="Tải lại dữ liệu"
        >
          <RefreshCw
            aria-hidden="true"
            className={`w-4 h-4 text-brand-700 ${
              loading || refreshing || historyLoading ? 'animate-spin' : ''
            }`}
          />
          <span>Làm mới</span>
        </button>
      </div>

      {/* ── Contextual Metric Strip theo từng mục nghiệp vụ ── */}
      {activeTab === 'inventory' && (
        <div className="bg-surface-card border border-line rounded-2xl grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-line overflow-hidden">
          <button
            type="button"
            onClick={() => setStockFilter('all')}
            className={`text-left px-5 py-4 transition-colors flex items-center justify-between gap-3 cursor-pointer ${
              stockFilter === 'all' ? 'bg-brand-50/70' : 'hover:bg-surface-subtle/60'
            }`}
          >
            <div>
              <p className="text-xs font-semibold text-ink-muted">Tổng Biến thể SKU</p>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="font-display text-2xl font-extrabold text-brand-700 tabular-nums">
                  {summaryStats.totalVariants}
                </span>
                <span className="text-xs text-ink-subtle">biến thể</span>
              </div>
              <p className="text-xs text-ink-muted mt-0.5 tabular-nums">
                Tổng tồn:{' '}
                <strong className="font-semibold text-ink">
                  {summaryStats.totalUnits.toLocaleString('vi-VN')}
                </strong>{' '}
                máy
              </p>
            </div>
            <Boxes className="w-5 h-5 text-brand-700 shrink-0" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setStockFilter('low_stock')}
            className={`text-left px-5 py-4 transition-colors flex items-center justify-between gap-3 cursor-pointer ${
              stockFilter === 'low_stock' ? 'bg-status-warning-bg/70' : 'hover:bg-surface-subtle/60'
            }`}
          >
            <div>
              <p className="text-xs font-semibold text-ink-muted">Sắp hết hàng (1 – 4)</p>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="font-display text-2xl font-extrabold text-status-warning-strong tabular-nums">
                  {summaryStats.lowStockCount}
                </span>
                <span className="text-xs text-ink-subtle">biến thể</span>
              </div>
              <p className="text-xs text-ink-muted mt-0.5">Cần theo dõi kế hoạch nhập PO</p>
            </div>
            <AlertTriangle className="w-5 h-5 text-status-warning shrink-0" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setStockFilter('out_of_stock')}
            className={`text-left px-5 py-4 transition-colors flex items-center justify-between gap-3 cursor-pointer ${
              stockFilter === 'out_of_stock' ? 'bg-status-danger-bg/70' : 'hover:bg-surface-subtle/60'
            }`}
          >
            <div>
              <p className="text-xs font-semibold text-ink-muted">Hết hàng (0 máy)</p>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="font-display text-2xl font-extrabold text-status-danger tabular-nums">
                  {summaryStats.outOfStockCount}
                </span>
                <span className="text-xs text-ink-subtle">biến thể</span>
              </div>
              <p className="text-xs text-ink-muted mt-0.5">Không còn tồn khả dụng trên kệ</p>
            </div>
            <XCircle className="w-5 h-5 text-status-danger shrink-0" aria-hidden="true" />
          </button>
        </div>
      )}

      {activeTab === 'incoming_pos' && (
        <div className="bg-surface-card border border-line rounded-2xl grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-line overflow-hidden">
          <button
            type="button"
            onClick={() => setIncomingPOFilter('upcoming')}
            className={`text-left px-5 py-4 transition-colors flex items-center justify-between gap-3 cursor-pointer ${
              incomingPOFilter === 'upcoming' ? 'bg-status-info-bg/70' : 'hover:bg-surface-subtle/60'
            }`}
          >
            <div>
              <p className="text-xs font-semibold text-ink-muted">Hàng dự kiến về</p>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="font-display text-2xl font-extrabold text-brand-700 tabular-nums">
                  {summaryStats.upcomingPOs}
                </span>
                <span className="text-xs text-ink-subtle">đơn PO</span>
              </div>
              <p className="text-xs text-ink-muted mt-0.5">Chuẩn bị / Đang giao hàng (chỉ xem trước)</p>
            </div>
            <Truck className="w-5 h-5 text-brand-700 shrink-0" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setIncomingPOFilter('delivered')}
            className={`text-left px-5 py-4 transition-colors flex items-center justify-between gap-3 cursor-pointer ${
              incomingPOFilter === 'delivered' ? 'bg-accent-50/80' : 'hover:bg-surface-subtle/60'
            }`}
          >
            <div>
              <p className="text-xs font-semibold text-ink-muted">Đã giao tới kho — Chờ kiểm đếm</p>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="font-display text-2xl font-extrabold text-accent-700 tabular-nums">
                  {summaryStats.readyToInspectPOs}
                </span>
                <span className="text-xs text-ink-subtle">đơn PO</span>
              </div>
              <p className="text-xs text-ink-muted mt-0.5 tabular-nums">
                Tổng đã giao kho: <strong className="font-semibold text-ink">{summaryStats.deliveredPOs}</strong>
              </p>
            </div>
            <PackageCheck className="w-5 h-5 text-accent-600 shrink-0" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setIncomingPOFilter('all')}
            className={`text-left px-5 py-4 transition-colors flex items-center justify-between gap-3 cursor-pointer ${
              incomingPOFilter === 'all' ? 'bg-surface-subtle/80' : 'hover:bg-surface-subtle/60'
            }`}
          >
            <div>
              <p className="text-xs font-semibold text-ink-muted">Tổng đơn PO theo dõi</p>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="font-display text-2xl font-extrabold text-ink tabular-nums">
                  {summaryStats.incomingPOTotal}
                </span>
                <span className="text-xs text-ink-subtle">đơn PO</span>
              </div>
              <p className="text-xs text-ink-muted mt-0.5">Dự kiến về, đã tới kho &amp; đã nhập</p>
            </div>
            <Package className="w-5 h-5 text-ink-muted shrink-0" aria-hidden="true" />
          </button>
        </div>
      )}

      {activeTab === 'import_receipts' && (
        <div className="bg-surface-card border border-line rounded-2xl grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-line overflow-hidden">
          <div className="px-5 py-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-ink-muted">Tổng phiếu nhập kho</p>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="font-display text-2xl font-extrabold text-brand-700 tabular-nums">
                  {importReceipts.length}
                </span>
                <span className="text-xs text-ink-subtle">phiếu</span>
              </div>
            </div>
            <PackagePlus className="w-5 h-5 text-brand-700 shrink-0" aria-hidden="true" />
          </div>

          <div className="px-5 py-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-ink-muted">Chờ Admin duyệt</p>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="font-display text-2xl font-extrabold text-status-warning-strong tabular-nums">
                  {summaryStats.pendingImportCount}
                </span>
                <span className="text-xs text-ink-subtle">phiếu</span>
              </div>
            </div>
            <Clock className="w-5 h-5 text-status-warning shrink-0" aria-hidden="true" />
          </div>

          <div className="px-5 py-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-ink-muted">Admin đã duyệt</p>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="font-display text-2xl font-extrabold text-status-success tabular-nums">
                  {importReceipts.filter((r) => r.TrangThai === 'DaDuyet').length}
                </span>
                <span className="text-xs text-ink-subtle">phiếu</span>
              </div>
            </div>
            <CheckCircle2 className="w-5 h-5 text-status-success shrink-0" aria-hidden="true" />
          </div>
        </div>
      )}

      {/* ── Search & Filter Bar ── */}
      <div className="bg-surface-card border border-line rounded-2xl overflow-hidden">
        {activeTab === 'history' ? (
          <div className="p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {HISTORY_TYPE_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setHistoryType(f.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      historyType === f.id
                        ? 'bg-brand-700 text-white border-brand-700'
                        : 'bg-surface-card text-ink-secondary border-line hover:border-line-strong hover:bg-surface-subtle'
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
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-subtle hover:bg-surface-hover text-ink-secondary border border-line text-xs font-semibold transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  Đặt lại bộ lọc
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="relative md:col-span-6">
                <Search className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Tìm tên sản phẩm, mã SKU, màu sắc, dung lượng, mã tham chiếu, ghi chú..."
                  className="w-full pl-9 pr-9 py-2 bg-surface-subtle/50 border border-line rounded-xl text-xs sm:text-sm text-ink placeholder-ink-subtle focus:outline-none focus:bg-surface-card focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 transition-colors"
                />
                {historySearch && (
                  <button
                    type="button"
                    onClick={() => setHistorySearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-ink-subtle hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
                    aria-label="Xóa từ khóa tìm kiếm lịch sử"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="md:col-span-3">
                <div className="relative flex items-center">
                  <Calendar className="w-4 h-4 text-ink-subtle absolute left-3 pointer-events-none" aria-hidden="true" />
                  <input
                    type="date"
                    value={historyFromDate}
                    onChange={(e) => setHistoryFromDate(e.target.value)}
                    aria-label="Từ ngày"
                    title="Từ ngày"
                    className="w-full pl-9 pr-3 py-2 bg-surface-subtle/50 border border-line rounded-xl text-xs sm:text-sm text-ink focus:outline-none focus:bg-surface-card focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 transition-colors"
                  />
                </div>
              </div>

              <div className="md:col-span-3">
                <div className="relative flex items-center">
                  <Calendar className="w-4 h-4 text-ink-subtle absolute left-3 pointer-events-none" aria-hidden="true" />
                  <input
                    type="date"
                    value={historyToDate}
                    onChange={(e) => setHistoryToDate(e.target.value)}
                    aria-label="Đến ngày"
                    title="Đến ngày"
                    className="w-full pl-9 pr-3 py-2 bg-surface-subtle/50 border border-line rounded-xl text-xs sm:text-sm text-ink focus:outline-none focus:bg-surface-card focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 transition-colors"
                  />
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {activeTab === 'inventory' ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {STOCK_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStockFilter(f.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      stockFilter === f.id
                        ? 'bg-brand-700 text-white border-brand-700'
                        : 'bg-surface-card text-ink-secondary border-line hover:border-line-strong hover:bg-surface-subtle'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            ) : activeTab === 'incoming_pos' ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {INCOMING_PO_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setIncomingPOFilter(f.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      incomingPOFilter === f.id
                        ? 'bg-brand-700 text-white border-brand-700'
                        : 'bg-surface-card text-ink-secondary border-line hover:border-line-strong hover:bg-surface-subtle'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs text-ink-muted">
                <AlertCircle className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                <span>
                  Mọi phiếu nhập kho đều được lập từ đơn đặt hàng <strong className="text-ink">PO</strong> và chỉ cộng{' '}
                  <strong className="text-ink">TonKho</strong> (đúng số lượng đạt chuẩn) sau khi Admin đối chiếu và phê duyệt.
                </span>
              </div>
            )}

            <div className="relative w-full lg:w-96 shrink-0">
              <Search className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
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
                className="w-full pl-9 pr-9 py-2 bg-surface-subtle/50 border border-line rounded-xl text-xs sm:text-sm text-ink placeholder-ink-subtle focus:outline-none focus:bg-surface-card focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 transition-colors"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-ink-subtle hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
                  aria-label="Xóa từ khóa tìm kiếm"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ── Tab Content Area ── */}
      {loading ? (
        <div className="bg-surface-card border border-line rounded-2xl p-6 space-y-4">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="flex items-center gap-4 animate-pulse">
              <div className="w-12 h-12 rounded-xl bg-surface-subtle shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-56 bg-surface-subtle rounded" />
                <div className="h-3 w-36 bg-surface-subtle rounded" />
              </div>
              <div className="h-6 w-20 bg-surface-subtle rounded-lg" />
              <div className="h-8 w-28 bg-surface-subtle rounded-xl" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="bg-surface-card border border-status-danger-border rounded-2xl p-10 text-center space-y-3">
          <AlertCircle className="w-10 h-10 text-status-danger mx-auto" aria-hidden="true" />
          <h3 className="font-display text-base font-bold text-ink">
            Không tải được dữ liệu tồn kho biến thể
          </h3>
          <p className="text-sm text-ink-muted max-w-md mx-auto">{error}</p>
          <button
            type="button"
            onClick={() => fetchInventoryData()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-surface-subtle hover:bg-surface-hover text-ink text-xs font-semibold transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            Thử lại
          </button>
        </div>
      ) : activeTab === 'inventory' ? (
        /* ── Tab 1: SKU Variant Inventory Table ── */
        <div className="bg-surface-card border border-line rounded-2xl overflow-hidden">
          {filteredProducts.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <Boxes className="w-10 h-10 text-ink-subtle mx-auto" aria-hidden="true" />
              <h3 className="font-display text-base font-bold text-ink">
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
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-surface-subtle hover:bg-surface-hover text-ink text-xs font-semibold transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  Đặt lại bộ lọc
                </button>
              )}
            </div>
          ) : (
            <div className="w-full overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface-subtle/70 border-b border-line text-[11px] font-bold text-ink-muted uppercase tracking-wider">
                    <th className="py-3.5 px-4 min-w-[240px]">
                      Sản phẩm / Phiên bản
                    </th>
                    <th className="py-3.5 px-4 min-w-[260px]">
                      Màu sắc &amp; Tồn kho (SKU)
                    </th>
                    <th className="py-3.5 px-4 hidden md:table-cell whitespace-nowrap">
                      Nhà sản xuất
                    </th>
                    <th className="py-3.5 px-4 text-right whitespace-nowrap">
                      Giá bán / Giá nhập
                    </th>
                    <th className="py-3.5 px-4 text-center whitespace-nowrap">
                      Tổng tồn kho
                    </th>
                    <th className="py-3.5 px-4 text-center whitespace-nowrap">
                      Trạng thái
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-subtle text-sm">
                  {paginatedProducts.map((group) => {
                    const normalizedKeyword = searchTerm.trim().toLowerCase();

                    return (
                      <tr
                        key={group.MaSanPham}
                        className="transition-colors hover:bg-surface-subtle/50"
                      >
                        <td className="py-4 px-4 align-top">
                          <div className="flex items-start gap-3">
                            <div className="w-12 h-12 rounded-xl bg-surface-subtle border border-line overflow-hidden shrink-0 flex items-center justify-center p-1">
                              {group.Anh ? (
                                <img
                                  src={formatImageUrl(group.Anh)}
                                  alt={group.TenSanPham}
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
                                className={`w-full h-full items-center justify-center text-ink-subtle ${
                                  group.Anh ? 'hidden' : 'flex'
                                }`}
                              >
                                <Smartphone className="w-5 h-5" aria-hidden="true" />
                              </div>
                            </div>

                            <div className="min-w-0 space-y-1.5">
                              <p className="font-bold text-ink leading-snug">
                                {group.TenSanPham}
                              </p>

                              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 border border-brand-200 font-semibold">
                                  <HardDrive className="w-3 h-3" aria-hidden="true" />
                                  <span>{group.DungLuong || 'Tiêu chuẩn'}</span>
                                </span>

                                {group.TenLoaiSanPham && (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-surface-subtle text-ink-muted text-[11px] font-medium">
                                    {group.TenLoaiSanPham}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-4 px-4 align-top">
                          <div className="flex flex-wrap gap-1.5">
                            {group.variants.map((variant) => {
                              const qty = Number(variant.TonKho) || 0;
                              const isMatchedKeyword =
                                normalizedKeyword !== '' &&
                                ((variant.MauSac || '').toLowerCase().includes(normalizedKeyword) ||
                                  (variant.MaSKU || '').toLowerCase().includes(normalizedKeyword));

                              return (
                                <div
                                  key={variant.MaBienThe}
                                  title={`SKU: ${variant.MaSKU} | Giá bán: ${formatVND(
                                    variant.GiaBan
                                  )}${
                                    variant.GiaNhapGanNhat > 0
                                      ? ` | Giá nhập gần nhất: ${formatVND(variant.GiaNhapGanNhat)}`
                                      : ''
                                  }`}
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs transition-colors ${
                                    isMatchedKeyword
                                      ? 'bg-brand-50 border-brand-400 text-brand-800'
                                      : 'bg-surface-subtle/70 border-line text-ink-secondary'
                                  }`}
                                >
                                  <span
                                    aria-hidden="true"
                                    className={`w-2 h-2 rounded-full shrink-0 ${getColorDotClass(
                                      variant.MauSac
                                    )}`}
                                  />
                                  <span className="font-medium">
                                    {variant.MauSac || 'Mặc định'}
                                  </span>
                                  <span
                                    className={`inline-flex items-center justify-center min-w-[22px] px-1.5 py-0.5 rounded-md text-[11px] font-bold tabular-nums ${
                                      qty >= 5
                                        ? 'bg-brand-50 text-brand-700'
                                        : qty > 0
                                        ? 'bg-status-warning-bg text-status-warning-text'
                                        : 'bg-status-danger-bg text-status-danger-text'
                                    }`}
                                  >
                                    {qty.toLocaleString('vi-VN')}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </td>

                        <td className="py-4 px-4 align-top hidden md:table-cell">
                          {group.TenNhaSanXuat ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
                              <Building2 className="w-3.5 h-3.5 text-ink-subtle shrink-0" aria-hidden="true" />
                              {group.TenNhaSanXuat}
                            </span>
                          ) : (
                            <span className="text-xs text-ink-subtle">—</span>
                          )}
                        </td>

                        <td className="py-4 px-4 align-top text-right whitespace-nowrap tabular-nums">
                          <div className="font-bold text-ink">
                            {group.maxPrice > group.minPrice
                              ? `${formatVND(group.minPrice)} – ${formatVND(group.maxPrice)}`
                              : formatVND(group.minPrice)}
                          </div>
                          {group.maxImportPrice > 0 && (
                            <div className="text-xs text-ink-muted mt-0.5">
                              Nhập gần nhất:{' '}
                              <span className="font-semibold text-status-success-text">
                                {group.maxImportPrice > group.minImportPrice && group.minImportPrice > 0
                                  ? `${formatVND(group.minImportPrice)} – ${formatVND(group.maxImportPrice)}`
                                  : formatVND(group.maxImportPrice)}
                              </span>
                            </div>
                          )}
                        </td>

                        <td className="py-4 px-4 align-top text-center">
                          <span
                            className={`inline-flex items-center justify-center min-w-[64px] px-3 py-1 rounded-xl font-display font-extrabold text-sm border tabular-nums ${
                              group.totalStock >= 5
                                ? 'bg-brand-50 text-brand-700 border-brand-200'
                                : group.totalStock > 0
                                ? 'bg-status-warning-bg text-status-warning-text border-status-warning-border'
                                : 'bg-status-danger-bg text-status-danger-text border-status-danger-border'
                            }`}
                          >
                            {group.totalStock.toLocaleString('vi-VN')}
                          </span>
                        </td>

                        <td className="py-4 px-4 align-top text-center whitespace-nowrap">
                          {getStockBadge(
                            group.totalStock,
                            group.allStopped ? 'NgungBan' : 'DangBan'
                          )}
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
              className="border-t border-line"
            />
          )}
        </div>
      ) : activeTab === 'incoming_pos' ? (
        /* ── Tab 2: Đơn hàng chờ về từ Nhà cung cấp (Phân biệt rõ Dự kiến về vs Đã tới kho) ── */
        <div className="space-y-4">
          {filteredIncomingPOs.length === 0 ? (
            <div className="bg-surface-card border border-line rounded-2xl p-12 text-center space-y-3">
              <div className="w-12 h-12 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center mx-auto">
                <Truck className="w-6 h-6" aria-hidden="true" />
              </div>
              <h3 className="font-display text-base font-bold text-ink">
                {searchTerm || incomingPOFilter !== 'all'
                  ? 'Không tìm thấy đơn hàng NCC phù hợp'
                  : 'Chưa có đơn hàng nào từ Nhà cung cấp'}
              </h3>
              <p className="text-sm text-ink-muted max-w-lg mx-auto">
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
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-surface-subtle hover:bg-surface-hover text-ink text-xs font-semibold transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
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
                const parsedDoc = parseSupplierDeliveryDocument(po.AnhHoaDonNCC, po.ChungTuDienTu);
                const eDocData = parsedDoc.isElectronicDoc
                  ? buildElectronicDocumentViewData({ po })
                  : null;
                const invoiceUrl = parsedDoc.legacyUrl;
                const isInvoicePdf = parsedDoc.isLegacyPdf;

                return (
                  <article
                    key={po.MaDonDatHang}
                    className={`bg-surface-card border rounded-2xl overflow-hidden transition-colors ${
                      canInspect
                        ? 'border-accent-200'
                        : isUpcoming
                        ? 'border-brand-200'
                        : 'border-line'
                    }`}
                  >
                    {/* PO Card Header — Phân biệt rõ Hàng dự kiến về vs Đã tới kho */}
                    <div
                      className={`px-5 py-4 border-b border-line flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                        canInspect
                          ? 'bg-accent-50/50'
                          : isUpcoming
                          ? 'bg-brand-50/45'
                          : isImported
                          ? 'bg-status-success-bg/45'
                          : 'bg-surface-subtle/50'
                      }`}
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-ink text-white font-mono text-xs font-bold tracking-wide">
                            <Package className="w-3.5 h-3.5 text-brand-300" aria-hidden="true" />
                            {po.MaPO}
                          </span>
                          {getPOStatusBadge(po.TrangThai)}
                          {po.HasPendingReceipt && linkedReceipt && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-status-warning-bg text-status-warning-text border border-status-warning-border">
                              <Clock className="w-3.5 h-3.5 text-status-warning" aria-hidden="true" />
                              Đã lập {linkedReceipt.MaPhieuNhapCode} — Chờ Admin duyệt
                            </span>
                          )}
                          <span className="text-xs text-ink-muted tabular-nums">
                            Ngày tạo PO: {formatDateTime(po.NgayTao)}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted">
                          <span className="inline-flex items-center gap-1.5 font-display font-bold text-ink text-sm">
                            <Building2 className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                            {po.TenNhaCungCap}
                          </span>
                          {po.SoDienThoaiNCC && (
                            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                              <Phone className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
                              {po.SoDienThoaiNCC}
                            </span>
                          )}
                          {po.EmailNCC && (
                            <span className="inline-flex items-center gap-1">
                              <Mail className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
                              {po.EmailNCC}
                            </span>
                          )}
                          <span>
                            Admin tạo: <strong className="font-semibold text-ink-secondary">{po.TenAdminTao}</strong>
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {eDocData ? (
                          <button
                            type="button"
                            onClick={() => setEDocModal(eDocData)}
                            className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-xl bg-surface-card hover:bg-brand-700 text-brand-700 hover:text-white border border-brand-200 text-xs font-bold transition-colors cursor-pointer"
                          >
                            <FileCheck2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Xem chứng từ điện tử</span>
                          </button>
                        ) : invoiceUrl ? (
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
                            className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-xl bg-surface-card hover:bg-surface-subtle text-brand-700 border border-brand-200 text-xs font-bold transition-colors cursor-pointer"
                          >
                            {isInvoicePdf ? (
                              <FileText className="w-3.5 h-3.5 text-status-danger" aria-hidden="true" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                            <span>
                              {isInvoicePdf ? 'Xem chứng từ PDF NCC' : 'Xem ảnh hóa đơn NCC'}
                            </span>
                          </button>
                        ) : null}

                        {isUpcoming ? (
                          <span className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-xl bg-surface-card text-ink-secondary border border-line text-xs font-semibold">
                            <Clock className="w-3.5 h-3.5 text-brand-700" aria-hidden="true" />
                            <span>
                              {po.TrangThai === 'NCCDangGiao'
                                ? 'Đang giao hàng — Chờ tới kho'
                                : 'Chuẩn bị giao hàng — Chưa bật kiểm đếm'}
                            </span>
                          </span>
                        ) : isImported ? (
                          linkedReceipt ? (
                            <button
                              type="button"
                              onClick={() => navigate('/warehouse/import-receipts')}
                              className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-xl bg-status-success-bg hover:bg-emerald-100 text-status-success-text border border-status-success-border text-xs font-bold transition-colors cursor-pointer"
                            >
                              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                              <span>Đã nhập ({linkedReceipt.MaPhieuNhapCode})</span>
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-xl bg-status-success-bg text-status-success-text border border-status-success-border text-xs font-bold">
                              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                              <span>Đã hoàn tất nhập kho</span>
                            </span>
                          )
                        ) : po.HasPendingReceipt ? (
                          <button
                            type="button"
                            onClick={() => navigate('/warehouse/import-receipts')}
                            className="inline-flex items-center gap-1.5 px-4 min-h-[38px] rounded-xl bg-brand-50 hover:bg-brand-100 text-brand-700 border border-brand-200 text-xs font-bold transition-colors cursor-pointer"
                          >
                            <PackagePlus className="w-4 h-4" aria-hidden="true" />
                            <span>Theo dõi phiếu {linkedReceipt?.MaPhieuNhapCode}</span>
                          </button>
                        ) : canInspect ? (
                          <button
                            type="button"
                            onClick={() => openInspectModal(po)}
                            className="inline-flex items-center gap-2 px-4 min-h-[40px] rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                          >
                            <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
                            <span>Kiểm đếm &amp; Lập phiếu nhập</span>
                          </button>
                        ) : null}
                      </div>
                    </div>

                    {/* Thông báo phân biệt trạng thái Dự kiến về */}
                    {isUpcoming && (
                      <div className="px-5 py-2.5 bg-status-info-bg/60 border-b border-status-info-border/70 flex flex-wrap items-center justify-between gap-2 text-xs text-status-info-text">
                        <div className="flex items-center gap-2 font-medium">
                          <Truck className="w-4 h-4 text-status-info shrink-0" aria-hidden="true" />
                          <span>
                            {po.TrangThai === 'NCCDangGiao'
                              ? 'Hàng dự kiến về: Nhà cung cấp đang giao hàng tới kho SmartZone. Nút Kiểm đếm & Lập phiếu nhập sẽ tự mở khi NCC xác nhận đã giao kho.'
                              : 'Hàng dự kiến về: Nhà cung cấp đã xác nhận đơn hàng và đang chuẩn bị giao hàng. Bạn có thể xem trước danh sách SKU để sắp xếp vị trí kệ.'}
                          </span>
                        </div>
                        {po.NgayXacNhan && (
                          <span className="text-[11px] font-semibold shrink-0 tabular-nums">
                            NCC xác nhận: {formatDateTime(po.NgayXacNhan)}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Cảnh báo nếu phiếu trước bị từ chối */}
                    {isDelivered && isRejectedReceipt && !po.HasPendingReceipt && (
                      <div className="px-5 py-2.5 bg-status-danger-bg border-b border-status-danger-border flex items-center gap-2 text-xs text-status-danger-text font-medium">
                        <AlertCircle className="w-4 h-4 text-status-danger shrink-0" aria-hidden="true" />
                        <span>
                          Phiếu nhập kho <strong>{linkedReceipt.MaPhieuNhapCode}</strong> trước đó bị Admin từ chối
                          {linkedReceipt.LyDoTuChoi ? ` (${linkedReceipt.LyDoTuChoi})` : ''}. Vui lòng kiểm đếm lại và lập phiếu nhập kho mới.
                        </span>
                      </div>
                    )}

                    {/* Chứng từ giao hàng NCC + Ghi chú */}
                    <div className="px-5 py-3 bg-surface-subtle/45 border-b border-line flex flex-col md:flex-row md:items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
                        <div className="inline-flex items-center gap-1.5">
                          <Receipt className="w-3.5 h-3.5 text-brand-700 shrink-0" aria-hidden="true" />
                          <span className="text-ink-muted">
                            {eDocData ? 'Số HĐĐT:' : 'Số hóa đơn / Phiếu giao NCC:'}
                          </span>
                          <strong className="font-mono text-ink">
                            {eDocData?.SoHoaDonNCC ||
                              po.SoHoaDonNCC ||
                              (isUpcoming ? 'Cập nhật khi giao kho' : 'Chưa cập nhật')}
                          </strong>
                        </div>

                        {eDocData?.MaSoThueNCC && (
                          <span className="text-ink-muted">
                            MST:{' '}
                            <strong className="font-mono text-ink">{eDocData.MaSoThueNCC}</strong>
                          </span>
                        )}

                        {eDocData?.NguoiXuatChungTu && (
                          <span className="text-ink-muted">
                            Người lập:{' '}
                            <strong className="font-semibold text-ink-secondary">
                              {eDocData.NguoiXuatChungTu}
                            </strong>
                          </span>
                        )}

                        {po.NgayGiaoKho && (
                          <span className="text-ink-muted tabular-nums">
                            Giao tới kho:{' '}
                            <strong className="font-semibold text-ink">
                              {formatDateTime(po.NgayGiaoKho)}
                            </strong>
                          </span>
                        )}

                        {(eDocData?.GhiChuBanGiao || po.GhiChuNCC) && (
                          <span className="text-ink-secondary italic">
                            Ghi chú NCC: &ldquo;{eDocData?.GhiChuBanGiao || po.GhiChuNCC}&rdquo;
                          </span>
                        )}
                        {po.GhiChuAdmin && (
                          <span className="text-ink-muted">
                            Ghi chú Admin: &ldquo;{po.GhiChuAdmin}&rdquo;
                          </span>
                        )}
                      </div>

                      {eDocData ? (
                        <button
                          type="button"
                          onClick={() => setEDocModal(eDocData)}
                          className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-surface-card border border-status-success-border hover:border-brand-400 transition-colors group cursor-pointer shrink-0 self-start md:self-auto"
                        >
                          <div className="w-9 h-9 rounded-lg bg-status-success-bg border border-status-success-border flex items-center justify-center text-status-success shrink-0">
                            <FileCheck2 className="w-4 h-4" aria-hidden="true" />
                          </div>
                          <div className="text-left">
                            <p className="text-xs font-bold text-ink group-hover:text-brand-700">
                              Chứng từ giao hàng điện tử
                            </p>
                            <p className="text-[11px] text-ink-subtle tabular-nums">
                              {eDocData.TongSoMatHang} SKU · {eDocData.TongSoLuongGiao} SP · Bấm để đối chiếu
                            </p>
                          </div>
                        </button>
                      ) : invoiceUrl ? (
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
                          className="inline-flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl bg-surface-card border border-line hover:border-brand-400 transition-colors group cursor-pointer shrink-0 self-start md:self-auto"
                        >
                          {isInvoicePdf ? (
                            <div className="w-9 h-9 rounded-lg bg-status-danger-bg border border-status-danger-border flex items-center justify-center text-status-danger shrink-0">
                              <FileText className="w-4 h-4" aria-hidden="true" />
                            </div>
                          ) : (
                            <img
                              src={invoiceUrl}
                              alt={`Hóa đơn ${po.SoHoaDonNCC || po.MaPO}`}
                              className="w-9 h-9 rounded-lg object-cover border border-line"
                            />
                          )}
                          <div className="text-left">
                            <p className="text-xs font-bold text-ink group-hover:text-brand-700 flex items-center gap-1">
                              {isInvoicePdf ? (
                                <FileText className="w-3 h-3 text-status-danger" aria-hidden="true" />
                              ) : (
                                <ZoomIn className="w-3 h-3" aria-hidden="true" />
                              )}
                              {isInvoicePdf ? 'Chứng từ PDF NCC' : 'Ảnh chứng từ NCC'}
                            </p>
                            <p className="text-[11px] text-ink-subtle">
                              {isInvoicePdf ? 'Bấm để xem tài liệu PDF' : 'Bấm để phóng to'}
                            </p>
                          </div>
                        </button>
                      ) : null}
                    </div>

                    {/* Danh sách sản phẩm trong PO (gom theo phiên bản + các màu sắc) */}
                    <div className="w-full overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-surface-subtle/60 border-b border-line text-[11px] font-bold text-ink-muted uppercase tracking-wider">
                            <th className="py-2.5 px-5 min-w-[220px]">Sản phẩm / Phiên bản</th>
                            <th className="py-2.5 px-4 min-w-[240px]">Màu sắc &amp; SL đặt (SKU)</th>
                            <th className="py-2.5 px-4 text-center whitespace-nowrap">Tổng SL đặt</th>
                            <th className="py-2.5 px-4 text-right whitespace-nowrap">Đơn giá nhập</th>
                            <th className="py-2.5 px-4 text-right whitespace-nowrap">Thành tiền</th>
                            <th className="py-2.5 px-5 text-center whitespace-nowrap">Tồn kho hiện tại</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line-subtle text-xs sm:text-sm">
                          {groupPOItemsByVersion(items).map((group) => (
                            <tr key={group.key} className="hover:bg-surface-subtle/40">
                              <td className="py-3 px-5 align-top">
                                <div className="flex items-start gap-3">
                                  <div className="w-10 h-10 rounded-lg bg-surface-subtle border border-line overflow-hidden shrink-0 flex items-center justify-center p-0.5">
                                    {group.Anh ? (
                                      <img
                                        src={formatImageUrl(group.Anh)}
                                        alt={group.TenSanPham}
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
                                      className={`w-full h-full items-center justify-center text-ink-subtle ${
                                        group.Anh ? 'hidden' : 'flex'
                                      }`}
                                    >
                                      <Smartphone className="w-4 h-4" aria-hidden="true" />
                                    </div>
                                  </div>
                                  <div className="min-w-0 space-y-1">
                                    <p className="font-bold text-ink leading-snug">
                                      {group.TenSanPham}
                                    </p>
                                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 border border-brand-200 font-semibold">
                                        <HardDrive className="w-3 h-3" aria-hidden="true" />
                                        {group.DungLuong || 'Tiêu chuẩn'}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-4 align-top">
                                <div className="flex flex-wrap gap-1.5">
                                  {group.variants.map((v) => (
                                    <span
                                      key={v.MaCT}
                                      title={`SKU: ${v.MaSKU || 'N/A'} | Tồn hiện tại: ${v.TonKhoHienTai ?? 0} máy | Đơn giá: ${formatVND(v.DonGiaNhap)}`}
                                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-surface-subtle/70 border border-line text-xs text-ink-secondary"
                                    >
                                      <span
                                        aria-hidden="true"
                                        className={`w-2 h-2 rounded-full shrink-0 ${getColorDotClass(
                                          v.MauSac
                                        )}`}
                                      />
                                      <span className="font-medium">
                                        {v.MauSac || 'Mặc định'}
                                      </span>
                                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-brand-50 text-brand-700 font-mono text-[11px] font-bold tabular-nums">
                                        {v.SoLuongDat}
                                      </span>
                                    </span>
                                  ))}
                                </div>
                              </td>
                              <td className="py-3 px-4 align-top text-center">
                                <span className="inline-flex items-center justify-center min-w-[44px] px-2.5 py-1 rounded-lg bg-brand-50 text-brand-700 border border-brand-200 font-mono font-bold text-xs tabular-nums">
                                  {group.totalOrdered}
                                </span>
                              </td>
                              <td className="py-3 px-4 align-top text-right font-semibold text-ink-secondary whitespace-nowrap tabular-nums">
                                {group.maxPrice > group.minPrice
                                  ? `${formatVND(group.minPrice)} – ${formatVND(group.maxPrice)}`
                                  : formatVND(group.minPrice)}
                              </td>
                              <td className="py-3 px-4 align-top text-right font-bold text-ink whitespace-nowrap tabular-nums">
                                {formatVND(group.totalAmount)}
                              </td>
                              <td className="py-3 px-5 align-top text-center font-semibold text-ink-muted whitespace-nowrap tabular-nums">
                                {group.totalCurrentStock} máy
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr className="bg-surface-subtle/60 border-t border-line text-xs font-bold text-ink-secondary">
                            <td colSpan={2} className="py-2.5 px-5">
                              Tổng cộng ({po.SoMatHang} biến thể SKU)
                            </td>
                            <td className="py-2.5 px-4 text-center text-brand-700 font-mono tabular-nums">
                              {po.TongSoLuongDat} máy
                            </td>
                            <td className="py-2.5 px-4" />
                            <td className="py-2.5 px-4 text-right font-display text-status-success-text text-sm tabular-nums">
                              {formatVND(po.TongGiaTri)}
                            </td>
                            <td className="py-2.5 px-5" />
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </article>
                );
              })}

              {filteredIncomingPOs.length > ITEMS_PER_PAGE && (
                <div className="bg-surface-card border border-line rounded-2xl overflow-hidden">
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
        <div className="bg-surface-card border border-line rounded-2xl overflow-hidden">
          {filteredImportReceipts.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <PackagePlus className="w-10 h-10 text-ink-subtle mx-auto" aria-hidden="true" />
              <h3 className="font-display text-base font-bold text-ink">
                {searchTerm
                  ? 'Không tìm thấy phiếu nhập kho phù hợp'
                  : 'Chưa có phiếu nhập kho nào'}
              </h3>
              <p className="text-sm text-ink-muted max-w-md mx-auto">
                Tất cả các phiếu nhập kho theo biến thể SKU đều hiển thị tại đây để theo dõi tiến độ phê duyệt từ Admin.
              </p>
              {!searchTerm && (
                <button
                  type="button"
                  onClick={() => navigate('/warehouse/incoming-orders')}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  <Truck className="w-3.5 h-3.5" aria-hidden="true" />
                  Xem đơn hàng chờ về từ NCC
                </button>
              )}
            </div>
          ) : (
            <div className="w-full overflow-x-auto scrollbar-hide">
              <table className="w-full min-w-[780px] lg:min-w-0 lg:table-fixed text-left border-collapse">
                <thead>
                  <tr className="bg-surface-subtle/70 border-b border-line text-[11px] font-bold text-ink-muted uppercase tracking-wider">
                    <th className="py-3 px-3 w-[10%] text-center">Mã phiếu</th>
                    <th className="py-3 px-3 w-[16%]">NCC / Chứng từ</th>
                    <th className="py-3 px-3 w-[32%]">Biến thể SKU &amp; Kiểm đếm</th>
                    <th className="py-3 px-3 w-[11%] text-right">Tổng tiền</th>
                    <th className="py-3 px-3 w-[10%] hidden md:table-cell">
                      Thời gian
                    </th>
                    <th className="py-3 px-3 w-[13%] text-center">Trạng thái</th>
                    <th className="py-3 px-3 w-[8%] hidden lg:table-cell">
                      Duyệt
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-subtle text-xs sm:text-sm">
                  {paginatedImportReceipts.map((receipt) => {
                    const items = Array.isArray(receipt.ChiTiet) ? receipt.ChiTiet : [];
                    const parsedReceiptDoc = parseSupplierDeliveryDocument(
                      receipt.AnhHoaDonNCC,
                      receipt.ChungTuDienTu
                    );
                    const linkedIncomingPO = receipt.MaDonDatHang
                      ? incomingPOs.find(
                          (poItem) =>
                            Number(poItem.MaDonDatHang) === Number(receipt.MaDonDatHang)
                        ) || null
                      : null;
                    const receiptEDocData = parsedReceiptDoc.isElectronicDoc
                      ? buildElectronicDocumentViewData({ po: linkedIncomingPO, receipt })
                      : null;

                    return (
                      <tr key={receipt.MaPhieuNhap} className="hover:bg-surface-subtle/40 transition-colors">
                        <td className="py-3.5 px-3 text-center align-top">
                          <div className="flex flex-col items-center gap-1">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-brand-50 border border-brand-200 font-mono text-[11px] font-bold text-brand-700">
                              #PN{String(receipt.MaPhieuNhap).padStart(4, '0')}
                            </span>
                            {receipt.MaPO && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-surface-subtle border border-line font-mono text-[10px] font-semibold text-ink-secondary break-all">
                                {receipt.MaPO}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-3 align-top">
                          <div className="space-y-1">
                            <p className="font-bold text-ink text-xs sm:text-sm leading-snug break-words">
                              {receipt.TenNhaSanXuat || 'Nhà sản xuất đối tác'}
                            </p>
                            {(receiptEDocData?.SoHoaDonNCC || receipt.SoHoaDonNCC) && (
                              <div className="flex items-center gap-1 text-[11px] text-ink-muted break-all">
                                <Receipt className="w-3 h-3 text-brand-700 shrink-0" aria-hidden="true" />
                                <strong className="font-mono text-ink">
                                  {receiptEDocData?.SoHoaDonNCC || receipt.SoHoaDonNCC}
                                </strong>
                              </div>
                            )}
                            {receiptEDocData ? (
                              <button
                                type="button"
                                onClick={() => setEDocModal(receiptEDocData)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-status-success-bg hover:bg-emerald-100 text-status-success-text border border-status-success-border text-[11px] font-semibold transition-colors cursor-pointer"
                              >
                                <FileCheck2 className="w-3 h-3" aria-hidden="true" />
                                Xem chứng từ ĐT
                              </button>
                            ) : parsedReceiptDoc.legacyUrl ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setInvoiceLightbox({
                                    url: parsedReceiptDoc.legacyUrl,
                                    isPdf: parsedReceiptDoc.isLegacyPdf,
                                    title: `Hóa đơn NCC — ${receipt.MaPO || `#PN${String(receipt.MaPhieuNhap).padStart(4, '0')}`}`,
                                    subtitle: `${receipt.TenNhaSanXuat || ''} · Số HĐ: ${receipt.SoHoaDonNCC || 'N/A'}`,
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-brand-50 hover:bg-brand-100 text-brand-700 border border-brand-200 text-[11px] font-semibold transition-colors cursor-pointer"
                              >
                                {parsedReceiptDoc.isLegacyPdf ? (
                                  <FileText className="w-3 h-3 text-status-danger" aria-hidden="true" />
                                ) : (
                                  <Eye className="w-3 h-3" aria-hidden="true" />
                                )}
                                {parsedReceiptDoc.isLegacyPdf ? 'Xem PDF' : 'Xem ảnh'}
                              </button>
                            ) : null}
                            {receipt.GhiChu && (
                              <p className="text-[11px] text-ink-muted line-clamp-2 italic">
                                &ldquo;{receipt.GhiChu}&rdquo;
                              </p>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-3 align-top">
                          {items.length > 0 ? (
                            <div className="divide-y divide-line-subtle">
                              {items.map((ct, idx) => {
                                const sellPrice = Number(ct.GiaBan ?? ct.Gia) || 0;
                                const hasQc = ct.SoLuongDat !== null && ct.SoLuongDat !== undefined;
                                return (
                                  <div
                                    key={ct.MaChiTietNhap || `${ct.MaBienThe || ct.MaSanPham}-${idx}`}
                                    className="py-2 first:pt-0 last:pb-0 space-y-1"
                                  >
                                    <div className="flex items-center justify-between gap-1.5 flex-wrap">
                                      <span className="font-bold text-ink text-xs sm:text-sm">
                                        {ct.TenSanPham}
                                      </span>
                                      <span className="px-1.5 py-0.5 rounded-md bg-status-success-bg text-status-success-text border border-status-success-border font-mono text-[11px] font-bold tabular-nums">
                                        +{ct.SoLuongNhap} đạt
                                      </span>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-1 text-[11px]">
                                      {ct.MauSac && (
                                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-surface-subtle text-ink-secondary border border-line font-semibold">
                                          <Palette className="w-3 h-3" aria-hidden="true" />
                                          {ct.MauSac}
                                        </span>
                                      )}
                                      {ct.DungLuong && (
                                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-brand-50 text-brand-700 border border-brand-200 font-semibold">
                                          <HardDrive className="w-3 h-3" aria-hidden="true" />
                                          {ct.DungLuong}
                                        </span>
                                      )}
                                      {ct.MaSKU && (
                                        <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-surface-subtle border border-line font-mono text-[10px] text-ink-muted">
                                          {ct.MaSKU}
                                        </span>
                                      )}
                                    </div>

                                    {hasQc && (
                                      <div className="flex flex-wrap items-center gap-1 text-[10px] tabular-nums">
                                        <span className="px-1.5 py-0.5 rounded bg-brand-50 text-brand-700 border border-brand-200 font-semibold">
                                          PO: {ct.SoLuongDat}
                                        </span>
                                        <span className="px-1.5 py-0.5 rounded bg-surface-subtle text-ink-secondary border border-line font-semibold">
                                          Nhận: {ct.SoLuongThucNhan}
                                        </span>
                                        <span className="px-1.5 py-0.5 rounded bg-status-success-bg text-status-success-text border border-status-success-border font-bold">
                                          Đạt: {ct.SoLuongDatYeuCau}
                                        </span>
                                        {Number(ct.SoLuongLoi) > 0 && (
                                          <span className="px-1.5 py-0.5 rounded bg-status-danger-bg text-status-danger-text border border-status-danger-border font-bold">
                                            Lỗi: {ct.SoLuongLoi}
                                          </span>
                                        )}
                                      </div>
                                    )}

                                    <div className="text-[11px] text-ink-muted flex flex-wrap items-center gap-x-2.5 gap-y-0.5 tabular-nums">
                                      <span>
                                        Nhập:{' '}
                                        <strong className="text-status-success-text">
                                          {formatVND(ct.DonGiaNhap)}
                                        </strong>
                                      </span>
                                      {sellPrice > 0 && (
                                        <span>
                                          Bán:{' '}
                                          <strong className="text-ink-secondary">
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
                            <span className="text-xs text-ink-subtle italic">Không có chi tiết</span>
                          )}
                        </td>

                        <td className="py-3.5 px-3 text-right font-display text-xs sm:text-sm font-bold text-status-success-text align-top tabular-nums break-words">
                          {formatVND(receipt.TongTienNhap)}
                        </td>

                        <td className="py-3.5 px-3 text-[11px] text-ink-muted hidden md:table-cell align-top tabular-nums">
                          {formatDateTime(receipt.NgayNhap)}
                        </td>

                        <td className="py-3.5 px-3 text-center align-top">
                          <div className="space-y-1.5">
                            {getAdjustStatusBadge(receipt.TrangThai)}
                            {receipt.TrangThai === 'TuChoi' && receipt.LyDoTuChoi && (
                              <p className="text-[11px] text-status-danger-text bg-status-danger-bg border border-status-danger-border rounded-lg px-2 py-1 text-left leading-snug break-words">
                                Lý do: {receipt.LyDoTuChoi}
                              </p>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-3 text-[11px] text-ink-muted hidden lg:table-cell align-top break-words">
                          {receipt.TaiKhoanAdmin ? (
                            <div>
                              <span className="font-semibold text-ink">
                                {receipt.TaiKhoanAdmin}
                              </span>
                              {receipt.NgayDuyet && (
                                <p className="text-[10px] text-ink-subtle tabular-nums">
                                  {formatDateTime(receipt.NgayDuyet)}
                                </p>
                              )}
                            </div>
                          ) : (
                            <span className="text-ink-subtle italic">—</span>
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
              className="border-t border-line"
            />
          )}
        </div>
      ) : (
        /* ── Tab 4: Lịch sử nhập – xuất kho (GET /api/v1/warehouse/inventory/history) ── */
        <div className="bg-surface-card border border-line rounded-2xl overflow-hidden">
          {historyLoading ? (
            <div className="p-6 space-y-4">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="flex items-center gap-4 animate-pulse">
                  <div className="w-10 h-10 rounded-xl bg-surface-subtle shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-56 bg-surface-subtle rounded" />
                    <div className="h-3 w-40 bg-surface-subtle rounded" />
                  </div>
                  <div className="h-6 w-24 bg-surface-subtle rounded-lg" />
                  <div className="h-6 w-16 bg-surface-subtle rounded-lg" />
                </div>
              ))}
            </div>
          ) : historyError ? (
            <div className="p-10 text-center space-y-3">
              <AlertCircle className="w-10 h-10 text-status-danger mx-auto" aria-hidden="true" />
              <h3 className="font-display text-base font-bold text-ink">
                Không tải được lịch sử nhập – xuất kho
              </h3>
              <p className="text-sm text-ink-muted max-w-md mx-auto">{historyError}</p>
              <button
                type="button"
                onClick={() => fetchInventoryHistory()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-surface-subtle hover:bg-surface-hover text-ink text-xs font-semibold transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                Thử lại
              </button>
            </div>
          ) : historyLogs.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <div className="w-12 h-12 rounded-xl bg-status-success-bg text-status-success flex items-center justify-center mx-auto">
                <History className="w-6 h-6" aria-hidden="true" />
              </div>
              <h3 className="font-display text-base font-bold text-ink">
                {historySearch || historyType !== 'ALL' || historyFromDate || historyToDate
                  ? 'Không có giao dịch kho phù hợp với bộ lọc'
                  : 'Chưa có dữ liệu lịch sử nhập – xuất kho'}
              </h3>
              <p className="text-sm text-ink-muted max-w-md mx-auto">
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
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-surface-subtle hover:bg-surface-hover text-ink text-xs font-semibold transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  Đặt lại bộ lọc
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="w-full overflow-x-auto scrollbar-hide">
                <table className="w-full min-w-[760px] lg:min-w-0 text-left border-collapse">
                  <thead>
                    <tr className="bg-surface-subtle/70 border-b border-line text-[11px] font-bold text-ink-muted uppercase tracking-wider">
                      <th className="py-3 px-3.5 whitespace-nowrap">Thời gian</th>
                      <th className="py-3 px-3.5 min-w-[220px]">Biến thể SKU</th>
                      <th className="py-3 px-3 text-center whitespace-nowrap">Loại giao dịch</th>
                      <th className="py-3 px-3 text-center whitespace-nowrap">Biến động SL</th>
                      <th className="py-3 px-3 text-center whitespace-nowrap">Tồn sau GD</th>
                      <th className="py-3 px-3.5 min-w-[180px]">Tham chiếu / Ghi chú</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-subtle text-sm">
                    {paginatedHistoryLogs.map((log) => {
                      const delta = Number(log.SoLuongThayDoi) || 0;
                      return (
                        <tr
                          key={log.MaLichSuTon}
                          className="hover:bg-surface-subtle/40 transition-colors"
                        >
                          <td className="py-3.5 px-4 whitespace-nowrap text-xs text-ink-muted tabular-nums">
                            <div className="font-semibold text-ink">
                              {formatDateTime(log.NgayThucHien)}
                            </div>
                            <div className="text-[11px] text-ink-subtle font-mono">
                              #LS{String(log.MaLichSuTon).padStart(5, '0')}
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-lg bg-surface-subtle border border-line overflow-hidden shrink-0 flex items-center justify-center p-0.5">
                                {log.Anh ? (
                                  <img
                                    src={formatImageUrl(log.Anh)}
                                    alt={log.TenSanPham}
                                    className="w-full h-full object-contain"
                                  />
                                ) : (
                                  <Smartphone className="w-4 h-4 text-ink-subtle" aria-hidden="true" />
                                )}
                              </div>
                              <div className="min-w-0 space-y-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <p className="font-bold text-ink leading-snug">
                                    {log.TenSanPham}
                                  </p>
                                  {log.MaSKU && (
                                    <span className="px-2 py-0.5 rounded-md bg-surface-subtle border border-line font-mono text-[11px] font-semibold text-ink-secondary">
                                      {log.MaSKU}
                                    </span>
                                  )}
                                </div>
                                {(log.MauSac || log.DungLuong) && (
                                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                    {log.MauSac && (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface-subtle text-ink-secondary border border-line font-semibold">
                                        <span
                                          aria-hidden="true"
                                          className={`w-2 h-2 rounded-full ${getColorDotClass(
                                            log.MauSac
                                          )}`}
                                        />
                                        {log.MauSac}
                                      </span>
                                    )}
                                    {log.DungLuong && (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 border border-brand-200 font-semibold">
                                        <HardDrive className="w-3 h-3" aria-hidden="true" />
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
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-mono text-xs font-extrabold border tabular-nums ${
                                delta > 0
                                  ? 'bg-status-success-bg text-status-success-text border-status-success-border'
                                  : delta < 0
                                  ? 'bg-status-danger-bg text-status-danger-text border-status-danger-border'
                                  : 'bg-surface-subtle text-ink-muted border-line'
                              }`}
                            >
                              {delta > 0 ? (
                                <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : delta < 0 ? (
                                <TrendingDown className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : (
                                <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                              {delta > 0 ? `+${delta}` : delta}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <span className="inline-flex items-center justify-center min-w-[52px] px-2.5 py-1 rounded-lg bg-surface-subtle text-ink border border-line font-mono text-xs font-bold tabular-nums">
                              {Number(log.TonThucTeSauDoi).toLocaleString('vi-VN')}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 text-xs text-ink-muted leading-relaxed max-w-sm">
                            {log.MaThamChieu && (
                              <div className="mb-1">
                                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-surface-subtle border border-line font-mono text-[11px] font-semibold text-ink-secondary">
                                  Mã tham chiếu: #{log.MaThamChieu}
                                </span>
                              </div>
                            )}
                            <p className="text-ink-secondary">{log.GhiChu || '—'}</p>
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
                className="border-t border-line"
              />
            </>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════════════ */}
      {/* ── MODAL: KIỂM ĐẾM & LẬP PHIẾU NHẬP KHO TỪ ĐƠN ĐẶT HÀNG NCC ── */}
      {/* ══════════════════════════════════════════════════════════════════════════════ */}
      {inspectingPO &&
        createPortal(
          <div
            className="fixed inset-0 z-50 bg-ink/55 flex items-center justify-center p-4 animate-backdrop-in"
            onClick={() => !isSubmittingInspect && setInspectingPO(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="inspect-po-modal-title"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-4xl bg-surface-card border border-line rounded-2xl shadow-modal overflow-hidden max-h-[92vh] flex flex-col animate-modal-in"
            >
              {/* Header */}
              <div className="px-6 py-4 bg-surface-card border-b border-line flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-brand-700 text-white flex items-center justify-center shrink-0">
                    <ClipboardCheck className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3
                        id="inspect-po-modal-title"
                        className="font-display text-base font-bold text-ink"
                      >
                        Kiểm đếm thực tế &amp; Lập phiếu nhập kho — {inspectingPO.MaPO}
                      </h3>
                      {inspectingPO.SoHoaDonNCC && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-brand-50 border border-brand-200 font-mono text-[11px] font-bold text-brand-700">
                          <Receipt className="w-3 h-3" aria-hidden="true" />
                          HĐ: {inspectingPO.SoHoaDonNCC}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-ink-muted mt-0.5 truncate">
                      NCC: <strong className="text-ink-secondary">{inspectingPO.TenNhaCungCap}</strong> ·
                      Nhập <strong className="text-ink-secondary">SL thực nhận</strong>, tách rõ{' '}
                      <strong className="text-status-success-text">SL đạt yêu cầu</strong> &amp;{' '}
                      <strong className="text-status-danger-text">SL lỗi</strong> (hàng lỗi không cộng tồn kho)
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {inspectDocInfo.eDocData ? (
                    <button
                      type="button"
                      onClick={() => setEDocModal(inspectDocInfo.eDocData)}
                      className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-xl bg-brand-50 hover:bg-brand-700 text-brand-700 hover:text-white border border-brand-200 text-xs font-bold transition-colors cursor-pointer"
                    >
                      <FileCheck2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        <span className="sm:hidden">Chứng từ ĐT</span>
                        <span className="hidden sm:inline">Xem chứng từ điện tử</span>
                      </span>
                    </button>
                  ) : inspectDocInfo.legacyUrl ? (
                    <button
                      type="button"
                      onClick={() =>
                        setInvoiceLightbox({
                          url: inspectDocInfo.legacyUrl,
                          isPdf: inspectDocInfo.isLegacyPdf,
                          title: `Hóa đơn / Chứng từ NCC — ${inspectingPO.MaPO}`,
                          subtitle: `${inspectingPO.TenNhaCungCap} · Số HĐ: ${inspectingPO.SoHoaDonNCC || 'N/A'}`,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-xl bg-surface-subtle hover:bg-surface-hover text-brand-700 border border-brand-200 text-xs font-bold transition-colors cursor-pointer"
                    >
                      {inspectDocInfo.isLegacyPdf ? (
                        <FileText className="w-3.5 h-3.5 text-status-danger" aria-hidden="true" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span className="hidden sm:inline">
                        {inspectDocInfo.isLegacyPdf ? 'Xem PDF chứng từ NCC' : 'Xem hóa đơn NCC'}
                      </span>
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => !isSubmittingInspect && setInspectingPO(null)}
                    disabled={isSubmittingInspect}
                    className="p-2 rounded-xl text-ink-subtle hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer disabled:opacity-50"
                    aria-label="Đóng modal kiểm đếm"
                  >
                    <X className="w-5 h-5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Scrollable Form Body */}
              <form
                onSubmit={handleSubmitInspect}
                className="flex-1 overflow-y-auto p-6 space-y-5"
              >
                {inspectError && (
                  <div className="p-3.5 rounded-xl bg-status-danger-bg border border-status-danger-border text-status-danger-text text-xs font-medium flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-status-danger shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{inspectError}</span>
                  </div>
                )}

                {/* Tóm tắt Chứng từ giao hàng điện tử NCC để đối chiếu nhanh */}
                {inspectDocInfo.eDocData && (
                  <div className="px-4 py-3 rounded-xl bg-brand-50/55 border border-brand-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-ink-secondary">
                      <span className="inline-flex items-center gap-1.5 font-bold text-ink">
                        <FileCheck2 className="w-4 h-4 text-status-success shrink-0" aria-hidden="true" />
                        Chứng từ điện tử NCC:
                        <span className="font-mono text-brand-700">
                          {inspectDocInfo.eDocData.SoHoaDonNCC}
                        </span>
                      </span>
                      {inspectDocInfo.eDocData.MaSoThueNCC && (
                        <span>
                          MST:{' '}
                          <strong className="font-mono text-ink">
                            {inspectDocInfo.eDocData.MaSoThueNCC}
                          </strong>
                        </span>
                      )}
                      {inspectDocInfo.eDocData.NguoiXuatChungTu && (
                        <span>
                          Người lập:{' '}
                          <strong className="text-ink">
                            {inspectDocInfo.eDocData.NguoiXuatChungTu}
                          </strong>
                        </span>
                      )}
                      <span className="tabular-nums">
                        NCC bàn giao:{' '}
                        <strong className="text-ink">
                          {inspectDocInfo.eDocData.TongSoLuongGiao} sản phẩm
                        </strong>
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEDocModal(inspectDocInfo.eDocData)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-card border border-brand-200 text-brand-700 hover:bg-brand-700 hover:text-white font-semibold transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
                    >
                      <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                      Mở bảng chứng từ đối chiếu
                    </button>
                  </div>
                )}

                {/* Hướng dẫn quy tắc kiểm đếm */}
                <div className="p-3.5 rounded-xl bg-status-info-bg border border-status-info-border text-xs text-status-info-text flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-status-info shrink-0 mt-0.5" aria-hidden="true" />
                  <span className="leading-relaxed">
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
                  <div className="p-3.5 rounded-xl bg-status-danger-bg border border-status-danger-border text-xs text-status-danger-text flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-status-danger shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="leading-relaxed">
                      <strong>Lô hàng lỗi 100% (0 sản phẩm đạt yêu cầu):</strong> Khi gửi biên bản,
                      hệ thống sẽ lưu kết quả kiểm đếm, chuyển đơn <strong>{inspectingPO.MaPO}</strong>{' '}
                      sang trạng thái <strong>Từ chối (Trả hàng toàn bộ)</strong>, thông báo tới Admin
                      &amp; NCC và <strong>không tạo phiếu nhập kho</strong>.
                    </span>
                  </div>
                )}

                {/* Bảng kiểm đếm từng biến thể SKU */}
                <div className="border border-line rounded-xl overflow-hidden">
                  <div className="w-full overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-surface-subtle/70 border-b border-line text-[11px] font-bold text-ink-muted uppercase tracking-wider">
                          <th className="py-3 px-4 min-w-[230px]">Biến thể SKU</th>
                          <th className="py-3 px-3 text-center whitespace-nowrap">SL đặt</th>
                          <th className="py-3 px-3 text-center whitespace-nowrap">
                            SL thực nhận <span className="text-status-danger">*</span>
                          </th>
                          <th className="py-3 px-3 text-center whitespace-nowrap">
                            SL đạt yêu cầu <span className="text-status-danger">*</span>
                          </th>
                          <th className="py-3 px-3 text-center whitespace-nowrap">
                            SL lỗi / không đạt
                          </th>
                          <th className="py-3 px-4 text-right whitespace-nowrap">Thành tiền đạt</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line-subtle text-xs sm:text-sm">
                        {inspectItems.map((row, idx) => {
                          const thucNhan = Number(row.SoLuongThucNhan) || 0;
                          const datYC = Number(row.SoLuongDatYeuCau) || 0;
                          const loi = Number(row.SoLuongLoi) || 0;
                          const diffFromPO = thucNhan - row.SoLuongDat;

                          return (
                            <tr key={row.MaCT || row.MaBienThe} className="hover:bg-surface-subtle/35">
                              <td className="py-3.5 px-4 align-top">
                                <div className="flex items-start gap-2.5">
                                  <div className="w-11 h-11 rounded-lg bg-surface-subtle border border-line overflow-hidden shrink-0 flex items-center justify-center p-0.5">
                                    {row.Anh ? (
                                      <img
                                        src={formatImageUrl(row.Anh)}
                                        alt={row.TenSanPham}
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
                                      className={`w-full h-full items-center justify-center text-ink-subtle ${
                                        row.Anh ? 'hidden' : 'flex'
                                      }`}
                                    >
                                      <Smartphone className="w-4 h-4" aria-hidden="true" />
                                    </div>
                                  </div>
                                  <div className="min-w-0 space-y-1">
                                    <p className="font-bold text-ink leading-snug">
                                      {row.TenSanPham}
                                    </p>
                                    <div className="flex flex-wrap items-center gap-1 text-[11px]">
                                      <span className="px-1.5 py-0.5 rounded bg-surface-subtle border border-line font-mono font-semibold text-ink-secondary">
                                        {row.MaSKU}
                                      </span>
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface-subtle text-ink-secondary border border-line font-semibold">
                                        <span
                                          aria-hidden="true"
                                          className={`w-1.5 h-1.5 rounded-full ${getColorDotClass(
                                            row.MauSac
                                          )}`}
                                        />
                                        {row.MauSac}
                                      </span>
                                      <span className="px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 border border-brand-200 font-semibold">
                                        {row.DungLuong}
                                      </span>
                                    </div>
                                    <p className="text-[11px] text-ink-muted tabular-nums">
                                      Đơn giá nhập:{' '}
                                      <strong className="text-ink-secondary">
                                        {formatVND(row.DonGiaNhap)}
                                      </strong>
                                    </p>
                                  </div>
                                </div>
                              </td>

                              <td className="py-3.5 px-3 text-center align-top pt-5">
                                <span className="inline-flex items-center justify-center min-w-[40px] px-2.5 py-1.5 rounded-lg bg-brand-50 text-brand-700 border border-brand-200 font-mono font-bold text-xs tabular-nums">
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
                                  className="w-24 mx-auto text-center px-2.5 py-2 bg-surface-card border border-line-strong rounded-xl text-sm font-bold text-ink tabular-nums focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
                                />
                                {diffFromPO !== 0 && (
                                  <p
                                    className={`text-[11px] font-semibold mt-1 tabular-nums ${
                                      diffFromPO < 0 ? 'text-status-warning-strong' : 'text-brand-700'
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
                                  className="w-24 mx-auto text-center px-2.5 py-2 bg-status-success-bg/60 border border-status-success-border rounded-xl text-sm font-extrabold text-status-success-text tabular-nums focus:outline-none focus:border-status-success focus:ring-2 focus:ring-status-success/15"
                                />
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
                                  className={`w-24 mx-auto text-center px-2.5 py-2 border rounded-xl text-sm font-extrabold tabular-nums focus:outline-none ${
                                    loi > 0
                                      ? 'bg-status-danger-bg border-status-danger-border text-status-danger-text focus:border-status-danger focus:ring-2 focus:ring-status-danger/15'
                                      : 'bg-surface-subtle border-line text-ink-muted focus:border-status-danger focus:ring-2 focus:ring-status-danger/15'
                                  }`}
                                />
                                {loi > 0 && (
                                  <p className="text-[11px] text-status-danger-text font-semibold mt-1">
                                    Không cộng tồn kho
                                  </p>
                                )}
                              </td>

                              <td className="py-3.5 px-4 text-right align-top pt-5 whitespace-nowrap tabular-nums">
                                <span className="font-bold text-status-success-text">
                                  {formatVND(datYC * row.DonGiaNhap)}
                                </span>
                                {loi > 0 && (
                                  <p className="text-[11px] text-ink-subtle line-through">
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
                    className="block text-xs font-bold text-ink-secondary mb-1.5"
                  >
                    Ghi chú biên bản kiểm đếm{' '}
                    <span className="text-ink-subtle font-normal">
                      (Tùy chọn — ghi rõ tình trạng trầy xước/móp hộp nếu có máy lỗi)
                    </span>
                  </label>
                  <textarea
                    id="inspect-po-note"
                    rows={2}
                    value={inspectNote}
                    onChange={(e) => setInspectNote(e.target.value)}
                    disabled={isSubmittingInspect}
                    placeholder="Nhập ghi chú đối chiếu hóa đơn hoặc tình trạng hàng hóa kiểm đếm..."
                    className="w-full px-3.5 py-2.5 bg-surface-card border border-line rounded-xl text-sm text-ink placeholder-ink-subtle focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 resize-none"
                  />
                </div>

                {/* Khung tổng kết 4 chỉ số kiểm đếm (Flat grid, no nested cards) */}
                <div className="rounded-xl border border-line bg-surface-subtle/40 overflow-hidden">
                  <div className="bg-line gap-px grid grid-cols-2 sm:grid-cols-4 text-center">
                    <div className="p-3 bg-surface-card">
                      <p className="text-[11px] font-semibold text-ink-muted">Tổng SL đặt</p>
                      <p className="font-display text-lg font-extrabold text-brand-700 mt-0.5 tabular-nums">
                        {inspectSummary.tongDat}
                      </p>
                    </div>
                    <div className="p-3 bg-surface-card">
                      <p className="text-[11px] font-semibold text-ink-muted">Tổng thực nhận</p>
                      <p className="font-display text-lg font-extrabold text-ink mt-0.5 tabular-nums">
                        {inspectSummary.tongThucNhan}
                      </p>
                    </div>
                    <div className="p-3 bg-status-success-bg">
                      <p className="text-[11px] font-semibold text-status-success-text">
                        SL đạt chuẩn (Nhập kho)
                      </p>
                      <p className="font-display text-lg font-extrabold text-status-success-text mt-0.5 tabular-nums">
                        {inspectSummary.tongDatYeuCau}
                      </p>
                    </div>
                    <div
                      className={`p-3 ${
                        inspectSummary.tongLoi > 0 ? 'bg-status-danger-bg' : 'bg-surface-card'
                      }`}
                    >
                      <p
                        className={`text-[11px] font-semibold ${
                          inspectSummary.tongLoi > 0 ? 'text-status-danger-text' : 'text-ink-muted'
                        }`}
                      >
                        SL lỗi (Loại trừ)
                      </p>
                      <p
                        className={`font-display text-lg font-extrabold mt-0.5 tabular-nums ${
                          inspectSummary.tongLoi > 0 ? 'text-status-danger-text' : 'text-ink-secondary'
                        }`}
                      >
                        {inspectSummary.tongLoi}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-t border-line text-xs tabular-nums">
                    <span className="text-ink-muted">
                      Tổng giá trị đơn PO ban đầu:{' '}
                      <strong className="text-ink">
                        {formatVND(inspectSummary.tongTienPO)}
                      </strong>
                    </span>
                    <span className="text-ink-secondary font-semibold flex items-center gap-1.5">
                      <Calculator className="w-4 h-4 text-status-success" aria-hidden="true" />
                      Tổng giá trị phiếu nhập (theo SL đạt chuẩn):{' '}
                      <strong className="font-display text-base font-extrabold text-status-success-text">
                        {formatVND(inspectSummary.tongTienNhap)}
                      </strong>
                    </span>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center justify-end gap-3 pt-3 border-t border-line-subtle">
                  <button
                    type="button"
                    onClick={() => setInspectingPO(null)}
                    disabled={isSubmittingInspect}
                    className="px-4 min-h-[40px] rounded-xl bg-surface-card border border-line text-ink-secondary hover:bg-surface-subtle text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingInspect || inspectSummary.tongThucNhan <= 0}
                    className={`inline-flex items-center gap-2 px-5 min-h-[42px] rounded-xl text-white text-xs sm:text-sm font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
                      inspectSummary.tongThucNhan > 0 && inspectSummary.tongDatYeuCau === 0
                        ? 'bg-status-danger hover:bg-status-danger-strong'
                        : 'bg-brand-700 hover:bg-brand-800'
                    }`}
                  >
                    {isSubmittingInspect ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>
                          {inspectSummary.tongDatYeuCau === 0
                            ? 'Đang gửi biên bản trả hàng...'
                            : 'Đang lưu phiếu nhập kho...'}
                        </span>
                      </>
                    ) : inspectSummary.tongThucNhan > 0 && inspectSummary.tongDatYeuCau === 0 ? (
                      <>
                        <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                        <span>Gửi biên bản trả hàng (Lỗi 100%)</span>
                      </>
                    ) : (
                      <>
                        <PackageCheck className="w-4 h-4" aria-hidden="true" />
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
      {/* ── MODAL: XEM & IN CHỨNG TỪ GIAO HÀNG / HÓA ĐƠN ĐIỆN TỬ NCC ── */}
      {/* ══════════════════════════════════════════════════════════════════════════════ */}
      {eDocModal &&
        (() => {
          const isInspectingSamePO =
            inspectingPO &&
            Number(inspectingPO.MaDonDatHang) === Number(eDocModal.MaDonDatHang);

          return createPortal(
            <div
              className="sz-edoc-print-backdrop fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-5 bg-ink/75 animate-backdrop-in"
              onClick={() => setEDocModal(null)}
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
                aria-labelledby="wh-view-edoc-modal-title"
                onClick={(e) => e.stopPropagation()}
                className="sz-edoc-print-modal bg-surface-card rounded-2xl border border-line shadow-modal w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-modal-in"
              >
                {/* Toolbar Modal (ẩn khi in) */}
                <div className="sz-edoc-no-print px-5 sm:px-6 py-3.5 bg-ink text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
                  <div className="min-w-0">
                    <h3
                      id="wh-view-edoc-modal-title"
                      className="font-display text-sm sm:text-base font-bold truncate"
                    >
                      Chứng từ giao hàng điện tử — {eDocModal.MaPO}
                    </h3>
                    <p className="text-xs text-slate-300 mt-0.5 truncate">
                      Số chứng từ:{' '}
                      <strong className="font-mono text-white">{eDocModal.SoHoaDonNCC}</strong>
                      {eDocModal.MaSoThueNCC ? ` · MST: ${eDocModal.MaSoThueNCC}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {eDocModal.TepDinhKemUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          const attUrl = formatImageUrl(eDocModal.TepDinhKemUrl);
                          setInvoiceLightbox({
                            url: attUrl,
                            isPdf: isPdfDocumentUrl(attUrl),
                            title: `Tệp đính kèm gốc — ${eDocModal.MaPO}`,
                            subtitle: `${eDocModal.TenNhaCungCap} · Số HĐĐT: ${eDocModal.SoHoaDonNCC}`,
                          });
                        }}
                        className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition-colors cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        Tệp đính kèm gốc
                      </button>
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
                      onClick={() => setEDocModal(null)}
                      aria-label="Đóng chứng từ điện tử"
                      className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Khung bản chứng từ điện tử (hiển thị & in) */}
                <div className="sz-edoc-print-scroll flex-1 overflow-y-auto bg-surface-subtle/70 p-4 sm:p-6 space-y-4">
                  {/* Thanh đối chiếu nhanh khi Kho đang mở modal kiểm đếm thực tế */}
                  {isInspectingSamePO && (
                    <div className="sz-edoc-no-print px-4 py-3 rounded-xl bg-surface-card border border-brand-200 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                        <ClipboardCheck className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                        Đối chiếu kiểm đếm thực tế:
                      </span>
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="text-ink-muted">
                          NCC bàn giao:{' '}
                          <strong className="font-mono text-ink">
                            {eDocModal.TongSoLuongGiao} máy
                          </strong>
                        </span>
                        <span className="text-ink-muted">
                          Kho thực nhận:{' '}
                          <strong className="font-mono text-brand-700">
                            {inspectSummary.tongThucNhan} máy
                          </strong>
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full font-bold border ${
                            inspectSummary.tongThucNhan === eDocModal.TongSoLuongGiao
                              ? 'bg-status-success-bg text-status-success-text border-status-success-border'
                              : 'bg-status-warning-bg text-status-warning-text border-status-warning-border'
                          }`}
                        >
                          {inspectSummary.tongThucNhan === eDocModal.TongSoLuongGiao
                            ? 'Khớp số lượng tổng'
                            : inspectSummary.tongThucNhan < eDocModal.TongSoLuongGiao
                            ? `Thiếu ${eDocModal.TongSoLuongGiao - inspectSummary.tongThucNhan} máy`
                            : `Thừa +${inspectSummary.tongThucNhan - eDocModal.TongSoLuongGiao} máy`}
                        </span>
                      </div>
                    </div>
                  )}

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
                            {eDocModal.SoHoaDonNCC}
                          </span>
                        </div>
                        <div>
                          <span className="text-ink-muted">Mã đơn đặt hàng (PO): </span>
                          <span className="font-mono font-bold text-ink">{eDocModal.MaPO}</span>
                        </div>
                        <div className="tabular-nums">
                          <span className="text-ink-muted">Ngày lập chứng từ: </span>
                          <span className="font-semibold text-ink">
                            {formatDateTime(eDocModal.NgayXuatChungTu)}
                          </span>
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

                    {/* Thông tin hai bên giao - nhận */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-line border border-line rounded-xl">
                      <div className="p-4 space-y-1.5 text-xs">
                        <h4 className="font-display text-xs font-extrabold uppercase tracking-wider text-brand-700">
                          Đơn vị phát hành (Bên giao hàng)
                        </h4>
                        <p className="font-display text-sm font-bold text-ink">
                          {eDocModal.TenNhaCungCap}
                        </p>
                        <p className="text-ink-secondary">
                          <span className="text-ink-muted">Mã số thuế: </span>
                          <strong className="font-mono font-semibold text-ink">
                            {eDocModal.MaSoThueNCC || 'Chưa cập nhật'}
                          </strong>
                        </p>
                        <p className="text-ink-secondary">
                          <span className="text-ink-muted">Người lập chứng từ: </span>
                          <strong className="font-semibold text-ink">
                            {eDocModal.NguoiXuatChungTu || '—'}
                          </strong>
                        </p>
                        {eDocModal.DiaChiNCC && (
                          <p className="text-ink-secondary">
                            <span className="text-ink-muted">Địa chỉ: </span>
                            {eDocModal.DiaChiNCC}
                          </p>
                        )}
                        {(eDocModal.SoDienThoaiNCC || eDocModal.EmailNCC) && (
                          <p className="text-ink-secondary tabular-nums">
                            {eDocModal.SoDienThoaiNCC && (
                              <span>
                                <span className="text-ink-muted">SĐT: </span>
                                {eDocModal.SoDienThoaiNCC}
                              </span>
                            )}
                            {eDocModal.SoDienThoaiNCC && eDocModal.EmailNCC && ' · '}
                            {eDocModal.EmailNCC && (
                              <span>
                                <span className="text-ink-muted">Email: </span>
                                {eDocModal.EmailNCC}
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
                            {eDocModal.DanhSachHangGiao.map((item, idx) => {
                              const matchedInspect = isInspectingSamePO
                                ? findMatchedDocItem(inspectItems, item)
                                : null;
                              const inspectQty = matchedInspect
                                ? Number(matchedInspect.SoLuongThucNhan) || 0
                                : null;

                              return (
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
                                  <td className="py-2.5 px-3 text-center tabular-nums">
                                    <span className="font-bold text-ink">{item.SoLuongGiao}</span>
                                    {isInspectingSamePO && inspectQty !== null && (
                                      <p
                                        className={`sz-edoc-no-print text-[11px] font-semibold mt-0.5 ${
                                          inspectQty === item.SoLuongGiao
                                            ? 'text-status-success-text'
                                            : 'text-status-warning-text'
                                        }`}
                                      >
                                        Thực nhận: {inspectQty}
                                      </p>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-3 text-right text-ink-secondary whitespace-nowrap tabular-nums">
                                    {formatVND(item.DonGiaNhap)}
                                  </td>
                                  <td className="py-2.5 px-4 text-right font-bold text-ink whitespace-nowrap tabular-nums">
                                    {formatVND(item.ThanhTien)}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                          <tfoot>
                            <tr className="bg-surface-subtle/80 border-t-2 border-line-strong">
                              <td colSpan={3} className="py-3 px-4 font-bold text-ink">
                                Tổng cộng ({eDocModal.TongSoMatHang} biến thể sản phẩm)
                              </td>
                              <td className="py-3 px-3 text-center font-extrabold text-ink tabular-nums">
                                {eDocModal.TongSoLuongGiao}
                              </td>
                              <td className="py-3 px-3 text-right text-xs font-semibold text-ink-muted">
                                Tổng tiền:
                              </td>
                              <td className="py-3 px-4 text-right font-display text-base sm:text-lg font-extrabold text-brand-700 whitespace-nowrap tabular-nums">
                                {formatVND(eDocModal.TongTienChungTu)}
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </div>

                    {/* Ghi chú bàn giao */}
                    {eDocModal.GhiChuBanGiao && (
                      <div className="px-4 py-3 rounded-xl bg-surface-subtle/60 border border-line text-xs">
                        <span className="font-bold text-ink">Ghi chú bàn giao: </span>
                        <span className="text-ink-secondary">{eDocModal.GhiChuBanGiao}</span>
                      </div>
                    )}

                    {/* Khu vực xác thực điện tử & chữ ký bàn giao */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t border-line text-center text-xs">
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
                            {eDocModal.NguoiXuatChungTu || eDocModal.TenNhaCungCap}
                          </p>
                          <p className="text-[11px] tabular-nums">
                            {formatDateTime(eDocModal.NgayXuatChungTu)}
                          </p>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <p className="font-bold text-ink uppercase">
                          Đại diện Kho trung tâm SmartZone (Bên nhận)
                        </p>
                        {eDocModal.TrangThai === 'DaNhapKho' ? (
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
                        Tham chiếu: {eDocModal.MaPO} · {eDocModal.SoHoaDonNCC}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>,
            document.body
          );
        })()}

      {/* ══════════════════════════════════════════════════════════════════════════════ */}
      {/* ── LIGHTBOX: XEM CHỨNG TỪ PDF / PHÓNG TO ẢNH HÓA ĐƠN NCC (DỮ LIỆU CŨ) ── */}
      {/* ══════════════════════════════════════════════════════════════════════════════ */}
      {invoiceLightbox &&
        createPortal(
          <div
            className="fixed inset-0 z-[60] bg-ink/80 flex items-center justify-center p-4 animate-backdrop-in"
            onClick={() => setInvoiceLightbox(null)}
          >
            <div
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-4xl bg-surface-card rounded-2xl shadow-modal overflow-hidden flex flex-col max-h-[92vh] animate-modal-in"
            >
              <div className="px-5 py-3.5 bg-ink text-white flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h4 className="font-display font-bold text-sm sm:text-base truncate flex items-center gap-2">
                    {invoiceLightbox.isPdf || isPdfDocumentUrl(invoiceLightbox.url) ? (
                      <FileText className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
                    ) : (
                      <ImageIcon className="w-4 h-4 text-brand-300 shrink-0" aria-hidden="true" />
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
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Mở tab mới</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setInvoiceLightbox(null)}
                    className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white transition-colors cursor-pointer"
                    aria-label="Đóng chứng từ hóa đơn"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-auto bg-ink p-4 flex items-center justify-center">
                {invoiceLightbox.isPdf || isPdfDocumentUrl(invoiceLightbox.url) ? (
                  <iframe
                    src={invoiceLightbox.url}
                    title={invoiceLightbox.title}
                    className="w-full h-[76vh] rounded-lg bg-surface-card border border-line"
                  />
                ) : (
                  <img
                    src={invoiceLightbox.url}
                    alt={invoiceLightbox.title}
                    className="max-w-full max-h-[75vh] object-contain rounded-lg"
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
