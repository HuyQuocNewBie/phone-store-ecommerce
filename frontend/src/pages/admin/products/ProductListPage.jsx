import React, { useState, useEffect, useMemo, useCallback } from 'react';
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

const PROPOSAL_STATUS_META = {
  ChoDuyet: {
    label: 'Chờ duyệt',
    className: 'bg-amber-50 text-amber-700 border-amber-200'
  },
  DaDuyet: {
    label: 'Đã duyệt vào danh mục',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200'
  },
  TuChoi: {
    label: 'Đã từ chối',
    className: 'bg-rose-50 text-rose-700 border-rose-200'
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
  const [proposalSummary, setProposalSummary] = useState({
    ALL: 0,
    ChoDuyet: 0,
    DaDuyet: 0,
    TuChoi: 0
  });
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
        if (res.data.summary) {
          setProposalSummary(res.data.summary);
        }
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
    if (proposal.MaBienTheDaTao) {
      params.set('skuId', String(proposal.MaBienTheDaTao));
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

    navigate(`/admin/purchase-orders/new${query ? `?${query}` : ''}`, {
      state: {
        proposalQuotePrice: quotePrice,
        proposalCode: `DX-${String(proposal.MaDeXuat).padStart(4, '0')}`
      }
    });
  };

  // ─── Lọc đề xuất từ NCC ──────────────────────────────────────────────────────
  const filteredProposals = useMemo(() => {
    const q = proposalSearch.toLowerCase().trim();
    return proposals.filter((p) => {
      if (proposalStatusFilter !== 'ALL' && p.TrangThai !== proposalStatusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        (p.TenSanPham || '').toLowerCase().includes(q) ||
        (p.NhomSanPham || '').toLowerCase().includes(q) ||
        (p.TenNhaCungCap || '').toLowerCase().includes(q) ||
        (p.TenNhaSanXuat || '').toLowerCase().includes(q) ||
        (p.MauSac || '').toLowerCase().includes(q) ||
        (p.DungLuong || '').toLowerCase().includes(q)
      );
    });
  }, [proposals, proposalStatusFilter, proposalSearch]);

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
    <div className="p-6 max-w-7xl mx-auto space-y-6">

      {/* ── Thanh Tab chuyển đổi: Sản phẩm hệ thống | Đề xuất mới từ NCC ── */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => handleTabChange('products')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
            activeTab === 'products'
              ? 'bg-sky-600 text-white shadow-sm shadow-sky-600/20'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Package className="w-4 h-4" />
          <span>Danh sách sản phẩm</span>
          <span
            className={`px-2 py-0.5 rounded-full text-xs font-bold ${
              activeTab === 'products'
                ? 'bg-white/20 text-white'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            {products.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleTabChange('proposals')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
            activeTab === 'proposals'
              ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/20'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>Sản phẩm mới từ NCC</span>
          {proposalSummary.ChoDuyet > 0 ? (
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                activeTab === 'proposals'
                  ? 'bg-amber-300 text-slate-900'
                  : 'bg-amber-100 text-amber-800 border border-amber-200'
              }`}
            >
              {proposalSummary.ChoDuyet} chờ duyệt
            </span>
          ) : (
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                activeTab === 'proposals'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {proposalSummary.ALL}
            </span>
          )}
        </button>
      </div>

      {activeTab === 'products' ? (
        <>
          {/* ── Toolbar trên bảng ── */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-6">
        {/* Ô tìm kiếm */}
        <div className="relative w-full sm:w-80 md:w-96">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm theo tên sản phẩm, màu sắc, dung lượng, SKU..."
            className="w-full pl-10 pr-8 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-800 text-sm placeholder-slate-400 focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 transition-all shadow-sm"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Phía BÊN PHẢI */}
        <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
          <span className="text-xs text-slate-500 whitespace-nowrap">
            Tổng số: <strong className="text-sky-600 font-semibold">{filteredProducts.length}</strong> sản phẩm
          </span>

          {/* Nút Làm mới */}
          <button
            onClick={fetchProducts}
            className="p-2.5 bg-white border border-slate-200 rounded-xl text-slate-500 hover:text-slate-700 hover:border-slate-300 hover:bg-slate-50 transition-all shadow-sm cursor-pointer"
            title="Tải lại danh sách"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          {/* Nút Thêm sản phẩm */}
          <button
            id="btn-add-product"
            onClick={() => navigate('/admin/products/create')}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-gradient-to-r from-sky-500 to-violet-600 hover:from-sky-400 hover:to-violet-500 text-white text-sm font-semibold rounded-xl shadow-lg shadow-sky-500/20 transition-all hover:scale-[1.02] active:scale-[0.98] shrink-0 cursor-pointer"
          >
            <Plus className="w-5 h-5" />
            <span>Thêm sản phẩm</span>
          </button>
        </div>
      </div>

      {/* ── Bảng Danh Sách Sản Phẩm ── */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-16 text-slate-400 space-y-3">
            <RefreshCw className="w-8 h-8 animate-spin text-sky-500" />
            <p className="text-sm font-medium">Đang tải danh sách sản phẩm...</p>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center py-16 text-center px-4 space-y-3">
            <AlertTriangle className="w-10 h-10 text-amber-400" />
            <p className="text-slate-600 font-medium text-sm">{error}</p>
            <button
              onClick={fetchProducts}
              className="px-4 py-2 bg-slate-100 border border-slate-200 text-sky-600 hover:bg-slate-200 text-xs font-semibold rounded-xl transition-all cursor-pointer"
            >
              Thử lại
            </button>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center px-4 space-y-3">
            <Package className="w-12 h-12 text-slate-300" />
            <p className="text-slate-500 font-medium text-sm">
              {searchQuery ? `Không tìm thấy sản phẩm nào khớp với "${searchQuery}"` : 'Chưa có sản phẩm nào trong hệ thống.'}
            </p>
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 text-xs font-semibold uppercase tracking-wider">
                  <th className="py-4 px-4 w-14 text-center">STT</th>
                  <th className="py-4 px-4 w-20 text-center">Ảnh</th>
                  <th className="py-4 px-5 min-w-[180px]">Tên sản phẩm</th>
                  <th className="py-4 px-5 min-w-[260px]">Màu sắc &amp; Tồn kho</th>
                  <th className="py-4 px-5 text-right whitespace-nowrap">Giá bán</th>
                  <th className="py-4 px-5 text-center whitespace-nowrap">Tổng tồn kho</th>
                  <th className="py-4 px-5 text-center whitespace-nowrap">Trạng thái</th>
                  <th className="py-4 px-5 text-center w-32">Hành động</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 text-sm text-slate-700">
                {paginatedProducts.map((item, index) => {
                  const displayVariants = getDisplayVariants(item);
                  const totalStock = getAggregatedStock(item);
                  const priceRange = getPriceRange(item);
                  const isStopped = item.TrangThai === 'NgungBan';

                  return (
                    <tr
                      key={item.MaSanPham}
                      className="hover:bg-slate-50 transition-colors group"
                    >
                      {/* STT */}
                      <td className="py-4 px-4 text-center font-medium text-slate-400 text-xs">
                        {(currentPage - 1) * ITEMS_PER_PAGE + index + 1}
                      </td>

                      {/* Ảnh đại diện */}
                      <td className="py-4 px-4 text-center">
                        <div className="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden mx-auto flex items-center justify-center relative shadow-sm">
                          {item.Anh ? (
                            <img
                              src={item.Anh}
                              alt={item.TenSanPham}
                              className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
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
                            className={`w-full h-full items-center justify-center text-slate-400 ${
                              item.Anh ? 'hidden' : 'flex'
                            }`}
                          >
                            <ImageIcon className="w-5 h-5" />
                          </div>
                        </div>
                      </td>

                      {/* Tên Sản Phẩm */}
                      <td className="py-4 px-5">
                        <div className="font-semibold text-slate-800 group-hover:text-sky-600 transition-colors">
                          {item.TenSanPham}
                        </div>
                        {item.NhomSanPham && (
                          <div className="text-[11px] mt-1 flex flex-wrap items-center">
                            <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-600 font-medium border border-sky-100">
                              {item.NhomSanPham}
                            </span>
                          </div>
                        )}
                      </td>

                      {/* Danh sách Màu sắc kèm tồn kho riêng */}
                      <td className="py-4 px-5">
                        {displayVariants.length === 0 ? (
                          <span className="text-xs text-slate-400 italic">Chưa cấu hình màu sắc</span>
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
                                  className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-xs bg-white shadow-xs ${
                                    isLowPrice
                                      ? 'border-orange-300 bg-orange-50/40'
                                      : 'border-slate-200'
                                  }`}
                                >
                                  {vImg && (
                                    <img
                                      src={vImg}
                                      alt={variant.MauSac || 'Màu sắc'}
                                      className="w-4 h-4 rounded object-cover border border-slate-200 shrink-0"
                                      onError={(e) => {
                                        e.currentTarget.style.display = 'none';
                                      }}
                                    />
                                  )}
                                  <span className="font-medium text-slate-700">
                                    {formatVariantName(variant)}
                                  </span>
                                  <span
                                    className={`inline-flex items-center px-1.5 py-0.5 rounded-md text-[11px] font-bold ${
                                      vStock > 10
                                        ? 'bg-emerald-50 text-emerald-700'
                                        : vStock > 0
                                        ? 'bg-amber-50 text-amber-700'
                                        : 'bg-slate-100 text-slate-500'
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

                      {/* Giá bán */}
                      <td className="py-4 px-5 text-right whitespace-nowrap">
                        <div className="font-bold text-sky-600">
                          {formatVND(priceRange.min)}
                        </div>
                        {priceRange.max > priceRange.min && (
                          <div className="text-[11px] text-slate-400 font-medium">
                            đến {formatVND(priceRange.max)}
                          </div>
                        )}
                      </td>

                      {/* Tổng Tồn Kho: chỉ hiển thị con số thuần */}
                      <td className="py-4 px-5 text-center whitespace-nowrap">
                        <span className="font-bold text-slate-800 tabular-nums">
                          {totalStock}
                        </span>
                      </td>

                      {/* Trạng thái kinh doanh riêng biệt */}
                      <td className="py-4 px-5 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${
                            isStopped
                              ? 'bg-slate-100 text-slate-600 border-slate-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          {isStopped ? 'Ngừng bán' : 'Đang bán'}
                        </span>
                      </td>

                      {/* Hành động */}
                      <td className="py-4 px-5 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => navigate(`/admin/products/edit/${item.MaSanPham}`)}
                            className="p-2.5 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl bg-slate-100 hover:bg-sky-50 text-slate-500 hover:text-sky-600 border border-slate-200 hover:border-sky-200 transition-all cursor-pointer"
                            title="Sửa sản phẩm"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>

                          <button
                            onClick={() => confirmDelete(item)}
                            className="p-2.5 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-500 hover:text-rose-500 border border-slate-200 hover:border-rose-200 transition-all cursor-pointer"
                            title="Xóa sản phẩm"
                          >
                            <Trash2 className="w-4 h-4" />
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
            className="border-t border-slate-200"
          />
        )}
      </div>
        </>
      ) : (
        /* ── TAB 2: ĐỀ XUẤT SẢN PHẨM MỚI TỪ NHÀ CUNG CẤP ── */
        <div className="space-y-5">
          <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200/80 flex items-start gap-3 text-sm text-indigo-900">
            <Info className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-semibold">
                Quy trình duyệt sản phẩm mới từ Nhà cung cấp
              </p>
              <p className="text-xs text-indigo-700 leading-relaxed">
                Khi Admin bấm <strong>Duyệt vào danh mục</strong>, hệ thống sẽ tạo ngay sản phẩm &amp; biến thể SKU trong <strong>Quản lý sản phẩm</strong> với <strong>Tồn kho = 0</strong> và trạng thái <strong>Ngừng bán</strong> (ẩn khỏi trang chủ khách hàng cho tới khi nhập kho), đồng thời lưu báo giá sỉ để Admin tạo <strong>Đơn đặt hàng PO</strong>.
              </p>
            </div>
          </div>

          {/* Toolbar lọc & tìm kiếm đề xuất */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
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
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[11px] ${
                      proposalStatusFilter === tab.key
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2.5">
              <div className="relative flex-1 sm:w-72">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={proposalSearch}
                  onChange={(e) => setProposalSearch(e.target.value)}
                  placeholder="Tìm tên máy, NCC, hãng, màu sắc..."
                  className="w-full pl-10 pr-8 py-2 bg-white border border-slate-200 rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
                {proposalSearch && (
                  <button
                    type="button"
                    onClick={() => setProposalSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={fetchSupplierProposals}
                className="p-2.5 bg-white border border-slate-200 rounded-xl text-slate-500 hover:text-slate-700 hover:bg-slate-50 transition-all shadow-sm cursor-pointer"
                title="Làm mới danh sách đề xuất"
              >
                <RefreshCw
                  className={`w-4 h-4 ${loadingProposals ? 'animate-spin' : ''}`}
                />
              </button>
            </div>
          </div>

          {/* Danh sách đề xuất */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
            {loadingProposals ? (
              <div className="flex flex-col items-center justify-center py-16 text-slate-400 space-y-3">
                <RefreshCw className="w-8 h-8 animate-spin text-indigo-500" />
                <p className="text-sm font-medium">Đang tải danh sách đề xuất từ NCC...</p>
              </div>
            ) : filteredProposals.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center px-4 space-y-2">
                <Sparkles className="w-10 h-10 text-slate-300" />
                <p className="text-sm font-medium text-slate-600">
                  Không có đề xuất sản phẩm mới nào phù hợp
                </p>
              </div>
            ) : (
              <div className="w-full overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 text-xs font-semibold uppercase tracking-wider">
                      <th className="py-3.5 px-4">Sản phẩm đề xuất</th>
                      <th className="py-3.5 px-4">Nhà cung cấp &amp; Hãng</th>
                      <th className="py-3.5 px-4 text-right">Giá sỉ chào bán</th>
                      <th className="py-3.5 px-4 text-right">Giá bán lẻ</th>
                      <th className="py-3.5 px-4 text-center">Trạng thái</th>
                      <th className="py-3.5 px-4 text-center">Hành động</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm text-slate-700">
                    {filteredProposals.map((p) => {
                      const statusMeta =
                        PROPOSAL_STATUS_META[p.TrangThai] || PROPOSAL_STATUS_META.ChoDuyet;
                      return (
                        <tr key={p.MaDeXuat} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-4 px-4 align-top">
                            <div className="flex items-start gap-3">
                              <div className="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                                {p.AnhSanPham ? (
                                  <img
                                    src={p.AnhSanPham}
                                    alt={p.TenSanPham}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <ImageIcon className="w-5 h-5 text-slate-400" />
                                )}
                              </div>
                              <div className="min-w-0 space-y-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-100">
                                    DX-{String(p.MaDeXuat).padStart(4, '0')}
                                  </span>
                                  {p.MaSKUDaTao && (
                                    <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                                      SKU: {p.MaSKUDaTao}
                                    </span>
                                  )}
                                  <span className="font-semibold text-slate-900">
                                    {p.TenSanPham}
                                  </span>
                                </div>
                                <div className="text-xs text-slate-500">
                                  Màu: <strong className="text-slate-700">{p.MauSac}</strong> • Dung lượng:{' '}
                                  <strong className="text-slate-700">{p.DungLuong}</strong>
                                </div>
                                {p.ThongSoTomTat && (
                                  <p className="text-xs text-slate-500 line-clamp-2 max-w-md">
                                    {p.ThongSoTomTat}
                                  </p>
                                )}
                                {p.GhiChuNCC && (
                                  <p className="text-[11px] text-slate-500 italic">
                                    Ghi chú NCC: &quot;{p.GhiChuNCC}&quot;
                                  </p>
                                )}
                                {p.GhiChuAdmin && (
                                  <p className="text-[11px] text-indigo-700">
                                    Ghi chú Admin: {p.GhiChuAdmin}
                                  </p>
                                )}
                                {p.TrangThai === 'TuChoi' && p.LyDoTuChoi && (
                                  <p className="text-[11px] text-rose-600 font-medium">
                                    Lý do từ chối: {p.LyDoTuChoi}
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>

                          <td className="py-4 px-4 align-top">
                            <div className="flex items-center gap-1.5 font-semibold text-slate-800 text-xs">
                              <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span>{p.TenNhaCungCap}</span>
                            </div>
                            <div className="text-xs text-slate-500 mt-1">
                              Hãng: <strong className="text-slate-700">{p.TenNhaSanXuat}</strong>
                            </div>
                          </td>

                          <td className="py-4 px-4 align-top text-right whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                              <Tag className="w-3.5 h-3.5" />
                              {formatVND(p.GiaBaoGiaSi)}
                            </span>
                          </td>

                          <td className="py-4 px-4 align-top text-right whitespace-nowrap">
                            {p.GiaBanDuKien ? (
                              <span className="font-semibold text-sky-700">
                                {formatVND(p.GiaBanDuKien)}
                              </span>
                            ) : (
                              <span className="text-xs text-slate-400 italic">Chưa nhập</span>
                            )}
                          </td>

                          <td className="py-4 px-4 align-top text-center whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${statusMeta.className}`}
                            >
                              {statusMeta.label}
                            </span>
                          </td>

                          <td className="py-4 px-4 align-top text-center whitespace-nowrap">
                            {p.TrangThai === 'ChoDuyet' ? (
                              <div className="flex items-center justify-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => openApproveModal(p)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Duyệt vào danh mục
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openRejectModal(p)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold transition-colors cursor-pointer"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  Từ chối
                                </button>
                              </div>
                            ) : p.TrangThai === 'DaDuyet' ? (
                              <button
                                type="button"
                                onClick={() => handleOrderProposalPO(p)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                              >
                                <ClipboardList className="w-3.5 h-3.5" />
                                Đặt hàng (PO) ngay
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400">—</span>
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
        </div>
      )}

      {/* ── Modal Confirmation Xóa Sản phẩm ── */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-500 shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-800">Xác nhận xóa sản phẩm</h3>
                <p className="text-xs text-slate-500">Thao tác này không thể hoàn tác</p>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-sm text-slate-700">
              Bạn có chắc chắn muốn xóa sản phẩm <strong className="text-rose-500">"{deleteTarget.TenSanPham}"</strong> không?
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={isDeleting}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
              >
                Hủy bỏ
              </button>

              <button
                type="button"
                onClick={handleExecuteDelete}
                disabled={isDeleting}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-semibold shadow-lg shadow-rose-500/20 transition-all disabled:opacity-50 cursor-pointer"
              >
                {isDeleting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Đang xóa...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Đồng ý Xóa</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal Duyệt đề xuất sản phẩm mới vào danh mục ── */}
      {approveTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submittingProposal) {
              setApproveTarget(null);
            }
          }}
        >
          <form
            onSubmit={handleConfirmApproveProposal}
            className="relative w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Duyệt sản phẩm mới vào danh mục
                  </h3>
                  <p className="text-xs text-slate-500">
                    Tạo SKU (Tồn kho 0, Ngừng bán) &amp; lưu giá sỉ của {approveTarget.TenNhaCungCap}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={submittingProposal}
                onClick={() => setApproveTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-sm">
                <div className="font-bold text-slate-900">
                  {approveTarget.TenSanPham}
                </div>
                <div className="text-xs text-slate-600">
                  Màu: <strong>{approveTarget.MauSac}</strong> • Dung lượng:{' '}
                  <strong>{approveTarget.DungLuong}</strong> • Hãng:{' '}
                  <strong>{approveTarget.TenNhaSanXuat}</strong>
                </div>
                <div className="text-xs text-emerald-700 font-semibold">
                  Giá sỉ NCC chào bán: {formatVND(approveTarget.GiaBaoGiaSi)}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-800 leading-relaxed">
                <strong>Lưu ý:</strong> Sản phẩm sẽ được thêm vào <strong>Quản lý sản phẩm</strong> với <strong>Tồn kho = 0</strong> và trạng thái <strong>Ngừng bán</strong> (chưa hiển thị trên trang khách hàng cho tới khi nhập kho) để Admin đặt đơn PO lô đầu tiên.
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Danh mục sản phẩm <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={approveCategoryId}
                  onChange={(e) => setApproveCategoryId(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none"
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
                <label className="block text-xs font-semibold text-slate-700">
                  Giá bán lẻ dự kiến (VNĐ) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  min={1}
                  step="any"
                  required
                  value={approveRetailPrice}
                  onChange={(e) => setApproveRetailPrice(e.target.value)}
                  placeholder="VD: 34990000"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none"
                />
                {approveMarginInfo && (
                  <div
                    className={`mt-1.5 px-3 py-2 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                      approveMarginInfo.profit > 0
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-rose-50 border-rose-200 text-rose-700'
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
                    <span
                      className={`px-2 py-0.5 rounded-full font-bold ${
                        approveMarginInfo.profit > 0
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {approveMarginInfo.percent >= 0 ? '+' : ''}
                      {approveMarginInfo.percent.toFixed(1)}% so với giá sỉ
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Ghi chú Admin — tùy chọn
                </label>
                <textarea
                  rows={2}
                  maxLength={255}
                  value={approveAdminNote}
                  onChange={(e) => setApproveAdminNote(e.target.value)}
                  placeholder="VD: Duyệt nhập thử lô đầu 10 máy..."
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none resize-none"
                />
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={submittingProposal}
                onClick={() => setApproveTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-100 cursor-pointer disabled:opacity-50"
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
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm cursor-pointer disabled:opacity-50"
              >
                {submittingProposal ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    Đang duyệt...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Xác nhận duyệt vào danh mục
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ── Modal Từ chối đề xuất sản phẩm mới từ NCC ── */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submittingProposal) {
              setRejectTarget(null);
            }
          }}
        >
          <form
            onSubmit={handleConfirmRejectProposal}
            className="relative w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center">
                  <XCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Từ chối đề xuất sản phẩm
                  </h3>
                  <p className="text-xs text-slate-500">
                    {rejectTarget.TenSanPham} ({rejectTarget.MauSac})
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={submittingProposal}
                onClick={() => setRejectTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-3">
              <label className="block text-xs font-semibold text-slate-700">
                Lý do từ chối <span className="text-rose-500">*</span>
              </label>
              <textarea
                rows={3}
                maxLength={255}
                required
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="VD: Giá sỉ cao hơn mặt bằng thị trường / chưa có kế hoạch kinh doanh dòng này..."
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20 outline-none resize-none"
              />
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={submittingProposal}
                onClick={() => setRejectTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-100 cursor-pointer disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={submittingProposal || !rejectReason.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-sm cursor-pointer disabled:opacity-50"
              >
                {submittingProposal ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    Đang xử lý...
                  </>
                ) : (
                  <>
                    <XCircle className="w-3.5 h-3.5" />
                    Xác nhận từ chối
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

    </div>
  );
};

export default ProductListPage;
