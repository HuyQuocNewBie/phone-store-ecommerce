import { useEffect, useState } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  Users,
  Tag,
  Building2,
  Truck,
  Boxes,
  ClipboardCheck,
  ClipboardList,
  ShoppingCart,
  RotateCcw,
  TicketPercent,
  BarChart3,
  Image,
  MessageSquare,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Smartphone,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

// ─── Grouped Navigation Items (Phân nhóm rõ ràng theo luồng quản trị) ─────────
const navGroups = [
  {
    id: 'overview',
    title: 'Tổng quan & Báo cáo',
    items: [
      { icon: LayoutDashboard, label: 'Dashboard', path: '/admin/dashboard' },
      { icon: BarChart3,       label: 'Thống kê',  path: '/admin/analytics' },
    ],
  },
  {
    id: 'commerce',
    title: 'Quản lý Kinh doanh',
    items: [
      { icon: ShoppingCart,  label: 'Đơn hàng',         path: '/admin/orders' },
      { icon: Package,       label: 'Sản phẩm',         path: '/admin/products' },
      { icon: Tag,           label: 'Danh mục',         path: '/admin/categories' },
      { icon: Building2,     label: 'Nhà sản xuất',     path: '/admin/manufacturers' },
      { icon: Truck,         label: 'Nhà cung cấp',     path: '/admin/suppliers' },
      { icon: TicketPercent, label: 'Mã giảm giá',      path: '/admin/vouchers' },
      { icon: Image,         label: 'Quản lý Banner',   path: '/admin/banners' },
      { icon: MessageSquare, label: 'Quản lý Đánh giá', path: '/admin/reviews' },
      { icon: Users,         label: 'Người dùng',       path: '/admin/users' },
    ],
  },
  {
    id: 'oversight',
    title: 'Giám sát & Kho vận',
    items: [
      { icon: Boxes,          label: 'Theo dõi Tồn kho',          path: '/admin/inventory' },
      { icon: ClipboardList,  label: 'Đặt hàng nhập',             path: '/admin/purchase-orders' },
      { icon: ClipboardCheck, label: 'Duyệt phiếu nhập kho',      path: '/admin/inventory/adjustments' },
      { icon: RotateCcw,      label: 'Hoàn tiền hủy đơn Online',  path: '/admin/returns' },
    ],
  },
];

const allNavItems = navGroups.flatMap((group) => group.items);

// ─── AdminSidebar Component ───────────────────────────────────────────────────
const AdminSidebar = ({ collapsed, onToggle, mobileOpen, onCloseMobile }) => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [logoError, setLogoError] = useState(false);

  const displayName = user?.HoTen || user?.TaiKhoan || 'Quản trị viên';
  const avatarLetter = displayName[0]?.toUpperCase() || 'A';

  const activeNavPath = allNavItems
    .map((item) => item.path)
    .filter((p) => location.pathname === p || location.pathname.startsWith(p + '/'))
    .sort((a, b) => b.length - a.length)[0];

  const isActive = (path) => path === activeNavPath;

  // Tự động đóng Mobile Drawer khi chuyển route
  useEffect(() => {
    if (onCloseMobile) {
      onCloseMobile();
    }
  }, [location.pathname]);

  return (
    <>
      {/* Backdrop Overlay cho Mobile Drawer (< lg) */}
      <div
        onClick={onCloseMobile}
        aria-hidden="true"
        className={`
          fixed inset-0 bg-ink/45 z-40 lg:hidden
          transition-opacity duration-200 ease-out
          ${mobileOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}
        `}
      />

      {/* Sidebar Container (Fixed full-height trên Desktop & Drawer trên Mobile) */}
      <aside
        aria-label="Thanh điều hướng Admin"
        className={`
          fixed inset-y-0 left-0 z-50 lg:z-30 flex flex-col
          bg-surface-card border-r border-line
          transition-all duration-200 ease-out shrink-0
          ${mobileOpen ? 'translate-x-0 w-72 shadow-modal lg:shadow-none' : '-translate-x-full lg:translate-x-0'}
          ${collapsed ? 'lg:w-20' : 'lg:w-[268px]'}
        `}
      >
        {/* Logo & Portal Identity */}
        <div className="flex items-center justify-between px-4 h-16 border-b border-line overflow-hidden shrink-0">
          <Link to="/admin/dashboard" className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-surface-subtle border border-line flex items-center justify-center shrink-0 overflow-hidden p-1">
              {!logoError ? (
                <img
                  src="/assets/logo.png"
                  alt="SmartZone"
                  className="w-full h-full object-contain"
                  onError={() => setLogoError(true)}
                />
              ) : (
                <Smartphone className="w-5 h-5 text-brand-700" aria-hidden="true" />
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
                Quản trị hệ thống
              </span>
            </div>
          </Link>

          {/* Nút Đóng Mobile Drawer */}
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden min-w-[44px] min-h-[44px] text-ink-muted hover:text-ink rounded-xl hover:bg-surface-subtle transition-colors shrink-0 flex items-center justify-center cursor-pointer"
            aria-label="Đóng menu điều hướng"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Admin Identity inside Mobile Drawer */}
        <div className="lg:hidden px-4 py-3 border-b border-line-subtle bg-canvas/70 flex items-center gap-3 shrink-0">
          <div className="w-9 h-9 rounded-full bg-brand-700 text-white flex items-center justify-center text-xs font-bold shrink-0 overflow-hidden">
            {user?.AnhDaiDien ? (
              <img
                src={user.AnhDaiDien}
                alt={displayName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              avatarLetter
            )}
          </div>
          <div className="min-w-0 leading-snug">
            <p className="font-display text-sm font-bold text-ink truncate">{displayName}</p>
            <p className="text-xs font-medium text-ink-muted truncate">Quản trị viên</p>
          </div>
        </div>

        {/* Navigation Groups */}
        <nav
          aria-label="Điều hướng quản trị"
          className={`flex-1 px-3 py-3 space-y-4 ${
            collapsed ? 'overflow-y-auto lg:overflow-visible custom-scrollbar' : 'overflow-y-auto custom-scrollbar'
          }`}
        >
          {navGroups.map((group, groupIdx) => (
            <div key={group.id} className="space-y-0.5">
              {/* Group Label */}
              <div
                className={`px-3 pb-1.5 text-[11px] font-semibold text-ink-subtle select-none ${
                  collapsed ? 'lg:hidden' : ''
                }`}
              >
                {group.title}
              </div>
              {collapsed && groupIdx > 0 && (
                <div className="hidden lg:block mx-2 my-2 border-t border-line-subtle" />
              )}

              {group.items.map(({ icon: Icon, label, path }) => {
                const active = isActive(path);
                return (
                  <NavLink
                    key={path}
                    to={path}
                    onClick={onCloseMobile}
                    title={collapsed ? label : undefined}
                    className={`
                      relative flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px]
                      transition-colors duration-150 group min-h-[42px] lg:min-h-[38px]
                      ${active
                        ? 'bg-brand-700 text-white font-semibold'
                        : 'text-ink-secondary hover:text-ink hover:bg-surface-subtle font-medium'
                      }
                    `}
                  >
                    <Icon
                      aria-hidden="true"
                      className={`w-[18px] h-[18px] shrink-0 transition-colors duration-150 ${
                        active ? 'text-white' : 'text-ink-subtle group-hover:text-brand-700'
                      }`}
                    />

                    <span
                      className={`
                        flex-1 flex items-center justify-between gap-1.5 min-w-0 transition-all duration-200 overflow-hidden
                        ${collapsed ? 'lg:w-0 lg:flex-none lg:opacity-0 lg:pointer-events-none' : 'opacity-100'}
                      `}
                    >
                      <span className="truncate leading-snug">{label}</span>
                    </span>

                    {/* Tooltip khi collapsed ở desktop */}
                    {collapsed && (
                      <div className="hidden lg:block absolute left-full ml-3 px-2.5 py-1.5 bg-ink rounded-lg text-xs text-white font-medium whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity duration-150 z-50 shadow-popover">
                        {label}
                      </div>
                    )}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Logout Footer */}
        <div className="p-3 border-t border-line-subtle shrink-0">
          <button
            id="btn-logout"
            type="button"
            onClick={logout}
            title={collapsed ? 'Đăng xuất' : undefined}
            className="
              relative flex items-center gap-2.5 w-full px-3 py-2.5 rounded-xl
              text-[13px] font-medium text-ink-secondary hover:text-status-danger-text hover:bg-status-danger-bg
              transition-colors duration-150 group min-h-[44px] lg:min-h-[40px] cursor-pointer
            "
          >
            <LogOut
              aria-hidden="true"
              className="w-[18px] h-[18px] shrink-0 text-ink-subtle group-hover:text-status-danger transition-colors"
            />
            <span
              className={`
                whitespace-nowrap transition-all duration-200
                ${collapsed ? 'lg:w-0 lg:opacity-0 lg:pointer-events-none' : 'w-auto opacity-100'}
              `}
            >
              Đăng xuất
            </span>

            {collapsed && (
              <div className="hidden lg:block absolute left-full ml-3 px-2.5 py-1.5 bg-ink rounded-lg text-xs text-white font-medium whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity duration-150 z-50 shadow-popover">
                Đăng xuất
              </div>
            )}
          </button>
        </div>

        {/* Toggle Collapse Button (Desktop >= lg) */}
        <button
          id="btn-sidebar-toggle"
          type="button"
          onClick={onToggle}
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
    </>
  );
};

export default AdminSidebar;
