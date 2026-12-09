import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../../services/api';
import Navbar from '../../components/user/Navbar';
import Footer from '../../components/user/Footer';
import {
  Loader2,
  Mail,
  ShieldCheck,
  KeyRound,
  ArrowRight,
  ArrowLeft,
  RotateCcw,
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Home,
  ChevronRight,
  Clock,
  Check,
  Pencil,
  Smartphone,
} from 'lucide-react';

// ─── Hằng số thời gian & chính sách ─────────────────────────────────────────
const OTP_TTL_SECONDS = 300; // 5 phút hết hạn OTP
const RESEND_COOLDOWN_SEC = 60; // Cooldown 60s nút "Gửi lại mã"
const MAX_OTP_ATTEMPTS = 5; // Tối đa 5 lần nhập sai OTP
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ─── Điều kiện mật khẩu chuẩn ─────────────────────────────────────────────
const PW_RULES = [
  { id: 'length', label: 'Ít nhất 8 ký tự', test: (v) => v.length >= 8 },
  { id: 'upper', label: 'Có ít nhất 1 chữ hoa (A-Z)', test: (v) => /[A-Z]/.test(v) },
  { id: 'number', label: 'Có ít nhất 1 chữ số (0-9)', test: (v) => /[0-9]/.test(v) },
  { id: 'special', label: 'Có ít nhất 1 ký tự đặc biệt (!@#…)', test: (v) => /[^A-Za-z0-9]/.test(v) },
];

const RECOVERY_STEPS = [
  {
    id: 1,
    shortLabel: 'Nhập email',
    title: '1. Nhập email tài khoản',
    desc: 'Hệ thống gửi mã xác thực OTP 6 chữ số đến địa chỉ email đã đăng ký.',
  },
  {
    id: 2,
    shortLabel: 'Xác thực OTP',
    title: '2. Xác thực mã OTP',
    desc: 'Nhập 6 chữ số trong thời hạn 5 phút để xác nhận yêu cầu đổi mật khẩu.',
  },
  {
    id: 3,
    shortLabel: 'Mật khẩu mới',
    title: '3. Thiết lập mật khẩu mới',
    desc: 'Tạo mật khẩu mới đạt chuẩn bảo mật và đăng nhập lại ngay lập tức.',
  },
];

/** Tính điểm độ mạnh mật khẩu: 0–4 */
const calcStrength = (value) => PW_RULES.reduce((acc, r) => acc + (r.test(value) ? 1 : 0), 0);

/**
 * ForgotPasswordPage — Trang Độc Lập Quên Mật Khẩu SmartZone
 * Quy trình 3 bước:
 *   Bước 1: Nhập Email -> Gửi mã OTP
 *   Bước 2: Nhập 6 ô mã OTP -> Xác thực
 *   Bước 3: Đặt mật khẩu mới -> Hoàn tất & chuyển hướng Login
 */
const ForgotPasswordPage = () => {
  const navigate = useNavigate();
  const location = useLocation();

  // ── Bước hiện tại: 1 = Email, 2 = OTP, 3 = Mật khẩu mới ──
  const [step, setStep] = useState(1);
  const [logoError, setLogoError] = useState(false);

  // ── Bước 1: Email ────────────────────────────────────────────────────────
  const [email, setEmail] = useState(location.state?.email || '');
  const [emailTouched, setEmailTouched] = useState(false);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [emailError, setEmailError] = useState('');

  // ── Bước 2: OTP ──────────────────────────────────────────────────────────
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);
  const [otpError, setOtpError] = useState('');
  const [otpAttempts, setOtpAttempts] = useState(0);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [otpCountdown, setOtpCountdown] = useState(OTP_TTL_SECONDS);
  const [resendCooldown, setResendCooldown] = useState(0);

  const isOtpLocked = otpAttempts >= MAX_OTP_ATTEMPTS;
  const countdownExpired = otpCountdown <= 0;

  // ── Bước 3: Mật khẩu mới ────────────────────────────────────────────────
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [isResettingPw, setIsResettingPw] = useState(false);
  const [resetPwError, setResetPwError] = useState('');
  const [pwTouched, setPwTouched] = useState(false);
  const [confirmTouched, setConfirmTouched] = useState(false);
  const pwStrength = calcStrength(newPassword);

  // ── Refs ─────────────────────────────────────────────────────────────────
  const emailInputRef = useRef(null);
  const newPwInputRef = useRef(null);
  const otpInputRefs = useRef([]);
  const otpIntervalRef = useRef(null);
  const resendIntervalRef = useRef(null);

  // ── Auto-focus các input tương ứng theo từng bước ────────────────────────
  useEffect(() => {
    if (step === 1) {
      const t = setTimeout(() => emailInputRef.current?.focus(), 150);
      return () => clearTimeout(t);
    }
    if (step === 2) {
      const t = setTimeout(() => otpInputRefs.current[0]?.focus(), 150);
      return () => clearTimeout(t);
    }
    if (step === 3) {
      const t = setTimeout(() => newPwInputRef.current?.focus(), 150);
      return () => clearTimeout(t);
    }
  }, [step]);

  // ── Đồng hồ đếm ngược hết hạn OTP (5 phút) ──────────────────────────────
  useEffect(() => {
    if (step !== 2) return;
    clearInterval(otpIntervalRef.current);
    setOtpCountdown(OTP_TTL_SECONDS);
    otpIntervalRef.current = setInterval(() => {
      setOtpCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(otpIntervalRef.current);
          setOtpError(
            'Mã OTP đã hết hiệu lực sau 5 phút. Vui lòng bấm "Gửi lại mã OTP" để nhận mã mới.'
          );
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(otpIntervalRef.current);
  }, [step]);

  // ── Cooldown đếm ngược nút "Gửi lại mã" ─────────────────────────────────
  const startResendCooldown = useCallback(() => {
    clearInterval(resendIntervalRef.current);
    setResendCooldown(RESEND_COOLDOWN_SEC);
    resendIntervalRef.current = setInterval(() => {
      setResendCooldown((prev) => {
        if (prev <= 1) {
          clearInterval(resendIntervalRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }, []);

  // ── Cleanup interval khi unmount ─────────────────────────────────────────
  useEffect(() => {
    return () => {
      clearInterval(otpIntervalRef.current);
      clearInterval(resendIntervalRef.current);
    };
  }, []);

  // ── Helpers ──────────────────────────────────────────────────────────────
  const formatTime = (totalSeconds) => {
    const m = Math.floor(totalSeconds / 60);
    const s = totalSeconds % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const isEmailValid = EMAIL_REGEX.test(email.trim());
  const emailFieldError =
    emailTouched && !isEmailValid
      ? !email.trim()
        ? 'Vui lòng nhập địa chỉ email.'
        : 'Địa chỉ email không đúng định dạng.'
      : '';

  const allRulesPassed = PW_RULES.every((r) => r.test(newPassword));
  const passwordsMatch = newPassword === confirmPassword && confirmPassword !== '';
  const confirmError =
    confirmTouched && confirmPassword && !passwordsMatch
      ? 'Mật khẩu xác nhận không khớp.'
      : '';
  const canSubmitReset = allRulesPassed && passwordsMatch && !isResettingPw;

  const strengthMeta = (() => {
    if (!newPassword)
      return { label: '', color: 'bg-surface-subtle', textColor: 'text-ink-subtle', bars: 0 };
    if (pwStrength <= 1)
      return { label: 'Rất yếu', color: 'bg-status-danger', textColor: 'text-status-danger', bars: 1 };
    if (pwStrength === 2)
      return { label: 'Yếu', color: 'bg-accent-500', textColor: 'text-accent-600', bars: 2 };
    if (pwStrength === 3)
      return { label: 'Trung bình', color: 'bg-status-warning', textColor: 'text-status-warning-text', bars: 3 };
    return { label: 'Mạnh', color: 'bg-status-success', textColor: 'text-status-success', bars: 4 };
  })();

  // ─── BƯỚC 1: Gửi OTP ─────────────────────────────────────────────────────
  const handleSendOtp = async (e) => {
    e?.preventDefault();
    setEmailTouched(true);
    setEmailError('');

    if (!isEmailValid) {
      const msg = !email.trim()
        ? 'Vui lòng nhập địa chỉ email.'
        : 'Địa chỉ email không đúng định dạng.';
      setEmailError(msg);
      emailInputRef.current?.focus();
      return;
    }

    setIsSendingOtp(true);
    try {
      let res;
      try {
        res = await api.post('/auth/forgot-password/send-otp', {
          email: email.trim().toLowerCase(),
        });
      } catch (err1) {
        if (err1.response?.status === 404) {
          try {
            res = await api.post('/auth/send-otp', { email: email.trim().toLowerCase() });
          } catch (err2) {
            if (err2.response?.status === 404) {
              res = await api.post('/auth/forgot-password', {
                Email: email.trim().toLowerCase(),
                email: email.trim().toLowerCase(),
              });
            } else {
              throw err2;
            }
          }
        } else {
          throw err1;
        }
      }

      if (res.data?.success) {
        toast.success(res.data.message || 'Mã OTP đã được gửi đến email của bạn!', {
          id: 'send-otp-success',
        });
        setOtpDigits(['', '', '', '', '', '']);
        setOtpError('');
        setOtpAttempts(0);
        setStep(2);
        startResendCooldown();
      } else {
        const msg = res.data?.message || 'Không thể gửi mã OTP. Vui lòng thử lại.';
        setEmailError(msg);
        toast.error(msg, { id: 'send-otp-error' });
      }
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        'Không thể gửi mã OTP. Vui lòng kiểm tra lại email và thử lại.';
      setEmailError(msg);
      toast.error(msg, { id: 'send-otp-error' });
    } finally {
      setIsSendingOtp(false);
    }
  };

  // ─── BƯỚC 2: Gửi lại OTP ─────────────────────────────────────────────────
  const handleResendOtp = async () => {
    if (resendCooldown > 0 || isResending) return;
    setIsResending(true);
    setOtpError('');
    try {
      let res;
      try {
        res = await api.post('/auth/forgot-password/send-otp', {
          email: email.trim().toLowerCase(),
        });
      } catch (err1) {
        if (err1.response?.status === 404) {
          try {
            res = await api.post('/auth/send-otp', { email: email.trim().toLowerCase() });
          } catch (err2) {
            if (err2.response?.status === 404) {
              res = await api.post('/auth/forgot-password', {
                Email: email.trim().toLowerCase(),
                email: email.trim().toLowerCase(),
              });
            } else {
              throw err2;
            }
          }
        } else {
          throw err1;
        }
      }

      if (res.data?.success) {
        toast.success('Mã OTP mới đã được gửi đến email của bạn!', { id: 'resend-otp-success' });
        setOtpDigits(['', '', '', '', '', '']);
        setOtpAttempts(0);
        setOtpCountdown(OTP_TTL_SECONDS);
        clearInterval(otpIntervalRef.current);
        otpIntervalRef.current = setInterval(() => {
          setOtpCountdown((prev) => {
            if (prev <= 1) {
              clearInterval(otpIntervalRef.current);
              setOtpError(
                'Mã OTP đã hết hiệu lực sau 5 phút. Vui lòng bấm "Gửi lại mã OTP" để nhận mã mới.'
              );
              return 0;
            }
            return prev - 1;
          });
        }, 1000);
        startResendCooldown();
        otpInputRefs.current[0]?.focus();
      } else {
        toast.error(res.data?.message || 'Không thể gửi lại mã OTP.', { id: 'resend-otp-error' });
      }
    } catch (err) {
      toast.error(
        err.response?.data?.message || 'Lỗi khi gửi lại mã OTP. Vui lòng thử lại!',
        { id: 'resend-otp-error' }
      );
    } finally {
      setIsResending(false);
    }
  };

  // ─── Xử lý thất bại khi xác thực OTP ──────────────────────────────────────
  const handleOtpFailure = (serverMsg, status) => {
    const isLockedByBackend =
      status === 429 ||
      (serverMsg && (serverMsg.includes('5 lần') || serverMsg.includes('quá 5 lần')));

    const nextAttempts = isLockedByBackend ? MAX_OTP_ATTEMPTS : otpAttempts + 1;
    setOtpAttempts(nextAttempts);

    if (nextAttempts >= MAX_OTP_ATTEMPTS) {
      const lockMsg =
        'Bạn đã nhập sai OTP 5 lần! Ô nhập mã đã bị vô hiệu hóa. Bắt buộc bấm "Gửi lại mã OTP" để nhận mã mới.';
      setOtpError(lockMsg);
      toast.error(lockMsg, { id: 'otp-locked-error', duration: 6000 });
    } else {
      const remaining = MAX_OTP_ATTEMPTS - nextAttempts;
      const failMsg = serverMsg || 'Mã OTP không chính xác hoặc đã hết hiệu lực.';
      const displayMsg = `${failMsg} (Còn ${remaining} lần thử)`;
      setOtpError(displayMsg);
      toast.error(displayMsg, { id: 'verify-otp-error' });
      setOtpDigits(['', '', '', '', '', '']);
      setTimeout(() => otpInputRefs.current[0]?.focus(), 100);
    }
  };

  // ─── BƯỚC 2: Xử lý nhập OTP ──────────────────────────────────────────────
  const handleOtpChange = (index, value) => {
    if (isOtpLocked || countdownExpired) return;

    const clean = value.replace(/\D/g, '');
    if (!clean && value !== '') return;

    const next = [...otpDigits];
    next[index] = clean.slice(-1);
    setOtpDigits(next);
    setOtpError('');

    if (clean && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
      otpInputRefs.current[index + 1]?.select();
    }
  };

  const handleOtpKeyDown = (index, e) => {
    if (isOtpLocked || countdownExpired) return;

    if (e.key === 'Backspace') {
      if (!otpDigits[index] && index > 0) {
        otpInputRefs.current[index - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    } else if (e.key === 'Enter') {
      handleVerifyOtp();
    }
  };

  const handleOtpPaste = (e) => {
    if (isOtpLocked || countdownExpired) {
      e.preventDefault();
      return;
    }

    e.preventDefault();
    const raw = e.clipboardData.getData('text/plain').trim();
    const digits = raw.replace(/\D/g, '').slice(0, 6).split('');
    if (!digits.length) return;
    const next = ['', '', '', '', '', ''];
    digits.forEach((d, i) => {
      next[i] = d;
    });
    setOtpDigits(next);
    setOtpError('');
    const focus = Math.min(digits.length, 5);
    otpInputRefs.current[focus]?.focus();
  };

  // ─── BƯỚC 2: Xác thực OTP → Sang Bước 3 ─────────────────────────────────
  const handleVerifyOtp = async (e) => {
    e?.preventDefault();
    setOtpError('');

    if (isOtpLocked) {
      const msg = 'Bạn đã nhập sai OTP 5 lần! Bắt buộc bấm "Gửi lại mã OTP" để nhận mã mới.';
      setOtpError(msg);
      toast.error(msg, { id: 'otp-locked-error' });
      return;
    }

    if (countdownExpired || otpCountdown <= 0) {
      const msg =
        'Mã OTP đã hết hiệu lực sau 5 phút. Vui lòng bấm "Gửi lại mã OTP" để nhận mã mới.';
      setOtpError(msg);
      toast.error(msg, { id: 'otp-expired-error' });
      return;
    }

    const otpCode = otpDigits.join('').trim();
    if (otpCode.length < 6) {
      const msg = 'Vui lòng nhập đủ 6 chữ số mã OTP!';
      setOtpError(msg);
      toast.error(msg, { id: 'otp-incomplete-error' });
      const emptyIdx = otpDigits.findIndex((d) => !d);
      if (emptyIdx !== -1) otpInputRefs.current[emptyIdx]?.focus();
      return;
    }

    setIsVerifyingOtp(true);
    try {
      let res;
      try {
        res = await api.post('/auth/forgot-password/verify-otp', {
          email: email.trim().toLowerCase(),
          otp: otpCode,
          otp_code: otpCode,
          purpose: 'forgot_password',
        });
      } catch (err1) {
        if (err1.response?.status === 404) {
          res = await api.post('/auth/verify-otp', {
            email: email.trim().toLowerCase(),
            otp: otpCode,
            otp_code: otpCode,
            purpose: 'forgot_password',
          });
        } else {
          throw err1;
        }
      }

      if (res.data?.success) {
        const token =
          res.data?.data?.resetToken ||
          res.data?.data?.token ||
          res.data?.resetToken ||
          res.data?.token ||
          '';
        toast.success(
          res.data.message || 'Xác thực OTP thành công! Hãy đặt mật khẩu mới.',
          { id: 'verify-otp-success', duration: 3000 }
        );
        setOtpAttempts(0);
        setResetToken(token);
        setNewPassword('');
        setConfirmPassword('');
        setPwTouched(false);
        setConfirmTouched(false);
        setResetPwError('');
        setStep(3);
      } else {
        handleOtpFailure(res.data?.message);
      }
    } catch (err) {
      const status = err.response?.status;
      const apiMsg = err.response?.data?.message;
      handleOtpFailure(apiMsg, status);
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  // ─── BƯỚC 3: Đặt mật khẩu mới → Điều hướng Login ─────────────────────────
  const handleResetPassword = async (e) => {
    e?.preventDefault();
    setPwTouched(true);
    setConfirmTouched(true);
    setResetPwError('');

    if (!allRulesPassed) {
      setResetPwError('Mật khẩu chưa đáp ứng đủ các điều kiện bảo mật bên dưới.');
      newPwInputRef.current?.focus();
      return;
    }
    if (!passwordsMatch) {
      setResetPwError('Mật khẩu xác nhận không khớp.');
      return;
    }

    setIsResettingPw(true);
    try {
      let res;
      try {
        res = await api.post('/auth/forgot-password/reset-password', {
          resetToken,
          matKhauMoi: newPassword,
          xacNhanMatKhau: confirmPassword,
          token: resetToken,
          newPassword,
          password: newPassword,
          email: email.trim().toLowerCase(),
        });
      } catch (err1) {
        if (err1.response?.status === 404) {
          res = await api.post('/auth/reset-password', {
            resetToken,
            matKhauMoi: newPassword,
            xacNhanMatKhau: confirmPassword,
            token: resetToken,
            newPassword,
            password: newPassword,
            email: email.trim().toLowerCase(),
          });
        } else {
          throw err1;
        }
      }

      if (res.data?.success) {
        toast.success(
          res.data.message || 'Đặt lại mật khẩu thành công! Vui lòng đăng nhập lại.',
          { id: 'reset-pw-success', duration: 5000 }
        );
        navigate('/login', {
          replace: true,
          state: {
            email: email.trim().toLowerCase(),
            message: 'Đặt lại mật khẩu thành công! Vui lòng đăng nhập với mật khẩu mới.',
          },
        });
      } else {
        const msg = res.data?.message || 'Không thể đặt lại mật khẩu. Vui lòng thử lại.';
        setResetPwError(msg);
        toast.error(msg, { id: 'reset-pw-error' });
      }
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        'Đặt lại mật khẩu thất bại. Liên kết hoặc mã xác thực có thể đã hết hạn, vui lòng thử lại từ đầu.';
      setResetPwError(msg);
      toast.error(msg, { id: 'reset-pw-error' });
    } finally {
      setIsResettingPw(false);
    }
  };

  const countdownUrgent = otpCountdown <= 60 && otpCountdown > 0;
  const otpProgressPercent = Math.round((otpCountdown / OTP_TTL_SECONDS) * 100);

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
            <Link to="/login" className="hover:text-brand-700 transition-colors">
              Đăng nhập
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
            <span className="font-semibold text-ink">Quên mật khẩu</span>
          </nav>

          {/* Split-Screen Recovery Shell */}
          <div className="w-full max-w-5xl mx-auto bg-surface-card rounded-2xl border border-line shadow-card overflow-hidden grid grid-cols-1 lg:grid-cols-12">
            {/* ── CỘT TRÁI (Desktop): Quy trình khôi phục 3 bước ── */}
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
                  Khôi phục mật khẩu an toàn
                </h2>
                <p className="text-sm text-brand-200 mt-2.5 leading-relaxed">
                  Hoàn tất 3 bước xác minh nhanh qua email để lấy lại quyền truy cập tài khoản SmartZone của bạn.
                </p>

                <ol className="mt-8 divide-y divide-white/10">
                  {RECOVERY_STEPS.map((item) => {
                    const isDone = step > item.id;
                    const isActive = step === item.id;
                    return (
                      <li key={item.id} className="py-4 first:pt-0 last:pb-0 flex items-start gap-3.5">
                        <div
                          className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 transition-colors ${
                            isDone
                              ? 'bg-status-success text-white'
                              : isActive
                                ? 'bg-white text-brand-900'
                                : 'bg-brand-800 border border-brand-700 text-brand-300'
                          }`}
                        >
                          {isDone ? <Check className="w-4 h-4" aria-hidden="true" /> : item.id}
                        </div>
                        <div className="min-w-0">
                          <p
                            className={`font-display text-sm font-semibold leading-snug ${
                              isActive || isDone ? 'text-white' : 'text-brand-200/80'
                            }`}
                          >
                            {item.title}
                          </p>
                          <p className="text-xs text-brand-200/85 mt-1 leading-relaxed">
                            {item.desc}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>

              <div className="relative z-10 pt-6 mt-6 border-t border-white/10 flex items-center justify-between text-xs text-brand-200">
                <span>SmartZone Việt Nam</span>
                <span className="inline-flex items-center gap-1.5 text-white font-medium">
                  <ShieldCheck className="w-4 h-4 text-brand-300" aria-hidden="true" />
                  Bảo vệ phiên khôi phục
                </span>
              </div>
            </aside>

            {/* ── CỘT PHẢI: Thanh chỉ báo 3 bước + Form từng bước ── */}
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

                {/* Horizontal 3-Step Indicator (Inline, no card-in-card) */}
                <div
                  aria-label="Tiến trình khôi phục mật khẩu"
                  className="flex items-center gap-2 sm:gap-3 pb-5 mb-6 border-b border-line-subtle"
                >
                  {RECOVERY_STEPS.map((s, idx) => {
                    const isDone = step > s.id;
                    const isActive = step === s.id;
                    return (
                      <React.Fragment key={s.id}>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                              isDone
                                ? 'bg-status-success text-white'
                                : isActive
                                  ? 'bg-brand-700 text-white'
                                  : 'bg-surface-subtle text-ink-subtle border border-line'
                            }`}
                          >
                            {isDone ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : s.id}
                          </span>
                          <span
                            className={`text-xs font-semibold hidden sm:inline ${
                              isActive
                                ? 'text-ink'
                                : isDone
                                  ? 'text-status-success-text'
                                  : 'text-ink-subtle'
                            }`}
                          >
                            {s.shortLabel}
                          </span>
                        </div>
                        {idx < RECOVERY_STEPS.length - 1 && (
                          <div className="flex-1 h-0.5 bg-line rounded-full overflow-hidden">
                            <div
                              className={`h-full transition-all duration-300 ${
                                step > s.id ? 'w-full bg-status-success' : 'w-0'
                              }`}
                            />
                          </div>
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>

                {/* ══════════════════════════════════════════════
                    BƯỚC 1: NHẬP EMAIL
                ══════════════════════════════════════════════ */}
                {step === 1 && (
                  <div className="space-y-5">
                    <div>
                      <h1 className="font-display text-2xl sm:text-[26px] font-extrabold text-ink tracking-tight leading-tight">
                        Quên mật khẩu?
                      </h1>
                      <p className="text-sm text-ink-muted mt-1.5 leading-relaxed">
                        Nhập địa chỉ email tài khoản SmartZone của bạn. Chúng tôi sẽ gửi mã xác thực OTP 6 chữ số để đặt lại mật khẩu.
                      </p>
                    </div>

                    <form onSubmit={handleSendOtp} noValidate className="space-y-4">
                      {emailError && (
                        <div
                          role="alert"
                          className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-status-danger-bg border border-status-danger-border text-status-danger-text text-sm"
                        >
                          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-status-danger" aria-hidden="true" />
                          <span>{emailError}</span>
                        </div>
                      )}

                      <div>
                        <label
                          htmlFor="forgot-email"
                          className="block text-sm font-semibold text-ink mb-1.5"
                        >
                          Địa chỉ Email <span className="text-status-danger">*</span>
                        </label>
                        <div className="relative flex items-center">
                          <Mail
                            className="w-4 h-4 text-ink-subtle absolute left-3.5 pointer-events-none"
                            aria-hidden="true"
                          />
                          <input
                            ref={emailInputRef}
                            id="forgot-email"
                            type="email"
                            name="email"
                            autoComplete="email"
                            placeholder="nhapemail@example.com"
                            value={email}
                            onChange={(e) => {
                              setEmail(e.target.value);
                              if (emailError) setEmailError('');
                            }}
                            onBlur={() => setEmailTouched(true)}
                            disabled={isSendingOtp}
                            className={`w-full h-11 pl-10 pr-4 bg-canvas border rounded-xl text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:bg-surface-card focus:ring-2 transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
                              emailFieldError || emailError
                                ? 'border-status-danger focus:border-status-danger focus:ring-status-danger/20'
                                : 'border-line-strong focus:border-brand-600 focus:ring-brand-500/20'
                            }`}
                          />
                        </div>
                        {emailFieldError && (
                          <p className="mt-1.5 text-xs font-medium text-status-danger flex items-center gap-1">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{emailFieldError}</span>
                          </p>
                        )}
                      </div>

                      <button
                        type="submit"
                        disabled={isSendingOtp}
                        className="w-full h-11 px-5 bg-brand-700 hover:bg-brand-800 active:bg-brand-900 text-white font-display text-sm font-bold rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        {isSendingOtp ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                            <span>Đang gửi mã OTP...</span>
                          </>
                        ) : (
                          <>
                            <span>Gửi mã xác thực OTP</span>
                            <ArrowRight className="w-4 h-4" aria-hidden="true" />
                          </>
                        )}
                      </button>
                    </form>
                  </div>
                )}

                {/* ══════════════════════════════════════════════
                    BƯỚC 2: NHẬP MÃ OTP
                ══════════════════════════════════════════════ */}
                {step === 2 && (
                  <div className="space-y-5">
                    <div>
                      <h1 className="font-display text-2xl sm:text-[26px] font-extrabold text-ink tracking-tight leading-tight">
                        Nhập mã xác thực OTP
                      </h1>
                      <p className="text-sm text-ink-muted mt-1.5 leading-relaxed">
                        Nhập 6 chữ số đã được gửi tới email của bạn. Bạn có thể dán trực tiếp mã từ hộp thư.
                      </p>

                      <div className="mt-4 flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-brand-50 border border-brand-200">
                        <div className="flex items-center gap-2 min-w-0">
                          <Mail className="w-4 h-4 text-brand-700 shrink-0" aria-hidden="true" />
                          <span className="text-sm font-bold text-brand-800 truncate">{email}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setStep(1);
                            setOtpError('');
                          }}
                          title="Đổi địa chỉ email khác"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:text-brand-800 hover:underline shrink-0 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Đổi email</span>
                        </button>
                      </div>
                    </div>

                    <form onSubmit={handleVerifyOtp} className="space-y-5">
                      {/* Dãy 6 ô vuông nhập OTP */}
                      <div className="flex items-center justify-center gap-2 sm:gap-3">
                        {otpDigits.map((digit, index) => {
                          const isFilled = digit !== '';
                          return (
                            <input
                              key={index}
                              ref={(el) => (otpInputRefs.current[index] = el)}
                              type="text"
                              inputMode="numeric"
                              maxLength={1}
                              value={digit}
                              placeholder={isFilled ? '' : '·'}
                              autoComplete={index === 0 ? 'one-time-code' : 'off'}
                              disabled={isVerifyingOtp || isOtpLocked || countdownExpired}
                              onChange={(e) => handleOtpChange(index, e.target.value)}
                              onKeyDown={(e) => handleOtpKeyDown(index, e)}
                              onPaste={handleOtpPaste}
                              onFocus={(e) => e.target.select()}
                              aria-label={`Chữ số OTP thứ ${index + 1}`}
                              className={`w-11 h-12 sm:w-14 sm:h-14 text-center font-mono text-xl sm:text-2xl font-bold tabular-nums rounded-xl border-2 outline-none transition-colors select-all placeholder:text-ink-subtle/40 disabled:opacity-60 disabled:cursor-not-allowed ${
                                isOtpLocked
                                  ? 'border-status-danger-border bg-status-danger-bg text-ink-subtle'
                                  : countdownExpired
                                    ? 'border-status-warning-border bg-status-warning-bg text-ink-subtle'
                                    : otpError
                                      ? 'border-status-danger bg-status-danger-bg/50 text-status-danger'
                                      : isFilled
                                        ? 'border-brand-600 bg-brand-50/50 text-brand-800'
                                        : 'border-line-strong bg-canvas text-ink focus:bg-surface-card focus:border-brand-600 focus:ring-2 focus:ring-brand-500/20'
                              }`}
                            />
                          );
                        })}
                      </div>

                      {/* Alert Banners */}
                      {isOtpLocked && (
                        <div
                          role="alert"
                          className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-status-danger-bg border border-status-danger-border text-status-danger-text text-xs sm:text-sm"
                        >
                          <AlertCircle className="w-4 h-4 shrink-0 text-status-danger mt-0.5" aria-hidden="true" />
                          <div>
                            <p className="font-bold">Đã nhập sai OTP 5 lần</p>
                            <p className="mt-0.5 text-xs leading-relaxed">
                              Ô nhập mã đã tạm khóa để bảo vệ tài khoản. Vui lòng bấm{' '}
                              <strong className="font-bold">Gửi lại mã OTP mới</strong> bên dưới.
                            </p>
                          </div>
                        </div>
                      )}

                      {countdownExpired && !isOtpLocked && (
                        <div
                          role="alert"
                          className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-status-warning-bg border border-status-warning-border text-status-warning-text text-xs sm:text-sm"
                        >
                          <AlertCircle className="w-4 h-4 shrink-0 text-status-warning mt-0.5" aria-hidden="true" />
                          <div>
                            <p className="font-bold">Mã OTP đã hết hiệu lực</p>
                            <p className="mt-0.5 text-xs leading-relaxed">
                              Thời hạn 5 phút đã kết thúc. Bấm <strong className="font-bold">Gửi lại mã OTP mới</strong> để tiếp tục.
                            </p>
                          </div>
                        </div>
                      )}

                      {otpError && !isOtpLocked && !countdownExpired && (
                        <div
                          role="alert"
                          className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-status-danger-bg border border-status-danger-border text-status-danger-text text-sm"
                        >
                          <AlertCircle className="w-4 h-4 shrink-0 text-status-danger mt-0.5" aria-hidden="true" />
                          <span>{otpError}</span>
                        </div>
                      )}

                      {/* Countdown & Resend Strip */}
                      <div className="space-y-2.5 py-3.5 border-y border-line-subtle">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm">
                          <div className="inline-flex items-center gap-2 text-ink-secondary">
                            <Clock
                              className={`w-4 h-4 shrink-0 ${
                                countdownExpired
                                  ? 'text-status-danger'
                                  : countdownUrgent
                                    ? 'text-status-warning'
                                    : 'text-brand-700'
                              }`}
                              aria-hidden="true"
                            />
                            <span>Hiệu lực còn lại:</span>
                            <span
                              className={`font-mono font-bold tabular-nums ${
                                countdownExpired
                                  ? 'text-status-danger'
                                  : countdownUrgent
                                    ? 'text-status-warning-text'
                                    : 'text-ink'
                              }`}
                            >
                              {countdownExpired ? 'Hết hạn' : formatTime(otpCountdown)}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={handleResendOtp}
                            disabled={resendCooldown > 0 || isResending}
                            className={`inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold transition-colors ${
                              isOtpLocked && resendCooldown === 0
                                ? 'text-status-danger hover:underline font-bold cursor-pointer'
                                : resendCooldown > 0 || isResending
                                  ? 'text-ink-subtle cursor-not-allowed'
                                  : 'text-brand-700 hover:text-brand-800 hover:underline cursor-pointer'
                            }`}
                          >
                            {isResending ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                            <span className="tabular-nums">
                              {isResending
                                ? 'Đang gửi lại...'
                                : resendCooldown > 0
                                  ? `Gửi lại sau (${resendCooldown}s)`
                                  : 'Gửi lại mã OTP mới'}
                            </span>
                          </button>
                        </div>

                        <div className="w-full h-1.5 bg-surface-subtle rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              countdownExpired
                                ? 'bg-status-danger'
                                : countdownUrgent
                                  ? 'bg-status-warning'
                                  : 'bg-brand-600'
                            }`}
                            style={{ width: `${otpProgressPercent}%` }}
                          />
                        </div>
                      </div>

                      {/* Verify Submit */}
                      <button
                        type="submit"
                        disabled={
                          isVerifyingOtp ||
                          countdownExpired ||
                          isOtpLocked ||
                          otpDigits.join('').trim().length < 6
                        }
                        className="w-full h-11 px-5 bg-brand-700 hover:bg-brand-800 active:bg-brand-900 text-white font-display text-sm font-bold rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {isVerifyingOtp ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                            <span>Đang xác thực OTP...</span>
                          </>
                        ) : isOtpLocked ? (
                          <>
                            <AlertCircle className="w-4 h-4" aria-hidden="true" />
                            <span>Đã khóa (Nhập sai 5 lần)</span>
                          </>
                        ) : countdownExpired ? (
                          <>
                            <AlertCircle className="w-4 h-4" aria-hidden="true" />
                            <span>Mã OTP đã hết hạn</span>
                          </>
                        ) : (
                          <>
                            <KeyRound className="w-4 h-4" aria-hidden="true" />
                            <span>Xác nhận mã OTP</span>
                            <ArrowRight className="w-4 h-4" aria-hidden="true" />
                          </>
                        )}
                      </button>

                      <div className="text-center">
                        <button
                          type="button"
                          onClick={() => {
                            setStep(1);
                            setOtpError('');
                          }}
                          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-ink-muted hover:text-brand-700 transition-colors cursor-pointer"
                        >
                          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                          <span>Quay lại nhập email</span>
                        </button>
                      </div>
                    </form>
                  </div>
                )}

                {/* ══════════════════════════════════════════════
                    BƯỚC 3: ĐẶT MẬT KHẨU MỚI
                ══════════════════════════════════════════════ */}
                {step === 3 && (
                  <div className="space-y-5">
                    <div>
                      <h1 className="font-display text-2xl sm:text-[26px] font-extrabold text-ink tracking-tight leading-tight">
                        Đặt mật khẩu mới
                      </h1>
                      <p className="text-sm text-ink-muted mt-1.5 leading-relaxed">
                        Tạo mật khẩu mới mạnh hơn cho tài khoản{' '}
                        <strong className="text-ink font-semibold">{email}</strong>.
                      </p>
                    </div>

                    <form onSubmit={handleResetPassword} noValidate className="space-y-4">
                      {resetPwError && (
                        <div
                          role="alert"
                          className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-status-danger-bg border border-status-danger-border text-status-danger-text text-sm"
                        >
                          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-status-danger" aria-hidden="true" />
                          <span>{resetPwError}</span>
                        </div>
                      )}

                      {/* Mật khẩu mới */}
                      <div>
                        <label
                          htmlFor="new-password"
                          className="block text-sm font-semibold text-ink mb-1.5"
                        >
                          Mật khẩu mới <span className="text-status-danger">*</span>
                        </label>
                        <div className="relative flex items-center">
                          <Lock
                            className="w-4 h-4 text-ink-subtle absolute left-3.5 pointer-events-none"
                            aria-hidden="true"
                          />
                          <input
                            ref={newPwInputRef}
                            id="new-password"
                            type={showNewPw ? 'text' : 'password'}
                            autoComplete="new-password"
                            placeholder="Nhập mật khẩu mới"
                            value={newPassword}
                            onChange={(e) => {
                              setNewPassword(e.target.value);
                              if (resetPwError) setResetPwError('');
                            }}
                            onBlur={() => setPwTouched(true)}
                            disabled={isResettingPw}
                            className={`w-full h-11 pl-10 pr-11 bg-canvas border rounded-xl text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:bg-surface-card focus:ring-2 transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
                              pwTouched && !allRulesPassed
                                ? 'border-status-danger focus:border-status-danger focus:ring-status-danger/20'
                                : pwTouched && allRulesPassed
                                  ? 'border-status-success focus:border-status-success focus:ring-status-success/20'
                                  : 'border-line-strong focus:border-brand-600 focus:ring-brand-500/20'
                            }`}
                          />
                          <button
                            type="button"
                            tabIndex={-1}
                            onClick={() => setShowNewPw((v) => !v)}
                            className="absolute right-2.5 w-8 h-8 flex items-center justify-center rounded-lg text-ink-subtle hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
                            aria-label={showNewPw ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                          >
                            {showNewPw ? (
                              <EyeOff className="w-4 h-4" aria-hidden="true" />
                            ) : (
                              <Eye className="w-4 h-4" aria-hidden="true" />
                            )}
                          </button>
                        </div>

                        {newPassword && (
                          <div className="mt-2 space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="text-ink-subtle">Độ mạnh mật khẩu</span>
                              <span className={`font-semibold ${strengthMeta.textColor}`}>
                                {strengthMeta.label}
                              </span>
                            </div>
                            <div className="grid grid-cols-4 gap-1.5">
                              {[1, 2, 3, 4].map((bar) => (
                                <div
                                  key={bar}
                                  className={`h-1.5 rounded-full transition-colors ${
                                    bar <= strengthMeta.bars
                                      ? strengthMeta.color
                                      : 'bg-surface-subtle'
                                  }`}
                                />
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Xác nhận mật khẩu */}
                      <div>
                        <label
                          htmlFor="confirm-password"
                          className="block text-sm font-semibold text-ink mb-1.5"
                        >
                          Xác nhận mật khẩu mới <span className="text-status-danger">*</span>
                        </label>
                        <div className="relative flex items-center">
                          <ShieldCheck
                            className="w-4 h-4 text-ink-subtle absolute left-3.5 pointer-events-none"
                            aria-hidden="true"
                          />
                          <input
                            id="confirm-password"
                            type={showConfirmPw ? 'text' : 'password'}
                            autoComplete="new-password"
                            placeholder="Nhập lại mật khẩu mới"
                            value={confirmPassword}
                            onChange={(e) => {
                              setConfirmPassword(e.target.value);
                              if (resetPwError) setResetPwError('');
                            }}
                            onBlur={() => setConfirmTouched(true)}
                            disabled={isResettingPw}
                            className={`w-full h-11 pl-10 pr-11 bg-canvas border rounded-xl text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:bg-surface-card focus:ring-2 transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
                              confirmError
                                ? 'border-status-danger focus:border-status-danger focus:ring-status-danger/20'
                                : confirmTouched && passwordsMatch
                                  ? 'border-status-success focus:border-status-success focus:ring-status-success/20'
                                  : 'border-line-strong focus:border-brand-600 focus:ring-brand-500/20'
                            }`}
                          />
                          <button
                            type="button"
                            tabIndex={-1}
                            onClick={() => setShowConfirmPw((v) => !v)}
                            className="absolute right-2.5 w-8 h-8 flex items-center justify-center rounded-lg text-ink-subtle hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
                            aria-label={showConfirmPw ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                          >
                            {showConfirmPw ? (
                              <EyeOff className="w-4 h-4" aria-hidden="true" />
                            ) : (
                              <Eye className="w-4 h-4" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                        {confirmError && (
                          <p className="mt-1.5 text-xs font-medium text-status-danger flex items-center gap-1">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{confirmError}</span>
                          </p>
                        )}
                        {confirmTouched && passwordsMatch && (
                          <p className="mt-1.5 text-xs font-medium text-status-success flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Mật khẩu xác nhận trùng khớp</span>
                          </p>
                        )}
                      </div>

                      {/* Danh sách điều kiện mật khẩu (inline tonal strip, no nested card border) */}
                      <div className="bg-surface-subtle rounded-xl p-4 space-y-2">
                        <p className="text-xs font-bold text-ink-secondary">
                          Tiêu chuẩn mật khẩu bảo mật
                        </p>
                        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5">
                          {PW_RULES.map((rule) => {
                            const passed = rule.test(newPassword);
                            return (
                              <li key={rule.id} className="flex items-center gap-2 text-xs">
                                <span
                                  className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                                    passed
                                      ? 'bg-status-success text-white'
                                      : 'bg-line text-ink-subtle'
                                  }`}
                                >
                                  {passed ? (
                                    <Check className="w-2.5 h-2.5" aria-hidden="true" />
                                  ) : (
                                    <span className="w-1 h-1 rounded-full bg-ink-subtle" />
                                  )}
                                </span>
                                <span
                                  className={
                                    passed ? 'text-status-success-text font-medium' : 'text-ink-muted'
                                  }
                                >
                                  {rule.label}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      </div>

                      {/* Submit Button */}
                      <button
                        type="submit"
                        disabled={!canSubmitReset}
                        className="w-full h-11 px-5 bg-status-success hover:bg-status-success-strong text-white font-display text-sm font-bold rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {isResettingPw ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                            <span>Đang đặt lại mật khẩu...</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                            <span>Hoàn tất đổi mật khẩu</span>
                          </>
                        )}
                      </button>

                      <div className="text-center">
                        <button
                          type="button"
                          onClick={() => {
                            setStep(2);
                            setResetPwError('');
                          }}
                          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-ink-muted hover:text-brand-700 transition-colors cursor-pointer"
                        >
                          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                          <span>Quay lại nhập OTP</span>
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </div>

              {/* Footer Back to Login */}
              <div className="mt-7 pt-5 border-t border-line-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                <span className="text-ink-muted">Đã nhớ lại mật khẩu của bạn?</span>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1 font-bold text-brand-700 hover:text-brand-800 hover:underline transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  <span>Quay lại đăng nhập</span>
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

export default ForgotPasswordPage;
