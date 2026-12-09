import { useState, useEffect, useRef } from 'react';
import { useNavigate, Navigate, Link, useLocation } from 'react-router-dom';
import { useGoogleLogin } from '@react-oauth/google';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { GoogleReCaptchaProvider, useGoogleReCaptcha } from 'react-google-recaptcha-v3';
import toast from 'react-hot-toast';
import api from '../../services/api';
import Navbar from '../../components/user/Navbar';
import Footer from '../../components/user/Footer';
import {
  Loader2,
  Lock,
  CheckCircle2,
  AlertCircle,
  Mail,
  Eye,
  EyeOff,
  ArrowRight,
  Home,
  ChevronRight,
  ShieldCheck,
  Sparkles,
  Ticket,
  CreditCard,
  Truck,
  Smartphone,
} from 'lucide-react';

const RECAPTCHA_SITE_KEY =
  import.meta.env.VITE_RECAPTCHA_SITE_KEY || '6LcWRQkuAAAAAHATGbDWPmg2432V6GA8uFLpatuu';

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
 * Lấy MaVaiTro từ JWT Token (ưu tiên) hoặc từ user object.
 */
const getRoleFromAuth = (userData, jwtToken) => {
  const activeToken =
    jwtToken ||
    (typeof window !== 'undefined'
      ? localStorage.getItem('token') || localStorage.getItem('accessToken')
      : null);
  const decoded = decodeJwtPayload(activeToken);
  if (decoded?.MaVaiTro !== undefined && decoded?.MaVaiTro !== null) {
    const tokenRole = Number(decoded.MaVaiTro);
    if (!Number.isNaN(tokenRole)) return tokenRole;
  }
  if (userData?.MaVaiTro !== undefined && userData?.MaVaiTro !== null) {
    const userRole = Number(userData.MaVaiTro);
    if (!Number.isNaN(userRole)) return userRole;
  }
  return null;
};

/**
 * Xác định đường dẫn điều hướng sau khi đăng nhập dựa theo MaVaiTro:
 *  - 1 (Admin)              -> /admin/dashboard
 *  - 3 (Nhân viên Kho)      -> /warehouse/fulfillment
 *  - 4 (Nhà cung cấp)       -> /supplier/orders
 *  - 5 (Nhân viên giao hàng)-> /shipper/deliveries
 *  - 2 (Khách hàng)         -> /
 */
const getRedirectPathByRole = (userData, jwtToken) => {
  const roleId = getRoleFromAuth(userData, jwtToken);
  if (roleId === 1) return '/admin/dashboard';
  if (roleId === 3) return '/warehouse/fulfillment';
  if (roleId === 4) return '/supplier/orders';
  if (roleId === 5) return '/shipper/deliveries';
  return '/';
};

const MEMBER_PERKS = [
  {
    icon: Sparkles,
    title: 'So sánh & Tư vấn AI trực tiếp',
    desc: 'Tra cứu thông số chi tiết, đặt cạnh cấu hình và nhận gợi ý máy phù hợp ngay khi chọn mua.',
  },
  {
    icon: Ticket,
    title: 'Áp dụng đồng thời đa Voucher',
    desc: 'Kết hợp cùng lúc 01 mã giảm giá đơn hàng và 01 mã Freeship trên cùng một lần thanh toán.',
  },
  {
    icon: CreditCard,
    title: 'Thanh toán nội địa linh hoạt',
    desc: 'Hỗ trợ thanh toán khi nhận hàng (COD), cổng VNPay và ví điện tử ZaloPay.',
  },
  {
    icon: Truck,
    title: 'Theo dõi đơn hàng minh bạch',
    desc: 'Cập nhật rõ ràng từng chặng từ xác nhận, đóng gói tại kho đến giao hàng tận tay.',
  },
];

/**
 * LoginPageContent – SmartZone Ecommerce
 * Bố cục Split-screen trên Desktop (cột đặc quyền thành viên SmartZone + form đăng nhập),
 * thu gọn thành card trung tâm cân đối trên Mobile.
 */
const LoginPageContent = () => {
  // ── 1. Context & Navigation Hooks ──────────────────────────────────────────
  const {
    login,
    loginWithGoogle,
    loginWithZalo,
    setToken,
    setUser,
    loading,
    error,
    isAuthenticated,
    user,
    token,
  } = useAuth();
  const { fetchCart } = useCart();
  const googleReCaptcha = useGoogleReCaptcha();
  const executeRecaptcha = googleReCaptcha?.executeRecaptcha;
  const navigate = useNavigate();
  const location = useLocation();
  const isHandlingAuthRef = useRef(false);

  // ── 2. State Hooks ──────────────────────────────────────────────────────────
  const [form, setForm] = useState({ TaiKhoan: '', MatKhau: '', rememberMe: false });
  const [showPassword, setShowPassword] = useState(false);
  const [localErr, setLocalErr] = useState(null);
  const [successBanner, setSuccessBanner] = useState('');
  const [touched, setTouched] = useState({ TaiKhoan: false, MatKhau: false });
  const [shake, setShake] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [logoError, setLogoError] = useState(false);

  // Rate Limiting State (Khóa sau 5 lần sai liên tiếp, đếm ngược 60s)
  const [isLocked, setIsLocked] = useState(false);
  const [lockoutRemaining, setLockoutRemaining] = useState(0);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [isZaloLoading, setIsZaloLoading] = useState(false);

  // ── 3. Third-party Auth Hooks ───────────────────────────────────────────────
  const completePostLoginNavigation = async (
    { user: authUser, token: authToken, pendingCart },
    defaultSuccessMessage
  ) => {
    await fetchCart(authToken);

    const dest = getRedirectPathByRole(authUser, authToken);

    if (pendingCart?.processed) {
      if (pendingCart.success) {
        toast.success('Đã tự động thêm sản phẩm vào giỏ hàng của bạn', {
          id: 'login-toast',
          duration: 3500,
        });
        if (pendingCart.action === 'buy_now') {
          navigate('/checkout', { replace: true });
        } else {
          navigate(pendingCart.returnUrl || '/', { replace: true });
        }
        return;
      }

      toast.error(
        pendingCart.message || 'Không thể tự động thêm sản phẩm vào giỏ hàng.',
        { id: 'pending-cart-error', duration: 4000 }
      );
      navigate(pendingCart.returnUrl || dest, { replace: true });
      return;
    }

    toast.success(defaultSuccessMessage, { id: 'login-toast' });
    navigate(dest, { replace: true });
  };

  // Google OAuth Login Hook
  const handleGoogleLogin = useGoogleLogin({
    scope: 'openid profile email',
    onSuccess: async (tokenResponse) => {
      isHandlingAuthRef.current = true;
      setIsGoogleLoading(true);
      try {
        let userData;
        let jwtToken;
        let pendingCart = null;
        if (typeof loginWithGoogle === 'function') {
          const res = await loginWithGoogle(tokenResponse.access_token);
          if (!res.success) {
            toast.error(res.message || 'Đăng nhập Google thất bại.', { id: 'login-toast' });
            return;
          }
          userData = res.user;
          jwtToken = res.token;
          pendingCart = res.pendingCart || null;
        } else {
          const response = await api.post('/auth/google', {
            accessToken: tokenResponse.access_token,
            access_token: tokenResponse.access_token,
          });
          const data = response.data.data;
          userData = data.user;
          jwtToken = data.token || data.accessToken;
          if (setToken) setToken(jwtToken);
          if (setUser) setUser(userData);
          localStorage.setItem('token', jwtToken);
          localStorage.setItem('accessToken', jwtToken);
          localStorage.setItem('user', JSON.stringify(userData));
          if (data.refreshToken) {
            localStorage.setItem('refreshToken', data.refreshToken);
          }
        }

        await completePostLoginNavigation(
          { user: userData, token: jwtToken, pendingCart },
          `Đăng nhập Google thành công! Chào mừng ${userData?.TaiKhoan || 'bạn'}.`
        );
      } catch (err) {
        console.error('Lỗi khi đăng nhập Google:', err);
        const errMsg =
          err.response?.data?.message || 'Đăng nhập Google thất bại. Vui lòng thử lại.';
        toast.error(errMsg, { id: 'login-toast' });
      } finally {
        isHandlingAuthRef.current = false;
        setIsGoogleLoading(false);
      }
    },
    onError: (errorResponse) => {
      console.error('Lỗi Google OAuth Popup:', errorResponse);
      toast.error('Đăng nhập Google không thành công hoặc cửa sổ popup đã bị đóng.', {
        id: 'login-toast',
      });
    },
  });

  // ── 4. Effect Hooks ─────────────────────────────────────────────────────────
  useEffect(() => {
    const autofillEmail = location.state?.email || location.state?.registeredAccount || '';
    const autofillPassword = location.state?.password || location.state?.registeredPassword || '';

    if (autofillEmail || autofillPassword) {
      setForm((prev) => ({
        ...prev,
        ...(autofillEmail ? { TaiKhoan: autofillEmail } : {}),
        ...(autofillPassword ? { MatKhau: autofillPassword } : {}),
      }));
    }

    if (location.state?.message) {
      setSuccessBanner(location.state.message);
    }
  }, [location.state]);

  useEffect(() => {
    const checkLockout = () => {
      const storedUntil = localStorage.getItem('login_lockout_until');
      if (storedUntil) {
        const until = parseInt(storedUntil, 10);
        const now = Date.now();
        if (now < until) {
          setIsLocked(true);
          setLockoutRemaining(Math.ceil((until - now) / 1000));
        } else {
          setIsLocked(false);
          setLockoutRemaining(0);
          localStorage.removeItem('login_lockout_until');
          localStorage.removeItem('login_failed_attempts');
        }
      } else {
        setIsLocked(false);
        setLockoutRemaining(0);
      }
    };

    checkLockout();
    const interval = setInterval(checkLockout, 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!window.Zalo) {
      const script = document.createElement('script');
      script.src = 'https://sp.zalo.me/plugins/sdk.js';
      script.async = true;
      script.onload = () => {
        try {
          if (window.Zalo && typeof window.Zalo.init === 'function') {
            window.Zalo.init({
              version: '2.0',
              appId: import.meta.env.VITE_ZALO_APP_ID || '4287436940154377836',
              redirectUrl: `${window.location.origin}/auth/zalo/callback`,
            });
          }
        } catch (e) {
          console.warn('Lỗi khi khởi tạo Zalo JS SDK:', e);
        }
      };
      document.body.appendChild(script);
    }
  }, []);

  // ── 5. Early Return ─────────────────────────────────────────────────────────
  if (
    isAuthenticated &&
    !isSubmitting &&
    !isGoogleLoading &&
    !isZaloLoading &&
    !isHandlingAuthRef.current
  ) {
    const dest = getRedirectPathByRole(user, token);
    return <Navigate to={dest} replace />;
  }

  // ── 6. Handlers ─────────────────────────────────────────────────────────────
  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
    if (localErr) setLocalErr(null);
  };

  const handleBlur = (e) => {
    setTouched((prev) => ({ ...prev, [e.target.name]: true }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (isLocked) {
      const msg =
        lockoutRemaining <= 60
          ? `Hệ thống tạm khóa do nhập sai nhiều lần. Vui lòng chờ đếm ngược ${lockoutRemaining}s!`
          : `Tài khoản tạm thời bị khóa. Vui lòng thử lại sau ${Math.floor(lockoutRemaining / 60)} phút ${lockoutRemaining % 60} giây.`;
      setLocalErr(msg);
      toast.error(msg, { id: 'login-toast' });
      return;
    }

    setTouched({ TaiKhoan: true, MatKhau: true });
    setLocalErr(null);

    if (!form.TaiKhoan.trim() || !form.MatKhau.trim()) {
      const errMsg = 'Vui lòng nhập đầy đủ email và mật khẩu.';
      setLocalErr(errMsg);
      toast.error(errMsg, { id: 'login-toast' });
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(form.TaiKhoan.trim())) {
      const errMsg = 'Địa chỉ email không đúng định dạng.';
      setLocalErr(errMsg);
      toast.error(errMsg, { id: 'login-toast' });
      return;
    }

    isHandlingAuthRef.current = true;
    setIsSubmitting(true);

    try {
      let recaptchaToken = '';
      if (typeof executeRecaptcha === 'function') {
        try {
          recaptchaToken = await executeRecaptcha('login');
        } catch (recaptchaErr) {
          console.error('Lỗi khi thực thi executeRecaptcha:', recaptchaErr);
        }
      } else if (typeof window.grecaptcha?.execute === 'function') {
        try {
          recaptchaToken = await window.grecaptcha.execute(RECAPTCHA_SITE_KEY, { action: 'login' });
        } catch (recaptchaErr) {
          console.error('Lỗi khi thực thi window.grecaptcha:', recaptchaErr);
        }
      }

      const result = await login(form.TaiKhoan.trim(), form.MatKhau, recaptchaToken);

      if (result.success) {
        localStorage.removeItem('login_failed_attempts');
        localStorage.removeItem('login_lockout_until');

        await completePostLoginNavigation(
          result,
          'Đăng nhập thành công! Đang chuyển hướng...'
        );
      } else {
        const isRateLimitResponse = result.status === 429;
        const storedAttempts = parseInt(localStorage.getItem('login_failed_attempts') || '0', 10);
        const newAttempts = storedAttempts + 1;

        if (newAttempts >= 5 || isRateLimitResponse) {
          const lockoutSeconds = 60;
          const lockoutTime = Date.now() + lockoutSeconds * 1000;
          localStorage.setItem('login_lockout_until', lockoutTime.toString());
          localStorage.removeItem('login_failed_attempts');
          setIsLocked(true);
          setLockoutRemaining(lockoutSeconds);

          const lockMsg = `Bạn đã thử đăng nhập sai 5 lần. Vui lòng chờ 60s trước khi thử lại!`;
          setLocalErr(lockMsg);
          toast.error(lockMsg, { id: 'login-toast', duration: 5000 });
        } else {
          localStorage.setItem('login_failed_attempts', newAttempts.toString());
          const errMsg = `${result.message || 'Tài khoản hoặc mật khẩu không chính xác'} (Nhập sai ${newAttempts}/5 lần)`;
          setLocalErr(errMsg);
          toast.error(errMsg, { id: 'login-toast' });
        }

        setShake(true);
        setTimeout(() => setShake(false), 600);
      }
    } finally {
      isHandlingAuthRef.current = false;
      setIsSubmitting(false);
    }
  };

  const generatePKCE = async () => {
    const charset = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
    const array = new Uint8Array(43);
    window.crypto.getRandomValues(array);
    let verifier = '';
    for (let i = 0; i < array.length; i++) {
      verifier += charset[array[i] % charset.length];
    }
    const encoder = new TextEncoder();
    const data = encoder.encode(verifier);
    const digest = await window.crypto.subtle.digest('SHA-256', data);
    const challenge = btoa(String.fromCharCode(...new Uint8Array(digest)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    return { verifier, challenge };
  };

  const handleZaloLogin = async () => {
    setIsZaloLoading(true);
    try {
      const appId = import.meta.env.VITE_ZALO_APP_ID || '4287436940154377836';
      const redirectUri = `${window.location.origin}/auth/zalo/callback`;
      const state = Math.random().toString(36).substring(2, 15);

      const { verifier, challenge } = await generatePKCE();
      sessionStorage.setItem('zalo_code_verifier', verifier);
      sessionStorage.setItem('zalo_auth_state', state);

      const zaloAuthUrl = `https://oauth.zaloapp.com/v4/permission?app_id=${appId}&redirect_uri=${encodeURIComponent(
        redirectUri
      )}&code_challenge=${challenge}&state=${state}`;

      const width = 500;
      const height = 650;
      const left = window.screenX + Math.max(0, (window.outerWidth - width) / 2);
      const top = window.screenY + Math.max(0, (window.outerHeight - height) / 2);

      const popup = window.open(
        zaloAuthUrl,
        'zalo_login_popup',
        `width=${width},height=${height},top=${top},left=${left},toolbar=no,menubar=no,status=no,resizable=yes,scrollbars=yes`
      );

      if (!popup || popup.closed || typeof popup.closed === 'undefined') {
        window.location.href = zaloAuthUrl;
        return;
      }

      const handlePopupMessage = async (event) => {
        if (event.origin !== window.location.origin) return;

        if (event.data?.type === 'ZALO_AUTH_SUCCESS') {
          window.removeEventListener('message', handlePopupMessage);
          clearInterval(checkPopupClosed);
          isHandlingAuthRef.current = true;

          try {
            const userData = event.data.user;
            const userToken = event.data.token;
            let loginRes = null;
            if (userData && userToken && typeof login === 'function') {
              loginRes = await login(userData, userToken);
            }
            if (userToken) {
              localStorage.setItem('token', userToken);
              localStorage.setItem('accessToken', userToken);
            }
            if (userData) {
              localStorage.setItem('user', JSON.stringify(userData));
            }

            const pendingCart = event.data.pendingCart || loginRes?.pendingCart || null;
            if (pendingCart) {
              await completePostLoginNavigation(
                { user: userData, token: userToken, pendingCart },
                `Đăng nhập Zalo thành công! Chào mừng ${userData?.TaiKhoan || 'bạn'}.`
              );
            } else {
              await fetchCart(userToken);
              toast.success(`Đăng nhập Zalo thành công! Chào mừng ${userData?.TaiKhoan || 'bạn'}.`, {
                id: 'login-toast',
              });
              const roleDest = getRedirectPathByRole(userData, userToken);
              const target =
                event.data.redirectTarget && event.data.redirectTarget !== '/'
                  ? event.data.redirectTarget
                  : roleDest;
              navigate(target, { replace: true });
            }
          } finally {
            isHandlingAuthRef.current = false;
            setIsZaloLoading(false);
          }
        } else if (event.data?.type === 'ZALO_AUTH_ERROR') {
          window.removeEventListener('message', handlePopupMessage);
          clearInterval(checkPopupClosed);
          setIsZaloLoading(false);
          toast.error(event.data.message || 'Đăng nhập Zalo không thành công.', {
            id: 'login-toast',
          });
        }
      };

      window.addEventListener('message', handlePopupMessage);

      const checkPopupClosed = setInterval(() => {
        if (popup.closed) {
          clearInterval(checkPopupClosed);
          window.removeEventListener('message', handlePopupMessage);
          setIsZaloLoading(false);
        }
      }, 700);
    } catch (err) {
      console.error('Lỗi khi mở đăng nhập Zalo:', err);
      setIsZaloLoading(false);
      toast.error('Không thể kết nối cổng đăng nhập Zalo. Vui lòng thử lại.', {
        id: 'login-toast',
      });
    }
  };

  const formatLockTime = (totalSeconds) => {
    if (totalSeconds <= 60) {
      return `${totalSeconds}s`;
    }
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  const displayError = localErr || error;
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const taiKhoanEmpty = touched.TaiKhoan && !form.TaiKhoan.trim();
  const taiKhoanInvalid =
    touched.TaiKhoan && form.TaiKhoan.trim() && !emailRegex.test(form.TaiKhoan.trim());
  const taiKhoanBad = taiKhoanEmpty || taiKhoanInvalid;
  const matKhauBad = touched.MatKhau && !form.MatKhau.trim();

  return (
    <div className="min-h-screen bg-canvas font-sans text-ink antialiased flex flex-col">
      <Navbar />

      <main className="flex-1 w-full">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
          {/* Breadcrumb */}
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 text-xs text-ink-muted mb-6"
          >
            <Link
              to="/"
              className="inline-flex items-center gap-1 hover:text-brand-700 transition-colors"
            >
              <Home className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Trang chủ</span>
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
            <span className="font-semibold text-ink">Đăng nhập tài khoản</span>
          </nav>

          {/* Split-Screen Auth Shell */}
          <div
            className={`w-full max-w-5xl mx-auto bg-surface-card rounded-2xl border border-line shadow-card overflow-hidden grid grid-cols-1 lg:grid-cols-12 ${
              shake ? 'animate-[shake_0.5s_ease-in-out]' : ''
            }`}
          >
            {/* ── CỘT TRÁI (Desktop): Đặc quyền thành viên SmartZone ── */}
            <aside className="hidden lg:flex lg:col-span-5 bg-brand-900 text-white p-9 flex-col justify-between relative overflow-hidden">
              {/* Crisp geometric accent ring (subtle architectural linework) */}
              <svg
                aria-hidden="true"
                className="absolute -bottom-24 -right-24 w-72 h-72 text-brand-700/40 pointer-events-none"
                viewBox="0 0 240 240"
                fill="none"
              >
                <circle cx="120" cy="120" r="110" stroke="currentColor" strokeWidth="1.25" />
                <circle cx="120" cy="120" r="76" stroke="currentColor" strokeWidth="1" strokeDasharray="6 6" />
                <circle cx="120" cy="120" r="42" stroke="currentColor" strokeWidth="1" />
              </svg>

              <div className="relative z-10">
                {/* SmartZone Logo */}
                <Link to="/" className="inline-flex items-center gap-2.5 mb-8">
                  <div className="w-9 h-9 rounded-xl bg-white p-1.5 flex items-center justify-center shrink-0">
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
                  <span className="font-display text-lg font-extrabold tracking-tight text-white">
                    SmartZone
                  </span>
                </Link>

                <h2 className="font-display text-2xl font-bold tracking-tight text-white leading-snug">
                  Đặc quyền tài khoản SmartZone
                </h2>
                <p className="text-sm text-brand-200 mt-2.5 leading-relaxed">
                  Đăng nhập để đồng bộ giỏ hàng, lưu mã ưu đãi và theo dõi trọn vẹn hành trình đơn hàng thiết bị di động của bạn.
                </p>

                {/* Danh sách 4 đặc quyền thực tế (không card lồng card) */}
                <ul className="mt-8 divide-y divide-white/10">
                  {MEMBER_PERKS.map(({ icon: Icon, title, desc }) => (
                    <li key={title} className="py-4 first:pt-0 last:pb-0 flex items-start gap-3.5">
                      <div className="w-9 h-9 rounded-xl bg-brand-800 border border-brand-700/80 flex items-center justify-center shrink-0 text-brand-200">
                        <Icon className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-display text-sm font-semibold text-white leading-snug">
                          {title}
                        </p>
                        <p className="text-xs text-brand-200/90 mt-1 leading-relaxed">{desc}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="relative z-10 pt-6 mt-6 border-t border-white/10 flex items-center justify-between text-xs text-brand-200">
                <span>SmartZone Việt Nam</span>
                <span className="inline-flex items-center gap-1.5 text-white font-medium">
                  <ShieldCheck className="w-4 h-4 text-brand-300" aria-hidden="true" />
                  Xác thực an toàn
                </span>
              </div>
            </aside>

            {/* ── CỘT PHẢI: Form Đăng nhập ── */}
            <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-between">
              <div>
                {/* Compact Brand Header on Mobile */}
                <div className="flex lg:hidden items-center gap-2.5 pb-5 mb-5 border-b border-line-subtle">
                  <div className="w-8 h-8 rounded-lg bg-surface-subtle border border-line p-1 flex items-center justify-center shrink-0">
                    {!logoError ? (
                      <img
                        src="/assets/logo.png"
                        alt="SmartZone"
                        className="w-full h-full object-contain"
                        onError={() => setLogoError(true)}
                      />
                    ) : (
                      <Smartphone className="w-4 h-4 text-brand-700" aria-hidden="true" />
                    )}
                  </div>
                  <span className="font-display text-base font-extrabold text-ink tracking-tight">
                    Smart<span className="text-brand-700">Zone</span>
                  </span>
                </div>

                {/* Form Title */}
                <div className="mb-6">
                  <h1 className="font-display text-2xl sm:text-[26px] font-extrabold text-ink tracking-tight leading-tight">
                    Đăng nhập tài khoản
                  </h1>
                  <p className="text-sm text-ink-muted mt-1.5">
                    Nhập email và mật khẩu để tiếp tục mua sắm hoặc truy cập cổng làm việc SmartZone.
                  </p>
                </div>

                {/* Success Banner */}
                {successBanner && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 px-4 py-3 mb-5 rounded-xl bg-status-success-bg border border-status-success-border text-status-success-text text-sm"
                  >
                    <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-status-success" aria-hidden="true" />
                    <span>{successBanner}</span>
                  </div>
                )}

                {/* Error Banner */}
                {displayError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 px-4 py-3 mb-5 rounded-xl bg-status-danger-bg border border-status-danger-border text-status-danger-text text-sm"
                  >
                    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-status-danger" aria-hidden="true" />
                    <span>{displayError}</span>
                  </div>
                )}

                {/* Login Form */}
                <form
                  className="space-y-4"
                  id="smartzone-login-form"
                  onSubmit={handleSubmit}
                  noValidate
                >
                  {/* Email */}
                  <div>
                    <label
                      className="block text-sm font-semibold text-ink mb-1.5"
                      htmlFor="identifier"
                    >
                      Địa chỉ Email <span className="text-status-danger">*</span>
                    </label>
                    <div className="relative flex items-center">
                      <Mail
                        className="w-4 h-4 text-ink-subtle absolute left-3.5 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        className={`w-full h-11 pl-10 pr-4 bg-canvas border rounded-xl text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:bg-surface-card focus:ring-2 transition-colors disabled:opacity-55 disabled:cursor-not-allowed ${
                          taiKhoanBad
                            ? 'border-status-danger focus:border-status-danger focus:ring-status-danger/20'
                            : 'border-line-strong focus:border-brand-600 focus:ring-brand-500/20'
                        }`}
                        id="identifier"
                        name="TaiKhoan"
                        placeholder="nhapemail@example.com"
                        type="email"
                        autoComplete="email"
                        autoFocus
                        value={form.TaiKhoan}
                        onChange={handleChange}
                        onBlur={handleBlur}
                        disabled={loading || isSubmitting || isLocked}
                        required
                      />
                    </div>
                    {taiKhoanBad && (
                      <p className="mt-1.5 text-xs font-medium text-status-danger flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          {taiKhoanEmpty
                            ? 'Vui lòng nhập địa chỉ email.'
                            : 'Địa chỉ email không đúng định dạng.'}
                        </span>
                      </p>
                    )}
                  </div>

                  {/* Password */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-sm font-semibold text-ink" htmlFor="password">
                        Mật khẩu <span className="text-status-danger">*</span>
                      </label>
                      <Link
                        to="/forgot-password"
                        state={{ email: form.TaiKhoan }}
                        className="text-xs font-semibold text-brand-700 hover:text-brand-800 hover:underline transition-colors"
                      >
                        Quên mật khẩu?
                      </Link>
                    </div>
                    <div className="relative flex items-center">
                      <Lock
                        className="w-4 h-4 text-ink-subtle absolute left-3.5 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        className={`w-full h-11 pl-10 pr-11 bg-canvas border rounded-xl text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:bg-surface-card focus:ring-2 transition-colors disabled:opacity-55 disabled:cursor-not-allowed ${
                          matKhauBad
                            ? 'border-status-danger focus:border-status-danger focus:ring-status-danger/20'
                            : 'border-line-strong focus:border-brand-600 focus:ring-brand-500/20'
                        }`}
                        id="password"
                        name="MatKhau"
                        placeholder="Nhập mật khẩu của bạn"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={form.MatKhau}
                        onChange={handleChange}
                        onBlur={handleBlur}
                        disabled={loading || isSubmitting || isLocked}
                        required
                      />
                      <button
                        aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                        className="absolute right-2.5 w-8 h-8 flex items-center justify-center rounded-lg text-ink-subtle hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer disabled:opacity-50"
                        id="toggle-password-btn"
                        onClick={() => setShowPassword((prev) => !prev)}
                        type="button"
                        tabIndex={-1}
                        disabled={loading || isSubmitting || isLocked}
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <Eye className="w-4 h-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                    {matKhauBad && (
                      <p className="mt-1.5 text-xs font-medium text-status-danger flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Vui lòng nhập mật khẩu.</span>
                      </p>
                    )}
                  </div>

                  {/* Remember Me */}
                  <div className="flex items-center justify-between pt-0.5">
                    <label className="inline-flex items-center gap-2 cursor-pointer select-none group">
                      <input
                        className="w-4 h-4 rounded border-line-strong text-brand-700 focus:ring-brand-500 accent-brand-700 cursor-pointer"
                        id="remember-device"
                        name="rememberMe"
                        type="checkbox"
                        checked={form.rememberMe}
                        onChange={handleChange}
                        disabled={loading || isSubmitting || isLocked}
                      />
                      <span className="text-xs sm:text-sm text-ink-secondary group-hover:text-ink transition-colors">
                        Ghi nhớ đăng nhập trên thiết bị này
                      </span>
                    </label>
                  </div>

                  {/* Primary Submit Button */}
                  <button
                    className={`w-full h-11 px-5 rounded-xl font-display text-sm font-bold transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed ${
                      isLocked
                        ? 'bg-surface-subtle text-status-danger border border-status-danger-border'
                        : 'bg-brand-700 hover:bg-brand-800 active:bg-brand-900 text-white disabled:opacity-65'
                    }`}
                    id="submit-login-btn"
                    type="submit"
                    disabled={loading || isSubmitting || isLocked}
                  >
                    {isLocked ? (
                      <>
                        <Lock className="w-4 h-4" aria-hidden="true" />
                        <span className="tabular-nums">
                          Tạm khóa ({formatLockTime(lockoutRemaining)})
                        </span>
                      </>
                    ) : loading || isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>Đang xác thực...</span>
                      </>
                    ) : (
                      <>
                        <span>Đăng nhập</span>
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </>
                    )}
                  </button>
                </form>

                {/* Divider */}
                <div className="relative my-6 flex items-center justify-center">
                  <div className="w-full border-t border-line" />
                  <span className="px-3 bg-surface-card text-xs font-medium text-ink-subtle whitespace-nowrap">
                    Hoặc tiếp tục với
                  </span>
                  <div className="w-full border-t border-line" />
                </div>

                {/* Social SSO Buttons */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Google SSO */}
                  <button
                    id="google-login-btn"
                    aria-label="Đăng nhập bằng Google"
                    title="Đăng nhập bằng Google"
                    className="h-11 px-4 flex items-center justify-center gap-2.5 bg-surface-card hover:bg-surface-subtle text-ink text-sm font-semibold rounded-xl border border-line-strong transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                    onClick={() => handleGoogleLogin()}
                    disabled={isGoogleLoading || isZaloLoading || isSubmitting || loading}
                    type="button"
                  >
                    {isGoogleLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin text-brand-700 shrink-0" aria-hidden="true" />
                    ) : (
                      <svg aria-hidden="true" className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                        <path
                          d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                          fill="#4285F4"
                        />
                        <path
                          d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"
                          fill="#34A853"
                        />
                        <path
                          d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.99 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
                          fill="#FBBC05"
                        />
                        <path
                          d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
                          fill="#EA4335"
                        />
                      </svg>
                    )}
                    <span>{isGoogleLoading ? 'Đang kết nối...' : 'Đăng nhập bằng Google'}</span>
                  </button>

                  {/* Zalo SSO */}
                  <button
                    id="zalo-login-btn"
                    aria-label="Đăng nhập bằng Zalo"
                    title="Đăng nhập bằng Zalo"
                    className="h-11 px-4 flex items-center justify-center gap-2.5 bg-[#0068FF] hover:bg-[#0058E0] active:bg-[#004EC9] text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                    onClick={handleZaloLogin}
                    disabled={isZaloLoading || isGoogleLoading || isSubmitting || loading}
                    type="button"
                  >
                    {isZaloLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin text-white shrink-0" aria-hidden="true" />
                    ) : (
                      <span className="w-5 h-5 rounded-full bg-white flex items-center justify-center p-0.5 shrink-0">
                        <svg
                          aria-hidden="true"
                          viewBox="0 0 24 24"
                          className="w-3.5 h-3.5 fill-[#0068FF]"
                          xmlns="http://www.w3.org/2000/svg"
                        >
                          <path d="M12.49 10.2722v-.4496h1.3467v6.3218h-.7704a.576.576 0 01-.5763-.5729l-.0006.0005a3.273 3.273 0 01-1.9372.6321c-1.8138 0-3.2844-1.4697-3.2844-3.2823 0-1.8125 1.4706-3.2822 3.2844-3.2822a3.273 3.273 0 011.9372.6321l.0006.0005zM6.9188 7.7896v.205c0 .3823-.051.6944-.2995 1.0605l-.03.0343c-.0542.0615-.1815.206-.2421.2843L2.024 14.8h4.8948v.7682a.5764.5764 0 01-.5767.5761H0v-.3622c0-.4436.1102-.6414.2495-.8476L4.8582 9.23H.1922V7.7896h6.7266zm8.5513 8.3548a.4805.4805 0 01-.4803-.4798v-7.875h1.4416v8.3548H15.47zM20.6934 9.6C22.52 9.6 24 11.0807 24 12.9044c0 1.8252-1.4801 3.306-3.3066 3.306-1.8264 0-3.3066-1.4808-3.3066-3.306 0-1.8237 1.4802-3.3044 3.3066-3.3044zm-10.1412 5.253c1.0675 0 1.9324-.8645 1.9324-1.9312 0-1.065-.865-1.9295-1.9324-1.9295s-1.9324.8644-1.9324 1.9295c0 1.0667.865 1.9312 1.9324 1.9312zm10.1412-.0033c1.0737 0 1.945-.8707 1.945-1.9453 0-1.073-.8713-1.9436-1.945-1.9436-1.0753 0-1.945.8706-1.945 1.9453 0 1.0746.8697 1.9453 1.945 1.9453z" />
                        </svg>
                      </span>
                    )}
                    <span>{isZaloLoading ? 'Đang kết nối...' : 'Zalo'}</span>
                  </button>
                </div>
              </div>

              {/* Footer Prompt + Security Note (Hairline separated, no card-in-card) */}
              <div className="mt-7 pt-5 border-t border-line-subtle space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                  <span className="text-ink-muted">Chưa có tài khoản SmartZone?</span>
                  <Link
                    to="/register"
                    className="inline-flex items-center gap-1 font-bold text-brand-700 hover:text-brand-800 hover:underline transition-colors"
                  >
                    <span>Đăng ký tài khoản mới</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                </div>

                <p className="text-xs text-ink-subtle flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-status-success shrink-0" aria-hidden="true" />
                  <span>Được bảo vệ bởi Google reCAPTCHA v3 và xác thực phiên đăng nhập an toàn.</span>
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
};

const LoginPage = () => {
  return (
    <GoogleReCaptchaProvider reCaptchaKey={RECAPTCHA_SITE_KEY}>
      <LoginPageContent />
    </GoogleReCaptchaProvider>
  );
};

export default LoginPage;
