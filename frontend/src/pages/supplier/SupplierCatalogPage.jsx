import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Tags,
  RefreshCw,
  Search,
  Building2,
  Phone,
  Mail,
  MapPin,
  Package,
  CheckCircle2,
  Clock,
  Barcode,
  Loader2,
  Save,
  RotateCcw,
  AlertCircle,
  ShieldCheck,
  Check,
  Plus,
  Sparkles,
  XCircle,
  Image as ImageIcon,
  Layers,
  X,
  Filter,
  ArrowRight,
} from 'lucide-react';
import api from '../../services/api';
import { formatVND, formatDateTime } from '../../utils/formatters';

const QUOTE_FILTER_TABS = [
  { id: 'ALL', label: 'Tất cả phiên bản' },
  { id: 'QUOTED', label: 'Đã báo giá' },
  { id: 'UNQUOTED', label: 'Chưa báo giá' },
];

const PROPOSAL_STATUS_TABS = [
  { id: 'ALL', label: 'Tất cả đề xuất' },
  { id: 'ChoDuyet', label: 'Chờ duyệt' },
  { id: 'DaDuyet', label: 'Đã duyệt' },
  { id: 'TuChoi', label: 'Từ chối' },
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

const toPriceInputString = (price) => {
  if (price === null || price === undefined || price === '') return '';
  const num = Number(price);
  if (!Number.isFinite(num) || num <= 0) return '';
  return Number.isInteger(num) ? String(num) : String(num);
};

const isRowDirty = (item, draft) => {
  if (!draft) return false;
  const savedPrice =
    item.GiaBaoGia !== null && item.GiaBaoGia !== undefined
      ? Number(item.GiaBaoGia)
      : null;
  const draftPriceRaw = String(draft.GiaBaoGia ?? '').trim();

  let priceChanged = false;
  if (savedPrice === null) {
    priceChanged = draftPriceRaw !== '';
  } else if (draftPriceRaw === '') {
    priceChanged = true;
  } else {
    const parsedDraft = Number(draftPriceRaw);
    priceChanged =
      !Number.isFinite(parsedDraft) ||
      Math.round(parsedDraft * 100) !== Math.round(savedPrice * 100);
  }

  const savedNote = String(item.GhiChu || '').trim();
  const draftNote = String(draft.GhiChu ?? '').trim();
  return priceChanged || savedNote !== draftNote;
};

const buildDraftsFromItems = (catalogItems = []) => {
  const next = {};
  for (const item of catalogItems) {
    next[item.MaSanPham] = {
      GiaBaoGia: toPriceInputString(item.GiaBaoGia),
      GhiChu: item.GhiChu || '',
    };
  }
  return next;
};

const getProposalStatusMeta = (status) => {
  switch (status) {
    case 'DaDuyet':
      return {
        label: 'Đã duyệt & Đưa vào danh mục',
        icon: CheckCircle2,
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };
    case 'TuChoi':
      return {
        label: 'Từ chối',
        icon: XCircle,
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
      };
    case 'ChoDuyet':
    default:
      return {
        label: 'Chờ duyệt',
        icon: Clock,
        badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
      };
  }
};

const SupplierCatalogPage = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // ── Main 2-Tab Navigation (đồng bộ với query ?tab=proposals) ──
  const initialTab =
    searchParams.get('tab') === 'proposals' ? 'proposals' : 'existing';
  const [activeMainTab, setActiveMainTab] = useState(initialTab);

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam === 'proposals' && activeMainTab !== 'proposals') {
      setActiveMainTab('proposals');
    } else if (tabParam === 'existing' && activeMainTab !== 'existing') {
      setActiveMainTab('existing');
    }
  }, [searchParams, activeMainTab]);

  // ── Shared Supplier Info & Authorized Brands ──
  const [supplierInfo, setSupplierInfo] = useState(null);
  const [brands, setBrands] = useState([]);

  // ── Tab 1: Existing Catalog Wholesale Pricing ──
  const [items, setItems] = useState([]);
  const [drafts, setDrafts] = useState({});
  const itemsRef = useRef([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [savingIds, setSavingIds] = useState({});
  const [batchSaving, setBatchSaving] = useState(false);

  const [activeQuoteTab, setActiveQuoteTab] = useState('ALL');
  const [selectedBrandId, setSelectedBrandId] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  // ── Tab 2: New Product Proposals ──
  const [proposals, setProposals] = useState([]);
  const [loadingProposals, setLoadingProposals] = useState(true);
  const [proposalStatusFilter, setProposalStatusFilter] = useState('ALL');
  const [proposalBrandFilter, setProposalBrandFilter] = useState('ALL');
  const [proposalSearchTerm, setProposalSearchTerm] = useState('');

  const fetchCatalog = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoadingCatalog(true);
    }
    try {
      const res = await api.get('/supplier/catalog');
      const loadedItems = Array.isArray(res.data?.data) ? res.data.data : [];
      const prevItemsMap = new Map(
        itemsRef.current.map((prev) => [Number(prev.MaSanPham), prev])
      );
      itemsRef.current = loadedItems;
      setItems(loadedItems);
      setDrafts((prevDrafts) => {
        const next = buildDraftsFromItems(loadedItems);
        for (const loaded of loadedItems) {
          const id = loaded.MaSanPham;
          const prevItem = prevItemsMap.get(Number(id));
          const prevDraft = prevDrafts[id];
          if (prevItem && prevDraft && isRowDirty(prevItem, prevDraft)) {
            next[id] = prevDraft;
          }
        }
        return next;
      });
      if (res.data?.supplier) setSupplierInfo(res.data.supplier);
      if (Array.isArray(res.data?.brands)) setBrands(res.data.brands);
    } catch (err) {
      if (!silent) {
        toast.error(
          err.response?.data?.message ||
            'Không thể tải danh mục phân phối và bảng giá sỉ'
        );
      }
    } finally {
      if (!silent) {
        setLoadingCatalog(false);
      }
    }
  }, []);

  const fetchProposals = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoadingProposals(true);
    }
    try {
      const res = await api.get('/supplier/proposals');
      const loadedProposals = Array.isArray(res.data?.data) ? res.data.data : [];
      setProposals(loadedProposals);
      if (res.data?.supplier) {
        setSupplierInfo((prev) => prev || res.data.supplier);
      }
      if (Array.isArray(res.data?.brands)) {
        setBrands((prev) => (prev.length > 0 ? prev : res.data.brands));
      }
    } catch (err) {
      if (!silent) {
        toast.error(
          err.response?.data?.message ||
            'Không thể tải danh sách sản phẩm mới đã chào bán'
        );
      }
    } finally {
      if (!silent) {
        setLoadingProposals(false);
      }
    }
  }, []);

  const handleRefreshAll = useCallback(() => {
    fetchCatalog();
    fetchProposals();
  }, [fetchCatalog, fetchProposals]);

  useEffect(() => {
    fetchCatalog();
    fetchProposals();
  }, [fetchCatalog, fetchProposals]);

  const handleSwitchMainTab = (tabId) => {
    setActiveMainTab(tabId);
    const nextParams = new URLSearchParams(searchParams);
    if (tabId === 'proposals') {
      nextParams.set('tab', 'proposals');
    } else {
      nextParams.delete('tab');
    }
    setSearchParams(nextParams, { replace: true });
    // Đồng bộ ngầm dữ liệu mới nhất giữa 2 tab khi chuyển tab
    fetchCatalog({ silent: true });
    fetchProposals({ silent: true });
  };

  const handleJumpToCatalogSku = (proposal) => {
    setActiveQuoteTab('ALL');
    setSelectedBrandId('ALL');
    setSearchTerm(proposal.MaSKUDaTao || proposal.TenSanPham || '');
    handleSwitchMainTab('existing');
  };

  const handleGoToCreateProposal = () => {
    if (brands.length === 0) {
      toast.error(
        'Tài khoản của bạn chưa được gán hãng phân phối nào. Vui lòng liên hệ Quản trị viên SmartZone.'
      );
      return;
    }
    navigate('/supplier/catalog/proposals/new', {
      state: { brands, supplierInfo },
    });
  };

  // ── Shared Derived Brand List (hợp nhất từ hãng được gán & dữ liệu 2 tab) ──
  const availableBrands = useMemo(() => {
    const map = new Map();
    for (const b of brands) {
      if (b?.MaNhaSanXuat) {
        map.set(Number(b.MaNhaSanXuat), {
          MaNhaSanXuat: Number(b.MaNhaSanXuat),
          TenNhaSanXuat: b.TenNhaSanXuat || `Hãng #${b.MaNhaSanXuat}`,
        });
      }
    }
    for (const item of items) {
      if (item?.MaNhaSanXuat && !map.has(Number(item.MaNhaSanXuat))) {
        map.set(Number(item.MaNhaSanXuat), {
          MaNhaSanXuat: Number(item.MaNhaSanXuat),
          TenNhaSanXuat: item.TenNhaSanXuat || `Hãng #${item.MaNhaSanXuat}`,
        });
      }
    }
    for (const p of proposals) {
      if (p?.MaNhaSanXuat && !map.has(Number(p.MaNhaSanXuat))) {
        map.set(Number(p.MaNhaSanXuat), {
          MaNhaSanXuat: Number(p.MaNhaSanXuat),
          TenNhaSanXuat: p.TenNhaSanXuat || `Hãng #${p.MaNhaSanXuat}`,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      String(a.TenNhaSanXuat).localeCompare(String(b.TenNhaSanXuat), 'vi')
    );
  }, [brands, items, proposals]);

  // ── Tab 1 Derived Data ──
  const catalogSummary = useMemo(() => {
    const totalProducts = items.length;
    const totalVariants = items.reduce(
      (sum, item) => sum + (Array.isArray(item.variants) ? item.variants.length : 0),
      0
    );
    const quotedCount = items.filter((item) => item.DaBaoGia).length;
    return {
      ALL: totalProducts,
      QUOTED: quotedCount,
      UNQUOTED: totalProducts - quotedCount,
      totalVariants,
      brandCount: brands.length,
    };
  }, [items, brands]);

  const dirtyItems = useMemo(
    () => items.filter((item) => isRowDirty(item, drafts[item.MaSanPham])),
    [items, drafts]
  );

  const filteredItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return items.filter((item) => {
      if (activeQuoteTab === 'QUOTED' && !item.DaBaoGia) return false;
      if (activeQuoteTab === 'UNQUOTED' && item.DaBaoGia) return false;

      if (
        selectedBrandId !== 'ALL' &&
        String(item.MaNhaSanXuat) !== String(selectedBrandId)
      ) {
        return false;
      }

      if (q) {
        const matchProduct =
          (item.TenSanPham || '').toLowerCase().includes(q) ||
          (item.NhomSanPham || '').toLowerCase().includes(q) ||
          (item.DungLuong || '').toLowerCase().includes(q) ||
          (item.TenNhaSanXuat || '').toLowerCase().includes(q) ||
          (item.GhiChu || '').toLowerCase().includes(q);

        const matchVariant = (item.variants || []).some(
          (v) =>
            (v.MauSac || '').toLowerCase().includes(q) ||
            (v.MaSKU || '').toLowerCase().includes(q)
        );

        if (!matchProduct && !matchVariant) return false;
      }

      return true;
    });
  }, [items, activeQuoteTab, selectedBrandId, searchTerm]);

  // ── Tab 2 Derived Data ──
  const proposalSummary = useMemo(() => {
    const counts = {
      ALL: proposals.length,
      ChoDuyet: 0,
      DaDuyet: 0,
      TuChoi: 0,
    };
    for (const p of proposals) {
      if (Object.prototype.hasOwnProperty.call(counts, p.TrangThai)) {
        counts[p.TrangThai] += 1;
      }
    }
    return counts;
  }, [proposals]);

  const filteredProposals = useMemo(() => {
    const q = proposalSearchTerm.trim().toLowerCase();
    return proposals.filter((item) => {
      if (proposalStatusFilter !== 'ALL' && item.TrangThai !== proposalStatusFilter) {
        return false;
      }
      if (
        proposalBrandFilter !== 'ALL' &&
        String(item.MaNhaSanXuat) !== String(proposalBrandFilter)
      ) {
        return false;
      }
      if (q) {
        const matched =
          (item.TenSanPham || '').toLowerCase().includes(q) ||
          (item.NhomSanPham || '').toLowerCase().includes(q) ||
          (item.TenNhaSanXuat || '').toLowerCase().includes(q) ||
          (item.DungLuong || '').toLowerCase().includes(q) ||
          (item.MauSac || '').toLowerCase().includes(q) ||
          (item.ThongSoTomTat || '').toLowerCase().includes(q) ||
          (item.GhiChuNCC || '').toLowerCase().includes(q) ||
          (item.GhiChuAdmin || '').toLowerCase().includes(q) ||
          (item.LyDoTuChoi || '').toLowerCase().includes(q) ||
          (item.MaSKUDaTao || '').toLowerCase().includes(q) ||
          `#${item.MaDeXuat}`.includes(q);
        if (!matched) return false;
      }
      return true;
    });
  }, [proposals, proposalStatusFilter, proposalBrandFilter, proposalSearchTerm]);

  // ── Tab 1 Handlers ──
  const handleDraftChange = (maSanPham, field, value) => {
    setDrafts((prev) => ({
      ...prev,
      [maSanPham]: {
        ...(prev[maSanPham] || { GiaBaoGia: '', GhiChu: '' }),
        [field]: value,
      },
    }));
  };

  const handleResetAllDirty = () => {
    setDrafts(buildDraftsFromItems(items));
    toast.success('Đã hoàn tác các thay đổi chưa lưu');
  };

  const handleResetRow = (item) => {
    setDrafts((prev) => ({
      ...prev,
      [item.MaSanPham]: {
        GiaBaoGia: toPriceInputString(item.GiaBaoGia),
        GhiChu: item.GhiChu || '',
      },
    }));
  };

  const applySavedItems = (savedList) => {
    const updatedMap = new Map(savedList.map((u) => [Number(u.MaSanPham), u]));
    const updatedByVariantMap = new Map();
    for (const u of savedList) {
      if (Array.isArray(u.variants)) {
        for (const v of u.variants) {
          if (v?.MaBienThe) {
            updatedByVariantMap.set(Number(v.MaBienThe), u);
          }
        }
      }
    }

    setItems((prev) => {
      const next = prev.map((item) => updatedMap.get(Number(item.MaSanPham)) || item);
      itemsRef.current = next;
      return next;
    });
    setDrafts((prev) => {
      const next = { ...prev };
      for (const updated of savedList) {
        next[updated.MaSanPham] = {
          GiaBaoGia: toPriceInputString(updated.GiaBaoGia),
          GhiChu: updated.GhiChu || '',
        };
      }
      return next;
    });
    // Đồng bộ giá sỉ hiện tại sang Tab 2 ngay lập tức nếu phiên bản xuất phát từ đề xuất
    setProposals((prev) =>
      prev.map((p) => {
        const updated =
          (p.MaSanPhamDaTao && updatedMap.get(Number(p.MaSanPhamDaTao))) ||
          (p.MaBienTheDaTao && updatedByVariantMap.get(Number(p.MaBienTheDaTao)));
        if (!updated) return p;
        return {
          ...p,
          GiaBaoGiaHienTai: updated.GiaBaoGia,
          NgayCapNhatBaoGia: updated.NgayCapNhat ?? p.NgayCapNhatBaoGia,
        };
      })
    );
  };

  const handleSaveRow = async (item) => {
    const draft = drafts[item.MaSanPham] || { GiaBaoGia: '', GhiChu: '' };
    const rawPrice = String(draft.GiaBaoGia ?? '').trim();
    const parsedPrice = Number(rawPrice);

    if (!rawPrice || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      toast.error(
        `Vui lòng nhập đơn giá báo giá sỉ (> 0 ₫) cho phiên bản ${item.TenSanPham}`
      );
      return;
    }

    const trimmedNote = String(draft.GhiChu ?? '').trim();
    if (trimmedNote.length > 255) {
      toast.error(
        `Ghi chú của phiên bản ${item.TenSanPham} không được vượt quá 255 ký tự`
      );
      return;
    }

    setSavingIds((prev) => ({ ...prev, [item.MaSanPham]: true }));
    try {
      const res = await api.post('/supplier/catalog/quote', {
        MaSanPham: item.MaSanPham,
        GiaBaoGia: parsedPrice,
        GhiChu: trimmedNote,
      });
      const saved = res.data?.data;
      if (saved) {
        applySavedItems(Array.isArray(saved) ? saved : [saved]);
      }
      const colorCount = item.variants?.length || 0;
      toast.success(
        res.data?.message ||
          `Đã lưu báo giá sỉ cho ${item.TenSanPham} (${colorCount} màu sắc)`
      );
    } catch (err) {
      toast.error(
        err.response?.data?.message ||
          `Không thể lưu báo giá cho phiên bản ${item.TenSanPham}`
      );
    } finally {
      setSavingIds((prev) => {
        const next = { ...prev };
        delete next[item.MaSanPham];
        return next;
      });
    }
  };

  const handleSaveAllDirty = async () => {
    if (dirtyItems.length === 0) return;

    const payload = [];
    for (const item of dirtyItems) {
      const draft = drafts[item.MaSanPham] || { GiaBaoGia: '', GhiChu: '' };
      const rawPrice = String(draft.GiaBaoGia ?? '').trim();
      const parsedPrice = Number(rawPrice);

      if (!rawPrice || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
        toast.error(
          `${item.TenSanPham}: Đơn giá báo giá sỉ phải lớn hơn 0`
        );
        return;
      }

      const trimmedNote = String(draft.GhiChu ?? '').trim();
      if (trimmedNote.length > 255) {
        toast.error(
          `${item.TenSanPham}: Ghi chú không được vượt quá 255 ký tự`
        );
        return;
      }

      payload.push({
        MaSanPham: item.MaSanPham,
        GiaBaoGia: parsedPrice,
        GhiChu: trimmedNote,
      });
    }

    setBatchSaving(true);
    try {
      const res = await api.post('/supplier/catalog/quote', {
        quotes: payload,
      });
      const saved = res.data?.data;
      if (saved) {
        applySavedItems(Array.isArray(saved) ? saved : [saved]);
      }
      toast.success(
        res.data?.message ||
          `Đã lưu bảng giá sỉ cho ${payload.length} phiên bản sản phẩm`
      );
    } catch (err) {
      toast.error(
        err.response?.data?.message ||
          'Không thể lưu hàng loạt bảng giá sỉ'
      );
    } finally {
      setBatchSaving(false);
    }
  };

  const isRefreshing = loadingCatalog || loadingProposals;

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      {/* ── Banner Thông tin Nhà cung cấp & Hãng phân phối ── */}
      <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 rounded-2xl p-5 sm:p-6 text-white shadow-lg shadow-emerald-600/15">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/15 backdrop-blur-xs text-xs font-semibold">
              <Tags className="w-3.5 h-3.5" />
              <span>Bảng giá sỉ &amp; Danh mục phân phối SmartZone</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight truncate">
              {supplierInfo?.TenNhaCungCap || 'Đơn vị Nhà cung cấp'}
            </h2>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-emerald-50/95">
              {supplierInfo?.EmailNCC && (
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5" />
                  {supplierInfo.EmailNCC}
                </span>
              )}
              {supplierInfo?.SoDienThoaiNCC && (
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5" />
                  {supplierInfo.SoDienThoaiNCC}
                </span>
              )}
              {supplierInfo?.DiaChiNCC && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" />
                  {supplierInfo.DiaChiNCC}
                </span>
              )}
            </div>

            {brands.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-100">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Hãng được phép phân phối:
                </span>
                {brands.map((brand) => (
                  <span
                    key={brand.MaNhaSanXuat}
                    className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-white/20 border border-white/25 text-xs font-bold text-white"
                  >
                    {brand.TenNhaSanXuat}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {activeMainTab === 'existing' ? (
              <button
                type="button"
                onClick={handleSaveAllDirty}
                disabled={dirtyItems.length === 0 || batchSaving || loadingCatalog}
                title={
                  dirtyItems.length > 0
                    ? `Lưu ${dirtyItems.length} phiên bản đã thay đổi vào bảng báo giá`
                    : 'Nhập hoặc chỉnh sửa đơn giá của một hoặc nhiều phiên bản để lưu hàng loạt'
                }
                className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-all ${
                  dirtyItems.length > 0
                    ? 'bg-white text-emerald-700 hover:bg-emerald-50 shadow-md cursor-pointer disabled:opacity-60'
                    : 'bg-white/15 text-white/75 border border-white/20 cursor-not-allowed'
                }`}
              >
                {batchSaving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                {dirtyItems.length > 0
                  ? `Lưu bảng báo giá (${dirtyItems.length})`
                  : 'Lưu bảng báo giá'}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleGoToCreateProposal}
                disabled={brands.length === 0}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white text-emerald-700 hover:bg-emerald-50 text-sm font-extrabold shadow-md transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Plus className="w-4 h-4" />
                Chào bán sản phẩm / phiên bản mới
              </button>
            )}

            <button
              type="button"
              onClick={handleRefreshAll}
              disabled={isRefreshing || batchSaving}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-sm font-semibold transition-all cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
              Làm mới
            </button>
          </div>
        </div>
      </div>

      {/* ── Thanh chuyển 2 Tab Chính ── */}
      <div className="bg-white rounded-2xl border border-slate-200 p-2 shadow-2xs flex flex-col sm:flex-row gap-2">
        <button
          type="button"
          onClick={() => handleSwitchMainTab('existing')}
          className={`flex-1 flex items-center justify-between gap-3 px-4 py-3 rounded-xl text-left transition-all cursor-pointer ${
            activeMainTab === 'existing'
              ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/20'
              : 'bg-transparent text-slate-600 hover:bg-slate-50'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                activeMainTab === 'existing'
                  ? 'bg-white/20 text-white'
                  : 'bg-emerald-50 text-emerald-600'
              }`}
            >
              <Tags className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold leading-snug truncate">
                Bảng giá sỉ sản phẩm hiện có
              </p>
              <p
                className={`text-xs truncate ${
                  activeMainTab === 'existing' ? 'text-emerald-100' : 'text-slate-400'
                }`}
              >
                Cập nhật giá sỉ cho các máy đã có trên SmartZone
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {dirtyItems.length > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-400 text-amber-950">
                {dirtyItems.length} chưa lưu
              </span>
            )}
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold ${
                activeMainTab === 'existing'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              {catalogSummary.ALL}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => handleSwitchMainTab('proposals')}
          className={`flex-1 flex items-center justify-between gap-3 px-4 py-3 rounded-xl text-left transition-all cursor-pointer ${
            activeMainTab === 'proposals'
              ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/20'
              : 'bg-transparent text-slate-600 hover:bg-slate-50'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                activeMainTab === 'proposals'
                  ? 'bg-white/20 text-white'
                  : 'bg-teal-50 text-teal-600'
              }`}
            >
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold leading-snug truncate">
                Chào bán sản phẩm mới
              </p>
              <p
                className={`text-xs truncate ${
                  activeMainTab === 'proposals' ? 'text-emerald-100' : 'text-slate-400'
                }`}
              >
                Đề xuất dòng máy &amp; phiên bản SmartZone chưa kinh doanh
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {proposalSummary.ChoDuyet > 0 && (
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                  activeMainTab === 'proposals'
                    ? 'bg-amber-300 text-amber-950'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {proposalSummary.ChoDuyet} chờ duyệt
              </span>
            )}
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold ${
                activeMainTab === 'proposals'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              {proposalSummary.ALL}
            </span>
          </div>
        </button>
      </div>

      {/* =====================================================================
          TAB 1: BẢNG GIÁ SỈ SẢN PHẨM HIỆN CÓ
         ===================================================================== */}
      {activeMainTab === 'existing' && (
        <div className="space-y-6">
          {/* ── KPI Cards ── */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <button
              type="button"
              onClick={() => setActiveQuoteTab('ALL')}
              className={`text-left p-4 rounded-2xl border bg-white transition-all cursor-pointer ${
                activeQuoteTab === 'ALL'
                  ? 'border-emerald-400 ring-2 ring-emerald-100 shadow-sm'
                  : 'border-slate-200 hover:border-emerald-300'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-500">
                  Tổng phiên bản phân phối
                </span>
                <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
                  <Package className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-extrabold text-slate-900">
                {catalogSummary.ALL}
              </p>
              <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                {catalogSummary.totalVariants > 0
                  ? `Gồm ${catalogSummary.totalVariants} biến thể màu thuộc hãng được gán`
                  : 'Phiên bản thuộc hãng được gán'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveQuoteTab('QUOTED')}
              className={`text-left p-4 rounded-2xl border bg-white transition-all cursor-pointer ${
                activeQuoteTab === 'QUOTED'
                  ? 'border-emerald-400 ring-2 ring-emerald-100 shadow-sm'
                  : 'border-slate-200 hover:border-emerald-300'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-500">
                  Đã niêm yết giá sỉ
                </span>
                <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-extrabold text-slate-900">
                {catalogSummary.QUOTED}
              </p>
              <p className="text-[11px] text-emerald-600 font-medium mt-0.5">
                Sẵn sàng cho SmartZone đặt hàng
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveQuoteTab('UNQUOTED')}
              className={`text-left p-4 rounded-2xl border bg-white transition-all cursor-pointer ${
                activeQuoteTab === 'UNQUOTED'
                  ? 'border-amber-400 ring-2 ring-amber-100 shadow-sm'
                  : 'border-slate-200 hover:border-amber-300'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-500">
                  Chưa báo giá
                </span>
                <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                  <Clock className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-extrabold text-slate-900">
                {catalogSummary.UNQUOTED}
              </p>
              <p className="text-[11px] text-amber-600 font-medium mt-0.5">
                Cần khai báo đơn giá sỉ
              </p>
            </button>

            <div className="p-4 rounded-2xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-500">
                  Hãng phân phối
                </span>
                <div className="w-8 h-8 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center">
                  <Building2 className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-extrabold text-slate-900">
                {catalogSummary.brandCount}
              </p>
              <p className="text-[11px] text-teal-600 font-medium mt-0.5 truncate">
                {brands.length > 0
                  ? brands.map((b) => b.TenNhaSanXuat).join(', ')
                  : 'Chưa gán hãng'}
              </p>
            </div>
          </div>

          {/* ── Thanh Bộ lọc & Tìm kiếm ── */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-2xs">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {QUOTE_FILTER_TABS.map((tab) => {
                  const isActive = activeQuoteTab === tab.id;
                  const count = catalogSummary[tab.id] ?? 0;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveQuoteTab(tab.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                        isActive
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200/80'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                          isActive
                            ? 'bg-white/20 text-white'
                            : 'bg-white text-slate-600'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}

                <div className="relative inline-flex items-center">
                  <Filter className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
                  <select
                    aria-label="Lọc theo hãng sản xuất"
                    value={selectedBrandId}
                    onChange={(e) => setSelectedBrandId(e.target.value)}
                    className="pl-8 pr-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl text-slate-700 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 cursor-pointer"
                  >
                    <option value="ALL">
                      Tất cả hãng ({availableBrands.length})
                    </option>
                    {availableBrands.map((brand) => (
                      <option
                        key={brand.MaNhaSanXuat}
                        value={String(brand.MaNhaSanXuat)}
                      >
                        {brand.TenNhaSanXuat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="relative w-full lg:w-80 shrink-0">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Tìm tên phiên bản, dung lượng, màu sắc, mã SKU..."
                  className="w-full pl-9 pr-8 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 transition-all"
                />
                {searchTerm && (
                  <button
                    type="button"
                    aria-label="Xóa từ khóa tìm kiếm"
                    onClick={() => setSearchTerm('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Thanh thông báo thay đổi chưa lưu */}
            {dirtyItems.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs">
                <span className="inline-flex items-center gap-2 font-semibold text-amber-800">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                  Bạn đang có <strong>{dirtyItems.length}</strong> phiên bản thay
                  đổi đơn giá hoặc ghi chú chưa lưu vào bảng giá sỉ.
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleResetAllDirty}
                    disabled={batchSaving}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-amber-200 text-slate-700 hover:bg-slate-50 font-semibold cursor-pointer disabled:opacity-60"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Hoàn tác
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveAllDirty}
                    disabled={batchSaving}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-2xs cursor-pointer disabled:opacity-60"
                  >
                    {batchSaving ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    Lưu bảng báo giá ({dirtyItems.length})
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* ── Bảng Danh mục Sản phẩm & Niêm yết Giá sỉ ── */}
          {loadingCatalog ? (
            <div className="bg-white rounded-2xl border border-slate-200 py-16 flex flex-col items-center justify-center gap-3 text-slate-500">
              <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
              <p className="text-sm font-medium">
                Đang tải danh mục sản phẩm phân phối &amp; bảng giá sỉ...
              </p>
            </div>
          ) : items.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 py-16 px-4 text-center space-y-3">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
                <Tags className="w-7 h-7" />
              </div>
              <h3 className="text-base font-bold text-slate-800">
                Chưa có dòng sản phẩm phân phối nào
              </h3>
              <p className="text-sm text-slate-500 max-w-lg mx-auto">
                {brands.length === 0
                  ? 'Đơn vị của bạn hiện chưa được gắn thương hiệu phân phối trên hệ thống SmartZone. Vui lòng liên hệ Quản trị viên để cấu hình hãng phân phối.'
                  : 'Các thương hiệu bạn phân phối hiện chưa có phiên bản sản phẩm đang kinh doanh. Bạn có thể chủ động chào bán sản phẩm mới cho SmartZone!'}
              </p>
              {brands.length > 0 && (
                <button
                  type="button"
                  onClick={handleGoToCreateProposal}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-sm transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Chào bán sản phẩm / phiên bản mới
                </button>
              )}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 py-14 px-4 text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
                <Search className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-800">
                  Không tìm thấy phiên bản sản phẩm phù hợp
                </h3>
                <p className="text-sm text-slate-500 mt-1">
                  Thử thay đổi từ khóa tìm kiếm, hãng sản xuất hoặc bộ lọc trạng thái báo giá.
                </p>
              </div>
              {(activeQuoteTab !== 'ALL' || selectedBrandId !== 'ALL' || searchTerm.trim() !== '') && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveQuoteTab('ALL');
                    setSelectedBrandId('ALL');
                    setSearchTerm('');
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Xóa bộ lọc
                </button>
              )}
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-3.5 px-5 min-w-[260px]">
                        Sản phẩm / Phiên bản
                      </th>
                      <th className="py-3.5 px-4 min-w-[230px]">
                        Phân loại màu sắc (SKU)
                      </th>
                      <th className="py-3.5 px-4 min-w-[210px]">
                        Đơn giá báo giá sỉ (VNĐ)
                      </th>
                      <th className="py-3.5 px-4 min-w-[220px]">
                        Ghi chú chào giá
                      </th>
                      <th className="py-3.5 px-4 min-w-[145px]">Trạng thái</th>
                      <th className="py-3.5 px-5 text-right min-w-[140px]">
                        Thao tác
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredItems.map((item) => {
                      const draft = drafts[item.MaSanPham] || {
                        GiaBaoGia: '',
                        GhiChu: '',
                      };
                      const dirty = isRowDirty(item, draft);
                      const isSaving =
                        Boolean(savingIds[item.MaSanPham]) || batchSaving;
                      const numericDraftPrice = Number(draft.GiaBaoGia);
                      const hasValidDraftPrice =
                        String(draft.GiaBaoGia ?? '').trim() !== '' &&
                        Number.isFinite(numericDraftPrice) &&
                        numericDraftPrice > 0;
                      const retailPrice =
                        Number(item.GiaBanLe ?? item.GiaBan) || 0;
                      const variants = Array.isArray(item.variants)
                        ? item.variants
                        : [];
                      const normalizedQuery = searchTerm.trim().toLowerCase();

                      return (
                        <tr
                          key={item.MaSanPham}
                          className={`transition-colors ${
                            dirty
                              ? 'bg-amber-50/45 hover:bg-amber-50/70'
                              : 'hover:bg-slate-50/60'
                          }`}
                        >
                          {/* Ảnh, Tên phiên bản, Hãng, Dung lượng, Giá bán lẻ tham chiếu */}
                          <td className="py-4 px-5 align-top">
                            <div className="flex items-start gap-3">
                              <div className="w-13 h-13 rounded-xl border border-slate-200 bg-slate-50 overflow-hidden shrink-0 flex items-center justify-center shadow-2xs">
                                {item.Anh ? (
                                  <img
                                    src={formatImageUrl(item.Anh)}
                                    alt={item.TenSanPham}
                                    className="w-full h-full object-contain p-1"
                                    onError={(e) => {
                                      e.currentTarget.onerror = null;
                                      e.currentTarget.style.display = 'none';
                                      if (e.currentTarget.nextSibling) {
                                        e.currentTarget.nextSibling.style.display =
                                          'flex';
                                      }
                                    }}
                                  />
                                ) : null}
                                <div
                                  className={`w-full h-full items-center justify-center text-slate-300 ${
                                    item.Anh ? 'hidden' : 'flex'
                                  }`}
                                >
                                  <Package className="w-5 h-5" />
                                </div>
                              </div>
                              <div className="min-w-0 space-y-1.5">
                                <p className="font-bold text-slate-900 leading-snug">
                                  {item.TenSanPham}
                                </p>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {item.TenNhaSanXuat && (
                                    <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/70 text-[11px] font-semibold">
                                      {item.TenNhaSanXuat}
                                    </span>
                                  )}
                                  {item.DungLuong && (
                                    <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200/60 text-[11px] font-semibold">
                                      {item.DungLuong}
                                    </span>
                                  )}
                                  {item.TuDeXuatMoi && (
                                    <span className="px-2 py-0.5 rounded-md bg-teal-50 text-teal-700 border border-teal-200/70 text-[11px] font-semibold">
                                      Từ đề xuất mới
                                    </span>
                                  )}
                                  {item.TrangThaiSanPham === 'NgungBan' && (
                                    <span className="px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-200/70 text-[11px] font-semibold">
                                      Mới duyệt • Chờ nhập kho
                                    </span>
                                  )}
                                </div>
                                {retailPrice > 0 && (
                                  <p className="text-[11px] text-slate-500">
                                    Giá bán lẻ SmartZone:{' '}
                                    <span className="font-semibold text-slate-700">
                                      {formatVND(retailPrice)}
                                    </span>
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>

                          {/* Danh sách toàn bộ badge màu sắc thuộc phiên bản (kèm SKU khi hover) */}
                          <td className="py-4 px-4 align-top">
                            {variants.length === 0 ? (
                              <span className="text-xs text-slate-400 italic">
                                Chưa cấu hình màu sắc
                              </span>
                            ) : (
                              <div className="space-y-2">
                                <div className="flex flex-wrap gap-1.5">
                                  {variants.map((variant, vIdx) => {
                                    const colorName =
                                      variant.MauSac ||
                                      variant.MaSKU ||
                                      'Mặc định';
                                    const skuCode = variant.MaSKU || 'N/A';
                                    const isMatchedVariant =
                                      normalizedQuery !== '' &&
                                      ((variant.MauSac || '')
                                        .toLowerCase()
                                        .includes(normalizedQuery) ||
                                        (variant.MaSKU || '')
                                          .toLowerCase()
                                          .includes(normalizedQuery));

                                    return (
                                      <div
                                        key={variant.MaBienThe ?? vIdx}
                                        title={`Mã SKU: ${skuCode}`}
                                        className={`group/sku relative inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-xs transition-colors shadow-2xs ${
                                          isMatchedVariant
                                            ? 'border-emerald-400 bg-emerald-50/80 text-emerald-900 ring-1 ring-emerald-200'
                                            : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:bg-emerald-50/30'
                                        }`}
                                      >
                                        {variant.AnhBienThe && (
                                          <img
                                            src={formatImageUrl(
                                              variant.AnhBienThe
                                            )}
                                            alt={colorName}
                                            className="w-4 h-4 rounded object-cover border border-slate-200 shrink-0"
                                            onError={(e) => {
                                              e.currentTarget.style.display =
                                                'none';
                                            }}
                                          />
                                        )}
                                        <span className="font-medium leading-none">
                                          {colorName}
                                        </span>

                                        {/* Tooltip hiển thị mã SKU tức thì khi hover */}
                                        <div className="pointer-events-none opacity-0 group-hover/sku:opacity-100 transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 z-20 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-mono font-semibold text-white shadow-lg">
                                          <span className="inline-flex items-center gap-1">
                                            <Barcode className="w-3 h-3 text-emerald-300 shrink-0" />
                                            {skuCode}
                                          </span>
                                          <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-900" />
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                                <p className="text-[11px] text-slate-400 flex items-center gap-1">
                                  <Layers className="w-3 h-3 text-slate-400 shrink-0" />
                                  {variants.length > 1
                                    ? `Áp dụng chung 1 giá cho ${variants.length} màu sắc (di chuột để xem SKU)`
                                    : `1 phân loại màu • SKU: ${variants[0]?.MaSKU || 'N/A'}`}
                                </p>
                              </div>
                            )}
                          </td>

                          {/* Đơn giá báo giá sỉ (VNĐ) dùng chung cho tất cả các màu */}
                          <td className="py-4 px-4 align-top">
                            <div className="space-y-1">
                              <div className="relative">
                                <input
                                  type="number"
                                  min="1"
                                  step="any"
                                  aria-label={`Đơn giá báo giá sỉ cho ${item.TenSanPham}`}
                                  value={draft.GiaBaoGia}
                                  disabled={isSaving}
                                  onChange={(e) =>
                                    handleDraftChange(
                                      item.MaSanPham,
                                      'GiaBaoGia',
                                      e.target.value
                                    )
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleSaveRow(item);
                                    }
                                  }}
                                  placeholder="Nhập giá sỉ (VNĐ)..."
                                  className={`w-full pr-8 pl-3 py-2 text-right text-sm font-bold rounded-xl border bg-white focus:outline-none focus:ring-2 transition-all disabled:opacity-60 ${
                                    dirty
                                      ? 'border-amber-400 focus:border-emerald-500 focus:ring-emerald-100'
                                      : 'border-slate-200 focus:border-emerald-500 focus:ring-emerald-100'
                                  }`}
                                />
                                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 pointer-events-none">
                                  ₫
                                </span>
                              </div>
                              <div className="flex items-center justify-between text-[11px] px-0.5">
                                {hasValidDraftPrice ? (
                                  <span className="font-semibold text-emerald-700">
                                    {formatVND(numericDraftPrice)}
                                  </span>
                                ) : (
                                  <span className="text-slate-400 italic">
                                    Chưa nhập giá sỉ
                                  </span>
                                )}
                                {hasValidDraftPrice &&
                                  retailPrice > 0 &&
                                  numericDraftPrice >= retailPrice && (
                                    <span className="text-amber-600 font-semibold">
                                      ≥ giá lẻ
                                    </span>
                                  )}
                              </div>
                            </div>
                          </td>

                          {/* Ghi chú chào giá dùng chung cho phiên bản */}
                          <td className="py-4 px-4 align-top">
                            <input
                              type="text"
                              maxLength={255}
                              aria-label={`Ghi chú báo giá cho ${item.TenSanPham}`}
                              value={draft.GhiChu}
                              disabled={isSaving}
                              onChange={(e) =>
                                handleDraftChange(
                                  item.MaSanPham,
                                  'GhiChu',
                                  e.target.value
                                )
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleSaveRow(item);
                                }
                              }}
                              placeholder="Nhập ghi chú chào giá, bảo hành..."
                              className={`w-full px-3 py-2 text-xs font-medium rounded-xl border bg-white focus:outline-none focus:ring-2 transition-all disabled:opacity-60 ${
                                dirty
                                  ? 'border-amber-400 focus:border-emerald-500 focus:ring-emerald-100'
                                  : 'border-slate-200 focus:border-emerald-500 focus:ring-emerald-100'
                              }`}
                            />
                            <p className="text-[10px] text-slate-400 mt-1 text-right">
                              {(draft.GhiChu || '').length}/255
                            </p>
                          </td>

                          {/* Trạng thái & Thời gian cập nhật */}
                          <td className="py-4 px-4 align-top space-y-1.5">
                            {item.DaBaoGia ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold whitespace-nowrap">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                Đã báo giá
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200 text-xs font-semibold whitespace-nowrap">
                                <Clock className="w-3.5 h-3.5 shrink-0" />
                                Chưa báo giá
                              </span>
                            )}

                            {dirty && (
                              <div>
                                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-bold">
                                  Có thay đổi chưa lưu
                                </span>
                              </div>
                            )}

                            {item.NgayCapNhat && (
                              <p className="text-[11px] text-slate-400 leading-tight">
                                Cập nhật: {formatDateTime(item.NgayCapNhat)}
                              </p>
                            )}
                          </td>

                          {/* Thao tác */}
                          <td className="py-4 px-5 align-top text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {dirty && (
                                <button
                                  type="button"
                                  onClick={() => handleResetRow(item)}
                                  disabled={isSaving}
                                  title="Hoàn tác dòng này"
                                  className="p-2 rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => handleSaveRow(item)}
                                disabled={isSaving || (item.DaBaoGia && !dirty)}
                                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                                  item.DaBaoGia && !dirty
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default'
                                    : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm shadow-emerald-600/20 cursor-pointer disabled:opacity-60'
                                }`}
                              >
                                {isSaving ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : item.DaBaoGia && !dirty ? (
                                  <Check className="w-3.5 h-3.5" />
                                ) : (
                                  <Save className="w-3.5 h-3.5" />
                                )}
                                {item.DaBaoGia
                                  ? dirty
                                    ? 'Cập nhật giá'
                                    : 'Đã niêm yết'
                                  : 'Lưu báo giá'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          TAB 2: CHÀO BÁN SẢN PHẨM MỚI
         ===================================================================== */}
      {activeMainTab === 'proposals' && (
        <div className="space-y-6">
          {/* ── Header Callout + Nút nổi bật "+ Chào bán sản phẩm / phiên bản mới" ── */}
          <div className="bg-gradient-to-br from-emerald-50 via-teal-50/70 to-white rounded-2xl border border-emerald-200/80 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-2xs">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-emerald-600/20">
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-extrabold text-slate-900">
                  Chủ động chào bán sản phẩm &amp; phiên bản mới cho SmartZone
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                  Gửi đề xuất các mẫu máy, dung lượng hoặc phiên bản màu sắc mới
                  thuộc hãng bạn phân phối kèm giá sỉ. Sau khi Quản trị viên
                  SmartZone duyệt, sản phẩm sẽ được đưa vào danh mục và sẵn sàng
                  đặt hàng nhập kho.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleGoToCreateProposal}
              disabled={brands.length === 0}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-sm font-extrabold shadow-lg shadow-emerald-600/25 transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              + Chào bán sản phẩm / phiên bản mới
            </button>
          </div>

          {/* ── KPI Summary Cards cho Đề xuất ── */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <button
              type="button"
              onClick={() => setProposalStatusFilter('ALL')}
              className={`text-left p-4 rounded-2xl border bg-white transition-all cursor-pointer ${
                proposalStatusFilter === 'ALL'
                  ? 'border-emerald-400 ring-2 ring-emerald-100 shadow-sm'
                  : 'border-slate-200 hover:border-emerald-300'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-500">
                  Tổng đề xuất đã gửi
                </span>
                <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
                  <Layers className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-extrabold text-slate-900">
                {proposalSummary.ALL}
              </p>
              <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                Phiên bản đã chào hàng
              </p>
            </button>

            <button
              type="button"
              onClick={() => setProposalStatusFilter('ChoDuyet')}
              className={`text-left p-4 rounded-2xl border bg-white transition-all cursor-pointer ${
                proposalStatusFilter === 'ChoDuyet'
                  ? 'border-amber-400 ring-2 ring-amber-100 shadow-sm'
                  : 'border-slate-200 hover:border-amber-300'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-500">
                  Chờ SmartZone duyệt
                </span>
                <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                  <Clock className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-extrabold text-slate-900">
                {proposalSummary.ChoDuyet}
              </p>
              <p className="text-[11px] text-amber-600 font-medium mt-0.5">
                Đang chờ Admin kiểm duyệt
              </p>
            </button>

            <button
              type="button"
              onClick={() => setProposalStatusFilter('DaDuyet')}
              className={`text-left p-4 rounded-2xl border bg-white transition-all cursor-pointer ${
                proposalStatusFilter === 'DaDuyet'
                  ? 'border-emerald-400 ring-2 ring-emerald-100 shadow-sm'
                  : 'border-slate-200 hover:border-emerald-300'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-500">
                  Đã phê duyệt
                </span>
                <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-extrabold text-slate-900">
                {proposalSummary.DaDuyet}
              </p>
              <p className="text-[11px] text-emerald-600 font-medium mt-0.5">
                Đã chấp nhận nhập danh mục
              </p>
            </button>

            <button
              type="button"
              onClick={() => setProposalStatusFilter('TuChoi')}
              className={`text-left p-4 rounded-2xl border bg-white transition-all cursor-pointer ${
                proposalStatusFilter === 'TuChoi'
                  ? 'border-rose-400 ring-2 ring-rose-100 shadow-sm'
                  : 'border-slate-200 hover:border-rose-300'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-500">
                  Bị từ chối
                </span>
                <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
                  <XCircle className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-extrabold text-slate-900">
                {proposalSummary.TuChoi}
              </p>
              <p className="text-[11px] text-rose-600 font-medium mt-0.5">
                Xem lý do từ chối từ Admin
              </p>
            </button>
          </div>

          {/* ── Bộ lọc & Tìm kiếm Đề xuất ── */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {PROPOSAL_STATUS_TABS.map((tab) => {
                  const isActive = proposalStatusFilter === tab.id;
                  const count = proposalSummary[tab.id] ?? 0;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setProposalStatusFilter(tab.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                        isActive
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200/80'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                          isActive
                            ? 'bg-white/20 text-white'
                            : 'bg-white text-slate-600'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}

                <div className="relative inline-flex items-center">
                  <Filter className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
                  <select
                    aria-label="Lọc đề xuất theo hãng sản xuất"
                    value={proposalBrandFilter}
                    onChange={(e) => setProposalBrandFilter(e.target.value)}
                    className="pl-8 pr-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl text-slate-700 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 cursor-pointer"
                  >
                    <option value="ALL">
                      Tất cả hãng ({availableBrands.length})
                    </option>
                    {availableBrands.map((brand) => (
                      <option
                        key={brand.MaNhaSanXuat}
                        value={String(brand.MaNhaSanXuat)}
                      >
                        {brand.TenNhaSanXuat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="relative w-full lg:w-80 shrink-0">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={proposalSearchTerm}
                  onChange={(e) => setProposalSearchTerm(e.target.value)}
                  placeholder="Tìm tên máy, mã SKU, màu sắc, thông số..."
                  className="w-full pl-9 pr-8 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 transition-all"
                />
                {proposalSearchTerm && (
                  <button
                    type="button"
                    aria-label="Xóa từ khóa tìm kiếm đề xuất"
                    onClick={() => setProposalSearchTerm('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* ── Danh sách Đề xuất Sản phẩm Mới ── */}
          {loadingProposals ? (
            <div className="bg-white rounded-2xl border border-slate-200 py-16 flex flex-col items-center justify-center gap-3 text-slate-500">
              <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
              <p className="text-sm font-medium">
                Đang tải danh sách sản phẩm chào bán...
              </p>
            </div>
          ) : proposals.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 py-16 px-4 text-center space-y-3">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <Sparkles className="w-7 h-7" />
              </div>
              <h3 className="text-base font-bold text-slate-800">
                Chưa có đề xuất chào bán sản phẩm mới nào
              </h3>
              <p className="text-sm text-slate-500 max-w-lg mx-auto">
                Hãy gửi đề xuất các mẫu máy mới hoặc phiên bản màu sắc/dung lượng
                SmartZone chưa mở bán kèm giá sỉ ưu đãi để đội ngũ SmartZone phê
                duyệt.
              </p>
              {brands.length > 0 && (
                <button
                  type="button"
                  onClick={handleGoToCreateProposal}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-sm transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  + Chào bán sản phẩm / phiên bản mới
                </button>
              )}
            </div>
          ) : filteredProposals.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 py-14 px-4 text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
                <Search className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-800">
                  Không tìm thấy đề xuất phù hợp
                </h3>
                <p className="text-sm text-slate-500 mt-1">
                  Thử thay đổi bộ lọc trạng thái duyệt, hãng sản xuất hoặc từ khóa tìm kiếm.
                </p>
              </div>
              {(proposalStatusFilter !== 'ALL' || proposalBrandFilter !== 'ALL' || proposalSearchTerm.trim() !== '') && (
                <button
                  type="button"
                  onClick={() => {
                    setProposalStatusFilter('ALL');
                    setProposalBrandFilter('ALL');
                    setProposalSearchTerm('');
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Xóa bộ lọc
                </button>
              )}
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-3.5 px-5 min-w-[290px]">
                        Sản phẩm / Phiên bản đề xuất
                      </th>
                      <th className="py-3.5 px-4 min-w-[230px]">
                        Thông số &amp; Ghi chú
                      </th>
                      <th className="py-3.5 px-4 min-w-[205px] text-right">
                        Giá sỉ &amp; Giá bán lẻ
                      </th>
                      <th className="py-3.5 px-4 min-w-[255px]">
                        Trạng thái duyệt
                      </th>
                      <th className="py-3.5 px-5 min-w-[140px] text-right">
                        Thời gian gửi
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredProposals.map((item) => {
                      const statusMeta = getProposalStatusMeta(item.TrangThai);
                      const StatusIcon = statusMeta.icon;

                      return (
                        <tr
                          key={item.MaDeXuat}
                          className="hover:bg-slate-50/60 transition-colors"
                        >
                          {/* Sản phẩm / Phiên bản */}
                          <td className="py-4 px-5 align-top">
                            <div className="flex items-start gap-3">
                              <div className="w-14 h-14 rounded-xl border border-slate-200 bg-slate-50 overflow-hidden shrink-0 flex items-center justify-center">
                                {item.AnhSanPham ? (
                                  <img
                                    src={formatImageUrl(item.AnhSanPham)}
                                    alt={`${item.TenSanPham} - ${item.MauSac}`}
                                    className="w-full h-full object-contain p-1"
                                  />
                                ) : (
                                  <ImageIcon className="w-5 h-5 text-slate-300" />
                                )}
                              </div>
                              <div className="min-w-0 space-y-1.5">
                                <p className="font-bold text-slate-900 leading-snug">
                                  {item.TenSanPham}
                                </p>
                                {item.NhomSanPham && (
                                  <p className="text-[11px] text-slate-500 font-medium">
                                    Nhóm dòng máy:{' '}
                                    <span className="text-slate-700 font-semibold">
                                      {item.NhomSanPham}
                                    </span>
                                  </p>
                                )}
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {item.TenNhaSanXuat && (
                                    <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/70 text-[11px] font-semibold">
                                      {item.TenNhaSanXuat}
                                    </span>
                                  )}
                                  {item.DungLuong && (
                                    <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[11px] font-semibold">
                                      {item.DungLuong}
                                    </span>
                                  )}
                                  {item.MauSac && (
                                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-medium">
                                      {item.MauSac}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Thông số kỹ thuật tóm tắt & Ghi chú NCC */}
                          <td className="py-4 px-4 align-top space-y-1.5">
                            {item.ThongSoTomTat ? (
                              <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line line-clamp-3">
                                {item.ThongSoTomTat}
                              </p>
                            ) : (
                              <span className="text-xs text-slate-400 italic">
                                Chưa nhập thông số tóm tắt
                              </span>
                            )}
                            {item.GhiChuNCC && (
                              <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-100 rounded-lg px-2.5 py-1.5">
                                <strong className="text-slate-600">
                                  Ghi chú:
                                </strong>{' '}
                                {item.GhiChuNCC}
                              </p>
                            )}
                          </td>

                          {/* Giá sỉ chào bán & Giá bán lẻ đã chốt */}
                          <td className="py-4 px-4 align-top text-right whitespace-nowrap space-y-1.5">
                            {item.TrangThai === 'DaDuyet' ? (
                              <>
                                <div>
                                  <p className="text-[11px] font-medium text-slate-400">
                                    Giá sỉ đã chốt
                                  </p>
                                  <p className="text-sm font-extrabold text-emerald-700">
                                    {formatVND(
                                      item.GiaBaoGiaHienTai ?? item.GiaBaoGiaSi
                                    )}
                                  </p>
                                  {item.GiaBaoGiaHienTai &&
                                    Math.round(Number(item.GiaBaoGiaHienTai)) !==
                                      Math.round(Number(item.GiaBaoGiaSi)) && (
                                      <p className="text-[11px] text-slate-400">
                                        Chào ban đầu: {formatVND(item.GiaBaoGiaSi)}
                                      </p>
                                    )}
                                </div>
                                {(item.GiaBanLeDaChot ?? item.GiaBanDuKien) > 0 && (
                                  <div className="pt-1 border-t border-slate-100">
                                    <p className="text-[11px] font-medium text-slate-400">
                                      Giá bán lẻ đã chốt
                                    </p>
                                    <p className="text-xs font-bold text-slate-800">
                                      {formatVND(
                                        item.GiaBanLeDaChot ?? item.GiaBanDuKien
                                      )}
                                    </p>
                                  </div>
                                )}
                              </>
                            ) : (
                              <>
                                <p className="text-sm font-extrabold text-emerald-700">
                                  {formatVND(item.GiaBaoGiaSi)}
                                </p>
                                <p className="text-[11px] text-slate-400 mt-0.5">
                                  Giá sỉ đề xuất
                                </p>
                              </>
                            )}
                          </td>

                          {/* Trạng thái duyệt & Lý do từ chối */}
                          <td className="py-4 px-4 align-top space-y-2">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-bold whitespace-nowrap ${statusMeta.badgeClass}`}
                            >
                              <StatusIcon className="w-3.5 h-3.5 shrink-0" />
                              {statusMeta.label}
                            </span>

                            {item.TrangThai === 'DaDuyet' && (
                              <div className="space-y-1.5">
                                {item.MaSKUDaTao && (
                                  <div>
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-[11px] font-semibold">
                                      <Barcode className="w-3 h-3 text-slate-400" />
                                      {item.MaSKUDaTao}
                                    </span>
                                  </div>
                                )}
                                {item.GhiChuAdmin && (
                                  <p className="text-[11px] text-slate-600 bg-emerald-50/70 border border-emerald-200/70 rounded-lg px-2.5 py-1">
                                    <strong className="text-emerald-800">
                                      Admin:
                                    </strong>{' '}
                                    {item.GhiChuAdmin}
                                  </p>
                                )}
                                {(item.MaSanPhamDaTao || item.MaBienTheDaTao) && (
                                  <button
                                    type="button"
                                    onClick={() => handleJumpToCatalogSku(item)}
                                    className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:text-emerald-800 hover:underline cursor-pointer"
                                  >
                                    Cập nhật giá sỉ ở Tab 1
                                    <ArrowRight className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            )}

                            {item.TrangThai === 'TuChoi' && (
                              <div className="p-2.5 rounded-xl bg-rose-50/90 border border-rose-200 text-xs text-rose-700">
                                <span className="font-bold block text-[11px] text-rose-800 mb-0.5">
                                  Lý do từ chối:
                                </span>
                                {item.LyDoTuChoi ||
                                  'Admin chưa ghi nhận lý do cụ thể.'}
                              </div>
                            )}
                          </td>

                          {/* Thời gian gửi */}
                          <td className="py-4 px-5 align-top text-right whitespace-nowrap">
                            <p className="text-xs font-medium text-slate-600">
                              {item.NgayTao ? formatDateTime(item.NgayTao) : '—'}
                            </p>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              Đề xuất #{item.MaDeXuat}
                            </p>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default SupplierCatalogPage;
