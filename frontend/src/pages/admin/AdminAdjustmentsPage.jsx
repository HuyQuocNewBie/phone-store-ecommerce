import { useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ClipboardCheck,
  CheckCircle2,
  XCircle,
  Clock,
  RefreshCw,
  Search,
  AlertCircle,
  AlertTriangle,
  Boxes,
  Loader2,
  Smartphone,
  HardDrive,
  Palette,
  Barcode,
  User,
  ArrowRight,
  X,
  PackagePlus,
  Building2,
  FileText,
  FileCheck2,
  Printer,
  Receipt,
  Eye,
  ZoomIn,
  ZoomOut,
  ExternalLink,
  Image as ImageIcon,
  ShieldCheck,
  PackageCheck,
  Truck,
  ClipboardList,
} from 'lucide-react';
import api from '../../services/api';
import Pagination from '../../components/common/Pagination';
import { formatVND, formatDateTime } from '../../utils/formatters';

const STATUS_TABS = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'ChoDuyet', label: 'Chờ phê duyệt' },
  { id: 'DaDuyet', label: 'Đã phê duyệt' },
  { id: 'TuChoi', label: 'Đã từ chối' },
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

const buildElectronicDocumentViewData = ({ po = null, receipt = null } = {}) => {
  const source = po || receipt;
  if (!source) return null;

  const rawDocSource = po?.AnhHoaDonNCC ?? receipt?.AnhHoaDonNCC ?? null;
  const explicitDoc = po?.ChungTuDienTu ?? receipt?.ChungTuDienTu ?? null;
  const parsed = parseSupplierDeliveryDocument(rawDocSource, explicitDoc);
  const doc = parsed.electronicDoc;
  if (!doc) return null;

  const fallbackDetails =
    (Array.isArray(po?.ChiTietDoiChieu) && po.ChiTietDoiChieu.length > 0
      ? po.ChiTietDoiChieu
      : null) ||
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
    TrangThai:
      po?.TrangThai ||
      receipt?.TrangThaiPO ||
      (receipt?.TrangThai === 'DaDuyet' ? 'DaNhapKho' : null),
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

const groupReceiptRowsByVersion = (rows = [], { eDocData = null, isThreeWayMatch = false } = {}) => {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const map = new Map();

  for (const prod of rows) {
    const validMauSac =
      prod.MauSac && String(prod.MauSac).trim()
        ? String(prod.MauSac).trim()
        : 'Mặc định';
    const validDungLuong =
      prod.DungLuong && String(prod.DungLuong).trim()
        ? String(prod.DungLuong).trim()
        : 'Tiêu chuẩn';
    const key = prod.MaSanPham
      ? `sp:${Number(prod.MaSanPham)}`
      : `name:${String(prod.TenSanPham || '').trim().toLowerCase()}::${validDungLuong.toLowerCase()}`;

    if (!map.has(key)) {
      map.set(key, {
        key,
        MaSanPham: prod.MaSanPham || null,
        TenSanPham: prod.TenSanPham || 'Sản phẩm',
        DungLuong: validDungLuong,
        Anh: prod.Anh || null,
        variants: [],
      });
    }

    const group = map.get(key);
    if (!group.Anh && prod.Anh) {
      group.Anh = prod.Anh;
    }

    const currStock = Number(prod.TonKhoHienTai) || 0;
    const dat = Number(prod.SoLuongDat) || 0;
    const thucNhan = Number(prod.SoLuongThucNhan) || 0;
    const datYC = Number(prod.SoLuongDatYeuCau) || 0;
    const loi = Number(prod.SoLuongLoi) || 0;
    const importQty = Number(prod.SoLuongNhap) || 0;
    const importPrice = Number(prod.DonGiaNhap) || 0;
    const sellPrice = Number(prod.GiaBan ?? prod.Gia) || 0;
    const lastImportPrice = Number(prod.GiaNhapGanNhat) || 0;
    const docItem =
      isThreeWayMatch && eDocData
        ? findMatchedDocItem(eDocData.DanhSachHangGiao, prod)
        : null;

    group.variants.push({
      ...prod,
      validMauSac,
      validDungLuong,
      currStock,
      dat,
      thucNhan,
      datYC,
      loi,
      importQty,
      importPrice,
      sellPrice,
      lastImportPrice,
      docItem,
    });
  }

  return Array.from(map.values()).map((group) => {
    const totalDat = group.variants.reduce((s, v) => s + v.dat, 0);
    const totalThucNhan = group.variants.reduce((s, v) => s + v.thucNhan, 0);
    const totalDatYC = group.variants.reduce((s, v) => s + v.datYC, 0);
    const totalLoi = group.variants.reduce((s, v) => s + v.loi, 0);
    const totalImportQty = group.variants.reduce((s, v) => s + v.importQty, 0);
    const totalCurrStock = group.variants.reduce((s, v) => s + v.currStock, 0);
    const totalAmount = group.variants.reduce(
      (s, v) => s + (isThreeWayMatch ? v.datYC : v.importQty) * v.importPrice,
      0
    );
    const totalOrderedAmount = group.variants.reduce(
      (s, v) => s + v.dat * v.importPrice,
      0
    );

    const importPrices = group.variants.map((v) => v.importPrice).filter((p) => p > 0);
    const sellPrices = group.variants.map((v) => v.sellPrice).filter((p) => p > 0);
    const lastImportPrices = group.variants.map((v) => v.lastImportPrice).filter((p) => p > 0);
    const docDiffVariant = group.variants.find(
      (v) => v.docItem && v.docItem.DonGiaNhap !== v.importPrice
    );

    return {
      ...group,
      totalDat,
      totalThucNhan,
      totalDatYC,
      totalLoi,
      totalImportQty,
      totalCurrStock,
      totalAmount,
      totalOrderedAmount,
      minImportPrice: importPrices.length > 0 ? Math.min(...importPrices) : 0,
      maxImportPrice: importPrices.length > 0 ? Math.max(...importPrices) : 0,
      minSellPrice: sellPrices.length > 0 ? Math.min(...sellPrices) : 0,
      maxSellPrice: sellPrices.length > 0 ? Math.max(...sellPrices) : 0,
      minLastImport: lastImportPrices.length > 0 ? Math.min(...lastImportPrices) : 0,
      maxLastImport: lastImportPrices.length > 0 ? Math.max(...lastImportPrices) : 0,
      hasPriceWarning: group.variants.some(
        (v) => v.sellPrice > 0 && v.importPrice >= v.sellPrice
      ),
      docDiffPrice: docDiffVariant ? docDiffVariant.docItem.DonGiaNhap : null,
    };
  });
};

const InvoicePreviewThumb = ({ url, alt, onClick }) => {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [url]);

  if (isPdfDocumentUrl(url)) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="w-11 h-11 rounded-lg bg-status-danger-bg border border-status-danger-border text-status-danger flex flex-col items-center justify-center shrink-0 cursor-pointer hover:bg-status-danger-border/35 transition-colors"
        title="Xem chứng từ PDF"
      >
        <FileText className="w-4 h-4" aria-hidden="true" />
        <span className="text-[10px] font-extrabold leading-none mt-0.5">PDF</span>
      </button>
    );
  }

  if (!url || imgError) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="w-11 h-11 rounded-lg bg-surface-subtle border border-line text-ink-subtle flex items-center justify-center shrink-0 cursor-pointer hover:bg-surface-hover transition-colors"
        title="Xem chứng từ"
      >
        <ImageIcon className="w-4 h-4" aria-hidden="true" />
      </button>
    );
  }

  return (
    <img
      src={url}
      alt={alt}
      onClick={onClick}
      onError={() => setImgError(true)}
      className="w-11 h-11 rounded-lg object-cover border border-brand-200 cursor-pointer hover:opacity-90 transition-opacity shrink-0"
    />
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

const getStatusBadge = (status) => {
  if (status === 'DaDuyet') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-status-success-bg text-status-success-text border border-status-success-border">
        <CheckCircle2 className="w-3.5 h-3.5 text-status-success" aria-hidden="true" />
        Đã phê duyệt
      </span>
    );
  }
  if (status === 'TuChoi') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-status-danger-bg text-status-danger-text border border-status-danger-border">
        <XCircle className="w-3.5 h-3.5 text-status-danger" aria-hidden="true" />
        Đã từ chối
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-status-warning-bg text-status-warning-text border border-status-warning-border">
      <Clock className="w-3.5 h-3.5 text-status-warning" aria-hidden="true" />
      Chờ duyệt
    </span>
  );
};

const AdminAdjustmentsPage = () => {
  const [imports, setImports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 4;
  const [processingMap, setProcessingMap] = useState({});
  const [rejectModal, setRejectModal] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState('');
  const [invoiceLightbox, setInvoiceLightbox] = useState(null);
  const [eDocModal, setEDocModal] = useState(null);
  const [isLightboxZoomed, setIsLightboxZoomed] = useState(false);
  const [lightboxImageError, setLightboxImageError] = useState(false);

  // Khóa cuộn nền khi modal hoặc lightbox đang mở
  const hasOpenModal = Boolean(rejectModal || invoiceLightbox || eDocModal);
  useEffect(() => {
    if (!hasOpenModal) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [hasOpenModal]);

  // Đóng modal / lightbox khi bấm ESC (theo thứ tự lớp trên cùng trước)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (invoiceLightbox) {
        setInvoiceLightbox(null);
        setIsLightboxZoomed(false);
        setLightboxImageError(false);
      } else if (eDocModal) {
        setEDocModal(null);
      } else if (rejectModal && !processingMap[`import_${rejectModal.MaPhieuNhap}`]) {
        setRejectModal(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [rejectModal, invoiceLightbox, eDocModal, processingMap]);

  const openInvoiceLightbox = ({ url, title, subtitle }) => {
    setIsLightboxZoomed(false);
    setLightboxImageError(false);
    setInvoiceLightbox({ url, title, subtitle });
  };

  const openRejectModal = (item) => {
    setRejectModal(item);
    setRejectReason('');
    setRejectError('');
  };

  // Fetch danh sách phiếu nhập kho từ Nhà cung cấp
  const fetchAllData = useCallback(async ({ silent = false } = {}) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const importsRes = await api
        .get('/admin/inventory/imports')
        .catch(async (err) => {
          if (err.response?.status === 404) {
            return api.get('/warehouse/inventory/import-receipts');
          }
          throw err;
        })
        .catch(() => ({ data: { data: [] } }));

      const importRows = Array.isArray(importsRes.data?.data) ? importsRes.data.data : [];

      setImports(importRows);
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        'Không thể tải dữ liệu phiếu nhập kho từ máy chủ';
      setError(msg);
      if (silent) {
        toast.error(msg, { id: 'admin-approval-fetch-err' });
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchAllData();
  }, [fetchAllData]);

  // Thống kê phiếu nhập kho
  const importStats = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;

    imports.forEach((item) => {
      if (item.TrangThai === 'DaDuyet') approved++;
      else if (item.TrangThai === 'TuChoi') rejected++;
      else pending++;
    });

    return {
      total: imports.length,
      pending,
      approved,
      rejected,
    };
  }, [imports]);

  // Lọc danh sách phiếu nhập kho
  const filteredImports = useMemo(() => {
    const keyword = searchTerm.trim().toLowerCase();

    return imports.filter((item) => {
      if (statusFilter !== 'ALL' && item.TrangThai !== statusFilter) {
        return false;
      }

      if (!keyword) return true;

      const idStr = String(item.MaPhieuNhap || '');
      const codeStr = `#pn${String(item.MaPhieuNhap || '').padStart(4, '0')}`.toLowerCase();
      const poCode = String(item.MaPO || item.DonDatHang?.MaPO || '').toLowerCase();
      const parsedDoc = parseSupplierDeliveryDocument(
        item.DonDatHang?.AnhHoaDonNCC || item.AnhHoaDonNCC,
        item.DonDatHang?.ChungTuDienTu || item.ChungTuDienTu
      );
      const eDoc = parsedDoc.electronicDoc;
      const invoiceNo = String(
        item.SoHoaDonNCC || item.DonDatHang?.SoHoaDonNCC || eDoc?.SoHoaDonNCC || ''
      ).toLowerCase();
      const taxCode = String(eDoc?.MaSoThueNCC || '').toLowerCase();
      const issuerName = String(eDoc?.NguoiXuatChungTu || '').toLowerCase();
      const manu = String(item.TenNhaSanXuat || '').toLowerCase();
      const note = String(item.GhiChu || '').toLowerCase();
      const creator = String(item.TaiKhoanKho || '').toLowerCase();
      const admin = String(item.TaiKhoanAdmin || '').toLowerCase();
      const searchableItems =
        item.DonDatHang?.ChiTietDoiChieu?.length > 0
          ? item.DonDatHang.ChiTietDoiChieu
          : item.ChiTiet || [];
      const matchProduct = searchableItems.some(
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
        poCode.includes(keyword) ||
        invoiceNo.includes(keyword) ||
        taxCode.includes(keyword) ||
        issuerName.includes(keyword) ||
        manu.includes(keyword) ||
        note.includes(keyword) ||
        creator.includes(keyword) ||
        admin.includes(keyword) ||
        matchProduct
      );
    });
  }, [imports, statusFilter, searchTerm]);

  // Reset về trang 1 khi đổi bộ lọc hoặc từ khóa tìm kiếm
  useEffect(() => {
    setCurrentPage(1);
  }, [statusFilter, searchTerm]);

  const totalImportPages = Math.ceil(filteredImports.length / ITEMS_PER_PAGE) || 1;
  const paginatedImports = useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredImports.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredImports, currentPage]);

  // 1. Phê duyệt / Từ chối Phiếu Nhập Kho: PUT /api/v1/admin/inventory/imports/:id/approve
  const handleImportDecision = async (item, hanhDong, lyDoTuChoi = '') => {
    const importId = item.MaPhieuNhap;
    const processKey = `import_${importId}`;
    if (processingMap[processKey]) return;

    setProcessingMap((prev) => ({ ...prev, [processKey]: hanhDong }));

    try {
      const payload = { hanhDong };
      if (hanhDong === 'Reject' && lyDoTuChoi) {
        payload.LyDoTuChoi = lyDoTuChoi;
      }

      const res = await api.put(
        `/admin/inventory/imports/${importId}/approve`,
        payload
      );
      const updated = res.data?.data;

      setImports((prev) =>
        prev.map((row) => {
          if (row.MaPhieuNhap !== importId) return row;
          const updatedList = updated?.ChiTietCapNhat || updated?.sanPhamCapNhat || [];
          const nextChiTiet = (row.ChiTiet || []).map((ct) => {
            const up = updatedList.find((u) =>
              u.MaBienThe && ct.MaBienThe
                ? Number(u.MaBienThe) === Number(ct.MaBienThe)
                : Number(u.MaSanPham) === Number(ct.MaSanPham)
            );
            const addedQty =
              ct.SoLuongDatYeuCau !== null && ct.SoLuongDatYeuCau !== undefined
                ? Number(ct.SoLuongDatYeuCau) || 0
                : Number(ct.SoLuongNhap) || 0;
            return {
              ...ct,
              TonKhoHienTai:
                up?.TonKhoMoi !== undefined
                  ? up.TonKhoMoi
                  : hanhDong === 'Approve'
                  ? (Number(ct.TonKhoHienTai) || 0) + addedQty
                  : ct.TonKhoHienTai,
            };
          });
          const nextDonDatHang = row.DonDatHang
            ? {
                ...row.DonDatHang,
                TrangThai:
                  hanhDong === 'Approve' ? 'DaNhapKho' : row.DonDatHang.TrangThai,
                ChiTietDoiChieu: (row.DonDatHang.ChiTietDoiChieu || []).map((ct) => {
                  const up = updatedList.find(
                    (u) => Number(u.MaBienThe) === Number(ct.MaBienThe)
                  );
                  return {
                    ...ct,
                    TonKhoHienTai:
                      up?.TonKhoMoi !== undefined
                        ? up.TonKhoMoi
                        : hanhDong === 'Approve'
                        ? (Number(ct.TonKhoHienTai) || 0) +
                          (Number(ct.SoLuongDatYeuCau) || 0)
                        : ct.TonKhoHienTai,
                  };
                }),
              }
            : null;
          if (!updated) {
            return {
              ...row,
              ChiTiet: nextChiTiet,
              DonDatHang: nextDonDatHang,
              TrangThai: hanhDong === 'Approve' ? 'DaDuyet' : 'TuChoi',
              LyDoTuChoi: lyDoTuChoi || row.LyDoTuChoi,
            };
          }
          return {
            ...row,
            ...updated,
            ChiTiet: nextChiTiet,
            DonDatHang: nextDonDatHang,
            TrangThai: hanhDong === 'Approve' ? 'DaDuyet' : 'TuChoi',
            LyDoTuChoi: updated.LyDoTuChoi || lyDoTuChoi || row.LyDoTuChoi,
          };
        })
      );

      if (hanhDong === 'Approve') {
        toast.success(
          res.data?.message ||
            `Đã phê duyệt phiếu nhập #PN${String(importId).padStart(4, '0')} — Tồn kho biến thể đã được cộng vào hệ thống!`,
          { id: `import-approve-${importId}`, duration: 4000 }
        );
      } else {
        toast.success(
          res.data?.message ||
            `Đã từ chối phiếu nhập #PN${String(importId).padStart(4, '0')} — Giữ nguyên tồn kho hiện tại!`,
          { id: `import-reject-${importId}`, duration: 4000 }
        );
      }

      fetchAllData({ silent: true });
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        (hanhDong === 'Approve'
          ? 'Không thể phê duyệt phiếu nhập kho'
          : 'Không thể từ chối phiếu nhập kho');
      toast.error(msg, { id: `import-err-${importId}` });
      if (err.response?.status === 400 || err.response?.status === 404) {
        fetchAllData({ silent: true });
      }
    } finally {
      setProcessingMap((prev) => {
        const next = { ...prev };
        delete next[processKey];
        return next;
      });
    }
  };

  return (
    <div className="max-w-7xl mx-auto w-full space-y-6">
      {/* ── Top Action Bar ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-ink tracking-tight">
            Đối chiếu &amp; Phê duyệt phiếu nhập kho
          </h2>
          <p className="text-xs sm:text-sm text-ink-muted mt-0.5">
            Đối chiếu 3 chứng từ (Đơn đặt hàng · Chứng từ điện tử NCC · Biên bản kiểm đếm Kho), kiểm tra phân loại SKU và biên giá trước khi cộng tồn kho.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap self-start sm:self-auto">
          <Link
            to="/admin/inventory"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-surface-card border border-line text-ink-secondary hover:bg-surface-subtle hover:border-line-strong text-xs font-semibold transition-colors"
          >
            <Boxes className="w-3.5 h-3.5 text-brand-700" aria-hidden="true" />
            <span>Theo dõi Tồn kho</span>
          </Link>

          <button
            type="button"
            onClick={() => fetchAllData({ silent: true })}
            disabled={loading || refreshing}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-surface-card border border-line text-ink-secondary hover:text-ink hover:border-line-strong hover:bg-surface-subtle text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer"
            title="Tải lại danh sách"
          >
            <RefreshCw
              aria-hidden="true"
              className={`w-3.5 h-3.5 ${
                loading || refreshing ? 'animate-spin text-brand-600' : ''
              }`}
            />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {/* ── 4 KPI Summary Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setStatusFilter('ALL')}
          className={`text-left bg-surface-card rounded-2xl p-4 sm:p-5 border transition-colors flex items-center justify-between cursor-pointer ${
            statusFilter === 'ALL'
              ? 'border-brand-600 bg-brand-50/35'
              : 'border-line hover:border-line-strong'
          }`}
        >
          <div>
            <p className="text-xs font-semibold text-ink-muted">Tổng phiếu nhập kho</p>
            <h3 className="font-display text-2xl font-extrabold text-ink mt-1 tabular-nums">
              {importStats.total}
            </h3>
            <span className="text-xs text-ink-muted mt-0.5 block">
              Tất cả phiếu theo biến thể SKU
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-brand-50 flex items-center justify-center text-brand-700 shrink-0">
            <PackagePlus className="w-5 h-5" aria-hidden="true" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('ChoDuyet')}
          className={`text-left bg-surface-card rounded-2xl p-4 sm:p-5 border transition-colors flex items-center justify-between cursor-pointer ${
            statusFilter === 'ChoDuyet'
              ? 'border-status-warning bg-status-warning-bg/40'
              : 'border-line hover:border-status-warning-border'
          }`}
        >
          <div>
            <p className="text-xs font-semibold text-ink-muted">Chờ Admin duyệt</p>
            <h3 className="font-display text-2xl font-extrabold text-status-warning-text mt-1 tabular-nums">
              {importStats.pending}
            </h3>
            <span className="text-xs text-status-warning-text font-medium mt-0.5 block">
              Cần đối chiếu &amp; phê duyệt
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-status-warning-bg flex items-center justify-center text-status-warning shrink-0">
            <Clock className="w-5 h-5" aria-hidden="true" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('DaDuyet')}
          className={`text-left bg-surface-card rounded-2xl p-4 sm:p-5 border transition-colors flex items-center justify-between cursor-pointer ${
            statusFilter === 'DaDuyet'
              ? 'border-status-success bg-status-success-bg/40'
              : 'border-line hover:border-status-success-border'
          }`}
        >
          <div>
            <p className="text-xs font-semibold text-ink-muted">Đã phê duyệt</p>
            <h3 className="font-display text-2xl font-extrabold text-status-success-text mt-1 tabular-nums">
              {importStats.approved}
            </h3>
            <span className="text-xs text-status-success-text font-medium mt-0.5 block">
              Đã cộng tồn kho biến thể
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-status-success-bg flex items-center justify-center text-status-success shrink-0">
            <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('TuChoi')}
          className={`text-left bg-surface-card rounded-2xl p-4 sm:p-5 border transition-colors flex items-center justify-between cursor-pointer ${
            statusFilter === 'TuChoi'
              ? 'border-status-danger bg-status-danger-bg/40'
              : 'border-line hover:border-status-danger-border'
          }`}
        >
          <div>
            <p className="text-xs font-semibold text-ink-muted">Đã từ chối</p>
            <h3 className="font-display text-2xl font-extrabold text-status-danger-text mt-1 tabular-nums">
              {importStats.rejected}
            </h3>
            <span className="text-xs text-status-danger-text font-medium mt-0.5 block">
              Giữ nguyên tồn kho cũ
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-status-danger-bg flex items-center justify-center text-status-danger shrink-0">
            <XCircle className="w-5 h-5" aria-hidden="true" />
          </div>
        </button>
      </div>

      {/* ── Filter Tabs + Search Toolbar ── */}
      <div className="bg-surface-card border border-line rounded-2xl p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.id;
            const count =
              tab.id === 'ALL'
                ? importStats.total
                : tab.id === 'ChoDuyet'
                ? importStats.pending
                : tab.id === 'DaDuyet'
                ? importStats.approved
                : importStats.rejected;

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-brand-700 text-white'
                    : 'bg-surface-subtle text-ink-secondary hover:bg-surface-hover'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-surface-card text-ink-secondary'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-96">
          <Search className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm mã phiếu #PN..., mã đơn đặt, số HĐ NCC, sản phẩm, SKU..."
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

      {/* ── Receipt List Section (each receipt is its own clean top-level card — zero card-in-card nesting) ── */}
      {loading ? (
        <div className="bg-surface-card border border-line rounded-2xl p-14 text-center">
          <Loader2 className="w-8 h-8 text-brand-600 animate-spin mx-auto mb-3" aria-hidden="true" />
          <p className="text-sm font-semibold text-ink-secondary">
            Đang tải danh sách phiếu nhập kho...
          </p>
        </div>
      ) : error ? (
        <div className="bg-surface-card border border-line rounded-2xl p-12 text-center space-y-3">
          <AlertCircle className="w-10 h-10 text-status-danger mx-auto" aria-hidden="true" />
          <p className="text-ink font-semibold">{error}</p>
          <button
            type="button"
            onClick={() => fetchAllData()}
            className="px-4 py-2 bg-surface-subtle hover:bg-surface-hover text-ink-secondary rounded-xl text-xs font-semibold transition-colors cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      ) : filteredImports.length === 0 ? (
        <div className="bg-surface-card border border-line rounded-2xl p-14 text-center">
          <div className="w-12 h-12 rounded-xl bg-surface-subtle text-ink-subtle flex items-center justify-center mx-auto mb-3">
            <PackagePlus className="w-6 h-6" aria-hidden="true" />
          </div>
          <h3 className="font-display text-base font-bold text-ink">
            {searchTerm || statusFilter !== 'ALL'
              ? 'Không tìm thấy phiếu nhập kho phù hợp'
              : 'Chưa có phiếu nhập kho nào cần phê duyệt'}
          </h3>
          {(searchTerm || statusFilter !== 'ALL') && (
            <div className="mt-2 space-y-3">
              <p className="text-xs text-ink-muted">
                Thử thay đổi bộ lọc trạng thái hoặc từ khóa tìm kiếm.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setStatusFilter('ALL');
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-surface-subtle hover:bg-surface-hover text-ink-secondary text-xs font-semibold transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                Đặt lại bộ lọc
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {paginatedImports.map((receipt) => {
            const isPending = receipt.TrangThai === 'ChoDuyet';
            const activeAction = processingMap[`import_${receipt.MaPhieuNhap}`];
            const po = receipt.DonDatHang || null;
            const isThreeWayMatch = Boolean(po);
            const matchRows = isThreeWayMatch
              ? po.ChiTietDoiChieu || []
              : receipt.ChiTiet || [];
            const receiptCode = `#PN${String(receipt.MaPhieuNhap).padStart(4, '0')}`;
            const parsedDoc = parseSupplierDeliveryDocument(
              po?.AnhHoaDonNCC || receipt.AnhHoaDonNCC,
              po?.ChungTuDienTu || receipt.ChungTuDienTu
            );
            const eDocData = parsedDoc.isElectronicDoc
              ? buildElectronicDocumentViewData({ po, receipt })
              : null;

            return (
              <article
                key={receipt.MaPhieuNhap}
                className={`bg-surface-card border rounded-2xl overflow-hidden ${
                  isPending ? 'border-status-warning-border' : 'border-line'
                }`}
              >
                {/* Header: Mã phiếu, Mã PO, Trạng thái & Nút Phê duyệt / Từ chối */}
                <div
                  className={`px-5 py-4 border-b border-line flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                    isPending ? 'bg-status-warning-bg/35' : 'bg-surface-card'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-brand-50 border border-brand-200 font-mono text-xs font-bold text-brand-700">
                        {receiptCode}
                      </span>

                      {isThreeWayMatch ? (
                        <>
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface-subtle border border-line font-mono text-xs font-bold text-ink">
                            <ClipboardList className="w-3.5 h-3.5 text-brand-700" aria-hidden="true" />
                            {po.MaPO}
                          </span>
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-brand-50 border border-brand-200 text-[11px] font-semibold text-brand-700">
                            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                            Đối chiếu 3 chứng từ (Đơn đặt · NCC · Kho)
                          </span>
                          {po.TrangThai === 'DaNhapKho' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-status-success-bg border border-status-success-border text-[11px] font-semibold text-status-success-text">
                              <PackageCheck className="w-3.5 h-3.5 text-status-success" aria-hidden="true" />
                              Đơn đặt đã nhập kho
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface-subtle text-[11px] font-semibold text-ink-muted">
                          Nhập kho trực tiếp
                        </span>
                      )}

                      {getStatusBadge(receipt.TrangThai)}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted tabular-nums">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                        <Building2 className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
                        {receipt.TenNhaSanXuat || po?.TenNhaCungCap || 'Nhà cung cấp đối tác'}
                      </span>
                      <span>Lập lúc: {formatDateTime(receipt.NgayNhap)}</span>
                      {receipt.TaiKhoanKho && (
                        <span className="inline-flex items-center gap-1">
                          <User className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
                          Kho kiểm đếm:{' '}
                          <strong className="text-ink-secondary">{receipt.TaiKhoanKho}</strong>
                        </span>
                      )}
                      {!isPending && receipt.TaiKhoanAdmin && (
                        <span>
                          Admin xử lý:{' '}
                          <strong className="text-ink-secondary">{receipt.TaiKhoanAdmin}</strong>
                          {receipt.NgayDuyet ? ` (${formatDateTime(receipt.NgayDuyet)})` : ''}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isPending ? (
                      <>
                        <button
                          type="button"
                          disabled={Boolean(activeAction)}
                          onClick={() => handleImportDecision(receipt, 'Approve')}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-status-success hover:bg-status-success-strong text-white text-xs sm:text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer tabular-nums"
                          title={
                            isThreeWayMatch
                              ? `Phê duyệt — CHỈ cộng ${po.TongSoLuongDatYeuCau} máy đạt yêu cầu vào tồn kho và chuyển ${po.MaPO} sang Đã nhập kho`
                              : 'Phê duyệt phiếu nhập và cộng số lượng vào tồn kho biến thể'
                          }
                        >
                          {activeAction === 'Approve' ? (
                            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          )}
                          <span>
                            {isThreeWayMatch
                              ? `Phê duyệt (+${po.TongSoLuongDatYeuCau} máy đạt)`
                              : 'Phê duyệt'}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={Boolean(activeAction)}
                          onClick={() => openRejectModal(receipt)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-status-danger-bg hover:bg-status-danger-border/35 text-status-danger-text border border-status-danger-border text-xs sm:text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                          title="Từ chối phiếu nhập kho và yêu cầu nhập lý do"
                        >
                          {activeAction === 'Reject' ? (
                            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                          ) : (
                            <XCircle className="w-4 h-4" aria-hidden="true" />
                          )}
                          <span>Từ chối</span>
                        </button>
                      </>
                    ) : receipt.TrangThai === 'DaDuyet' ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-status-success-bg text-status-success-text border border-status-success-border text-xs font-semibold tabular-nums">
                        <CheckCircle2 className="w-4 h-4 text-status-success shrink-0" aria-hidden="true" />
                        <span>
                          {isThreeWayMatch
                            ? `Đã cộng +${po.TongSoLuongDatYeuCau} máy đạt vào tồn kho`
                            : 'Đã cộng tồn biến thể'}
                        </span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-status-danger-bg text-status-danger-text border border-status-danger-border text-xs font-semibold">
                        <XCircle className="w-4 h-4 text-status-danger shrink-0" aria-hidden="true" />
                        <span>Đã từ chối</span>
                      </span>
                    )}
                  </div>
                </div>

                {receipt.TrangThai === 'TuChoi' && receipt.LyDoTuChoi && (
                  <div className="px-5 py-3 bg-status-danger-bg border-b border-status-danger-border flex items-start gap-2 text-xs text-status-danger-text">
                    <XCircle className="w-4 h-4 text-status-danger shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <span className="font-bold">Lý do từ chối: </span>
                      <span>{receipt.LyDoTuChoi}</span>
                    </div>
                  </div>
                )}

                {isThreeWayMatch ? (
                  <>
                    {/* 3-COLUMN RECONCILIATION STRIP (Flat divider ledger — zero nested card borders) */}
                    <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-line border-b border-line bg-canvas/55">
                      {/* Chứng từ 1: Đơn đặt hàng của Admin */}
                      <div className="p-4 sm:p-5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-700">
                            <ClipboardList className="w-4 h-4 shrink-0" aria-hidden="true" />
                            1. Đơn đặt hàng nhập
                          </span>
                          <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-brand-50 text-brand-700">
                            {po.MaPO}
                          </span>
                        </div>
                        <div className="text-xs text-ink-secondary space-y-1.5 tabular-nums">
                          <div className="flex justify-between gap-2">
                            <span className="text-ink-muted">Người tạo đơn:</span>
                            <strong className="text-ink">{po.TenAdminTao || 'Admin'}</strong>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-ink-muted">Tổng SL đặt:</span>
                            <strong className="text-brand-700 font-mono">
                              {po.TongSoLuongDat} máy
                            </strong>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-ink-muted">Giá trị đặt ban đầu:</span>
                            <strong className="text-ink">
                              {formatVND(po.TongTienDat)}
                            </strong>
                          </div>
                          {po.GhiChuAdmin && (
                            <p className="text-[11px] text-ink-muted pt-1.5 border-t border-line-subtle">
                              Ghi chú đặt hàng: &ldquo;{po.GhiChuAdmin}&rdquo;
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Chứng từ 2: Chứng từ điện tử NCC (hoặc ảnh/PDF hóa đơn dữ liệu cũ) */}
                      <div className="p-4 sm:p-5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-ink">
                            {eDocData ? (
                              <FileCheck2 className="w-4 h-4 text-status-success shrink-0" aria-hidden="true" />
                            ) : (
                              <Truck className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                            )}
                            {eDocData ? '2. Chứng từ điện tử NCC' : '2. Hóa đơn & Chứng từ NCC'}
                          </span>
                          {eDocData && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-status-success-bg border border-status-success-border text-[11px] font-bold text-status-success-text">
                              <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                              HĐĐT
                            </span>
                          )}
                        </div>

                        {eDocData ? (
                          <div className="text-xs text-ink-secondary space-y-1.5 tabular-nums">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-ink-muted">Số HĐĐT:</span>
                              <span className="inline-flex items-center gap-1 font-mono font-bold text-brand-700 bg-brand-50 px-2 py-0.5 rounded border border-brand-200">
                                <Receipt className="w-3 h-3 shrink-0" aria-hidden="true" />
                                {eDocData.SoHoaDonNCC}
                              </span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-ink-muted">Mã số thuế:</span>
                              <strong className="font-mono text-ink">
                                {eDocData.MaSoThueNCC || 'Chưa cập nhật'}
                              </strong>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-ink-muted">Người lập:</span>
                              <strong className="text-ink truncate max-w-[170px]">
                                {eDocData.NguoiXuatChungTu || '—'}
                              </strong>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-ink-muted">Ngày lập:</span>
                              <span className="font-medium text-ink-secondary">
                                {formatDateTime(eDocData.NgayXuatChungTu)}
                              </span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-ink-muted">NCC bàn giao:</span>
                              <span className="text-right">
                                <strong className="font-mono text-ink">
                                  {eDocData.TongSoLuongGiao} máy
                                </strong>
                                <span className="text-ink-subtle mx-1">·</span>
                                <strong className="text-brand-700">
                                  {formatVND(eDocData.TongTienChungTu)}
                                </strong>
                              </span>
                            </div>
                            {eDocData.TongSoLuongGiao !== po.TongSoLuongThucNhan && (
                              <p className="text-[11px] font-semibold text-status-warning-text">
                                Lưu ý: Lệch SL so với Kho thực nhận ({po.TongSoLuongThucNhan} máy)
                              </p>
                            )}

                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                              <button
                                type="button"
                                onClick={() => setEDocModal(eDocData)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-700 hover:bg-brand-800 text-white text-[11px] font-semibold transition-colors cursor-pointer"
                              >
                                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Xem chứng từ điện tử</span>
                              </button>
                              {parsedDoc.legacyUrl && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openInvoiceLightbox({
                                      url: parsedDoc.legacyUrl,
                                      title: `Tệp đính kèm gốc — ${po.MaPO} (${receiptCode})`,
                                      subtitle: `NCC: ${eDocData.TenNhaCungCap} · Số HĐĐT: ${eDocData.SoHoaDonNCC}`,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-surface-card border border-line text-ink-secondary hover:bg-surface-subtle text-[11px] font-semibold transition-colors cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Tệp gốc</span>
                                </button>
                              )}
                            </div>

                            {(eDocData.GhiChuBanGiao || po.GhiChuNCC) && (
                              <p className="text-[11px] text-ink-muted pt-1.5 border-t border-line-subtle">
                                Ghi chú NCC: &ldquo;{eDocData.GhiChuBanGiao || po.GhiChuNCC}&rdquo;
                              </p>
                            )}
                          </div>
                        ) : (
                          <div className="text-xs text-ink-secondary space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-ink-muted">Số hóa đơn NCC:</span>
                              <span className="inline-flex items-center gap-1 font-mono font-bold text-ink bg-surface-card px-2 py-0.5 rounded border border-line">
                                <Receipt className="w-3 h-3 text-brand-600" aria-hidden="true" />
                                {po.SoHoaDonNCC || 'Chưa có'}
                              </span>
                            </div>

                            {parsedDoc.legacyUrl ? (() => {
                              const invoiceUrl = parsedDoc.legacyUrl;
                              const isPdf = parsedDoc.isLegacyPdf;
                              const lightboxPayload = {
                                url: invoiceUrl,
                                title: `${isPdf ? 'Chứng từ PDF' : 'Ảnh hóa đơn / Chứng từ NCC'} — ${po.MaPO} (${receiptCode})`,
                                subtitle: `NCC: ${po.TenNhaCungCap || receipt.TenNhaSanXuat} · Số HĐ: ${po.SoHoaDonNCC || 'N/A'}`,
                              };

                              return (
                                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <InvoicePreviewThumb
                                      url={invoiceUrl}
                                      alt={`Hóa đơn ${po.SoHoaDonNCC || po.MaPO}`}
                                      onClick={() => openInvoiceLightbox(lightboxPayload)}
                                    />
                                    <span className="text-[11px] text-ink-muted leading-snug">
                                      {isPdf
                                        ? 'Chứng từ định dạng PDF'
                                        : 'Ảnh hóa đơn / giao hàng'}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => openInvoiceLightbox(lightboxPayload)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-brand-700 hover:bg-brand-800 text-white text-[11px] font-semibold transition-colors cursor-pointer"
                                    >
                                      {isPdf ? (
                                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                                      ) : (
                                        <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                                      )}
                                      <span>{isPdf ? 'Xem PDF' : 'Phóng to HĐ'}</span>
                                    </button>
                                    {isPdf && (
                                      <a
                                        href={invoiceUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-surface-card border border-line text-ink-secondary hover:bg-surface-subtle text-[11px] font-semibold transition-colors"
                                        title="Mở PDF ở tab mới"
                                      >
                                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                                        <span>Tab mới</span>
                                      </a>
                                    )}
                                  </div>
                                </div>
                              );
                            })() : (
                              <p className="text-[11px] text-status-warning-text">
                                Chưa đính kèm chứng từ / ảnh hóa đơn NCC
                              </p>
                            )}

                            {po.GhiChuNCC && (
                              <p className="text-[11px] text-ink-muted pt-1.5 border-t border-line-subtle">
                                Ghi chú NCC: &ldquo;{po.GhiChuNCC}&rdquo;
                              </p>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Chứng từ 3: Biên bản kiểm đếm của Kho */}
                      <div className="p-4 sm:p-5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-status-success-text">
                            <ClipboardCheck className="w-4 h-4 text-status-success shrink-0" aria-hidden="true" />
                            3. Biên bản kiểm đếm Kho
                          </span>
                        </div>
                        <div className="grid grid-cols-3 divide-x divide-line rounded-xl bg-surface-card/90 py-2 text-center tabular-nums">
                          <div className="px-1.5">
                            <p className="text-[11px] font-semibold text-ink-muted">Thực nhận</p>
                            <p className="font-display text-sm font-extrabold text-ink mt-0.5">
                              {po.TongSoLuongThucNhan}
                            </p>
                          </div>
                          <div className="px-1.5">
                            <p className="text-[11px] font-semibold text-status-success-text">Đạt chuẩn</p>
                            <p className="font-display text-sm font-extrabold text-status-success-text mt-0.5">
                              {po.TongSoLuongDatYeuCau}
                            </p>
                          </div>
                          <div className="px-1.5">
                            <p className={`text-[11px] font-semibold ${po.TongSoLuongLoi > 0 ? 'text-status-danger-text' : 'text-ink-muted'}`}>
                              Hàng lỗi
                            </p>
                            <p className={`font-display text-sm font-extrabold mt-0.5 ${po.TongSoLuongLoi > 0 ? 'text-status-danger-text' : 'text-ink-secondary'}`}>
                              {po.TongSoLuongLoi}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center justify-between text-xs pt-1 tabular-nums">
                          <span className="text-ink-muted font-medium">
                            Giá trị nhập (theo SL đạt):
                          </span>
                          <strong className="font-display text-sm font-extrabold text-status-success-text">
                            {formatVND(receipt.TongTienNhap)}
                          </strong>
                        </div>
                        {receipt.GhiChu && (
                          <p className="text-[11px] text-ink-muted line-clamp-2">
                            &ldquo;{receipt.GhiChu}&rdquo;
                          </p>
                        )}
                      </div>
                    </div>

                    {/* BẢNG ĐỐI CHIẾU CHI TIẾT 3 BÊN THEO PHIÊN BẢN SẢN PHẨM */}
                    <div className="w-full overflow-x-auto xl:overflow-x-visible">
                      <table className="w-full text-left border-collapse text-xs sm:text-sm">
                        <thead>
                          <tr className="bg-surface-subtle/70 border-b border-line text-[11px] font-semibold text-ink-muted uppercase tracking-wider">
                            <th className="py-3 pl-5 pr-2.5">
                              Sản phẩm / Phiên bản &amp; Màu sắc
                            </th>
                            <th className="py-3 px-2.5 text-right bg-brand-50/50 text-brand-700 whitespace-nowrap">
                              SL đặt
                            </th>
                            <th className="py-3 px-2.5 text-right bg-brand-50/50 text-brand-700 whitespace-nowrap">
                              Đơn giá đặt
                            </th>
                            <th className="py-3 px-2.5 text-right whitespace-nowrap">
                              Kho nhận
                            </th>
                            <th className="py-3 px-2.5 text-right bg-status-success-bg/60 text-status-success-text whitespace-nowrap">
                              SL đạt
                            </th>
                            <th className="py-3 px-2.5 text-right bg-status-danger-bg/50 text-status-danger-text whitespace-nowrap">
                              SL lỗi
                            </th>
                            <th className="py-3 px-2.5 text-right whitespace-nowrap">
                              Tồn phiên bản
                            </th>
                            <th className="py-3 pl-2.5 pr-5 text-right whitespace-nowrap">
                              Thành tiền đạt
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line-subtle">
                          {groupReceiptRowsByVersion(matchRows, { eDocData, isThreeWayMatch }).map((group) => {
                            const diffPO = group.totalThucNhan - group.totalDat;
                            const importPrice = group.minImportPrice;
                            const sellPrice = group.minSellPrice;
                            const isPriceWarning = group.hasPriceWarning;

                            return (
                              <tr
                                key={group.key}
                                className="hover:bg-surface-subtle/45 transition-colors"
                              >
                                <td className="py-3.5 pl-5 pr-2.5 align-top">
                                  <div className="flex items-start gap-2.5">
                                    <div className="w-10 h-10 rounded-lg bg-surface-subtle overflow-hidden shrink-0 flex items-center justify-center p-0.5">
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
                                    <div className="min-w-0 space-y-1.5">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <p className="font-semibold text-ink leading-snug">
                                          {group.TenSanPham}
                                        </p>
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 text-[11px] font-semibold">
                                          <HardDrive className="w-3 h-3" aria-hidden="true" />
                                          {group.DungLuong}
                                        </span>
                                      </div>
                                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                        {group.variants.map((v, vIdx) => (
                                          <span
                                            key={v.MaCT || `${v.MaBienThe}-${vIdx}`}
                                            title={`SKU: ${v.MaSKU || 'N/A'} | Đặt: ${v.dat} | Thực nhận: ${v.thucNhan} | Đạt: ${v.datYC} | Lỗi: ${v.loi} | Tồn: ${v.currStock}`}
                                            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-surface-subtle text-ink-secondary border border-line font-semibold"
                                          >
                                            <span
                                              className={`w-2 h-2 rounded-full shrink-0 ${getColorDotClass(
                                                v.validMauSac
                                              )}`}
                                            />
                                            <span>{v.validMauSac}</span>
                                            <span className="font-mono text-brand-700 font-bold tabular-nums">
                                              +{v.datYC}
                                            </span>
                                            {v.loi > 0 && (
                                              <span className="font-mono text-status-danger-text font-bold tabular-nums">
                                                ({v.loi} lỗi)
                                              </span>
                                            )}
                                          </span>
                                        ))}
                                      </div>
                                      {sellPrice > 0 && (
                                        <p
                                          className={`text-[11px] tabular-nums ${
                                            isPriceWarning
                                              ? 'text-status-danger-text font-bold'
                                              : 'text-ink-muted font-medium'
                                          }`}
                                        >
                                          Giá bán:{' '}
                                          {group.maxSellPrice > group.minSellPrice
                                            ? `${formatVND(group.minSellPrice)} – ${formatVND(group.maxSellPrice)}`
                                            : formatVND(sellPrice)}
                                          {isPriceWarning
                                            ? ' (Cảnh báo: Giá nhập ≥ Giá bán!)'
                                            : importPrice > 0
                                              ? ` (Biên ~${Math.round(
                                                  ((sellPrice - importPrice) / sellPrice) *
                                                    100
                                                )}%)`
                                              : ''}
                                        </p>
                                      )}
                                    </div>
                                  </div>
                                </td>

                                {/* SL đặt */}
                                <td className="py-3.5 px-2.5 align-top text-right bg-brand-50/25 tabular-nums whitespace-nowrap">
                                  <span className="font-mono font-bold text-brand-700">
                                    {group.totalDat}
                                  </span>
                                </td>

                                {/* Đơn giá PO */}
                                <td className="py-3.5 px-2.5 align-top text-right bg-brand-50/25 font-semibold text-ink-secondary whitespace-nowrap tabular-nums">
                                  <span>
                                    {group.maxImportPrice > group.minImportPrice
                                      ? `${formatVND(group.minImportPrice)} – ${formatVND(group.maxImportPrice)}`
                                      : formatVND(importPrice)}
                                  </span>
                                  {group.docDiffPrice !== null && (
                                    <div className="text-[11px] font-semibold text-status-warning-text mt-0.5">
                                      HĐĐT: {formatVND(group.docDiffPrice)}
                                    </div>
                                  )}
                                </td>

                                {/* Kho thực nhận */}
                                <td className="py-3.5 px-2.5 align-top text-right tabular-nums whitespace-nowrap">
                                  <span className="font-mono font-bold text-ink">
                                    {group.totalThucNhan}
                                  </span>
                                  {diffPO !== 0 && (
                                    <div
                                      className={`text-[11px] font-bold mt-0.5 ${
                                        diffPO < 0 ? 'text-status-warning-text' : 'text-brand-700'
                                      }`}
                                    >
                                      {diffPO < 0 ? `Thiếu ${Math.abs(diffPO)}` : `Thừa +${diffPO}`}
                                    </div>
                                  )}
                                </td>

                                {/* SL đạt yêu cầu */}
                                <td className="py-3.5 px-2.5 align-top text-right bg-status-success-bg/35 tabular-nums whitespace-nowrap">
                                  <span className="inline-flex items-center justify-center min-w-[44px] px-2 py-0.5 rounded-lg bg-status-success-bg text-status-success-text border border-status-success-border font-mono font-bold text-xs">
                                    +{group.totalDatYC}
                                  </span>
                                </td>

                                {/* SL lỗi */}
                                <td className="py-3.5 px-2.5 align-top text-right bg-status-danger-bg/25 tabular-nums whitespace-nowrap">
                                  {group.totalLoi > 0 ? (
                                    <div className="space-y-0.5 inline-flex flex-col items-end">
                                      <span className="inline-flex items-center justify-center min-w-[36px] px-2 py-0.5 rounded-lg bg-status-danger-bg text-status-danger-text border border-status-danger-border font-mono font-bold text-xs">
                                        {group.totalLoi}
                                      </span>
                                      <span className="text-[11px] text-status-danger-text font-semibold">
                                        Loại trừ
                                      </span>
                                    </div>
                                  ) : (
                                    <span className="text-ink-subtle font-mono">0</span>
                                  )}
                                </td>

                                {/* Tồn kho phiên bản trước -> sau duyệt */}
                                <td className="py-3.5 px-2.5 align-top text-right whitespace-nowrap text-xs tabular-nums">
                                  {receipt.TrangThai === 'DaDuyet' ? (
                                    <div className="inline-flex items-center justify-end gap-1 text-ink-muted">
                                      <span>{Math.max(0, group.totalCurrStock - group.totalDatYC)}</span>
                                      <ArrowRight className="w-3 h-3 text-ink-subtle" aria-hidden="true" />
                                      <strong className="text-status-success-text">
                                        {group.totalCurrStock}
                                      </strong>
                                    </div>
                                  ) : receipt.TrangThai === 'TuChoi' ? (
                                    <span className="font-semibold text-ink-secondary">
                                      {group.totalCurrStock} máy
                                    </span>
                                  ) : (
                                    <div className="inline-flex items-center justify-end gap-1 text-ink-muted">
                                      <span>{group.totalCurrStock}</span>
                                      <ArrowRight className="w-3 h-3 text-ink-subtle" aria-hidden="true" />
                                      <strong className="text-brand-700">
                                        {group.totalCurrStock + group.totalDatYC}
                                      </strong>
                                    </div>
                                  )}
                                </td>

                                {/* Thành tiền đạt */}
                                <td className="py-3.5 pl-2.5 pr-5 align-top text-right whitespace-nowrap tabular-nums">
                                  <div className="font-bold text-status-success-text">
                                    {formatVND(group.totalAmount)}
                                  </div>
                                  {group.totalDatYC !== group.totalDat && (
                                    <div className="text-[11px] text-ink-subtle line-through">
                                      Đặt: {formatVND(group.totalOrderedAmount)}
                                    </div>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                        <tfoot>
                          <tr className="bg-surface-subtle/60 border-t border-line text-xs font-bold tabular-nums">
                            <td className="py-3 pl-5 pr-2.5 text-ink-secondary">
                              Tổng đối chiếu ({matchRows.length} biến thể SKU)
                            </td>
                            <td className="py-3 px-2.5 text-right bg-brand-50/40 text-brand-700 font-mono">
                              {po.TongSoLuongDat}
                            </td>
                            <td className="py-3 px-2.5 bg-brand-50/40" />
                            <td className="py-3 px-2.5 text-right text-ink font-mono">
                              {po.TongSoLuongThucNhan}
                            </td>
                            <td className="py-3 px-2.5 text-right bg-status-success-bg/50 text-status-success-text font-mono">
                              +{po.TongSoLuongDatYeuCau}
                            </td>
                            <td className="py-3 px-2.5 text-right bg-status-danger-bg/40 text-status-danger-text font-mono">
                              {po.TongSoLuongLoi}
                            </td>
                            <td className="py-3 px-2.5 text-right text-[11px] text-status-success-text whitespace-nowrap">
                              Chỉ cộng SL đạt
                            </td>
                            <td className="py-3 pl-2.5 pr-5 text-right font-display text-sm font-extrabold text-status-success-text whitespace-nowrap">
                              {formatVND(receipt.TongTienNhap)}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </>
                ) : (
                  /* PHIẾU NHẬP KHO TRỰC TIẾP (KHÔNG LIÊN KẾT PO — Clean tabular layout) */
                  <div>
                    {receipt.GhiChu && (
                      <div className="px-5 py-2.5 text-xs text-ink-secondary bg-surface-subtle/60 border-b border-line-subtle">
                        <FileText className="w-3.5 h-3.5 inline mr-1.5 text-ink-subtle" aria-hidden="true" />
                        Ghi chú Kho: &ldquo;{receipt.GhiChu}&rdquo;
                      </div>
                    )}

                    <div className="w-full overflow-x-auto lg:overflow-x-visible">
                      <table className="w-full text-left border-collapse text-xs sm:text-sm">
                        <thead>
                          <tr className="bg-surface-subtle/70 border-b border-line text-[11px] font-semibold text-ink-muted uppercase tracking-wider">
                            <th className="py-3 pl-5 pr-3">Sản phẩm / Phiên bản &amp; Màu sắc</th>
                            <th className="py-3 px-3 text-right whitespace-nowrap">SL nhập</th>
                            <th className="py-3 px-3 text-right whitespace-nowrap">Giá nhập</th>
                            <th className="py-3 px-3 text-right whitespace-nowrap">Giá bán &amp; Biên</th>
                            <th className="py-3 px-3 text-right whitespace-nowrap">Tồn phiên bản</th>
                            <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Thành tiền</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line-subtle">
                          {groupReceiptRowsByVersion(matchRows, { isThreeWayMatch: false }).map((group) => {
                            const currStock = group.totalCurrStock;
                            const importQty = group.totalImportQty;
                            const expectedStock = currStock + importQty;
                            const newImportPrice = group.minImportPrice;
                            const currentSellPrice = group.minSellPrice;
                            const lastImportPrice = group.maxLastImport;

                            const priceDiff = currentSellPrice - newImportPrice;
                            const marginPct =
                              currentSellPrice > 0
                                ? Math.round((priceDiff / currentSellPrice) * 100)
                                : 0;
                            const isPriceWarning = group.hasPriceWarning;

                            return (
                              <tr
                                key={group.key}
                                className="hover:bg-surface-subtle/45 transition-colors"
                              >
                                <td className="py-3.5 pl-5 pr-3 align-top">
                                  <div className="flex items-start gap-2.5">
                                    <div className="w-10 h-10 rounded-lg bg-surface-subtle overflow-hidden shrink-0 flex items-center justify-center p-0.5">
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
                                    <div className="min-w-0 space-y-1.5">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <p className="font-semibold text-ink">{group.TenSanPham}</p>
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 text-[11px] font-semibold">
                                          <HardDrive className="w-3 h-3" aria-hidden="true" />
                                          {group.DungLuong}
                                        </span>
                                      </div>
                                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                        {group.variants.map((v, vIdx) => (
                                          <span
                                            key={v.MaChiTietNhap || `${v.MaBienThe || v.MaSanPham}-${vIdx}`}
                                            title={`SKU: ${v.MaSKU || 'N/A'} | SL nhập: +${v.importQty} | Giá nhập: ${formatVND(v.importPrice)} | Tồn: ${v.currStock}`}
                                            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-surface-subtle text-ink-secondary border border-line font-semibold"
                                          >
                                            <span className={`w-2 h-2 rounded-full shrink-0 ${getColorDotClass(v.validMauSac)}`} />
                                            <span>{v.validMauSac}</span>
                                            <span className="font-mono text-brand-700 font-bold tabular-nums">
                                              +{v.importQty}
                                            </span>
                                          </span>
                                        ))}
                                      </div>
                                    </div>
                                  </div>
                                </td>
                                <td className="py-3.5 px-3 align-top text-right tabular-nums">
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-brand-50 text-brand-700 border border-brand-200 font-mono font-bold text-xs">
                                    +{importQty}
                                  </span>
                                </td>
                                <td className="py-3.5 px-3 align-top text-right whitespace-nowrap tabular-nums">
                                  <p className="font-bold text-status-success-text">
                                    {group.maxImportPrice > group.minImportPrice
                                      ? `${formatVND(group.minImportPrice)} – ${formatVND(group.maxImportPrice)}`
                                      : formatVND(newImportPrice)}
                                  </p>
                                  {lastImportPrice > 0 && (
                                    <p className="text-[11px] text-ink-muted">Gần nhất: {formatVND(lastImportPrice)}</p>
                                  )}
                                </td>
                                <td className="py-3.5 px-3 align-top text-right whitespace-nowrap tabular-nums">
                                  <p className="font-semibold text-ink">
                                    {currentSellPrice > 0
                                      ? group.maxSellPrice > group.minSellPrice
                                        ? `${formatVND(group.minSellPrice)} – ${formatVND(group.maxSellPrice)}`
                                        : formatVND(currentSellPrice)
                                      : 'Chưa niêm yết'}
                                  </p>
                                  {currentSellPrice > 0 && (
                                    <p className={`text-[11px] font-semibold inline-flex items-center gap-1 ${isPriceWarning ? 'text-status-danger-text' : 'text-status-success-text'}`}>
                                      {isPriceWarning ? (
                                        <>
                                          <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                                          Giá nhập ≥ Giá bán
                                        </>
                                      ) : (
                                        <>Biên gộp ~{marginPct}%</>
                                      )}
                                    </p>
                                  )}
                                </td>
                                <td className="py-3.5 px-3 align-top text-right whitespace-nowrap text-xs tabular-nums">
                                  {receipt.TrangThai === 'DaDuyet' ? (
                                    <span className="inline-flex items-center gap-1 text-ink-muted">
                                      {Math.max(0, currStock - importQty)}
                                      <ArrowRight className="w-3 h-3" aria-hidden="true" />
                                      <strong className="text-status-success-text">{currStock}</strong>
                                    </span>
                                  ) : receipt.TrangThai === 'TuChoi' ? (
                                    <span className="font-semibold text-ink-secondary">{currStock} máy</span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 text-ink-muted">
                                      {currStock}
                                      <ArrowRight className="w-3 h-3" aria-hidden="true" />
                                      <strong className="text-brand-700">{expectedStock}</strong>
                                    </span>
                                  )}
                                </td>
                                <td className="py-3.5 pl-3 pr-5 align-top text-right font-bold text-status-success-text whitespace-nowrap tabular-nums">
                                  {formatVND(group.totalAmount)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                        <tfoot>
                          <tr className="bg-surface-subtle/60 border-t border-line tabular-nums">
                            <td colSpan={5} className="py-3 pl-5 pr-3 text-right text-xs font-semibold text-ink-secondary">
                              Tổng giá trị phiếu nhập:
                            </td>
                            <td className="py-3 pl-3 pr-5 text-right font-display text-sm font-extrabold text-status-success-text whitespace-nowrap">
                              {formatVND(receipt.TongTienNhap)}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>
                )}
              </article>
            );
          })}

          {filteredImports.length > 0 && (
            <div className="bg-surface-card border border-line rounded-2xl overflow-hidden">
              <Pagination
                currentPage={currentPage}
                totalPages={totalImportPages}
                totalItems={filteredImports.length}
                itemsPerPage={ITEMS_PER_PAGE}
                onPageChange={setCurrentPage}
              />
            </div>
          )}
        </div>
      )}

      {/* Modal popup nhập lý do từ chối phiếu nhập kho */}
      {rejectModal && (() => {
        const targetItem = rejectModal;
        const processKey = `import_${targetItem.MaPhieuNhap}`;
        const isSubmitting = Boolean(processingMap[processKey]);
        const targetCode = `#PN${String(targetItem.MaPhieuNhap).padStart(4, '0')}`;
        const poInfo = targetItem.DonDatHang;
        const variantRows =
          poInfo?.ChiTietDoiChieu?.length > 0
            ? poInfo.ChiTietDoiChieu
            : targetItem.ChiTiet || [];
        const presetReasons = [
          'Số lượng kiểm đếm không khớp hóa đơn / chứng từ NCC',
          'Chứng từ hóa đơn NCC bị mờ, thiếu thông tin hoặc sai lệch',
          'Đơn giá nhập hoặc biến thể SKU chưa chính xác',
          'Yêu cầu Kho kiểm tra lại hàng đạt chuẩn và hàng lỗi',
        ];

        return createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/55 animate-backdrop-in"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reject-modal-title"
            onClick={() => {
              if (!isSubmitting) {
                setRejectModal(null);
              }
            }}
          >
            <div
              className="w-full max-w-md bg-surface-card rounded-2xl shadow-modal overflow-hidden animate-modal-in"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-5 py-4 border-b border-line bg-status-danger-bg/60">
                <div className="flex items-center gap-2 text-status-danger-text">
                  <AlertCircle className="w-5 h-5 shrink-0 text-status-danger" aria-hidden="true" />
                  <h3 id="reject-modal-title" className="font-display font-bold text-ink text-sm sm:text-base">
                    Từ chối phiếu nhập kho {targetCode}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!isSubmitting) {
                      setRejectModal(null);
                    }
                  }}
                  disabled={isSubmitting}
                  className="p-1.5 rounded-lg text-ink-subtle hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
                  aria-label="Đóng"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs sm:text-sm">
                <div className="p-3.5 rounded-xl bg-surface-subtle/75 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <p className="font-bold text-ink">
                      {targetItem.TenNhaSanXuat || poInfo?.TenNhaCungCap || 'Nhà cung cấp đối tác'}
                    </p>
                    {poInfo?.MaPO && (
                      <span className="px-2 py-0.5 rounded bg-brand-50 border border-brand-200 font-mono text-[11px] font-bold text-brand-700">
                        {poInfo.MaPO}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary pt-1.5 border-t border-line-subtle tabular-nums">
                    <span>
                      Số biến thể: <strong className="text-ink">{variantRows.length} SKU</strong>
                    </span>
                    <span>
                      Giá trị phiếu:{' '}
                      <strong className="text-status-success-text">
                        {formatVND(targetItem.TongTienNhap)}
                      </strong>
                    </span>
                  </div>
                  <p className="text-[11px] text-ink-muted">
                    Tồn kho hiện tại sẽ được giữ nguyên; thông báo lý do từ chối sẽ gửi về Nhân viên Kho để kiểm tra lại.
                  </p>
                </div>

                <div>
                  <label htmlFor="reject-reason-input" className="block font-semibold text-ink-secondary mb-1.5">
                    Lý do từ chối <span className="text-status-danger">*</span>
                  </label>
                  <textarea
                    id="reject-reason-input"
                    rows={3}
                    value={rejectReason}
                    onChange={(e) => {
                      setRejectReason(e.target.value);
                      if (rejectError) setRejectError('');
                    }}
                    placeholder="Nhập lý do từ chối phiếu nhập để Nhân viên Kho kiểm đếm / lập lại phiếu..."
                    className={`w-full p-3 rounded-xl border text-xs sm:text-sm text-ink placeholder-ink-subtle focus:outline-none focus:ring-2 transition-colors resize-none ${
                      rejectError
                        ? 'border-status-danger focus:ring-status-danger/20 bg-status-danger-bg/30'
                        : 'border-line focus:border-brand-600 focus:ring-brand-600/15 bg-surface-card'
                    }`}
                    disabled={isSubmitting}
                    autoFocus
                  />
                  {rejectError && (
                    <p className="text-xs text-status-danger-text font-medium mt-1">{rejectError}</p>
                  )}
                </div>

                <div>
                  <p className="text-[11px] font-semibold text-ink-muted mb-1.5">Gợi ý nhanh:</p>
                  <div className="flex flex-wrap gap-1.5">
                    {presetReasons.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setRejectReason(preset);
                          if (rejectError) setRejectError('');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-surface-subtle hover:bg-surface-hover text-ink-secondary text-[11px] font-medium transition-colors cursor-pointer text-left"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 bg-canvas border-t border-line-subtle">
                <button
                  type="button"
                  onClick={() => setRejectModal(null)}
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-xl border border-line bg-surface-card text-xs font-semibold text-ink-secondary hover:bg-surface-subtle transition-colors cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={async () => {
                    if (!rejectReason.trim()) {
                      setRejectError('Vui lòng nhập lý do từ chối');
                      return;
                    }
                    const targetReceipt = rejectModal;
                    const reasonToReject = rejectReason.trim();
                    setRejectModal(null);
                    await handleImportDecision(targetReceipt, 'Reject', reasonToReject);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-status-danger hover:bg-status-danger-strong text-white text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {processingMap[processKey] === 'Reject' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>Xác nhận từ chối</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        );
      })()}

      {/* Modal Xem & In Chứng từ giao hàng / Hóa đơn điện tử NCC */}
      {eDocModal &&
        createPortal(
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
              aria-labelledby="admin-view-edoc-modal-title"
              onClick={(e) => e.stopPropagation()}
              className="sz-edoc-print-modal bg-surface-card rounded-2xl border border-line shadow-modal w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-modal-in"
            >
              {/* Toolbar Modal (ẩn khi in) */}
              <div className="sz-edoc-no-print px-5 sm:px-6 py-3.5 bg-ink text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <h3
                    id="admin-view-edoc-modal-title"
                    className="font-display text-sm sm:text-base font-bold truncate"
                  >
                    Chứng từ điện tử NCC — {eDocModal.MaPO}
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
                      onClick={() =>
                        openInvoiceLightbox({
                          url: formatImageUrl(eDocModal.TepDinhKemUrl),
                          title: `Tệp đính kèm gốc — ${eDocModal.MaPO}`,
                          subtitle: `${eDocModal.TenNhaCungCap} · Số HĐĐT: ${eDocModal.SoHoaDonNCC}`,
                        })
                      }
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
                          {eDocModal.DanhSachHangGiao.map((item, idx) => (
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
        )}

      {/* Lightbox xem chứng từ (Ảnh & PDF) Hóa đơn NCC (Dữ liệu cũ hoặc tệp đính kèm) */}
      {invoiceLightbox &&
        (() => {
          const isPdf = isPdfDocumentUrl(invoiceLightbox.url);

          return createPortal(
            <div
              className="fixed inset-0 z-[60] bg-ink/85 flex items-center justify-center p-4 animate-backdrop-in"
              onClick={() => {
                setInvoiceLightbox(null);
                setIsLightboxZoomed(false);
                setLightboxImageError(false);
              }}
            >
              <div
                role="dialog"
                aria-modal="true"
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-5xl bg-surface-card rounded-2xl shadow-modal overflow-hidden flex flex-col max-h-[92vh]"
              >
                <div className="px-5 py-3.5 bg-ink text-white flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h4 className="font-display font-bold text-sm sm:text-base truncate flex items-center gap-2">
                      {isPdf ? (
                        <FileText className="w-4 h-4 text-status-danger shrink-0" aria-hidden="true" />
                      ) : (
                        <ImageIcon className="w-4 h-4 text-brand-300 shrink-0" aria-hidden="true" />
                      )}
                      {invoiceLightbox.title}
                    </h4>
                    {invoiceLightbox.subtitle && (
                      <p className="text-xs text-white/75 truncate mt-0.5">
                        {invoiceLightbox.subtitle}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!isPdf && !lightboxImageError && (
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
                    )}
                    <a
                      href={invoiceLightbox.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{isPdf ? 'Mở PDF tab mới' : 'Mở ảnh gốc'}</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setInvoiceLightbox(null);
                        setIsLightboxZoomed(false);
                        setLightboxImageError(false);
                      }}
                      className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                      aria-label="Đóng trình xem chứng từ"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-auto bg-ink p-4 flex flex-col items-center justify-center">
                  {isPdf ? (
                    <div className="w-full flex flex-col gap-3">
                      <div className="w-full h-[70vh] min-h-[420px] rounded-xl overflow-hidden border border-white/15 bg-surface-card">
                        <iframe
                          src={invoiceLightbox.url}
                          title={invoiceLightbox.title}
                          className="w-full h-full border-0"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2 flex-wrap text-xs text-white/75 px-1">
                        <span>
                          Tệp chứng từ định dạng PDF — nếu trình duyệt chặn xem nhúng hoặc không hiển thị, vui lòng bấm &ldquo;Mở PDF tab mới&rdquo;.
                        </span>
                        <a
                          href={invoiceLightbox.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 font-semibold text-brand-300 hover:text-brand-200 hover:underline"
                        >
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Mở PDF tab mới</span>
                        </a>
                      </div>
                    </div>
                  ) : lightboxImageError ? (
                    <div className="py-16 px-6 text-center space-y-3 text-white/75">
                      <FileText className="w-12 h-12 text-white/45 mx-auto" aria-hidden="true" />
                      <p className="text-sm font-semibold text-white">
                        Không thể hiển thị trực tiếp tệp chứng từ này dưới dạng ảnh
                      </p>
                      <p className="text-xs text-white/60">
                        Tệp có thể bị lỗi hoặc thuộc định dạng khác. Bạn có thể mở trực tiếp ở tab mới để kiểm tra.
                      </p>
                      <a
                        href={invoiceLightbox.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Mở chứng từ ở tab mới</span>
                      </a>
                    </div>
                  ) : (
                    <img
                      src={invoiceLightbox.url}
                      alt={invoiceLightbox.title}
                      onClick={() => setIsLightboxZoomed((prev) => !prev)}
                      onError={() => setLightboxImageError(true)}
                      title={isLightboxZoomed ? 'Bấm để thu gọn' : 'Bấm để phóng to'}
                      className={`rounded-lg transition-transform duration-200 ${
                        isLightboxZoomed
                          ? 'w-auto max-w-none scale-125 sm:scale-150 origin-top cursor-zoom-out my-8'
                          : 'max-w-full max-h-[75vh] object-contain cursor-zoom-in'
                      }`}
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

export default AdminAdjustmentsPage;
