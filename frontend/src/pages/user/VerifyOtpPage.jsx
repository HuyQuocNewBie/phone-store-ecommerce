import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../../services/api';
import Navbar from '../../components/user/Navbar';
import Footer from '../../components/user/Footer';
import {
  Loader2,
  Home,
  ChevronRight,
  Mail,
  Pencil,
  Clock,
  RotateCcw,
  AlertCircle,
  Check,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  Lock,
  Info,
  Smartphone,
} from 'lucide-react';

const OTP_TIPS = [
  {
    icon: Clock,
    title: 'Hiệu lực tự động trong 5 phút',
    desc: 'Mã xác thực chỉ dùng một lần và tự động hết hiệu lực sau 5 phút để bảo vệ tài khoản.',
  },
  {
    icon: Lock,
    title: 'Bảo mật riêng tư tuyệt đối',
    desc: 'Không chia sẻ mã OTP với bất kỳ ai. SmartZone không bao giờ yêu cầu mã này qua điện thoại.',
  },
  {
    icon: ShieldCheck,
    title: 'Kích hoạt & mua sắm ngay',
    desc: 'Sau khi xác thực thành công, tài khoản sẵn sàng đồng bộ giỏ hàng, voucher và đơn hàng.',
  },
];

/**
 * VerifyOtpPage — Trang Độc Lập Xác Thực Mã OTP SmartZone
 * Giữ nguyên toàn bộ luồng nhận state từ RegisterPage, POST /auth/verify-otp,
 * gửi lại mã qua POST /auth/register và chuyển hướng về /login.
 */
const VerifyOtpPage = () => {
  const navigate = useNavigate();
  const location = useLocation();

  // ── Lấy state truyền từ RegisterPage ──
  const email = location.state?.email || location.state?.Email || '';
  const phone = location.state?.phone || location.state?.soDienThoai || '';
  const username = location.state?.username || location.state?.TaiKhoan || '';
  const password = location.state?.password || location.state?.MatKhau || '';

  // ── State Dãy 6 ô nhập mã OTP ──
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);
  const otpInputRefs = useRef([]);

  // ── State Thời gian đếm ngược & Loading ──
  const [countdown, setCountdown] = useState(300); // 5 phút = 300 giây
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [otpError, setOtpError] = useState('');
  const [logoError, setLogoError] = useState(false);

  // Fallback hoặc tự động điều hướng về /register nếu không có email/phone
  useEffect(() => {
    if (!email && !phone) {
      toast.error('Không tìm thấy thông tin đăng ký. Vui lòng thực hiện từ Bước 1.', {
        id: 'no-register-state',
        duration: 4000,
      });
      navigate('/register', { replace: true });
    }
  }, [email, phone, navigate]);

  const displayTarget = email || phone || '';

  // ── Đồng hồ đếm ngược ──
  useEffect(() => {
    let timerId = null;
    if (countdown > 0) {
      timerId = setInterval(() => {
        setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);
    }
    return () => {
      if (timerId) clearInterval(timerId);
    };
  }, [countdown]);

  // Tự động focus ô đầu tiên khi trang tải
  useEffect(() => {
    if (otpInputRefs.current[0]) {
      const focusTimer = setTimeout(() => {
        otpInputRefs.current[0]?.focus();
      }, 200);
      return () => clearTimeout(focusTimer);
    }
  }, []);

  // Format mm:ss
  const formatCountdown = (totalSeconds) => {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  };

  // ── Xử lý khi nhập từng ô OTP (Tự động nhảy ô kế tiếp) ──
  const handleOtpChange = (index, value) => {
    const cleanVal = value.replace(/\D/g, '');
    if (!cleanVal && value !== '') return;

    const newDigits = [...otpDigits];
    newDigits[index] = cleanVal.slice(-1);
    setOtpDigits(newDigits);
    setOtpError('');

    if (cleanVal && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
      otpInputRefs.current[index + 1]?.select();
    }
  };

  // ── Xử lý phím Backspace và mũi tên ──
  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace') {
      if (!otpDigits[index] && index > 0) {
        otpInputRefs.current[index - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  // ── Hỗ trợ Paste mã 6 chữ số ──
  const handleOtpPaste = (e) => {
    e.preventDefault();
    const pastedData = e.clipboardData.getData('text/plain').trim();
    const digits = pastedData.replace(/\D/g, '').slice(0, 6).split('');

    if (digits.length > 0) {
      const newDigits = ['', '', '', '', '', ''];
      digits.forEach((d, idx) => {
        if (idx < 6) newDigits[idx] = d;
      });
      setOtpDigits(newDigits);
      setOtpError('');

      const targetIndex = Math.min(digits.length, 5);
      otpInputRefs.current[targetIndex]?.focus();
    }
  };

  // ── Xử lý Xác thực mã OTP ──
  const handleVerifyOtp = async (e) => {
    if (e) e.preventDefault();
    setOtpError('');

    const otpCode = otpDigits.join('').trim();
    if (otpCode.length < 6) {
      const msg = 'Vui lòng nhập đủ 6 chữ số mã xác thực OTP!';
      setOtpError(msg);
      toast.error(msg);
      const emptyIdx = otpDigits.findIndex((d) => !d);
      if (emptyIdx !== -1 && otpInputRefs.current[emptyIdx]) {
        otpInputRefs.current[emptyIdx].focus();
      }
      return;
    }

    if (countdown === 0) {
      const msg = 'Mã OTP đã hết hiệu lực. Vui lòng bấm "Gửi lại mã OTP mới".';
      setOtpError(msg);
      toast.error(msg);
      return;
    }

    setIsVerifying(true);
    try {
      const targetEmail = (email || '').trim().toLowerCase();
      const payload = {
        Email: targetEmail,
        otp_code: otpCode,
        otp: otpCode,
      };

      const res = await api.post('/auth/verify-otp', payload);

      if (res.data?.success) {
        const { token, accessToken, refreshToken, user: userData } = res.data?.data || {};
        const validToken = accessToken || token;

        if (validToken) {
          localStorage.setItem('token', validToken);
          localStorage.setItem('accessToken', validToken);
        }
        if (refreshToken) {
          localStorage.setItem('refreshToken', refreshToken);
        }
        if (userData) {
          localStorage.setItem('user', JSON.stringify(userData));
        }

        toast.success(
          res.data.message || 'Chúc mừng bạn! Tài khoản SmartZone đã được kích hoạt thành công.',
          {
            id: 'otp-verify-success',
            duration: 4000,
          }
        );

        navigate('/login', {
          replace: true,
          state: {
            email: email.trim().toLowerCase(),
            password: password,
            registeredAccount: email.trim().toLowerCase(),
            registeredPassword: password,
            message: 'Đăng ký tài khoản thành công! Vui lòng đăng nhập.',
          },
        });
      } else {
        const errMsg = res.data?.message || 'Mã OTP không chính xác hoặc đã hết hạn.';
        setOtpError(errMsg);
        toast.error(errMsg);
      }
    } catch (err) {
      const errMsg =
        err.response?.data?.message ||
        'Mã OTP không chính xác hoặc đã hết hiệu lực. Vui lòng thử lại!';
      setOtpError(errMsg);
      toast.error(errMsg, { id: 'verify-otp-error' });
    } finally {
      setIsVerifying(false);
    }
  };

  // ── Xử lý Gửi lại mã OTP ──
  const handleResendOtp = async () => {
    if (countdown > 240) {
      toast('Vui lòng đợi 60 giây trước khi yêu cầu mã mới.', { icon: '⏳' });
      return;
    }

    setIsResending(true);
    setOtpError('');
    try {
      const targetEmail = (email || '').trim().toLowerCase();
      const payload = {
        TaiKhoan: username || targetEmail.split('@')[0],
        Email: targetEmail,
        MatKhau: password || '',
      };

      const res = await api.post('/auth/register', payload);

      if (res.data?.success) {
        setCountdown(300);
        setOtpDigits(['', '', '', '', '', '']);
        toast.success('Mã OTP mới đã được gửi đến email của bạn!', {
          id: 'resend-otp-success',
        });
        otpInputRefs.current[0]?.focus();
      } else {
        toast.error(res.data?.message || 'Không thể gửi lại mã OTP. Vui lòng thử lại.');
      }
    } catch (err) {
      const errMsg = err.response?.data?.message || 'Lỗi gửi lại mã OTP. Vui lòng thử lại!';
      toast.error(errMsg);
    } finally {
      setIsResending(false);
    }
  };

  const resendWaitSeconds = Math.max(0, countdown - 240);
  const progressPercent = Math.round((countdown / 300) * 100);
  const isUrgent = countdown > 0 && countdown <= 60;

  return (
    <div className="min-h-screen bg-canvas font-sans text-ink antialiased flex flex-col">
      <Navbar />

      <main className="flex-1 w-full">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
          {/* Breadcrumb */}
          <nav
            aria-label="Breadcrumb"
            className="flex items-center flex-wrap gap-1.5 text-xs text-ink-muted mb-6"
          >
            <Link
              to="/"
              className="inline-flex items-center gap-1 hover:text-brand-700 transition-colors"
            >
              <Home className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Trang chủ</span>
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
            <Link to="/register" className="hover:text-brand-700 transition-colors">
              Đăng ký tài khoản
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
            <span className="font-semibold text-ink">Xác thực mã OTP</span>
          </nav>

          {/* Split-Screen Shell */}
          <div className="w-full max-w-5xl mx-auto bg-surface-card rounded-2xl border border-line shadow-card overflow-hidden grid grid-cols-1 lg:grid-cols-12">
            {/* ── CỘT TRÁI (Desktop): Hướng dẫn bảo mật OTP ── */}
            <aside className="hidden lg:flex lg:col-span-5 bg-brand-900 text-white p-9 flex-col justify-between relative overflow-hidden">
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
                  Kích hoạt tài khoản an toàn
                </h2>
                <p className="text-sm text-brand-200 mt-2.5 leading-relaxed">
                  Bước xác thực qua email giúp đảm bảo địa chỉ liên hệ chính chủ để nhận thông báo đơn hàng và khôi phục mật khẩu khi cần.
                </p>

                <ul className="mt-8 divide-y divide-white/10">
                  {OTP_TIPS.map(({ icon: Icon, title, desc }) => (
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
                  Xác thực 2 bước
                </span>
              </div>
            </aside>

            {/* ── CỘT PHẢI: Stepper + 6 ô OTP ── */}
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

                {/* 2-Step Progress Bar */}
                <div className="flex items-center gap-3 pb-5 mb-6 border-b border-line-subtle">
                  <button
                    type="button"
                    onClick={() => navigate('/register')}
                    className="flex items-center gap-2.5 text-left cursor-pointer group focus:outline-none"
                    title="Quay lại Bước 1: Thông tin tài khoản"
                  >
                    <span className="w-7 h-7 rounded-full bg-status-success text-white flex items-center justify-center shrink-0">
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                    <span className="text-xs sm:text-sm font-semibold text-status-success-text group-hover:underline">
                      Thông tin tài khoản
                    </span>
                  </button>

                  <div className="flex-1 h-0.5 rounded-full bg-brand-600" />

                  <div className="flex items-center gap-2.5">
                    <span className="w-7 h-7 rounded-full bg-brand-700 text-white flex items-center justify-center text-xs font-bold shrink-0">
                      2
                    </span>
                    <span className="text-xs sm:text-sm font-bold text-ink">
                      Xác thực OTP
                    </span>
                  </div>
                </div>

                {/* Title & Destination Email */}
                <div className="mb-6">
                  <h1 className="font-display text-2xl sm:text-[26px] font-extrabold text-ink tracking-tight leading-tight">
                    Xác thực địa chỉ Email
                  </h1>
                  <p className="text-sm text-ink-muted mt-1.5 leading-relaxed">
                    Nhập mã OTP gồm <strong className="text-ink font-semibold">6 chữ số</strong> đã được gửi đến hộp thư email của bạn. Bạn có thể dán trực tiếp cả mã.
                  </p>

                  {displayTarget && (
                    <div className="mt-4 flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-brand-50 border border-brand-200">
                      <div className="flex items-center gap-2 min-w-0">
                        <Mail className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                        <span className="text-sm font-bold text-brand-800 truncate">
                          {displayTarget}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate('/register')}
                        title="Đổi địa chỉ email nhận mã"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:text-brand-800 hover:underline shrink-0 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Đổi email</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* OTP Form */}
                <form id="otpForm" onSubmit={handleVerifyOtp} className="space-y-5">
                  {/* 6 Square OTP Inputs */}
                  <div className="flex items-center justify-center gap-2 sm:gap-3">
                    {otpDigits.map((digit, index) => {
                      const isFilled = digit !== '';
                      return (
                        <input
                          key={index}
                          ref={(el) => (otpInputRefs.current[index] = el)}
                          className={`otp-digit w-11 h-12 sm:w-14 sm:h-14 text-center font-mono text-xl sm:text-2xl font-bold tabular-nums rounded-xl border-2 outline-none transition-colors select-all placeholder:text-ink-subtle/40 disabled:opacity-60 disabled:cursor-not-allowed ${
                            otpError
                              ? 'border-status-danger bg-status-danger-bg/50 text-status-danger'
                              : isFilled
                                ? 'border-brand-600 bg-brand-50/50 text-brand-800'
                                : 'border-line-strong bg-canvas text-ink focus:bg-surface-card focus:border-brand-600 focus:ring-2 focus:ring-brand-500/20'
                          }`}
                          data-index={index}
                          inputMode="numeric"
                          maxLength={1}
                          type="text"
                          value={digit}
                          placeholder={isFilled ? '' : '·'}
                          disabled={isVerifying}
                          onChange={(e) => handleOtpChange(index, e.target.value)}
                          onKeyDown={(e) => handleOtpKeyDown(index, e)}
                          onPaste={handleOtpPaste}
                          onFocus={(e) => e.target.select()}
                          autoComplete={index === 0 ? 'one-time-code' : 'off'}
                          aria-label={`Chữ số OTP thứ ${index + 1}`}
                        />
                      );
                    })}
                  </div>

                  {/* Error Message */}
                  {otpError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-status-danger-bg border border-status-danger-border text-status-danger-text text-sm"
                    >
                      <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-status-danger" aria-hidden="true" />
                      <span>{otpError}</span>
                    </div>
                  )}

                  {/* Countdown & Resend Strip */}
                  <div className="space-y-2.5 py-3.5 border-y border-line-subtle">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm">
                      <div className="inline-flex items-center gap-2 text-ink-secondary">
                        <Clock
                          className={`w-4 h-4 shrink-0 ${
                            countdown === 0
                              ? 'text-status-danger'
                              : isUrgent
                                ? 'text-status-warning'
                                : 'text-brand-700'
                          }`}
                          aria-hidden="true"
                        />
                        <span>Thời gian hiệu lực:</span>
                        <span
                          id="countdownTimer"
                          className={`font-mono font-bold tabular-nums ${
                            countdown === 0
                              ? 'text-status-danger'
                              : isUrgent
                                ? 'text-status-warning-text'
                                : 'text-ink'
                          }`}
                        >
                          {countdown > 0 ? formatCountdown(countdown) : 'Đã hết hạn'}
                        </span>
                      </div>

                      <button
                        id="resendBtn"
                        type="button"
                        disabled={countdown > 240 || isResending}
                        onClick={handleResendOtp}
                        className={`inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold transition-colors ${
                          countdown > 240 || isResending
                            ? 'text-ink-subtle cursor-not-allowed'
                            : 'text-brand-700 hover:text-brand-800 hover:underline cursor-pointer'
                        }`}
                      >
                        {isResending ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-700" aria-hidden="true" />
                        ) : (
                          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span className="tabular-nums">
                          {isResending
                            ? 'Đang gửi lại...'
                            : resendWaitSeconds > 0
                              ? `Gửi lại sau (${resendWaitSeconds}s)`
                              : 'Gửi lại mã OTP mới'}
                        </span>
                      </button>
                    </div>

                    {/* Visual Remaining Time Progress Track */}
                    <div className="w-full h-1.5 bg-surface-subtle rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          countdown === 0
                            ? 'bg-status-danger'
                            : isUrgent
                              ? 'bg-status-warning'
                              : 'bg-brand-600'
                        }`}
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                  </div>

                  {/* Primary Verify Button */}
                  <button
                    className="w-full h-11 px-5 bg-brand-700 hover:bg-brand-800 active:bg-brand-900 text-white font-display text-sm font-bold rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                    type="submit"
                    disabled={isVerifying}
                  >
                    {isVerifying ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>Đang xác thực mã OTP...</span>
                      </>
                    ) : (
                      <>
                        <span>Xác nhận &amp; hoàn tất đăng ký</span>
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </>
                    )}
                  </button>

                  {/* Secondary Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs sm:text-sm">
                    <button
                      type="button"
                      onClick={() => navigate('/register')}
                      className="inline-flex items-center gap-1.5 font-semibold text-ink-secondary hover:text-brand-700 transition-colors cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                      <span>Quay lại bước nhập thông tin</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/')}
                      className="font-medium text-ink-subtle hover:text-ink transition-colors cursor-pointer"
                    >
                      Hủy bỏ
                    </button>
                  </div>
                </form>
              </div>

              {/* Spam Folder Tip */}
              <div className="mt-7 pt-5 border-t border-line-subtle flex items-start gap-2 text-xs text-ink-muted">
                <Info className="w-4 h-4 text-brand-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Chưa thấy email trong Hộp thư đến? Hãy kiểm tra thêm mục{' '}
                  <strong className="text-ink font-semibold">Spam / Thư rác</strong> hoặc tab Quảng cáo.
                </span>
              </div>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default VerifyOtpPage;
