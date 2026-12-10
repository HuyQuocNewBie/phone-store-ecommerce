import { useLocation } from 'react-router-dom';
import { Menu } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import NotificationBell from '../common/NotificationBell';

// ─── Route → Title Mapping ────────────────────────────────────────────────────
const ROUTE_TITLES = {
  '/admin/dashboard':              'Dashboard',
  '/admin/products':               'Quản lý Sản phẩm',
  '/admin/products/create':        'Thêm sản phẩm mới',
  '/admin/products/edit':          'Cập nhật sản phẩm',
  '/admin/users':                  'Quản lý Người dùng',
  '/admin/categories':             'Quản lý Danh mục',
  '/admin/manufacturers':          'Nhà sản xuất',
  '/admin/manufacturers/new':      'Thêm nhà sản xuất',
  '/admin/suppliers':              'Quản lý Nhà cung cấp',
  '/admin/inventory':              'Theo dõi Tồn kho',
  '/admin/purchase-orders':        'Đặt hàng nhập',
  '/admin/purchase-orders/new':    'Tạo đơn đặt hàng nhà cung cấp',
  '/admin/inventory/adjustments':  'Duyệt phiếu nhập kho',
  '/admin/orders':                 'Quản lý Đơn hàng',
  '/admin/returns':                'Hoàn tiền hủy đơn Online',
  '/admin/vouchers':               'Quản lý Mã giảm giá',
  '/admin/vouchers/new':           'Tạo mã giảm giá mới',
  '/admin/banners':                'Quản lý Banner',
  '/admin/reviews':                'Quản lý Đánh giá',
  '/admin/analytics':              'Thống kê & Doanh thu',
};

const getRouteTitle = (pathname) => {
  if (ROUTE_TITLES[pathname]) return ROUTE_TITLES[pathname];
  const matched = Object.keys(ROUTE_TITLES)
    .sort((a, b) => b.length - a.length)
    .find((key) => pathname.startsWith(key));
  return ROUTE_TITLES[matched] || 'Quản trị SmartZone';
};

// ─── AdminHeader Component ────────────────────────────────────────────────────
const AdminHeader = ({ onToggleMobile, notificationBell }) => {
  const { user } = useAuth();
  const location = useLocation();
  const title = getRouteTitle(location.pathname);

  const displayName = user?.HoTen || user?.TaiKhoan || 'Admin';
  const avatarLetter = displayName[0]?.toUpperCase() || 'A';

  return (
    <header className="sticky top-0 z-20 h-16 bg-surface-card border-b border-line px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
      {/* Left: Hamburger Button + Dynamic Title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          id="btn-hamburger-menu"
          type="button"
          onClick={onToggleMobile}
          aria-label="Mở menu điều hướng"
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
          <h1 className="font-display text-base sm:text-lg font-bold text-ink tracking-tight leading-tight truncate">
            {title}
          </h1>
        </div>
      </div>

      {/* Right: Notification Bell + User Identity */}
      <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
        {notificationBell || <NotificationBell />}

        <div className="w-px h-6 bg-line hidden sm:block" aria-hidden="true" />

        <div className="flex items-center gap-2.5 min-w-0">
          <div className="text-right hidden sm:block leading-tight min-w-0">
            <p className="text-xs font-bold text-ink truncate max-w-[160px]">
              {displayName}
            </p>
            <p className="text-[11px] font-medium text-ink-subtle truncate">
              Quản trị viên
            </p>
          </div>
          <div className="w-9 h-9 bg-brand-700 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0 overflow-hidden">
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
        </div>
      </div>
    </header>
  );
};

export default AdminHeader;
