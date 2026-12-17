import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ClipboardList,
  Search,
  AlertTriangle,
  Building2,
  Phone,
  Mail,
  MapPin,
  Package,
  Trash2,
  Send,
  Barcode,
  Loader2,
  UserCheck,
  AlertCircle,
  RefreshCw,
  FileText,
  User,
  X,
  CheckCircle2,
  History,
  Tag,
} from 'lucide-react';
import api from '../../services/api';
import { formatVND } from '../../utils/formatters';

const isVariantSuppliedBy = (variant, supplierId) => {
  if (!supplierId) return false;
  const sid = Number(supplierId);
  if (!Number.isInteger(sid) || sid <= 0) return false;

  const supplierIds = Array.isArray(variant?.supplierIds)
    ? variant.supplierIds.map(Number)
    : [];
  return supplierIds.includes(sid);
};

const doesSupplierDistributeManufacturer = (supplier, manufacturerId) => {
  const mfgId = Number(manufacturerId);
  if (!supplier || !Number.isInteger(mfgId) || mfgId <= 0) return false;

  const ids = Array.isArray(supplier.manufacturerIds)
    ? supplier.manufacturerIds
    : Array.isArray(supplier.brandIds)
      ? supplier.brandIds
      : Array.isArray(supplier.NhaSanXuatPhanPhoi)
        ? supplier.NhaSanXuatPhanPhoi.map((b) => b.MaNhaSanXuat)
        : [];
  return ids.some((id) => Number(id) === mfgId);
};

const getSupplierQuoteInfo = (variant, supplierId) => {
  if (!variant || !supplierId) return null;
  const sid = Number(supplierId);
  if (!Number.isInteger(sid) || sid <= 0) return null;

  if (variant.supplierQuotes && typeof variant.supplierQuotes === 'object') {
    const fromMap =
      variant.supplierQuotes[sid] ?? variant.supplierQuotes[String(sid)];
    if (fromMap && Number(fromMap.GiaBaoGia) > 0) {
      return {
        GiaBaoGia: Number(fromMap.GiaBaoGia),
        NgayCapNhat: fromMap.NgayCapNhat || null,
        GhiChu: fromMap.GhiChu || null,
      };
    }
  }

  if (
    variant.GiaBaoGia !== null &&
    variant.GiaBaoGia !== undefined &&
    Number(variant.GiaBaoGia) > 0
  ) {
    return {
      GiaBaoGia: Number(variant.GiaBaoGia),
      NgayCapNhat: variant.NgayCapNhat || null,
      GhiChu: variant.GhiChuBaoGia || null,
    };
  }

  return null;
};

const isSamePrice = (a, b) => {
  const numA = Number(a);
  const numB = Number(b);
  return (
    Number.isFinite(numA) &&
    Number.isFinite(numB) &&
    Math.abs(numA - numB) < 0.01
  );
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

const AdminPurchaseOrderCreatePage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const presetAppliedKeyRef = useRef(null);

  // ── Dữ liệu NCC & Biến thể ──
  const [suppliers, setSuppliers] = useState([]);
  const [variants, setVariants] = useState([]);
  const [lowStockThreshold, setLowStockThreshold] = useState(5);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [loadingVariants, setLoadingVariants] = useState(false);

  // ── State biểu mẫu tạo PO ──
  const [formSupplierId, setFormSupplierId] = useState('');
  const formSupplierIdRef = useRef('');
  const [pendingSupplierId, setPendingSupplierId] = useState(null);
  const [formNote, setFormNote] = useState('');
  const [formItems, setFormItems] = useState([]); // [{ MaBienThe, SoLuongDat, DonGiaNhap, variant }]
  const [onlySupplierVariants, setOnlySupplierVariants] = useState(true);
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [filterManufacturerId, setFilterManufacturerId] = useState('');
  const [variantSearch, setVariantSearch] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    formSupplierIdRef.current = formSupplierId;
  }, [formSupplierId]);

  const variantByIdMap = useMemo(() => {
    const map = new Map();
    for (const v of variants) {
      map.set(Number(v.MaBienThe), v);
    }
    return map;
  }, [variants]);

  const syncDraftItemsWithVariants = useCallback(
    (items, nextVariants, supplierId) => {
      if (!Array.isArray(items) || items.length === 0) return items;
      const freshMap = new Map(
        (nextVariants || []).map((v) => [Number(v.MaBienThe), v])
      );

      return items.map((item) => {
        const freshVariant = freshMap.get(Number(item.MaBienThe));
        if (!freshVariant) return item;

        const quoteInfo = getSupplierQuoteInfo(freshVariant, supplierId);
        const freshQuotedPrice = quoteInfo ? quoteInfo.GiaBaoGia : null;
        const freshLastImport =
          Number(freshVariant.GiaNhapGanNhat) > 0
            ? Number(freshVariant.GiaNhapGanNhat)
            : null;

        const hasEmptyPrice =
          item.DonGiaNhap === '' ||
          item.DonGiaNhap === null ||
          item.DonGiaNhap === undefined;
        const wasAutoQuote =
          item.priceSource === 'quote' &&
          item.quotedPrice &&
          isSamePrice(item.DonGiaNhap, item.quotedPrice);
        const wasAutoLastImport =
          item.priceSource === 'last_import' &&
          item.lastImportPrice &&
          isSamePrice(item.DonGiaNhap, item.lastImportPrice);
        const wasUnset = item.priceSource === 'none' && hasEmptyPrice;

        let nextPrice = item.DonGiaNhap;
        let nextSource = item.priceSource;

        if (hasEmptyPrice || wasAutoQuote || wasAutoLastImport || wasUnset) {
          if (freshQuotedPrice) {
            nextPrice = freshQuotedPrice;
            nextSource = 'quote';
          } else if (freshLastImport) {
            nextPrice = freshLastImport;
            nextSource = 'last_import';
          } else if (wasAutoQuote || wasAutoLastImport) {
            nextPrice = '';
            nextSource = 'none';
          }
        }

        return {
          ...item,
          DonGiaNhap: nextPrice,
          priceSource: nextSource,
          quotedPrice: freshQuotedPrice,
          lastImportPrice: freshLastImport,
          variant: freshVariant,
        };
      });
    },
    []
  );

  // ── Helper tạo dòng PO mặc định từ 1 biến thể SKU ──
  const buildDraftItem = useCallback(
    (variant, supplierId = null, threshold = 5) => {
      const suggestedQty = Math.max(
        10,
        (variant.TonToiThieu || threshold) * 2 - (variant.TonKho || 0)
      );
      const quoteInfo = getSupplierQuoteInfo(variant, supplierId);
      const lastImportPrice =
        Number(variant.GiaNhapGanNhat) > 0 ? Number(variant.GiaNhapGanNhat) : 0;

      let suggestedPrice = '';
      let priceSource = 'none';

      if (quoteInfo && quoteInfo.GiaBaoGia > 0) {
        suggestedPrice = quoteInfo.GiaBaoGia;
        priceSource = 'quote';
      } else if (lastImportPrice > 0) {
        suggestedPrice = lastImportPrice;
        priceSource = 'last_import';
      }

      return {
        MaBienThe: Number(variant.MaBienThe),
        SoLuongDat: suggestedQty,
        DonGiaNhap: suggestedPrice,
        priceSource,
        quotedPrice: quoteInfo ? quoteInfo.GiaBaoGia : null,
        lastImportPrice: lastImportPrice > 0 ? lastImportPrice : null,
        variant,
      };
    },
    []
  );

  const fetchOptions = useCallback(async () => {
    setLoadingOptions(true);
    try {
      const currentSupplierId = formSupplierIdRef.current;
      const skusRequest = currentSupplierId
        ? api.get('/admin/purchase-orders/skus', {
            params: {
              maNhaCungCap: currentSupplierId,
              onlySupplier: false,
            },
          })
        : api.get('/admin/purchase-orders/skus');

      const [suppliersRes, skusRes] = await Promise.all([
        api.get('/suppliers/active'),
        skusRequest,
      ]);

      const loadedSuppliers = Array.isArray(suppliersRes.data?.data)
        ? suppliersRes.data.data
        : [];
      const loadedVariants = Array.isArray(skusRes.data?.data)
        ? skusRes.data.data
        : [];
      const threshold =
        skusRes.data?.threshold !== undefined
          ? Number(skusRes.data.threshold)
          : 5;

      setSuppliers(loadedSuppliers);
      setVariants(loadedVariants);
      setLowStockThreshold(threshold);

      const presetContextKey = `${location.key || 'default'}|${location.search}`;
      // Áp dụng preset từ URL query (?supplierId=...&skuId=... hoặc ?manufacturerId=...) hoặc router state
      if (presetAppliedKeyRef.current !== presetContextKey) {
        presetAppliedKeyRef.current = presetContextKey;
        const searchParams = new URLSearchParams(location.search);
        const rawSupplierParam =
          searchParams.get('supplierId') ?? searchParams.get('maNhaCungCap');
        const rawManufacturerParam =
          searchParams.get('manufacturerId') ?? searchParams.get('maNhaSanXuat');
        const rawSkuParam =
          searchParams.get('skuId') ?? searchParams.get('maBienThe');
        const parsedSupplierId = Number(rawSupplierParam);
        const parsedManufacturerId = Number(rawManufacturerParam);
        const parsedSkuId = Number(rawSkuParam);
        const querySupplierId =
          Number.isInteger(parsedSupplierId) && parsedSupplierId > 0
            ? parsedSupplierId
            : null;
        const queryManufacturerId =
          Number.isInteger(parsedManufacturerId) && parsedManufacturerId > 0
            ? parsedManufacturerId
            : null;
        const querySkuId =
          Number.isInteger(parsedSkuId) && parsedSkuId > 0 ? parsedSkuId : null;
        const navState = location.state || {};

        if (queryManufacturerId && !querySkuId) {
          const mfgVariant = loadedVariants.find(
            (v) => Number(v.MaNhaSanXuat) === queryManufacturerId && v.TenNhaSanXuat
          );
          let mfgName = mfgVariant?.TenNhaSanXuat || '';
          if (!mfgName) {
            for (const s of loadedSuppliers) {
              const foundBrand = (s.NhaSanXuatPhanPhoi || []).find(
                (b) => Number(b.MaNhaSanXuat) === queryManufacturerId
              );
              if (foundBrand?.TenNhaSanXuat) {
                mfgName = foundBrand.TenNhaSanXuat;
                break;
              }
            }
          }

          const matchedSupplier = querySupplierId
            ? loadedSuppliers.find(
                (s) => Number(s.MaNhaCungCap) === querySupplierId
              ) || null
            : loadedSuppliers.find((s) =>
                doesSupplierDistributeManufacturer(s, queryManufacturerId)
              ) || null;

          if (querySupplierId && !matchedSupplier) {
            toast.error(
              `Không tìm thấy Nhà cung cấp #${querySupplierId} đang hợp tác`
            );
          } else if (!querySupplierId && !matchedSupplier) {
            toast.error(
              `Hiện chưa có Nhà cung cấp nào đang hợp tác phân phối hãng ${
                mfgName || `#${queryManufacturerId}`
              }`
            );
          }

          const resolvedSupplierId = matchedSupplier
            ? String(matchedSupplier.MaNhaCungCap)
            : '';

          const matchingLowStock = resolvedSupplierId
            ? loadedVariants.filter(
                (v) =>
                  v.CanhBaoTonThap &&
                  Number(v.MaNhaSanXuat) === queryManufacturerId &&
                  isVariantSuppliedBy(v, resolvedSupplierId)
              )
            : [];

          setFormSupplierId(resolvedSupplierId);
          setFilterManufacturerId(String(queryManufacturerId));
          setOnlySupplierVariants(true);
          setOnlyLowStock(true);
          setFormNote(
            mfgName
              ? `Đặt nhập bổ sung các biến thể sắp hết hàng hãng ${mfgName}`
              : 'Đặt nhập bổ sung các biến thể dưới mức tồn tối thiểu'
          );
          setFormItems(
            matchingLowStock.map((v) =>
              buildDraftItem(v, resolvedSupplierId, threshold)
            )
          );
        } else if (querySupplierId || querySkuId) {
          const matchedSupplier = querySupplierId
            ? loadedSuppliers.find(
                (s) => Number(s.MaNhaCungCap) === querySupplierId
              ) || null
            : null;
          const matchedVariant = querySkuId
            ? loadedVariants.find((v) => Number(v.MaBienThe) === querySkuId) ||
              null
            : null;

          if (querySupplierId && !matchedSupplier) {
            toast.error(
              `Không tìm thấy Nhà cung cấp #${querySupplierId} đang hợp tác`
            );
          }
          if (querySkuId && !matchedVariant) {
            toast.error(
              `Không tìm thấy biến thể SKU #${querySkuId} trong hệ thống`
            );
          }

          let resolvedSupplierId = matchedSupplier
            ? String(matchedSupplier.MaNhaCungCap)
            : '';

          if (!resolvedSupplierId && !querySupplierId && matchedVariant) {
            const matchingSuppliers = loadedSuppliers.filter((s) =>
              isVariantSuppliedBy(matchedVariant, s.MaNhaCungCap)
            );
            if (matchingSuppliers.length === 1) {
              resolvedSupplierId = String(matchingSuppliers[0].MaNhaCungCap);
            }
          }

          setFormSupplierId(resolvedSupplierId);
          setFilterManufacturerId(
            queryManufacturerId ? String(queryManufacturerId) : ''
          );
          setOnlyLowStock(false);

          const proposalSkuIds = Array.isArray(navState.proposalSkuIds)
            ? navState.proposalSkuIds
                .map(Number)
                .filter((id) => Number.isInteger(id) && id > 0)
            : [];
          const targetSkuIds =
            proposalSkuIds.length > 0
              ? proposalSkuIds
              : querySkuId
                ? [querySkuId]
                : [];
          const matchedVariantsList = targetSkuIds
            .map((id) => loadedVariants.find((v) => Number(v.MaBienThe) === id))
            .filter(Boolean);

          if (matchedVariantsList.length > 0) {
            const fallbackQuote = Number(navState.proposalQuotePrice);
            const draftItems = matchedVariantsList.map((variant) => {
              const draftItem = buildDraftItem(
                variant,
                resolvedSupplierId,
                threshold
              );
              if (
                (!draftItem.quotedPrice || Number(draftItem.DonGiaNhap) <= 0) &&
                Number.isFinite(fallbackQuote) &&
                fallbackQuote > 0
              ) {
                draftItem.DonGiaNhap = fallbackQuote;
                draftItem.quotedPrice = fallbackQuote;
                draftItem.priceSource = 'quote';
              }
              return draftItem;
            });

            setFormItems(draftItems);
            const skuSummary = matchedVariantsList
              .map((v) => v.MaSKU)
              .filter(Boolean)
              .join(', ');
            setFormNote(
              navState.proposalCode
                ? `Đặt nhập hàng theo đề xuất ${navState.proposalCode} (${skuSummary})`
                : `Đặt nhập hàng cho ${skuSummary}`
            );
            setOnlySupplierVariants(
              resolvedSupplierId
                ? matchedVariantsList.every((v) =>
                    isVariantSuppliedBy(v, resolvedSupplierId)
                  )
                : true
            );
          } else {
            setFormItems([]);
            setOnlySupplierVariants(true);
          }
        } else if (navState.presetVariant) {
          const matchedVariant =
            loadedVariants.find(
              (v) =>
                Number(v.MaBienThe) === Number(navState.presetVariant.MaBienThe)
            ) || navState.presetVariant;

          const matchingSuppliers = loadedSuppliers.filter((s) =>
            isVariantSuppliedBy(matchedVariant, s.MaNhaCungCap)
          );
          const autoSupplierId =
            matchingSuppliers.length === 1
              ? String(matchingSuppliers[0].MaNhaCungCap)
              : '';

          setFormSupplierId(autoSupplierId);
          setFilterManufacturerId('');
          setOnlyLowStock(false);
          setFormNote(`Đặt nhập bổ sung tồn kho cho SKU ${matchedVariant.MaSKU}`);
          setFormItems([buildDraftItem(matchedVariant, autoSupplierId, threshold)]);
          setOnlySupplierVariants(true);
        } else if (navState.presetSupplierLowStockId) {
          const presetSupplierIdNum = Number(navState.presetSupplierLowStockId);
          const matchedSupplier = loadedSuppliers.find(
            (s) => Number(s.MaNhaCungCap) === presetSupplierIdNum
          );
          const resolvedSupplierId = matchedSupplier
            ? String(matchedSupplier.MaNhaCungCap)
            : '';
          const matchingLowStock = resolvedSupplierId
            ? loadedVariants.filter(
                (v) =>
                  v.CanhBaoTonThap &&
                  isVariantSuppliedBy(v, resolvedSupplierId)
              )
            : [];

          setFormSupplierId(resolvedSupplierId);
          setFilterManufacturerId('');
          setOnlyLowStock(true);
          setFormNote('Đặt nhập bổ sung các biến thể dưới mức tồn tối thiểu');
          setFormItems(
            matchingLowStock.map((v) =>
              buildDraftItem(v, resolvedSupplierId, threshold)
            )
          );
          setOnlySupplierVariants(true);
        } else {
          setFilterManufacturerId('');
          setOnlyLowStock(false);
          if (loadedSuppliers.length === 1) {
            const onlySupplierId = String(loadedSuppliers[0].MaNhaCungCap);
            setFormSupplierId(onlySupplierId);
          }
        }
      } else {
        setFormItems((prev) =>
          syncDraftItemsWithVariants(prev, loadedVariants, currentSupplierId)
        );
      }
    } catch (err) {
      toast.error(
        err.response?.data?.message ||
          'Không thể tải danh sách nhà cung cấp và biến thể sản phẩm'
      );
    } finally {
      setLoadingOptions(false);
    }
  }, [
    location.key,
    location.search,
    location.state,
    buildDraftItem,
    syncDraftItemsWithVariants,
  ]);

  useEffect(() => {
    fetchOptions();
  }, [fetchOptions]);

  // ── NCC đang được chọn ──
  const selectedSupplierId = formSupplierId;

  const selectedSupplierObj = useMemo(
    () =>
      suppliers.find(
        (s) => String(s.MaNhaCungCap) === String(selectedSupplierId)
      ) || null,
    [suppliers, selectedSupplierId]
  );

  const pendingSupplierObj = useMemo(
    () =>
      pendingSupplierId !== null
        ? suppliers.find(
            (s) => String(s.MaNhaCungCap) === String(pendingSupplierId)
          ) || null
        : null,
    [suppliers, pendingSupplierId]
  );

  // ── Khóa cuộn nền & đóng modal xác nhận đổi NCC khi nhấn Escape ──
  useEffect(() => {
    if (pendingSupplierId === null) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setPendingSupplierId(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [pendingSupplierId]);

  const applySupplierChange = useCallback(
    async (nextSupplierId, { clearCart = false } = {}) => {
      const targetSupplier =
        suppliers.find(
          (s) => String(s.MaNhaCungCap) === String(nextSupplierId)
        ) || null;

      setFormSupplierId(nextSupplierId);
      setOnlySupplierVariants(true);
      setFilterManufacturerId('');
      if (clearCart) {
        setFormItems([]);
      }

      if (!nextSupplierId) {
        setVariantSearch('');
        setOnlyLowStock(false);
        if (clearCart) {
          toast.success('Đã bỏ chọn Nhà cung cấp và làm mới giỏ PO');
        }
        return;
      }

      setLoadingVariants(true);
      try {
        const skusRes = await api.get('/admin/purchase-orders/skus', {
          params: {
            maNhaCungCap: nextSupplierId,
            onlySupplier: false,
          },
        });
        const loadedVariants = Array.isArray(skusRes.data?.data)
          ? skusRes.data.data
          : [];
        const threshold =
          skusRes.data?.threshold !== undefined
            ? Number(skusRes.data.threshold)
            : lowStockThreshold;
        setVariants(loadedVariants);
        setLowStockThreshold(threshold);
        if (!clearCart) {
          setFormItems((prev) =>
            syncDraftItemsWithVariants(prev, loadedVariants, nextSupplierId)
          );
        }

        if (clearCart && targetSupplier) {
          toast.success(
            `Đã chuyển sang ${targetSupplier.TenNhaCungCap} và làm mới danh sách biến thể`
          );
        }
      } catch (err) {
        toast.error(
          err.response?.data?.message ||
            'Không thể làm mới danh sách biến thể theo Nhà cung cấp'
        );
      } finally {
        setLoadingVariants(false);
      }
    },
    [suppliers, lowStockThreshold, syncDraftItemsWithVariants]
  );

  const handleSupplierSelectChange = (nextSupplierId) => {
    if (String(nextSupplierId) === String(formSupplierId)) return;

    if (formItems.length > 0) {
      setPendingSupplierId(nextSupplierId);
      return;
    }

    applySupplierChange(nextSupplierId);
  };

  const handleConfirmSupplierSwitch = async () => {
    if (pendingSupplierId === null) return;
    const targetId = pendingSupplierId;
    setPendingSupplierId(null);
    await applySupplierChange(targetId, { clearCart: true });
  };

  const filterManufacturerName = useMemo(() => {
    if (!filterManufacturerId) return '';
    const targetId = Number(filterManufacturerId);
    const fromVariant = variants.find(
      (v) => Number(v.MaNhaSanXuat) === targetId && v.TenNhaSanXuat
    );
    if (fromVariant) return fromVariant.TenNhaSanXuat;
    for (const s of suppliers) {
      const found = (s.NhaSanXuatPhanPhoi || []).find(
        (b) => Number(b.MaNhaSanXuat) === targetId
      );
      if (found?.TenNhaSanXuat) return found.TenNhaSanXuat;
    }
    return `Hãng #${targetId}`;
  }, [filterManufacturerId, variants, suppliers]);

  // ── Danh sách biến thể SKU ở cột trái (bao gồm cả sản phẩm Ngừng bán & Tồn kho = 0) ──
  const candidateVariants = useMemo(() => {
    if (!selectedSupplierId) return [];

    const supplierIdNum = Number(selectedSupplierId);
    const manufacturerIdNum = filterManufacturerId
      ? Number(filterManufacturerId)
      : null;
    const q = variantSearch.trim().toLowerCase();
    const selectedIds = new Set(formItems.map((i) => Number(i.MaBienThe)));

    return variants
      .filter((sku) => {
        if (onlySupplierVariants) {
          const skuSupplierIds = Array.isArray(sku.supplierIds)
            ? sku.supplierIds.map(Number)
            : [];
          if (!skuSupplierIds.includes(supplierIdNum)) {
            return false;
          }
        }
        if (
          manufacturerIdNum &&
          Number(sku.MaNhaSanXuat) !== manufacturerIdNum
        ) {
          return false;
        }
        if (onlyLowStock && !sku.CanhBaoTonThap) return false;
        if (q) {
          const match =
            (sku.TenSanPham || '').toLowerCase().includes(q) ||
            (sku.MaSKU || '').toLowerCase().includes(q) ||
            (sku.MauSac || '').toLowerCase().includes(q) ||
            (sku.DungLuong || '').toLowerCase().includes(q) ||
            (sku.TenNhaSanXuat || '').toLowerCase().includes(q);
          if (!match) return false;
        }
        return true;
      })
      .map((v) => {
        const activeQuote = getSupplierQuoteInfo(v, selectedSupplierId);
        const isStopped =
          v.TrangThai === 'NgungBan' || v.TrangThaiSanPham === 'NgungBan';
        return {
          ...v,
          isStopped,
          isSelected: selectedIds.has(Number(v.MaBienThe)),
          activeQuote,
          activeGiaBaoGia: activeQuote ? activeQuote.GiaBaoGia : null,
        };
      });
  }, [
    variants,
    onlySupplierVariants,
    selectedSupplierId,
    filterManufacturerId,
    onlyLowStock,
    variantSearch,
    formItems,
  ]);

  const handleToggleVariantInDraft = (variant) => {
    const targetId = Number(variant.MaBienThe);
    const exists = formItems.some((item) => Number(item.MaBienThe) === targetId);

    let resolvedSupplierId = formSupplierId;
    if (!exists && !resolvedSupplierId) {
      const matchingSuppliers = suppliers.filter((s) =>
        isVariantSuppliedBy(variant, s.MaNhaCungCap)
      );
      if (matchingSuppliers.length === 1) {
        resolvedSupplierId = String(matchingSuppliers[0].MaNhaCungCap);
        setFormSupplierId(resolvedSupplierId);
      }
    }

    setFormItems((prev) => {
      if (prev.some((item) => Number(item.MaBienThe) === targetId)) {
        return prev.filter((item) => Number(item.MaBienThe) !== targetId);
      }
      return [
        ...prev,
        buildDraftItem(variant, resolvedSupplierId, lowStockThreshold),
      ];
    });
  };

  const handleAddAllLowStockOfSelectedSupplier = () => {
    if (!selectedSupplierId) {
      toast.error('Vui lòng chọn Nhà cung cấp trước');
      return;
    }
    const candidates = variants.filter(
      (v) =>
        v.CanhBaoTonThap &&
        isVariantSuppliedBy(v, selectedSupplierId) &&
        (!filterManufacturerId ||
          Number(v.MaNhaSanXuat) === Number(filterManufacturerId))
    );
    if (candidates.length === 0) {
      toast('Nhà cung cấp này hiện không có biến thể nào dưới mức tồn tối thiểu', {
        icon: 'ℹ️',
      });
      return;
    }
    setFormItems((prev) => {
      const existingIds = new Set(prev.map((i) => Number(i.MaBienThe)));
      const newItems = candidates
        .filter((v) => !existingIds.has(Number(v.MaBienThe)))
        .map((v) => buildDraftItem(v, selectedSupplierId, lowStockThreshold));
      if (newItems.length === 0) {
        toast('Tất cả biến thể sắp hết của NCC này đã có trong đơn', {
          icon: 'ℹ️',
        });
        return prev;
      }
      toast.success(
        `Đã thêm ${newItems.length} biến thể sắp hết hàng vào đơn PO`
      );
      return [...prev, ...newItems];
    });
  };

  const handleUpdateDraftItem = (targetId, field, value) => {
    setFormItems((prev) =>
      prev.map((item) =>
        Number(item.MaBienThe) === Number(targetId)
          ? { ...item, [field]: value }
          : item
      )
    );
  };

  const handleRemoveDraftItem = (targetId) => {
    setFormItems((prev) =>
      prev.filter((item) => Number(item.MaBienThe) !== Number(targetId))
    );
  };

  const draftTotals = useMemo(() => {
    const totalQty = formItems.reduce(
      (sum, i) => sum + (Number(i.SoLuongDat) || 0),
      0
    );
    const totalAmount = formItems.reduce(
      (sum, i) =>
        sum + (Number(i.SoLuongDat) || 0) * (Number(i.DonGiaNhap) || 0),
      0
    );
    return { totalQty, totalAmount };
  }, [formItems]);

  const handleSubmitPO = async (e) => {
    e.preventDefault();

    if (!formSupplierId) {
      toast.error('Vui lòng chọn Nhà cung cấp');
      return;
    }
    if (formItems.length === 0) {
      toast.error('Vui lòng chọn ít nhất 1 biến thể SKU cần đặt hàng');
      return;
    }

    for (const item of formItems) {
      const qty = Number(item.SoLuongDat);
      const price = Number(item.DonGiaNhap);
      if (!Number.isInteger(qty) || qty <= 0) {
        toast.error(
          `SKU ${item.variant?.MaSKU || item.MaBienThe}: Số lượng đặt phải là số nguyên > 0`
        );
        return;
      }
      if (!Number.isFinite(price) || price <= 0) {
        toast.error(
          `SKU ${item.variant?.MaSKU || item.MaBienThe}: Đơn giá nhập theo báo giá phải > 0`
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      const payload = {
        MaNhaCungCap: Number(formSupplierId),
        GhiChuAdmin: formNote.trim() || undefined,
        items: formItems.map((item) => ({
          MaBienThe: Number(item.MaBienThe),
          SoLuongDat: Number(item.SoLuongDat),
          DonGiaNhap: Number(item.DonGiaNhap),
        })),
      };

      const res = await api.post('/admin/purchase-orders', payload);
      toast.success(res.data?.message || 'Tạo đơn đặt hàng NCC thành công!');
      navigate('/admin/purchase-orders');
    } catch (err) {
      toast.error(
        err.response?.data?.message ||
          'Không thể tạo đơn đặt hàng nhà cung cấp'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto w-full space-y-6">
      {/* ── Top Back Navigation & Page Header ── */}
      <div className="space-y-3">
        <button
          type="button"
          onClick={() => navigate('/admin/purchase-orders')}
          disabled={submitting}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-brand-700 transition-colors cursor-pointer disabled:opacity-50"
        >
          <span>← Quay lại danh sách đơn đặt hàng</span>
        </button>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-brand-700 text-white flex items-center justify-center shrink-0">
              <ClipboardList className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-ink tracking-tight">
                Tạo đơn đặt hàng nhà cung cấp
              </h2>
              <p className="text-xs sm:text-sm text-ink-muted mt-0.5">
                Chọn đối tác cung cấp, thêm các biến thể SKU cần nhập, nhập số lượng và đơn giá theo báo giá để gửi sang cổng Nhà cung cấp.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={fetchOptions}
            disabled={loadingOptions || submitting}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-line bg-surface-card text-ink-secondary text-xs font-semibold hover:bg-surface-subtle hover:border-line-strong transition-colors cursor-pointer disabled:opacity-60 self-start sm:self-auto"
          >
            <RefreshCw
              aria-hidden="true"
              className={`w-3.5 h-3.5 ${loadingOptions ? 'animate-spin text-brand-600' : ''}`}
            />
            <span>Làm mới dữ liệu</span>
          </button>
        </div>
      </div>

      {/* ── Main Form ── */}
      <form onSubmit={handleSubmitPO} className="space-y-6">
        {/* KHỐI TRÊN: 1. CHỌN NHÀ CUNG CẤP & THÔNG TIN ĐỐI TÁC */}
        <section className="bg-surface-card rounded-2xl border border-line p-5 sm:p-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-5 space-y-2">
              <label
                htmlFor="po-supplier-select"
                className="flex items-center gap-2 text-xs font-bold text-ink"
              >
                <span className="w-5 h-5 rounded-full bg-brand-700 text-white inline-flex items-center justify-center text-[11px] font-bold">
                  1
                </span>
                <span>
                  Chọn Nhà cung cấp <span className="text-status-danger">*</span>
                </span>
              </label>
              <select
                id="po-supplier-select"
                value={formSupplierId}
                onChange={(e) => handleSupplierSelectChange(e.target.value)}
                required
                disabled={loadingOptions || submitting}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-line bg-surface-card text-ink font-medium focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 outline-none transition-colors disabled:bg-surface-subtle"
              >
                <option value="">-- Chọn Nhà cung cấp --</option>
                {suppliers.map((s) => (
                  <option key={s.MaNhaCungCap} value={s.MaNhaCungCap}>
                    {s.TenNhaCungCap}
                  </option>
                ))}
              </select>
              <p className="text-xs text-ink-muted">
                Đơn đặt hàng sẽ được gửi trực tiếp tới cổng Nhà cung cấp của đối tác được chọn.
              </p>
            </div>

            {/* Thông tin đối tác (flat tonal surface — no card-in-card border) */}
            <div className="lg:col-span-7">
              <p className="text-xs font-semibold text-ink-muted mb-2">
                Thông tin đối tác
              </p>
              {selectedSupplierObj ? (
                <div className="p-4 rounded-xl bg-brand-50/70 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <p className="font-display font-bold text-ink text-base flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                        <span>{selectedSupplierObj.TenNhaCungCap}</span>
                      </p>
                      <p className="text-xs text-ink-secondary inline-flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-brand-600 shrink-0" aria-hidden="true" />
                        <span>
                          Mã số thuế:{' '}
                          <strong className="font-mono text-ink">
                            {selectedSupplierObj.MaSoThue || 'Chưa cập nhật'}
                          </strong>
                        </span>
                      </p>
                    </div>

                    <div className="shrink-0">
                      {selectedSupplierObj.SoTaiKhoanNCC > 0 ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-status-success-bg text-status-success-text border border-status-success-border">
                          <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                          Gửi thông báo tới {selectedSupplierObj.SoTaiKhoanNCC} TK NCC
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-status-warning-bg text-status-warning-text border border-status-warning-border">
                          <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          Chưa có TK riêng (vẫn tạo thông báo NCC)
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-1.5 pt-2.5 border-t border-brand-200/70 text-xs text-ink-secondary">
                    <span className="inline-flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-brand-600 shrink-0" aria-hidden="true" />
                      <span>
                        SĐT:{' '}
                        <strong className="text-ink tabular-nums">
                          {selectedSupplierObj.SoDienThoai || 'Chưa cập nhật'}
                        </strong>
                      </span>
                    </span>

                    {selectedSupplierObj.Email && (
                      <span className="inline-flex items-center gap-1.5 truncate">
                        <Mail className="w-3.5 h-3.5 text-brand-600 shrink-0" aria-hidden="true" />
                        <span className="truncate">
                          Email:{' '}
                          <strong className="text-ink">
                            {selectedSupplierObj.Email}
                          </strong>
                        </span>
                      </span>
                    )}

                    <span className="inline-flex items-start gap-1.5 sm:col-span-2">
                      <MapPin className="w-3.5 h-3.5 text-brand-600 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        Địa chỉ:{' '}
                        <strong className="text-ink">
                          {selectedSupplierObj.DiaChi || 'Chưa cập nhật'}
                        </strong>
                      </span>
                    </span>

                    {selectedSupplierObj.NguoiLienHe && (
                      <span className="inline-flex items-center gap-1.5 sm:col-span-2">
                        <User className="w-3.5 h-3.5 text-brand-600 shrink-0" aria-hidden="true" />
                        <span>
                          Người liên hệ:{' '}
                          <strong className="text-ink">
                            {selectedSupplierObj.NguoiLienHe}
                          </strong>
                        </span>
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-surface-subtle/75 text-xs sm:text-sm text-ink-muted leading-relaxed">
                  Chọn Nhà cung cấp ở bên trái để xem thông tin đối tác (Tên công ty, Mã số thuế, Số điện thoại, Địa chỉ) và lọc nhanh các biến thể SKU thuộc nhà cung cấp đó.
                </div>
              )}
            </div>
          </div>
        </section>

        {/* BỐ CỤC 2 CỘT: TRÁI (2. CHỌN SKU) — PHẢI (3. CHI TIẾT ĐƠN ĐẶT HÀNG) */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* CỘT TRÁI: 2. CHỌN BIẾN THỂ SKU */}
          <section className="xl:col-span-5 bg-surface-card border border-line rounded-2xl overflow-hidden flex flex-col">
            <div className="p-4 sm:p-5 bg-surface-subtle/60 border-b border-line space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-brand-700 text-white inline-flex items-center justify-center text-[11px] font-bold">
                    2
                  </span>
                  <span className="font-display text-sm font-bold text-ink">
                    Chọn biến thể SKU
                  </span>
                  {selectedSupplierId && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-surface-card border border-line text-ink-secondary tabular-nums">
                      {candidateVariants.length} SKU
                    </span>
                  )}
                </div>

                {selectedSupplierId && (
                  <button
                    type="button"
                    onClick={handleAddAllLowStockOfSelectedSupplier}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-status-danger-text bg-status-danger-bg hover:bg-status-danger-border/35 px-3 py-1.5 rounded-xl border border-status-danger-border transition-colors cursor-pointer"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                    Thêm SKU sắp hết
                  </button>
                )}
              </div>

              {selectedSupplierId && (
                <>
                  <div className="relative">
                    <Search className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                    <input
                      type="text"
                      value={variantSearch}
                      onChange={(e) => setVariantSearch(e.target.value)}
                      placeholder="Tìm sản phẩm, SKU, màu sắc, dung lượng..."
                      className="w-full pl-10 pr-4 py-2 text-sm rounded-xl border border-line bg-surface-card text-ink placeholder-ink-subtle focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 outline-none transition-colors"
                    />
                  </div>

                  <div className="flex items-center gap-4 flex-wrap text-xs">
                    <label className="inline-flex items-center gap-2 text-ink-secondary cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={onlySupplierVariants}
                        onChange={(e) => setOnlySupplierVariants(e.target.checked)}
                        className="rounded border-line-strong text-brand-700 focus:ring-brand-600"
                      />
                      Chỉ SKU của NCC này
                    </label>
                    <label className="inline-flex items-center gap-2 text-status-danger-text font-medium cursor-pointer select-none tabular-nums">
                      <input
                        type="checkbox"
                        checked={onlyLowStock}
                        onChange={(e) => setOnlyLowStock(e.target.checked)}
                        className="rounded border-status-danger-border text-status-danger focus:ring-status-danger"
                      />
                      Chỉ SKU sắp hết (≤ {lowStockThreshold})
                    </label>
                    {filterManufacturerId && (
                      <label className="inline-flex items-center gap-2 text-brand-700 font-medium cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={Boolean(filterManufacturerId)}
                          onChange={(e) => {
                            if (!e.target.checked) setFilterManufacturerId('');
                          }}
                          className="rounded border-brand-200 text-brand-700 focus:ring-brand-600"
                        />
                        Chỉ hãng {filterManufacturerName}
                      </label>
                    )}
                  </div>
                </>
              )}
            </div>

            <div className="xl:max-h-[680px] xl:overflow-y-auto custom-scrollbar">
              {!selectedSupplierId ? (
                <div className="py-12 px-6 text-center">
                  <div className="w-11 h-11 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center mx-auto mb-3">
                    <Building2 className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <p className="text-sm font-medium text-ink-secondary leading-relaxed">
                    Vui lòng chọn Nhà cung cấp ở Bước 1 để hiển thị danh sách sản phẩm phân phối
                  </p>
                </div>
              ) : loadingOptions || loadingVariants ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-ink-muted text-sm">
                  <Loader2 className="w-5 h-5 animate-spin text-brand-600" aria-hidden="true" />
                  Đang tải danh sách biến thể SKU...
                </div>
              ) : candidateVariants.length === 0 ? (
                <div className="py-12 px-4 text-center text-sm text-ink-muted">
                  <Package className="w-8 h-8 mx-auto mb-2 text-ink-subtle opacity-50" aria-hidden="true" />
                  <p className="font-semibold text-ink-secondary">
                    Không tìm thấy biến thể phù hợp
                  </p>
                  <p className="text-xs text-ink-muted mt-1">
                    Thử bỏ chọn bộ lọc &quot;Chỉ SKU của NCC này&quot; hoặc đổi từ khóa tìm kiếm.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-line-subtle">
                  {candidateVariants.map((v) => (
                    <button
                      key={v.MaBienThe}
                      type="button"
                      onClick={() => handleToggleVariantInDraft(v)}
                      className={`w-full text-left px-4 py-3.5 transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                        v.isSelected
                          ? 'bg-brand-50/75'
                          : 'bg-surface-card hover:bg-surface-subtle/60'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-11 h-11 rounded-lg bg-surface-subtle overflow-hidden shrink-0 flex items-center justify-center">
                          {v.Anh ? (
                            <img
                              src={formatImageUrl(v.Anh)}
                              alt={v.TenSanPham}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Package className="w-4 h-4 text-ink-subtle" aria-hidden="true" />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="text-sm font-bold text-ink truncate">
                              {v.TenSanPham}
                            </p>
                            {v.isStopped && (
                              <span className="px-1.5 py-0.5 rounded bg-surface-subtle text-ink-muted text-[11px] font-bold shrink-0">
                                Ngừng bán
                              </span>
                            )}
                            {v.CanhBaoTonThap && (
                              <span className="px-1.5 py-0.5 rounded bg-status-danger-bg text-status-danger-text text-[11px] font-bold shrink-0 tabular-nums">
                                Tồn: {v.TonKho}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-ink-muted truncate mt-0.5 flex items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 font-mono text-ink-secondary bg-surface-subtle px-1.5 py-0.5 rounded text-[11px]">
                              <Barcode className="w-3 h-3" aria-hidden="true" />
                              {v.MaSKU}
                            </span>
                            {(v.MauSac || v.DungLuong) && (
                              <span className="truncate">
                                {[v.MauSac, v.DungLuong].filter(Boolean).join(' / ')}
                              </span>
                            )}
                          </p>
                          <div className="flex items-center gap-2 text-[11px] text-ink-muted mt-1 flex-wrap tabular-nums">
                            <span>{v.TenNhaSanXuat}</span>
                            {!v.CanhBaoTonThap && <span>· Tồn: {v.TonKho}</span>}
                            {v.GiaNhapGanNhat > 0 && (
                              <span>· Nhập gần nhất: {formatVND(v.GiaNhapGanNhat)}</span>
                            )}
                          </div>
                          <div className="mt-1.5 flex items-center gap-1.5 flex-wrap tabular-nums">
                            {v.activeGiaBaoGia > 0 ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-status-success-bg text-status-success-text border border-status-success-border text-[11px] font-semibold">
                                <Tag className="w-3 h-3 shrink-0" aria-hidden="true" />
                                Báo giá NCC: {formatVND(v.activeGiaBaoGia)}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-status-warning-bg text-status-warning-text border border-status-warning-border text-[11px] font-medium">
                                <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                                NCC chưa niêm yết giá sỉ
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <span
                        className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                          v.isSelected
                            ? 'bg-brand-700 text-white'
                            : 'bg-surface-subtle text-ink-secondary'
                        }`}
                      >
                        {v.isSelected ? 'Đã chọn' : '+ Chọn'}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* CỘT PHẢI: 3. CHI TIẾT ĐƠN ĐẶT HÀNG */}
          <section className="xl:col-span-7 xl:sticky xl:top-20 bg-surface-card border border-line rounded-2xl overflow-hidden flex flex-col">
            <div className="px-5 py-4 bg-surface-subtle/60 border-b border-line flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-brand-700 text-white inline-flex items-center justify-center text-[11px] font-bold">
                  3
                </span>
                <span className="font-display text-sm font-bold text-ink tabular-nums">
                  Chi tiết đơn đặt hàng ({formItems.length} biến thể)
                </span>
              </div>
              <span className="text-xs font-semibold text-brand-700 bg-brand-50 px-3 py-1 rounded-full border border-brand-200 tabular-nums self-start sm:self-auto">
                Tổng SL: {draftTotals.totalQty} · Tạm tính: {formatVND(draftTotals.totalAmount)}
              </span>
            </div>

            {formItems.length === 0 ? (
              <div className="min-h-[280px] flex flex-col items-center justify-center p-8 text-center">
                <div className="w-12 h-12 rounded-xl bg-surface-subtle flex items-center justify-center mb-3">
                  <Package className="w-6 h-6 text-ink-subtle" aria-hidden="true" />
                </div>
                <p className="font-display text-base font-bold text-ink">
                  Chưa có biến thể nào được chọn
                </p>
                <p className="text-xs text-ink-muted mt-1 max-w-sm">
                  Chọn các biến thể SKU ở danh sách bên trái để thêm vào đơn đặt hàng Nhà cung cấp.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto lg:overflow-x-visible">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-surface-subtle/70 border-b border-line text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    <tr>
                      <th className="py-3 px-4">Biến thể SKU</th>
                      <th className="py-3 px-3 w-28 text-right">SL đặt *</th>
                      <th className="py-3 px-3 w-48 text-right">Đơn giá nhập (VNĐ) *</th>
                      <th className="py-3 px-4 text-right">Thành tiền</th>
                      <th className="py-3 px-2 w-10" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-subtle">
                    {formItems.map((item) => {
                      const rowId = Number(item.MaBienThe);
                      const liveVariant =
                        variantByIdMap.get(rowId) || item.variant;
                      const lineTotal =
                        (Number(item.SoLuongDat) || 0) *
                        (Number(item.DonGiaNhap) || 0);
                      const liveQuote = getSupplierQuoteInfo(
                        liveVariant,
                        selectedSupplierId
                      );
                      const quotedPrice =
                        liveQuote?.GiaBaoGia ?? item.quotedPrice ?? null;
                      const lastImportPrice =
                        Number(liveVariant?.GiaNhapGanNhat) > 0
                          ? Number(liveVariant.GiaNhapGanNhat)
                          : item.lastImportPrice ?? null;
                      const currentPriceNum =
                        item.DonGiaNhap === '' || item.DonGiaNhap === null
                          ? null
                          : Number(item.DonGiaNhap);
                      const isUnquotedMissing =
                        !quotedPrice && !lastImportPrice;
                      const isQuoteMatched =
                        Boolean(quotedPrice) &&
                        currentPriceNum !== null &&
                        isSamePrice(currentPriceNum, quotedPrice);
                      const isLastImportMatched =
                        !quotedPrice &&
                        Boolean(lastImportPrice) &&
                        currentPriceNum !== null &&
                        isSamePrice(currentPriceNum, lastImportPrice);

                      const isStopped =
                        liveVariant?.TrangThai === 'NgungBan' ||
                        liveVariant?.TrangThaiSanPham === 'NgungBan';

                      return (
                        <tr
                          key={rowId}
                          className="hover:bg-surface-subtle/45 transition-colors"
                        >
                          <td className="py-3.5 px-4 align-top">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="font-semibold text-ink text-sm line-clamp-1">
                                {liveVariant?.TenSanPham}
                              </p>
                              {isStopped && (
                                <span className="px-1.5 py-0.5 rounded bg-surface-subtle text-ink-muted text-[11px] font-bold shrink-0">
                                  Ngừng bán
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-ink-muted mt-0.5">
                              <span className="font-mono text-ink-secondary">
                                {liveVariant?.MaSKU}
                              </span>
                              {liveVariant?.MauSac || liveVariant?.DungLuong
                                ? ` · ${[
                                    liveVariant?.MauSac,
                                    liveVariant?.DungLuong,
                                  ]
                                    .filter(Boolean)
                                    .join(' - ')}`
                                : ''}
                            </p>
                            <p className="text-[11px] text-ink-muted mt-0.5 tabular-nums">
                              Tồn hiện tại:{' '}
                              <strong className="text-ink-secondary">
                                {liveVariant?.TonKho ?? 0}
                              </strong>
                              {lastImportPrice > 0 &&
                                ` · Nhập gần nhất: ${formatVND(
                                  lastImportPrice
                                )}`}
                            </p>
                          </td>
                          <td className="py-3.5 px-3 align-top">
                            <input
                              type="number"
                              min={1}
                              step={1}
                              required
                              value={item.SoLuongDat}
                              onChange={(e) =>
                                handleUpdateDraftItem(
                                  rowId,
                                  'SoLuongDat',
                                  e.target.value
                                )
                              }
                              className="w-full px-2.5 py-2 rounded-lg border border-line text-sm text-right font-semibold text-ink tabular-nums focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 outline-none"
                            />
                          </td>
                          <td className="py-3.5 px-3 align-top">
                            <div className="space-y-1.5">
                              <input
                                type="number"
                                min={1}
                                step="any"
                                required
                                placeholder="Nhập giá theo báo giá..."
                                value={item.DonGiaNhap}
                                onChange={(e) =>
                                  handleUpdateDraftItem(
                                    rowId,
                                    'DonGiaNhap',
                                    e.target.value
                                  )
                                }
                                className={`w-full px-2.5 py-2 rounded-lg border text-sm text-right font-semibold text-ink tabular-nums outline-none transition-colors ${
                                  isUnquotedMissing && !item.DonGiaNhap
                                    ? 'border-status-warning-border bg-status-warning-bg/50 focus:border-status-warning focus:ring-2 focus:ring-status-warning/20'
                                    : 'border-line bg-surface-card focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15'
                                }`}
                              />

                              <div className="flex justify-end">
                                {quotedPrice ? (
                                  isQuoteMatched ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-status-success-bg text-status-success-text border border-status-success-border text-[11px] font-semibold">
                                      <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                                      Theo báo giá NCC
                                    </span>
                                  ) : (
                                    <div className="flex items-center justify-end gap-1.5 flex-wrap tabular-nums">
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-surface-subtle text-ink-secondary text-[11px] font-medium">
                                        Chỉnh tay (BG: {formatVND(quotedPrice)})
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdateDraftItem(
                                            rowId,
                                            'DonGiaNhap',
                                            quotedPrice
                                          )
                                        }
                                        className="text-[11px] font-semibold text-status-success-text hover:underline cursor-pointer"
                                      >
                                        Dùng báo giá
                                      </button>
                                    </div>
                                  )
                                ) : lastImportPrice > 0 ? (
                                  isLastImportMatched ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-brand-50 text-brand-700 border border-brand-200 text-[11px] font-semibold">
                                      <History className="w-3 h-3 shrink-0" aria-hidden="true" />
                                      Theo giá nhập gần nhất
                                    </span>
                                  ) : (
                                    <div className="flex items-center justify-end gap-1.5 flex-wrap tabular-nums">
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-surface-subtle text-ink-secondary text-[11px] font-medium">
                                        Chỉnh tay (Gần nhất: {formatVND(lastImportPrice)})
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdateDraftItem(
                                            rowId,
                                            'DonGiaNhap',
                                            lastImportPrice
                                          )
                                        }
                                        className="text-[11px] font-semibold text-brand-700 hover:underline cursor-pointer"
                                      >
                                        Khôi phục
                                      </button>
                                    </div>
                                  )
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-status-warning-bg text-status-warning-text border border-status-warning-border text-[11px] font-semibold">
                                    <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                                    NCC chưa niêm yết giá sỉ
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 align-top text-right font-bold text-sm text-ink whitespace-nowrap tabular-nums">
                            {formatVND(lineTotal)}
                          </td>
                          <td className="py-3.5 px-2 align-top text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveDraftItem(rowId)}
                              className="p-1.5 rounded-lg text-ink-subtle hover:text-status-danger hover:bg-status-danger-bg transition-colors cursor-pointer"
                              title="Xóa khỏi đơn"
                              aria-label="Xóa khỏi đơn"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Ghi chú Admin */}
            <div className="p-4 sm:p-5 border-t border-line-subtle bg-canvas/50 space-y-1.5">
              <label
                htmlFor="po-admin-note"
                className="block text-xs font-semibold text-ink-secondary"
              >
                Ghi chú gửi Nhà cung cấp (số báo giá, yêu cầu thời gian giao...)
              </label>
              <textarea
                id="po-admin-note"
                rows={3}
                value={formNote}
                onChange={(e) => setFormNote(e.target.value)}
                placeholder="Nhập số báo giá, yêu cầu thời gian giao hoặc lưu ý đóng gói..."
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-line bg-surface-card text-ink placeholder-ink-subtle focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 outline-none resize-y"
              />
            </div>

            {/* Footer Tổng kết & Nút Gửi đơn */}
            <div className="px-5 py-4 border-t border-line bg-surface-subtle/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-0.5 tabular-nums">
                <p className="text-xs text-ink-muted">
                  Tổng đơn đặt hàng:{' '}
                  <strong className="text-ink">{formItems.length} SKU</strong> (
                  <strong className="text-ink">{draftTotals.totalQty}</strong> sản phẩm)
                </p>
                <p className="font-display text-lg font-extrabold text-brand-700">
                  {formatVND(draftTotals.totalAmount)}
                </p>
              </div>

              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => navigate('/admin/purchase-orders')}
                  className="px-4 py-2.5 rounded-xl border border-line bg-surface-card text-ink-secondary text-sm font-semibold hover:bg-surface-subtle transition-colors cursor-pointer disabled:opacity-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={
                    submitting || !formSupplierId || formItems.length === 0
                  }
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-700 text-white text-sm font-semibold hover:bg-brand-800 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      Đang gửi đơn đặt hàng...
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" aria-hidden="true" />
                      Gửi đơn đặt hàng tới NCC
                    </>
                  )}
                </button>
              </div>
            </div>
          </section>
        </div>
      </form>

      {/* Modal xác nhận đổi Nhà cung cấp khi giỏ PO đang có sản phẩm */}
      {pendingSupplierId !== null &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 animate-backdrop-in"
            role="dialog"
            aria-modal="true"
            aria-labelledby="switch-supplier-modal-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) setPendingSupplierId(null);
            }}
          >
          <div className="bg-surface-card rounded-2xl shadow-modal max-w-md w-full overflow-hidden animate-modal-in">
            <div className="px-5 py-4 border-b border-line-subtle flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-status-warning-bg text-status-warning flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" aria-hidden="true" />
                </div>
                <h3
                  id="switch-supplier-modal-title"
                  className="font-display font-bold text-ink text-base"
                >
                  Xác nhận đổi Nhà cung cấp
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPendingSupplierId(null)}
                className="p-1.5 rounded-lg text-ink-subtle hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
                aria-label="Đóng hộp thoại"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-5 space-y-2 text-sm text-ink-secondary">
              <p>
                Giỏ đơn đặt hàng hiện đang có{' '}
                <strong className="text-ink tabular-nums">
                  {formItems.length} biến thể
                </strong>{' '}
                đã chọn.
              </p>
              <p>
                {pendingSupplierObj ? (
                  <>
                    Nếu chuyển sang{' '}
                    <strong className="text-brand-700">
                      {pendingSupplierObj.TenNhaCungCap}
                    </strong>
                    , các sản phẩm hiện tại trong giỏ đơn đặt hàng sẽ được xóa và danh sách
                    biến thể sẽ tự động làm mới để khớp với Nhà cung cấp mới.
                  </>
                ) : (
                  'Nếu bỏ chọn Nhà cung cấp hiện tại, các sản phẩm trong giỏ đơn đặt hàng sẽ được xóa và danh sách biến thể sẽ được làm mới.'
                )}
              </p>
            </div>

            <div className="px-5 py-3.5 bg-canvas border-t border-line-subtle flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPendingSupplierId(null)}
                className="px-4 py-2 rounded-xl border border-line bg-surface-card text-ink-secondary text-sm font-semibold hover:bg-surface-subtle transition-colors cursor-pointer"
              >
                Giữ NCC hiện tại
              </button>
              <button
                type="button"
                onClick={handleConfirmSupplierSwitch}
                className="px-4 py-2 rounded-xl bg-brand-700 text-white text-sm font-semibold hover:bg-brand-800 transition-colors cursor-pointer"
              >
                Xác nhận đổi &amp; làm mới
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default AdminPurchaseOrderCreatePage;
