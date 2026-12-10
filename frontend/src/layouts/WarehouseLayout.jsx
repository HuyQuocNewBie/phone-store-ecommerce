import { useState, useEffect } from 'react';
import { NavLink, Link, Outlet, useLocation } from 'react-router-dom';
import {
  Package,
  PackageCheck,
  Boxes,
  Truck,
  PackagePlus,
  History,
  Warehouse,
  LogOut,
  LayoutDashboard,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import NotificationBell from '../components/common/NotificationBell';

// ─── Navigation Items trên Sidebar Kho ────────────────────────────────────────
const WAREHOUSE_NAV_ITEMS = [
  {
    id: 'pending_pack',
    icon: Package,
    label: 'Chờ đóng gói',
    path: '/warehouse/fulfillment',
  },
  {
    id: 'ready_ship',
    icon: PackageCheck,
    label: 'Sẵn sàng giao',
    path: '/warehouse/fulfillment?tab=ready_ship',
  },
  {
    id: 'inventory',
    icon: Boxes,
    label: 'Danh sách Tồn kho',
    path: '/warehouse/inventory',
  },
  {
    id: 'incoming_orders',
    icon: Truck,
    label: 'Đơn hàng chờ về từ NCC',
    path: '/warehouse/incoming-orders',
  },
  {
    id: 'import_receipts',
    icon: PackagePlus,
    label: 'Phiếu nhập kho',
    path: '/warehouse/import-receipts',
  },
  {
    id: 'history',
    icon: History,
    label: 'Lịch sử nhập – xuất kho',
    path: '/warehouse/history',
  },
];

const getRouteTitle = (pathname, search) => {
  const params = new URLSearchParams(search);
  if (pathname.startsWith('/warehouse/fulfillment')) {
    return params.get('tab') === 'ready_ship' ? 'Sẵn sàng giao' : 'Chờ đóng gói';
  }
  if (pathname.startsWith('/warehouse/inventory')) return 'Danh sách Tồn kho';
  if (pathname.startsWith('/warehouse/incoming-orders')) return 'Đơn hàng chờ về từ NCC';
  if (pathname.startsWith('/warehouse/import-receipts')) return 'Phiếu nhập kho';
  if (pathname.startsWith('/warehouse/history')) return 'Lịch sử nhập – xuất kho';
  return 'Cổng Quản lý Kho';
};

const getActiveNavId = (pathname, search) => {
  const params = new URLSearchParams(search);
  if (pathname.startsWith('/warehouse/fulfillment')) {
    return params.get('tab') === 'ready_ship' ? 'ready_ship' : 'pending_pack';
  }
  if (pathname.startsWith('/warehouse/inventory')) return 'inventory';
  if (pathname.startsWith('/warehouse/incoming-orders')) return 'incoming_orders';
  if (pathname.startsWith('/warehouse/import-receipts')) return 'import_receipts';
  if (pathname.startsWith('/warehouse/history')) return 'history';
  return 'pending_pack';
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
 * WarehouseLayout — Cổng giao diện riêng dành cho Nhân viên Kho (đồng bộ SmartZone Design System)
 */
const WarehouseLayout = ({ children }) => {
  const { user, logout, isAdmin } = useAuth();
  const location = useLocation();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const [avatarError, setAvatarError] = useState(false);

  const pageTitle = getRouteTitle(location.pathname, location.search);
  const activeNavId = getActiveNavId(location.pathname, location.search);

  const staffName = user?.HoTen || user?.TaiKhoan || 'Nhân viên Kho';
  const roleLabel = isAdmin ? 'Quản trị viên · Kho' : 'Nhân viên Kho';
  const avatarLetter = staffName[0]?.toUpperCase() || 'K';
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
      {/* Backdrop Overlay cho Mobile Drawer (< lg) */}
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
        aria-label="Thanh điều hướng phân hệ Kho"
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
          <Link to="/warehouse/fulfillment" className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-surface-subtle border border-line flex items-center justify-center shrink-0 overflow-hidden p-1">
              {!logoError ? (
                <img
                  src="/assets/logo.png"
                  alt="SmartZone"
                  onError={() => setLogoError(true)}
                  className="w-full h-full object-contain"
                />
              ) : (
                <Warehouse className="w-5 h-5 text-brand-700" aria-hidden="true" />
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
              <span className="text-[11px] font-semibold text-brand-700 whitespace-nowrap">
                Vận hành Kho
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

        {/* Staff Identity inside Mobile Drawer */}
        <div className="lg:hidden px-4 py-3.5 border-b border-line-subtle bg-canvas/60 flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-brand-700 text-white flex items-center justify-center text-sm font-bold shrink-0 overflow-hidden">
            {avatarUrl && !avatarError ? (
              <img
                src={avatarUrl}
                alt={staffName}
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
              {staffName}
            </p>
            <p className="text-xs font-medium text-ink-muted truncate">
              {roleLabel}
            </p>
          </div>
        </div>

        {/* Navigation Menu */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Điều hướng kho vận">
          {WAREHOUSE_NAV_ITEMS.map(({ id, icon: Icon, label, path }) => {
            const active = id === activeNavId;
            return (
              <NavLink
                key={id}
                to={path}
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
              </NavLink>
            );
          })}
        </nav>

        {/* Sidebar Footer */}
        <div className="px-3 py-3.5 border-t border-line-subtle shrink-0 space-y-2.5">
          {isAdmin && (
            <Link
              to="/admin/dashboard"
              title={collapsed ? 'Về Admin Portal' : undefined}
              className="relative flex items-center gap-3 w-full px-3.5 py-2.5 rounded-xl text-sm font-semibold text-brand-700 bg-brand-50 hover:bg-brand-700 hover:text-white border border-brand-200 transition-colors duration-150 group min-h-[44px]"
            >
              <LayoutDashboard
                aria-hidden="true"
                className="w-[18px] h-[18px] shrink-0 text-brand-700 group-hover:text-white transition-colors"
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
                Admin Portal
              </span>
            </Link>
          )}

          {!collapsed && (
            <div className="px-2 flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="w-2 h-2 rounded-full bg-status-success shrink-0"
              />
              <div className="min-w-0 leading-tight">
                <p className="text-xs font-semibold text-ink truncate">
                  Kho Vận SmartZone
                </p>
                <p className="text-[11px] text-ink-subtle truncate">
                  Đồng bộ tồn kho &amp; đơn hàng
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

        {/* Toggle Collapse Button (Desktop >= lg) */}
        <button
          id="btn-warehouse-sidebar-toggle"
          type="button"
          onClick={() => setCollapsed((prev) => !prev)}
          aria-label={collapsed ? 'Mở rộng sidebar' : 'Thu gọn sidebar'}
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
          {/* Left: Mobile Hamburger + Dynamic Route Title */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              id="btn-warehouse-hamburger"
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label="Mở menu điều hướng kho"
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

            <div className="flex items-center gap-2.5 min-w-0">
              <h1 className="font-display text-[15px] sm:text-lg font-bold text-ink tracking-tight leading-tight truncate">
                {pageTitle}
              </h1>
            </div>
          </div>

          {/* Right: NotificationBell + Staff Profile + Logout */}
          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <NotificationBell />

            <div className="w-px h-6 bg-line hidden sm:block" aria-hidden="true" />

            <div className="flex items-center gap-2.5 min-w-0" title={`${staffName} — ${roleLabel}`}>
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-brand-700 text-white flex items-center justify-center text-xs font-bold shrink-0 overflow-hidden">
                {avatarUrl && !avatarError ? (
                  <img
                    src={avatarUrl}
                    alt={staffName}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  avatarLetter
                )}
              </div>

              <div className="hidden sm:block leading-tight min-w-0">
                <p className="text-xs font-bold text-ink truncate max-w-[150px]">
                  {staffName}
                </p>
                <p className="text-[11px] font-medium text-ink-subtle truncate">
                  {roleLabel}
                </p>
              </div>
            </div>

            <div className="w-px h-6 bg-line hidden sm:block" aria-hidden="true" />

            <button
              id="btn-warehouse-logout"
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

        {/* Page Content via <Outlet /> */}
        <main className="flex-1 bg-canvas">
          {children || <Outlet />}
        </main>
      </div>
    </div>
  );
};

export default WarehouseLayout;
