import { Link, useLocation, Outlet } from 'react-router-dom';
import { ChevronRight, Home } from 'lucide-react';
import Navbar from './Navbar';
import Footer from './Footer';
import AccountSidebar from './AccountSidebar';
import ChatbotWidget from './ChatbotWidget';
import { useAuth } from '../../context/AuthContext';

const PAGE_TITLES = {
  '/user/orders': 'Lịch sử đơn hàng',
  '/user/wishlist': 'Sản phẩm yêu thích',
  '/user/profile': 'Hồ sơ cá nhân',
  '/user/addresses': 'Sổ địa chỉ',
};

const Breadcrumb = ({ currentTitle }) => (
  <nav aria-label="Breadcrumb">
    <ol className="flex items-center gap-1.5 text-xs text-ink-muted">
      <li>
        <Link
          to="/"
          className="inline-flex items-center gap-1 hover:text-brand-700 transition-colors font-medium"
        >
          <Home className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Trang chủ</span>
        </Link>
      </li>

      <li className="flex items-center text-ink-subtle" aria-hidden="true">
        <ChevronRight className="w-3.5 h-3.5" />
      </li>

      <li className="text-ink font-semibold truncate" aria-current="page">
        {currentTitle || 'Trang cá nhân'}
      </li>
    </ol>
  </nav>
);

const AccountLayout = () => {
  const { pathname } = useLocation();
  const { user, token } = useAuth();

  const currentTitle =
    PAGE_TITLES[pathname] ||
    Object.entries(PAGE_TITLES).find(([key]) => pathname.startsWith(key))?.[1] ||
    'Trang cá nhân';

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      <Navbar />

      <main className="flex-1">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-14">
          <div className="mb-5">
            <Breadcrumb currentTitle={currentTitle} />
          </div>

          <div className="grid grid-cols-12 gap-6 items-start">
            <div className="col-span-12 lg:col-span-3 lg:sticky lg:top-24">
              <AccountSidebar />
            </div>

            <div key={pathname} className="col-span-12 lg:col-span-9 min-w-0 animate-page-enter">
              <Outlet />
            </div>
          </div>
        </div>
      </main>

      <Footer />

      <ChatbotWidget user={user} token={token} />
    </div>
  );
};

export default AccountLayout;
