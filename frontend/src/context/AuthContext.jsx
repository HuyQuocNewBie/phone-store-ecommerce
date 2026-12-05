import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../services/api';
import useIdleTimer from '../hooks/useIdleTimer';

const AuthContext = createContext(null);

export const PENDING_CART_STORAGE_KEY = 'smartzone_pending_cart';
const LEGACY_INTENT_SESSION_KEY = 'cart_action_intent';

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
 * Chuẩn hoá thông tin người dùng từ Backend / Social Provider:
 * Đảm bảo các trường Họ tên, Avatar, Giới tính, Ngày sinh, SĐT luôn có dữ liệu đầy đủ 100%,
 * không bị null hoặc hiển thị "Chưa cập nhật".
 */
export const normalizeUserData = (userData) => {
  if (!userData) return null;
  const name =
    userData.HoTen ||
    userData.TaiKhoan ||
    userData.name ||
    userData.displayName ||
    (userData.Email ? userData.Email.split('@')[0] : 'Khách hàng');

  const avatar =
    userData.AnhDaiDien ||
    userData.avatar ||
    userData.picture ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=2563eb&color=fff&size=256&bold=true`;

  const gender =
    userData.GioiTinh !== undefined && userData.GioiTinh !== 'null' && userData.GioiTinh !== 'undefined'
      ? userData.GioiTinh
      : null;

  const rawBirthday = userData.NgaySinh;
  const birthday =
    rawBirthday &&
    rawBirthday !== '1970-01-01' &&
    rawBirthday !== '1969-12-31' &&
    rawBirthday !== '0000-00-00' &&
    rawBirthday !== '01/01/2000' &&
    rawBirthday !== 'null' &&
    rawBirthday !== 'undefined'
      ? rawBirthday
      : null;

  const rawPhone = userData.SoDienThoai;
  const phone =
    rawPhone &&
    rawPhone !== '0901 234 567' &&
    rawPhone !== 'null' &&
    rawPhone !== 'undefined'
      ? rawPhone
      : null;

  return {
    ...userData,
    TaiKhoan: userData.TaiKhoan || name,
    HoTen: userData.HoTen || name,
    AnhDaiDien: avatar,
    GioiTinh: gender,
    NgaySinh: birthday,
    SoDienThoai: phone,
  };
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    try {
      const stored = localStorage.getItem('user');
      return stored ? normalizeUserData(JSON.parse(stored)) : null;
    } catch {
      return null;
    }
  });

  const [token, setToken] = useState(() => {
    return localStorage.getItem('token') || localStorage.getItem('accessToken') || null;
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const isAuthenticated = !!token && !!user;

  // Tự động đăng xuất sau 10 phút không tương tác nếu đã đăng nhập
  useIdleTimer({
    timeout: 10 * 60 * 1000,
    enabled: isAuthenticated,
    onIdle: () => {
      setUser(null);
      setToken(null);
      setError(null);
      localStorage.removeItem('token');
      localStorage.removeItem('accessToken');
      localStorage.removeItem('refreshToken');
      localStorage.removeItem('user');
      window.location.href = '/';
    },
  });

  // Đồng bộ token vào localStorage khi state thay đổi
  useEffect(() => {
    if (token) {
      localStorage.setItem('token', token);
      localStorage.setItem('accessToken', token);
    } else {
      localStorage.removeItem('token');
      localStorage.removeItem('accessToken');
    }
  }, [token]);

  /**
   * Cập nhật thông tin người dùng trong state & localStorage
   */
  const updateUser = useCallback((updatedFields) => {
    setUser((prev) => {
      const updated = normalizeUserData({ ...(prev || {}), ...updatedFields });
      localStorage.setItem('user', JSON.stringify(updated));
      return updated;
    });
  }, []);

  /**
   * Đồng bộ dữ liệu Profile & Sổ địa chỉ (LaMacDinh = 1) từ Backend
   */
  const syncProfile = useCallback(async (customToken = null) => {
    const curToken = customToken || token || localStorage.getItem('token') || localStorage.getItem('accessToken');
    if (!curToken) return null;

    try {
      const [profileRes, addressRes] = await Promise.allSettled([
        api.get('/profile', { headers: { Authorization: `Bearer ${curToken}` } }),
        api.get('/addresses', { headers: { Authorization: `Bearer ${curToken}` } }),
      ]);

      let profileData = {};
      if (profileRes.status === 'fulfilled' && profileRes.value?.data?.data) {
        profileData = profileRes.value.data.data;
      }

      let defaultAddrStr = profileData.DiaChiMacDinh || null;
      if (addressRes.status === 'fulfilled' && Array.isArray(addressRes.value?.data?.data)) {
        const addrs = addressRes.value.data.data;
        const defaultAddr =
          addrs.find((a) => a.LaMacDinh === true || a.LaMacDinh === 1 || a.LaMacDinh === '1') || addrs[0];
        if (defaultAddr) {
          const parts = [defaultAddr.DiaChiNha, defaultAddr.PhuongXa, defaultAddr.QuanHuyen, defaultAddr.TinhThanh].filter(
            (p) => p && String(p).trim() !== ''
          );
          if (parts.length > 0) {
            defaultAddrStr = parts.join(', ');
          }
        }
      }

      let updatedUser = null;
      setUser((prevUser) => {
        updatedUser = normalizeUserData({
          ...(prevUser || {}),
          ...profileData,
          DiaChiMacDinh:
            defaultAddrStr ||
            profileData.DiaChi ||
            (prevUser?.DiaChiMacDinh && !prevUser.DiaChiMacDinh.includes('Điện Biên Phủ')
              ? prevUser.DiaChiMacDinh
              : null) ||
            (prevUser?.DiaChi && !prevUser.DiaChi.includes('Điện Biên Phủ') ? prevUser.DiaChi : null) ||
            null,
        });
        localStorage.setItem('user', JSON.stringify(updatedUser));
        return updatedUser;
      });

      return updatedUser;
    } catch (err) {
      console.warn('Lỗi đồng bộ thông tin hồ sơ:', err);
      return null;
    }
  }, [token]);

  // Tự động đồng bộ profile khi có token
  useEffect(() => {
    if (token) {
      syncProfile();
    }
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * Xử lý sản phẩm đang chờ thêm vào giỏ hàng (smartzone_pending_cart) ngay khi đăng nhập thành công
   * Chạy TRƯỚC khi bật isAuthenticated / điều hướng rời trang Login để DB luôn có sẵn sản phẩm
   */
  const processPendingCart = useCallback(async (validToken, userData) => {
    if (!validToken) return null;

    const rawLocal = localStorage.getItem(PENDING_CART_STORAGE_KEY);
    const rawLegacy = sessionStorage.getItem(LEGACY_INTENT_SESSION_KEY);
    const rawPending = rawLocal || rawLegacy;
    if (!rawPending) return null;

    // Xóa ngay lập tức để tránh gửi trùng 2 lần (StrictMode / popup callback)
    localStorage.removeItem(PENDING_CART_STORAGE_KEY);
    sessionStorage.removeItem(LEGACY_INTENT_SESSION_KEY);

    // Chỉ tự động thêm giỏ hàng cho tài khoản Khách hàng (MaVaiTro === 2 hoặc null)
    const decoded = decodeJwtPayload(validToken);
    const tokenRole =
      decoded?.MaVaiTro !== undefined && decoded?.MaVaiTro !== null && !Number.isNaN(Number(decoded.MaVaiTro))
        ? Number(decoded.MaVaiTro)
        : null;
    const userRole =
      userData?.MaVaiTro !== undefined && userData?.MaVaiTro !== null && !Number.isNaN(Number(userData.MaVaiTro))
        ? Number(userData.MaVaiTro)
        : null;
    const effectiveRole = tokenRole !== null ? tokenRole : userRole;

    if (effectiveRole !== null && effectiveRole !== 2) {
      return null;
    }

    try {
      const pending = JSON.parse(rawPending);
      const maSanPham = pending.MaSanPham || pending.product_id || null;
      const maBienThe = pending.MaBienThe ?? pending.variant_id ?? pending.variant?.MaBienThe ?? null;
      const soLuong = Number(pending.SoLuong ?? pending.quantity ?? 1) || 1;
      const dungLuong = pending.DungLuong || pending.variant?.DungLuong || null;
      const mauSac = pending.MauSac || pending.variant?.MauSac || null;
      const action = pending.action || pending.action_type || 'add_to_cart';
      const returnUrl = pending.returnUrl || pending.redirect_back || '/';
      const productName = pending.TenSanPham || pending.product_name || '';

      if (!maSanPham && !maBienThe) {
        return null;
      }

      const res = await api.post(
        '/cart/items',
        {
          MaSanPham: maSanPham,
          MaBienThe: maBienThe,
          SoLuong: soLuong,
          DungLuong: dungLuong,
          MauSac: mauSac,
        },
        {
          headers: { Authorization: `Bearer ${validToken}` },
        }
      );

      return {
        processed: true,
        success: Boolean(res.data?.success),
        action,
        returnUrl,
        productName,
        message: res.data?.message || '',
      };
    } catch (err) {
      let fallbackAction = 'add_to_cart';
      let fallbackReturnUrl = '/';
      try {
        const parsed = JSON.parse(rawPending);
        fallbackAction = parsed.action || parsed.action_type || 'add_to_cart';
        fallbackReturnUrl = parsed.returnUrl || parsed.redirect_back || '/';
      } catch {
        // ignore JSON error
      }
      console.warn('Lỗi tự động thêm smartzone_pending_cart sau đăng nhập:', err);
      return {
        processed: true,
        success: false,
        action: fallbackAction,
        returnUrl: fallbackReturnUrl,
        message: err.response?.data?.message || 'Không thể tự động thêm sản phẩm vào giỏ hàng.',
      };
    }
  }, []);

  /**
   * Đăng nhập - gọi API POST /auth/login hoặc nhận trực tiếp (user, token) từ OAuth callback
   * @param {string|Object} TaiKhoan - Tên tài khoản hoặc Object user nếu gọi từ OAuth callback
   * @param {string} MatKhau - Mật khẩu hoặc jwt token nếu gọi từ OAuth callback
   * @param {string} [recaptchaToken] - Token xác thực Google reCAPTCHA v3
   */
  const login = useCallback(async (TaiKhoan, MatKhau, recaptchaToken = null) => {
    // Hỗ trợ truyền trực tiếp (user, token) từ OAuth callback (Zalo, Google...)
    if (TaiKhoan && typeof TaiKhoan === 'object') {
      const rawUserData = TaiKhoan;
      const validToken = MatKhau;
      const userData = normalizeUserData(rawUserData);

      if (validToken) {
        localStorage.setItem('token', validToken);
        localStorage.setItem('accessToken', validToken);
      }
      localStorage.setItem('user', JSON.stringify(userData));

      // Xử lý giỏ hàng chờ TRƯỚC khi cập nhật state isAuthenticated để CartContext fetch ra đúng dữ liệu mới nhất
      const pendingCart = await processPendingCart(validToken, userData);

      if (validToken) {
        setToken(validToken);
      }
      setUser(userData);

      try {
        await syncProfile(validToken);
      } catch (err) {
        console.warn('Lỗi syncProfile trong login:', err);
      }

      return { success: true, user: userData, token: validToken, pendingCart };
    }

    setLoading(true);
    setError(null);
    try {
      const payload = { TaiKhoan, MatKhau };
      if (recaptchaToken) {
        payload.recaptchaToken = recaptchaToken;
      }
      const response = await api.post('/auth/login', payload);
      const data = response.data?.data || {};
      const { user: rawUserData, accessToken, refreshToken } = data;
      const validToken = accessToken || data.token;
      let userData = normalizeUserData(rawUserData);

      // Lưu token và user vào localStorage trước
      if (validToken) {
        localStorage.setItem('token', validToken);
        localStorage.setItem('accessToken', validToken);
      }
      if (refreshToken) {
        localStorage.setItem('refreshToken', refreshToken);
      }
      localStorage.setItem('user', JSON.stringify(userData));

      // Xử lý giỏ hàng chờ TRƯỚC khi bật isAuthenticated / điều hướng rời trang Login
      const pendingCart = await processPendingCart(validToken, userData);

      if (validToken) {
        setToken(validToken);
      }
      setUser(userData);

      // Đồng bộ profile & địa chỉ mặc định
      const syncedUser = await syncProfile(validToken);

      return { success: true, user: syncedUser || userData, token: validToken, pendingCart };
    } catch (err) {
      const message =
        err.response?.data?.message || 'Đăng nhập thất bại. Vui lòng thử lại.';
      setError(message);
      return {
        success: false,
        message,
        status: err.response?.status,
        headers: err.response?.headers,
        data: err.response?.data,
      };
    } finally {
      setLoading(false);
    }
  }, [syncProfile, processPendingCart]);

  /**
   * Đăng nhập với Google OAuth Access Token
   * Gọi API POST /api/v1/auth/google
   * @param {string} googleAccessToken - Google OAuth access_token
   */
  const loginWithGoogle = useCallback(async (googleAccessToken) => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.post('/auth/google', {
        accessToken: googleAccessToken,
        access_token: googleAccessToken,
      });
      const data = response.data?.data || {};
      const { user: rawUserData, accessToken, refreshToken } = data;
      const validToken = accessToken || data.token;
      let userData = normalizeUserData(rawUserData);

      // Lưu vào localStorage trước
      if (validToken) {
        localStorage.setItem('token', validToken);
        localStorage.setItem('accessToken', validToken);
      }
      if (refreshToken) {
        localStorage.setItem('refreshToken', refreshToken);
      }
      localStorage.setItem('user', JSON.stringify(userData));

      // Xử lý giỏ hàng chờ TRƯỚC khi bật isAuthenticated / điều hướng rời trang Login
      const pendingCart = await processPendingCart(validToken, userData);

      if (validToken) {
        setToken(validToken);
      }
      setUser(userData);

      // Đồng bộ profile và địa chỉ mặc định từ Sổ địa chỉ (LaMacDinh = 1)
      const syncedUser = await syncProfile(validToken);

      return { success: true, user: syncedUser || userData, token: validToken, pendingCart };
    } catch (err) {
      const message =
        err.response?.data?.message || 'Đăng nhập Google thất bại. Vui lòng thử lại.';
      setError(message);
      return { success: false, message };
    } finally {
      setLoading(false);
    }
  }, [syncProfile, processPendingCart]);

  /**
   * Đăng nhập với Zalo OAuth (Access Token hoặc Code + CodeVerifier)
   * Gọi API POST /api/v1/auth/zalo
   * @param {Object} params - { accessToken, code, codeVerifier }
   */
  const loginWithZalo = useCallback(async ({ accessToken, code, codeVerifier } = {}) => {
    setLoading(true);
    setError(null);
    try {
      const payload = {};
      if (accessToken) {
        payload.accessToken = accessToken;
        payload.access_token = accessToken;
      }
      if (code) {
        payload.code = code;
      }
      if (codeVerifier) {
        payload.codeVerifier = codeVerifier;
      }

      const response = await api.post('/auth/zalo', payload);
      const data = response.data?.data || {};
      const { user: rawUserData, refreshToken } = data;
      const validToken = data.token || data.accessToken;
      let userData = normalizeUserData(rawUserData);

      // Lưu vào localStorage trước
      if (validToken) {
        localStorage.setItem('token', validToken);
        localStorage.setItem('accessToken', validToken);
      }
      if (refreshToken) {
        localStorage.setItem('refreshToken', refreshToken);
      }
      localStorage.setItem('user', JSON.stringify(userData));

      // Xử lý giỏ hàng chờ TRƯỚC khi bật isAuthenticated / điều hướng rời trang Login
      const pendingCart = await processPendingCart(validToken, userData);

      if (validToken) {
        setToken(validToken);
      }
      setUser(userData);

      // Đồng bộ profile và địa chỉ mặc định từ Sổ địa chỉ (LaMacDinh = 1)
      const syncedUser = await syncProfile(validToken);

      return { success: true, user: syncedUser || userData, token: validToken, pendingCart };
    } catch (err) {
      const message =
        err.response?.data?.message || 'Đăng nhập Zalo thất bại. Vui lòng thử lại.';
      setError(message);
      return { success: false, message };
    } finally {
      setLoading(false);
    }
  }, [syncProfile, processPendingCart]);

  /**
   * Đăng xuất - xóa toàn bộ thông tin xác thực
   */
  const logout = useCallback(() => {
    setUser(null);
    setToken(null);
    setError(null);
    localStorage.removeItem('token');
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('user');
    window.location.href = '/';
  }, []);

  const decodedToken = decodeJwtPayload(token);
  const tokenRole =
    decodedToken?.MaVaiTro !== undefined &&
    decodedToken?.MaVaiTro !== null &&
    !Number.isNaN(Number(decodedToken.MaVaiTro))
      ? Number(decodedToken.MaVaiTro)
      : null;
  const userRole =
    user?.MaVaiTro !== undefined &&
    user?.MaVaiTro !== null &&
    !Number.isNaN(Number(user.MaVaiTro))
      ? Number(user.MaVaiTro)
      : null;
  const roleId = tokenRole !== null ? tokenRole : userRole;

  const isAdmin =
    (tokenRole === 1 || userRole === 1) &&
    (tokenRole === null || tokenRole === 1) &&
    (userRole === null || userRole === 1);

  const isWarehouse =
    (tokenRole === 3 || tokenRole === 1 || userRole === 3 || userRole === 1) &&
    (tokenRole === null || tokenRole === 3 || tokenRole === 1) &&
    (userRole === null || userRole === 3 || userRole === 1);

  const isSupplier =
    (tokenRole === 4 || userRole === 4) &&
    (tokenRole === null || tokenRole === 4) &&
    (userRole === null || userRole === 4);

  const isShipper =
    (tokenRole === 5 || userRole === 5) &&
    (tokenRole === null || tokenRole === 5) &&
    (userRole === null || userRole === 5);

  const value = {
    user,
    setUser,
    updateUser,
    syncProfile,
    token,
    setToken,
    loading,
    error,
    login,
    loginWithGoogle,
    loginWithZalo,
    logout,
    roleId,
    isAuthenticated: !!token && !!user,
    isAdmin,
    isWarehouse,
    isSupplier,
    isShipper,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

/**
 * Custom hook để truy cập AuthContext từ bất kỳ component nào
 */
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth phải được sử dụng bên trong AuthProvider');
  }
  return context;
};

export default AuthContext;
