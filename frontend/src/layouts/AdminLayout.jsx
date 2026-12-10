import { useState, useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import AdminSidebar from '../components/admin/AdminSidebar';
import AdminHeader from '../components/admin/AdminHeader';
import NotificationBell from '../components/common/NotificationBell';

/**
 * AdminLayout
 * Layout chính cho toàn bộ cổng Quản trị Admin — đồng bộ SmartZone Design System.
 * Phân định rạch ròi vai trò:
 *  - Admin Portal: Dashboard, Thống kê, Quản lý Kinh doanh, Phê duyệt & Theo dõi Tồn kho.
 *  - Warehouse Portal (/warehouse/*): Thực hiện toàn bộ tác nghiệp nhập/xuất kho.
 */
const AdminLayout = () => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  // 1. Lock Body Scroll khi Mobile Drawer đang mở & hỗ trợ phím Escape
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

  // 2. Tự động đóng Mobile Drawer khi xoay / resize màn hình lên >= 1024px
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setMobileOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return (
    <div className="flex min-h-screen bg-canvas text-ink">
      {/* Sidebar (Mobile Drawer + Desktop Fixed Full-Height Sidebar) */}
      <AdminSidebar
        collapsed={collapsed}
        onToggle={() => setCollapsed((prev) => !prev)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      {/* Main Content Area */}
      <div
        className={`flex flex-col flex-1 min-w-0 overflow-x-clip transition-all duration-200 ease-out ${
          collapsed ? 'lg:pl-20' : 'lg:pl-[268px]'
        }`}
      >
        {/* Sticky Top Header */}
        <AdminHeader
          onToggleMobile={() => setMobileOpen((prev) => !prev)}
          notificationBell={<NotificationBell />}
        />

        {/* Page content via <Outlet /> */}
        <main className="flex-1 bg-canvas p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default AdminLayout;
