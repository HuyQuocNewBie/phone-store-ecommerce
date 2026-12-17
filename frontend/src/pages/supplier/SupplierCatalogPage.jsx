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
import {
  groupSupplierProposals,
  summarizeGroupedProposals,
  matchesProposalGroupSearch,
} from '../../utils/proposalGrouping';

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
        badgeClass: 'bg-status-success-bg text-status-success-text border-status-success-border',
      };
    case 'TuChoi':
      return {
        label: 'Từ chối',
        icon: XCircle,
        badgeClass: 'bg-status-danger-bg text-status-danger-text border-status-danger-border',
      };
    case 'ChoDuyet':
    default:
      return {
        label: 'Chờ duyệt',
        icon: Clock,
        badgeClass: 'bg-status-warning-bg text-status-warning-text border-status-warning-border',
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
    const nextTab = searchParams.get('tab') === 'proposals' ? 'proposals' : 'existing';
    if (nextTab !== activeMainTab) {
      setActiveMainTab(nextTab);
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
    setSearchTerm(proposal.TenSanPham || proposal.MaSKUDaTao || '');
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

  // ── Tab 2 Derived Data (Gom nhóm theo phiên bản dùng chung các màu) ──
  const groupedProposals = useMemo(
    () => groupSupplierProposals(proposals),
    [proposals]
  );

  const proposalSummary = useMemo(
    () => summarizeGroupedProposals(groupedProposals),
    [groupedProposals]
  );

  const filteredProposals = useMemo(() => {
    return groupedProposals.filter((item) => {
      if (proposalStatusFilter !== 'ALL' && item.TrangThai !== proposalStatusFilter) {
        return false;
      }
      if (
        proposalBrandFilter !== 'ALL' &&
        String(item.MaNhaSanXuat) !== String(proposalBrandFilter)
      ) {
        return false;
      }
      return matchesProposalGroupSearch(item, proposalSearchTerm);
    });
  }, [groupedProposals, proposalStatusFilter, proposalBrandFilter, proposalSearchTerm]);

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
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
      {/* ── Partner Header & Authorized Brands (Flat B2B Identity, no gradient) ── */}
      <div className="bg-surface-card border border-line rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-brand-50 border border-brand-200 text-brand-700 flex items-center justify-center shrink-0">
            <Tags className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1.5 min-w-0">
            <h2 className="font-display text-lg sm:text-xl font-bold text-ink tracking-tight truncate">
              {supplierInfo?.TenNhaCungCap || 'Đơn vị Nhà cung cấp'}
            </h2>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted">
              {supplierInfo?.EmailNCC && (
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
                  {supplierInfo.EmailNCC}
                </span>
              )}
              {supplierInfo?.SoDienThoaiNCC && (
                <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                  <Phone className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
                  {supplierInfo.SoDienThoaiNCC}
                </span>
              )}
              {supplierInfo?.DiaChiNCC && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
                  {supplierInfo.DiaChiNCC}
                </span>
              )}
            </div>

            {brands.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-ink-muted">
                  <ShieldCheck className="w-3.5 h-3.5 text-brand-700" aria-hidden="true" />
                  Hãng được phép phân phối:
                </span>
                {brands.map((brand) => (
                  <span
                    key={brand.MaNhaSanXuat}
                    className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-brand-50 border border-brand-200 text-xs font-semibold text-brand-700"
                  >
                    {brand.TenNhaSanXuat}
                  </span>
                ))}
              </div>
            )}
          </div>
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
              className={`inline-flex items-center justify-center gap-2 px-4 min-h-[40px] rounded-xl text-xs sm:text-sm font-bold transition-colors ${
                dirtyItems.length > 0
                  ? 'bg-brand-700 hover:bg-brand-800 text-white cursor-pointer disabled:opacity-60'
                  : 'bg-surface-subtle text-ink-subtle border border-line cursor-not-allowed'
              }`}
            >
              {batchSaving ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="w-4 h-4" aria-hidden="true" />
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
              className="inline-flex items-center justify-center gap-2 px-4 min-h-[40px] rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Chào bán sản phẩm / phiên bản mới
            </button>
          )}

          <button
            type="button"
            onClick={handleRefreshAll}
            disabled={isRefreshing || batchSaving}
            className="inline-flex items-center justify-center gap-2 px-4 min-h-[40px] rounded-xl bg-surface-card hover:bg-surface-subtle border border-line hover:border-line-strong text-ink-secondary text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 text-brand-700 ${isRefreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            Làm mới
          </button>
        </div>
      </div>

      {/* =====================================================================
          TAB 1: BẢNG GIÁ SỈ SẢN PHẨM HIỆN CÓ
         ===================================================================== */}
      {activeMainTab === 'existing' && (
        <div className="space-y-5">
          {/* ── Unified 4-Column KPI Strip ── */}
          <div className="bg-line gap-px border border-line rounded-2xl grid grid-cols-2 lg:grid-cols-4 overflow-hidden">
            <button
              type="button"
              onClick={() => setActiveQuoteTab('ALL')}
              className={`text-left p-4 transition-colors cursor-pointer ${
                activeQuoteTab === 'ALL'
                  ? 'bg-brand-50'
                  : 'bg-surface-card hover:bg-surface-subtle/70'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink-muted">
                  Tổng phiên bản phân phối
                </span>
                <Package className="w-4 h-4 text-ink-subtle shrink-0" aria-hidden="true" />
              </div>
              <p className="font-display text-2xl font-extrabold text-ink mt-1.5 tabular-nums">
                {catalogSummary.ALL}
              </p>
              <p className="text-xs text-ink-muted mt-0.5 tabular-nums">
                {catalogSummary.totalVariants > 0
                  ? `Gồm ${catalogSummary.totalVariants} biến thể màu`
                  : 'Phiên bản thuộc hãng được gán'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveQuoteTab('QUOTED')}
              className={`text-left p-4 transition-colors cursor-pointer ${
                activeQuoteTab === 'QUOTED'
                  ? 'bg-status-success-bg'
                  : 'bg-surface-card hover:bg-surface-subtle/70'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink-muted">
                  Đã niêm yết giá sỉ
                </span>
                <CheckCircle2 className="w-4 h-4 text-status-success shrink-0" aria-hidden="true" />
              </div>
              <p className="font-display text-2xl font-extrabold text-status-success-text mt-1.5 tabular-nums">
                {catalogSummary.QUOTED}
              </p>
              <p className="text-xs text-status-success-text font-medium mt-0.5">
                Sẵn sàng cho SmartZone đặt hàng
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveQuoteTab('UNQUOTED')}
              className={`text-left p-4 transition-colors cursor-pointer ${
                activeQuoteTab === 'UNQUOTED'
                  ? 'bg-status-warning-bg'
                  : 'bg-surface-card hover:bg-surface-subtle/70'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink-muted">
                  Chưa báo giá
                </span>
                <Clock className="w-4 h-4 text-status-warning shrink-0" aria-hidden="true" />
              </div>
              <p className="font-display text-2xl font-extrabold text-status-warning-strong mt-1.5 tabular-nums">
                {catalogSummary.UNQUOTED}
              </p>
              <p className="text-xs text-status-warning-text font-medium mt-0.5">
                Cần khai báo đơn giá sỉ
              </p>
            </button>

            <div className="p-4 bg-surface-card">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink-muted">
                  Hãng phân phối
                </span>
                <Building2 className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
              </div>
              <p className="font-display text-2xl font-extrabold text-ink mt-1.5 tabular-nums">
                {catalogSummary.brandCount}
              </p>
              <p className="text-xs text-brand-700 font-medium mt-0.5 truncate">
                {brands.length > 0
                  ? brands.map((b) => b.TenNhaSanXuat).join(', ')
                  : 'Chưa gán hãng'}
              </p>
            </div>
          </div>

          {/* ── Thanh Bộ lọc & Tìm kiếm ── */}
          <div className="bg-surface-card rounded-2xl border border-line p-4 space-y-3">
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
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-brand-700 text-white'
                          : 'bg-surface-subtle text-ink-secondary hover:bg-surface-hover border border-line'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                          isActive
                            ? 'bg-white/20 text-white'
                            : 'bg-surface-card text-ink-secondary'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}

                <div className="relative inline-flex items-center">
                  <Filter className="w-3.5 h-3.5 text-ink-subtle absolute left-3 pointer-events-none" aria-hidden="true" />
                  <select
                    aria-label="Lọc theo hãng sản xuất"
                    value={selectedBrandId}
                    onChange={(e) => setSelectedBrandId(e.target.value)}
                    className="pl-8 pr-3 py-1.5 text-xs font-semibold bg-surface-subtle border border-line rounded-xl text-ink-secondary focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 cursor-pointer"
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
                <Search className="w-4 h-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Tìm tên phiên bản, dung lượng, màu sắc, mã SKU..."
                  className="w-full pl-9 pr-8 py-2 text-sm bg-surface-subtle/50 border border-line rounded-xl text-ink placeholder-ink-subtle focus:outline-none focus:bg-surface-card focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 transition-colors"
                />
                {searchTerm && (
                  <button
                    type="button"
                    aria-label="Xóa từ khóa tìm kiếm"
                    onClick={() => setSearchTerm('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-subtle hover:text-ink cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {/* Thanh thông báo thay đổi chưa lưu */}
            {dirtyItems.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-status-warning-bg border border-status-warning-border text-xs">
                <span className="inline-flex items-center gap-2 font-semibold text-status-warning-text">
                  <AlertCircle className="w-4 h-4 text-status-warning shrink-0" aria-hidden="true" />
                  Bạn đang có <strong className="tabular-nums">{dirtyItems.length}</strong> phiên bản thay
                  đổi đơn giá hoặc ghi chú chưa lưu vào bảng giá sỉ.
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleResetAllDirty}
                    disabled={batchSaving}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-card border border-line text-ink-secondary hover:bg-surface-subtle font-semibold cursor-pointer disabled:opacity-60"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    Hoàn tác
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveAllDirty}
                    disabled={batchSaving}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-brand-700 hover:bg-brand-800 text-white font-bold cursor-pointer disabled:opacity-60"
                  >
                    {batchSaving ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Save className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    Lưu bảng báo giá ({dirtyItems.length})
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* ── Bảng Danh mục Sản phẩm & Niêm yết Giá sỉ (Gom nhóm theo phiên bản dùng chung 1 giá) ── */}
          {loadingCatalog ? (
            <div className="bg-surface-card rounded-2xl border border-line py-16 flex flex-col items-center justify-center gap-3 text-ink-muted">
              <Loader2 className="w-7 h-7 animate-spin text-brand-700" aria-hidden="true" />
              <p className="text-sm font-medium">
                Đang tải danh mục sản phẩm phân phối &amp; bảng giá sỉ...
              </p>
            </div>
          ) : items.length === 0 ? (
            <div className="bg-surface-card rounded-2xl border border-line py-16 px-4 text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-xl bg-surface-subtle text-ink-subtle flex items-center justify-center">
                <Tags className="w-6 h-6" aria-hidden="true" />
              </div>
              <h3 className="font-display text-base font-bold text-ink">
                Chưa có dòng sản phẩm phân phối nào
              </h3>
              <p className="text-sm text-ink-muted max-w-lg mx-auto">
                {brands.length === 0
                  ? 'Đơn vị của bạn hiện chưa được gắn thương hiệu phân phối trên hệ thống SmartZone. Vui lòng liên hệ Quản trị viên để cấu hình hãng phân phối.'
                  : 'Các thương hiệu bạn phân phối hiện chưa có phiên bản sản phẩm đang kinh doanh. Bạn có thể chủ động chào bán sản phẩm mới cho SmartZone!'}
              </p>
              {brands.length > 0 && (
                <button
                  type="button"
                  onClick={handleGoToCreateProposal}
                  className="inline-flex items-center gap-2 px-4 min-h-[40px] rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-sm font-bold transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  Chào bán sản phẩm / phiên bản mới
                </button>
              )}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="bg-surface-card rounded-2xl border border-line py-14 px-4 text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-xl bg-surface-subtle text-ink-subtle flex items-center justify-center">
                <Search className="w-6 h-6" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-ink">
                  Không tìm thấy phiên bản sản phẩm phù hợp
                </h3>
                <p className="text-sm text-ink-muted mt-1">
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
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-line bg-surface-subtle hover:bg-surface-hover text-xs font-semibold text-ink-secondary cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Xóa bộ lọc
                </button>
              )}
            </div>
          ) : (
            <div className="bg-surface-card rounded-2xl border border-line overflow-hidden">
              <div className="overflow-x-auto scrollbar-hide">
                <table className="w-full min-w-[820px] lg:min-w-0 lg:table-fixed text-left border-collapse">
                  <thead>
                    <tr className="bg-surface-subtle/70 border-b border-line text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                      <th className="py-3 px-3 w-[23%]">
                        Phiên bản sản phẩm
                      </th>
                      <th className="py-3 px-3 w-[21%]">
                        Nhóm màu (SKU)
                      </th>
                      <th className="py-3 px-3 w-[17%]">
                        Đơn giá sỉ (VNĐ)
                      </th>
                      <th className="py-3 px-3 w-[15%]">
                        Ghi chú chào giá
                      </th>
                      <th className="py-3 px-3 w-[12%]">Trạng thái</th>
                      <th className="py-3 px-3 text-right w-[12%]">
                        Thao tác
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-subtle text-sm">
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
                              ? 'bg-status-warning-bg/45 hover:bg-status-warning-bg/65'
                              : 'hover:bg-surface-subtle/40'
                          }`}
                        >
                          {/* Ảnh, Tên phiên bản, Hãng, Dung lượng, Giá bán lẻ tham chiếu */}
                          <td className="py-3.5 px-3 align-top">
                            <div className="flex items-start gap-2.5">
                              <div className="w-12 h-12 rounded-xl border border-line bg-surface-subtle overflow-hidden shrink-0 flex items-center justify-center">
                                {item.Anh ? (
                                  <img
                                    src={formatImageUrl(item.Anh)}
                                    alt={item.TenSanPham}
                                    className="w-full h-full object-contain p-1"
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
                                  <Package className="w-5 h-5" aria-hidden="true" />
                                </div>
                              </div>
                              <div className="min-w-0 space-y-1">
                                <p className="font-bold text-ink text-xs sm:text-sm leading-snug break-words">
                                  {item.TenSanPham}
                                </p>
                                <div className="flex flex-wrap items-center gap-1">
                                  {item.TenNhaSanXuat && (
                                    <span className="px-1.5 py-0.5 rounded-md bg-surface-subtle text-ink-secondary border border-line text-[10px] font-semibold">
                                      {item.TenNhaSanXuat}
                                    </span>
                                  )}
                                  {item.DungLuong && (
                                    <span className="px-1.5 py-0.5 rounded-md bg-brand-50 text-brand-700 border border-brand-200 text-[10px] font-semibold">
                                      {item.DungLuong}
                                    </span>
                                  )}
                                  {item.TuDeXuatMoi && (
                                    <span className="px-1.5 py-0.5 rounded-md bg-status-success-bg text-status-success-text border border-status-success-border text-[10px] font-semibold">
                                      Đề xuất mới
                                    </span>
                                  )}
                                  {item.TrangThaiSanPham === 'NgungBan' && (
                                    <span className="px-1.5 py-0.5 rounded-md bg-status-info-bg text-status-info-text border border-status-info-border text-[10px] font-semibold">
                                      Chờ nhập kho
                                    </span>
                                  )}
                                </div>
                                {retailPrice > 0 && (
                                  <p className="text-[11px] text-ink-muted tabular-nums">
                                    Giá lẻ:{' '}
                                    <strong className="font-semibold text-ink-secondary">
                                      {formatVND(retailPrice)}
                                    </strong>
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>

                          {/* Nhóm màu sắc thuộc phiên bản (dùng chung 1 giá sỉ, hover xem SKU) */}
                          <td className="py-3.5 px-3 align-top">
                            {variants.length === 0 ? (
                              <span className="text-xs text-ink-subtle italic">
                                Chưa cấu hình màu
                              </span>
                            ) : (
                              <div className="space-y-1.5">
                                <div className="flex flex-wrap gap-1">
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
                                        className={`group/sku relative inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] transition-colors ${
                                          isMatchedVariant
                                            ? 'border-brand-500 bg-brand-50 text-brand-800 font-semibold'
                                            : 'border-line bg-surface-card text-ink-secondary hover:border-brand-300 hover:bg-brand-50/40'
                                        }`}
                                      >
                                        {variant.AnhBienThe && (
                                          <img
                                            src={formatImageUrl(variant.AnhBienThe)}
                                            alt={colorName}
                                            className="w-3.5 h-3.5 rounded object-cover border border-line shrink-0"
                                            onError={(e) => {
                                              e.currentTarget.style.display = 'none';
                                            }}
                                          />
                                        )}
                                        <span className="font-medium leading-none">
                                          {colorName}
                                        </span>

                                        {/* Tooltip hiển thị mã SKU tức thì khi hover */}
                                        <div className="pointer-events-none opacity-0 group-hover/sku:opacity-100 transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 z-20 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1 text-[11px] font-mono font-semibold text-white shadow-popover">
                                          <span className="inline-flex items-center gap-1">
                                            <Barcode className="w-3 h-3 text-brand-300 shrink-0" aria-hidden="true" />
                                            {skuCode}
                                          </span>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                                <p className="text-[11px] text-ink-subtle flex items-center gap-1">
                                  <Layers className="w-3 h-3 shrink-0" aria-hidden="true" />
                                  <span className="truncate">
                                    {variants.length > 1
                                      ? `Chung 1 giá cho ${variants.length} màu`
                                      : `SKU: ${variants[0]?.MaSKU || 'N/A'}`}
                                  </span>
                                </p>
                              </div>
                            )}
                          </td>

                          {/* Đơn giá báo giá sỉ (VNĐ) dùng chung cho tất cả các màu */}
                          <td className="py-3.5 px-3 align-top">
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
                                  placeholder="Nhập giá sỉ..."
                                  className={`w-full pr-6 pl-2.5 py-1.5 text-right text-xs sm:text-sm font-bold tabular-nums rounded-xl border bg-surface-card text-ink placeholder-ink-subtle focus:outline-none focus:ring-2 transition-colors disabled:opacity-60 ${
                                    dirty
                                      ? 'border-status-warning focus:border-brand-600 focus:ring-brand-600/15'
                                      : 'border-line focus:border-brand-600 focus:ring-brand-600/15'
                                  }`}
                                />
                                <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-bold text-ink-subtle pointer-events-none">
                                  ₫
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-1 text-[11px] px-0.5 tabular-nums">
                                {hasValidDraftPrice ? (
                                  <span className="font-semibold text-status-success-text truncate">
                                    {formatVND(numericDraftPrice)}
                                  </span>
                                ) : (
                                  <span className="text-ink-subtle italic">
                                    Chưa nhập
                                  </span>
                                )}
                                {hasValidDraftPrice &&
                                  retailPrice > 0 &&
                                  numericDraftPrice >= retailPrice && (
                                    <span className="text-status-warning-strong font-semibold shrink-0">
                                      ≥ lẻ
                                    </span>
                                  )}
                              </div>
                            </div>
                          </td>

                          {/* Ghi chú chào giá dùng chung cho phiên bản */}
                          <td className="py-3.5 px-3 align-top">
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
                              placeholder="Ghi chú chào giá..."
                              className={`w-full px-2.5 py-1.5 text-xs font-medium rounded-xl border bg-surface-card text-ink placeholder-ink-subtle focus:outline-none focus:ring-2 transition-colors disabled:opacity-60 ${
                                dirty
                                  ? 'border-status-warning focus:border-brand-600 focus:ring-brand-600/15'
                                  : 'border-line focus:border-brand-600 focus:ring-brand-600/15'
                              }`}
                            />
                            <p className="text-[10px] text-ink-subtle mt-1 text-right tabular-nums">
                              {(draft.GhiChu || '').length}/255
                            </p>
                          </td>

                          {/* Trạng thái & Thời gian cập nhật */}
                          <td className="py-3.5 px-3 align-top space-y-1">
                            {item.DaBaoGia ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-status-success-bg text-status-success-text border border-status-success-border text-[11px] font-semibold">
                                <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                                Đã báo giá
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface-subtle text-ink-muted border border-line text-[11px] font-semibold">
                                <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                                Chưa báo giá
                              </span>
                            )}

                            {dirty && (
                              <div>
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-status-warning-bg text-status-warning-text border border-status-warning-border text-[10px] font-bold">
                                  Chưa lưu
                                </span>
                              </div>
                            )}

                            {item.NgayCapNhat && (
                              <p className="text-[10px] text-ink-subtle leading-tight tabular-nums">
                                {formatDateTime(item.NgayCapNhat)}
                              </p>
                            )}
                          </td>

                          {/* Thao tác */}
                          <td className="py-3.5 px-3 align-top text-right">
                            <div className="inline-flex items-center justify-end gap-1">
                              {dirty && (
                                <button
                                  type="button"
                                  onClick={() => handleResetRow(item)}
                                  disabled={isSaving}
                                  title="Hoàn tác dòng này"
                                  aria-label={`Hoàn tác ${item.TenSanPham}`}
                                  className="p-1.5 rounded-lg border border-line bg-surface-card text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer disabled:opacity-50"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => handleSaveRow(item)}
                                disabled={isSaving || (item.DaBaoGia && !dirty)}
                                className={`inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-xl text-[11px] font-bold transition-colors whitespace-nowrap ${
                                  item.DaBaoGia && !dirty
                                    ? 'bg-status-success-bg text-status-success-text border border-status-success-border cursor-default'
                                    : 'bg-brand-700 hover:bg-brand-800 text-white cursor-pointer disabled:opacity-60'
                                }`}
                              >
                                {isSaving ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                ) : item.DaBaoGia && !dirty ? (
                                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                ) : (
                                  <Save className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                                {item.DaBaoGia
                                  ? dirty
                                    ? 'Cập nhật'
                                    : 'Đã niêm yết'
                                  : 'Lưu giá'}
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
        <div className="space-y-5">
          {/* ── Unified 4-Column KPI Strip cho Đề xuất ── */}
          <div className="bg-line gap-px border border-line rounded-2xl grid grid-cols-2 lg:grid-cols-4 overflow-hidden">
            <button
              type="button"
              onClick={() => setProposalStatusFilter('ALL')}
              className={`text-left p-4 transition-colors cursor-pointer ${
                proposalStatusFilter === 'ALL'
                  ? 'bg-brand-50'
                  : 'bg-surface-card hover:bg-surface-subtle/70'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink-muted">
                  Tổng đề xuất đã gửi
                </span>
                <Layers className="w-4 h-4 text-ink-subtle shrink-0" aria-hidden="true" />
              </div>
              <p className="font-display text-2xl font-extrabold text-ink mt-1.5 tabular-nums">
                {proposalSummary.ALL}
              </p>
              <p className="text-xs text-ink-muted mt-0.5">
                Phiên bản đã chào hàng
              </p>
            </button>

            <button
              type="button"
              onClick={() => setProposalStatusFilter('ChoDuyet')}
              className={`text-left p-4 transition-colors cursor-pointer ${
                proposalStatusFilter === 'ChoDuyet'
                  ? 'bg-status-warning-bg'
                  : 'bg-surface-card hover:bg-surface-subtle/70'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink-muted">
                  Chờ SmartZone duyệt
                </span>
                <Clock className="w-4 h-4 text-status-warning shrink-0" aria-hidden="true" />
              </div>
              <p className="font-display text-2xl font-extrabold text-status-warning-strong mt-1.5 tabular-nums">
                {proposalSummary.ChoDuyet}
              </p>
              <p className="text-xs text-status-warning-text font-medium mt-0.5">
                Đang chờ Admin kiểm duyệt
              </p>
            </button>

            <button
              type="button"
              onClick={() => setProposalStatusFilter('DaDuyet')}
              className={`text-left p-4 transition-colors cursor-pointer ${
                proposalStatusFilter === 'DaDuyet'
                  ? 'bg-status-success-bg'
                  : 'bg-surface-card hover:bg-surface-subtle/70'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink-muted">
                  Đã phê duyệt
                </span>
                <CheckCircle2 className="w-4 h-4 text-status-success shrink-0" aria-hidden="true" />
              </div>
              <p className="font-display text-2xl font-extrabold text-status-success-text mt-1.5 tabular-nums">
                {proposalSummary.DaDuyet}
              </p>
              <p className="text-xs text-status-success-text font-medium mt-0.5">
                Đã chấp nhận nhập danh mục
              </p>
            </button>

            <button
              type="button"
              onClick={() => setProposalStatusFilter('TuChoi')}
              className={`text-left p-4 transition-colors cursor-pointer ${
                proposalStatusFilter === 'TuChoi'
                  ? 'bg-status-danger-bg'
                  : 'bg-surface-card hover:bg-surface-subtle/70'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink-muted">
                  Bị từ chối
                </span>
                <XCircle className="w-4 h-4 text-status-danger shrink-0" aria-hidden="true" />
              </div>
              <p className="font-display text-2xl font-extrabold text-status-danger mt-1.5 tabular-nums">
                {proposalSummary.TuChoi}
              </p>
              <p className="text-xs text-status-danger-text font-medium mt-0.5">
                Xem lý do từ chối từ Admin
              </p>
            </button>
          </div>

          {/* ── Bộ lọc & Tìm kiếm Đề xuất ── */}
          <div className="bg-surface-card rounded-2xl border border-line p-4">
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
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-brand-700 text-white'
                          : 'bg-surface-subtle text-ink-secondary hover:bg-surface-hover border border-line'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                          isActive
                            ? 'bg-white/20 text-white'
                            : 'bg-surface-card text-ink-secondary'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}

                <div className="relative inline-flex items-center">
                  <Filter className="w-3.5 h-3.5 text-ink-subtle absolute left-3 pointer-events-none" aria-hidden="true" />
                  <select
                    aria-label="Lọc đề xuất theo hãng sản xuất"
                    value={proposalBrandFilter}
                    onChange={(e) => setProposalBrandFilter(e.target.value)}
                    className="pl-8 pr-3 py-1.5 text-xs font-semibold bg-surface-subtle border border-line rounded-xl text-ink-secondary focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 cursor-pointer"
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
                <Search className="w-4 h-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                <input
                  type="text"
                  value={proposalSearchTerm}
                  onChange={(e) => setProposalSearchTerm(e.target.value)}
                  placeholder="Tìm tên máy, mã SKU, màu sắc, thông số..."
                  className="w-full pl-9 pr-8 py-2 text-sm bg-surface-subtle/50 border border-line rounded-xl text-ink placeholder-ink-subtle focus:outline-none focus:bg-surface-card focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 transition-colors"
                />
                {proposalSearchTerm && (
                  <button
                    type="button"
                    aria-label="Xóa từ khóa tìm kiếm đề xuất"
                    onClick={() => setProposalSearchTerm('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-subtle hover:text-ink cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* ── Danh sách Đề xuất Sản phẩm Mới ── */}
          {loadingProposals ? (
            <div className="bg-surface-card rounded-2xl border border-line py-16 flex flex-col items-center justify-center gap-3 text-ink-muted">
              <Loader2 className="w-7 h-7 animate-spin text-brand-700" aria-hidden="true" />
              <p className="text-sm font-medium">
                Đang tải danh sách sản phẩm chào bán...
              </p>
            </div>
          ) : proposals.length === 0 ? (
            <div className="bg-surface-card rounded-2xl border border-line py-16 px-4 text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center">
                <Sparkles className="w-6 h-6" aria-hidden="true" />
              </div>
              <h3 className="font-display text-base font-bold text-ink">
                Chưa có đề xuất chào bán sản phẩm mới nào
              </h3>
              <p className="text-sm text-ink-muted max-w-lg mx-auto">
                Hãy gửi đề xuất các mẫu máy mới hoặc phiên bản màu sắc/dung lượng
                SmartZone chưa mở bán kèm giá sỉ ưu đãi để đội ngũ SmartZone phê
                duyệt.
              </p>
              {brands.length > 0 && (
                <button
                  type="button"
                  onClick={handleGoToCreateProposal}
                  className="inline-flex items-center gap-2 px-5 min-h-[42px] rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-sm font-bold transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  Chào bán sản phẩm / phiên bản mới
                </button>
              )}
            </div>
          ) : filteredProposals.length === 0 ? (
            <div className="bg-surface-card rounded-2xl border border-line py-14 px-4 text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-xl bg-surface-subtle text-ink-subtle flex items-center justify-center">
                <Search className="w-6 h-6" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-ink">
                  Không tìm thấy đề xuất phù hợp
                </h3>
                <p className="text-sm text-ink-muted mt-1">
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
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-line bg-surface-subtle hover:bg-surface-hover text-xs font-semibold text-ink-secondary cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Xóa bộ lọc
                </button>
              )}
            </div>
          ) : (
            <div className="bg-surface-card rounded-2xl border border-line overflow-hidden">
              <div className="overflow-x-auto scrollbar-hide">
                <table className="w-full min-w-[780px] lg:min-w-0 lg:table-fixed text-left border-collapse">
                  <thead>
                    <tr className="bg-surface-subtle/70 border-b border-line text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                      <th className="py-3 px-4 w-[26%]">
                        Sản phẩm / Phiên bản đề xuất
                      </th>
                      <th className="py-3 px-3 w-[21%]">
                        Thông số &amp; Ghi chú
                      </th>
                      <th className="py-3 px-3 w-[16%] text-right">
                        Giá sỉ &amp; Giá bán lẻ
                      </th>
                      <th className="py-3 px-3 w-[23%]">
                        Trạng thái duyệt
                      </th>
                      <th className="py-3 px-4 w-[14%] text-right">
                        Thời gian gửi
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-subtle text-sm">
                    {filteredProposals.map((item) => {
                      const statusMeta = getProposalStatusMeta(item.TrangThai);
                      const StatusIcon = statusMeta.icon;
                      const variantsList =
                        Array.isArray(item.variants) && item.variants.length > 0
                          ? item.variants
                          : [
                              {
                                MaDeXuat: item.MaDeXuat,
                                MauSac: item.MauSac || 'Mặc định',
                                AnhSanPham: item.AnhSanPham,
                                MaSKUDaTao: item.MaSKUDaTao,
                              },
                            ];
                      const skuList =
                        Array.isArray(item.skuList) && item.skuList.length > 0
                          ? item.skuList
                          : item.MaSKUDaTao
                            ? [item.MaSKUDaTao]
                            : [];

                      return (
                        <tr
                          key={item.groupKey || item.MaDeXuat}
                          className="hover:bg-surface-subtle/40 transition-colors"
                        >
                          {/* Sản phẩm / Phiên bản */}
                          <td className="py-4 px-5 align-top">
                            <div className="flex items-start gap-3">
                              <div className="w-14 h-14 rounded-xl border border-line bg-surface-subtle overflow-hidden shrink-0 flex items-center justify-center">
                                {item.AnhSanPham ? (
                                  <img
                                    src={formatImageUrl(item.AnhSanPham)}
                                    alt={item.TenSanPham}
                                    className="w-full h-full object-contain p-1"
                                  />
                                ) : (
                                  <ImageIcon className="w-5 h-5 text-ink-subtle" aria-hidden="true" />
                                )}
                              </div>
                              <div className="min-w-0 space-y-1.5">
                                <p className="font-bold text-ink leading-snug">
                                  {item.TenSanPham}
                                </p>
                                {item.NhomSanPham && (
                                  <p className="text-[11px] text-ink-muted font-medium">
                                    Nhóm dòng máy:{' '}
                                    <span className="text-ink-secondary font-semibold">
                                      {item.NhomSanPham}
                                    </span>
                                  </p>
                                )}
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {item.TenNhaSanXuat && (
                                    <span className="px-2 py-0.5 rounded-md bg-surface-subtle text-ink-secondary border border-line text-[11px] font-semibold">
                                      {item.TenNhaSanXuat}
                                    </span>
                                  )}
                                  {item.DungLuong && (
                                    <span className="px-2 py-0.5 rounded-md bg-brand-50 text-brand-700 border border-brand-200 text-[11px] font-semibold">
                                      {item.DungLuong}
                                    </span>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-1 pt-0.5">
                                  {variantsList.map((v) => (
                                    <span
                                      key={v.MaDeXuat}
                                      title={
                                        v.MaSKUDaTao
                                          ? `SKU: ${v.MaSKUDaTao}`
                                          : `Đề xuất #${v.MaDeXuat}`
                                      }
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-surface-card border border-line text-[11px] font-medium text-ink-secondary"
                                    >
                                      {v.AnhSanPham && (
                                        <img
                                          src={formatImageUrl(v.AnhSanPham)}
                                          alt={v.MauSac}
                                          className="w-3.5 h-3.5 rounded object-cover border border-line shrink-0"
                                          onError={(e) => {
                                            e.currentTarget.style.display = 'none';
                                          }}
                                        />
                                      )}
                                      <span>{v.MauSac}</span>
                                    </span>
                                  ))}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Thông số kỹ thuật tóm tắt & Ghi chú NCC */}
                          <td className="py-4 px-4 align-top space-y-1.5">
                            {item.ThongSoTomTat ? (
                              <p className="text-xs text-ink-secondary leading-relaxed whitespace-pre-line line-clamp-3">
                                {item.ThongSoTomTat}
                              </p>
                            ) : (
                              <span className="text-xs text-ink-subtle italic">
                                Chưa nhập thông số tóm tắt
                              </span>
                            )}
                            {item.GhiChuNCC && (
                              <p className="text-[11px] text-ink-muted bg-surface-subtle/60 border border-line-subtle rounded-lg px-2.5 py-1.5">
                                <strong className="text-ink-secondary">
                                  Ghi chú:
                                </strong>{' '}
                                {item.GhiChuNCC}
                              </p>
                            )}
                          </td>

                          {/* Giá sỉ chào bán & Giá bán lẻ đã chốt */}
                          <td className="py-4 px-4 align-top text-right whitespace-nowrap space-y-1.5 tabular-nums">
                            {item.TrangThai === 'DaDuyet' ? (
                              <>
                                <div>
                                  <p className="text-[11px] font-medium text-ink-subtle">
                                    Giá sỉ đã chốt
                                  </p>
                                  <p className="text-sm font-extrabold text-status-success-text">
                                    {item.minCurrentQuote &&
                                    item.maxCurrentQuote &&
                                    item.minCurrentQuote !== item.maxCurrentQuote
                                      ? `${formatVND(item.minCurrentQuote)} – ${formatVND(item.maxCurrentQuote)}`
                                      : formatVND(
                                          item.GiaBaoGiaHienTai ?? item.GiaBaoGiaSi
                                        )}
                                  </p>
                                  {item.GiaBaoGiaHienTai &&
                                    Math.round(Number(item.GiaBaoGiaHienTai)) !==
                                      Math.round(Number(item.GiaBaoGiaSi)) && (
                                      <p className="text-[11px] text-ink-subtle">
                                        Chào ban đầu: {formatVND(item.GiaBaoGiaSi)}
                                      </p>
                                    )}
                                </div>
                                {(item.GiaBanLeDaChot ?? item.GiaBanDuKien) > 0 && (
                                  <div className="pt-1 border-t border-line-subtle">
                                    <p className="text-[11px] font-medium text-ink-subtle">
                                      Giá bán lẻ đã chốt
                                    </p>
                                    <p className="text-xs font-bold text-ink">
                                      {formatVND(
                                        item.GiaBanLeDaChot ?? item.GiaBanDuKien
                                      )}
                                    </p>
                                  </div>
                                )}
                              </>
                            ) : (
                              <>
                                <p className="text-sm font-extrabold text-status-success-text">
                                  {item.minWholesalePrice &&
                                  item.maxWholesalePrice &&
                                  item.minWholesalePrice !== item.maxWholesalePrice
                                    ? `${formatVND(item.minWholesalePrice)} – ${formatVND(item.maxWholesalePrice)}`
                                    : formatVND(item.GiaBaoGiaSi)}
                                </p>
                                <p className="text-[11px] text-ink-subtle mt-0.5">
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
                              <StatusIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              {statusMeta.label}
                            </span>

                            {item.TrangThai === 'DaDuyet' && (
                              <div className="space-y-1.5">
                                {skuList.length > 0 && (
                                  <div className="flex flex-wrap gap-1">
                                    {skuList.map((skuCode) => (
                                      <span
                                        key={skuCode}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-surface-subtle border border-line text-ink-secondary font-mono text-[11px] font-semibold"
                                      >
                                        <Barcode className="w-3 h-3 text-ink-subtle" aria-hidden="true" />
                                        {skuCode}
                                      </span>
                                    ))}
                                  </div>
                                )}
                                {item.GhiChuAdmin && (
                                  <p className="text-[11px] text-status-success-text bg-status-success-bg/70 border border-status-success-border rounded-lg px-2.5 py-1">
                                    <strong>Admin:</strong> {item.GhiChuAdmin}
                                  </p>
                                )}
                                {(item.MaSanPhamDaTao || item.MaBienTheDaTao) && (
                                  <button
                                    type="button"
                                    onClick={() => handleJumpToCatalogSku(item)}
                                    className="inline-flex items-center gap-1 text-xs font-bold text-brand-700 hover:text-brand-800 hover:underline cursor-pointer"
                                  >
                                    Cập nhật giá sỉ ở Tab 1
                                    <ArrowRight className="w-3 h-3" aria-hidden="true" />
                                  </button>
                                )}
                              </div>
                            )}

                            {item.TrangThai === 'TuChoi' && (
                              <div className="p-2.5 rounded-xl bg-status-danger-bg border border-status-danger-border text-xs text-status-danger-text">
                                <span className="font-bold block text-[11px] mb-0.5">
                                  Lý do từ chối:
                                </span>
                                {item.LyDoTuChoi ||
                                  'Admin chưa ghi nhận lý do cụ thể.'}
                              </div>
                            )}
                          </td>

                          {/* Thời gian gửi */}
                          <td className="py-4 px-4 align-top text-right whitespace-nowrap tabular-nums">
                            <p className="text-xs font-medium text-ink-secondary">
                              {item.NgayTao ? formatDateTime(item.NgayTao) : '—'}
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
