import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Home,
  ChevronRight,
  ChevronDown,
  X,
  Plus,
  Check,
  Search,
  Zap,
  ShoppingCart,
  Loader2,
  Scale,
} from 'lucide-react';
import Navbar from '../../components/user/Navbar';
import Footer from '../../components/user/Footer';
import api from '../../services/api';
import { useCart } from '../../context/CartContext';
import { useCompare } from '../../context/CompareContext';
import { useAuth } from '../../context/AuthContext';

const EMPTY_SPEC_TEXT = 'Đang cập nhật';

const HIGHLIGHTS_CONFIG = [
  { label: 'Kích thước màn hình', searchKeys: ['kích thước màn hình', 'màn hình', 'kích thước'] },
  { label: 'Kết nối NFC', searchKeys: ['kết nối nfc', 'nfc', 'kết nối khác'] },
  { label: 'Bộ nhớ trong', searchKeys: ['bộ nhớ trong', 'rom', 'dung lượng lưu trữ', 'dung lượng'] },
  { label: 'Tần số quét', searchKeys: ['tần số quét', 'tần số quét màn hình', 'refresh rate'] },
];

const ComparePage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { addToCart } = useCart();
  const { isAuthenticated } = useAuth();
  const { compareItems, syncCompare } = useCompare();

  const [products, setProducts] = useState([]);
  const [specs, setSpecs] = useState([]);
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState('highlight');
  const [diffOnly, setDiffOnly] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState({});
  const [isSticky, setIsSticky] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalSearch, setModalSearch] = useState('');
  const [allProducts, setAllProducts] = useState([]);
  const [selectedModalProducts, setSelectedModalProducts] = useState([]);
  const [loadingAllProducts, setLoadingAllProducts] = useState(false);

  const stickySentinelRef = useRef(null);
  const stickyBarRef = useRef(null);
  const highlightSectionRef = useRef(null);
  const detailSectionRef = useRef(null);

  useEffect(() => {
    const handleScroll = () => {
      const stickyOffset = window.innerWidth >= 768 ? 106 : 114;
      if (stickySentinelRef.current) {
        const rect = stickySentinelRef.current.getBoundingClientRect();
        setIsSticky(rect.top <= stickyOffset);
      } else {
        setIsSticky(window.scrollY > 310);
      }
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
    };
  }, [products.length]);

  const idsStr = searchParams.get('ids') || '';

  useEffect(() => {
    if (!idsStr && compareItems.length > 0) {
      const ids = compareItems.map((i) => i.id).join(',');
      setSearchParams({ ids }, { replace: true });
    }
  }, [idsStr, compareItems, setSearchParams]);

  useEffect(() => {
    let isMounted = true;
    const fetchCompareData = async () => {
      const cleanIds = idsStr
        .split(',')
        .map((s) => parseInt(s.trim(), 10))
        .filter((n) => !isNaN(n) && n > 0)
        .slice(0, 3);

      if (cleanIds.length === 0) {
        if (isMounted) {
          setProducts([]);
          setSpecs([]);
          setLoading(false);
        }
        return;
      }

      setLoading(true);
      try {
        const res = await api.get(`/products/compare?ids=${cleanIds.join(',')}`);
        if (isMounted && res.data?.success) {
          const fetchedProducts = res.data.data.products || [];
          const fetchedSpecs = res.data.data.specs || [];
          setProducts(fetchedProducts);
          setSpecs(fetchedSpecs);

          const syncedLocal = fetchedProducts.map((p) => ({
            id: p.MaSanPham,
            name: p.TenSanPham,
            img: p.Anh,
            price: p.Gia,
          }));
          syncCompare(syncedLocal);
        }
      } catch (err) {
        console.error('Error fetching compare products:', err);
        toast.error('Không thể tải thông tin so sánh sản phẩm');
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchCompareData();
    return () => {
      isMounted = false;
    };
  }, [idsStr, syncCompare]);

  const loadAllProducts = async () => {
    if (allProducts.length > 0) return;
    setLoadingAllProducts(true);
    try {
      const res = await api.get('/products?limit=100');
      if (res.data?.success) {
        setAllProducts(res.data.data || []);
      }
    } catch (err) {
      console.error('Error fetching all products for compare:', err);
    } finally {
      setLoadingAllProducts(false);
    }
  };

  const openCompareSelectModal = () => {
    setSelectedModalProducts([...products]);
    setIsModalOpen(true);
    loadAllProducts();
    document.body.style.overflow = 'hidden';
  };

  const closeCompareSelectModal = () => {
    setIsModalOpen(false);
    document.body.style.overflow = '';
  };

  useEffect(() => {
    if (!isModalOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') closeCompareSelectModal();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isModalOpen]);

  const removeCompareItem = (id) => {
    const numericId = Number(id);
    const updated = products.filter((p) => Number(p.MaSanPham) !== numericId);
    setProducts(updated);

    const syncedLocal = updated.map((p) => ({
      id: p.MaSanPham,
      name: p.TenSanPham,
      img: p.Anh,
      price: p.Gia,
    }));
    syncCompare(syncedLocal);

    if (updated.length > 0) {
      setSearchParams({ ids: updated.map((p) => p.MaSanPham).join(',') });
    } else {
      setSearchParams({});
    }
    toast.success('Đã bỏ sản phẩm khỏi danh sách so sánh');
  };

  const handleAddToCart = async (product) => {
    if (!isAuthenticated) {
      const pendingCart = {
        MaSanPham: product.MaSanPham,
        MaBienThe: product.MaBienThe || null,
        SoLuong: 1,
        DungLuong: product.DungLuong || null,
        MauSac: product.MauSac || null,
        TenSanPham: product.TenSanPham,
        action: 'add_to_cart',
        returnUrl: window.location.pathname + window.location.search,
      };
      localStorage.setItem('smartzone_pending_cart', JSON.stringify(pendingCart));
      sessionStorage.removeItem('cart_action_intent');
      toast('Vui lòng đăng nhập để tiếp tục', { icon: '🔐', id: 'login-required', duration: 2500 });
      navigate('/login');
      return;
    }

    try {
      const result = await addToCart(product.MaSanPham, 1);
      if (result.success) {
        toast.success(`Đã thêm "${product.TenSanPham}" vào giỏ hàng!`);
      } else {
        toast.error(result.message || 'Không thể thêm vào giỏ hàng.');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể thêm vào giỏ hàng.');
    }
  };

  const { specsData, allGroups } = useMemo(() => {
    const data = {};
    const groups = {};

    specs.forEach((row) => {
      const pid = row.MaSanPham;
      const nhom = row.NhomThongSo || 'Chung';
      const key = row.TenThongSo;
      const val = row.GiaTri;

      if (!data[pid]) data[pid] = {};
      if (!data[pid][nhom]) data[pid][nhom] = {};
      data[pid][nhom][key] = val;

      if (!groups[nhom]) groups[nhom] = [];
      if (!groups[nhom].includes(key)) {
        groups[nhom].push(key);
      }
    });

    return { specsData: data, allGroups: groups };
  }, [specs]);

  const normalizeSpecVal = (rawVal) => {
    const trimmed = rawVal == null ? '' : String(rawVal).trim();
    return trimmed && trimmed !== '-' ? String(rawVal) : EMPTY_SPEC_TEXT;
  };

  const getHighlightVal = (product, searchKeys) => {
    const pid = product.MaSanPham;
    const pSpecs = specsData[pid];
    if (!pSpecs) return EMPTY_SPEC_TEXT;

    for (const sKey of searchKeys) {
      const sKeyLower = sKey.toLowerCase();
      for (const nhom of Object.keys(pSpecs)) {
        for (const [k, v] of Object.entries(pSpecs[nhom])) {
          if (k.toLowerCase() === sKeyLower) {
            return normalizeSpecVal(v);
          }
        }
      }
    }
    return EMPTY_SPEC_TEXT;
  };

  const formatVND = (price) =>
    new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(price || 0);

  const toggleGroup = (nhom) => {
    setCollapsedGroups((prev) => ({
      ...prev,
      [nhom]: !prev[nhom],
    }));
  };

  const scrollToSection = (sectionRef, tabName) => {
    setActiveTab(tabName);
    if (!sectionRef.current) return;

    const stickyTop = window.innerWidth >= 768 ? 106 : 114;

    if (tabName === 'highlight' && stickySentinelRef.current) {
      const sentinelTop = stickySentinelRef.current.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({
        top: Math.max(0, sentinelTop - stickyTop - 8),
        behavior: 'smooth',
      });
      return;
    }

    const barHeight = stickyBarRef.current ? stickyBarRef.current.offsetHeight : 60;
    const sectionTop = sectionRef.current.getBoundingClientRect().top + window.scrollY;
    const targetTop = Math.max(0, sectionTop - stickyTop - barHeight - 12);

    window.scrollTo({
      top: targetTop,
      behavior: 'smooth',
    });
  };

  const toggleSelectModalProduct = (prod) => {
    const existsIndex = selectedModalProducts.findIndex((p) => p.MaSanPham === prod.MaSanPham);
    if (existsIndex > -1) {
      setSelectedModalProducts((prev) => prev.filter((p) => p.MaSanPham !== prod.MaSanPham));
    } else {
      if (selectedModalProducts.length >= 3) {
        toast.error('Chỉ có thể so sánh tối đa 3 sản phẩm!');
        return;
      }
      setSelectedModalProducts((prev) => [...prev, prod]);
    }
  };

  const clearModalSelection = () => {
    setSelectedModalProducts([]);
  };

  const submitModalCompare = () => {
    if (selectedModalProducts.length < 2) {
      toast.error('Vui lòng chọn ít nhất 2 sản phẩm!');
      return;
    }
    const ids = selectedModalProducts.map((p) => p.MaSanPham).join(',');
    setSearchParams({ ids });

    const synced = selectedModalProducts.map((p) => ({
      id: p.MaSanPham,
      name: p.TenSanPham,
      img: p.Anh,
      price: p.Gia,
    }));
    syncCompare(synced);
    closeCompareSelectModal();
  };

  const filteredModalProducts = useMemo(() => {
    const query = modalSearch.trim().toLowerCase();
    if (!query) return allProducts;
    return allProducts.filter((p) => p.TenSanPham.toLowerCase().includes(query));
  }, [allProducts, modalSearch]);

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      <Navbar />

      <main className="w-full flex-1">
        <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 pt-5 pb-14 space-y-6">
          {/* ── Breadcrumb ── */}
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-ink-muted">
            <Link
              to="/"
              className="hover:text-brand-700 transition-colors inline-flex items-center gap-1 font-medium"
            >
              <Home className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Trang chủ</span>
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
            <span className="text-ink font-semibold">So sánh sản phẩm</span>
          </nav>

          {/* ── Page Header ── */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
              So sánh sản phẩm
            </h1>
            <button
              type="button"
              onClick={openCompareSelectModal}
              className="inline-flex items-center justify-center gap-2 px-4 h-10 rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-xs font-semibold transition-colors cursor-pointer self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Chọn thiết bị so sánh</span>
            </button>
          </div>

          {/* ── 3 Product Slots Container ── */}
          <div className="bg-surface-card border border-line rounded-2xl overflow-hidden">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-px bg-line-subtle">
              {[0, 1, 2].map((i) => {
                const p = products[i];

                if (p) {
                  return (
                    <div
                      key={p.MaSanPham}
                      className="bg-surface-card flex items-center p-4 sm:p-5 relative gap-4 min-h-[164px]"
                    >
                      <button
                        type="button"
                        onClick={() => removeCompareItem(p.MaSanPham)}
                        className="absolute top-3 right-3 w-7 h-7 rounded-lg text-ink-subtle hover:text-status-danger-text hover:bg-status-danger-bg flex items-center justify-center transition-colors cursor-pointer"
                        title="Xóa khỏi so sánh"
                        aria-label={`Xóa ${p.TenSanPham} khỏi so sánh`}
                      >
                        <X className="w-4 h-4" aria-hidden="true" />
                      </button>

                      <div className="w-24 h-24 sm:w-28 sm:h-28 shrink-0 flex items-center justify-center p-2 bg-white rounded-xl border border-line-subtle">
                        <img
                          src={p.Anh || '/assets/images/placeholder.jpg'}
                          alt={p.TenSanPham}
                          className="max-w-full max-h-full object-contain"
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src =
                              'https://images.unsplash.com/photo-1598327105666-5b89351aff97?w=500&auto=format&fit=crop&q=80';
                          }}
                        />
                      </div>

                      <div className="flex flex-col flex-1 gap-2 min-w-0 pr-5">
                        <Link
                          to={`/products/${p.MaSanPham}`}
                          className="font-display line-clamp-2 text-ink font-bold text-sm hover:text-brand-700 transition-colors leading-snug"
                          title={p.TenSanPham}
                        >
                          {p.TenSanPham}
                        </Link>
                        <div className="font-display text-accent-600 font-extrabold text-base tabular-nums">
                          {formatVND(p.Gia)}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleAddToCart(p)}
                          className="inline-flex items-center gap-1.5 bg-brand-700 hover:bg-brand-800 text-white font-semibold text-xs px-3 h-8 rounded-lg transition-colors w-max cursor-pointer"
                        >
                          <ShoppingCart className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Thêm vào giỏ</span>
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <button
                    key={`empty-slot-${i}`}
                    type="button"
                    onClick={openCompareSelectModal}
                    className="bg-surface-card hover:bg-canvas flex flex-col items-center justify-center p-5 cursor-pointer min-h-[164px] transition-colors group"
                  >
                    <div className="border-2 border-dashed border-line-strong group-hover:border-brand-500 rounded-2xl w-16 h-16 flex items-center justify-center text-ink-subtle group-hover:text-brand-700 transition-colors">
                      <Plus className="w-6 h-6" aria-hidden="true" />
                    </div>
                    <p className="text-brand-700 font-semibold text-xs mt-3">
                      Chọn sản phẩm so sánh
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* ── Comparison Content ── */}
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 text-center bg-surface-card border border-line rounded-2xl">
              <Loader2 className="w-8 h-8 text-brand-700 animate-spin mb-3" aria-hidden="true" />
              <p className="text-ink-muted text-sm font-medium">Đang tải dữ liệu so sánh...</p>
            </div>
          ) : products.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 px-4 text-center bg-surface-card border border-line rounded-2xl">
              <img
                src="/assets/images/empty_compare.png"
                alt="Chưa có sản phẩm so sánh"
                className="w-40 h-auto object-contain"
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = '/assets/empty-cart.png';
                }}
              />
              <h2 className="font-display text-base font-bold text-ink mt-4">
                Chưa có sản phẩm nào để so sánh
              </h2>
              <p className="text-xs text-ink-muted mt-1 max-w-sm">
                Chọn ít nhất 2 mẫu điện thoại để xem bảng đối chiếu thông số chi tiết.
              </p>
              <button
                type="button"
                onClick={openCompareSelectModal}
                className="mt-4 inline-flex items-center gap-1.5 px-5 h-10 rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <Scale className="w-4 h-4" aria-hidden="true" />
                <span>Bắt đầu chọn sản phẩm</span>
              </button>
            </div>
          ) : Object.keys(allGroups).length === 0 ? (
            <div className="p-8 text-center text-ink-muted bg-surface-card border border-line rounded-2xl text-sm">
              Chưa có thông số kỹ thuật chi tiết cho các sản phẩm này.
            </div>
          ) : (
            <>
              {/* Sentinel đo vị trí bắt đầu sticky khớp chiều cao Navbar */}
              <div ref={stickySentinelRef} aria-hidden="true" className="h-px w-full -mb-6 pointer-events-none" />

              {/* Sticky Tab Menu & Diff Toggle (căn dưới Navbar 98px/106px) */}
              <div
                ref={stickyBarRef}
                className={`sticky top-[114px] md:top-[106px] z-30 bg-surface-card rounded-2xl px-4 py-2.5 transition-shadow duration-300 ease-smooth ${
                  isSticky
                    ? 'border border-line-strong shadow-card'
                    : 'border border-line shadow-2xs'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 w-full">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => scrollToSection(highlightSectionRef, 'highlight')}
                      className={`px-3.5 py-2 text-xs sm:text-sm font-semibold cursor-pointer border-b-2 transition-colors ${
                        activeTab === 'highlight'
                          ? 'text-brand-700 border-brand-700'
                          : 'text-ink-muted border-transparent hover:text-ink'
                      }`}
                    >
                      Thông số nổi bật
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollToSection(detailSectionRef, 'detail')}
                      className={`px-3.5 py-2 text-xs sm:text-sm font-semibold cursor-pointer border-b-2 transition-colors ${
                        activeTab === 'detail'
                          ? 'text-brand-700 border-brand-700'
                          : 'text-ink-muted border-transparent hover:text-ink'
                      }`}
                    >
                      Thông tin chi tiết
                    </button>
                  </div>

                  <label className="inline-flex items-center gap-2 text-ink font-semibold cursor-pointer select-none py-1.5 px-2.5 rounded-xl hover:bg-canvas text-xs sm:text-sm">
                    <input
                      type="checkbox"
                      checked={diffOnly}
                      onChange={(e) => setDiffOnly(e.target.checked)}
                      className="w-4 h-4 accent-brand-700 cursor-pointer rounded"
                    />
                    <span>Chỉ xem điểm khác biệt</span>
                  </label>
                </div>

                {isSticky && products.length > 0 && (
                  <div className="hidden sm:flex flex-row w-full pt-2.5 mt-2 border-t border-line-subtle items-center animate-fade-in">
                    <div className="w-1/4 pr-4 font-semibold text-xs text-ink-subtle shrink-0">
                      Thiết bị đang so sánh
                    </div>
                    <div className="w-3/4 flex flex-row gap-3">
                      {products.map((p) => (
                        <div key={p.MaSanPham} className="flex-1 flex items-center gap-2 min-w-0">
                          <img
                            src={p.Anh || '/assets/images/placeholder.jpg'}
                            alt={p.TenSanPham}
                            className="w-7 h-7 object-contain rounded-lg bg-white shrink-0 p-0.5"
                          />
                          <span className="text-xs font-bold text-ink truncate">
                            {p.TenSanPham}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* 1. Highlight Section */}
              <div
                ref={highlightSectionRef}
                id="highlight-section"
                className="bg-surface-card border border-brand-200 rounded-2xl overflow-hidden scroll-mt-56 md:scroll-mt-52"
              >
                <div className="flex items-center gap-2 px-5 py-3.5 bg-brand-700 text-white">
                  <Zap className="w-5 h-5" aria-hidden="true" />
                  <h2 className="font-display font-bold text-base sm:text-lg text-white">
                    Thông số nổi bật
                  </h2>
                </div>

                <div className="overflow-x-auto p-4 sm:p-5">
                  <div
                    className={`divide-y divide-line-subtle ${
                      products.length > 2 ? 'min-w-[580px] md:min-w-0' : 'min-w-[440px] md:min-w-0'
                    }`}
                  >
                    <div className="flex md:hidden flex-row w-full pb-2.5 mb-2 border-b border-line">
                      <div className="w-1/4 shrink-0 pr-3 font-semibold text-xs text-ink-subtle">
                        Sản phẩm
                      </div>
                      <div className="w-3/4 flex flex-row gap-3">
                        {products.map((p) => (
                          <div key={p.MaSanPham} className="flex-1 flex items-center gap-1.5 min-w-0">
                            <img
                              src={p.Anh || '/assets/images/placeholder.jpg'}
                              alt={p.TenSanPham}
                              className="w-6 h-6 object-contain rounded shrink-0 bg-white"
                            />
                            <span className="text-xs font-bold text-ink truncate" title={p.TenSanPham}>
                              {p.TenSanPham}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {HIGHLIGHTS_CONFIG.map(({ label, searchKeys }) => {
                      const values = products.map((p) => getHighlightVal(p, searchKeys));
                      const isAllSame =
                        values.length > 1 &&
                        values.every(
                          (v) =>
                            (v || '').trim().toLowerCase() ===
                            (values[0] || '').trim().toLowerCase()
                        );

                      if (diffOnly && isAllSame) return null;

                      return (
                        <div
                          key={label}
                          className="flex flex-row w-full py-3 text-xs sm:text-sm items-start"
                        >
                          <div className="w-1/4 text-ink-muted font-semibold pr-4 shrink-0">
                            {label}
                          </div>
                          <div className="w-3/4 flex flex-row gap-3">
                            {values.map((val, idx) => {
                              const displayVal = normalizeSpecVal(val);
                              const isMissing = displayVal === EMPTY_SPEC_TEXT;
                              return (
                                <div
                                  key={idx}
                                  className={`flex-1 whitespace-pre-line leading-relaxed ${
                                    isMissing
                                      ? 'text-ink-muted italic font-normal'
                                      : 'text-ink font-medium'
                                  }`}
                                >
                                  {displayVal}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div ref={detailSectionRef} id="detail-section" className="scroll-mt-56 md:scroll-mt-52 space-y-4">
                {Object.entries(allGroups).map(([nhom, keys]) => {
                  const isCollapsed = Boolean(collapsedGroups[nhom]);

                  const visibleKeys = keys.filter((key) => {
                    if (!diffOnly) return true;
                    const vals = products.map((p) =>
                      normalizeSpecVal(specsData[p.MaSanPham]?.[nhom]?.[key])
                    );
                    const isAllSame =
                      vals.length > 1 &&
                      vals.every(
                        (v) =>
                          (v || '').trim().toLowerCase() === (vals[0] || '').trim().toLowerCase()
                      );
                    return !isAllSame;
                  });

                  if (diffOnly && visibleKeys.length === 0) return null;

                  return (
                    <div
                      key={nhom}
                      className="border border-line rounded-2xl overflow-hidden bg-surface-card"
                    >
                      <button
                        type="button"
                        onClick={() => toggleGroup(nhom)}
                        className="w-full flex items-center justify-between px-5 py-3.5 bg-surface-subtle/70 hover:bg-surface-subtle cursor-pointer border-b border-line-subtle transition-colors text-left"
                      >
                        <h3 className="font-display text-sm sm:text-base font-bold text-ink">
                          {nhom}
                        </h3>
                        <ChevronDown
                          className={`w-5 h-5 text-ink-muted transition-transform duration-200 ${
                            isCollapsed ? '-rotate-90' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>

                      {!isCollapsed && (
                        <div className="overflow-x-auto px-4 sm:px-5 py-2">
                          <div
                            className={`divide-y divide-line-subtle ${
                              products.length > 2
                                ? 'min-w-[580px] md:min-w-0'
                                : 'min-w-[440px] md:min-w-0'
                            }`}
                          >
                            {visibleKeys.map((key) => (
                              <div
                                key={key}
                                className="flex flex-row w-full py-3 text-xs sm:text-sm items-start"
                              >
                                <div className="w-1/4 text-ink-muted font-medium pr-4 shrink-0">
                                  {key}
                                </div>
                                <div className="w-3/4 flex flex-row gap-3">
                                  {products.map((p) => {
                                    const displayVal = normalizeSpecVal(
                                      specsData[p.MaSanPham]?.[nhom]?.[key]
                                    );
                                    const isMissing = displayVal === EMPTY_SPEC_TEXT;
                                    return (
                                      <div
                                        key={p.MaSanPham}
                                        className={`flex-1 whitespace-pre-line leading-relaxed ${
                                          isMissing
                                            ? 'text-ink-muted italic font-normal'
                                            : 'text-ink font-medium'
                                        }`}
                                      >
                                        {displayVal}
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </main>

      {/* ── Compare Select Modal / Drawer (Giao diện cũ theo yêu cầu, animation 500ms mượt mà) ── */}
      {createPortal(
        <>
          <div
            id="compareSelectOverlay"
            onClick={closeCompareSelectModal}
            aria-hidden="true"
            className={`fixed inset-0 bg-black/40 z-[1100] transition-opacity duration-500 ease-smooth ${
              isModalOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
            }`}
          />

          <div
            id="compareSelectSidebar"
            role="dialog"
            aria-modal="true"
            aria-label="Chọn sản phẩm so sánh"
            className={`fixed top-0 bottom-0 right-0 h-full w-full max-w-[600px] bg-white shadow-2xl z-[1101] transition-transform duration-500 ease-smooth flex flex-col overflow-hidden ${
              isModalOpen ? 'translate-x-0' : 'translate-x-full'
            }`}
          >
            {/* Header */}
            <div className="border-b border-gray-200 px-5 py-3 flex justify-between items-center bg-white shrink-0">
              <p className="text-[#090d14] text-lg font-semibold m-0">Chọn sản phẩm so sánh</p>
              <button
                type="button"
                onClick={closeCompareSelectModal}
                aria-label="Đóng"
                className="text-gray-400 hover:text-gray-700 transition-colors p-1 cursor-pointer"
              >
                <X className="w-6 h-6" aria-hidden="true" />
              </button>
            </div>

            {/* Search Bar */}
            <div className="bg-white p-3 border-b border-gray-100 shrink-0">
              <div className="relative w-full">
                <input
                  type="text"
                  id="compareSearchInput"
                  value={modalSearch}
                  onChange={(e) => setModalSearch(e.target.value)}
                  placeholder="Tìm kiếm sản phẩm..."
                  className="w-full h-10 pl-4 pr-20 rounded-full border border-gray-200 focus:border-blue-500 focus:outline-none text-sm text-[#090d14]"
                />
                {modalSearch && (
                  <button
                    type="button"
                    onClick={() => setModalSearch('')}
                    aria-label="Xóa từ khóa"
                    className="absolute right-10 top-2.5 text-gray-400 hover:text-gray-600 cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
                <Search
                  className="absolute right-3.5 top-2.5 w-5 h-5 text-gray-400 pointer-events-none"
                  aria-hidden="true"
                />
              </div>
            </div>

            {/* Scrollable Product List */}
            <div
              id="compareProductList"
              className="flex-1 overflow-y-auto p-3 flex flex-col gap-3 bg-[#F2F5F6]"
              style={{ paddingBottom: '220px' }}
            >
              {loadingAllProducts ? (
                <div className="p-8 text-center text-gray-500 text-sm">Đang tải sản phẩm...</div>
              ) : filteredModalProducts.length === 0 ? (
                <div className="p-8 text-center text-gray-400 text-sm">
                  Không tìm thấy sản phẩm nào
                </div>
              ) : (
                filteredModalProducts.map((p) => {
                  const isSelected = selectedModalProducts.some(
                    (sp) => sp.MaSanPham === p.MaSanPham
                  );

                  return (
                    <div
                      key={p.MaSanPham}
                      className="bg-white rounded-xl flex gap-2 p-3 shadow-sm border border-gray-100"
                    >
                      <div className="w-24 h-24 shrink-0 p-1 flex items-center justify-center">
                        <img
                          src={p.Anh || '/assets/images/placeholder.jpg'}
                          alt={p.TenSanPham}
                          className="max-w-full max-h-full object-contain"
                        />
                      </div>

                      <div className="flex flex-col flex-1 gap-1.5 py-1 justify-between min-w-0">
                        <div>
                          <div className="text-[#090d14] font-medium text-sm line-clamp-2">
                            {p.TenSanPham}
                          </div>
                          <div className="text-[#dc2626] font-semibold text-sm tabular-nums mt-0.5">
                            {formatVND(p.Gia)}
                          </div>
                        </div>

                        <div className="flex justify-end pt-1">
                          {isSelected ? (
                            <button
                              type="button"
                              onClick={() => toggleSelectModalProduct(p)}
                              className="flex items-center text-emerald-600 font-medium text-xs bg-emerald-50 px-2.5 py-1.5 rounded-lg gap-1 border border-emerald-200 hover:bg-emerald-100 transition-colors cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Đã thêm vào so sánh</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => toggleSelectModalProduct(p)}
                              className="flex items-center font-medium text-xs text-[#1250dc] bg-blue-50 px-2.5 py-1.5 rounded-lg gap-1 border border-blue-200 hover:bg-blue-100 transition-colors cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Thêm vào so sánh</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Modal Bottom Bar */}
            <div
              id="compareSelectBottomBar"
              className={`absolute bottom-0 left-0 w-full z-[1102] transition-transform duration-500 ease-smooth ${
                isModalOpen ? 'translate-y-0' : 'translate-y-full'
              }`}
            >
              <div className="bg-[#090d14]/90 rounded-t-2xl flex flex-col gap-3 p-4 pb-6 backdrop-blur-md">
                {/* 3 Selected Slots */}
                <div className="grid grid-cols-3 gap-2 h-20">
                  {[0, 1, 2].map((i) => {
                    const sp = selectedModalProducts[i];
                    if (sp) {
                      return (
                        <div
                          key={sp.MaSanPham}
                          className="bg-white rounded-lg p-2 relative h-full flex items-center gap-1.5 shadow-sm"
                        >
                          <button
                            type="button"
                            onClick={() => toggleSelectModalProduct(sp)}
                            className="absolute -top-1.5 -right-1.5 bg-[#ef4444] text-white w-5 h-5 rounded-full flex items-center justify-center border border-white z-10 shadow-sm hover:scale-110 transition-transform cursor-pointer"
                            title="Xóa"
                            aria-label={`Bỏ chọn ${sp.TenSanPham}`}
                          >
                            <X className="w-3 h-3" aria-hidden="true" />
                          </button>
                          <img
                            src={sp.Anh || '/assets/images/placeholder.jpg'}
                            alt={sp.TenSanPham}
                            className="w-10 h-10 object-contain shrink-0"
                          />
                          <span className="text-[#090d14] text-xs font-medium line-clamp-2 leading-tight">
                            {sp.TenSanPham}
                          </span>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={`modal-slot-${i}`}
                        className="bg-white/10 border border-gray-400/40 rounded-lg text-white/80 flex flex-col text-xs items-center justify-center p-2 text-center"
                      >
                        Sản phẩm {i + 1}
                      </div>
                    );
                  })}
                </div>

                {/* Bottom Actions */}
                <div className="flex items-center gap-2 w-full">
                  <button
                    type="button"
                    onClick={clearModalSelection}
                    disabled={selectedModalProducts.length === 0}
                    className={`rounded-lg font-medium px-3 h-11 text-center text-sm transition-colors ${
                      selectedModalProducts.length === 0
                        ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                        : 'bg-white text-slate-800 hover:bg-gray-100 cursor-pointer'
                    }`}
                    style={{ width: '100px' }}
                  >
                    Xóa tất cả
                  </button>

                  <button
                    type="button"
                    onClick={submitModalCompare}
                    disabled={selectedModalProducts.length < 2}
                    className={`flex-1 rounded-lg font-medium px-4 h-11 text-center text-sm transition-all ${
                      selectedModalProducts.length < 2
                        ? 'bg-gray-400 text-gray-200 cursor-not-allowed'
                        : 'bg-[#dc2626] hover:bg-red-700 text-white cursor-pointer shadow-md'
                    }`}
                  >
                    So sánh ngay
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>,
        document.body
      )}

      <Footer />
    </div>
  );
};

export default ComparePage;
