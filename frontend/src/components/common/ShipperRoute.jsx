import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Loader2 } from 'lucide-react';

/**
 * Giải mã payload JWT Token (UTF-8 safe) để đọc MaVaiTro.
 */
const decodeJwtPayload = (jwtToken) => {
  if (!jwtToken || typeof jwtToken !== 'string') return null;
  const parts = jwtToken.split('.');
  if (parts.length !== 3) return null;

  try {
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const jsonPayload = decodeURIComponent(
      atob(padded)
        .split('')
        .map((c) => `%${`00${c.charCodeAt(0).toString(16)}`.slice(-2)}`)
        .join('')
    );
    return JSON.parse(jsonPayload);
  } catch {
    return null;
  }
};

/**
 * ShipperRoute — Bảo vệ các route dành riêng cho Nhân viên giao hàng (MaVaiTro === 5).
 */
const ShipperRoute = ({ children }) => {
  const { isAuthenticated, user, token, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center gap-4 text-slate-400">
        <Loader2 className="w-10 h-10 animate-spin text-amber-400" />
        <p className="text-sm font-medium">Đang kiểm tra quyền truy cập Nhân viên giao hàng...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  const activeToken =
    token ||
    (typeof window !== 'undefined'
      ? localStorage.getItem('token') || localStorage.getItem('accessToken')
      : null);
  const jwtPayload = decodeJwtPayload(activeToken);

  const rawTokenRole = jwtPayload?.MaVaiTro;
  const tokenRole =
    rawTokenRole !== undefined && rawTokenRole !== null && !Number.isNaN(Number(rawTokenRole))
      ? Number(rawTokenRole)
      : null;

  const rawUserRole = user?.MaVaiTro;
  const userRole =
    rawUserRole !== undefined && rawUserRole !== null && !Number.isNaN(Number(rawUserRole))
      ? Number(rawUserRole)
      : null;

  const isTokenAllowed = tokenRole === null || tokenRole === 5;
  const isUserAllowed = userRole === null || userRole === 5;
  const hasShipperAccess =
    (tokenRole === 5 || userRole === 5) && isTokenAllowed && isUserAllowed;

  if (!hasShipperAccess) {
    return <Navigate to="/login" replace state={{ unauthorized: true }} />;
  }

  return children ? children : <Outlet />;
};

export default ShipperRoute;
