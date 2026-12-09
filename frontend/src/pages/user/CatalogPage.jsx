import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Home,
  ChevronRight,
  ChevronLeft,
  SlidersHorizontal,
  X,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  SearchX,
  ShieldCheck,
  Truck,
  CreditCard,
  RefreshCw,
} from 'lucide-react';
import Navbar from '../../components/user/Navbar';
import Footer from '../../components/user/Footer';
import ProductCard from '../../components/user/ProductCard';
import api from '../../services/api';

/* ─── Constants ───────────────────────────────────────────────────────────── */
const ROM_OPTIONS = ['128GB', '256GB', '512GB', '1TB'];
const MIN_PRICE_LIMIT = 0;
const MAX_PRICE_LIMIT = 50000000;
const PRICE_STEP = 500000;

const PRICE_QUICK_RANGES = [
  { label: 'Dưới 5 triệu', min: 0, max: 5000000 },
  { label: '5 - 10 triệu', min: 5000000, max: 10000000 },
  { label: '10 - 15 triệu', min: 10000000, max: 15000000 },
  { label: '15 - 20 triệu', min: 15000000, max: 20000000 },
  { label: 'Trên 20 triệu', min: 20000000, max: MAX_PRICE_LIMIT, span2: true },
];

/* ─── Skeleton Loader ─────────────────────────────────────────────────────── */
const ProductSkeleton = () => (
  <div className="flex flex-col justify-between p-4 rounded-2xl bg-surface-card border border-line animate-pulse space-y-3">
    <div className="w-full aspect-square bg-surface-subtle rounded-xl" />
    <div className="space-y-2">
      <div className="h-4 bg-surface-subtle rounded w-4/5" />
      <div className="h-3.5 bg-surface-subtle rounded w-1/2" />
    </div>
    <div className="pt-3 border-t border-line-subtle space-y-2">
      <div className="h-5 bg-surface-subtle rounded w-2/5" />
      <div className="h-4 bg-surface-subtle rounded w-1/3" />
    </div>
  </div>
);

/* ─── Formatters ──────────────────────────────────────────────────────────── */
const formatVNDNumber = (val) => new Intl.NumberFormat('vi-VN').format(val || 0);
const formatShortPrice = (val) => {
  if (!val || val === 0) return '0đ';
  if (val >= 1000000) {
    const tr = val / 1000000;
    return Number.isInteger(tr) ? `${tr}Tr` : `${tr.toFixed(1)}Tr`;
  }
  return `${Math.round(val / 1000)}K`;
};

/* ─── CatalogPage Component ───────────────────────────────────────────────── */
const CatalogPage = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  /* ── 1. Query Params từ URL ── */
  const categoryParam = searchParams.get('category') || searchParams.get('category_id') || '';
  const brandParam =
    searchParams.get('brand') ||
    searchParams.get('manufacturer') ||
    searchParams.get('manufacturer_id') ||
    '';
  const priceMinParam = searchParams.get('price_min')
    ? Number(searchParams.get('price_min'))
    : MIN_PRICE_LIMIT;
  const priceMaxParam = searchParams.get('price_max')
    ? Number(searchParams.get('price_max'))
    : MAX_PRICE_LIMIT;
  const romParam = searchParams.get('rom') || '';
  const sortParam = searchParams.get('sort_by') || searchParams.get('sort') || '';
  const pageParam = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
  const searchKeyword = searchParams.get('search') || searchParams.get('q') || '';

  const selectedBrands = useMemo(
    () => (brandParam ? brandParam.split(',').map((b) => b.trim()).filter(Boolean) : []),
    [brandParam]
  );

  const selectedRoms = useMemo(
    () => (romParam ? romParam.split(',').map((r) => r.trim()).filter(Boolean) : []),
    [romParam]
  );

  /* ── 2. Local State ── */
  const [manufacturers, setManufacturers] = useState([]);
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: pageParam, limit: 9, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [drawerMounted, setDrawerMounted] = useState(false);
  const [drawerVisible, setDrawerVisible] = useState(false);

  const [sliderMin, setSliderMin] = useState(priceMinParam);
  const [sliderMax, setSliderMax] = useState(priceMaxParam);

  useEffect(() => {
    setSliderMin(priceMinParam);
    setSliderMax(priceMaxParam);
  }, [priceMinParam, priceMaxParam]);

  useEffect(() => {
    if (mobileFilterOpen) {
      setDrawerMounted(true);
      const prev = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      const animTimer = requestAnimationFrame(() => {
        setDrawerVisible(true);
      });
      const onKey = (e) => {
        if (e.key === 'Escape') setMobileFilterOpen(false);
      };
      document.addEventListener('keydown', onKey);
      return () => {
        cancelAnimationFrame(animTimer);
        document.body.style.overflow = prev;
        document.removeEventListener('keydown', onKey);
      };
    }

    setDrawerVisible(false);
    const closeTimer = setTimeout(() => {
      setDrawerMounted(false);
    }, 320);
    return () => clearTimeout(closeTimer);
  }, [mobileFilterOpen]);

  /* ── 3. Fetch Hãng Sản Xuất & Danh Mục từ API ── */
  useEffect(() => {
    api
      .get('/manufacturers')
      .then((res) => {
        if (res.data?.success && Array.isArray(res.data.data)) {
          setManufacturers(res.data.data);
        }
      })
      .catch((err) => {
        console.error('Lỗi lấy danh sách nhà sản xuất:', err);
      });

    api
      .get('/categories')
      .then((res) => {
        if (res.data?.success && Array.isArray(res.data.data)) {
          setCategories(res.data.data);
        }
      })
      .catch(() => {
        api
          .get('/products/categories')
          .then((res2) => {
            if (res2.data?.success && Array.isArray(res2.data.data)) {
              setCategories(res2.data.data);
            }
          })
          .catch(() => {});
      });
  }, []);

  /* ── 3b. Helpers tra cứu Tên nhà sản xuất & Danh mục từ ID hoặc tên ── */
  const findManufacturerByToken = useCallback(
    (token) => {
      if (!token || manufacturers.length === 0) return null;
      const normalized = String(token).trim().toLowerCase();
      const byId = manufacturers.find((m) => String(m.MaNhaSanXuat) === normalized);
      if (byId) return byId;
      const byExactName = manufacturers.find(
        (m) => String(m.TenNhaSanXuat).trim().toLowerCase() === normalized
      );
      if (byExactName) return byExactName;
      const byPartialName = manufacturers.find((m) => {
        const mName = String(m.TenNhaSanXuat).trim().toLowerCase();
        return mName.includes(normalized) || normalized.includes(mName);
      });
      return byPartialName || null;
    },
    [manufacturers]
  );

  const getBrandDisplayName = useCallback(
    (token) => {
      if (!token) return '';
      const raw = String(token).trim();
      const matched = findManufacturerByToken(raw);
      if (/^\d+$/.test(raw)) {
        if (matched) return matched.TenNhaSanXuat;
        const matchedCat = categories.find((c) => String(c.MaLoaiSanPham) === raw);
        if (matchedCat) return matchedCat.TenLoaiSanPham;
        return '';
      }
      return raw;
    },
    [findManufacturerByToken, categories]
  );

  const getCategoryDisplayName = useCallback(
    (catParam) => {
      if (!catParam) return '';
      const raw = String(catParam).trim();
      const matchedCat = categories.find(
        (c) =>
          String(c.MaLoaiSanPham) === raw ||
          String(c.TenLoaiSanPham).trim().toLowerCase() === raw.toLowerCase()
      );
      if (matchedCat) return matchedCat.TenLoaiSanPham;
      if (/^\d+$/.test(raw)) {
        const matchedMan = findManufacturerByToken(raw);
        return matchedMan ? matchedMan.TenNhaSanXuat : '';
      }
      return raw;
    },
    [categories, findManufacturerByToken]
  );

  const isManufacturerSelected = useCallback(
    (manufacturer) => {
      return selectedBrands.some((token) => {
        const matched = findManufacturerByToken(token);
        if (matched) {
          return Number(matched.MaNhaSanXuat) === Number(manufacturer.MaNhaSanXuat);
        }
        return (
          String(token).trim().toLowerCase() ===
          String(manufacturer.TenNhaSanXuat).trim().toLowerCase()
        );
      });
    },
    [selectedBrands, findManufacturerByToken]
  );

  /* ── 4. Fetch Sản Phẩm Đồng Bộ URL Params ── */
  const fetchProducts = useCallback(async () => {
    try {
      setLoading(true);
      const params = {
        page: pageParam,
        limit: 9,
      };
      if (categoryParam) params.category = categoryParam;
      if (brandParam) params.brand = brandParam;
      if (priceMinParam > MIN_PRICE_LIMIT) params.price_min = priceMinParam;
      if (priceMaxParam < MAX_PRICE_LIMIT) params.price_max = priceMaxParam;
      if (romParam) params.rom = romParam;
      if (sortParam) params.sort_by = sortParam;
      if (searchKeyword) params.search = searchKeyword;

      const res = await api.get('/products', { params });
      if (res.data?.success) {
        setProducts(res.data.data || []);
        if (res.data.pagination) {
          setPagination(res.data.pagination);
        }
      } else {
        setProducts([]);
      }
    } catch (err) {
      console.error('Lỗi tải sản phẩm:', err);
      setProducts([]);
    } finally {
      setLoading(false);
    }
  }, [pageParam, categoryParam, brandParam, priceMinParam, priceMaxParam, romParam, sortParam, searchKeyword]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  /* ── 5. Cập Nhật URL Search Params ── */
  const updateQueryParams = (newParams) => {
    const params = new URLSearchParams(searchParams);
    Object.keys(newParams).forEach((key) => {
      const val = newParams[key];
      if (val === null || val === undefined || val === '' || val === 0) {
        params.delete(key);
      } else {
        params.set(key, val);
      }
    });

    if (!('page' in newParams)) {
      params.set('page', '1');
    }
    setSearchParams(params);
  };

  /* ── 6. Filter Handlers ── */
  const handleToggleBrand = (targetValue) => {
    const targetMatched = findManufacturerByToken(targetValue);
    const isSameBrand = (token) => {
      if (String(token).trim().toLowerCase() === String(targetValue).trim().toLowerCase()) {
        return true;
      }
      if (targetMatched) {
        const tokenMatched = findManufacturerByToken(token);
        if (
          tokenMatched &&
          Number(tokenMatched.MaNhaSanXuat) === Number(targetMatched.MaNhaSanXuat)
        ) {
          return true;
        }
      }
      return false;
    };

    const exists = selectedBrands.some(isSameBrand);
    const updated = exists
      ? selectedBrands.filter((b) => !isSameBrand(b))
      : [...selectedBrands, targetMatched ? targetMatched.TenNhaSanXuat : targetValue];

    const normalizedUpdated = updated.map((b) => {
      const m = findManufacturerByToken(b);
      return m ? m.TenNhaSanXuat : b;
    });

    updateQueryParams({
      brand: normalizedUpdated.length > 0 ? normalizedUpdated.join(',') : '',
      manufacturer: '',
      manufacturer_id: '',
    });
  };

  const handleToggleRom = (romValue) => {
    const updated = selectedRoms.includes(romValue)
      ? selectedRoms.filter((r) => r !== romValue)
      : [...selectedRoms, romValue];
    updateQueryParams({ rom: updated.length > 0 ? updated.join(',') : '' });
  };

  const handleSelectPriceRange = (range) => {
    const isCurrentlyActive = priceMinParam === range.min && priceMaxParam === range.max;
    if (isCurrentlyActive) {
      updateQueryParams({ price_min: '', price_max: '' });
      setSliderMin(MIN_PRICE_LIMIT);
      setSliderMax(MAX_PRICE_LIMIT);
    } else {
      updateQueryParams({
        price_min: range.min > MIN_PRICE_LIMIT ? range.min : '',
        price_max: range.max < MAX_PRICE_LIMIT ? range.max : '',
      });
      setSliderMin(range.min);
      setSliderMax(range.max);
    }
  };

  const handleApplyPriceFilter = (minVal, maxVal) => {
    updateQueryParams({
      price_min: minVal > MIN_PRICE_LIMIT ? minVal : '',
      price_max: maxVal < MAX_PRICE_LIMIT ? maxVal : '',
    });
  };

  const handleToggleSort = (targetSort) => {
    if (sortParam === targetSort) {
      updateQueryParams({ sort_by: '' });
    } else {
      updateQueryParams({ sort_by: targetSort });
    }
  };

  const handleResetFilters = () => {
    setSearchParams({});
    setSliderMin(MIN_PRICE_LIMIT);
    setSliderMax(MAX_PRICE_LIMIT);
    toast.success('Đã làm mới tất cả bộ lọc!', { id: 'reset-catalog-filters' });
  };

  const handlePageChange = (newPage) => {
    if (newPage >= 1 && newPage <= pagination.totalPages) {
      updateQueryParams({ page: newPage });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  /* ── 7. Active Filters Count ── */
  const activeFiltersCount = [
    selectedBrands.length,
    selectedRoms.length,
    priceMinParam > MIN_PRICE_LIMIT || priceMaxParam < MAX_PRICE_LIMIT ? 1 : 0,
    categoryParam ? 1 : 0,
    searchKeyword ? 1 : 0,
  ].reduce((a, b) => a + b, 0);

  const minPercent = Math.round(
    ((sliderMin - MIN_PRICE_LIMIT) / (MAX_PRICE_LIMIT - MIN_PRICE_LIMIT)) * 100
  );
  const maxPercent = Math.round(
    ((sliderMax - MIN_PRICE_LIMIT) / (MAX_PRICE_LIMIT - MIN_PRICE_LIMIT)) * 100
  );

  /* ── 8. Unified Sidebar Filter Panel (Single Card on Desktop, Flat Sections in Drawer) ── */
  const renderSidebarFilters = (inDrawer = false) => (
    <div
      className={
        inDrawer
          ? 'bg-surface-card divide-y divide-line-subtle'
          : 'bg-surface-card border border-line rounded-2xl divide-y divide-line-subtle overflow-hidden'
      }
    >
      {/* KHỐI 1: Header Desktop & Chips lọc đang áp dụng (Ẩn hoàn toàn trong Drawer khi chưa chọn lọc) */}
      {(!inDrawer || activeFiltersCount > 0) && (
        <div className="p-4">
          {!inDrawer ? (
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                <h2 className="font-display text-sm font-bold text-ink">Bộ lọc sản phẩm</h2>
              </div>
              {activeFiltersCount > 0 && (
                <button
                  onClick={handleResetFilters}
                  className="text-xs font-semibold text-status-danger-text hover:underline cursor-pointer"
                  type="button"
                >
                  Xóa tất cả
                </button>
              )}
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold text-ink-muted">Đang áp dụng</span>
              <button
                onClick={handleResetFilters}
                className="text-xs font-semibold text-status-danger-text hover:underline cursor-pointer"
                type="button"
              >
                Xóa tất cả
              </button>
            </div>
          )}

          {activeFiltersCount > 0 && (
            <div className={`flex flex-wrap gap-1.5 ${!inDrawer ? 'mt-3' : ''}`}>
              {selectedBrands.map((brandToken) => {
                const displayName = getBrandDisplayName(brandToken);
                if (!displayName) return null;
                return (
                  <span
                    key={brandToken}
                    className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-lg bg-brand-50 border border-brand-200 text-brand-700 text-xs font-semibold"
                  >
                    <span>{displayName}</span>
                    <button
                      type="button"
                      onClick={() => handleToggleBrand(brandToken)}
                      className="p-0.5 hover:text-status-danger-text cursor-pointer"
                      aria-label={`Xóa bộ lọc ${displayName}`}
                    >
                      <X className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </span>
                );
              })}

              {categoryParam &&
                (() => {
                  const catLabel = getCategoryDisplayName(categoryParam);
                  if (!catLabel) return null;
                  return (
                    <span className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-lg bg-brand-50 border border-brand-200 text-brand-700 text-xs font-semibold">
                      <span>{catLabel}</span>
                      <button
                        type="button"
                        onClick={() => updateQueryParams({ category: '', category_id: '' })}
                        className="p-0.5 hover:text-status-danger-text cursor-pointer"
                        aria-label={`Xóa bộ lọc ${catLabel}`}
                      >
                        <X className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </span>
                  );
                })()}

              {(priceMinParam > MIN_PRICE_LIMIT || priceMaxParam < MAX_PRICE_LIMIT) && (
                <span className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-lg bg-brand-50 border border-brand-200 text-brand-700 text-xs font-semibold tabular-nums">
                  <span>
                    {priceMinParam > MIN_PRICE_LIMIT && priceMaxParam < MAX_PRICE_LIMIT
                      ? `${formatShortPrice(priceMinParam)} - ${formatShortPrice(priceMaxParam)}`
                      : priceMinParam > MIN_PRICE_LIMIT
                      ? `Từ ${formatShortPrice(priceMinParam)}`
                      : `Dưới ${formatShortPrice(priceMaxParam)}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      updateQueryParams({ price_min: '', price_max: '' });
                      setSliderMin(MIN_PRICE_LIMIT);
                      setSliderMax(MAX_PRICE_LIMIT);
                    }}
                    className="p-0.5 hover:text-status-danger-text cursor-pointer"
                    aria-label="Xóa bộ lọc khoảng giá"
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                </span>
              )}

              {selectedRoms.map((rom) => (
                <span
                  key={rom}
                  className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-lg bg-brand-50 border border-brand-200 text-brand-700 text-xs font-semibold"
                >
                  <span>{rom}</span>
                  <button
                    type="button"
                    onClick={() => handleToggleRom(rom)}
                    className="p-0.5 hover:text-status-danger-text cursor-pointer"
                    aria-label={`Xóa bộ lọc ${rom}`}
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                </span>
              ))}

              {searchKeyword && (
                <span className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-lg bg-brand-50 border border-brand-200 text-brand-700 text-xs font-semibold">
                  <span className="truncate max-w-[140px]">"{searchKeyword}"</span>
                  <button
                    type="button"
                    onClick={() => updateQueryParams({ search: '' })}
                    className="p-0.5 hover:text-status-danger-text cursor-pointer"
                    aria-label="Xóa từ khóa tìm kiếm"
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* KHỐI 2: Hãng Sản Xuất */}
      <div className="p-4 space-y-2.5">
        <h3 className="font-display text-sm font-bold text-ink">Hãng sản xuất</h3>
        <div className="space-y-1 max-h-64 overflow-y-auto pr-1">
          {manufacturers.length === 0 ? (
            <p className="py-2 text-xs text-ink-subtle">Đang tải danh sách hãng...</p>
          ) : (
            manufacturers.map((m) => {
              const isChecked = isManufacturerSelected(m);
              return (
                <label
                  key={m.MaNhaSanXuat}
                  className={`flex items-center gap-2.5 px-2.5 py-2 rounded-xl cursor-pointer transition-colors text-sm ${
                    isChecked
                      ? 'bg-brand-50 text-brand-700 font-semibold'
                      : 'text-ink-secondary hover:bg-canvas'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => handleToggleBrand(m.TenNhaSanXuat)}
                    className="w-4 h-4 rounded accent-brand-700 cursor-pointer shrink-0"
                  />
                  <span className="truncate">{m.TenNhaSanXuat}</span>
                </label>
              );
            })
          )}
        </div>
      </div>

      {/* KHỐI 3: Mức Giá (VNĐ) */}
      <div className="p-4 space-y-3">
        <h3 className="font-display text-sm font-bold text-ink">Mức giá (VNĐ)</h3>
        <div className="grid grid-cols-2 gap-1.5 text-xs">
          {PRICE_QUICK_RANGES.map((pr) => {
            const isSelected = priceMinParam === pr.min && priceMaxParam === pr.max;
            return (
              <button
                key={pr.label}
                type="button"
                onClick={() => handleSelectPriceRange(pr)}
                className={`px-2.5 py-2 rounded-xl transition-colors font-semibold text-center cursor-pointer border ${
                  pr.span2 ? 'col-span-2' : ''
                } ${
                  isSelected
                    ? 'bg-brand-700 text-white border-brand-700'
                    : 'bg-canvas text-ink-secondary border-transparent hover:border-line hover:bg-surface-subtle'
                }`}
              >
                {pr.label}
              </button>
            );
          })}
        </div>

        {/* Dual Range Slider */}
        <div className="pt-2 space-y-2">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span>Khoảng giá</span>
            <span className="font-semibold text-brand-700 tabular-nums">
              {formatShortPrice(sliderMin)} – {formatShortPrice(sliderMax)}
            </span>
          </div>

          <div className="relative pt-3 pb-3">
            <div className="relative w-full h-1.5 bg-surface-subtle rounded-full">
              <div
                className="absolute h-1.5 bg-brand-600 rounded-full"
                style={{ left: `${minPercent}%`, width: `${Math.max(0, maxPercent - minPercent)}%` }}
              />
            </div>
            <input
              type="range"
              aria-label="Giá tối thiểu"
              min={MIN_PRICE_LIMIT}
              max={MAX_PRICE_LIMIT}
              step={PRICE_STEP}
              value={sliderMin}
              onChange={(e) => setSliderMin(Math.min(Number(e.target.value), sliderMax - PRICE_STEP))}
              onMouseUp={() => handleApplyPriceFilter(sliderMin, sliderMax)}
              onTouchEnd={() => handleApplyPriceFilter(sliderMin, sliderMax)}
              className="absolute top-3 left-0 w-full appearance-none bg-transparent pointer-events-none cursor-pointer range-slider-thumb"
            />
            <input
              type="range"
              aria-label="Giá tối đa"
              min={MIN_PRICE_LIMIT}
              max={MAX_PRICE_LIMIT}
              step={PRICE_STEP}
              value={sliderMax}
              onChange={(e) => setSliderMax(Math.max(Number(e.target.value), sliderMin + PRICE_STEP))}
              onMouseUp={() => handleApplyPriceFilter(sliderMin, sliderMax)}
              onTouchEnd={() => handleApplyPriceFilter(sliderMin, sliderMax)}
              className="absolute top-3 left-0 w-full appearance-none bg-transparent pointer-events-none cursor-pointer range-slider-thumb"
            />
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              aria-label="Mức giá tối thiểu đang chọn"
              value={formatVNDNumber(sliderMin)}
              className="w-full px-2 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink text-center font-mono tabular-nums focus:outline-none"
            />
            <span className="text-ink-subtle">–</span>
            <input
              type="text"
              readOnly
              aria-label="Mức giá tối đa đang chọn"
              value={formatVNDNumber(sliderMax)}
              className="w-full px-2 py-1.5 rounded-lg bg-canvas border border-line text-xs text-ink text-center font-mono tabular-nums focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* KHỐI 4: Bộ Nhớ Trong (ROM) */}
      <div className="p-4 space-y-2.5">
        <h3 className="font-display text-sm font-bold text-ink">Bộ nhớ trong (ROM)</h3>
        <div className="grid grid-cols-2 gap-1.5 text-xs">
          {ROM_OPTIONS.map((rom) => {
            const isChecked = selectedRoms.includes(rom);
            return (
              <label
                key={rom}
                className={`flex items-center gap-2 px-2.5 py-2 rounded-xl cursor-pointer transition-colors border ${
                  isChecked
                    ? 'bg-brand-50 border-brand-200 font-semibold text-brand-700'
                    : 'bg-canvas border-transparent text-ink-secondary hover:border-line'
                }`}
              >
                <input
                  type="checkbox"
                  checked={isChecked}
                  onChange={() => handleToggleRom(rom)}
                  className="w-4 h-4 rounded accent-brand-700 cursor-pointer shrink-0"
                />
                <span>{rom}</span>
              </label>
            );
          })}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas font-sans text-ink antialiased flex flex-col">
      <Navbar />

      <main className="flex-1 w-full">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-14 space-y-5">
          {/* ── Breadcrumb ── */}
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-ink-muted flex-wrap">
            <Link to="/" className="hover:text-brand-700 transition-colors inline-flex items-center gap-1 font-medium">
              <Home className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Trang chủ</span>
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
            <span className="text-ink font-semibold">Danh mục sản phẩm</span>
            <span className="ml-1 px-2.5 py-0.5 rounded-full bg-brand-50 border border-brand-200 text-brand-700 font-bold tabular-nums">
              {pagination.total} sản phẩm
            </span>
          </nav>

          {/* ── Catalog Header Strip ── */}
          <section className="bg-brand-800 text-white rounded-2xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1.5 max-w-2xl">
              <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight leading-snug">
                {searchKeyword
                  ? `Kết quả tìm kiếm cho "${searchKeyword}"`
                  : 'Điện thoại & Thiết bị công nghệ chính hãng'}
              </h1>
              <p className="text-xs sm:text-sm text-brand-100 leading-relaxed">
                Lọc nhanh theo hãng sản xuất, mức giá và dung lượng bộ nhớ để chọn đúng thiết bị phù hợp.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs font-semibold">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 border border-white/15">
                <ShieldCheck className="w-4 h-4 text-brand-200" aria-hidden="true" />
                <span>Chính hãng 100%</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 border border-white/15">
                <Truck className="w-4 h-4 text-brand-200" aria-hidden="true" />
                <span>Giao toàn quốc</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 border border-white/15">
                <CreditCard className="w-4 h-4 text-brand-200" aria-hidden="true" />
                <span>COD · VNPay · ZaloPay</span>
              </span>
            </div>
          </section>

          {/* ── Catalog Content Area ── */}
          <div className="flex flex-col lg:flex-row gap-6 items-start">
            {/* Left Filter Sidebar (Desktop >= lg) */}
            <aside className="hidden lg:block w-[252px] shrink-0 sticky top-24">
              {renderSidebarFilters(false)}
            </aside>

            {/* Main Product Area */}
            <div className="flex-1 w-full min-w-0 space-y-4 sm:space-y-5">
              {/* Mobile & Tablet Quick Brand Filter Strip (< lg) */}
              {manufacturers.length > 0 && (
                <div className="lg:hidden -mx-4 px-4 sm:-mx-6 sm:px-6 overflow-x-auto no-scrollbar">
                  <div
                    role="group"
                    aria-label="Lọc nhanh theo hãng sản xuất"
                    className="flex items-center gap-2 w-max py-0.5"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        updateQueryParams({ brand: '', manufacturer: '', manufacturer_id: '' })
                      }
                      className={`h-9 px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap border transition-all duration-300 ease-smooth cursor-pointer shrink-0 ${
                        selectedBrands.length === 0
                          ? 'bg-brand-700 text-white border-brand-700'
                          : 'bg-surface-card text-ink-secondary border-line hover:border-brand-300 hover:text-brand-700'
                      }`}
                    >
                      Tất cả hãng
                    </button>
                    {manufacturers.map((m) => {
                      const active = isManufacturerSelected(m);
                      return (
                        <button
                          key={m.MaNhaSanXuat}
                          type="button"
                          onClick={() => handleToggleBrand(m.TenNhaSanXuat)}
                          className={`h-9 px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap border transition-all duration-300 ease-smooth cursor-pointer shrink-0 ${
                            active
                              ? 'bg-brand-700 text-white border-brand-700'
                              : 'bg-surface-card text-ink-secondary border-line hover:border-brand-300 hover:text-brand-700'
                          }`}
                        >
                          {m.TenNhaSanXuat}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Compact Filter & Sorting Toolbar */}
              <div className="p-3 sm:p-3.5 rounded-2xl bg-surface-card border border-line flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setMobileFilterOpen(true)}
                    className="lg:hidden inline-flex items-center gap-1.5 px-3 h-9 rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-xs font-semibold transition-all duration-300 ease-smooth cursor-pointer whitespace-nowrap"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Bộ lọc</span>
                    {activeFiltersCount > 0 && (
                      <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-white text-brand-700 text-[10px] font-extrabold inline-flex items-center justify-center tabular-nums">
                        {activeFiltersCount}
                      </span>
                    )}
                  </button>

                  <span className="hidden sm:inline-flex text-xs font-semibold text-ink-muted items-center gap-1.5">
                    <ArrowUpDown className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Sắp xếp:</span>
                  </span>

                  <button
                    type="button"
                    onClick={() => handleToggleSort('price_asc')}
                    className={`px-3 h-9 rounded-xl text-xs font-semibold transition-all duration-300 ease-smooth inline-flex items-center gap-1 cursor-pointer border whitespace-nowrap ${
                      sortParam === 'price_asc'
                        ? 'bg-brand-700 text-white border-brand-700'
                        : 'bg-canvas hover:bg-surface-subtle text-ink-secondary border-line'
                    }`}
                  >
                    <span>Giá tăng</span>
                    <ArrowUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleToggleSort('price_desc')}
                    className={`px-3 h-9 rounded-xl text-xs font-semibold transition-all duration-300 ease-smooth inline-flex items-center gap-1 cursor-pointer border whitespace-nowrap ${
                      sortParam === 'price_desc'
                        ? 'bg-brand-700 text-white border-brand-700'
                        : 'bg-canvas hover:bg-surface-subtle text-ink-secondary border-line'
                    }`}
                  >
                    <span>Giá giảm</span>
                    <ArrowDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </button>
                </div>

                <div className="text-xs text-ink-muted tabular-nums">
                  Hiển thị <strong className="text-ink">{products.length}</strong> / {pagination.total} sản phẩm
                </div>
              </div>

              {/* Product Grid: 2 col Mobile | 3 col Tablet (md) | 4 col Desktop (lg) */}
              {loading ? (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 w-full">
                  {[...Array(8)].map((_, i) => (
                    <ProductSkeleton key={i} />
                  ))}
                </div>
              ) : products.length === 0 ? (
                <div className="py-16 px-4 text-center bg-surface-card rounded-2xl border border-line space-y-4 animate-fade-in">
                  <div className="w-12 h-12 rounded-2xl bg-surface-subtle text-ink-subtle flex items-center justify-center mx-auto">
                    <SearchX className="w-6 h-6" aria-hidden="true" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-display text-base font-bold text-ink">
                      Không tìm thấy sản phẩm phù hợp
                    </h3>
                    <p className="text-xs text-ink-muted max-w-sm mx-auto">
                      Hãy điều chỉnh hoặc đặt lại các tiêu chí bộ lọc để khám phá thêm sản phẩm.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="inline-flex items-center gap-1.5 px-5 h-10 bg-brand-700 hover:bg-brand-800 text-white rounded-xl text-xs font-semibold transition-all duration-300 ease-smooth cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Xóa tất cả bộ lọc</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 w-full">
                  {products.map((product) => (
                    <ProductCard key={product.MaSanPham} product={product} />
                  ))}
                </div>
              )}

              {/* Pagination */}
              {pagination.totalPages > 1 && (
                <div className="flex justify-center pt-3">
                  <nav
                    aria-label="Phân trang danh mục"
                    className="flex items-center gap-1.5 flex-wrap justify-center"
                  >
                    <button
                      type="button"
                      disabled={pagination.page <= 1}
                      onClick={() => handlePageChange(pagination.page - 1)}
                      className="w-10 h-10 rounded-xl bg-surface-card hover:bg-surface-subtle flex items-center justify-center text-ink-secondary disabled:opacity-40 disabled:cursor-not-allowed transition-colors border border-line cursor-pointer"
                      aria-label="Trang trước"
                    >
                      <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                    </button>

                    {[...Array(pagination.totalPages)].map((_, idx) => {
                      const pageNum = idx + 1;
                      const isCurrent = pageNum === pagination.page;
                      return (
                        <button
                          key={pageNum}
                          type="button"
                          onClick={() => handlePageChange(pageNum)}
                          aria-current={isCurrent ? 'page' : undefined}
                          className={`w-10 h-10 rounded-xl text-sm font-bold flex items-center justify-center transition-colors tabular-nums cursor-pointer ${
                            isCurrent
                              ? 'bg-brand-700 text-white'
                              : 'bg-surface-card hover:bg-surface-subtle text-ink-secondary border border-line'
                          }`}
                        >
                          {pageNum}
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      disabled={pagination.page >= pagination.totalPages}
                      onClick={() => handlePageChange(pagination.page + 1)}
                      className="w-10 h-10 rounded-xl bg-surface-card hover:bg-surface-subtle flex items-center justify-center text-ink-secondary disabled:opacity-40 disabled:cursor-not-allowed transition-colors border border-line cursor-pointer"
                      aria-label="Trang tiếp"
                    >
                      <ChevronRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </nav>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Mobile & Tablet Slide-over Filter Drawer (Smooth Open/Close) */}
      {drawerMounted && (
        <div className="fixed inset-0 z-50 lg:hidden flex justify-end">
          <div
            onClick={() => setMobileFilterOpen(false)}
            className={`fixed inset-0 bg-ink/45 transition-opacity duration-300 ease-smooth ${
              drawerVisible ? 'opacity-100' : 'opacity-0'
            }`}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Bộ lọc sản phẩm"
            className={`relative w-[88vw] max-w-sm bg-surface-card h-full flex flex-col z-10 shadow-modal border-l border-line transition-transform duration-300 ease-smooth ${
              drawerVisible ? 'translate-x-0' : 'translate-x-full'
            }`}
          >
            <div className="flex items-center justify-between px-4 h-14 bg-surface-card border-b border-line shrink-0">
              <span className="font-display text-sm font-bold text-ink flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-brand-700" aria-hidden="true" />
                <span>Bộ lọc sản phẩm</span>
                {activeFiltersCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 text-[11px] font-bold tabular-nums">
                    {activeFiltersCount}
                  </span>
                )}
              </span>
              <button
                type="button"
                onClick={() => setMobileFilterOpen(false)}
                aria-label="Đóng bộ lọc"
                className="w-9 h-9 rounded-xl hover:bg-surface-subtle text-ink-muted hover:text-ink flex items-center justify-center transition-colors duration-300 ease-smooth cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto">{renderSidebarFilters(true)}</div>

            <div className="p-4 bg-surface-card border-t border-line shrink-0 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={activeFiltersCount === 0}
                onClick={() => {
                  handleResetFilters();
                  setMobileFilterOpen(false);
                }}
                className="h-11 px-4 rounded-xl border border-line-strong bg-surface-card hover:bg-surface-subtle text-ink-secondary text-sm font-semibold transition-all duration-300 ease-smooth cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
              >
                Xóa bộ lọc
              </button>
              <button
                type="button"
                onClick={() => {
                  handleApplyPriceFilter(sliderMin, sliderMax);
                  setMobileFilterOpen(false);
                }}
                className="h-11 px-4 bg-brand-700 hover:bg-brand-800 text-white rounded-xl text-sm font-bold transition-all duration-300 ease-smooth cursor-pointer tabular-nums whitespace-nowrap"
              >
                Áp dụng ({pagination.total})
              </button>
            </div>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
};

export default CatalogPage;
