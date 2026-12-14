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
  const cleanPath = trimmed.split('?')[0].split('#')[0];
  return cleanPath.endsWith('.pdf');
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
  const [isLightboxZoomed, setIsLightboxZoomed] = useState(false);
  const [lightboxImageError, setLightboxImageError] = useState(false);

  // Khóa cuộn nền khi modal hoặc lightbox đang mở
  const hasOpenModal = Boolean(rejectModal || invoiceLightbox);
  useEffect(() => {
    if (!hasOpenModal) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [hasOpenModal]);

  // Đóng modal / lightbox khi bấm ESC
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (invoiceLightbox) {
        setInvoiceLightbox(null);
        setIsLightboxZoomed(false);
        setLightboxImageError(false);
      } else if (rejectModal && !processingMap[`import_${rejectModal.MaPhieuNhap}`]) {
        setRejectModal(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [rejectModal, invoiceLightbox, processingMap]);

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
      const invoiceNo = String(
        item.SoHoaDonNCC || item.DonDatHang?.SoHoaDonNCC || ''
      ).toLowerCase();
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
            Đối chiếu 3 chứng từ (Đơn đặt hàng · Hóa đơn NCC · Biên bản kiểm đếm Kho), kiểm tra phân loại SKU và biên giá trước khi cộng tồn kho.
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

                      {/* Chứng từ 2: Hóa đơn / Chứng từ NCC */}
                      <div className="p-4 sm:p-5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-ink">
                            <Truck className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                            2. Hóa đơn &amp; Chứng từ NCC
                          </span>
                        </div>
                        <div className="text-xs text-ink-secondary space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-ink-muted">Số hóa đơn NCC:</span>
                            <span className="inline-flex items-center gap-1 font-mono font-bold text-ink bg-surface-card px-2 py-0.5 rounded border border-line">
                              <Receipt className="w-3 h-3 text-brand-600" aria-hidden="true" />
                              {po.SoHoaDonNCC || 'Chưa có'}
                            </span>
                          </div>

                          {(po.AnhHoaDonNCC || receipt.AnhHoaDonNCC) ? (() => {
                            const invoiceUrl = formatImageUrl(po.AnhHoaDonNCC || receipt.AnhHoaDonNCC);
                            const isPdf = isPdfDocumentUrl(invoiceUrl);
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

                    {/* BẢNG ĐỐI CHIẾU CHI TIẾT 3 BÊN THEO TỪNG BIẾN THỂ SKU (Edge-to-edge, right-aligned tabular numbers) */}
                    <div className="w-full overflow-x-auto xl:overflow-x-visible">
                      <table className="w-full text-left border-collapse text-xs sm:text-sm">
                        <thead>
                          <tr className="bg-surface-subtle/70 border-b border-line text-[11px] font-semibold text-ink-muted uppercase tracking-wider">
                            <th className="py-3 pl-5 pr-2.5">
                              Biến thể SKU &amp; Đối chiếu giá bán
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
                              Tồn biến thể
                            </th>
                            <th className="py-3 pl-2.5 pr-5 text-right whitespace-nowrap">
                              Thành tiền đạt
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line-subtle">
                          {matchRows.map((prod, idx) => {
                            const currStock = Number(prod.TonKhoHienTai) || 0;
                            const dat = Number(prod.SoLuongDat) || 0;
                            const thucNhan = Number(prod.SoLuongThucNhan) || 0;
                            const datYC = Number(prod.SoLuongDatYeuCau) || 0;
                            const loi = Number(prod.SoLuongLoi) || 0;
                            const importPrice = Number(prod.DonGiaNhap) || 0;
                            const sellPrice = Number(prod.GiaBan) || 0;
                            const isPriceWarning =
                              sellPrice > 0 && importPrice >= sellPrice;
                            const diffPO = thucNhan - dat;

                            const validMauSac =
                              prod.MauSac && String(prod.MauSac).trim()
                                ? String(prod.MauSac).trim()
                                : 'Mặc định';
                            const validDungLuong =
                              prod.DungLuong && String(prod.DungLuong).trim()
                                ? String(prod.DungLuong).trim()
                                : 'Tiêu chuẩn';

                            return (
                              <tr
                                key={prod.MaCT || `${prod.MaBienThe}-${idx}`}
                                className="hover:bg-surface-subtle/45 transition-colors"
                              >
                                <td className="py-3.5 pl-5 pr-2.5">
                                  <div className="flex items-start gap-2.5">
                                    <div className="w-10 h-10 rounded-lg bg-surface-subtle overflow-hidden shrink-0 flex items-center justify-center p-0.5">
                                      {prod.Anh ? (
                                        <img
                                          src={formatImageUrl(prod.Anh)}
                                          alt={prod.TenSanPham}
                                          className="w-full h-full object-contain"
                                        />
                                      ) : (
                                        <Smartphone className="w-4 h-4 text-ink-subtle" aria-hidden="true" />
                                      )}
                                    </div>
                                    <div className="min-w-0 space-y-1">
                                      <p className="font-semibold text-ink leading-snug">
                                        {prod.TenSanPham}
                                      </p>
                                      <div className="flex flex-wrap items-center gap-1 text-[11px]">
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface-subtle text-ink-secondary font-semibold">
                                          <span
                                            className={`w-2 h-2 rounded-full ${getColorDotClass(
                                              validMauSac
                                            )}`}
                                          />
                                          {validMauSac}
                                        </span>
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 font-semibold">
                                          <HardDrive className="w-3 h-3" aria-hidden="true" />
                                          {validDungLuong}
                                        </span>
                                        {prod.MaSKU && (
                                          <span className="px-1.5 py-0.5 rounded bg-surface-subtle font-mono text-[11px] font-bold text-ink-secondary">
                                            {prod.MaSKU}
                                          </span>
                                        )}
                                      </div>
                                      {sellPrice > 0 && (
                                        <p
                                          className={`text-[11px] tabular-nums ${
                                            isPriceWarning
                                              ? 'text-status-danger-text font-bold'
                                              : 'text-ink-muted font-medium'
                                          }`}
                                        >
                                          Giá bán: {formatVND(sellPrice)}
                                          {isPriceWarning
                                            ? ' (Cảnh báo: Giá nhập ≥ Giá bán!)'
                                            : ` (Biên ~${Math.round(
                                                ((sellPrice - importPrice) / sellPrice) *
                                                  100
                                              )}%)`}
                                        </p>
                                      )}
                                    </div>
                                  </div>
                                </td>

                                {/* PO đặt */}
                                <td className="py-3.5 px-2.5 text-right bg-brand-50/25 font-mono font-bold text-brand-700 tabular-nums whitespace-nowrap">
                                  {dat}
                                </td>

                                {/* Đơn giá PO */}
                                <td className="py-3.5 px-2.5 text-right bg-brand-50/25 font-semibold text-ink-secondary whitespace-nowrap tabular-nums">
                                  {formatVND(importPrice)}
                                </td>

                                {/* Kho thực nhận */}
                                <td className="py-3.5 px-2.5 text-right tabular-nums whitespace-nowrap">
                                  <span className="font-mono font-bold text-ink">
                                    {thucNhan}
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
                                <td className="py-3.5 px-2.5 text-right bg-status-success-bg/35 tabular-nums whitespace-nowrap">
                                  <span className="inline-flex items-center justify-center min-w-[44px] px-2 py-0.5 rounded-lg bg-status-success-bg text-status-success-text border border-status-success-border font-mono font-bold text-xs">
                                    +{datYC}
                                  </span>
                                </td>

                                {/* SL lỗi */}
                                <td className="py-3.5 px-2.5 text-right bg-status-danger-bg/25 tabular-nums whitespace-nowrap">
                                  {loi > 0 ? (
                                    <div className="space-y-0.5 inline-flex flex-col items-end">
                                      <span className="inline-flex items-center justify-center min-w-[36px] px-2 py-0.5 rounded-lg bg-status-danger-bg text-status-danger-text border border-status-danger-border font-mono font-bold text-xs">
                                        {loi}
                                      </span>
                                      <span className="text-[11px] text-status-danger-text font-semibold">
                                        Loại trừ
                                      </span>
                                    </div>
                                  ) : (
                                    <span className="text-ink-subtle font-mono">0</span>
                                  )}
                                </td>

                                {/* Tồn kho biến thể trước -> sau duyệt */}
                                <td className="py-3.5 px-2.5 text-right whitespace-nowrap text-xs tabular-nums">
                                  {receipt.TrangThai === 'DaDuyet' ? (
                                    <div className="inline-flex items-center justify-end gap-1 text-ink-muted">
                                      <span>{Math.max(0, currStock - datYC)}</span>
                                      <ArrowRight className="w-3 h-3 text-ink-subtle" aria-hidden="true" />
                                      <strong className="text-status-success-text">
                                        {currStock}
                                      </strong>
                                    </div>
                                  ) : receipt.TrangThai === 'TuChoi' ? (
                                    <span className="font-semibold text-ink-secondary">
                                      {currStock} máy
                                    </span>
                                  ) : (
                                    <div className="inline-flex items-center justify-end gap-1 text-ink-muted">
                                      <span>{currStock}</span>
                                      <ArrowRight className="w-3 h-3 text-ink-subtle" aria-hidden="true" />
                                      <strong className="text-brand-700">
                                        {currStock + datYC}
                                      </strong>
                                    </div>
                                  )}
                                </td>

                                {/* Thành tiền đạt */}
                                <td className="py-3.5 pl-2.5 pr-5 text-right whitespace-nowrap tabular-nums">
                                  <div className="font-bold text-status-success-text">
                                    {formatVND(datYC * importPrice)}
                                  </div>
                                  {datYC !== dat && (
                                    <div className="text-[11px] text-ink-subtle line-through">
                                      Đặt: {formatVND(dat * importPrice)}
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
                            <th className="py-3 pl-5 pr-3">Biến thể SKU</th>
                            <th className="py-3 px-3 text-right whitespace-nowrap">SL nhập</th>
                            <th className="py-3 px-3 text-right whitespace-nowrap">Giá nhập</th>
                            <th className="py-3 px-3 text-right whitespace-nowrap">Giá bán &amp; Biên</th>
                            <th className="py-3 px-3 text-right whitespace-nowrap">Tồn biến thể</th>
                            <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Thành tiền</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line-subtle">
                          {matchRows.map((prod, idx) => {
                            const currStock = Number(prod.TonKhoHienTai) || 0;
                            const importQty = Number(prod.SoLuongNhap) || 0;
                            const expectedStock = currStock + importQty;
                            const newImportPrice = Number(prod.DonGiaNhap) || 0;
                            const currentSellPrice = Number(prod.GiaBan ?? prod.Gia) || 0;
                            const lastImportPrice = Number(prod.GiaNhapGanNhat) || 0;

                            const validDungLuong =
                              prod.DungLuong && String(prod.DungLuong).trim()
                                ? String(prod.DungLuong).trim()
                                : 'Tiêu chuẩn';
                            const validMauSac =
                              prod.MauSac && String(prod.MauSac).trim()
                                ? String(prod.MauSac).trim()
                                : 'Mặc định';

                            const priceDiff = currentSellPrice - newImportPrice;
                            const marginPct =
                              currentSellPrice > 0
                                ? Math.round((priceDiff / currentSellPrice) * 100)
                                : 0;
                            const isPriceWarning =
                              currentSellPrice > 0 && newImportPrice >= currentSellPrice;

                            return (
                              <tr
                                key={prod.MaChiTietNhap || `${prod.MaBienThe || prod.MaSanPham}-${idx}`}
                                className="hover:bg-surface-subtle/45 transition-colors"
                              >
                                <td className="py-3.5 pl-5 pr-3">
                                  <div className="flex items-start gap-2.5">
                                    <div className="w-10 h-10 rounded-lg bg-surface-subtle overflow-hidden shrink-0 flex items-center justify-center p-0.5">
                                      {prod.Anh ? (
                                        <img
                                          src={formatImageUrl(prod.Anh)}
                                          alt={prod.TenSanPham}
                                          className="w-full h-full object-contain"
                                        />
                                      ) : (
                                        <Smartphone className="w-4 h-4 text-ink-subtle" aria-hidden="true" />
                                      )}
                                    </div>
                                    <div className="min-w-0 space-y-1">
                                      <p className="font-semibold text-ink">{prod.TenSanPham}</p>
                                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface-subtle text-ink-secondary font-semibold">
                                          <span className={`w-2 h-2 rounded-full shrink-0 ${getColorDotClass(validMauSac)}`} />
                                          {validMauSac}
                                        </span>
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 font-semibold">
                                          <HardDrive className="w-3 h-3" aria-hidden="true" />
                                          {validDungLuong}
                                        </span>
                                        {prod.MaSKU && (
                                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-surface-subtle font-mono text-[11px] font-bold text-ink-secondary">
                                            <Barcode className="w-3 h-3 text-ink-subtle" aria-hidden="true" />
                                            {prod.MaSKU}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                </td>
                                <td className="py-3.5 px-3 text-right tabular-nums">
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-brand-50 text-brand-700 border border-brand-200 font-mono font-bold text-xs">
                                    +{importQty}
                                  </span>
                                </td>
                                <td className="py-3.5 px-3 text-right whitespace-nowrap tabular-nums">
                                  <p className="font-bold text-status-success-text">{formatVND(newImportPrice)}</p>
                                  {lastImportPrice > 0 && (
                                    <p className="text-[11px] text-ink-muted">Gần nhất: {formatVND(lastImportPrice)}</p>
                                  )}
                                </td>
                                <td className="py-3.5 px-3 text-right whitespace-nowrap tabular-nums">
                                  <p className="font-semibold text-ink">
                                    {currentSellPrice > 0 ? formatVND(currentSellPrice) : 'Chưa niêm yết'}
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
                                <td className="py-3.5 px-3 text-right whitespace-nowrap text-xs tabular-nums">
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
                                <td className="py-3.5 pl-3 pr-5 text-right font-bold text-status-success-text whitespace-nowrap tabular-nums">
                                  {formatVND(importQty * newImportPrice)}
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

      {/* Lightbox xem chứng từ (Ảnh & PDF) Hóa đơn NCC */}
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
