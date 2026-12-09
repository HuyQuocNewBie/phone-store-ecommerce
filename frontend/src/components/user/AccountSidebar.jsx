import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  User,
  ClipboardList,
  MapPin,
  Heart,
  LogOut,
  ChevronRight,
} from 'lucide-react';

const NAV_ITEMS = [
  {
    to: '/user/profile',
    label: 'Hồ sơ cá nhân',
    icon: User,
  },
  {
    to: '/user/orders',
    label: 'Lịch sử đơn hàng',
    icon: ClipboardList,
  },
  {
    to: '/user/addresses',
    label: 'Sổ địa chỉ',
    icon: MapPin,
  },
  {
    to: '/user/wishlist',
    label: 'Sản phẩm yêu thích',
    icon: Heart,
  },
];

const getInitials = (name = '') =>
  name
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase() || '?';

const AccountSidebar = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = async () => {
    await logout?.();
    navigate('/', { replace: true });
  };

  const initials = getInitials(user?.HoTen || user?.TaiKhoan || '');
  const displayName = user?.HoTen || user?.TaiKhoan || 'Khách hàng';

  return (
    <aside className="w-full bg-surface-card rounded-2xl border border-line overflow-hidden">
      {/* User Profile Header */}
      <div className="p-4 sm:p-5 border-b border-line-subtle flex items-center gap-3.5 bg-canvas/60">
        <div className="relative shrink-0">
          {user?.AnhDaiDien ? (
            <img
              src={user.AnhDaiDien}
              alt={displayName}
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-full object-cover ring-2 ring-brand-100"
            />
          ) : (
            <div className="w-11 h-11 rounded-full bg-brand-700 text-white font-bold flex items-center justify-center text-sm">
              {initials}
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-sm font-bold text-ink truncate" title={displayName}>
            {displayName}
          </h3>
          <p className="text-xs text-ink-muted truncate mt-0.5">
            {user?.Email || 'customer@smartzone.vn'}
          </p>
          {user?.SoDienThoai && (
            <p className="text-[11px] text-ink-subtle truncate mt-0.5 tabular-nums">
              {user.SoDienThoai}
            </p>
          )}
        </div>
      </div>

      {/* Navigation Menu */}
      <nav className="p-3 space-y-1" aria-label="Điều hướng tài khoản">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => {
          const isActive =
            location.pathname === to ||
            (to !== '/user' && location.pathname.startsWith(`${to}/`));

          return (
            <Link
              key={to}
              to={to}
              className={`flex items-center justify-between px-3.5 min-h-[42px] rounded-xl text-sm transition-colors ${
                isActive
                  ? 'bg-brand-700 text-white font-semibold'
                  : 'text-ink-secondary hover:text-brand-700 hover:bg-surface-subtle font-medium'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`w-[18px] h-[18px] shrink-0 ${
                    isActive ? 'text-white' : 'text-ink-subtle'
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">{label}</span>
              </div>
              <ChevronRight
                className={`w-4 h-4 shrink-0 ${isActive ? 'text-white/90' : 'text-ink-subtle'}`}
                aria-hidden="true"
              />
            </Link>
          );
        })}
      </nav>

      {/* Logout Button */}
      <div className="p-3 border-t border-line-subtle">
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3.5 min-h-[42px] rounded-xl text-sm font-semibold text-status-danger-text hover:bg-status-danger-bg transition-colors cursor-pointer"
        >
          <LogOut className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
          <span className="truncate">Đăng xuất</span>
        </button>
      </div>
    </aside>
  );
};

export default AccountSidebar;
