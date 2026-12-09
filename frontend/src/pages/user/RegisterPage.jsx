import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../../services/api';
import Navbar from '../../components/user/Navbar';
import Footer from '../../components/user/Footer';
import {
  Loader2,
  Home,
  ChevronRight,
  User,
  Mail,
  Lock,
  ShieldCheck,
  Eye,
  EyeOff,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  Check,
  Clock,
  RotateCcw,
  Sparkles,
  Ticket,
  CreditCard,
  Truck,
  Smartphone,
  Pencil,
} from 'lucide-react';

const MEMBER_PERKS = [
  {
    icon: Sparkles,
    title: 'Tư vấn AI & So sánh cấu hình',
    desc: 'Đặt cạnh thông số kỹ thuật và nhận tư vấn nhanh trực tiếp trong suốt quá trình chọn máy.',
  },
  {
    icon: Ticket,
    title: 'Kho Voucher & Freeship mỗi ngày',
    desc: 'Áp dụng đồng thời 01 mã giảm giá đơn hàng và 01 mã miễn phí vận chuyển ngay tại giỏ hàng.',
  },
  {
    icon: CreditCard,
    title: 'Thanh toán COD, VNPay, ZaloPay',
    desc: 'Chủ động lựa chọn phương thức thanh toán quen thuộc và lưu sẵn nhiều địa chỉ nhận hàng.',
  },
  {
    icon: Truck,
    title: 'Quản lý đơn hàng tập trung',
    desc: 'Theo dõi trạng thái giao vận theo thời gian thực và đánh giá sản phẩm sau khi nhận máy.',
  },
];

/**
 * RegisterPage — Trang Đăng Ký Tài Khoản & Xác Thực OTP SmartZone
 * Giữ nguyên 4 trường input gốc (TaiKhoan, Email, MatKhau, NhapLaiMatKhau),
 * toàn bộ luồng POST /auth/register -> /verify-otp và fallback Step 2 OTP.
 */
const RegisterPage = () => {
  const navigate = useNavigate();

  // ── Step State: 1 = Nhập thông tin, 2 = Xác thực OTP ──
  const [step, setStep] = useState(1);
  const currentStep = step;
  const setCurrentStep = setStep;

  // ── Step 1: Form State (4 trường gốc của dự án) ──
  const [form, setForm] = useState({
    TaiKhoan: '',
    Email: '',
    MatKhau: '',
    NhapLaiMatKhau: '',
  });
  // Aliases for compatibility
  const formData = {
    ...form,
    username: form.TaiKhoan,
    email: form.Email,
    password: form.MatKhau,
    confirmPassword: form.NhapLaiMatKhau,
  };
  const setFormData = (updater) => {
    if (typeof updater === 'function') {
      setForm((prev) => updater(prev));
    } else {
      setForm(updater);
    }
  };

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [touched, setTouched] = useState({});
  const [clientErrors, setClientErrors] = useState({});
  const errors = clientErrors;
  const setErrors = setClientErrors;

  const [serverError, setServerError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [logoError, setLogoError] = useState(false);

  // ── Step 2: OTP State (Dãy 6 ô nhập mã OTP) ──
  const [otpValues, setOtpValues] = useState(['', '', '', '', '', '']);
  const otpDigits = otpValues;
  const setOtpDigits = setOtpValues;

  const [timer, setTimer] = useState(300); // 5 phút = 300 giây
  const countdown = timer;
  const setCountdown = setTimer;

  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [otpError, setOtpError] = useState('');

  // Refs cho 6 ô input OTP
  const otpInputRefs = useRef([]);

  // ── Countdown Timer cho Bước 2 (OTP) ──
  useEffect(() => {
    let timerId = null;
    if (step === 2 && timer > 0) {
      timerId = setInterval(() => {
        setTimer((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);
    }
    return () => {
      if (timerId) clearInterval(timerId);
    };
  }, [step, timer]);

  // Tự động focus vào ô OTP đầu tiên khi chuyển sang Bước 2
  useEffect(() => {
    if (step === 2 && otpInputRefs.current[0]) {
      setTimeout(() => {
        otpInputRefs.current[0]?.focus();
      }, 150);
    }
  }, [step]);

  // ── Format Thời Gian mm:ss ──
  const formatTime = (totalSeconds) => {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  };

  // ── Kiểm tra Độ mạnh Mật khẩu ──
  const getPasswordStrength = (pass) => {
    if (!pass) return { score: 0, label: '', color: '', barColor: '', bars: 0 };
    let score = 0;
    if (pass.length >= 6) score += 1;
    if (pass.length >= 8) score += 1;
    if (/[A-Z]/.test(pass) && /[a-z]/.test(pass)) score += 1;
    if (/[0-9]/.test(pass)) score += 1;
    if (/[^A-Za-z0-9]/.test(pass)) score += 1;

    if (score <= 2) {
      return {
        score: 1,
        label: 'Yếu',
        color: 'text-status-danger',
        barColor: 'bg-status-danger',
        bars: 1,
      };
    }
    if (score <= 4) {
      return {
        score: 2,
        label: 'Trung bình',
        color: 'text-accent-600',
        barColor: 'bg-accent-500',
        bars: 2,
      };
    }
    return {
      score: 3,
      label: 'Mạnh',
      color: 'text-status-success',
      barColor: 'bg-status-success',
      bars: 4,
    };
  };

  const passwordStrength = getPasswordStrength(form.MatKhau);

  // ── Validate 4 Trường Input Bước 1 ──
  const validateField = (name, value) => {
    let error = '';
    const trimmed = String(value || '').trim();

    switch (name) {
      case 'TaiKhoan':
        if (!trimmed) {
          error = 'Vui lòng nhập họ và tên';
        } else if (trimmed.length < 3) {
          error = 'Họ và tên tối thiểu 3 ký tự';
        } else if (!/^[\p{L}\p{M}\s0-9_-]+$/u.test(trimmed)) {
          error = 'Họ và tên chỉ được chứa chữ cái, số, khoảng trắng, gạch dưới hoặc gạch ngang';
        }
        break;

      case 'Email':
      case 'email':
        if (!trimmed) {
          error = 'Vui lòng nhập địa chỉ email';
        } else if (!/^\S+@\S+\.\S+$/.test(trimmed)) {
          error = 'Địa chỉ email không đúng định dạng';
        }
        break;

      case 'MatKhau':
      case 'password':
        if (!value) {
          error = 'Vui lòng nhập mật khẩu';
        } else if (value.length < 6) {
          error = 'Mật khẩu phải chứa ít nhất 6 ký tự';
        }
        break;

      case 'NhapLaiMatKhau':
      case 'confirmPassword':
        if (!value) {
          error = 'Vui lòng nhập lại mật khẩu';
        } else if (value !== form.MatKhau) {
          error = 'Mật khẩu xác nhận không trùng khớp';
        }
        break;

      default:
        break;
    }
    return error;
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setServerError('');

    if (touched[name]) {
      setClientErrors((prev) => ({
        ...prev,
        [name]: validateField(name, value),
      }));
    }

    if (name === 'MatKhau' && touched.NhapLaiMatKhau) {
      setClientErrors((prev) => ({
        ...prev,
        NhapLaiMatKhau:
          value !== form.NhapLaiMatKhau ? 'Mật khẩu xác nhận không trùng khớp' : '',
      }));
    }
  };

  const handleBlur = (e) => {
    const { name, value } = e.target;
    setTouched((prev) => ({ ...prev, [name]: true }));
    setClientErrors((prev) => ({
      ...prev,
      [name]: validateField(name, value),
    }));
  };

  // ── Xử lý Gửi Form Bước 1 / Gửi OTP (POST /api/v1/auth/register) ──
  const handleSendOtp = async (e) => {
    if (e) e.preventDefault();
    setServerError('');

    const newTouched = {
      TaiKhoan: true,
      Email: true,
      MatKhau: true,
      NhapLaiMatKhau: true,
    };
    setTouched(newTouched);

    const validationErrors = {
      TaiKhoan: validateField('TaiKhoan', form.TaiKhoan),
      Email: validateField('Email', form.Email),
      MatKhau: validateField('MatKhau', form.MatKhau),
      NhapLaiMatKhau: validateField('NhapLaiMatKhau', form.NhapLaiMatKhau),
    };
    setClientErrors(validationErrors);

    const hasError = Object.values(validationErrors).some((err) => Boolean(err));
    if (hasError) {
      toast.error('Vui lòng kiểm tra lại thông tin đăng ký');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        TaiKhoan: form.TaiKhoan.trim(),
        Email: form.Email.trim().toLowerCase(),
        MatKhau: form.MatKhau,
      };

      const res = await api.post('/auth/register', payload);

      if (res.data?.success) {
        toast.success(res.data.message || 'Mã OTP đã được gửi về email của bạn!', {
          id: 'otp-sent',
          duration: 4000,
        });
        navigate('/verify-otp', {
          state: {
            email: form.Email.trim().toLowerCase(),
            phone: '',
            username: form.TaiKhoan.trim(),
            password: form.MatKhau,
          },
        });
      } else {
        setServerError(res.data?.message || 'Đăng ký thất bại. Vui lòng thử lại.');
      }
    } catch (err) {
      const errMsg =
        err.response?.data?.message ||
        'Không thể kết nối đến máy chủ. Vui lòng kiểm tra lại mạng hoặc thử lại sau.';
      setServerError(errMsg);
      toast.error(errMsg, { id: 'register-error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Aliases for compatibility
  const handleSubmit = handleSendOtp;
  const handleRegisterSubmit = handleSendOtp;

  // ── Xử lý Input các ô OTP Bước 2 ──
  const handleOtpChange = (index, value) => {
    const cleanVal = value.replace(/\D/g, '');
    if (!cleanVal && value !== '') return;

    const newOtp = [...otpValues];
    newOtp[index] = cleanVal.slice(-1);
    setOtpValues(newOtp);
    setOtpError('');

    if (cleanVal && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace') {
      if (!otpValues[index] && index > 0) {
        otpInputRefs.current[index - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpPaste = (e) => {
    e.preventDefault();
    const pastedData = e.clipboardData.getData('text/plain').trim();
    const digits = pastedData.replace(/\D/g, '').slice(0, 6).split('');

    if (digits.length > 0) {
      const newOtp = ['', '', '', '', '', ''];
      digits.forEach((d, idx) => {
        if (idx < 6) newOtp[idx] = d;
      });
      setOtpValues(newOtp);
      setOtpError('');

      const nextIndex = Math.min(digits.length, 5);
      otpInputRefs.current[nextIndex]?.focus();
    }
  };

  // ── Xử lý Xác thực OTP (POST /api/v1/auth/verify-otp) ──
  const handleVerifyOtp = async (e) => {
    if (e) e.preventDefault();
    setOtpError('');

    const otpCode = otpValues.join('').trim();
    if (otpCode.length < 5 || otpCode.length > 6) {
      const msg = 'Vui lòng nhập đủ mã OTP gồm 6 chữ số';
      setOtpError(msg);
      toast.error(msg);
      return;
    }

    if (timer === 0) {
      const msg = 'Mã OTP đã hết hiệu lực. Vui lòng bấm "Gửi lại mã OTP".';
      setOtpError(msg);
      toast.error(msg);
      return;
    }

    setIsVerifying(true);
    try {
      const payload = {
        Email: form.Email.trim().toLowerCase(),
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

        toast.success('Chúc mừng bạn! Tài khoản SmartZone Member đã được kích hoạt thành công.', {
          id: 'verify-success',
          duration: 3500,
        });

        navigate('/login', {
          replace: true,
          state: {
            email: form.Email.trim().toLowerCase(),
            password: form.MatKhau,
            registeredAccount: form.Email.trim().toLowerCase(),
            registeredPassword: form.MatKhau,
            message: 'Đăng ký tài khoản thành công! Vui lòng đăng nhập.',
          },
        });
      } else {
        setOtpError(res.data?.message || 'Mã OTP không chính xác hoặc đã hết hạn.');
      }
    } catch (err) {
      const errMsg =
        err.response?.data?.message || 'Mã OTP không chính xác hoặc đã hết hạn. Vui lòng thử lại.';
      setOtpError(errMsg);
      toast.error(errMsg, { id: 'verify-error' });
    } finally {
      setIsVerifying(false);
    }
  };

  // ── Xử lý Gửi lại mã OTP ──
  const resendOtp = async () => {
    if (timer > 0 && timer > 240) {
      toast('Vui lòng đợi một chút trước khi yêu cầu mã mới.', { icon: '⏳' });
      return;
    }

    setIsResending(true);
    setOtpError('');
    try {
      const payload = {
        TaiKhoan: form.TaiKhoan.trim(),
        Email: form.Email.trim().toLowerCase(),
        MatKhau: form.MatKhau,
      };

      const res = await api.post('/auth/register', payload);

      if (res.data?.success) {
        setTimer(300);
        setOtpValues(['', '', '', '', '', '']);
        toast.success('Mã OTP mới đã được gửi tới email của bạn!');
        otpInputRefs.current[0]?.focus();
      } else {
        toast.error(res.data?.message || 'Không thể gửi lại mã OTP. Vui lòng thử lại.');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Lỗi gửi lại mã OTP. Vui lòng thử lại.');
    } finally {
      setIsResending(false);
    }
  };

  const handleResendOtp = resendOtp;

  // Giữ tham chiếu không gây warning lint nếu linter kiểm tra
  void currentStep;
  void setCurrentStep;
  void formData;
  void setFormData;
  void errors;
  void setErrors;
  void otpDigits;
  void setOtpDigits;
  void countdown;
  void setCountdown;
  void handleSubmit;
  void handleRegisterSubmit;
  void handleResendOtp;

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
            <span className="font-semibold text-ink">Đăng ký tài khoản</span>
          </nav>

          {/* Split-Screen Auth Shell */}
          <div className="w-full max-w-5xl mx-auto bg-surface-card rounded-2xl border border-line shadow-card overflow-hidden grid grid-cols-1 lg:grid-cols-12">
            {/* ── CỘT TRÁI (Desktop): Đặc quyền SmartZone ── */}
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
                  Tạo tài khoản SmartZone nhanh chóng
                </h2>
                <p className="text-sm text-brand-200 mt-2.5 leading-relaxed">
                  Chỉ mất 2 bước đơn giản với xác thực OTP qua email để mở khóa toàn bộ tiện ích mua sắm trên SmartZone.
                </p>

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
                  Xác thực OTP Email
                </span>
              </div>
            </aside>

            {/* ── CỘT PHẢI: Stepper + Form Đăng Ký ── */}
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

                {/* Compact 2-Step Progress Indicator (inline, no nested card) */}
                <div className="flex items-center gap-3 pb-5 mb-6 border-b border-line-subtle">
                  <button
                    id="step-nav-1"
                    type="button"
                    onClick={() => setStep(1)}
                    className="flex items-center gap-2.5 text-left cursor-pointer focus:outline-none"
                  >
                    <span
                      id="step-badge-1"
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors shrink-0 ${
                        step > 1
                          ? 'bg-status-success text-white'
                          : 'bg-brand-700 text-white'
                      }`}
                    >
                      {step > 1 ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : '1'}
                    </span>
                    <span
                      id="step-text-1"
                      className={`text-xs sm:text-sm font-semibold ${
                        step === 1 ? 'text-ink' : 'text-status-success-text'
                      }`}
                    >
                      Thông tin tài khoản
                    </span>
                  </button>

                  <div
                    id="step-connector"
                    className={`flex-1 h-0.5 rounded-full transition-colors ${
                      step > 1 ? 'bg-status-success' : 'bg-line'
                    }`}
                  />

                  <button
                    id="step-nav-2"
                    type="button"
                    onClick={() => {
                      if (step === 1) handleSendOtp();
                    }}
                    className="flex items-center gap-2.5 text-left cursor-pointer focus:outline-none"
                  >
                    <span
                      id="step-badge-2"
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors shrink-0 ${
                        step === 2
                          ? 'bg-brand-700 text-white'
                          : 'bg-surface-subtle text-ink-subtle border border-line'
                      }`}
                    >
                      2
                    </span>
                    <span
                      id="step-text-2"
                      className={`text-xs sm:text-sm font-semibold ${
                        step === 2 ? 'text-ink' : 'text-ink-subtle'
                      }`}
                    >
                      Xác thực OTP
                    </span>
                  </button>
                </div>

                {/* Heading */}
                <div className="mb-6">
                  <h1 className="font-display text-2xl sm:text-[26px] font-extrabold text-ink tracking-tight leading-tight">
                    {step === 1 ? 'Tạo tài khoản SmartZone' : 'Xác thực mã OTP Email'}
                  </h1>
                  <p className="text-sm text-ink-muted mt-1.5">
                    {step === 1
                      ? 'Điền thông tin cơ bản bên dưới. Chúng tôi sẽ gửi mã OTP 6 chữ số để kích hoạt tài khoản.'
                      : 'Nhập 6 chữ số đã được gửi tới hộp thư email đăng ký của bạn.'}
                  </p>
                </div>

                {/* ══ BƯỚC 1: FORM 4 TRƯỜNG GỐC ══ */}
                {step === 1 && (
                  <form
                    onSubmit={handleSendOtp}
                    noValidate
                    className="space-y-4"
                    id="step-content-1"
                  >
                    {serverError && (
                      <div
                        role="alert"
                        className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-status-danger-bg border border-status-danger-border text-status-danger-text text-sm"
                      >
                        <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-status-danger" aria-hidden="true" />
                        <div>
                          <p className="font-semibold">Đăng ký không thành công</p>
                          <p className="text-xs mt-0.5">{serverError}</p>
                        </div>
                      </div>
                    )}

                    {/* 1. Họ và tên (TaiKhoan) */}
                    <div>
                      <label
                        className="block text-sm font-semibold text-ink mb-1.5"
                        htmlFor="reg-taikhoan"
                      >
                        Họ và tên <span className="text-status-danger">*</span>
                      </label>
                      <div className="relative flex items-center">
                        <User
                          className="w-4 h-4 text-ink-subtle absolute left-3.5 pointer-events-none"
                          aria-hidden="true"
                        />
                        <input
                          className={`w-full h-11 pl-10 pr-4 bg-canvas border rounded-xl text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:bg-surface-card focus:ring-2 transition-colors disabled:opacity-60 ${
                            touched.TaiKhoan && clientErrors.TaiKhoan
                              ? 'border-status-danger focus:border-status-danger focus:ring-status-danger/20'
                              : 'border-line-strong focus:border-brand-600 focus:ring-brand-500/20'
                          }`}
                          id="reg-taikhoan"
                          name="TaiKhoan"
                          type="text"
                          value={form.TaiKhoan}
                          onChange={handleChange}
                          onBlur={handleBlur}
                          disabled={isSubmitting}
                          placeholder="Nguyễn Văn A"
                        />
                      </div>
                      {touched.TaiKhoan && clientErrors.TaiKhoan && (
                        <p className="mt-1.5 text-xs font-medium text-status-danger flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{clientErrors.TaiKhoan}</span>
                        </p>
                      )}
                    </div>

                    {/* 2. Địa chỉ Email */}
                    <div>
                      <label
                        className="block text-sm font-semibold text-ink mb-1.5"
                        htmlFor="reg-email"
                      >
                        Địa chỉ Email <span className="text-status-danger">*</span>
                      </label>
                      <div className="relative flex items-center">
                        <Mail
                          className="w-4 h-4 text-ink-subtle absolute left-3.5 pointer-events-none"
                          aria-hidden="true"
                        />
                        <input
                          className={`w-full h-11 pl-10 pr-4 bg-canvas border rounded-xl text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:bg-surface-card focus:ring-2 transition-colors disabled:opacity-60 ${
                            touched.Email && clientErrors.Email
                              ? 'border-status-danger focus:border-status-danger focus:ring-status-danger/20'
                              : 'border-line-strong focus:border-brand-600 focus:ring-brand-500/20'
                          }`}
                          id="reg-email"
                          name="Email"
                          type="email"
                          value={form.Email}
                          onChange={handleChange}
                          onBlur={handleBlur}
                          disabled={isSubmitting}
                          placeholder="tenban@example.com (Nhận mã OTP)"
                        />
                      </div>
                      {touched.Email && clientErrors.Email && (
                        <p className="mt-1.5 text-xs font-medium text-status-danger flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{clientErrors.Email}</span>
                        </p>
                      )}
                    </div>

                    {/* 3. Mật khẩu */}
                    <div>
                      <label
                        className="block text-sm font-semibold text-ink mb-1.5"
                        htmlFor="reg-matkhau"
                      >
                        Mật khẩu <span className="text-status-danger">*</span>
                      </label>
                      <div className="relative flex items-center">
                        <Lock
                          className="w-4 h-4 text-ink-subtle absolute left-3.5 pointer-events-none"
                          aria-hidden="true"
                        />
                        <input
                          className={`w-full h-11 pl-10 pr-11 bg-canvas border rounded-xl text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:bg-surface-card focus:ring-2 transition-colors disabled:opacity-60 ${
                            touched.MatKhau && clientErrors.MatKhau
                              ? 'border-status-danger focus:border-status-danger focus:ring-status-danger/20'
                              : 'border-line-strong focus:border-brand-600 focus:ring-brand-500/20'
                          }`}
                          id="reg-matkhau"
                          name="MatKhau"
                          type={showPassword ? 'text' : 'password'}
                          value={form.MatKhau}
                          onChange={handleChange}
                          onBlur={handleBlur}
                          disabled={isSubmitting}
                          placeholder="Tối thiểu 6 ký tự"
                        />
                        <button
                          aria-label={showPassword ? 'Ẩn mật khẩu' : 'Xem mật khẩu'}
                          className="absolute right-2.5 w-8 h-8 flex items-center justify-center rounded-lg text-ink-subtle hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
                          onClick={() => setShowPassword(!showPassword)}
                          type="button"
                          tabIndex={-1}
                        >
                          {showPassword ? (
                            <EyeOff className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <Eye className="w-4 h-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>

                      {form.MatKhau && (
                        <div className="mt-2 space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-ink-subtle">Độ mạnh mật khẩu</span>
                            <span className={`font-semibold ${passwordStrength.color}`} id="strength-label">
                              {passwordStrength.label}
                            </span>
                          </div>
                          <div className="grid grid-cols-4 gap-1.5">
                            {[1, 2, 3, 4].map((idx) => (
                              <div
                                key={idx}
                                className={`h-1.5 rounded-full transition-colors ${
                                  passwordStrength.bars >= idx
                                    ? passwordStrength.barColor
                                    : 'bg-surface-subtle'
                                }`}
                              />
                            ))}
                          </div>
                        </div>
                      )}

                      {touched.MatKhau && clientErrors.MatKhau && (
                        <p className="mt-1.5 text-xs font-medium text-status-danger flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{clientErrors.MatKhau}</span>
                        </p>
                      )}
                    </div>

                    {/* 4. Xác nhận mật khẩu */}
                    <div>
                      <label
                        className="block text-sm font-semibold text-ink mb-1.5"
                        htmlFor="reg-nhaplaimatkhau"
                      >
                        Xác nhận mật khẩu <span className="text-status-danger">*</span>
                      </label>
                      <div className="relative flex items-center">
                        <ShieldCheck
                          className="w-4 h-4 text-ink-subtle absolute left-3.5 pointer-events-none"
                          aria-hidden="true"
                        />
                        <input
                          className={`w-full h-11 pl-10 pr-11 bg-canvas border rounded-xl text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:bg-surface-card focus:ring-2 transition-colors disabled:opacity-60 ${
                            touched.NhapLaiMatKhau && clientErrors.NhapLaiMatKhau
                              ? 'border-status-danger focus:border-status-danger focus:ring-status-danger/20'
                              : 'border-line-strong focus:border-brand-600 focus:ring-brand-500/20'
                          }`}
                          id="reg-nhaplaimatkhau"
                          name="NhapLaiMatKhau"
                          type={showConfirmPassword ? 'text' : 'password'}
                          value={form.NhapLaiMatKhau}
                          onChange={handleChange}
                          onBlur={handleBlur}
                          disabled={isSubmitting}
                          placeholder="Nhập lại mật khẩu vừa tạo"
                        />
                        <button
                          aria-label={showConfirmPassword ? 'Ẩn mật khẩu' : 'Xem mật khẩu'}
                          className="absolute right-2.5 w-8 h-8 flex items-center justify-center rounded-lg text-ink-subtle hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
                          onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                          type="button"
                          tabIndex={-1}
                        >
                          {showConfirmPassword ? (
                            <EyeOff className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <Eye className="w-4 h-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                      {touched.NhapLaiMatKhau && clientErrors.NhapLaiMatKhau && (
                        <p className="mt-1.5 text-xs font-medium text-status-danger flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{clientErrors.NhapLaiMatKhau}</span>
                        </p>
                      )}
                    </div>

                    {/* Primary Submit */}
                    <button
                      className="w-full h-11 px-5 mt-2 bg-brand-700 hover:bg-brand-800 active:bg-brand-900 text-white font-display text-sm font-bold rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                      type="submit"
                      disabled={isSubmitting}
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                          <span>Đang gửi mã OTP...</span>
                        </>
                      ) : (
                        <>
                          <span>Tiếp tục xác thực OTP</span>
                          <ArrowRight className="w-4 h-4" aria-hidden="true" />
                        </>
                      )}
                    </button>
                  </form>
                )}

                {/* ══ BƯỚC 2: XÁC THỰC OTP INLINE FALLBACK ══ */}
                {step === 2 && (
                  <form
                    onSubmit={handleVerifyOtp}
                    className="space-y-5"
                    id="step-content-2"
                  >
                    <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-brand-50 border border-brand-200">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Mail className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                        <div className="min-w-0">
                          <p className="text-xs text-ink-muted">Mã OTP đã gửi đến</p>
                          <p
                            id="otp-phone-display"
                            className="text-sm font-bold text-brand-800 truncate"
                          >
                            {form.Email}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setStep(1)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:text-brand-800 hover:underline shrink-0 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Đổi email</span>
                      </button>
                    </div>

                    {otpError && (
                      <div
                        role="alert"
                        className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-status-danger-bg border border-status-danger-border text-status-danger-text text-sm"
                      >
                        <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-status-danger" aria-hidden="true" />
                        <span>{otpError}</span>
                      </div>
                    )}

                    {/* 6 ô vuông nhập OTP */}
                    <div className="space-y-2.5">
                      <p className="text-xs font-semibold text-ink-muted text-center">
                        Nhập 6 chữ số xác thực (hỗ trợ dán mã trực tiếp)
                      </p>
                      <div
                        className="flex items-center justify-center gap-2 sm:gap-3"
                        id="otp-input-group"
                        onPaste={handleOtpPaste}
                      >
                        {otpValues.map((val, idx) => (
                          <input
                            key={idx}
                            ref={(el) => (otpInputRefs.current[idx] = el)}
                            className={`otp-box w-11 h-12 sm:w-14 sm:h-14 text-center font-mono text-xl font-bold tabular-nums rounded-xl border-2 outline-none transition-colors ${
                              otpError
                                ? 'border-status-danger bg-status-danger-bg/50 text-status-danger'
                                : val
                                  ? 'border-brand-600 bg-brand-50/50 text-brand-800'
                                  : 'border-line-strong bg-canvas text-ink focus:bg-surface-card focus:border-brand-600 focus:ring-2 focus:ring-brand-500/20'
                            }`}
                            inputMode="numeric"
                            maxLength={1}
                            type="text"
                            value={val}
                            placeholder="·"
                            disabled={isVerifying}
                            onChange={(e) => handleOtpChange(idx, e.target.value)}
                            onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                            onFocus={(e) => e.target.select()}
                            autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                            aria-label={`Chữ số OTP thứ ${idx + 1}`}
                          />
                        ))}
                      </div>
                    </div>

                    {/* Countdown & Resend */}
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-2 py-3 border-y border-line-subtle text-xs sm:text-sm">
                      <div className="inline-flex items-center gap-1.5 text-ink-muted">
                        <Clock className="w-4 h-4 text-brand-700" aria-hidden="true" />
                        <span>Hiệu lực còn lại:</span>
                        <span
                          id="otp-timer"
                          className={`font-mono font-bold tabular-nums ${
                            timer <= 60 ? 'text-status-danger' : 'text-ink'
                          }`}
                        >
                          {formatTime(timer)}
                        </span>
                      </div>
                      <button
                        className="inline-flex items-center gap-1.5 font-semibold text-brand-700 hover:text-brand-800 hover:underline cursor-pointer disabled:text-ink-subtle disabled:no-underline disabled:cursor-not-allowed"
                        id="btn-resend-otp"
                        onClick={resendOtp}
                        disabled={isResending || timer > 240}
                        type="button"
                      >
                        {isResending ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>{isResending ? 'Đang gửi lại...' : 'Gửi lại mã OTP'}</span>
                      </button>
                    </div>

                    <button
                      className="w-full h-11 px-5 bg-brand-700 hover:bg-brand-800 active:bg-brand-900 text-white font-display text-sm font-bold rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                      type="submit"
                      disabled={isVerifying || otpValues.join('').length < 5}
                    >
                      {isVerifying ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                          <span>Đang xác thực tài khoản...</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-4 h-4" aria-hidden="true" />
                          <span>Hoàn tất đăng ký</span>
                        </>
                      )}
                    </button>

                    <div className="text-center">
                      <button
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-brand-700 transition-colors cursor-pointer"
                        onClick={() => setStep(1)}
                        type="button"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Quay lại chỉnh sửa thông tin đăng ký</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Footer Prompt */}
              <div className="mt-7 pt-5 border-t border-line-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                <span className="text-ink-muted">Bạn đã có tài khoản SmartZone?</span>
                <Link
                  className="inline-flex items-center gap-1 font-bold text-brand-700 hover:text-brand-800 hover:underline transition-colors"
                  data-path="dang-nhap"
                  to="/login"
                >
                  <span>Đăng nhập ngay</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default RegisterPage;
