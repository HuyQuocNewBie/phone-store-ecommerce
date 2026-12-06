import { useState, useEffect, useCallback, useMemo } from 'react';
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
  X,
  XCircle,
  Upload,
  Link2,
  Trash2,
  Image as ImageIcon,
  Layers,
  Cpu,
  Send,
  Copy,
} from 'lucide-react';
import api from '../../services/api';
import { formatVND, formatDateTime } from '../../utils/formatters';

const QUOTE_FILTER_TABS = [
  { id: 'ALL', label: 'Tất cả SKU' },
  { id: 'QUOTED', label: 'Đã báo giá' },
  { id: 'UNQUOTED', label: 'Chưa báo giá' },
];

const PROPOSAL_STATUS_TABS = [
  { id: 'ALL', label: 'Tất cả đề xuất' },
  { id: 'ChoDuyet', label: 'Chờ duyệt' },
  { id: 'DaDuyet', label: 'Đã duyệt' },
  { id: 'TuChoi', label: 'Từ chối' },
];

const STORAGE_QUICK_OPTIONS = ['64GB', '128GB', '256GB', '512GB', '1TB'];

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
    next[item.MaBienThe] = {
      GiaBaoGia: toPriceInputString(item.GiaBaoGia),
      GhiChu: item.GhiChu || '',
    };
  }
  return next;
};

const createEmptyVariantRow = (defaultStorage = '', defaultPrice = '') => ({
  localId: `prop_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
  MauSac: '',
  DungLuong: defaultStorage,
  GiaBaoGiaSi: defaultPrice,
  imageMode: 'file', // 'file' | 'url'
  imageFile: null,
  imagePreview: '',
  AnhSanPham: '',
});

const getProposalStatusMeta = (status) => {
  switch (status) {
    case 'DaDuyet':
      return {
        label: 'Đã duyệt',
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
  // ── Main 2-Tab Navigation ──
  const [activeMainTab, setActiveMainTab] = useState('existing'); // 'existing' | 'proposals'

  // ── Shared Supplier Info & Authorized Brands ──
  const [supplierInfo, setSupplierInfo] = useState(null);
  const [brands, setBrands] = useState([]);

  // ── Tab 1: Existing Catalog Wholesale Pricing ──
  const [items, setItems] = useState([]);
  const [drafts, setDrafts] = useState({});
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

  // ── Proposal Creation Modal State ──
  const [isProposalModalOpen, setIsProposalModalOpen] = useState(false);
  const [submittingProposal, setSubmittingProposal] = useState(false);
  const [proposalFormError, setProposalFormError] = useState('');
  const [proposalForm, setProposalForm] = useState({
    TenSanPham: '',
    NhomSanPham: '',
    MaNhaSanXuat: '',
    DungLuong: '',
    ThongSoTomTat: '',
    GhiChuNCC: '',
  });
  const [variantRows, setVariantRows] = useState(() => [createEmptyVariantRow()]);

  const fetchCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    try {
      const res = await api.get('/supplier/catalog');
      const loadedItems = Array.isArray(res.data?.data) ? res.data.data : [];
      setItems(loadedItems);
      setDrafts(buildDraftsFromItems(loadedItems));
      if (res.data?.supplier) setSupplierInfo(res.data.supplier);
      if (Array.isArray(res.data?.brands)) setBrands(res.data.brands);
    } catch (err) {
      toast.error(
        err.response?.data?.message ||
          'Không thể tải danh mục phân phối và bảng giá sỉ'
      );
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  const fetchProposals = useCallback(async () => {
    setLoadingProposals(true);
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
      toast.error(
        err.response?.data?.message ||
          'Không thể tải danh sách sản phẩm mới đã chào bán'
      );
    } finally {
      setLoadingProposals(false);
    }
  }, []);

  useEffect(() => {
    fetchCatalog();
    fetchProposals();
  }, [fetchCatalog, fetchProposals]);

  // Cleanup object URLs on unmount or modal close
  const revokeVariantPreviews = (rows) => {
    rows.forEach((r) => {
      if (r.imagePreview && r.imagePreview.startsWith('blob:')) {
        URL.revokeObjectURL(r.imagePreview);
      }
    });
  };

  // ── Tab 1 Derived Data ──
  const catalogSummary = useMemo(() => {
    const totalSkus = items.length;
    const quotedCount = items.filter((item) => item.DaBaoGia).length;
    return {
      ALL: totalSkus,
      QUOTED: quotedCount,
      UNQUOTED: totalSkus - quotedCount,
      brandCount: brands.length,
    };
  }, [items, brands]);

  const dirtyItems = useMemo(
    () => items.filter((item) => isRowDirty(item, drafts[item.MaBienThe])),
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
        const matched =
          (item.TenSanPham || '').toLowerCase().includes(q) ||
          (item.MaSKU || '').toLowerCase().includes(q) ||
          (item.MauSac || '').toLowerCase().includes(q) ||
          (item.DungLuong || '').toLowerCase().includes(q) ||
          (item.TenNhaSanXuat || '').toLowerCase().includes(q) ||
          (item.GhiChu || '').toLowerCase().includes(q);
        if (!matched) return false;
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
          (item.LyDoTuChoi || '').toLowerCase().includes(q);
        if (!matched) return false;
      }
      return true;
    });
  }, [proposals, proposalStatusFilter, proposalBrandFilter, proposalSearchTerm]);

  // ── Tab 1 Handlers ──
  const handleDraftChange = (maBienThe, field, value) => {
    setDrafts((prev) => ({
      ...prev,
      [maBienThe]: {
        ...(prev[maBienThe] || { GiaBaoGia: '', GhiChu: '' }),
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
      [item.MaBienThe]: {
        GiaBaoGia: toPriceInputString(item.GiaBaoGia),
        GhiChu: item.GhiChu || '',
      },
    }));
  };

  const applySavedItems = (savedList) => {
    const updatedMap = new Map(savedList.map((u) => [Number(u.MaBienThe), u]));
    setItems((prev) =>
      prev.map((item) => updatedMap.get(Number(item.MaBienThe)) || item)
    );
    setDrafts((prev) => {
      const next = { ...prev };
      for (const updated of savedList) {
        next[updated.MaBienThe] = {
          GiaBaoGia: toPriceInputString(updated.GiaBaoGia),
          GhiChu: updated.GhiChu || '',
        };
      }
      return next;
    });
  };

  const handleSaveRow = async (item) => {
    const draft = drafts[item.MaBienThe] || { GiaBaoGia: '', GhiChu: '' };
    const rawPrice = String(draft.GiaBaoGia ?? '').trim();
    const parsedPrice = Number(rawPrice);

    if (!rawPrice || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      toast.error(`Vui lòng nhập đơn giá báo giá sỉ (> 0 ₫) cho SKU ${item.MaSKU}`);
      return;
    }

    const trimmedNote = String(draft.GhiChu ?? '').trim();
    if (trimmedNote.length > 255) {
      toast.error(`Ghi chú của SKU ${item.MaSKU} không được vượt quá 255 ký tự`);
      return;
    }

    setSavingIds((prev) => ({ ...prev, [item.MaBienThe]: true }));
    try {
      const res = await api.post('/supplier/catalog/quote', {
        MaBienThe: item.MaBienThe,
        GiaBaoGia: parsedPrice,
        GhiChu: trimmedNote,
      });
      const saved = res.data?.data;
      if (saved) {
        applySavedItems(Array.isArray(saved) ? saved : [saved]);
      }
      toast.success(
        res.data?.message || `Đã lưu báo giá sỉ cho SKU ${item.MaSKU}`
      );
    } catch (err) {
      toast.error(
        err.response?.data?.message ||
          `Không thể lưu báo giá cho SKU ${item.MaSKU}`
      );
    } finally {
      setSavingIds((prev) => {
        const next = { ...prev };
        delete next[item.MaBienThe];
        return next;
      });
    }
  };

  const handleSaveAllDirty = async () => {
    if (dirtyItems.length === 0) return;

    const payload = [];
    for (const item of dirtyItems) {
      const draft = drafts[item.MaBienThe] || { GiaBaoGia: '', GhiChu: '' };
      const rawPrice = String(draft.GiaBaoGia ?? '').trim();
      const parsedPrice = Number(rawPrice);

      if (!rawPrice || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
        toast.error(
          `SKU ${item.MaSKU} (${item.TenSanPham}): Đơn giá báo giá sỉ phải lớn hơn 0`
        );
        return;
      }

      const trimmedNote = String(draft.GhiChu ?? '').trim();
      if (trimmedNote.length > 255) {
        toast.error(
          `SKU ${item.MaSKU}: Ghi chú không được vượt quá 255 ký tự`
        );
        return;
      }

      payload.push({
        MaBienThe: item.MaBienThe,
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
          `Đã lưu bảng giá sỉ cho ${payload.length} biến thể SKU`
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

  // ── Tab 2 Modal Handlers ──
  const openProposalModal = () => {
    if (brands.length === 0) {
      toast.error(
        'Tài khoản của bạn chưa được gán hãng phân phối nào. Vui lòng liên hệ Quản trị viên SmartZone.'
      );
      return;
    }
    revokeVariantPreviews(variantRows);
    setProposalForm({
      TenSanPham: '',
      NhomSanPham: '',
      MaNhaSanXuat: String(brands[0]?.MaNhaSanXuat || ''),
      DungLuong: '',
      ThongSoTomTat: '',
      GhiChuNCC: '',
    });
    setVariantRows([createEmptyVariantRow()]);
    setProposalFormError('');
    setIsProposalModalOpen(true);
  };

  const closeProposalModal = () => {
    if (submittingProposal) return;
    revokeVariantPreviews(variantRows);
    setIsProposalModalOpen(false);
    setProposalFormError('');
  };

  const handleProposalFieldChange = (field, value) => {
    setProposalForm((prev) => ({ ...prev, [field]: value }));
    if (proposalFormError) setProposalFormError('');
  };

  const handleAddVariantRow = () => {
    const lastRow = variantRows[variantRows.length - 1];
    const defaultPrice = lastRow?.GiaBaoGiaSi || '';
    const defaultStorage = lastRow?.DungLuong || proposalForm.DungLuong || '';
    setVariantRows((prev) => [
      ...prev,
      createEmptyVariantRow(defaultStorage, defaultPrice),
    ]);
  };

  const handleRemoveVariantRow = (localId) => {
    setVariantRows((prev) => {
      if (prev.length <= 1) return prev;
      const target = prev.find((r) => r.localId === localId);
      if (target?.imagePreview?.startsWith('blob:')) {
        URL.revokeObjectURL(target.imagePreview);
      }
      return prev.filter((r) => r.localId !== localId);
    });
  };

  const handleVariantChange = (localId, field, value) => {
    setVariantRows((prev) =>
      prev.map((row) =>
        row.localId === localId ? { ...row, [field]: value } : row
      )
    );
    if (proposalFormError) setProposalFormError('');
  };

  const handleVariantImageModeSwitch = (localId, mode) => {
    setVariantRows((prev) =>
      prev.map((row) => {
        if (row.localId !== localId) return row;
        if (mode === 'url') {
          if (row.imagePreview?.startsWith('blob:')) {
            URL.revokeObjectURL(row.imagePreview);
          }
          return {
            ...row,
            imageMode: 'url',
            imageFile: null,
            imagePreview: row.AnhSanPham || '',
          };
        }
        return {
          ...row,
          imageMode: 'file',
          AnhSanPham: '',
          imagePreview: row.imageFile ? URL.createObjectURL(row.imageFile) : '',
        };
      })
    );
  };

  const handleVariantFileSelect = (localId, e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowedTypes = [
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/webp',
      'image/gif',
    ];
    if (!allowedTypes.includes(file.type)) {
      toast.error('Chỉ hỗ trợ ảnh JPG, PNG, WEBP hoặc GIF');
      e.target.value = '';
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast.error('Kích thước ảnh vượt quá giới hạn tối đa 10MB');
      e.target.value = '';
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    setVariantRows((prev) =>
      prev.map((row) => {
        if (row.localId !== localId) return row;
        if (row.imagePreview?.startsWith('blob:')) {
          URL.revokeObjectURL(row.imagePreview);
        }
        return {
          ...row,
          imageMode: 'file',
          imageFile: file,
          imagePreview: previewUrl,
          AnhSanPham: '',
        };
      })
    );
  };

  const handleVariantUrlInput = (localId, url) => {
    setVariantRows((prev) =>
      prev.map((row) =>
        row.localId === localId
          ? {
              ...row,
              imageMode: 'url',
              imageFile: null,
              AnhSanPham: url,
              imagePreview: url.trim(),
            }
          : row
      )
    );
  };

  const handleClearVariantImage = (localId) => {
    setVariantRows((prev) =>
      prev.map((row) => {
        if (row.localId !== localId) return row;
        if (row.imagePreview?.startsWith('blob:')) {
          URL.revokeObjectURL(row.imagePreview);
        }
        return {
          ...row,
          imageFile: null,
          AnhSanPham: '',
          imagePreview: '',
        };
      })
    );
  };

  const handleApplyPriceToAllRows = (priceVal) => {
    if (!String(priceVal || '').trim()) return;
    setVariantRows((prev) =>
      prev.map((row) => ({ ...row, GiaBaoGiaSi: priceVal }))
    );
    toast.success('Đã áp dụng mức giá sỉ này cho tất cả dòng màu sắc');
  };

  const handleSubmitProposal = async (e) => {
    e.preventDefault();
    setProposalFormError('');

    const tenSanPham = proposalForm.TenSanPham.trim();
    const nhomSanPham = proposalForm.NhomSanPham.trim();
    const maNhaSanXuat = Number(proposalForm.MaNhaSanXuat);
    const sharedDungLuong = proposalForm.DungLuong.trim();
    const thongSoTomTat = proposalForm.ThongSoTomTat.trim();
    const ghiChuNCC = proposalForm.GhiChuNCC.trim();

    if (!tenSanPham) {
      setProposalFormError('Vui lòng nhập Tên sản phẩm mới chào bán.');
      return;
    }
    if (!Number.isInteger(maNhaSanXuat) || maNhaSanXuat <= 0) {
      setProposalFormError('Vui lòng chọn Hãng phân phối.');
      return;
    }

    const preparedVariants = [];
    const seenPairs = new Set();

    for (let idx = 0; idx < variantRows.length; idx += 1) {
      const row = variantRows[idx];
      const rowNum = idx + 1;
      const mauSac = String(row.MauSac || '').trim();
      const dungLuong = String(row.DungLuong || '').trim() || sharedDungLuong;
      const rawPrice = String(row.GiaBaoGiaSi ?? '').trim();
      const parsedPrice = Number(rawPrice);

      if (!dungLuong) {
        setProposalFormError(
          `Dòng #${rowNum}: Vui lòng nhập Dung lượng (ở mục thông tin chung hoặc trực tiếp trên dòng phiên bản).`
        );
        return;
      }

      if (!mauSac) {
        setProposalFormError(`Dòng #${rowNum}: Vui lòng nhập tên Màu sắc.`);
        return;
      }

      const pairKey = `${dungLuong.toLowerCase()}::${mauSac.toLowerCase()}`;
      if (seenPairs.has(pairKey)) {
        setProposalFormError(
          `Dòng #${rowNum}: Phiên bản "${dungLuong} - ${mauSac}" bị trùng lặp với dòng khác.`
        );
        return;
      }
      seenPairs.add(pairKey);

      if (!rawPrice || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
        setProposalFormError(
          `Dòng #${rowNum} (${mauSac}): Vui lòng nhập Giá sỉ chào bán lớn hơn 0 ₫.`
        );
        return;
      }

      const imageUrl = row.imageFile ? '' : String(row.AnhSanPham || '').trim();
      if (imageUrl && imageUrl.length > 500) {
        setProposalFormError(
          `Dòng #${rowNum} (${mauSac}): Link ảnh không được vượt quá 500 ký tự.`
        );
        return;
      }

      preparedVariants.push({
        MauSac: mauSac,
        DungLuong: dungLuong,
        GiaBaoGiaSi: parsedPrice,
        AnhSanPham: imageUrl || null,
        imageFile: row.imageFile || null,
      });
    }

    if (preparedVariants.length === 0) {
      setProposalFormError('Vui lòng thêm ít nhất 1 dòng màu sắc / phiên bản.');
      return;
    }

    setSubmittingProposal(true);
    try {
      const hasFiles = preparedVariants.some((v) => Boolean(v.imageFile));
      let res;

      if (hasFiles) {
        const formData = new FormData();
        formData.append('MaNhaSanXuat', String(maNhaSanXuat));
        formData.append('TenSanPham', tenSanPham);
        if (nhomSanPham) formData.append('NhomSanPham', nhomSanPham);
        if (sharedDungLuong) formData.append('DungLuong', sharedDungLuong);
        if (thongSoTomTat) formData.append('ThongSoTomTat', thongSoTomTat);
        if (ghiChuNCC) formData.append('GhiChuNCC', ghiChuNCC);

        const cleanVariantsJson = preparedVariants.map(
          ({ imageFile: _ignored, ...rest }) => rest
        );
        formData.append('variants', JSON.stringify(cleanVariantsJson));

        preparedVariants.forEach((v, idx) => {
          if (v.imageFile) {
            formData.append(`variantImage_${idx}`, v.imageFile);
          }
        });

        res = await api.post('/supplier/proposals', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
          timeout: 30000,
        });
      } else {
        res = await api.post('/supplier/proposals', {
          MaNhaSanXuat: maNhaSanXuat,
          TenSanPham: tenSanPham,
          NhomSanPham: nhomSanPham || null,
          DungLuong: sharedDungLuong || preparedVariants[0].DungLuong,
          ThongSoTomTat: thongSoTomTat || null,
          GhiChuNCC: ghiChuNCC || null,
          variants: preparedVariants.map(({ imageFile: _ignored, ...rest }) => rest),
        });
      }

      toast.success(
        res.data?.message ||
          `Đã gửi ${preparedVariants.length} đề xuất sản phẩm mới chờ SmartZone duyệt!`
      );

      revokeVariantPreviews(variantRows);
      setIsProposalModalOpen(false);
      setActiveMainTab('proposals');
      await fetchProposals();
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        'Không thể gửi đề xuất sản phẩm mới. Vui lòng thử lại.';
      setProposalFormError(msg);
      toast.error(msg);
    } finally {
      setSubmittingProposal(false);
    }
  };

  const isRefreshing =
    activeMainTab === 'existing' ? loadingCatalog : loadingProposals;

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
                    ? `Lưu ${dirtyItems.length} biến thể đã thay đổi vào bảng báo giá`
                    : 'Nhập hoặc chỉnh sửa đơn giá của một hoặc nhiều biến thể để lưu hàng loạt'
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
                onClick={openProposalModal}
                disabled={brands.length === 0}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white text-emerald-700 hover:bg-emerald-50 text-sm font-extrabold shadow-md transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Plus className="w-4 h-4" />
                Chào bán sản phẩm / phiên bản mới
              </button>
            )}

            <button
              type="button"
              onClick={activeMainTab === 'existing' ? fetchCatalog : fetchProposals}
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
          onClick={() => setActiveMainTab('existing')}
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
          onClick={() => setActiveMainTab('proposals')}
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
                  Tổng SKU phân phối
                </span>
                <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
                  <Package className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-extrabold text-slate-900">
                {catalogSummary.ALL}
              </p>
              <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                Biến thể thuộc hãng được gán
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

                {brands.length > 1 && (
                  <select
                    aria-label="Lọc theo hãng sản xuất"
                    value={selectedBrandId}
                    onChange={(e) => setSelectedBrandId(e.target.value)}
                    className="px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl text-slate-700 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 cursor-pointer"
                  >
                    <option value="ALL">Tất cả hãng ({brands.length})</option>
                    {brands.map((brand) => (
                      <option
                        key={brand.MaNhaSanXuat}
                        value={String(brand.MaNhaSanXuat)}
                      >
                        {brand.TenNhaSanXuat}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="relative w-full lg:w-80 shrink-0">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Tìm tên máy, mã SKU, dung lượng, màu sắc..."
                  className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 transition-all"
                />
              </div>
            </div>

            {/* Thanh thông báo thay đổi chưa lưu */}
            {dirtyItems.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs">
                <span className="inline-flex items-center gap-2 font-semibold text-amber-800">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                  Bạn đang có <strong>{dirtyItems.length}</strong> biến thể thay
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
                  : 'Các thương hiệu bạn phân phối hiện chưa có biến thể SKU đang kinh doanh. Bạn có thể chủ động chào bán sản phẩm mới cho SmartZone!'}
              </p>
              {brands.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveMainTab('proposals');
                    openProposalModal();
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-sm transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Chào bán sản phẩm / phiên bản mới
                </button>
              )}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 py-14 px-4 text-center">
              <div className="w-12 h-12 mx-auto mb-3 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
                <Search className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-800">
                Không tìm thấy biến thể phù hợp
              </h3>
              <p className="text-sm text-slate-500 mt-1">
                Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc trạng thái báo giá.
              </p>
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
                      <th className="py-3.5 px-4 min-w-[165px]">Mã SKU</th>
                      <th className="py-3.5 px-4 min-w-[210px]">
                        Đơn giá báo giá sỉ (VNĐ)
                      </th>
                      <th className="py-3.5 px-4 min-w-[230px]">
                        Ghi chú chào giá
                      </th>
                      <th className="py-3.5 px-4 min-w-[155px]">Trạng thái</th>
                      <th className="py-3.5 px-5 text-right min-w-[140px]">
                        Thao tác
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredItems.map((item) => {
                      const draft = drafts[item.MaBienThe] || {
                        GiaBaoGia: '',
                        GhiChu: '',
                      };
                      const dirty = isRowDirty(item, draft);
                      const isSaving =
                        Boolean(savingIds[item.MaBienThe]) || batchSaving;
                      const numericDraftPrice = Number(draft.GiaBaoGia);
                      const hasValidDraftPrice =
                        String(draft.GiaBaoGia ?? '').trim() !== '' &&
                        Number.isFinite(numericDraftPrice) &&
                        numericDraftPrice > 0;

                      return (
                        <tr
                          key={item.MaBienThe}
                          className={`transition-colors ${
                            dirty
                              ? 'bg-amber-50/45 hover:bg-amber-50/70'
                              : 'hover:bg-slate-50/60'
                          }`}
                        >
                          {/* Ảnh, Tên máy, Dung lượng, Màu sắc */}
                          <td className="py-3.5 px-5 align-top">
                            <div className="flex items-start gap-3">
                              <div className="w-12 h-12 rounded-xl border border-slate-200 bg-slate-50 overflow-hidden shrink-0 flex items-center justify-center">
                                {item.Anh ? (
                                  <img
                                    src={formatImageUrl(item.Anh)}
                                    alt={item.TenSanPham}
                                    className="w-full h-full object-contain p-1"
                                  />
                                ) : (
                                  <Package className="w-5 h-5 text-slate-300" />
                                )}
                              </div>
                              <div className="min-w-0 space-y-1">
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
                                    <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[11px] font-semibold">
                                      {item.DungLuong}
                                    </span>
                                  )}
                                  {item.MauSac && (
                                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-medium">
                                      {item.MauSac}
                                    </span>
                                  )}
                                  {item.TrangThaiBienThe === 'HetHang' && (
                                    <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 text-[11px] font-semibold">
                                      SmartZone hết hàng
                                    </span>
                                  )}
                                </div>
                                {item.GiaBan > 0 && (
                                  <p className="text-[11px] text-slate-400">
                                    Giá bán lẻ SmartZone:{' '}
                                    {formatVND(item.GiaBan)}
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>

                          {/* Mã SKU */}
                          <td className="py-3.5 px-4 align-top">
                            <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg">
                              <Barcode className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span>{item.MaSKU}</span>
                            </span>
                          </td>

                          {/* Đơn giá báo giá sỉ (VNĐ) */}
                          <td className="py-3.5 px-4 align-top">
                            <div className="space-y-1">
                              <div className="relative">
                                <input
                                  type="number"
                                  min="1"
                                  step="any"
                                  aria-label={`Đơn giá báo giá sỉ cho ${item.MaSKU}`}
                                  value={draft.GiaBaoGia}
                                  disabled={isSaving}
                                  onChange={(e) =>
                                    handleDraftChange(
                                      item.MaBienThe,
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
                                  item.GiaBan > 0 &&
                                  numericDraftPrice >= item.GiaBan && (
                                    <span className="text-amber-600 font-semibold">
                                      ≥ giá lẻ
                                    </span>
                                  )}
                              </div>
                            </div>
                          </td>

                          {/* Ghi chú */}
                          <td className="py-3.5 px-4 align-top">
                            <input
                              type="text"
                              maxLength={255}
                              aria-label={`Ghi chú báo giá cho ${item.MaSKU}`}
                              value={draft.GhiChu}
                              disabled={isSaving}
                              onChange={(e) =>
                                handleDraftChange(
                                  item.MaBienThe,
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
                              placeholder="VD: Áp dụng lô >= 5 máy, BH 12 tháng..."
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
                          <td className="py-3.5 px-4 align-top space-y-1.5">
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
                          <td className="py-3.5 px-5 align-top text-right">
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
              onClick={openProposalModal}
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

                {brands.length > 1 && (
                  <select
                    aria-label="Lọc đề xuất theo hãng"
                    value={proposalBrandFilter}
                    onChange={(e) => setProposalBrandFilter(e.target.value)}
                    className="px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl text-slate-700 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 cursor-pointer"
                  >
                    <option value="ALL">Tất cả hãng ({brands.length})</option>
                    {brands.map((brand) => (
                      <option
                        key={brand.MaNhaSanXuat}
                        value={String(brand.MaNhaSanXuat)}
                      >
                        {brand.TenNhaSanXuat}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="relative w-full lg:w-80 shrink-0">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={proposalSearchTerm}
                  onChange={(e) => setProposalSearchTerm(e.target.value)}
                  placeholder="Tìm tên máy, dòng máy, màu sắc, thông số..."
                  className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 transition-all"
                />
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
                  onClick={openProposalModal}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-sm transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  + Chào bán sản phẩm / phiên bản mới
                </button>
              )}
            </div>
          ) : filteredProposals.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 py-14 px-4 text-center">
              <div className="w-12 h-12 mx-auto mb-3 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
                <Search className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-800">
                Không tìm thấy đề xuất phù hợp
              </h3>
              <p className="text-sm text-slate-500 mt-1">
                Thử thay đổi bộ lọc trạng thái duyệt hoặc từ khóa tìm kiếm.
              </p>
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
                      <th className="py-3.5 px-4 min-w-[160px] text-right">
                        Giá sỉ chào bán
                      </th>
                      <th className="py-3.5 px-4 min-w-[220px]">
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

                          {/* Giá sỉ chào bán */}
                          <td className="py-4 px-4 align-top text-right whitespace-nowrap">
                            <p className="text-sm font-extrabold text-emerald-700">
                              {formatVND(item.GiaBaoGiaSi)}
                            </p>
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              Giá sỉ đề xuất
                            </p>
                          </td>

                          {/* Trạng thái duyệt & Lý do từ chối */}
                          <td className="py-4 px-4 align-top space-y-2">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-bold whitespace-nowrap ${statusMeta.badgeClass}`}
                            >
                              <StatusIcon className="w-3.5 h-3.5 shrink-0" />
                              {statusMeta.label}
                            </span>

                            {item.TrangThai === 'DaDuyet' &&
                              (item.MaSanPhamDaTao || item.MaBienTheDaTao) && (
                                <p className="text-[11px] text-emerald-700 font-medium">
                                  Đã mở bán trên danh mục SmartZone
                                </p>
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

      {/* =====================================================================
          MODAL: CHÀO BÁN SẢN PHẨM / PHIÊN BẢN MỚI
         ===================================================================== */}
      {isProposalModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/55 backdrop-blur-xs overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="proposal-modal-title"
        >
          <div className="relative w-full max-w-4xl bg-white rounded-2xl shadow-2xl border border-slate-200 max-h-[92vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-5 sm:px-6 py-4 bg-gradient-to-r from-emerald-600 to-teal-600 text-white shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3
                    id="proposal-modal-title"
                    className="text-base sm:text-lg font-extrabold leading-tight truncate"
                  >
                    Chào bán sản phẩm / phiên bản mới
                  </h3>
                  <p className="text-xs text-emerald-100 mt-0.5 truncate">
                    Gửi 1 hoặc nhiều phiên bản màu sắc, dung lượng kèm giá sỉ tới
                    Quản trị viên SmartZone
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeProposalModal}
                disabled={submittingProposal}
                aria-label="Đóng cửa sổ"
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form Body */}
            <form
              id="supplier-proposal-form"
              onSubmit={handleSubmitProposal}
              className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6"
            >
              {proposalFormError && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs sm:text-sm font-medium">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{proposalFormError}</span>
                </div>
              )}

              {/* Section 1: Thông tin sản phẩm chung */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                  <Package className="w-4 h-4 text-emerald-600" />
                  <h4 className="text-sm font-extrabold text-slate-800">
                    1. Thông tin sản phẩm chung
                  </h4>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Tên sản phẩm */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Tên sản phẩm <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      maxLength={255}
                      required
                      value={proposalForm.TenSanPham}
                      onChange={(e) =>
                        handleProposalFieldChange('TenSanPham', e.target.value)
                      }
                      placeholder="VD: iPhone 17 Pro Max 256GB"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 transition-all"
                    />
                  </div>

                  {/* Nhóm dòng máy */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Nhóm dòng máy
                    </label>
                    <input
                      type="text"
                      maxLength={100}
                      value={proposalForm.NhomSanPham}
                      onChange={(e) =>
                        handleProposalFieldChange('NhomSanPham', e.target.value)
                      }
                      placeholder="VD: iPhone 17 Pro Max (để gom nhóm dung lượng)"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 transition-all"
                    />
                  </div>

                  {/* Hãng phân phối (chỉ hiện các hãng của NCC) */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Hãng phân phối <span className="text-rose-500">*</span>
                    </label>
                    <select
                      required
                      value={proposalForm.MaNhaSanXuat}
                      onChange={(e) =>
                        handleProposalFieldChange('MaNhaSanXuat', e.target.value)
                      }
                      className="w-full px-3.5 py-2.5 text-sm font-semibold bg-white border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 transition-all cursor-pointer"
                    >
                      <option value="">-- Chọn hãng được phép phân phối --</option>
                      {brands.map((brand) => (
                        <option
                          key={brand.MaNhaSanXuat}
                          value={String(brand.MaNhaSanXuat)}
                        >
                          {brand.TenNhaSanXuat}
                        </option>
                      ))}
                    </select>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Chỉ hiển thị các thương hiệu đơn vị của bạn được cấp quyền
                      phân phối.
                    </p>
                  </div>

                  {/* Dung lượng mặc định */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Dung lượng <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      maxLength={50}
                      value={proposalForm.DungLuong}
                      onChange={(e) => {
                        const val = e.target.value;
                        handleProposalFieldChange('DungLuong', val);
                      }}
                      placeholder="VD: 256GB"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 transition-all"
                    />
                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                      {STORAGE_QUICK_OPTIONS.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => {
                            handleProposalFieldChange('DungLuong', opt);
                            setVariantRows((prev) =>
                              prev.map((row) =>
                                !row.DungLuong.trim()
                                  ? { ...row, DungLuong: opt }
                                  : row
                              )
                            );
                          }}
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer ${
                            proposalForm.DungLuong === opt
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200'
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 2: Danh sách phiên bản màu sắc, ảnh & giá sỉ */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-emerald-600" />
                    <h4 className="text-sm font-extrabold text-slate-800">
                      2. Phiên bản màu sắc, hình ảnh &amp; giá sỉ chào bán (
                      {variantRows.length})
                    </h4>
                  </div>

                  <button
                    type="button"
                    onClick={handleAddVariantRow}
                    disabled={submittingProposal}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Thêm dòng màu sắc
                  </button>
                </div>

                <div className="space-y-3">
                  {variantRows.map((row, idx) => {
                    const numericPrice = Number(row.GiaBaoGiaSi);
                    const hasValidPrice =
                      String(row.GiaBaoGiaSi ?? '').trim() !== '' &&
                      Number.isFinite(numericPrice) &&
                      numericPrice > 0;

                    return (
                      <div
                        key={row.localId}
                        className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-700">
                            <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[11px] flex items-center justify-center">
                              {idx + 1}
                            </span>
                            Phiên bản màu sắc #{idx + 1}
                          </span>

                          <div className="flex items-center gap-2">
                            {variantRows.length > 1 && hasValidPrice && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleApplyPriceToAllRows(row.GiaBaoGiaSi)
                                }
                                title="Áp dụng mức giá sỉ này cho tất cả các dòng màu"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-emerald-300 hover:text-emerald-700 text-[11px] font-semibold text-slate-600 transition-colors cursor-pointer"
                              >
                                <Copy className="w-3 h-3" />
                                Áp giá cho tất cả màu
                              </button>
                            )}

                            {variantRows.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveVariantRow(row.localId)}
                                disabled={submittingProposal}
                                title="Xóa dòng màu sắc này"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Xóa
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                          {/* Màu sắc */}
                          <div className="md:col-span-4">
                            <label className="block text-[11px] font-bold text-slate-600 mb-1">
                              Màu sắc <span className="text-rose-500">*</span>
                            </label>
                            <input
                              type="text"
                              maxLength={100}
                              required
                              value={row.MauSac}
                              onChange={(e) =>
                                handleVariantChange(
                                  row.localId,
                                  'MauSac',
                                  e.target.value
                                )
                              }
                              placeholder="VD: Titan Sa Mạc, Đen Titan..."
                              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                            />
                          </div>

                          {/* Dung lượng riêng (mặc định theo dung lượng chung) */}
                          <div className="md:col-span-3">
                            <label className="block text-[11px] font-bold text-slate-600 mb-1">
                              Dung lượng dòng này
                            </label>
                            <input
                              type="text"
                              maxLength={50}
                              value={row.DungLuong}
                              onChange={(e) =>
                                handleVariantChange(
                                  row.localId,
                                  'DungLuong',
                                  e.target.value
                                )
                              }
                              placeholder={
                                proposalForm.DungLuong
                                  ? `Mặc định: ${proposalForm.DungLuong}`
                                  : 'VD: 256GB'
                              }
                              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                            />
                          </div>

                          {/* Giá sỉ chào bán */}
                          <div className="md:col-span-5">
                            <label className="block text-[11px] font-bold text-slate-600 mb-1">
                              Giá sỉ chào bán (VNĐ){' '}
                              <span className="text-rose-500">*</span>
                            </label>
                            <div className="relative">
                              <input
                                type="number"
                                min="1"
                                step="any"
                                required
                                value={row.GiaBaoGiaSi}
                                onChange={(e) =>
                                  handleVariantChange(
                                    row.localId,
                                    'GiaBaoGiaSi',
                                    e.target.value
                                  )
                                }
                                placeholder="VD: 26500000"
                                className="w-full pr-8 pl-3 py-2 text-right text-sm font-bold bg-white border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                              />
                              <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 pointer-events-none">
                                ₫
                              </span>
                            </div>
                            <p className="text-[11px] mt-1 text-right font-semibold text-emerald-700 min-h-[16px]">
                              {hasValidPrice ? formatVND(numericPrice) : ''}
                            </p>
                          </div>
                        </div>

                        {/* Upload / Dán link ảnh cho từng màu */}
                        <div className="pt-2 border-t border-slate-200/70">
                          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                            {/* Preview */}
                            <div className="w-16 h-16 rounded-xl border border-slate-200 bg-white overflow-hidden shrink-0 flex items-center justify-center relative">
                              {row.imagePreview ? (
                                <>
                                  <img
                                    src={formatImageUrl(row.imagePreview)}
                                    alt={row.MauSac || `Ảnh màu #${idx + 1}`}
                                    className="w-full h-full object-contain p-1"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleClearVariantImage(row.localId)
                                    }
                                    title="Xóa ảnh"
                                    className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-slate-900/70 hover:bg-rose-600 text-white flex items-center justify-center cursor-pointer"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </>
                              ) : (
                                <ImageIcon className="w-6 h-6 text-slate-300" />
                              )}
                            </div>

                            <div className="flex-1 min-w-0 space-y-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-[11px] font-bold text-slate-600 mr-1">
                                  Ảnh phiên bản màu:
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleVariantImageModeSwitch(
                                      row.localId,
                                      'file'
                                    )
                                  }
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                                    row.imageMode === 'file'
                                      ? 'bg-emerald-600 text-white'
                                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                                  }`}
                                >
                                  <Upload className="w-3 h-3" />
                                  Tải ảnh lên
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleVariantImageModeSwitch(
                                      row.localId,
                                      'url'
                                    )
                                  }
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                                    row.imageMode === 'url'
                                      ? 'bg-emerald-600 text-white'
                                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                                  }`}
                                >
                                  <Link2 className="w-3 h-3" />
                                  Dán link ảnh
                                </button>
                              </div>

                              {row.imageMode === 'file' ? (
                                <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-dashed border-slate-300 bg-white hover:border-emerald-400 hover:bg-emerald-50/30 transition-colors cursor-pointer">
                                  <span className="text-xs text-slate-600 truncate">
                                    {row.imageFile
                                      ? `Đã chọn: ${row.imageFile.name}`
                                      : 'Chọn ảnh từ máy tính (JPG, PNG, WEBP, tối đa 10MB)'}
                                  </span>
                                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold shrink-0">
                                    Chọn tệp
                                  </span>
                                  <input
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp,image/gif"
                                    onChange={(e) =>
                                      handleVariantFileSelect(row.localId, e)
                                    }
                                    className="hidden"
                                  />
                                </label>
                              ) : (
                                <input
                                  type="url"
                                  maxLength={500}
                                  value={row.AnhSanPham}
                                  onChange={(e) =>
                                    handleVariantUrlInput(
                                      row.localId,
                                      e.target.value
                                    )
                                  }
                                  placeholder="https://example.com/iphone-17-titan.jpg"
                                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                                />
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Section 3: Thông số kỹ thuật tóm tắt & Ghi chú NCC */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                  <Cpu className="w-4 h-4 text-emerald-600" />
                  <h4 className="text-sm font-extrabold text-slate-800">
                    3. Thông số kỹ thuật tóm tắt &amp; Ghi chú chào hàng
                  </h4>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Thông số kỹ thuật tóm tắt
                  </label>
                  <textarea
                    rows={3}
                    maxLength={5000}
                    value={proposalForm.ThongSoTomTat}
                    onChange={(e) =>
                      handleProposalFieldChange('ThongSoTomTat', e.target.value)
                    }
                    placeholder="VD: Màn hình 6.9 inch Super Retina XDR 120Hz, Chip A19 Pro, RAM 12GB, Camera 48MP Fusion, Pin 4800mAh, sạc nhanh 45W..."
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 transition-all resize-y"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Ghi chú của Nhà cung cấp
                  </label>
                  <input
                    type="text"
                    maxLength={255}
                    value={proposalForm.GhiChuNCC}
                    onChange={(e) =>
                      handleProposalFieldChange('GhiChuNCC', e.target.value)
                    }
                    placeholder="VD: Hàng chính hãng VN/A nguyên seal, bảo hành 12 tháng, sẵn kho giao ngay..."
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 transition-all"
                  />
                  <p className="text-[11px] text-slate-400 mt-1 text-right">
                    {proposalForm.GhiChuNCC.length}/255
                  </p>
                </div>
              </div>
            </form>

            {/* Modal Sticky Footer */}
            <div className="px-5 sm:px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <p className="text-xs text-slate-500">
                Sẽ gửi{' '}
                <strong className="text-slate-800">{variantRows.length}</strong>{' '}
                phiên bản chào bán tới Admin SmartZone để xét duyệt.
              </p>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={closeProposalModal}
                  disabled={submittingProposal}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  form="supplier-proposal-form"
                  disabled={submittingProposal}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-sm font-extrabold shadow-md shadow-emerald-600/20 transition-all cursor-pointer disabled:opacity-60"
                >
                  {submittingProposal ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Đang gửi đề xuất...
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      Gửi đề xuất chào bán ({variantRows.length})
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SupplierCatalogPage;
