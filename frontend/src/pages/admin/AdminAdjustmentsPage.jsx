import { useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Link, useSearchParams } from 'react-router-dom';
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
  TrendingUp,
  TrendingDown,
  Minus,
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
        className="w-11 h-11 rounded-lg bg-rose-50 border border-rose-200 text-rose-600 flex flex-col items-center justify-center shrink-0 cursor-pointer hover:bg-rose-100 transition-colors"
        title="Xem chứng từ PDF"
      >
        <FileText className="w-4 h-4" />
        <span className="text-[9px] font-extrabold leading-none mt-0.5">PDF</span>
      </button>
    );
  }

  if (!url || imgError) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="w-11 h-11 rounded-lg bg-slate-100 border border-cyan-200 text-slate-400 flex items-center justify-center shrink-0 cursor-pointer hover:bg-slate-200/70 transition-colors"
        title="Xem chứng từ"
      >
        <ImageIcon className="w-4 h-4" />
      </button>
    );
  }

  return (
    <img
      src={url}
      alt={alt}
      onClick={onClick}
      onError={() => setImgError(true)}
      className="w-11 h-11 rounded-lg object-cover border border-cyan-300 cursor-pointer hover:opacity-90 transition-opacity shrink-0"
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
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
        Đã phê duyệt
      </span>
    );
  }
  if (status === 'TuChoi') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
        <XCircle className="w-3.5 h-3.5 text-rose-600" />
        Đã từ chối
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
      <Clock className="w-3.5 h-3.5 text-amber-600 animate-pulse" />
      Chờ duyệt
    </span>
  );
};

const AdminAdjustmentsPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialView = searchParams.get('tab') === 'adjustments' ? 'adjustments' : 'imports';

  const [activeView, setActiveView] = useState(initialView); // 'imports' | 'adjustments'
  const [imports, setImports] = useState([]);
  const [adjustments, setAdjustments] = useState([]);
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

  // Đóng modal / lightbox khi bấm ESC
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (invoiceLightbox) {
        setInvoiceLightbox(null);
        setIsLightboxZoomed(false);
        setLightboxImageError(false);
      } else if (rejectModal) {
        setRejectModal(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [rejectModal, invoiceLightbox]);

  const openInvoiceLightbox = ({ url, title, subtitle }) => {
    setIsLightboxZoomed(false);
    setLightboxImageError(false);
    setInvoiceLightbox({ url, title, subtitle });
  };

  const openRejectModal = (item, type = 'adjust') => {
    setRejectModal({ type, item });
    setRejectReason('');
    setRejectError('');
  };

  // Cập nhật URL search param khi đổi tab
  const handleSwitchView = (view) => {
    setActiveView(view);
    setStatusFilter('ALL');
    setSearchParams(view === 'adjustments' ? { tab: 'adjustments' } : {});
  };

  // Fetch cả phiếu nhập kho và phiếu điều chỉnh kho
  const fetchAllData = useCallback(async ({ silent = false } = {}) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const fetchImportsPromise = api
        .get('/admin/inventory/imports')
        .catch(async (err) => {
          if (err.response?.status === 404) {
            return api.get('/warehouse/inventory/import-receipts');
          }
          throw err;
        })
        .catch(() => ({ data: { data: [] } }));

      const fetchAdjustmentsPromise = api
        .get('/warehouse/inventory/adjust-requests')
        .catch((err) => {
          if (err.response?.status === 404) {
            return { data: { data: [] } };
          }
          throw err;
        })
        .catch(() => ({ data: { data: [] } }));

      const [importsRes, adjRes] = await Promise.all([
        fetchImportsPromise,
        fetchAdjustmentsPromise,
      ]);

      const importRows = Array.isArray(importsRes.data?.data) ? importsRes.data.data : [];
      const adjRows = Array.isArray(adjRes.data?.data) ? adjRes.data.data : [];

      setImports(importRows);
      setAdjustments(adjRows);
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        'Không thể tải dữ liệu duyệt kho từ máy chủ';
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

  // Thống kê phiếu điều chỉnh kho
  const adjustStats = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;

    adjustments.forEach((item) => {
      if (item.TrangThai === 'DaDuyet') approved++;
      else if (item.TrangThai === 'TuChoi') rejected++;
      else pending++;
    });

    return {
      total: adjustments.length,
      pending,
      approved,
      rejected,
    };
  }, [adjustments]);

  // Thống kê theo tab đang chọn
  const activeStats = activeView === 'imports' ? importStats : adjustStats;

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

  // Lọc danh sách phiếu điều chỉnh kho
  const filteredAdjustments = useMemo(() => {
    const keyword = searchTerm.trim().toLowerCase();

    return adjustments.filter((item) => {
      if (statusFilter !== 'ALL' && item.TrangThai !== statusFilter) {
        return false;
      }

      if (!keyword) return true;

      const idStr = String(item.MaPhieuAdjust || '');
      const adjCode = `#adj${String(item.MaPhieuAdjust || '').padStart(4, '0')}`;
      const prodName = String(item.TenSanPham || '').toLowerCase();
      const color = String(item.MauSac || '').toLowerCase();
      const storage = String(item.DungLuong || '').toLowerCase();
      const sku = String(item.MaSKU || '').toLowerCase();
      const btId = String(item.MaBienThe || '');
      const prodId = String(item.MaSanPham || '');
      const reason = String(item.LyDoGiaiTrinh || '').toLowerCase();
      const staff = String(item.NguoiTaoKho || '').toLowerCase();

      return (
        idStr.includes(keyword) ||
        adjCode.includes(keyword) ||
        prodName.includes(keyword) ||
        color.includes(keyword) ||
        storage.includes(keyword) ||
        sku.includes(keyword) ||
        btId.includes(keyword) ||
        prodId.includes(keyword) ||
        reason.includes(keyword) ||
        staff.includes(keyword)
      );
    });
  }, [adjustments, statusFilter, searchTerm]);

  // Reset về trang 1 khi đổi tab, bộ lọc hoặc từ khóa tìm kiếm
  useEffect(() => {
    setCurrentPage(1);
  }, [activeView, statusFilter, searchTerm]);

  const totalImportPages = Math.ceil(filteredImports.length / ITEMS_PER_PAGE) || 1;
  const paginatedImports = useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredImports.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredImports, currentPage]);

  const totalAdjustPages = Math.ceil(filteredAdjustments.length / ITEMS_PER_PAGE) || 1;
  const paginatedAdjustments = useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredAdjustments.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredAdjustments, currentPage]);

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

  // 2. Phê duyệt / Từ chối Phiếu Báo Lệch Kho: PUT /api/v1/admin/inventory/adjustments/:id/approve
  const handleAdjustDecision = async (item, hanhDong, lyDoTuChoi = '') => {
    const adjustmentId = item.MaPhieuAdjust;
    const processKey = `adjust_${adjustmentId}`;
    if (processingMap[processKey]) return;

    setProcessingMap((prev) => ({ ...prev, [processKey]: hanhDong }));

    try {
      const payload = { hanhDong };
      if (hanhDong === 'Reject' && lyDoTuChoi) {
        payload.lyDoTuChoi = lyDoTuChoi;
      }

      const res = await api.put(
        `/admin/inventory/adjustments/${adjustmentId}/approve`,
        payload
      );
      const updated = res.data?.data;

      setAdjustments((prev) =>
        prev.map((row) => {
          if (row.MaPhieuAdjust !== adjustmentId) return row;
          if (!updated) {
            return {
              ...row,
              TrangThai: hanhDong === 'Approve' ? 'DaDuyet' : 'TuChoi',
              LyDoTuChoi: lyDoTuChoi || row.LyDoTuChoi,
            };
          }
          return {
            ...row,
            ...updated,
            LyDoTuChoi: updated.LyDoTuChoi || lyDoTuChoi || row.LyDoTuChoi,
            TonKhoHeThong:
              updated.TonKhoMoi !== undefined
                ? Number(updated.TonKhoMoi)
                : updated.TonKhoHienTai !== undefined
                ? Number(updated.TonKhoHienTai)
                : row.TonKhoHeThong,
          };
        })
      );

      if (hanhDong === 'Approve') {
        const newStock =
          updated?.TonKhoMoi ?? updated?.TonKhoHienTai ?? item.SoLuongThucTe;
        toast.success(
          res.data?.message ||
            `Đã phê duyệt phiếu #ADJ${String(adjustmentId).padStart(4, '0')} — Tồn kho biến thể cập nhật thành ${newStock}`,
          { id: `adjust-approve-${adjustmentId}`, duration: 4000 }
        );
      } else {
        toast.success(
          res.data?.message ||
            `Đã từ chối phiếu #ADJ${String(adjustmentId).padStart(4, '0')} — Giữ nguyên tồn kho hiện tại`,
          { id: `adjust-reject-${adjustmentId}`, duration: 4000 }
        );
      }

      fetchAllData({ silent: true });
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        (hanhDong === 'Approve'
          ? 'Không thể phê duyệt phiếu điều chỉnh kho'
          : 'Không thể từ chối phiếu điều chỉnh kho');
      toast.error(msg, { id: `adjust-err-${adjustmentId}` });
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
    <div className="flex-1 p-4 sm:p-6 space-y-6 overflow-auto max-w-7xl mx-auto w-full">
      {/* ── Top Action Bar ── */}
      <div className="flex items-center justify-between gap-2.5 flex-wrap">
        <div>
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
            Cổng Phê duyệt Nhập kho &amp; Điều chỉnh Lệch kho theo Biến thể SKU
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Đối chiếu chính xác <strong>Màu sắc</strong>, <strong>Dung lượng</strong> và so sánh{' '}
            <strong>Giá nhập lô mới</strong> với <strong>Giá bán hiện tại</strong> trước khi duyệt.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <Link
            to="/admin/inventory"
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300 text-xs font-semibold transition-all shadow-sm"
          >
            <Boxes className="w-3.5 h-3.5 text-sky-600" />
            <span>Theo dõi Tồn kho SKU</span>
          </Link>

          <button
            type="button"
            onClick={() => fetchAllData({ silent: true })}
            disabled={loading || refreshing}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:border-slate-300 hover:bg-slate-50 text-xs font-semibold transition-all shadow-sm disabled:opacity-60 cursor-pointer"
            title="Tải lại danh sách"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${
                loading || refreshing ? 'animate-spin text-blue-600' : ''
              }`}
            />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {/* ── View Switcher: Nhập kho vs Lệch kho ── */}
      <div className="flex items-center gap-2 p-1.5 bg-slate-200/70 rounded-2xl w-fit">
        <button
          type="button"
          onClick={() => handleSwitchView('imports')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
            activeView === 'imports'
              ? 'bg-white text-blue-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <PackagePlus className="w-4 h-4 text-blue-600" />
          <span>Phê duyệt Nhập kho</span>
          {importStats.pending > 0 && (
            <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-amber-500 text-white animate-pulse">
              {importStats.pending}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => handleSwitchView('adjustments')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
            activeView === 'adjustments'
              ? 'bg-white text-amber-700 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <ClipboardCheck className="w-4 h-4 text-amber-600" />
          <span>Phê duyệt Lệch kho</span>
          {adjustStats.pending > 0 && (
            <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-amber-500 text-white animate-pulse">
              {adjustStats.pending}
            </span>
          )}
        </button>
      </div>

      {/* ── 4 KPI Summary Cards (Dynamically reflects active view) ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setStatusFilter('ALL')}
          className={`text-left bg-white rounded-2xl p-5 border transition-all flex items-center justify-between cursor-pointer ${
            statusFilter === 'ALL'
              ? 'border-blue-400 ring-2 ring-blue-500/15 shadow-md'
              : 'border-slate-200 hover:border-slate-300 shadow-sm'
          }`}
        >
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              {activeView === 'imports' ? 'Tổng phiếu nhập kho' : 'Tổng phiếu báo lệch'}
            </p>
            <h3 className="text-2xl font-bold text-slate-800 mt-1">{activeStats.total}</h3>
            <span className="text-[11px] text-slate-400 mt-0.5 block">
              Tất cả các phiếu theo biến thể SKU
            </span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
            {activeView === 'imports' ? <PackagePlus className="w-6 h-6" /> : <ClipboardCheck className="w-6 h-6" />}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('ChoDuyet')}
          className={`text-left bg-white rounded-2xl p-5 border transition-all flex items-center justify-between cursor-pointer ${
            statusFilter === 'ChoDuyet'
              ? 'border-amber-400 ring-2 ring-amber-500/15 shadow-md'
              : 'border-slate-200 hover:border-amber-200 shadow-sm'
          }`}
        >
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Chờ Admin duyệt
            </p>
            <h3 className="text-2xl font-bold text-amber-600 mt-1">{activeStats.pending}</h3>
            <span className="text-[11px] text-amber-600 font-medium mt-0.5 block">
              Cần đối chiếu &amp; phê duyệt
            </span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600 shrink-0">
            <Clock className="w-6 h-6" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('DaDuyet')}
          className={`text-left bg-white rounded-2xl p-5 border transition-all flex items-center justify-between cursor-pointer ${
            statusFilter === 'DaDuyet'
              ? 'border-emerald-400 ring-2 ring-emerald-500/15 shadow-md'
              : 'border-slate-200 hover:border-emerald-200 shadow-sm'
          }`}
        >
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Đã phê duyệt
            </p>
            <h3 className="text-2xl font-bold text-emerald-600 mt-1">{activeStats.approved}</h3>
            <span className="text-[11px] text-emerald-600 font-medium mt-0.5 block">
              {activeView === 'imports' ? 'Đã cộng tồn kho biến thể' : 'Đã cập nhật tồn kho biến thể'}
            </span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('TuChoi')}
          className={`text-left bg-white rounded-2xl p-5 border transition-all flex items-center justify-between cursor-pointer ${
            statusFilter === 'TuChoi'
              ? 'border-rose-400 ring-2 ring-rose-500/15 shadow-md'
              : 'border-slate-200 hover:border-rose-200 shadow-sm'
          }`}
        >
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Đã từ chối
            </p>
            <h3 className="text-2xl font-bold text-rose-600 mt-1">{activeStats.rejected}</h3>
            <span className="text-[11px] text-rose-500 font-medium mt-0.5 block">
              Giữ nguyên tồn kho cũ
            </span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600 shrink-0">
            <XCircle className="w-6 h-6" />
          </div>
        </button>
      </div>

      {/* ── Filter Tabs + Search Toolbar ── */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.id;
            const count =
              tab.id === 'ALL'
                ? activeStats.total
                : tab.id === 'ChoDuyet'
                ? activeStats.pending
                : tab.id === 'DaDuyet'
                ? activeStats.approved
                : activeStats.rejected;

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-white text-slate-600 border border-slate-200'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-96">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={
              activeView === 'imports'
                ? 'Tìm mã phiếu #PN..., mã PO, số HĐ NCC, sản phẩm, SKU...'
                : 'Tìm mã phiếu #ADJ..., sản phẩm, màu sắc, dung lượng, lý do...'
            }
            className="w-full pl-9 pr-9 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all"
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

      {/* ── Table Section ── */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
        {loading ? (
          <div className="p-14 text-center">
            <Loader2 className="w-8 h-8 text-blue-600 animate-spin mx-auto mb-3" />
            <p className="text-sm font-semibold text-slate-700">
              Đang tải danh sách phiếu kho...
            </p>
          </div>
        ) : error ? (
          <div className="p-12 text-center space-y-3">
            <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
            <p className="text-slate-700 font-semibold">{error}</p>
            <button
              type="button"
              onClick={() => fetchAllData()}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
            >
              Thử lại
            </button>
          </div>
        ) : activeView === 'imports' ? (
          /* ═════════════════════════════════════════════════════════════════ */
          /* ── TABLE 1: PHÊ DUYỆT PHIẾU NHẬP KHO HÀNG (ĐỐI CHIẾU GIÁ NHẬP & GIÁ BÁN BIẾN THỂ) ── */
          /* ═════════════════════════════════════════════════════════════════ */
          filteredImports.length === 0 ? (
            <div className="p-14 text-center">
              <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
                <PackagePlus className="w-7 h-7" />
              </div>
              <h3 className="text-base font-bold text-slate-800">
                {searchTerm || statusFilter !== 'ALL'
                  ? 'Không tìm thấy phiếu nhập kho phù hợp'
                  : 'Chưa có phiếu nhập kho nào cần phê duyệt'}
              </h3>
              {(searchTerm || statusFilter !== 'ALL') && (
                <div className="mt-2 space-y-3">
                  <p className="text-xs text-slate-500">
                    Thử thay đổi bộ lọc trạng thái hoặc từ khóa tìm kiếm.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchTerm('');
                      setStatusFilter('ALL');
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    Đặt lại bộ lọc
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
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
                  <div
                    key={receipt.MaPhieuNhap}
                    className={`p-5 space-y-4 transition-colors ${
                      isPending ? 'bg-amber-50/15' : 'bg-white'
                    }`}
                  >
                    {/* ── Card Header: Mã phiếu, Mã PO, Trạng thái & Nút Phê duyệt / Từ chối ── */}
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3.5 border-b border-slate-200/80">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 font-mono text-xs font-extrabold text-indigo-700">
                            {receiptCode}
                          </span>

                          {isThreeWayMatch ? (
                            <>
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 font-mono text-xs font-extrabold text-blue-700">
                                <ClipboardList className="w-3.5 h-3.5 text-blue-600" />
                                {po.MaPO}
                              </span>
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-cyan-50 border border-cyan-200 text-[11px] font-bold text-cyan-800">
                                <ShieldCheck className="w-3.5 h-3.5 text-cyan-600" />
                                Đối chiếu 3 bên (PO · NCC · Kho)
                              </span>
                              {po.TrangThai === 'DaNhapKho' && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-700">
                                  <PackageCheck className="w-3.5 h-3.5 text-emerald-600" />
                                  PO đã nhập kho
                                </span>
                              )}
                            </>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-600">
                              Nhập kho trực tiếp (Không qua PO)
                            </span>
                          )}

                          {getStatusBadge(receipt.TrangThai)}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                            <Building2 className="w-3.5 h-3.5 text-slate-400" />
                            {receipt.TenNhaSanXuat || po?.TenNhaCungCap || 'Nhà cung cấp đối tác'}
                          </span>
                          <span>Lập lúc: {formatDateTime(receipt.NgayNhap)}</span>
                          {receipt.TaiKhoanKho && (
                            <span className="inline-flex items-center gap-1">
                              <User className="w-3.5 h-3.5 text-slate-400" />
                              Kho kiểm đếm:{' '}
                              <strong className="text-slate-700">{receipt.TaiKhoanKho}</strong>
                            </span>
                          )}
                          {!isPending && receipt.TaiKhoanAdmin && (
                            <span>
                              Admin xử lý:{' '}
                              <strong className="text-slate-700">{receipt.TaiKhoanAdmin}</strong>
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
                              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-sm shadow-emerald-600/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                              title={
                                isThreeWayMatch
                                  ? `Phê duyệt — CHỈ cộng ${po.TongSoLuongDatYeuCau} máy đạt yêu cầu vào tồn kho và chuyển ${po.MaPO} sang Đã nhập kho`
                                  : 'Phê duyệt phiếu nhập và cộng số lượng vào tồn kho biến thể'
                              }
                            >
                              {activeAction === 'Approve' ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <CheckCircle2 className="w-4 h-4" />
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
                              onClick={() => openRejectModal(receipt, 'import')}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs sm:text-sm font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                              title="Từ chối phiếu nhập kho và yêu cầu nhập lý do"
                            >
                              {activeAction === 'Reject' ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <XCircle className="w-4 h-4" />
                              )}
                              <span>Từ chối</span>
                            </button>
                          </>
                        ) : receipt.TrangThai === 'DaDuyet' ? (
                          <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span>
                              {isThreeWayMatch
                                ? `Đã cộng +${po.TongSoLuongDatYeuCau} máy đạt vào tồn kho`
                                : 'Đã cộng tồn biến thể'}
                            </span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 text-rose-800 border border-rose-200 text-xs font-bold">
                            <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                            <span>Đã từ chối</span>
                          </span>
                        )}
                      </div>
                    </div>

                    {receipt.TrangThai === 'TuChoi' && receipt.LyDoTuChoi && (
                      <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                        <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-bold">Lý do từ chối: </span>
                          <span>{receipt.LyDoTuChoi}</span>
                        </div>
                      </div>
                    )}

                    {isThreeWayMatch ? (
                      <>
                        {/* ── 3-COLUMN SOURCE OVERVIEW (3 NGUỒN DỮ LIỆU ĐỐI CHIẾU) ── */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                          {/* Nguồn 1: Đơn đặt hàng (PO) của Admin */}
                          <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-200/80 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-blue-800 uppercase tracking-wide">
                                <ClipboardList className="w-4 h-4 text-blue-600" />
                                1. Đơn đặt hàng (PO) Admin
                              </span>
                              <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-white text-blue-700 border border-blue-200">
                                {po.MaPO}
                              </span>
                            </div>
                            <div className="text-xs text-slate-700 space-y-1">
                              <div className="flex justify-between">
                                <span className="text-slate-500">Người tạo PO:</span>
                                <strong className="text-slate-800">{po.TenAdminTao || 'Admin'}</strong>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-slate-500">Tổng SL đặt:</span>
                                <strong className="text-blue-700 font-mono">
                                  {po.TongSoLuongDat} máy
                                </strong>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-slate-500">Giá trị PO ban đầu:</span>
                                <strong className="text-slate-900">
                                  {formatVND(po.TongTienDat)}
                                </strong>
                              </div>
                              {po.GhiChuAdmin && (
                                <p className="text-[11px] text-slate-500 italic pt-1 border-t border-blue-200/60">
                                  Ghi chú PO: &ldquo;{po.GhiChuAdmin}&rdquo;
                                </p>
                              )}
                            </div>
                          </div>

                          {/* Nguồn 2: Chứng từ giao hàng NCC */}
                          <div className="p-3.5 rounded-xl bg-cyan-50/60 border border-cyan-200/80 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-cyan-800 uppercase tracking-wide">
                                <Truck className="w-4 h-4 text-cyan-600" />
                                2. Chứng từ giao hàng NCC
                              </span>
                            </div>
                            <div className="text-xs text-slate-700 space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-slate-500">Số hóa đơn NCC:</span>
                                <span className="inline-flex items-center gap-1 font-mono font-extrabold text-cyan-900 bg-white px-2 py-0.5 rounded border border-cyan-200">
                                  <Receipt className="w-3 h-3 text-cyan-600" />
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
                                    <div className="flex items-center gap-2 min-w-0">
                                      <InvoicePreviewThumb
                                        url={invoiceUrl}
                                        alt={`Hóa đơn ${po.SoHoaDonNCC || po.MaPO}`}
                                        onClick={() => openInvoiceLightbox(lightboxPayload)}
                                      />
                                      <span className="text-[11px] text-slate-500 leading-tight">
                                        {isPdf
                                          ? 'Chứng từ hóa đơn định dạng PDF của NCC'
                                          : 'Ảnh chụp hóa đơn / phiếu giao hàng của NCC'}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => openInvoiceLightbox(lightboxPayload)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-[11px] font-bold shadow-2xs transition-colors cursor-pointer"
                                      >
                                        {isPdf ? (
                                          <Eye className="w-3.5 h-3.5" />
                                        ) : (
                                          <ZoomIn className="w-3.5 h-3.5" />
                                        )}
                                        <span>{isPdf ? 'Xem PDF' : 'Phóng to HĐ'}</span>
                                      </button>
                                      {isPdf && (
                                        <a
                                          href={invoiceUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-white border border-cyan-200 text-cyan-800 hover:bg-cyan-100/70 text-[11px] font-bold transition-colors"
                                          title="Mở PDF ở tab mới"
                                        >
                                          <ExternalLink className="w-3.5 h-3.5" />
                                          <span>Tab mới</span>
                                        </a>
                                      )}
                                    </div>
                                  </div>
                                );
                              })() : (
                                <p className="text-[11px] text-amber-700 italic">
                                  Chưa đính kèm chứng từ / ảnh hóa đơn NCC
                                </p>
                              )}

                              {po.GhiChuNCC && (
                                <p className="text-[11px] text-slate-500 italic pt-1 border-t border-cyan-200/60">
                                  Ghi chú NCC: &ldquo;{po.GhiChuNCC}&rdquo;
                                </p>
                              )}
                            </div>
                          </div>

                          {/* Nguồn 3: Biên bản kiểm đếm của Kho */}
                          <div className="p-3.5 rounded-xl bg-emerald-50/50 border border-emerald-200/80 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-800 uppercase tracking-wide">
                                <ClipboardCheck className="w-4 h-4 text-emerald-600" />
                                3. Biên bản kiểm đếm Kho
                              </span>
                            </div>
                            <div className="grid grid-cols-3 gap-1.5 text-center">
                              <div className="p-1.5 rounded-lg bg-white border border-slate-200">
                                <p className="text-[10px] font-semibold text-slate-500">Thực nhận</p>
                                <p className="text-sm font-extrabold text-slate-800">
                                  {po.TongSoLuongThucNhan}
                                </p>
                              </div>
                              <div className="p-1.5 rounded-lg bg-emerald-100/70 border border-emerald-300">
                                <p className="text-[10px] font-bold text-emerald-800">Đạt chuẩn</p>
                                <p className="text-sm font-extrabold text-emerald-700">
                                  {po.TongSoLuongDatYeuCau}
                                </p>
                              </div>
                              <div
                                className={`p-1.5 rounded-lg border ${
                                  po.TongSoLuongLoi > 0
                                    ? 'bg-rose-100/70 border-rose-300'
                                    : 'bg-white border-slate-200'
                                }`}
                              >
                                <p
                                  className={`text-[10px] font-bold ${
                                    po.TongSoLuongLoi > 0 ? 'text-rose-800' : 'text-slate-500'
                                  }`}
                                >
                                  Hàng lỗi
                                </p>
                                <p
                                  className={`text-sm font-extrabold ${
                                    po.TongSoLuongLoi > 0 ? 'text-rose-700' : 'text-slate-600'
                                  }`}
                                >
                                  {po.TongSoLuongLoi}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center justify-between text-xs pt-1 border-t border-emerald-200/60">
                              <span className="text-slate-600 font-medium">
                                Giá trị nhập (theo SL đạt):
                              </span>
                              <strong className="text-sm font-extrabold text-emerald-700">
                                {formatVND(receipt.TongTienNhap)}
                              </strong>
                            </div>
                            {receipt.GhiChu && (
                              <p className="text-[11px] text-slate-600 italic line-clamp-2">
                                &ldquo;{receipt.GhiChu}&rdquo;
                              </p>
                            )}
                          </div>
                        </div>

                        {/* ── BẢNG ĐỐI CHIẾU CHI TIẾT 3 BÊN THEO TỪNG BIẾN THỂ SKU ── */}
                        <div className="border border-slate-200 rounded-xl overflow-hidden">
                          <div className="w-full overflow-x-auto">
                            <table className="w-full min-w-[920px] text-left border-collapse text-xs sm:text-sm">
                              <thead>
                                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                                  <th className="py-2.5 px-4 min-w-[260px]">
                                    Biến thể SKU &amp; Đối chiếu giá bán
                                  </th>
                                  <th className="py-2.5 px-3 text-center bg-blue-50/70 text-blue-800 whitespace-nowrap">
                                    PO đặt
                                  </th>
                                  <th className="py-2.5 px-3 text-right bg-blue-50/70 text-blue-800 whitespace-nowrap">
                                    Đơn giá PO
                                  </th>
                                  <th className="py-2.5 px-3 text-center bg-slate-100/70 text-slate-700 whitespace-nowrap">
                                    Kho thực nhận
                                  </th>
                                  <th className="py-2.5 px-3 text-center bg-emerald-50/80 text-emerald-800 whitespace-nowrap">
                                    SL đạt yêu cầu
                                  </th>
                                  <th className="py-2.5 px-3 text-center bg-rose-50/70 text-rose-700 whitespace-nowrap">
                                    SL lỗi
                                  </th>
                                  <th className="py-2.5 px-3 text-center whitespace-nowrap">
                                    Tồn kho biến thể
                                  </th>
                                  <th className="py-2.5 px-4 text-right whitespace-nowrap">
                                    Thành tiền đạt
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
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
                                      className="hover:bg-slate-50/70"
                                    >
                                      <td className="py-3 px-4">
                                        <div className="flex items-start gap-2.5">
                                          <div className="w-10 h-10 rounded-lg bg-slate-50 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center p-0.5">
                                            {prod.Anh ? (
                                              <img
                                                src={formatImageUrl(prod.Anh)}
                                                alt={prod.TenSanPham}
                                                className="w-full h-full object-contain"
                                              />
                                            ) : (
                                              <Smartphone className="w-4 h-4 text-slate-300" />
                                            )}
                                          </div>
                                          <div className="min-w-0 space-y-1">
                                            <p className="font-bold text-slate-900 leading-snug">
                                              {prod.TenSanPham}
                                            </p>
                                            <div className="flex flex-wrap items-center gap-1 text-[11px]">
                                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 font-semibold">
                                                <span
                                                  className={`w-2 h-2 rounded-full ${getColorDotClass(
                                                    validMauSac
                                                  )}`}
                                                />
                                                {validMauSac}
                                              </span>
                                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200 font-semibold">
                                                <HardDrive className="w-3 h-3" />
                                                {validDungLuong}
                                              </span>
                                              {prod.MaSKU && (
                                                <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] font-bold text-slate-600">
                                                  {prod.MaSKU}
                                                </span>
                                              )}
                                            </div>
                                            {sellPrice > 0 && (
                                              <p
                                                className={`text-[11px] font-medium ${
                                                  isPriceWarning
                                                    ? 'text-rose-600 font-bold'
                                                    : 'text-slate-500'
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
                                      <td className="py-3 px-3 text-center bg-blue-50/30 font-mono font-bold text-blue-700">
                                        {dat}
                                      </td>

                                      {/* Đơn giá PO */}
                                      <td className="py-3 px-3 text-right bg-blue-50/30 font-semibold text-slate-700 whitespace-nowrap">
                                        {formatVND(importPrice)}
                                      </td>

                                      {/* Kho thực nhận */}
                                      <td className="py-3 px-3 text-center bg-slate-50/50">
                                        <span className="font-mono font-bold text-slate-800">
                                          {thucNhan}
                                        </span>
                                        {diffPO !== 0 && (
                                          <div
                                            className={`text-[10px] font-bold mt-0.5 ${
                                              diffPO < 0 ? 'text-amber-600' : 'text-blue-600'
                                            }`}
                                          >
                                            {diffPO < 0 ? `Thiếu ${Math.abs(diffPO)}` : `Thừa +${diffPO}`}
                                          </div>
                                        )}
                                      </td>

                                      {/* SL đạt yêu cầu (CHỈ CỘNG SỐ NÀY) */}
                                      <td className="py-3 px-3 text-center bg-emerald-50/40">
                                        <span className="inline-flex items-center justify-center min-w-[44px] px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 border border-emerald-300 font-mono font-extrabold text-xs">
                                          +{datYC}
                                        </span>
                                      </td>

                                      {/* SL lỗi */}
                                      <td className="py-3 px-3 text-center bg-rose-50/25">
                                        {loi > 0 ? (
                                          <div className="space-y-0.5">
                                            <span className="inline-flex items-center justify-center min-w-[36px] px-2 py-0.5 rounded-lg bg-rose-100 text-rose-700 border border-rose-300 font-mono font-extrabold text-xs">
                                              {loi}
                                            </span>
                                            <div className="text-[10px] text-rose-600 font-semibold">
                                              Loại trừ
                                            </div>
                                          </div>
                                        ) : (
                                          <span className="text-slate-400 font-mono">0</span>
                                        )}
                                      </td>

                                      {/* Tồn kho biến thể trước -> sau duyệt */}
                                      <td className="py-3 px-3 text-center whitespace-nowrap text-xs">
                                        {receipt.TrangThai === 'DaDuyet' ? (
                                          <div className="inline-flex items-center gap-1 text-slate-500">
                                            <span>{Math.max(0, currStock - datYC)}</span>
                                            <ArrowRight className="w-3 h-3 text-slate-400" />
                                            <strong className="text-emerald-700">
                                              {currStock}
                                            </strong>
                                          </div>
                                        ) : receipt.TrangThai === 'TuChoi' ? (
                                          <span className="font-semibold text-slate-600">
                                            {currStock} máy
                                          </span>
                                        ) : (
                                          <div className="inline-flex items-center gap-1 text-slate-500">
                                            <span>{currStock}</span>
                                            <ArrowRight className="w-3 h-3 text-slate-400" />
                                            <strong className="text-blue-700">
                                              {currStock + datYC}
                                            </strong>
                                          </div>
                                        )}
                                      </td>

                                      {/* Thành tiền đạt */}
                                      <td className="py-3 px-4 text-right whitespace-nowrap">
                                        <div className="font-extrabold text-emerald-700">
                                          {formatVND(datYC * importPrice)}
                                        </div>
                                        {datYC !== dat && (
                                          <div className="text-[10px] text-slate-400 line-through">
                                            PO: {formatVND(dat * importPrice)}
                                          </div>
                                        )}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                              <tfoot>
                                <tr className="bg-slate-50 border-t border-slate-200 text-xs font-extrabold">
                                  <td className="py-2.5 px-4 text-slate-700">
                                    Tổng đối chiếu ({matchRows.length} biến thể SKU)
                                  </td>
                                  <td className="py-2.5 px-3 text-center bg-blue-50/50 text-blue-800 font-mono">
                                    {po.TongSoLuongDat}
                                  </td>
                                  <td className="py-2.5 px-3 bg-blue-50/50" />
                                  <td className="py-2.5 px-3 text-center bg-slate-100/70 text-slate-800 font-mono">
                                    {po.TongSoLuongThucNhan}
                                  </td>
                                  <td className="py-2.5 px-3 text-center bg-emerald-50/70 text-emerald-800 font-mono">
                                    +{po.TongSoLuongDatYeuCau}
                                  </td>
                                  <td className="py-2.5 px-3 text-center bg-rose-50/50 text-rose-700 font-mono">
                                    {po.TongSoLuongLoi}
                                  </td>
                                  <td className="py-2.5 px-3 text-center text-[11px] text-emerald-700">
                                    Chỉ cộng SL đạt
                                  </td>
                                  <td className="py-2.5 px-4 text-right text-sm text-emerald-700">
                                    {formatVND(receipt.TongTienNhap)}
                                  </td>
                                </tr>
                              </tfoot>
                            </table>
                          </div>
                        </div>
                      </>
                    ) : (
                      /* ── PHIẾU NHẬP KHO TRỰC TIẾP (KHÔNG LIÊN KẾT PO) ── */
                      <div className="space-y-3">
                        {receipt.GhiChu && (
                          <p className="text-xs text-slate-600 italic bg-slate-50 px-3 py-2 rounded-xl border border-slate-200/80">
                            <FileText className="w-3.5 h-3.5 inline mr-1.5 text-slate-400" />
                            Ghi chú Kho: &ldquo;{receipt.GhiChu}&rdquo;
                          </p>
                        )}

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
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
                              <div
                                key={
                                  prod.MaChiTietNhap || `${prod.MaBienThe || prod.MaSanPham}-${idx}`
                                }
                                className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/90 space-y-2.5"
                              >
                                <div className="flex items-start gap-2.5">
                                  <div className="w-10 h-10 rounded-lg bg-white border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center p-0.5">
                                    {prod.Anh ? (
                                      <img
                                        src={formatImageUrl(prod.Anh)}
                                        alt={prod.TenSanPham}
                                        className="w-full h-full object-contain"
                                      />
                                    ) : (
                                      <Smartphone className="w-4 h-4 text-slate-300" />
                                    )}
                                  </div>

                                  <div className="min-w-0 flex-1 space-y-1">
                                    <div className="flex items-center justify-between gap-2">
                                      <p className="font-bold text-slate-900 text-xs sm:text-sm">
                                        {prod.TenSanPham}
                                      </p>
                                      <span className="font-mono font-bold text-xs px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 shrink-0">
                                        +{importQty} máy
                                      </span>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 font-semibold">
                                        <span
                                          className={`w-2 h-2 rounded-full shrink-0 ${getColorDotClass(
                                            validMauSac
                                          )}`}
                                        />
                                        Màu: {validMauSac}
                                      </span>
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200 font-semibold">
                                        <HardDrive className="w-3 h-3" />
                                        {validDungLuong}
                                      </span>
                                      {prod.MaSKU && (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-slate-200 font-mono text-[11px] font-bold text-slate-600">
                                          <Barcode className="w-3 h-3 text-slate-400" />
                                          {prod.MaSKU}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                <div
                                  className={`p-2.5 rounded-lg border text-xs space-y-1.5 ${
                                    isPriceWarning
                                      ? 'bg-rose-50/80 border-rose-200'
                                      : 'bg-white border-slate-200'
                                  }`}
                                >
                                  <div className="grid grid-cols-2 gap-2">
                                    <div>
                                      <span className="text-slate-500">Giá nhập: </span>
                                      <strong className="text-emerald-700">
                                        {formatVND(newImportPrice)}
                                      </strong>
                                    </div>
                                    <div>
                                      <span className="text-slate-500">Giá bán: </span>
                                      <strong className="text-blue-700">
                                        {currentSellPrice > 0
                                          ? formatVND(currentSellPrice)
                                          : 'Chưa niêm yết'}
                                      </strong>
                                    </div>
                                  </div>

                                  {currentSellPrice > 0 && (
                                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 text-[11px]">
                                      {isPriceWarning ? (
                                        <span className="inline-flex items-center gap-1 font-bold text-rose-700">
                                          <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                                          Giá nhập ≥ Giá bán
                                        </span>
                                      ) : (
                                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                          Biên gộp ~{marginPct}%
                                        </span>
                                      )}

                                      {lastImportPrice > 0 && (
                                        <span className="text-slate-400">
                                          Nhập gần nhất: {formatVND(lastImportPrice)}
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </div>

                                <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium">
                                  <span>
                                    Thành tiền:{' '}
                                    <strong className="text-emerald-700">
                                      {formatVND(importQty * newImportPrice)}
                                    </strong>
                                  </span>
                                  {receipt.TrangThai === 'DaDuyet' ? (
                                    <span className="inline-flex items-center gap-1">
                                      Tồn: {Math.max(0, currStock - importQty)}
                                      <ArrowRight className="w-3 h-3" />
                                      <strong className="text-emerald-700">{currStock} máy</strong>
                                    </span>
                                  ) : receipt.TrangThai === 'TuChoi' ? (
                                    <span>Tồn hiện tại: {currStock} máy</span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1">
                                      Tồn: {currStock}
                                      <ArrowRight className="w-3 h-3" />
                                      <strong className="text-blue-700">{expectedStock} máy</strong>
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        <div className="flex items-center justify-end text-xs text-slate-600 pt-1">
                          <span>
                            Tổng giá trị phiếu nhập:{' '}
                            <strong className="text-sm font-extrabold text-emerald-700">
                              {formatVND(receipt.TongTienNhap)}
                            </strong>
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {filteredImports.length > 0 && (
                <Pagination
                  currentPage={currentPage}
                  totalPages={totalImportPages}
                  totalItems={filteredImports.length}
                  itemsPerPage={ITEMS_PER_PAGE}
                  onPageChange={setCurrentPage}
                  className="border-t border-slate-200"
                />
              )}
            </div>
          )
        ) : (
          /* ═════════════════════════════════════════════════════════════════ */
          /* ── TABLE 2: PHÊ DUYỆT PHIẾU BÁO LỆCH KHO (HIỂN THỊ RÕ MÀU SẮC & DUNG LƯỢNG) ── */
          /* ═════════════════════════════════════════════════════════════════ */
          filteredAdjustments.length === 0 ? (
            <div className="p-14 text-center">
              <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
                <ClipboardCheck className="w-7 h-7" />
              </div>
              <h3 className="text-base font-bold text-slate-800">
                {searchTerm || statusFilter !== 'ALL'
                  ? 'Không tìm thấy phiếu điều chỉnh kho phù hợp'
                  : 'Chưa có phiếu điều chỉnh kho nào'}
              </h3>
              {(searchTerm || statusFilter !== 'ALL') && (
                <div className="mt-2 space-y-3">
                  <p className="text-xs text-slate-500">
                    Thử thay đổi bộ lọc trạng thái hoặc từ khóa tìm kiếm.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchTerm('');
                      setStatusFilter('ALL');
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    Đặt lại bộ lọc
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="w-full overflow-x-auto">
              <table className="w-full min-w-[1020px] text-left border-collapse text-slate-700">
                <thead className="bg-slate-50/90 text-[11px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="px-5 py-3.5 w-[130px] whitespace-nowrap">Mã phiếu</th>
                    <th className="px-4 py-3.5 w-[28%]">Biến thể SKU (Màu sắc &amp; Dung lượng)</th>
                    <th className="px-4 py-3.5 w-[150px] text-center whitespace-nowrap">
                      Đối chiếu tồn biến thể
                    </th>
                    <th className="px-4 py-3.5 w-[110px] text-center whitespace-nowrap">
                      Chênh lệch
                    </th>
                    <th className="px-4 py-3.5 w-[23%]">Lý do giải trình</th>
                    <th className="px-4 py-3.5 w-[140px] text-center whitespace-nowrap">
                      Trạng thái
                    </th>
                    <th className="px-5 py-3.5 min-w-[240px] text-center whitespace-nowrap">
                      Thao tác duyệt
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100 text-sm">
                  {paginatedAdjustments.map((item) => {
                    const diff = Number(item.SoLuongChechLech) || 0;
                    const actualStock = Number(item.SoLuongThucTe) || 0;
                    const isPending = item.TrangThai === 'ChoDuyet';
                    const activeAction = processingMap[`adjust_${item.MaPhieuAdjust}`];

                    const validMauSac =
                      item.MauSac && String(item.MauSac).trim()
                        ? String(item.MauSac).trim()
                        : 'Mặc định';
                    const validDungLuong =
                      item.DungLuong && String(item.DungLuong).trim()
                        ? String(item.DungLuong).trim()
                        : 'Tiêu chuẩn';

                    const tonTruocDuyet =
                      item.TrangThai === 'ChoDuyet'
                        ? (item.TonKhoHeThong ?? item.TonKhoHienTai ?? (actualStock - diff))
                        : (item.TonKhoTruoc ?? (actualStock - diff));
                    const tonSauDuyet = actualStock;

                    return (
                      <tr
                        key={item.MaPhieuAdjust}
                        className={`transition-colors ${
                          isPending
                            ? 'bg-amber-50/20 hover:bg-amber-50/45'
                            : 'hover:bg-slate-50/80'
                        }`}
                      >
                        {/* Mã phiếu & Thời gian */}
                        <td className="px-5 py-4 align-middle whitespace-nowrap">
                          <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 font-mono text-xs font-bold text-slate-800">
                            #ADJ{String(item.MaPhieuAdjust).padStart(4, '0')}
                          </span>
                          <div className="text-[11px] text-slate-400 mt-1.5">
                            {formatDateTime(item.NgayTao)}
                          </div>
                        </td>

                        {/* Sản phẩm & Pills Biến thể MauSac + DungLuong */}
                        <td className="px-4 py-4 align-middle">
                          <div className="flex items-center gap-3">
                            <div className="w-11 h-11 rounded-xl bg-slate-50 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center p-1">
                              {item.AnhSanPham ? (
                                <img
                                  src={formatImageUrl(item.AnhSanPham)}
                                  alt={item.TenSanPham}
                                  className="w-full h-full object-contain"
                                />
                              ) : (
                                <Smartphone className="w-5 h-5 text-slate-300" />
                              )}
                            </div>

                            <div className="min-w-0 space-y-1.5">
                              <p className="font-bold text-slate-900 leading-snug line-clamp-2">
                                {item.TenSanPham || `Sản phẩm #${item.MaSanPham}`}
                              </p>

                              {/* Hiển thị chính xác MauSac và DungLuong của biến thể trong phiếu lệch kho */}
                              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 font-semibold">
                                  <span
                                    className={`w-2 h-2 rounded-full shrink-0 ${getColorDotClass(
                                      validMauSac
                                    )}`}
                                  />
                                  <Palette className="w-3 h-3" />
                                  <span>Màu: {validMauSac}</span>
                                </span>

                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200 font-semibold">
                                  <HardDrive className="w-3 h-3" />
                                  <span>Dung lượng: {validDungLuong}</span>
                                </span>

                                {item.MaSKU && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 font-mono text-[11px] font-bold text-slate-600">
                                    <Barcode className="w-3 h-3 text-slate-400" />
                                    {item.MaSKU}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Đối chiếu tồn kho biến thể */}
                        <td className="px-4 py-4 text-center align-middle whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                            <span
                              className="text-slate-500 font-semibold"
                              title={item.TrangThai === 'ChoDuyet' ? 'Tồn kho biến thể trên hệ thống' : 'Tồn kho biến thể trước khi duyệt'}
                            >
                              {Number(tonTruocDuyet).toLocaleString('vi-VN')}
                            </span>
                            <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                            <span
                              className="font-extrabold text-blue-700"
                              title={item.TrangThai === 'ChoDuyet' ? 'Số lượng thực tế đề xuất' : 'Tồn kho biến thể sau khi duyệt'}
                            >
                              {Number(tonSauDuyet).toLocaleString('vi-VN')}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-1">
                            {item.TrangThai === 'ChoDuyet' ? 'Hệ thống → Thực tế' : 'Trước → Sau khi duyệt'}
                          </p>
                        </td>

                        {/* Chênh lệch */}
                        <td className="px-4 py-4 text-center align-middle whitespace-nowrap">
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

                        {/* Lý do giải trình */}
                        <td className="px-4 py-4 align-middle">
                          <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                            {item.LyDoGiaiTrinh && String(item.LyDoGiaiTrinh).trim()
                              ? String(item.LyDoGiaiTrinh).trim()
                              : 'Không có ghi chú'}
                          </p>
                          {item.NguoiTaoKho && (
                            <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-1.5">
                              <User className="w-3 h-3 shrink-0" />
                              <span>
                                Lập bởi:{' '}
                                <strong className="text-slate-600 font-semibold">
                                  {item.NguoiTaoKho}
                                </strong>
                              </span>
                            </div>
                          )}
                        </td>

                        {/* Trạng thái */}
                        <td className="px-4 py-4 text-center align-middle whitespace-nowrap">
                          {getStatusBadge(item.TrangThai)}
                          {!isPending && (item.NguoiDuyetAdmin || item.NgayDuyet) && (
                            <div className="text-[11px] text-slate-400 mt-1.5 space-y-0.5">
                              {item.NguoiDuyetAdmin && (
                                <div>
                                  bởi{' '}
                                  <strong className="text-slate-600 font-semibold">
                                    {item.NguoiDuyetAdmin}
                                  </strong>
                                </div>
                              )}
                              {item.NgayDuyet && (
                                <div>{formatDateTime(item.NgayDuyet)}</div>
                              )}
                            </div>
                          )}
                        </td>

                        {/* Thao tác: Phê duyệt / Từ chối */}
                        <td className="px-5 py-4 text-center align-middle whitespace-nowrap">
                          {isPending ? (
                            <div className="inline-flex items-center justify-center gap-2">
                              <button
                                type="button"
                                disabled={Boolean(activeAction)}
                                onClick={() => handleAdjustDecision(item, 'Approve')}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs shadow-emerald-600/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                                title={`Phê duyệt và cập nhật tồn kho biến thể thành ${actualStock}`}
                              >
                                {activeAction === 'Approve' ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                )}
                                <span>Phê duyệt</span>
                              </button>

                              <button
                                type="button"
                                disabled={Boolean(activeAction)}
                                onClick={() => openRejectModal(item, 'adjust')}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                                title="Từ chối phiếu điều chỉnh và yêu cầu nhập lý do"
                              >
                                {activeAction === 'Reject' ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <XCircle className="w-3.5 h-3.5" />
                                )}
                                <span>Từ chối</span>
                              </button>
                            </div>
                          ) : item.TrangThai === 'DaDuyet' ? (
                            (() => {
                              const before = item.TonKhoTruoc ?? (Number(item.SoLuongThucTe) - Number(item.SoLuongChechLech));
                              const after = item.TonKhoMoi ?? Number(item.SoLuongThucTe);
                              return (
                                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                  <span>Đã cập nhật ({before} → {after})</span>
                                </span>
                              );
                            })()
                          ) : item.TrangThai === 'TuChoi' ? (
                            <span
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 text-rose-800 border border-rose-200 text-xs font-semibold max-w-[280px]"
                              title={item.LyDoTuChoi ? `Lý do từ chối: ${item.LyDoTuChoi}` : 'Đã từ chối'}
                            >
                              <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                              <span className="truncate">
                                Đã từ chối{item.LyDoTuChoi ? `: ${item.LyDoTuChoi}` : ''}
                              </span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-slate-100 text-slate-500 text-xs font-medium">
                              Đã xử lý
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {filteredAdjustments.length > 0 && (
                <Pagination
                  currentPage={currentPage}
                  totalPages={totalAdjustPages}
                  totalItems={filteredAdjustments.length}
                  itemsPerPage={ITEMS_PER_PAGE}
                  onPageChange={setCurrentPage}
                  className="border-t border-slate-200"
                />
              )}
            </div>
          )
        )}
      </div>

      {/* ── Modal popup nhập lý do từ chối phiếu nhập kho / phiếu điều chỉnh kho ── */}
      {rejectModal && (() => {
        const isImportReject = rejectModal.type === 'import';
        const targetItem = rejectModal.item;
        const processKey = isImportReject
          ? `import_${targetItem.MaPhieuNhap}`
          : `adjust_${targetItem.MaPhieuAdjust}`;
        const isSubmitting = Boolean(processingMap[processKey]);
        const targetCode = isImportReject
          ? `#PN${String(targetItem.MaPhieuNhap).padStart(4, '0')}`
          : `#ADJ${String(targetItem.MaPhieuAdjust).padStart(4, '0')}`;
        const poInfo = isImportReject ? targetItem.DonDatHang : null;
        const variantRows = isImportReject
          ? poInfo?.ChiTietDoiChieu?.length > 0
            ? poInfo.ChiTietDoiChieu
            : targetItem.ChiTiet || []
          : [];
        const presetReasons = isImportReject
          ? [
              'Số lượng kiểm đếm không khớp hóa đơn / chứng từ NCC',
              'Chứng từ hóa đơn NCC bị mờ, thiếu thông tin hoặc sai lệch',
              'Đơn giá nhập hoặc biến thể SKU chưa chính xác',
              'Yêu cầu Kho kiểm tra lại hàng đạt chuẩn và hàng lỗi',
            ]
          : [
              'Kiểm đếm lại biến thể SKU chưa khớp thực tế',
              'Cần bổ sung biên bản giải trình chi tiết',
              'Số liệu đề xuất không có cơ sở xác thực',
              'Yêu cầu thủ kho kiểm tra lại vị trí kệ theo mã SKU',
            ];

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-200"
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
              className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden transform transition-all animate-in zoom-in-95 duration-200"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-rose-50/50">
                <div className="flex items-center gap-2 text-rose-700">
                  <AlertCircle className="w-5 h-5 shrink-0" />
                  <h3 id="reject-modal-title" className="font-bold text-slate-800 text-sm sm:text-base">
                    {isImportReject
                      ? `Từ chối phiếu nhập kho ${targetCode}`
                      : `Từ chối phiếu lệch kho ${targetCode}`}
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
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                  aria-label="Đóng"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Content */}
              <div className="p-5 space-y-4 text-xs sm:text-sm">
                {isImportReject ? (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <p className="font-bold text-slate-800">
                        {targetItem.TenNhaSanXuat || poInfo?.TenNhaCungCap || 'Nhà cung cấp đối tác'}
                      </p>
                      {poInfo?.MaPO && (
                        <span className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 font-mono text-[11px] font-bold text-blue-700">
                          {poInfo.MaPO}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 pt-1 border-t border-slate-200/70">
                      <span>
                        Số biến thể: <strong className="text-slate-800">{variantRows.length} SKU</strong>
                      </span>
                      <span>
                        Giá trị phiếu:{' '}
                        <strong className="text-emerald-700">
                          {formatVND(targetItem.TongTienNhap)}
                        </strong>
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Tồn kho hiện tại sẽ được giữ nguyên; thông báo lý do từ chối sẽ gửi về Nhân viên Kho để kiểm tra lại.
                    </p>
                  </div>
                ) : (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-2">
                    <p className="font-bold text-slate-800 line-clamp-1">
                      {targetItem.TenSanPham || `Sản phẩm #${targetItem.MaSanPham}`}
                    </p>

                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 font-semibold">
                        <Palette className="w-3 h-3" />
                        Màu: {targetItem.MauSac || 'Mặc định'}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200 font-semibold">
                        <HardDrive className="w-3 h-3" />
                        Dung lượng: {targetItem.DungLuong || 'Tiêu chuẩn'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-500 pt-1 border-t border-slate-200/70">
                      <span>
                        Tồn HT: <strong className="text-slate-700">{Number(targetItem.TonKhoHeThong ?? targetItem.TonKhoHienTai ?? 0).toLocaleString('vi-VN')}</strong>
                      </span>
                      <ArrowRight className="w-3 h-3 text-slate-400" />
                      <span>
                        Thực tế: <strong className="text-blue-700">{Number(targetItem.SoLuongThucTe).toLocaleString('vi-VN')}</strong>
                      </span>
                      <span>
                        Lệch: <strong className={Number(targetItem.SoLuongChechLech) < 0 ? 'text-rose-600' : 'text-emerald-600'}>
                          {Number(targetItem.SoLuongChechLech) > 0 ? `+${targetItem.SoLuongChechLech}` : targetItem.SoLuongChechLech}
                        </strong>
                      </span>
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="reject-reason-input" className="block font-semibold text-slate-700 mb-1.5">
                    Lý do từ chối <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    id="reject-reason-input"
                    rows={3}
                    value={rejectReason}
                    onChange={(e) => {
                      setRejectReason(e.target.value);
                      if (rejectError) setRejectError('');
                    }}
                    placeholder={
                      isImportReject
                        ? 'Nhập lý do từ chối phiếu nhập để Nhân viên Kho kiểm đếm / lập lại phiếu...'
                        : 'Nhập lý do từ chối để Nhân viên Kho biết nguyên nhân...'
                    }
                    className={`w-full p-3 rounded-xl border text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 transition-all resize-none ${
                      rejectError
                        ? 'border-rose-400 focus:ring-rose-500/20 bg-rose-50/20'
                        : 'border-slate-200 focus:border-blue-500 focus:ring-blue-500/20 bg-slate-50 focus:bg-white'
                    }`}
                    disabled={isSubmitting}
                    autoFocus
                  />
                  {rejectError && (
                    <p className="text-xs text-rose-600 font-medium mt-1">{rejectError}</p>
                  )}
                </div>

                {/* Quick suggestion tags */}
                <div>
                  <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
                    Gợi ý nhanh:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {presetReasons.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setRejectReason(preset);
                          if (rejectError) setRejectError('');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-medium transition-colors cursor-pointer text-left"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 bg-slate-50 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setRejectModal(null)}
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200 transition-colors cursor-pointer"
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
                    const { type, item } = rejectModal;
                    const reasonToReject = rejectReason.trim();
                    setRejectModal(null);
                    if (type === 'import') {
                      await handleImportDecision(item, 'Reject', reasonToReject);
                    } else {
                      await handleAdjustDecision(item, 'Reject', reasonToReject);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-all shadow-xs shadow-rose-600/20 disabled:opacity-50 cursor-pointer"
                >
                  {processingMap[processKey] === 'Reject' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5" />
                  )}
                  <span>Xác nhận từ chối</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── Lightbox xem chứng từ (Ảnh & PDF) Hóa đơn NCC ── */}
      {invoiceLightbox &&
        (() => {
          const isPdf = isPdfDocumentUrl(invoiceLightbox.url);

          return createPortal(
            <div
              className="fixed inset-0 z-[60] bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-4"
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
                className="w-full max-w-5xl bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
              >
                <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h4 className="font-bold text-sm sm:text-base truncate flex items-center gap-2">
                      {isPdf ? (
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
                    {!isPdf && !lightboxImageError && (
                      <button
                        type="button"
                        onClick={() => setIsLightboxZoomed((prev) => !prev)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors cursor-pointer"
                      >
                        {isLightboxZoomed ? (
                          <>
                            <ZoomOut className="w-3.5 h-3.5" />
                            <span>Thu gọn</span>
                          </>
                        ) : (
                          <>
                            <ZoomIn className="w-3.5 h-3.5" />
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
                      <ExternalLink className="w-3.5 h-3.5" />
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
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-auto bg-slate-950/95 p-4 flex flex-col items-center justify-center">
                  {isPdf ? (
                    <div className="w-full flex flex-col gap-3">
                      <div className="w-full h-[70vh] min-h-[420px] rounded-xl overflow-hidden border border-slate-700 bg-white shadow-lg">
                        <iframe
                          src={invoiceLightbox.url}
                          title={invoiceLightbox.title}
                          className="w-full h-full border-0"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2 flex-wrap text-xs text-slate-300 px-1">
                        <span>
                          Tệp chứng từ định dạng PDF — nếu trình duyệt chặn xem nhúng hoặc không hiển thị, vui lòng bấm &ldquo;Mở PDF tab mới&rdquo;.
                        </span>
                        <a
                          href={invoiceLightbox.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 font-semibold text-cyan-400 hover:text-cyan-300 hover:underline"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Mở PDF tab mới</span>
                        </a>
                      </div>
                    </div>
                  ) : lightboxImageError ? (
                    <div className="py-16 px-6 text-center space-y-3 text-slate-300">
                      <FileText className="w-12 h-12 text-slate-500 mx-auto" />
                      <p className="text-sm font-semibold text-white">
                        Không thể hiển thị trực tiếp tệp chứng từ này dưới dạng ảnh
                      </p>
                      <p className="text-xs text-slate-400">
                        Tệp có thể bị lỗi hoặc thuộc định dạng khác. Bạn có thể mở trực tiếp ở tab mới để kiểm tra.
                      </p>
                      <a
                        href={invoiceLightbox.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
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
                      className={`rounded-lg shadow-lg transition-transform duration-200 ${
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
