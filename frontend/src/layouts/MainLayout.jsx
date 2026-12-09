import React from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import ChatbotWidget from '../components/user/ChatbotWidget';

/**
 * MainLayout
 * Layout chính bọc toàn bộ phân hệ người dùng (User / Customer).
 * Nhúng ChatbotWidget và truyền token/thông tin user từ AuthContext
 * để AI trợ lý thông minh hỗ trợ xuyên suốt các trang User.
 */
const MainLayout = ({ children }) => {
  const { user, token } = useAuth();
  const location = useLocation();

  return (
    <div className="main-layout min-h-screen flex flex-col">
      {/* ── Main Content Area (Outlet hoặc children) với hiệu ứng chuyển trang mượt ── */}
      <div key={location.pathname} className="flex-1 animate-page-enter">
        {children || <Outlet />}
      </div>

      {/* ── Chatbot Widget Tích Hợp Thông Tin Đăng Nhập ── */}
      <ChatbotWidget user={user} token={token} />
    </div>
  );
};

export default MainLayout;

