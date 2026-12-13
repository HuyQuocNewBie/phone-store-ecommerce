import { useState, useEffect } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import {
  Clock,
  Truck,
  History,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import NotificationBell from '../components/common/NotificationBell';

const SHIPPER_NAV_ITEMS = [
  {
    id: 'pending',
    icon: Clock,
    label: 'Đơn chờ nhận giao',
    path: '/shipper/deliveries?tab=pending',
  },
  {
    id: 'shipping',
    icon: Truck,
    label: 'Đơn đang đi giao',
    path: '/shipper/deliveries?tab=shipping',
  },
  {
    id: 'history',
    icon: History,
    label: 'Lịch sử đã giao',
    path: '/shipper/deliveries?tab=history',
  },
];

const getActiveTabId = (pathname, search) => {
  if (!pathname.startsWith('/shipper/deliveries')) return 'pending';
  const tab = new URLSearchParams(search).get('tab');
  if (tab === 'shipping' || tab === 'delivering') return 'shipping';
  if (tab === 'history') return 'history';
  return 'pending';
};

const ROUTE_META = {
  pending: {
    title: 'Đơn chờ nhận giao',
    badge: 'Shipper',
  },
  shipping: {
    title: 'Đơn đang đi giao',
    badge: 'Shipper',
  },
  history: {
    title: 'Lịch sử đã giao',
    badge: 'Shipper',
  },
};

const resolveAvatarUrl = (url) => {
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

/**
 * ShipperLayout — Cổng giao diện riêng dành cho Nhân viên giao hàng (MaVaiTro = 5)
 */
const ShipperLayout = ({ children }) => {
  const { user, logout } = useAuth();
  const location = useLocation();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const [avatarError, setAvatarError] = useState(false);

  const activeNavId = getActiveTabId(location.pathname, location.search);
  const routeMeta = ROUTE_META[activeNavId] || {
    title: 'Cổng Nhân viên Giao hàng',
    badge: 'Shipper',
  };

  const shipperName = user?.HoTen || user?.TaiKhoan || 'Nhân viên giao hàng';
  const avatarLetter = shipperName[0]?.toUpperCase() || 'S';
  const avatarUrl = resolveAvatarUrl(user?.AnhDaiDien);

  useEffect(() => {
    setAvatarError(false);
  }, [user?.AnhDaiDien]);

  useEffect(() => {
    if (mobileOpen) {
      document.body.style.overflow = 'hidden';
      const handleEsc = (e) => {
        if (e.key === 'Escape') setMobileOpen(false);
      };
      document.addEventListener('keydown', handleEsc);
      return () => {
        document.body.style.overflow = '';
        document.removeEventListener('keydown', handleEsc);
      };
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileOpen]);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setMobileOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname, location.search]);

  return (
    <div className="flex min-h-screen bg-canvas text-ink">
      {/* Backdrop Overlay cho Mobile Drawer */}
      <div
        onClick={() => setMobileOpen(false)}
        aria-hidden="true"
        className={`
          fixed inset-0 bg-ink/45 z-40 lg:hidden
          transition-opacity duration-200 ease-out
          ${mobileOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}
        `}
      />

      {/* Left Sidebar (Desktop persistent, Mobile slide-over drawer) */}
      <aside
        aria-label="Thanh điều hướng phân hệ Giao hàng"
        className={`
          fixed inset-y-0 left-0 z-50 lg:z-30 flex flex-col
          bg-surface-card border-r border-line
          transition-all duration-200 ease-out shrink-0
          ${mobileOpen ? 'translate-x-0 w-72 shadow-modal lg:shadow-none' : '-translate-x-full lg:translate-x-0'}
          ${collapsed ? 'lg:w-20' : 'lg:w-64'}
        `}
      >
        {/* Brand Logo & Portal Identity */}
        <div className="flex items-center justify-between px-4 h-16 border-b border-line overflow-hidden shrink-0">
          <Link to="/shipper/deliveries?tab=pending" className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-surface-subtle border border-line flex items-center justify-center shrink-0 overflow-hidden p-1">
              {!logoError ? (
                <img
                  src="/assets/logo.png"
                  alt="SmartZone"
                  onError={() => setLogoError(true)}
                  className="w-full h-full object-contain"
                />
              ) : (
                <Truck className="w-5 h-5 text-brand-700" aria-hidden="true" />
              )}
            </div>
            <div
              className={`
                flex flex-col overflow-hidden transition-all duration-200
                ${collapsed ? 'lg:w-0 lg:opacity-0' : 'w-auto opacity-100'}
              `}
            >
              <span className="font-display text-base font-extrabold text-ink tracking-tight whitespace-nowrap leading-tight">
                SmartZone
              </span>
              <span className="text-[11px] font-semibold text-accent-700 whitespace-nowrap">
                Đội ngũ giao hàng
              </span>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden min-w-[44px] min-h-[44px] rounded-xl text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Đóng menu điều hướng"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Driver Identity inside Mobile Drawer */}
        <div className="lg:hidden px-4 py-3.5 border-b border-line-subtle bg-canvas/60 flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-brand-700 text-white flex items-center justify-center text-sm font-bold shrink-0 overflow-hidden">
            {avatarUrl && !avatarError ? (
              <img
                src={avatarUrl}
                alt={shipperName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              avatarLetter
            )}
          </div>
          <div className="min-w-0 leading-snug">
            <p className="font-display text-sm font-bold text-ink truncate">
              {shipperName}
            </p>
            <p className="text-xs font-medium text-ink-muted truncate">
              Nhân viên giao hàng · Đang trực tuyến
            </p>
          </div>
        </div>

        {/* Navigation Menu */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Điều hướng chính">
          {SHIPPER_NAV_ITEMS.map(({ id, icon: Icon, label, path }) => {
            const active = id === activeNavId;
            return (
              <Link
                key={id}
                to={path}
                aria-current={active ? 'page' : undefined}
                onClick={() => setMobileOpen(false)}
                title={collapsed ? label : undefined}
                className={`
                  relative flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm
                  transition-colors duration-150 group min-h-[44px]
                  ${
                    active
                      ? 'bg-brand-700 text-white font-semibold'
                      : 'text-ink-secondary hover:text-ink hover:bg-surface-subtle font-medium'
                  }
                `}
              >
                <Icon
                  aria-hidden="true"
                  className={`w-[18px] h-[18px] shrink-0 transition-colors ${
                    active ? 'text-white' : 'text-ink-subtle group-hover:text-brand-700'
                  }`}
                />

                <span
                  className={`
                    whitespace-nowrap overflow-hidden transition-all duration-200
                    ${
                      collapsed
                        ? 'lg:w-0 lg:opacity-0 lg:pointer-events-none'
                        : 'w-auto opacity-100'
                    }
                  `}
                >
                  {label}
                </span>

                {collapsed && (
                  <div className="hidden lg:block absolute left-full ml-3 px-2.5 py-1.5 bg-ink rounded-lg text-xs text-white font-medium whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity duration-150 z-50 shadow-popover">
                    {label}
                  </div>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Sidebar Footer */}
        <div className="px-4 py-3.5 border-t border-line-subtle shrink-0 space-y-3">
          {!collapsed && (
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="w-2 h-2 rounded-full bg-status-success shrink-0"
              />
              <div className="min-w-0 leading-tight">
                <p className="text-xs font-semibold text-ink truncate">
                  Ca giao hàng đang mở
                </p>
                <p className="text-[11px] text-ink-subtle truncate">
                  Tự động đồng bộ đơn từ Kho
                </p>
              </div>
            </div>
          )}

          {/* Logout button inside Mobile Drawer for thumb access */}
          <button
            type="button"
            onClick={logout}
            className="lg:hidden w-full inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-xl bg-status-danger-bg text-status-danger-text border border-status-danger-border hover:bg-red-100 text-sm font-semibold transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Đăng xuất tài khoản</span>
          </button>
        </div>

        {/* Toggle Collapse Button (Desktop) */}
        <button
          id="btn-shipper-sidebar-toggle"
          type="button"
          onClick={() => setCollapsed((prev) => !prev)}
          aria-label={collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
          className="
            hidden lg:flex
            absolute top-[52px] -right-3.5
            w-7 h-7 bg-surface-card border border-line-strong
            rounded-full items-center justify-center
            text-ink-muted hover:text-brand-700 hover:border-brand-500
            shadow-xs transition-colors z-10 cursor-pointer
          "
        >
          {collapsed ? (
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
          )}
        </button>
      </aside>

      {/* Main Content Area */}
      <div
        className={`
          flex flex-col flex-1 min-w-0 transition-all duration-200 ease-out
          ${collapsed ? 'lg:pl-20' : 'lg:pl-64'}
        `}
      >
        {/* Sticky Top Header */}
        <header className="sticky top-0 z-20 h-16 bg-surface-card border-b border-line px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
          {/* Left: Mobile Menu + Brand/Title */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              id="btn-shipper-hamburger"
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label="Mở menu điều hướng giao hàng"
              className="
                lg:hidden flex items-center justify-center
                min-w-[44px] min-h-[44px]
                bg-surface-card border border-line
                rounded-xl text-ink-secondary hover:text-brand-700 hover:border-brand-300 hover:bg-brand-50
                transition-colors cursor-pointer shrink-0
              "
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>

            <Link
              to="/shipper/deliveries?tab=pending"
              className="hidden sm:flex lg:hidden w-8 h-8 rounded-lg bg-surface-subtle border border-line items-center justify-center overflow-hidden p-0.5 shrink-0"
              aria-label="SmartZone Giao hàng"
            >
              {!logoError ? (
                <img
                  src="/assets/logo.png"
                  alt="SmartZone"
                  onError={() => setLogoError(true)}
                  className="w-full h-full object-contain"
                />
              ) : (
                <Truck className="w-4 h-4 text-brand-700" aria-hidden="true" />
              )}
            </Link>

            <div className="flex items-center gap-2.5 min-w-0">
              <h1 className="font-display text-[15px] sm:text-lg font-bold text-ink tracking-tight leading-tight truncate">
                {routeMeta.title}
              </h1>
              <span className="hidden md:inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-accent-50 text-accent-700 border border-accent-200 shrink-0">
                {routeMeta.badge}
              </span>
            </div>
          </div>

          {/* Right: Driver Profile + NotificationBell + Logout */}
          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0" title={`${shipperName} — Nhân viên giao hàng`}>
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-brand-700 text-white flex items-center justify-center text-xs font-bold shrink-0 overflow-hidden">
                {avatarUrl && !avatarError ? (
                  <img
                    src={avatarUrl}
                    alt={shipperName}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  avatarLetter
                )}
              </div>

              <div className="hidden sm:block leading-tight min-w-0">
                <p className="text-xs font-bold text-ink truncate max-w-[160px]">
                  {shipperName}
                </p>
                <p className="text-[11px] font-medium text-ink-subtle truncate">
                  Nhân viên giao hàng
                </p>
              </div>
            </div>

            <div className="w-px h-6 bg-line hidden sm:block" aria-hidden="true" />

            <NotificationBell />

            <button
              id="btn-shipper-logout"
              type="button"
              onClick={logout}
              title="Đăng xuất khỏi hệ thống"
              aria-label="Đăng xuất"
              className="
                inline-flex items-center justify-center gap-2
                min-w-[40px] sm:min-w-0 sm:px-3.5 min-h-[40px]
                rounded-xl bg-surface-card hover:bg-status-danger-bg
                border border-line hover:border-status-danger-border
                text-ink-secondary hover:text-status-danger-text
                text-xs font-semibold transition-colors cursor-pointer shrink-0
              "
            >
              <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Đăng xuất</span>
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 bg-canvas">
          {children || <Outlet />}
        </main>
      </div>
    </div>
  );
};

export default ShipperLayout;
