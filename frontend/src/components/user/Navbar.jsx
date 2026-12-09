import React, { useState, useEffect, useRef } from 'react';
import ReactDOM from 'react-dom';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  Search,
  X,
  ShoppingCart,
  Ticket,
  User,
  ChevronDown,
  ChevronRight,
  Menu,
  LogOut,
  LogIn,
  UserPlus,
  Home,
  Smartphone,
  LayoutGrid,
  LayoutDashboard,
  Package,
  Store,
  Truck,
  ClipboardList,
  Phone,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import SearchDropdown from './SearchDropdown';
import NotificationBell from '../common/NotificationBell';

const STORAGE_KEY = 'search_history';

const Navbar = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAuthenticated, isAdmin, isWarehouse, isSupplier, isShipper, logout } = useAuth();
  const { totalCartCount } = useCart();
  const isVouchersActive = location.pathname.startsWith('/vouchers');
  const isCartActive = location.pathname.startsWith('/cart');
  const canViewInternalNotifications =
    isAuthenticated && (isAdmin || isWarehouse || isSupplier || isShipper);

  // Search State
  const [searchTerm, setSearchTerm] = useState('');
  const [searchHistory, setSearchHistory] = useState([]);
  const [suggestions, setSuggestions] = useState([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  // UI State
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [logoError, setLogoError] = useState(false);

  // Categories State
  const [categories, setCategories] = useState([]);
  const [categoriesLoading, setCategoriesLoading] = useState(false);

  const desktopSearchRef = useRef(null);
  const mobileSearchRef = useRef(null);
  const userMenuRef = useRef(null);

  // 1. Tải lịch sử từ khóa tìm kiếm từ localStorage khi mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) setSearchHistory(parsed);
      }
    } catch (e) {
      console.error('Lỗi khi đọc search history:', e);
    }
  }, []);

  // 1b. Fetch danh mục sản phẩm từ API
  useEffect(() => {
    const fetchCategories = async () => {
      setCategoriesLoading(true);
      try {
        const res = await api.get('/categories');
        if (res.data?.success && Array.isArray(res.data.data)) {
          setCategories(res.data.data);
        }
      } catch (err) {
        try {
          const res2 = await api.get('/products/categories');
          if (res2.data?.success && Array.isArray(res2.data.data)) {
            setCategories(res2.data.data);
          }
        } catch {
          console.error('Lỗi khi tải danh mục sản phẩm:', err);
        }
      } finally {
        setCategoriesLoading(false);
      }
    };
    fetchCategories();
  }, []);

  // 2. Debounce 350ms khi gõ từ khóa -> gọi API /search/suggest
  useEffect(() => {
    const trimmed = searchTerm.trim();
    if (!trimmed) {
      setSuggestions([]);
      setLoadingSuggestions(false);
      return;
    }
    setLoadingSuggestions(true);
    const timer = setTimeout(async () => {
      try {
        const res = await api.get('/search/suggest', { params: { q: trimmed } });
        if (res.data?.success) {
          setSuggestions(res.data.data || []);
        }
      } catch (err) {
        console.error('Lỗi gợi ý tìm kiếm:', err);
      } finally {
        setLoadingSuggestions(false);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [searchTerm]);

  // 3. Khoá scroll body khi drawer mở (hoạt động cả iOS Safari)
  useEffect(() => {
    if (isMobileDrawerOpen) {
      const scrollY = window.scrollY;
      const body = document.body;
      body.style.position = 'fixed';
      body.style.top = `-${scrollY}px`;
      body.style.left = '0';
      body.style.right = '0';
      body.style.overflow = 'hidden';

      const handleEsc = (e) => {
        if (e.key === 'Escape') setIsMobileDrawerOpen(false);
      };
      document.addEventListener('keydown', handleEsc);
      return () => {
        document.removeEventListener('keydown', handleEsc);
        const savedScrollY = Math.abs(parseInt(body.style.top || '0', 10));
        body.style.position = '';
        body.style.top = '';
        body.style.left = '';
        body.style.right = '';
        body.style.overflow = '';
        if (savedScrollY) window.scrollTo(0, savedScrollY);
      };
    }
    return undefined;
  }, [isMobileDrawerOpen]);

  // 4. Click ngoài dropdown để đóng
  useEffect(() => {
    const handleClickOutside = (e) => {
      const clickedDesktopSearch =
        desktopSearchRef.current && desktopSearchRef.current.contains(e.target);
      const clickedMobileSearch =
        mobileSearchRef.current && mobileSearchRef.current.contains(e.target);
      if (!clickedDesktopSearch && !clickedMobileSearch) {
        setIsDropdownOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setIsUserMenuOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsDropdownOpen(false);
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // 5. Lưu lịch sử tìm kiếm
  const saveSearchHistory = (keyword) => {
    if (!keyword) return;
    setSearchHistory((prev) => {
      const filtered = prev.filter((item) => item.toLowerCase() !== keyword.toLowerCase());
      const updated = [keyword, ...filtered].slice(0, 8);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch {}
      return updated;
    });
  };

  const handleRemoveHistoryItem = (keyword) => {
    setSearchHistory((prev) => {
      const updated = prev.filter((item) => item !== keyword);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch {}
      return updated;
    });
  };

  const handleClearAllHistory = () => {
    setSearchHistory([]);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {}
  };

  // 6. Thực hiện Tìm kiếm
  const executeSearch = (query) => {
    const targetQuery = query !== undefined ? query : searchTerm;
    const trimmed = targetQuery.trim();
    if (trimmed) {
      saveSearchHistory(trimmed);
      setSearchTerm(trimmed);
      setIsDropdownOpen(false);
      navigate(`/products?search=${encodeURIComponent(trimmed)}`);
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    executeSearch(searchTerm);
  };

  const handleSelectKeyword = (keyword, productId) => {
    saveSearchHistory(keyword);
    setSearchTerm(keyword);
    setIsDropdownOpen(false);
    if (!productId) {
      navigate(`/products?search=${encodeURIComponent(keyword)}`);
    }
  };

  // Đóng drawer và điều hướng
  const handleDrawerNavigate = (path) => {
    setIsMobileDrawerOpen(false);
    navigate(path);
  };

  // Đóng drawer và đăng xuất
  const handleDrawerLogout = () => {
    setIsMobileDrawerOpen(false);
    logout();
  };

  const displayName = user?.HoTen || user?.TaiKhoan || 'Khách hàng';
  const avatarLetter = displayName.charAt(0).toUpperCase() || 'U';

  return (
    <>
      <header className="sticky top-0 w-full z-40 bg-surface-card border-b border-line">
        {/* ── Top Utility Bar (Desktop) ── */}
        <div className="hidden md:block bg-surface-subtle border-b border-line-subtle text-xs text-ink-muted">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-8 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0 truncate">
              <span className="inline-flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-brand-700 shrink-0" aria-hidden="true" />
                <span>
                  Tổng đài:{' '}
                  <strong className="font-semibold text-ink tabular-nums">1900 6868</strong>
                </span>
              </span>
              <span className="text-line-strong" aria-hidden="true">
                |
              </span>
              <span className="truncate">Thu cũ đổi mới · Trả góp 0%</span>
            </div>

            <div className="flex items-center gap-4 shrink-0">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-brand-700 shrink-0" aria-hidden="true" />
                <span>Chính hãng 100%</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-status-success-strong shrink-0" aria-hidden="true" />
                <span>Giao hàng toàn quốc</span>
              </span>
            </div>
          </div>
        </div>

        {/* ══════════════════════════════════════════════════════
            DESKTOP NAVBAR (≥ 768px)
        ══════════════════════════════════════════════════════ */}
        <div className="hidden md:flex h-16 max-w-7xl mx-auto px-4 sm:px-6 items-center justify-between gap-5">
          {/* 1. Brand Logo */}
          <Link to="/" className="flex items-center gap-2.5 shrink-0 group">
            <div className="w-9 h-9 rounded-xl bg-surface-subtle border border-line flex items-center justify-center overflow-hidden p-1 shrink-0">
              {!logoError ? (
                <img
                  alt="SmartZone Logo"
                  className="w-full h-full object-contain"
                  src="/assets/logo.png"
                  onError={() => setLogoError(true)}
                />
              ) : (
                <Smartphone className="w-5 h-5 text-brand-700" aria-hidden="true" />
              )}
            </div>
            <span className="font-display text-lg font-extrabold text-ink tracking-tight leading-none">
              Smart<span className="text-brand-700">Zone</span>
            </span>
          </Link>

          {/* 2. Smart Search Bar */}
          <div className="flex-1 max-w-xl relative" ref={desktopSearchRef}>
            <form onSubmit={handleSearchSubmit} className="relative flex items-center">
              <Search
                className="w-4 h-4 text-ink-subtle absolute left-3.5 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onFocus={() => setIsDropdownOpen(true)}
                aria-label="Tìm kiếm điện thoại, phụ kiện"
                placeholder="Tìm iPhone, Samsung, Xiaomi, phụ kiện..."
                className="w-full h-10 pl-10 pr-28 bg-canvas border border-line-strong rounded-xl text-sm text-ink placeholder:text-ink-subtle focus:bg-surface-card focus:border-brand-600 focus:ring-2 focus:ring-brand-500/20 focus:outline-none transition-colors"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-[84px] w-7 h-7 flex items-center justify-center rounded-lg text-ink-subtle hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
                  title="Xóa tìm kiếm"
                  aria-label="Xóa từ khóa tìm kiếm"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
              <button
                type="submit"
                className="absolute right-1 h-8 px-3.5 bg-brand-700 hover:bg-brand-800 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Tìm kiếm
              </button>
            </form>

            <SearchDropdown
              isOpen={isDropdownOpen}
              onClose={() => setIsDropdownOpen(false)}
              searchTerm={searchTerm}
              history={searchHistory}
              suggestions={suggestions}
              loading={loadingSuggestions}
              onSelectKeyword={handleSelectKeyword}
              onRemoveHistoryItem={handleRemoveHistoryItem}
              onClearAllHistory={handleClearAllHistory}
            />
          </div>

          {/* 3. Right Actions: Voucher, NotificationBell, Cart, Account */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Voucher / Ưu đãi */}
            <Link
              to="/vouchers"
              id="nav-vouchers-link"
              className={`inline-flex items-center gap-1.5 h-10 px-3 rounded-xl text-xs font-semibold whitespace-nowrap border transition-colors ${
                isVouchersActive
                  ? 'bg-accent-600 text-white border-accent-600'
                  : 'bg-accent-50 text-accent-700 border-accent-200 hover:bg-accent-100'
              }`}
              title="Kho mã giảm giá & Freeship"
            >
              <Ticket className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden lg:inline">Ưu đãi / Voucher</span>
              <span className="lg:hidden">Ưu đãi</span>
            </Link>

            {/* Thông báo nội bộ (chỉ hiển thị cho vai trò vận hành: Admin, Kho, NCC, Shipper) */}
            {canViewInternalNotifications && <NotificationBell />}

            {/* Giỏ hàng */}
            <Link
              to="/cart"
              className={`relative inline-flex items-center gap-2 h-10 px-3 rounded-xl text-xs font-semibold border transition-colors ${
                isCartActive
                  ? 'bg-brand-50 text-brand-700 border-brand-300'
                  : 'bg-surface-card text-ink-secondary border-line hover:text-brand-700 hover:border-brand-300 hover:bg-brand-50/60'
              }`}
              title="Giỏ hàng"
            >
              <ShoppingCart className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden lg:inline">Giỏ hàng</span>
              {totalCartCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[19px] h-[19px] px-1 rounded-full bg-accent-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums ring-2 ring-surface-card">
                  {totalCartCount > 99 ? '99+' : totalCartCount}
                </span>
              )}
            </Link>

            <div className="w-px h-6 bg-line mx-0.5" aria-hidden="true" />

            {/* Tài khoản người dùng */}
            {isAuthenticated ? (
              <div className="relative" ref={userMenuRef}>
                <button
                  type="button"
                  onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
                  aria-expanded={isUserMenuOpen}
                  aria-haspopup="menu"
                  className={`flex items-center gap-2 h-10 pl-1.5 pr-2.5 rounded-xl border transition-colors cursor-pointer ${
                    isUserMenuOpen
                      ? 'bg-brand-50 border-brand-300 text-brand-700'
                      : 'bg-surface-card border-line hover:bg-surface-subtle text-ink'
                  }`}
                >
                  <div className="w-7 h-7 rounded-lg bg-brand-700 text-white font-bold text-xs flex items-center justify-center uppercase overflow-hidden shrink-0">
                    {user?.AnhDaiDien ? (
                      <img
                        src={user.AnhDaiDien}
                        alt={displayName}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span>{avatarLetter}</span>
                    )}
                  </div>
                  <div className="hidden xl:flex flex-col text-left leading-tight">
                    <span className="text-[10px] font-medium text-ink-subtle">Tài khoản</span>
                    <span className="text-xs font-bold text-ink max-w-[110px] truncate">
                      {displayName}
                    </span>
                  </div>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-ink-subtle transition-transform duration-300 ease-smooth ${
                      isUserMenuOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {isUserMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-60 bg-surface-card border border-line rounded-2xl shadow-popover p-1.5 z-50 animate-scale-in"
                  >
                    <div className="px-3 py-2.5 border-b border-line-subtle mb-1">
                      <p className="font-display text-sm font-bold text-ink truncate">
                        {displayName}
                      </p>
                      <p className="text-xs text-ink-muted truncate mt-0.5">
                        {user?.Email || 'Khách hàng SmartZone'}
                      </p>
                    </div>

                    {isAdmin && (
                      <Link
                        to="/admin/dashboard"
                        onClick={() => setIsUserMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-brand-700 hover:bg-brand-50 transition-colors"
                      >
                        <LayoutDashboard className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Trang Quản trị Admin</span>
                      </Link>
                    )}

                    {isWarehouse && !isAdmin && (
                      <Link
                        to="/warehouse/fulfillment"
                        onClick={() => setIsUserMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-brand-700 hover:bg-brand-50 transition-colors"
                      >
                        <Package className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Cổng Kho vận</span>
                      </Link>
                    )}

                    {isSupplier && (
                      <Link
                        to="/supplier/orders"
                        onClick={() => setIsUserMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-status-success-text hover:bg-status-success-bg transition-colors"
                      >
                        <Store className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Cổng Nhà cung cấp</span>
                      </Link>
                    )}

                    {isShipper && (
                      <Link
                        to="/shipper/deliveries"
                        onClick={() => setIsUserMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-accent-700 hover:bg-accent-50 transition-colors"
                      >
                        <Truck className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Cổng Giao hàng (Shipper)</span>
                      </Link>
                    )}

                    <Link
                      to="/user/profile"
                      onClick={() => setIsUserMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-ink-secondary hover:bg-surface-subtle hover:text-ink transition-colors"
                    >
                      <User className="w-4 h-4 text-ink-subtle shrink-0" aria-hidden="true" />
                      <span>Hồ sơ cá nhân</span>
                    </Link>

                    <Link
                      to="/user/orders"
                      onClick={() => setIsUserMenuOpen(false)}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-ink-secondary hover:bg-surface-subtle hover:text-ink transition-colors"
                    >
                      <ClipboardList className="w-4 h-4 text-ink-subtle shrink-0" aria-hidden="true" />
                      <span>Lịch sử đơn hàng</span>
                    </Link>

                    <div className="my-1 border-t border-line-subtle" />

                    <button
                      type="button"
                      onClick={() => {
                        setIsUserMenuOpen(false);
                        logout();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-status-danger-text hover:bg-status-danger-bg transition-colors cursor-pointer"
                    >
                      <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 h-10 px-4 bg-brand-700 hover:bg-brand-800 text-white text-xs font-semibold rounded-xl transition-colors"
              >
                <User className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Đăng nhập</span>
              </Link>
            )}
          </div>
        </div>

        {/* ══════════════════════════════════════════════════════
            MOBILE NAVBAR (< 768px) — 2 HÀNG
            HÀNG 1: Hamburger | Logo (center) | NotificationBell + Cart
            HÀNG 2: Thanh tìm kiếm Full Width
        ══════════════════════════════════════════════════════ */}
        <div className="flex md:hidden flex-col w-full">
          {/* HÀNG 1 */}
          <div className="relative flex items-center justify-between h-14 px-3 w-full">
            <button
              type="button"
              id="mobile-hamburger-btn"
              aria-label="Mở menu điều hướng"
              onClick={() => setIsMobileDrawerOpen(true)}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-ink-secondary hover:bg-surface-subtle transition-colors shrink-0 cursor-pointer"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>

            <Link
              to="/"
              className="absolute left-1/2 -translate-x-1/2 flex items-center gap-2"
              aria-label="SmartZone - Trang chủ"
            >
              <div className="w-7 h-7 rounded-lg bg-surface-subtle border border-line flex items-center justify-center overflow-hidden p-0.5 shrink-0">
                {!logoError ? (
                  <img
                    alt="SmartZone Logo"
                    className="w-full h-full object-contain"
                    src="/assets/logo.png"
                    onError={() => setLogoError(true)}
                  />
                ) : (
                  <Smartphone className="w-4 h-4 text-brand-700" aria-hidden="true" />
                )}
              </div>
              <span className="font-display font-extrabold text-base text-ink tracking-tight leading-none">
                Smart<span className="text-brand-700">Zone</span>
              </span>
            </Link>

            <div className="flex items-center gap-1 shrink-0">
              {canViewInternalNotifications && <NotificationBell />}

              <Link
                to="/cart"
                className="relative min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-ink-secondary hover:text-brand-700 hover:bg-surface-subtle transition-colors shrink-0"
                aria-label="Giỏ hàng"
                id="mobile-cart-btn"
              >
                <ShoppingCart className="w-5 h-5" aria-hidden="true" />
                {totalCartCount > 0 && (
                  <span className="absolute top-1 right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-accent-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums ring-2 ring-surface-card">
                    {totalCartCount > 99 ? '99+' : totalCartCount}
                  </span>
                )}
              </Link>
            </div>
          </div>

          {/* HÀNG 2: Thanh tìm kiếm Full Width */}
          <div className="px-3 pb-2.5 relative" ref={mobileSearchRef}>
            <form onSubmit={handleSearchSubmit} className="relative flex items-center">
              <Search
                className="w-4 h-4 text-ink-subtle absolute left-3.5 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="mobile-search-input"
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onFocus={() => setIsDropdownOpen(true)}
                aria-label="Tìm kiếm điện thoại"
                placeholder="Bạn cần tìm điện thoại gì?"
                className="w-full h-10 pl-10 pr-10 bg-canvas border border-line-strong rounded-xl text-sm text-ink placeholder:text-ink-subtle focus:bg-surface-card focus:border-brand-600 focus:ring-2 focus:ring-brand-500/20 focus:outline-none transition-colors"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2 w-7 h-7 flex items-center justify-center rounded-lg text-ink-subtle hover:text-ink transition-colors cursor-pointer"
                  aria-label="Xóa tìm kiếm"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </form>

            <SearchDropdown
              isOpen={isDropdownOpen}
              onClose={() => setIsDropdownOpen(false)}
              searchTerm={searchTerm}
              history={searchHistory}
              suggestions={suggestions}
              loading={loadingSuggestions}
              onSelectKeyword={handleSelectKeyword}
              onRemoveHistoryItem={handleRemoveHistoryItem}
              onClearAllHistory={handleClearAllHistory}
            />
          </div>
        </div>
      </header>

      {/* ══════════════════════════════════════════════════════
          MOBILE DRAWER (Portal)
      ══════════════════════════════════════════════════════ */}
      {ReactDOM.createPortal(
        <>
          {/* Backdrop */}
          <div
            onClick={() => setIsMobileDrawerOpen(false)}
            className={`fixed inset-0 z-[9998] bg-ink/45 transition-opacity duration-300 ease-smooth md:hidden ${
              isMobileDrawerOpen
                ? 'opacity-100 pointer-events-auto'
                : 'opacity-0 pointer-events-none'
            }`}
            aria-hidden="true"
          />

          {/* Drawer Panel */}
          <div
            className={`fixed inset-y-0 right-0 w-[84vw] max-w-[340px] bg-surface-card border-l border-line z-[9999] flex flex-col transition-transform duration-300 ease-smooth md:hidden shadow-modal ${
              isMobileDrawerOpen ? 'translate-x-0' : 'translate-x-full'
            }`}
            role="dialog"
            aria-modal="true"
            aria-label="Menu điều hướng"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 h-14 border-b border-line shrink-0">
              <Link
                to="/"
                onClick={() => setIsMobileDrawerOpen(false)}
                className="flex items-center gap-2"
              >
                <div className="w-7 h-7 rounded-lg bg-surface-subtle border border-line flex items-center justify-center overflow-hidden p-0.5 shrink-0">
                  {!logoError ? (
                    <img
                      alt="SmartZone Logo"
                      className="w-full h-full object-contain"
                      src="/assets/logo.png"
                      onError={() => setLogoError(true)}
                    />
                  ) : (
                    <Smartphone className="w-4 h-4 text-brand-700" aria-hidden="true" />
                  )}
                </div>
                <span className="font-display font-extrabold text-base text-ink tracking-tight leading-none">
                  Smart<span className="text-brand-700">Zone</span>
                </span>
              </Link>

              <button
                type="button"
                id="mobile-drawer-close-btn"
                aria-label="Đóng menu"
                onClick={() => setIsMobileDrawerOpen(false)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto">
              {/* Auth Area */}
              {isAuthenticated ? (
                <div className="bg-canvas border-b border-line-subtle p-4 space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-full bg-brand-700 text-white font-bold text-sm flex items-center justify-center uppercase shrink-0 overflow-hidden">
                      {user?.AnhDaiDien ? (
                        <img
                          src={user.AnhDaiDien}
                          alt={displayName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span>{avatarLetter}</span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-display font-bold text-sm text-ink truncate leading-tight">
                        {displayName}
                      </p>
                      <p className="text-xs text-ink-muted truncate mt-0.5">
                        {user?.Email || 'Khách hàng SmartZone'}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleDrawerNavigate('/user/profile')}
                      className="flex items-center justify-center gap-1.5 min-h-[40px] bg-surface-card rounded-xl border border-line text-ink-secondary text-xs font-semibold hover:bg-brand-50 hover:border-brand-200 hover:text-brand-700 transition-colors cursor-pointer"
                    >
                      <User className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Hồ sơ</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDrawerNavigate('/user/orders')}
                      className="flex items-center justify-center gap-1.5 min-h-[40px] bg-surface-card rounded-xl border border-line text-ink-secondary text-xs font-semibold hover:bg-brand-50 hover:border-brand-200 hover:text-brand-700 transition-colors cursor-pointer"
                    >
                      <ClipboardList className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Đơn hàng</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-4 border-b border-line-subtle bg-canvas space-y-3">
                  <p className="text-xs text-ink-muted leading-relaxed">
                    Đăng nhập để nhận ưu đãi voucher và theo dõi hành trình đơn hàng.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleDrawerNavigate('/login')}
                      className="min-h-[42px] bg-brand-700 hover:bg-brand-800 text-white text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <LogIn className="w-4 h-4" aria-hidden="true" />
                      <span>Đăng nhập</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDrawerNavigate('/register')}
                      className="min-h-[42px] bg-surface-card border border-line-strong text-ink-secondary hover:bg-surface-subtle text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <UserPlus className="w-4 h-4" aria-hidden="true" />
                      <span>Đăng ký</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Primary Navigation */}
              <nav className="p-3 space-y-1" aria-label="Menu điều hướng mobile">
                <p className="px-2.5 pb-1 text-[11px] font-semibold text-ink-subtle">
                  Điều hướng
                </p>

                <button
                  type="button"
                  onClick={() => handleDrawerNavigate('/')}
                  className="w-full flex items-center gap-3 px-3 min-h-[44px] rounded-xl hover:bg-surface-subtle text-ink-secondary hover:text-ink transition-colors text-sm font-medium cursor-pointer"
                >
                  <Home className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                  <span>Trang chủ</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDrawerNavigate('/vouchers')}
                  className={`w-full flex items-center gap-3 px-3 min-h-[44px] rounded-xl transition-colors text-sm font-semibold cursor-pointer ${
                    isVouchersActive
                      ? 'bg-accent-600 text-white'
                      : 'bg-accent-50 hover:bg-accent-100 text-accent-700 border border-accent-200'
                  }`}
                >
                  <Ticket className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Ưu đãi / Voucher</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDrawerNavigate('/cart')}
                  className="w-full flex items-center gap-3 px-3 min-h-[44px] rounded-xl hover:bg-surface-subtle text-ink-secondary hover:text-ink transition-colors text-sm font-medium cursor-pointer"
                >
                  <ShoppingCart className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                  <span>Giỏ hàng</span>
                  {totalCartCount > 0 && (
                    <span className="ml-auto min-w-[20px] h-5 px-1.5 rounded-full bg-accent-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {totalCartCount > 99 ? '99+' : totalCartCount}
                    </span>
                  )}
                </button>

                {isAuthenticated && isAdmin && (
                  <button
                    type="button"
                    onClick={() => handleDrawerNavigate('/admin/dashboard')}
                    className="w-full flex items-center gap-3 px-3 min-h-[44px] rounded-xl hover:bg-brand-50 text-brand-700 transition-colors text-sm font-semibold cursor-pointer"
                  >
                    <LayoutDashboard className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Trang Quản trị Admin</span>
                  </button>
                )}

                {isAuthenticated && isWarehouse && !isAdmin && (
                  <button
                    type="button"
                    onClick={() => handleDrawerNavigate('/warehouse/fulfillment')}
                    className="w-full flex items-center gap-3 px-3 min-h-[44px] rounded-xl hover:bg-brand-50 text-brand-700 transition-colors text-sm font-semibold cursor-pointer"
                  >
                    <Package className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Cổng Kho vận</span>
                  </button>
                )}

                {isAuthenticated && isSupplier && (
                  <button
                    type="button"
                    onClick={() => handleDrawerNavigate('/supplier/orders')}
                    className="w-full flex items-center gap-3 px-3 min-h-[44px] rounded-xl hover:bg-status-success-bg text-status-success-text transition-colors text-sm font-semibold cursor-pointer"
                  >
                    <Store className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Cổng Nhà cung cấp</span>
                  </button>
                )}

                {isAuthenticated && isShipper && (
                  <button
                    type="button"
                    onClick={() => handleDrawerNavigate('/shipper/deliveries')}
                    className="w-full flex items-center gap-3 px-3 min-h-[44px] rounded-xl hover:bg-accent-50 text-accent-700 transition-colors text-sm font-semibold cursor-pointer"
                  >
                    <Truck className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Cổng Giao hàng</span>
                  </button>
                )}
              </nav>

              {/* Categories (API) */}
              <div className="px-3 pb-3 pt-1 border-t border-line-subtle">
                <p className="px-2.5 pt-2 pb-1 text-[11px] font-semibold text-ink-subtle">
                  Danh mục sản phẩm
                </p>

                {categoriesLoading ? (
                  <div className="space-y-1.5 px-1 py-1">
                    {[1, 2, 3, 4].map((i) => (
                      <div key={i} className="flex items-center gap-3 px-2.5 py-2.5 rounded-xl">
                        <div className="w-4 h-4 rounded bg-surface-subtle animate-pulse shrink-0" />
                        <div className="h-3.5 bg-surface-subtle animate-pulse rounded flex-1" />
                      </div>
                    ))}
                  </div>
                ) : categories.length > 0 ? (
                  <div className="space-y-0.5">
                    {categories.map((cat) => (
                      <button
                        key={cat.MaLoaiSanPham}
                        type="button"
                        onClick={() => {
                          setIsMobileDrawerOpen(false);
                          navigate(`/products?category=${cat.MaLoaiSanPham}`);
                        }}
                        className="w-full flex items-center gap-3 px-3 min-h-[42px] rounded-xl hover:bg-surface-subtle transition-colors text-sm font-medium text-ink-secondary hover:text-ink cursor-pointer"
                      >
                        <Smartphone className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                        <span className="truncate">{cat.TenLoaiSanPham}</span>
                        <ChevronRight
                          className="w-4 h-4 text-ink-subtle ml-auto shrink-0"
                          aria-hidden="true"
                        />
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setIsMobileDrawerOpen(false);
                        navigate('/products');
                      }}
                      className="w-full flex items-center gap-3 px-3 min-h-[42px] rounded-xl hover:bg-brand-50 transition-colors text-sm font-semibold text-brand-700 cursor-pointer"
                    >
                      <LayoutGrid className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Tất cả sản phẩm</span>
                      <ChevronRight className="w-4 h-4 ml-auto shrink-0" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileDrawerOpen(false);
                      navigate('/products');
                    }}
                    className="w-full flex items-center gap-3 px-3 min-h-[42px] rounded-xl hover:bg-brand-50 transition-colors text-sm font-semibold text-brand-700 cursor-pointer"
                  >
                    <LayoutGrid className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Xem tất cả sản phẩm</span>
                    <ChevronRight className="w-4 h-4 ml-auto shrink-0" aria-hidden="true" />
                  </button>
                )}
              </div>

              {/* Support Info */}
              <div className="px-4 pt-2 pb-5">
                <div className="bg-canvas rounded-2xl p-3.5 border border-line space-y-2.5">
                  <p className="text-[11px] font-semibold text-ink-subtle">Hỗ trợ khách hàng</p>
                  <a href="tel:19006868" className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-brand-700 text-white flex items-center justify-center shrink-0">
                      <Phone className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="font-display text-sm font-bold text-brand-700 leading-tight tabular-nums">
                        1900 6868
                      </p>
                      <p className="text-[11px] text-ink-muted">8:00 – 21:30 · Miễn phí</p>
                    </div>
                  </a>

                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-status-success-bg text-status-success-strong flex items-center justify-center shrink-0">
                      <MapPin className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-ink">Hệ thống bán lẻ SmartZone</p>
                      <p className="text-[11px] text-ink-muted">Sản phẩm chính hãng toàn quốc</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer Logout */}
            {isAuthenticated && (
              <div className="p-3 border-t border-line bg-surface-card shrink-0">
                <button
                  type="button"
                  onClick={handleDrawerLogout}
                  className="w-full flex items-center justify-center gap-2 min-h-[44px] rounded-xl text-status-danger-text bg-status-danger-bg border border-status-danger-border hover:bg-red-100 font-semibold text-sm transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                  <span>Đăng xuất</span>
                </button>
              </div>
            )}
          </div>
        </>,
        document.body
      )}
    </>
  );
};

export default Navbar;
