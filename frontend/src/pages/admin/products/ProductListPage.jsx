import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Plus,
  Search,
  Edit3,
  Trash2,
  AlertTriangle,
  RefreshCw,
  Package,
  Image as ImageIcon,
  X,
  Sparkles,
  CheckCircle2,
  XCircle,
  Building2,
  Tag,
  ClipboardList,
  Info
} from 'lucide-react';
import api from '../../../services/api';
import Pagination from '../../../components/common/Pagination';
import {
  groupSupplierProposals,
  summarizeGroupedProposals,
  matchesProposalGroupSearch
} from '../../../utils/proposalGrouping';

const PROPOSAL_STATUS_META = {
  ChoDuyet: {
    label: 'Chờ duyệt',
    className: 'bg-status-warning-bg text-status-warning-text border-status-warning-border'
  },
  DaDuyet: {
    label: 'Đã duyệt vào danh mục',
    className: 'bg-status-success-bg text-status-success-text border-status-success-border'
  },
  TuChoi: {
    label: 'Đã từ chối',
    className: 'bg-status-danger-bg text-status-danger-text border-status-danger-border'
  }
};

/**
 * ProductListPage
 * Trang Quản lý Sản phẩm dành cho Admin - Light Theme (Mô hình Biến thể SKU).
 */
const ProductListPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  // ─── State Management ────────────────────────────────────────────────────────
  const initialTab = searchParams.get('tab') === 'proposals' ? 'proposals' : 'products';
  const [activeTab, setActiveTab] = useState(initialTab); // 'products' | 'proposals'

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam === 'proposals' && activeTab !== 'proposals') {
      setActiveTab('proposals');
    } else if (tabParam === 'products' && activeTab !== 'products') {
      setActiveTab('products');
    }
  }, [searchParams, activeTab]);

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    const nextParams = new URLSearchParams(searchParams);
    if (tab === 'proposals') {
      nextParams.set('tab', 'proposals');
    } else {
      nextParams.delete('tab');
    }
    setSearchParams(nextParams, { replace: true });
  };
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 5;

  // Pop-up Xác nhận Xóa State
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // ─── State Đề xuất sản phẩm mới từ Nhà cung cấp ──────────────────────────────
  const [proposals, setProposals] = useState([]);
  const [loadingProposals, setLoadingProposals] = useState(false);
  const [proposalStatusFilter, setProposalStatusFilter] = useState('ALL');
  const [proposalSearch, setProposalSearch] = useState('');

  // Modal duyệt / từ chối đề xuất
  const [categories, setCategories] = useState([]);
  const [approveTarget, setApproveTarget] = useState(null);
  const [approveCategoryId, setApproveCategoryId] = useState('');
  const [approveRetailPrice, setApproveRetailPrice] = useState('');
  const [approveAdminNote, setApproveAdminNote] = useState('');
  const [submittingProposal, setSubmittingProposal] = useState(false);

  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');

  // Khóa cuộn nền & đóng modal trên cùng khi bấm Escape
  const hasOpenModal = Boolean(deleteTarget || approveTarget || rejectTarget);
  useEffect(() => {
    if (!hasOpenModal) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (rejectTarget && !submittingProposal) {
        setRejectTarget(null);
      } else if (approveTarget && !submittingProposal) {
        setApproveTarget(null);
      } else if (deleteTarget && !isDeleting) {
        setDeleteTarget(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [hasOpenModal, rejectTarget, approveTarget, submittingProposal, deleteTarget, isDeleting]);

  // ─── Lấy danh sách sản phẩm từ API ──────────────────────────────────────────
  const fetchProducts = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.get('/admin/products');
      if (res.data?.success) {
        setProducts(res.data.data || []);
      } else {
        setProducts([]);
      }
    } catch (err) {
      console.error('Lỗi khi lấy danh sách sản phẩm:', err);
      setError(err.response?.data?.message || 'Không thể tải danh sách sản phẩm. Vui lòng thử lại!');
    } finally {
      setLoading(false);
    }
  }, []);

  // ─── Lấy danh sách đề xuất sản phẩm mới từ NCC ──────────────────────────────
  const fetchSupplierProposals = useCallback(async () => {
    try {
      setLoadingProposals(true);
      const res = await api.get('/admin/products/supplier-proposals');
      if (res.data?.success) {
        setProposals(Array.isArray(res.data.data) ? res.data.data : []);
      } else {
        setProposals([]);
      }
    } catch (err) {
      console.error('Lỗi khi tải đề xuất sản phẩm mới từ NCC:', err);
      toast.error(
        err.response?.data?.message || 'Không thể tải danh sách đề xuất từ Nhà cung cấp'
      );
    } finally {
      setLoadingProposals(false);
    }
  }, []);

  const fetchCategories = useCallback(async () => {
    try {
      const res = await api.get('/admin/categories');
      if (res.data?.success) {
        setCategories(Array.isArray(res.data.data) ? res.data.data : []);
      }
    } catch (err) {
      console.error('Lỗi khi tải danh mục sản phẩm:', err);
    }
  }, []);

  useEffect(() => {
    fetchProducts();
    fetchSupplierProposals();
    fetchCategories();
  }, [fetchProducts, fetchSupplierProposals, fetchCategories]);

  // ─── Lấy Toast thông báo từ location.state ───────────────────────────────────
  useEffect(() => {
    if (location.state?.toast) {
      const { type, message } = location.state.toast;
      if (type === 'success') {
        toast.success(message, { id: 'product-nav-toast' });
      } else {
        toast.error(message, { id: 'product-nav-toast' });
      }
      window.history.replaceState({}, document.title);
    }
  }, [location.state]);

  // ─── Helpers ─────────────────────────────────────────────────────────────────
  const formatVND = (price) => {
    return new Intl.NumberFormat('vi-VN', {
      style: 'currency',
      currency: 'VND'
    }).format(price || 0);
  };

  const getDisplayVariants = (item) => {
    const all = Array.isArray(item.variants) ? item.variants : [];
    const active = all.filter((v) => (v.TrangThai || v.trangThai) !== 'NgungBan');
    return active.length > 0 ? active : all;
  };

  const getAggregatedStock = (item) => {
    const list = getDisplayVariants(item);
    if (list.length > 0) {
      return list.reduce((sum, v) => sum + (Number(v.TonKho ?? v.tonKho) || 0), 0);
    }
    return Number(item.TonKho) || 0;
  };

  const getPriceRange = (item) => {
    const list = getDisplayVariants(item);
    const prices = list
      .map((v) => Number(v.GiaBan ?? v.giaBan) || 0)
      .filter((p) => p > 0);
    if (prices.length === 0) {
      const fallback = Number(item.Gia) || 0;
      return { min: fallback, max: fallback };
    }
    return {
      min: Math.min(...prices),
      max: Math.max(...prices)
    };
  };

  const formatVariantName = (variant) => {
    const mauSac = variant.MauSac ?? variant.mauSac;
    const dungLuong = variant.DungLuong ?? variant.dungLuong;
    const parts = [mauSac, dungLuong]
      .map((s) => (s !== undefined && s !== null ? String(s).trim() : ''))
      .filter(Boolean);
    if (parts.length > 0) return parts.join(' - ');
    return variant.MaSKU || variant.maSKU || 'Mặc định';
  };

  // ─── Lọc danh sách theo tìm kiếm (Tên SP, Mã nhóm, Màu, Dung lượng, SKU) ───
  const filteredProducts = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return products;
    return products.filter((p) => {
      if (p.TenSanPham?.toLowerCase().includes(q)) return true;
      if (p.NhomSanPham?.toLowerCase().includes(q)) return true;
      if (p.DungLuong?.toLowerCase().includes(q)) return true;
      const variants = Array.isArray(p.variants) ? p.variants : [];
      return variants.some((v) => {
        const mau = String(v.MauSac ?? v.mauSac ?? '').toLowerCase();
        const dl = String(v.DungLuong ?? v.dungLuong ?? '').toLowerCase();
        const sku = String(v.MaSKU ?? v.maSKU ?? '').toLowerCase();
        return mau.includes(q) || dl.includes(q) || sku.includes(q);
      });
    });
  }, [products, searchQuery]);

  // Reset về trang 1 khi đổi từ khóa tìm kiếm
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery]);

  const totalPages = Math.ceil(filteredProducts.length / ITEMS_PER_PAGE) || 1;
  const paginatedProducts = useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredProducts.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredProducts, currentPage]);

  // ─── Xử lý Xóa Sản Phẩm ─────────────────────────────────────────────────────
  const confirmDelete = (product) => {
    setDeleteTarget(product);
  };

  const handleExecuteDelete = async () => {
    if (!deleteTarget) return;

    try {
      setIsDeleting(true);
      const res = await api.delete(`/admin/products/${deleteTarget.MaSanPham}`);

      if (res.data?.success) {
        toast.success(`Đã xóa sản phẩm "${deleteTarget.TenSanPham}" thành công!`, {
          id: `delete-product-${deleteTarget.MaSanPham}`
        });
        setDeleteTarget(null);
        fetchProducts();
      }
    } catch (err) {
      console.error('Lỗi khi xóa sản phẩm:', err);
      const errorMsg =
        err.response?.data?.message ||
        'Không thể xóa sản phẩm do đã có trong đơn hàng (ràng buộc chi tiết đơn hàng)';

      toast.error(errorMsg, { id: 'delete-product-err' });
      setDeleteTarget(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleOrderProposalPO = (proposal) => {
    if (!proposal) return;
    const params = new URLSearchParams();
    if (proposal.MaNhaCungCap) {
      params.set('supplierId', String(proposal.MaNhaCungCap));
    }
    const skuIds = Array.isArray(proposal.variantIds) && proposal.variantIds.length > 0
      ? proposal.variantIds
      : proposal.MaBienTheDaTao
        ? [Number(proposal.MaBienTheDaTao)]
        : [];
    const primarySkuId = skuIds[0] || null;
    if (primarySkuId) {
      params.set('skuId', String(primarySkuId));
    }
    const query = params.toString();
    const quotePrice =
      proposal.GiaBaoGiaHienTai !== null &&
      proposal.GiaBaoGiaHienTai !== undefined &&
      Number(proposal.GiaBaoGiaHienTai) > 0
        ? Number(proposal.GiaBaoGiaHienTai)
        : Number(proposal.GiaBaoGiaSi) > 0
          ? Number(proposal.GiaBaoGiaSi)
          : null;

    const proposalCodeList = (proposal.proposalIds || [proposal.MaDeXuat])
      .map((id) => `DX-${String(id).padStart(4, '0')}`)
      .join(', ');

    navigate(`/admin/purchase-orders/new${query ? `?${query}` : ''}`, {
      state: {
        proposalQuotePrice: quotePrice,
        proposalCode: proposalCodeList,
        proposalSkuIds: skuIds
      }
    });
  };

  // ─── Gom nhóm & lọc đề xuất từ NCC theo phiên bản ──────────────────────────
  const groupedProposals = useMemo(
    () => groupSupplierProposals(proposals),
    [proposals]
  );

  const proposalSummary = useMemo(
    () => summarizeGroupedProposals(groupedProposals),
    [groupedProposals]
  );

  const filteredProposals = useMemo(() => {
    return groupedProposals.filter((p) => {
      if (proposalStatusFilter !== 'ALL' && p.TrangThai !== proposalStatusFilter) {
        return false;
      }
      return matchesProposalGroupSearch(p, proposalSearch);
    });
  }, [groupedProposals, proposalStatusFilter, proposalSearch]);

  const openApproveModal = (proposal) => {
    setApproveTarget(proposal);
    // Tự động gợi ý danh mục trùng tên hãng sản xuất nếu có
    const matchedCat = categories.find(
      (c) =>
        String(c.TenLoaiSanPham || '').trim().toLowerCase() ===
        String(proposal.TenNhaSanXuat || '').trim().toLowerCase()
    );
    setApproveCategoryId(
      matchedCat
        ? String(matchedCat.MaLoaiSanPham)
        : categories.length === 1
        ? String(categories[0].MaLoaiSanPham)
        : ''
    );
    setApproveRetailPrice(
      proposal.GiaBanDuKien ? String(proposal.GiaBanDuKien) : ''
    );
    setApproveAdminNote(proposal.GhiChuAdmin || '');
  };

  // Tính % lãi dự kiến so với giá sỉ NCC
  const approveMarginInfo = useMemo(() => {
    if (!approveTarget) return null;
    const wholesale = Number(approveTarget.GiaBaoGiaSi) || 0;
    const retail = Number(approveRetailPrice);
    if (!wholesale || !Number.isFinite(retail) || retail <= 0) return null;
    const profit = retail - wholesale;
    const percent = (profit / wholesale) * 100;
    return {
      wholesale,
      retail,
      profit,
      percent
    };
  }, [approveTarget, approveRetailPrice]);

  const handleConfirmApproveProposal = async (e) => {
    e.preventDefault();
    if (!approveTarget) return;

    const parsedCategoryId = Number(approveCategoryId);
    if (!Number.isInteger(parsedCategoryId) || parsedCategoryId <= 0) {
      toast.error('Vui lòng chọn Danh mục sản phẩm');
      return;
    }

    const parsedRetailPrice = Number(approveRetailPrice);
    if (!Number.isFinite(parsedRetailPrice) || parsedRetailPrice <= 0) {
      toast.error('Vui lòng nhập Giá bán lẻ dự kiến lớn hơn 0');
      return;
    }

    const payload = {
      MaDanhMuc: parsedCategoryId,
      GiaBanLe: parsedRetailPrice
    };
    if (approveAdminNote.trim() !== '') {
      payload.GhiChuAdmin = approveAdminNote.trim();
    }

    try {
      setSubmittingProposal(true);
      const res = await api.post(
        `/admin/products/supplier-proposals/${approveTarget.MaDeXuat}/approve`,
        payload
      );
      toast.success(
        res.data?.message ||
          'Đã duyệt sản phẩm vào danh mục (Tồn kho 0, Ngừng bán) và lưu giá sỉ NCC!'
      );
      setApproveTarget(null);
      setApproveCategoryId('');
      setApproveRetailPrice('');
      setApproveAdminNote('');
      fetchProducts();
      fetchSupplierProposals();
    } catch (err) {
      toast.error(
        err.response?.data?.message || 'Không thể duyệt đề xuất sản phẩm'
      );
    } finally {
      setSubmittingProposal(false);
    }
  };

  const openRejectModal = (proposal) => {
    setRejectTarget(proposal);
    setRejectReason('');
  };

  const handleConfirmRejectProposal = async (e) => {
    e.preventDefault();
    if (!rejectTarget) return;
    if (!rejectReason.trim()) {
      toast.error('Vui lòng nhập lý do từ chối');
      return;
    }

    try {
      setSubmittingProposal(true);
      const res = await api.post(
        `/admin/products/supplier-proposals/${rejectTarget.MaDeXuat}/reject`,
        { LyDoTuChoi: rejectReason.trim() }
      );
      toast.success(res.data?.message || 'Đã từ chối đề xuất sản phẩm');
      setRejectTarget(null);
      setRejectReason('');
      fetchSupplierProposals();
    } catch (err) {
      toast.error(
        err.response?.data?.message || 'Không thể từ chối đề xuất sản phẩm'
      );
    } finally {
      setSubmittingProposal(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto w-full space-y-6">
      {/* ── Page Header & Top Tab Switcher ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-ink tracking-tight">
            Quản lý sản phẩm
          </h2>
          <p className="text-xs sm:text-sm text-ink-muted mt-0.5">
            Quản trị danh mục sản phẩm theo biến thể SKU và xét duyệt đề xuất sản phẩm mới từ Nhà cung cấp
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={activeTab === 'products' ? fetchProducts : fetchSupplierProposals}
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-surface-card border border-line rounded-xl text-ink-secondary hover:text-ink hover:border-line-strong hover:bg-surface-subtle text-xs font-semibold transition-colors cursor-pointer"
            title="Tải lại danh sách"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${(activeTab === 'products' ? loading : loadingProposals) ? 'animate-spin text-brand-600' : ''}`} aria-hidden="true" />
            <span>Làm mới</span>
          </button>

          <button
            id="btn-add-product"
            type="button"
            onClick={() => navigate('/admin/products/create')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-brand-700 hover:bg-brand-800 text-white text-xs sm:text-sm font-semibold rounded-xl transition-colors shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Thêm sản phẩm</span>
          </button>
        </div>
      </div>

      {/* ── Main Tabbed Container ── */}
      <div className="bg-surface-card border border-line rounded-2xl overflow-hidden">
        {/* Tabs Header */}
        <div className="flex flex-wrap items-center gap-1 px-4 sm:px-5 pt-3 border-b border-line bg-canvas/40">
          <button
            type="button"
            onClick={() => handleTabChange('products')}
            className={`inline-flex items-center gap-2 px-4 py-3 text-xs sm:text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'products'
                ? 'border-brand-700 text-brand-700'
                : 'border-transparent text-ink-muted hover:text-ink'
            }`}
          >
            <Package className="w-4 h-4" aria-hidden="true" />
            <span>Danh sách sản phẩm</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                activeTab === 'products'
                  ? 'bg-brand-100 text-brand-700'
                  : 'bg-surface-subtle text-ink-muted'
              }`}
            >
              {products.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleTabChange('proposals')}
            className={`inline-flex items-center gap-2 px-4 py-3 text-xs sm:text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'proposals'
                ? 'border-brand-700 text-brand-700'
                : 'border-transparent text-ink-muted hover:text-ink'
            }`}
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            <span>Sản phẩm mới từ NCC</span>
            {proposalSummary.ChoDuyet > 0 ? (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-status-warning-bg text-status-warning-text border border-status-warning-border tabular-nums">
                {proposalSummary.ChoDuyet} chờ duyệt
              </span>
            ) : (
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                  activeTab === 'proposals'
                    ? 'bg-brand-100 text-brand-700'
                    : 'bg-surface-subtle text-ink-muted'
                }`}
              >
                {proposalSummary.ALL}
              </span>
            )}
          </button>
        </div>

        {activeTab === 'products' ? (
          <>
            {/* Search & Count Toolbar */}
            <div className="p-4 sm:p-5 border-b border-line-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative w-full sm:w-96">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-subtle pointer-events-none" aria-hidden="true" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm theo tên sản phẩm, màu sắc, dung lượng, SKU..."
                  className="w-full pl-10 pr-8 py-2 bg-surface-subtle/50 border border-line rounded-xl text-ink text-sm placeholder-ink-subtle focus:outline-none focus:bg-surface-card focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Xóa tìm kiếm"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-subtle hover:text-ink transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>

              <span className="text-xs text-ink-muted whitespace-nowrap tabular-nums">
                Hiển thị <strong className="text-ink font-semibold">{filteredProducts.length}</strong> sản phẩm
              </span>
            </div>

            {loading ? (
              <div className="flex flex-col items-center justify-center py-16 text-ink-muted space-y-3">
                <RefreshCw className="w-7 h-7 animate-spin text-brand-600" aria-hidden="true" />
                <p className="text-sm font-medium">Đang tải danh sách sản phẩm...</p>
              </div>
            ) : error ? (
              <div className="flex flex-col items-center justify-center py-16 text-center px-4 space-y-3">
                <AlertTriangle className="w-10 h-10 text-status-warning" aria-hidden="true" />
                <p className="text-ink-secondary font-medium text-sm">{error}</p>
                <button
                  type="button"
                  onClick={fetchProducts}
                  className="px-4 py-2 bg-surface-subtle text-brand-700 hover:bg-surface-hover text-xs font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  Thử lại
                </button>
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center px-4 space-y-3">
                <Package className="w-10 h-10 text-ink-subtle opacity-40" aria-hidden="true" />
                <p className="text-ink-secondary font-medium text-sm">
                  {searchQuery ? `Không tìm thấy sản phẩm nào khớp với "${searchQuery}"` : 'Chưa có sản phẩm nào trong hệ thống.'}
                </p>
              </div>
            ) : (
              <div className="w-full overflow-x-auto lg:overflow-x-visible">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-line bg-surface-subtle/70 text-ink-muted text-[11px] font-semibold uppercase tracking-wider">
                      <th className="py-3.5 pl-5 pr-2 w-12 text-center whitespace-nowrap">STT</th>
                      <th className="py-3.5 px-2.5 w-16 text-center whitespace-nowrap">Ảnh</th>
                      <th className="py-3.5 px-3">Tên sản phẩm</th>
                      <th className="py-3.5 px-3">Biến thể &amp; Tồn kho</th>
                      <th className="py-3.5 px-3 text-right whitespace-nowrap">Giá bán</th>
                      <th className="py-3.5 px-3 text-right whitespace-nowrap">Tổng tồn</th>
                      <th className="py-3.5 px-3 text-center whitespace-nowrap">Trạng thái</th>
                      <th className="py-3.5 pl-2.5 pr-5 text-right w-24 whitespace-nowrap">Hành động</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-line-subtle text-sm text-ink-secondary">
                    {paginatedProducts.map((item, index) => {
                      const displayVariants = getDisplayVariants(item);
                      const totalStock = getAggregatedStock(item);
                      const priceRange = getPriceRange(item);
                      const isStopped = item.TrangThai === 'NgungBan';

                      return (
                        <tr
                          key={item.MaSanPham}
                          className="hover:bg-surface-subtle/50 transition-colors group"
                        >
                          <td className="py-3.5 pl-5 pr-2 text-center font-medium text-ink-subtle text-xs tabular-nums">
                            {(currentPage - 1) * ITEMS_PER_PAGE + index + 1}
                          </td>

                          <td className="py-3.5 px-2.5 text-center">
                            <div className="w-11 h-11 rounded-xl bg-surface-subtle overflow-hidden mx-auto flex items-center justify-center relative">
                              {item.Anh ? (
                                <img
                                  src={item.Anh}
                                  alt={item.TenSanPham}
                                  className="w-full h-full object-cover"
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
                                <ImageIcon className="w-5 h-5" aria-hidden="true" />
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-3 min-w-0">
                            <div className="font-semibold text-ink group-hover:text-brand-700 transition-colors">
                              {item.TenSanPham}
                            </div>
                          </td>

                          <td className="py-3.5 px-3">
                            {displayVariants.length === 0 ? (
                              <span className="text-xs text-ink-subtle">Chưa cấu hình biến thể</span>
                            ) : (
                              <div className="flex flex-wrap gap-1.5">
                                {displayVariants.map((variant, vIdx) => {
                                  const vStock = Number(variant.TonKho ?? variant.tonKho) || 0;
                                  const vPrice = Number(variant.GiaBan ?? variant.giaBan) || 0;
                                  const vImport = Number(variant.GiaNhapGanNhat ?? variant.giaNhapGanNhat) || 0;
                                  const vSku = variant.MaSKU ?? variant.maSKU ?? '';
                                  const vImg = variant.AnhBienThe ?? variant.anhBienThe ?? '';
                                  const isLowPrice = vPrice > 0 && vImport > 0 && vPrice <= vImport;

                                  return (
                                    <div
                                      key={variant.MaBienThe ?? variant.maBienThe ?? vIdx}
                                      title={`SKU: ${vSku || 'N/A'} | Giá bán: ${formatVND(vPrice)} | Giá nhập gần nhất: ${formatVND(vImport)}`}
                                      className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs ${
                                        isLowPrice
                                          ? 'bg-accent-50 text-accent-700'
                                          : 'bg-surface-subtle text-ink-secondary'
                                      }`}
                                    >
                                      {vImg && (
                                        <img
                                          src={vImg}
                                          alt={variant.MauSac || 'Màu sắc'}
                                          className="w-4 h-4 rounded object-cover shrink-0"
                                          onError={(e) => {
                                            e.currentTarget.style.display = 'none';
                                          }}
                                        />
                                      )}
                                      <span className="font-medium">
                                        {formatVariantName(variant)}
                                      </span>
                                      <span
                                        className={`inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-bold tabular-nums ${
                                          vStock > 10
                                            ? 'bg-status-success-bg text-status-success-text'
                                            : vStock > 0
                                            ? 'bg-status-warning-bg text-status-warning-text'
                                            : 'bg-surface-card text-ink-muted'
                                        }`}
                                      >
                                        {vStock}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-3 text-right whitespace-nowrap tabular-nums">
                            <div className="font-bold text-ink">
                              {formatVND(priceRange.min)}
                            </div>
                            {priceRange.max > priceRange.min && (
                              <div className="text-[11px] text-ink-muted font-medium">
                                đến {formatVND(priceRange.max)}
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-3 text-right whitespace-nowrap tabular-nums">
                            <span className="font-bold text-ink">
                              {totalStock.toLocaleString('vi-VN')}
                            </span>
                          </td>

                          <td className="py-3.5 px-3 text-center whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${
                                isStopped
                                  ? 'bg-surface-subtle text-ink-muted border-line'
                                  : 'bg-status-success-bg text-status-success-text border-status-success-border'
                              }`}
                            >
                              {isStopped ? 'Ngừng bán' : 'Đang bán'}
                            </span>
                          </td>

                          <td className="py-3.5 pl-2.5 pr-5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => navigate(`/admin/products/edit/${item.MaSanPham}`)}
                                className="p-2 rounded-lg bg-surface-card hover:bg-brand-50 text-ink-muted hover:text-brand-700 border border-line hover:border-brand-200 transition-colors cursor-pointer"
                                title="Sửa sản phẩm"
                                aria-label="Sửa sản phẩm"
                              >
                                <Edit3 className="w-4 h-4" aria-hidden="true" />
                              </button>

                              <button
                                type="button"
                                onClick={() => confirmDelete(item)}
                                className="p-2 rounded-lg bg-surface-card hover:bg-status-danger-bg text-ink-muted hover:text-status-danger border border-line hover:border-status-danger-border transition-colors cursor-pointer"
                                title="Xóa sản phẩm"
                                aria-label="Xóa sản phẩm"
                              >
                                <Trash2 className="w-4 h-4" aria-hidden="true" />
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
                totalPages={totalPages}
                totalItems={filteredProducts.length}
                itemsPerPage={ITEMS_PER_PAGE}
                onPageChange={setCurrentPage}
                className="border-t border-line"
              />
            )}
          </>
        ) : (
          /* TAB 2: ĐỀ XUẤT SẢN PHẨM MỚI TỪ NHÀ CUNG CẤP */
          <div>
            {/* Filter & Search Toolbar */}
            <div className="p-4 sm:p-5 border-b border-line-subtle flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { key: 'ALL', label: 'Tất cả', count: proposalSummary.ALL },
                  { key: 'ChoDuyet', label: 'Chờ duyệt', count: proposalSummary.ChoDuyet },
                  { key: 'DaDuyet', label: 'Đã duyệt vào danh mục', count: proposalSummary.DaDuyet },
                  { key: 'TuChoi', label: 'Từ chối', count: proposalSummary.TuChoi }
                ].map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setProposalStatusFilter(tab.key)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      proposalStatusFilter === tab.key
                        ? 'bg-brand-700 text-white border-brand-700'
                        : 'bg-surface-card text-ink-secondary border-line hover:bg-surface-subtle'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                        proposalStatusFilter === tab.key
                          ? 'bg-white/20 text-white'
                          : 'bg-surface-subtle text-ink-muted'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                ))}
              </div>

              <div className="relative w-full lg:w-72">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-subtle pointer-events-none" aria-hidden="true" />
                <input
                  type="text"
                  value={proposalSearch}
                  onChange={(e) => setProposalSearch(e.target.value)}
                  placeholder="Tìm tên máy, NCC, hãng, màu sắc..."
                  className="w-full pl-10 pr-8 py-2 bg-surface-subtle/50 border border-line rounded-xl text-sm text-ink placeholder-ink-subtle focus:outline-none focus:bg-surface-card focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
                />
                {proposalSearch && (
                  <button
                    type="button"
                    onClick={() => setProposalSearch('')}
                    aria-label="Xóa tìm kiếm"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-subtle hover:text-ink cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {/* Proposals Table */}
            {loadingProposals ? (
              <div className="flex flex-col items-center justify-center py-16 text-ink-muted space-y-3">
                <RefreshCw className="w-7 h-7 animate-spin text-brand-600" aria-hidden="true" />
                <p className="text-sm font-medium">Đang tải danh sách đề xuất từ NCC...</p>
              </div>
            ) : filteredProposals.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center px-4 space-y-2">
                <Sparkles className="w-9 h-9 text-ink-subtle opacity-40" aria-hidden="true" />
                <p className="text-sm font-semibold text-ink-secondary">
                  Không có đề xuất sản phẩm mới nào phù hợp
                </p>
              </div>
            ) : (
              <div className="w-full overflow-x-auto lg:overflow-x-visible">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-line bg-surface-subtle/70 text-ink-muted text-[11px] font-semibold uppercase tracking-wider">
                      <th className="py-3.5 pl-5 pr-3">Sản phẩm đề xuất</th>
                      <th className="py-3.5 px-3 whitespace-nowrap">Nhà cung cấp &amp; Hãng</th>
                      <th className="py-3.5 px-3 text-right whitespace-nowrap">Giá sỉ chào bán</th>
                      <th className="py-3.5 px-3 text-right whitespace-nowrap">Giá bán lẻ dự kiến</th>
                      <th className="py-3.5 px-3 text-center whitespace-nowrap">Trạng thái</th>
                      <th className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">Hành động</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-subtle text-sm text-ink-secondary">
                    {filteredProposals.map((p) => {
                      const statusMeta =
                        PROPOSAL_STATUS_META[p.TrangThai] || PROPOSAL_STATUS_META.ChoDuyet;
                      const wholesale = Number(p.GiaBaoGiaSi) || 0;
                      const retail = Number(p.GiaBanDuKien) || 0;
                      const marginPct =
                        wholesale > 0 && retail > 0
                          ? (((retail - wholesale) / wholesale) * 100).toFixed(1)
                          : null;

                      const variantsList = Array.isArray(p.variants) && p.variants.length > 0
                        ? p.variants
                        : [{ MaDeXuat: p.MaDeXuat, MauSac: p.MauSac, AnhSanPham: p.AnhSanPham, MaSKUDaTao: p.MaSKUDaTao }];

                      return (
                        <tr key={p.groupKey || p.MaDeXuat} className="hover:bg-surface-subtle/50 transition-colors">
                          <td className="py-4 pl-5 pr-3 align-top">
                            <div className="flex items-start gap-3">
                              <div className="w-11 h-11 rounded-xl bg-surface-subtle overflow-hidden shrink-0 flex items-center justify-center">
                                {p.AnhSanPham ? (
                                  <img
                                    src={p.AnhSanPham}
                                    alt={p.TenSanPham}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <ImageIcon className="w-5 h-5 text-ink-subtle" aria-hidden="true" />
                                )}
                              </div>
                              <div className="min-w-0 space-y-1.5">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  {variantsList.map((v) => (
                                    <span
                                      key={v.MaDeXuat}
                                      className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-brand-50 text-brand-700 border border-brand-200"
                                    >
                                      DX-{String(v.MaDeXuat).padStart(4, '0')}
                                    </span>
                                  ))}
                                  <span className="font-semibold text-ink">
                                    {p.TenSanPham}
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
                                  {p.DungLuong && (
                                    <span>
                                      Dung lượng: <strong className="text-ink-secondary">{p.DungLuong}</strong>
                                    </span>
                                  )}
                                  <span>·</span>
                                  <span>
                                    Màu sắc ({variantsList.length}):
                                  </span>
                                  {variantsList.map((v) => (
                                    <span
                                      key={`color-${v.MaDeXuat}`}
                                      title={v.MaSKUDaTao ? `SKU: ${v.MaSKUDaTao}` : v.MauSac}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-surface-subtle border border-line text-[11px] font-medium text-ink-secondary"
                                    >
                                      {v.AnhSanPham && (
                                        <img
                                          src={v.AnhSanPham}
                                          alt={v.MauSac}
                                          className="w-3.5 h-3.5 rounded object-cover shrink-0"
                                        />
                                      )}
                                      <span>{v.MauSac}</span>
                                      {v.MaSKUDaTao && (
                                        <span className="font-mono text-[10px] font-bold text-status-success-text">
                                          ({v.MaSKUDaTao})
                                        </span>
                                      )}
                                    </span>
                                  ))}
                                </div>
                                {p.ThongSoTomTat && (
                                  <p className="text-xs text-ink-muted line-clamp-2 max-w-md">
                                    {p.ThongSoTomTat}
                                  </p>
                                )}
                                {p.GhiChuNCC && (
                                  <p className="text-[11px] text-ink-muted">
                                    Ghi chú NCC: &ldquo;{p.GhiChuNCC}&rdquo;
                                  </p>
                                )}
                                {p.GhiChuAdmin && (
                                  <p className="text-[11px] text-brand-700 font-medium">
                                    Ghi chú Admin: {p.GhiChuAdmin}
                                  </p>
                                )}
                                {p.TrangThai === 'TuChoi' && p.LyDoTuChoi && (
                                  <p className="text-[11px] text-status-danger-text font-medium">
                                    Lý do từ chối: {p.LyDoTuChoi}
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>

                          <td className="py-4 px-3 align-top">
                            <div className="flex items-center gap-1.5 font-semibold text-ink text-xs">
                              <Building2 className="w-3.5 h-3.5 text-ink-subtle shrink-0" aria-hidden="true" />
                              <span>{p.TenNhaCungCap}</span>
                            </div>
                            <div className="text-xs text-ink-muted mt-1">
                              Hãng: <strong className="text-ink-secondary">{p.TenNhaSanXuat}</strong>
                            </div>
                          </td>

                          <td className="py-4 px-3 align-top text-right whitespace-nowrap tabular-nums">
                            <span className="inline-flex items-center gap-1 font-bold text-status-success-text">
                              <Tag className="w-3.5 h-3.5" aria-hidden="true" />
                              {p.minWholesalePrice && p.maxWholesalePrice && p.minWholesalePrice !== p.maxWholesalePrice
                                ? `${formatVND(p.minWholesalePrice)} – ${formatVND(p.maxWholesalePrice)}`
                                : formatVND(p.GiaBaoGiaSi)}
                            </span>
                          </td>

                          <td className="py-4 px-3 align-top text-right whitespace-nowrap tabular-nums">
                            {p.GiaBanDuKien ? (
                              <div>
                                <span className="font-bold text-ink">
                                  {formatVND(p.GiaBanDuKien)}
                                </span>
                                {marginPct !== null && (
                                  <p className={`text-[11px] font-semibold mt-0.5 ${Number(marginPct) > 0 ? 'text-status-success-text' : 'text-status-danger-text'}`}>
                                    {Number(marginPct) >= 0 ? `+${marginPct}%` : `${marginPct}%`} biên
                                  </p>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs text-ink-subtle">Chưa nhập</span>
                            )}
                          </td>

                          <td className="py-4 px-3 align-top text-center whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${statusMeta.className}`}
                            >
                              {statusMeta.label}
                            </span>
                          </td>

                          <td className="py-4 pl-3 pr-5 align-top text-right whitespace-nowrap">
                            {p.TrangThai === 'ChoDuyet' ? (
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openApproveModal(p)}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-status-success hover:bg-status-success-strong text-white text-xs font-semibold transition-colors cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                  Duyệt
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openRejectModal(p)}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-status-danger-bg hover:bg-status-danger-border/35 text-status-danger-text border border-status-danger-border text-xs font-semibold transition-colors cursor-pointer"
                                >
                                  <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                  Từ chối
                                </button>
                              </div>
                            ) : p.TrangThai === 'DaDuyet' ? (
                              <button
                                type="button"
                                onClick={() => handleOrderProposalPO(p)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-700 hover:bg-brand-800 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                              >
                                <ClipboardList className="w-3.5 h-3.5" aria-hidden="true" />
                                Đặt hàng ngay
                              </button>
                            ) : (
                              <span className="text-xs text-ink-subtle">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal Confirmation Xóa Sản phẩm */}
      {deleteTarget &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/55 animate-backdrop-in"
            role="dialog"
            aria-modal="true"
            onClick={() => !isDeleting && setDeleteTarget(null)}
          >
          <div
            className="relative w-full max-w-md bg-surface-card rounded-2xl p-6 shadow-modal space-y-4 animate-modal-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-status-danger-bg border border-status-danger-border flex items-center justify-center text-status-danger shrink-0">
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-ink">Xác nhận xóa sản phẩm</h3>
                <p className="text-xs text-ink-muted">Thao tác này không thể hoàn tác</p>
              </div>
            </div>

            <div className="bg-surface-subtle rounded-xl p-3.5 text-sm text-ink-secondary">
              Bạn có chắc chắn muốn xóa sản phẩm <strong className="text-status-danger-text">"{deleteTarget.TenSanPham}"</strong> không?
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={isDeleting}
                className="px-4 py-2 rounded-xl border border-line bg-surface-card text-ink-secondary hover:bg-surface-subtle text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
              >
                Hủy bỏ
              </button>

              <button
                type="button"
                onClick={handleExecuteDelete}
                disabled={isDeleting}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-status-danger hover:bg-status-danger-strong text-white text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isDeleting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    <span>Đang xóa...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Đồng ý xóa</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Modal Duyệt đề xuất sản phẩm mới vào danh mục */}
      {approveTarget &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/55 animate-backdrop-in"
            role="dialog"
            aria-modal="true"
            onClick={(e) => {
              if (e.target === e.currentTarget && !submittingProposal) {
                setApproveTarget(null);
              }
            }}
          >
            <form
              onSubmit={handleConfirmApproveProposal}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-lg bg-surface-card rounded-2xl shadow-modal overflow-hidden animate-modal-in"
            >
            <div className="px-6 py-4 border-b border-line flex items-center justify-between bg-status-success-bg/50">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-status-success-bg border border-status-success-border text-status-success flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-ink">
                    Duyệt sản phẩm mới vào danh mục
                  </h3>
                  <p className="text-xs text-ink-muted">
                    Tạo {approveTarget.variants?.length > 1 ? `${approveTarget.variants.length} SKU màu sắc` : 'SKU'} (Tồn kho 0, Ngừng bán) &amp; lưu giá sỉ của {approveTarget.TenNhaCungCap}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={submittingProposal}
                onClick={() => setApproveTarget(null)}
                aria-label="Đóng"
                className="p-1.5 rounded-lg text-ink-subtle hover:text-ink hover:bg-surface-subtle cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="p-3.5 rounded-xl bg-surface-subtle/75 space-y-2 text-sm">
                <div className="font-bold text-ink">
                  {approveTarget.TenSanPham}
                </div>
                <div className="text-xs text-ink-secondary">
                  Dung lượng: <strong>{approveTarget.DungLuong}</strong> · Hãng:{' '}
                  <strong>{approveTarget.TenNhaSanXuat}</strong>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="text-ink-muted">
                    Màu sắc sẽ duyệt ({approveTarget.variants?.length || 1}):
                  </span>
                  {(approveTarget.variants || [{ MaDeXuat: approveTarget.MaDeXuat, MauSac: approveTarget.MauSac }]).map((v) => (
                    <span
                      key={v.MaDeXuat}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-surface-card border border-line text-[11px] font-semibold text-ink"
                    >
                      {v.MauSac}
                    </span>
                  ))}
                </div>
                <div className="text-xs text-status-success-text font-semibold tabular-nums">
                  Giá sỉ NCC chào bán: {formatVND(approveTarget.GiaBaoGiaSi)}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-ink-secondary">
                  Danh mục sản phẩm <span className="text-status-danger">*</span>
                </label>
                <select
                  required
                  value={approveCategoryId}
                  onChange={(e) => setApproveCategoryId(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-line bg-surface-card text-ink focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 outline-none"
                >
                  <option value="">-- Chọn danh mục sản phẩm --</option>
                  {categories.map((cat) => (
                    <option key={cat.MaLoaiSanPham} value={cat.MaLoaiSanPham}>
                      {cat.TenLoaiSanPham}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-ink-secondary">
                  Giá bán lẻ dự kiến (VNĐ) <span className="text-status-danger">*</span>
                </label>
                <input
                  type="number"
                  min={1}
                  step="any"
                  required
                  value={approveRetailPrice}
                  onChange={(e) => setApproveRetailPrice(e.target.value)}
                  placeholder="34990000"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-line bg-surface-card text-ink tabular-nums focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 outline-none"
                />
                {approveMarginInfo && (
                  <div
                    className={`mt-1.5 px-3 py-2 rounded-xl text-xs flex items-center justify-between gap-2 tabular-nums ${
                      approveMarginInfo.profit > 0
                        ? 'bg-status-success-bg text-status-success-text'
                        : 'bg-status-danger-bg text-status-danger-text'
                    }`}
                  >
                    <span>
                      Lãi dự kiến:{' '}
                      <strong>
                        {approveMarginInfo.profit >= 0 ? '+' : ''}
                        {formatVND(approveMarginInfo.profit)}
                      </strong>{' '}
                      / máy
                    </span>
                    <span className="font-bold">
                      {approveMarginInfo.percent >= 0 ? '+' : ''}
                      {approveMarginInfo.percent.toFixed(1)}% so với giá sỉ
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-ink-secondary">
                  Ghi chú Admin — tùy chọn
                </label>
                <textarea
                  rows={2}
                  maxLength={255}
                  value={approveAdminNote}
                  onChange={(e) => setApproveAdminNote(e.target.value)}
                  placeholder="Nhập ghi chú duyệt (nếu có)..."
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-line bg-surface-card text-ink placeholder-ink-subtle focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 outline-none resize-none"
                />
              </div>
            </div>

            <div className="px-6 py-4 bg-canvas border-t border-line-subtle flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={submittingProposal}
                onClick={() => setApproveTarget(null)}
                className="px-4 py-2 rounded-xl border border-line bg-surface-card text-ink-secondary text-xs font-semibold hover:bg-surface-subtle cursor-pointer disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={
                  submittingProposal ||
                  !approveCategoryId ||
                  !approveRetailPrice ||
                  Number(approveRetailPrice) <= 0
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-status-success hover:bg-status-success-strong text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {submittingProposal ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    Đang duyệt...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Xác nhận duyệt vào danh mục
                  </>
                )}
              </button>
            </div>
          </form>
        </div>,
        document.body
      )}

      {/* Modal Từ chối đề xuất sản phẩm mới từ NCC */}
      {rejectTarget &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/55 animate-backdrop-in"
            role="dialog"
            aria-modal="true"
            onClick={(e) => {
              if (e.target === e.currentTarget && !submittingProposal) {
                setRejectTarget(null);
              }
            }}
          >
            <form
              onSubmit={handleConfirmRejectProposal}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-md bg-surface-card rounded-2xl shadow-modal overflow-hidden animate-modal-in"
            >
            <div className="px-6 py-4 border-b border-line flex items-center justify-between bg-status-danger-bg/60">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-status-danger-bg border border-status-danger-border text-status-danger flex items-center justify-center shrink-0">
                  <XCircle className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-ink">
                    Từ chối đề xuất sản phẩm
                  </h3>
                  <p className="text-xs text-ink-muted">
                    {rejectTarget.TenSanPham} ({rejectTarget.MauSac}{rejectTarget.DungLuong ? ` · ${rejectTarget.DungLuong}` : ''})
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={submittingProposal}
                onClick={() => setRejectTarget(null)}
                aria-label="Đóng"
                className="p-1.5 rounded-lg text-ink-subtle hover:text-ink hover:bg-surface-subtle cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-6 space-y-3">
              <label className="block text-xs font-semibold text-ink-secondary">
                Lý do từ chối <span className="text-status-danger">*</span>
              </label>
              <textarea
                rows={3}
                maxLength={255}
                required
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Nhập lý do từ chối đề xuất sản phẩm..."
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-line bg-surface-card text-ink placeholder-ink-subtle focus:border-status-danger focus:ring-2 focus:ring-status-danger/15 outline-none resize-none"
              />
            </div>

            <div className="px-6 py-4 bg-canvas border-t border-line-subtle flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={submittingProposal}
                onClick={() => setRejectTarget(null)}
                className="px-4 py-2 rounded-xl border border-line bg-surface-card text-ink-secondary text-xs font-semibold hover:bg-surface-subtle cursor-pointer disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={submittingProposal || !rejectReason.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-status-danger hover:bg-status-danger-strong text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {submittingProposal ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    Đang xử lý...
                  </>
                ) : (
                  <>
                    <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    Xác nhận từ chối
                  </>
                )}
              </button>
            </div>
          </form>
        </div>,
        document.body
      )}

    </div>
  );
};

export default ProductListPage;
