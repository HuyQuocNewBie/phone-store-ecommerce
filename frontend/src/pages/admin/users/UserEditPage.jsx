import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  Check,
  RefreshCw,
  AlertCircle,
  Users,
  Shield,
  UserCheck,
  Mail,
  Phone,
  MapPin,
  User,
  Lock,
  X,
  AlertTriangle,
  Warehouse,
  Truck,
  Building2
} from 'lucide-react';
import api from '../../../services/api';
import { useAuth } from '../../../context/AuthContext';

/**
 * UserEditPage
 * Trang chuyên dụng Chỉnh sửa thông tin & Phân quyền Người dùng (Light Theme)
 */
const UserEditPage = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const { user: currentUser } = useAuth();

  // State quản lý dữ liệu người dùng
  const [userData, setUserData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  // Form state
  const [taiKhoan, setTaiKhoan] = useState('');
  const [email, setEmail] = useState('');
  const [soDienThoai, setSoDienThoai] = useState('');
  const [diaChi, setDiaChi] = useState('');
  const [maVaiTro, setMaVaiTro] = useState(2);
  const [maNhaCungCap, setMaNhaCungCap] = useState('');

  // Danh sách Nhà cung cấp (dùng khi chọn vai trò Nhà cung cấp - MaVaiTro === 4)
  const [suppliers, setSuppliers] = useState([]);
  const [loadingSuppliers, setLoadingSuppliers] = useState(false);

  // State lỗi validate theo từng trường
  const [errors, setErrors] = useState({});

  // Kiểm tra nếu tài khoản đang sửa chính là Admin đang đăng nhập (Tránh tự hạ quyền)
  const isSelf = currentUser && Number(currentUser.MaNguoiDung) === Number(id);

  // Tải danh sách Công ty Nhà cung cấp từ /api/v1/admin/suppliers
  useEffect(() => {
    const fetchSuppliers = async () => {
      try {
        setLoadingSuppliers(true);
        const res = await api.get('/admin/suppliers');
        setSuppliers(Array.isArray(res.data?.data) ? res.data.data : []);
      } catch (err) {
        console.error('Lỗi khi tải danh sách nhà cung cấp:', err);
        toast.error(
          err.response?.data?.message || 'Không thể tải danh sách Công ty Nhà cung cấp',
          { id: 'suppliers-fetch-error' }
        );
      } finally {
        setLoadingSuppliers(false);
      }
    };

    fetchSuppliers();
  }, []);

  // Tải thông tin chi tiết người dùng
  useEffect(() => {
    const fetchUserDetail = async () => {
      const userId = Number(id);
      if (!id || isNaN(userId)) {
        toast.error('Mã người dùng không hợp lệ!', { id: 'invalid-user-id' });
        navigate('/admin/users');
        return;
      }

      try {
        setLoading(true);
        setSubmitError(null);
        const res = await api.get(`/admin/users/${userId}`);

        if (res.data?.success && res.data.data) {
          const u = res.data.data;
          setUserData(u);
          setTaiKhoan(u.TaiKhoan || '');
          setEmail(u.Email || '');
          setSoDienThoai(u.SoDienThoai || '');
          setDiaChi(u.DiaChi || '');
          setMaVaiTro(u.MaVaiTro || 2);
          setMaNhaCungCap(u.MaNhaCungCap ? String(u.MaNhaCungCap) : '');
        } else {
          toast.error('Người dùng không tồn tại hoặc đã bị xóa!', { id: 'user-not-found' });
          navigate('/admin/users');
        }
      } catch (err) {
        console.error('Lỗi khi tải thông tin người dùng:', err);
        toast.error(
          err.response?.data?.message || 'Người dùng không tồn tại hoặc đã bị xóa!',
          { id: 'user-fetch-error' }
        );
        navigate('/admin/users');
      } finally {
        setLoading(false);
      }
    };

    fetchUserDetail();
  }, [id, navigate]);

  // Kiểm tra Validate thông tin nhập liệu
  const validateForm = () => {
    const newErrors = {};

    // 1. Validate Tài khoản / Họ tên
    const trimmedTaiKhoan = taiKhoan.trim();
    if (!trimmedTaiKhoan) {
      newErrors.taiKhoan = 'Tài khoản không được để trống';
    } else if (trimmedTaiKhoan.length < 3) {
      newErrors.taiKhoan = 'Tài khoản phải có ít nhất 3 ký tự';
    }

    // 2. Validate Email chuẩn
    const trimmedEmail = email.trim();
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    if (!trimmedEmail) {
      newErrors.email = 'Email không được để trống';
    } else if (!emailRegex.test(trimmedEmail)) {
      newErrors.email = 'Email không đúng định dạng chuẩn (Vd: example@domain.com)';
    }

    // 3. Validate SĐT chuẩn định dạng Việt Nam (bắt đầu 03, 05, 07, 08, 09 hoặc +84)
    const trimmedPhone = soDienThoai.trim();
    const vnPhoneRegex = /^(0|\+84)(3|5|7|8|9)[0-9]{8}$/;
    if (trimmedPhone && !vnPhoneRegex.test(trimmedPhone)) {
      newErrors.soDienThoai = 'Số điện thoại không đúng chuẩn Việt Nam (Vd: 0987654321 hoặc +84987654321)';
    }

    // 4. Validate Công ty Nhà cung cấp khi vai trò là Nhà cung cấp (MaVaiTro === 4)
    const effectiveRole = isSelf ? 1 : Number(maVaiTro);
    if (effectiveRole === 4) {
      const parsedSupplierId = Number(maNhaCungCap);
      if (!maNhaCungCap || !Number.isInteger(parsedSupplierId) || parsedSupplierId <= 0) {
        newErrors.maNhaCungCap = 'Vui lòng chọn Công ty Nhà cung cấp';
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Chọn vai trò & xóa lỗi NCC nếu chuyển sang vai trò khác
  const handleSelectRole = (nextRole) => {
    if (isSelf) return;
    setMaVaiTro(nextRole);
    if (nextRole !== 4 && errors.maNhaCungCap) {
      setErrors((prev) => ({ ...prev, maNhaCungCap: null }));
    }
  };

  // Submit Form cập nhật
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) {
      toast.error('Vui lòng kiểm tra lại thông tin nhập liệu!', { id: 'validate-err' });
      return;
    }

    const effectiveRole = isSelf ? 1 : Number(maVaiTro);
    const payload = {
      TaiKhoan: taiKhoan.trim(),
      Email: email.trim(),
      MaVaiTro: effectiveRole, // Giữ nguyên vai trò Admin nếu tự sửa chính mình
      MaNhaCungCap: effectiveRole === 4 ? Number(maNhaCungCap) : null,
      SoDienThoai: soDienThoai.trim(),
      DiaChi: diaChi.trim(),
    };

    try {
      setIsSubmitting(true);
      setSubmitError(null);

      const res = await api.put(`/admin/users/${id}`, payload);
      toast.success(res.data?.message || 'Cập nhật thông tin người dùng thành công!', {
        id: `user-update-success-${id}`
      });

      navigate('/admin/users');
    } catch (err) {
      console.error('Lỗi khi cập nhật người dùng:', err);
      const msg = err.response?.data?.message || 'Có lỗi xảy ra khi cập nhật người dùng.';
      setSubmitError(msg);
      toast.error(msg, { id: 'user-update-error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto flex flex-col items-center justify-center py-24 text-ink-muted space-y-4">
        <RefreshCw className="w-8 h-8 animate-spin text-brand-600" aria-hidden="true" />
        <p className="text-sm font-medium text-ink-secondary">Đang tải thông tin người dùng #{id}...</p>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto w-full space-y-6">

      {/* ── Header Navigation Bar ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-surface-card border border-line p-5 rounded-2xl">
        <div className="flex items-center gap-3.5 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/admin/users')}
            className="px-3 py-2 rounded-xl bg-surface-card hover:bg-surface-subtle text-ink-secondary hover:text-ink border border-line transition-colors flex items-center gap-2 text-xs font-semibold shrink-0 cursor-pointer"
            title="Quay lại danh sách"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Quay lại danh sách</span>
          </button>

          <div className="min-w-0">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-ink tracking-tight flex items-center gap-2">
              <Users className="w-5 h-5 text-brand-600 shrink-0" aria-hidden="true" />
              <span className="truncate">Chỉnh sửa người dùng #{id}</span>
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Cập nhật thông tin cá nhân, liên hệ và phân quyền tài khoản
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/admin/users')}
            disabled={isSubmitting}
            className="px-4 py-2 rounded-xl border border-line bg-surface-card text-ink-secondary hover:bg-surface-subtle text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
          >
            Hủy bỏ
          </button>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="inline-flex items-center gap-2 px-4 py-2 bg-brand-700 hover:bg-brand-800 text-white text-xs sm:text-sm font-semibold rounded-xl transition-colors disabled:opacity-50 cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Đang lưu...</span>
              </>
            ) : (
              <>
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>Lưu thay đổi</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* ── Submit Error Banner ── */}
      {submitError && (
        <div className="flex items-center gap-3 p-4 rounded-xl bg-status-danger-bg border border-status-danger-border text-status-danger-text">
          <AlertCircle className="w-5 h-5 text-status-danger shrink-0" aria-hidden="true" />
          <p className="text-sm font-medium">{submitError}</p>
          <button
            type="button"
            onClick={() => setSubmitError(null)}
            className="ml-auto p-1 rounded-lg text-status-danger-text/70 hover:text-status-danger-text hover:bg-status-danger-border/30 cursor-pointer"
            aria-label="Đóng thông báo lỗi"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* ── Main Layout: Grid 2 cột ── */}
      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* ── CỘT BÊN TRÁI: Avatar & Thông tin cố định (1 Cột) ── */}
        <div className="lg:col-span-1 space-y-6">
          <div className="bg-surface-card border border-line rounded-2xl p-6 flex flex-col items-center text-center">
            {/* Avatar Circle */}
            <div className="relative mb-4">
              <div className="w-20 h-20 rounded-full bg-brand-700 flex items-center justify-center font-display text-3xl font-bold text-white">
                {(taiKhoan?.[0] || 'U').toUpperCase()}
              </div>
              <span className="absolute bottom-0 right-0 p-1.5 bg-surface-card border border-line rounded-full text-brand-600">
                <User className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
            </div>

            {/* Thông tin cố định */}
            <h2 className="font-display text-lg font-bold text-ink">{userData?.TaiKhoan || taiKhoan}</h2>
            <p className="text-xs text-ink-subtle mt-0.5 mb-3 font-mono tabular-nums">ID: #{id}</p>

            {/* Role Badge */}
            <div className="mb-4">
              {Number(maVaiTro) === 1 ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-brand-50 text-brand-800 border border-brand-200">
                  <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Quản trị viên (Admin)</span>
                </span>
              ) : Number(maVaiTro) === 3 ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-status-warning-bg text-status-warning-text border border-status-warning-border">
                  <Warehouse className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Nhân viên Kho</span>
                </span>
              ) : Number(maVaiTro) === 4 ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-status-success-bg text-status-success-text border border-status-success-border">
                  <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Nhà cung cấp</span>
                </span>
              ) : Number(maVaiTro) === 5 ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-accent-50 text-accent-700 border border-accent-200">
                  <Truck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Nhân viên giao hàng (Shipper)</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-status-info-bg text-status-info-text border border-status-info-border">
                  <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Khách hàng (User)</span>
                </span>
              )}
            </div>

            {Number(maVaiTro) === 4 && (
              <div className="w-full mb-3 p-2.5 rounded-xl bg-status-success-bg/75 text-status-success-text text-xs font-medium flex items-center justify-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 shrink-0 text-status-success-strong" aria-hidden="true" />
                <span className="truncate">
                  {suppliers.find((s) => Number(s.MaNhaCungCap) === Number(maNhaCungCap))?.TenNhaCungCap ||
                    userData?.TenNhaCungCap ||
                    'Chưa chọn Công ty NCC'}
                </span>
              </div>
            )}

            {isSelf && (
              <div className="w-full p-3 rounded-xl bg-brand-50 text-brand-800 text-xs font-medium flex items-center justify-center gap-2">
                <Shield className="w-4 h-4 shrink-0 text-brand-600" aria-hidden="true" />
                <span>Đây là tài khoản đang đăng nhập của bạn</span>
              </div>
            )}

            {/* Thông tin cố định khác */}
            <dl className="w-full mt-5 pt-5 border-t border-line space-y-2.5 text-left text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-ink-muted flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
                  <span>Mật khẩu</span>
                </dt>
                <dd className="text-ink-subtle italic font-medium">Được mã hóa an toàn</dd>
              </div>

              {userData?.GioiTinh && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-ink-muted">Giới tính</dt>
                  <dd className="text-ink font-semibold">{userData.GioiTinh}</dd>
                </div>
              )}

              {userData?.NgaySinh && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-ink-muted">Ngày sinh</dt>
                  <dd className="text-ink font-semibold tabular-nums">
                    {new Date(userData.NgaySinh).toLocaleDateString('vi-VN')}
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </div>

        {/* ── CỘT BÊN PHẢI: Form Chỉnh sửa thông tin & Vai trò (2 Cột) ── */}
        <div className="lg:col-span-2 space-y-6">

          {/* Card 1: Thông tin cá nhân & Liên hệ */}
          <div className="bg-surface-card border border-line rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-line pb-3.5">
              <h2 className="font-display text-sm font-bold text-ink flex items-center gap-2">
                <User className="w-4 h-4 text-brand-600" aria-hidden="true" />
                <span>Thông tin cá nhân &amp; Liên hệ</span>
              </h2>
              <span className="text-xs text-brand-700 bg-brand-50 px-2.5 py-0.5 rounded-full font-semibold">
                Bắt buộc
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Họ và tên / Tài khoản */}
              <div>
                <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                  Tài khoản / Tên hiển thị <span className="text-status-danger">*</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-ink-subtle">
                    <User className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <input
                    type="text"
                    value={taiKhoan}
                    onChange={(e) => {
                      setTaiKhoan(e.target.value);
                      if (errors.taiKhoan) setErrors((prev) => ({ ...prev, taiKhoan: null }));
                    }}
                    placeholder="Nhập tên tài khoản..."
                    className={`w-full pl-10 pr-3.5 py-2.5 bg-surface-card border ${
                      errors.taiKhoan
                        ? 'border-status-danger focus:ring-status-danger/20'
                        : 'border-line focus:border-brand-600 focus:ring-brand-600/15'
                    } rounded-xl text-ink text-sm font-medium focus:outline-none focus:ring-2 transition-colors`}
                  />
                </div>
                {errors.taiKhoan && (
                  <p className="mt-1.5 text-xs text-status-danger-text font-medium flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{errors.taiKhoan}</span>
                  </p>
                )}
              </div>

              {/* Email */}
              <div>
                <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                  Địa chỉ Email <span className="text-status-danger">*</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-ink-subtle">
                    <Mail className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (errors.email) setErrors((prev) => ({ ...prev, email: null }));
                    }}
                    placeholder="user@example.com"
                    className={`w-full pl-10 pr-3.5 py-2.5 bg-surface-card border ${
                      errors.email
                        ? 'border-status-danger focus:ring-status-danger/20'
                        : 'border-line focus:border-brand-600 focus:ring-brand-600/15'
                    } rounded-xl text-ink text-sm font-medium focus:outline-none focus:ring-2 transition-colors`}
                  />
                </div>
                {errors.email && (
                  <p className="mt-1.5 text-xs text-status-danger-text font-medium flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{errors.email}</span>
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Số điện thoại chuẩn Việt Nam */}
              <div>
                <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                  Số điện thoại (Định dạng VN)
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-ink-subtle">
                    <Phone className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <input
                    type="text"
                    value={soDienThoai}
                    onChange={(e) => {
                      setSoDienThoai(e.target.value);
                      if (errors.soDienThoai) setErrors((prev) => ({ ...prev, soDienThoai: null }));
                    }}
                    placeholder="0987654321 hoặc +84987654321"
                    className={`w-full pl-10 pr-3.5 py-2.5 bg-surface-card border ${
                      errors.soDienThoai
                        ? 'border-status-danger focus:ring-status-danger/20'
                        : 'border-line focus:border-brand-600 focus:ring-brand-600/15'
                    } rounded-xl text-ink text-sm font-mono tabular-nums font-medium focus:outline-none focus:ring-2 transition-colors`}
                  />
                </div>
                {errors.soDienThoai ? (
                  <p className="mt-1.5 text-xs text-status-danger-text font-medium flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{errors.soDienThoai}</span>
                  </p>
                ) : (
                  <p className="text-xs text-ink-subtle mt-1">Chấp nhận đầu số 03, 05, 07, 08, 09 hoặc +84</p>
                )}
              </div>

              {/* Địa chỉ */}
              <div>
                <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                  Địa chỉ liên hệ
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-ink-subtle">
                    <MapPin className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <input
                    type="text"
                    value={diaChi}
                    onChange={(e) => setDiaChi(e.target.value)}
                    placeholder="123 Nguyễn Trãi, Thanh Xuân, Hà Nội"
                    className="w-full pl-10 pr-3.5 py-2.5 bg-surface-card border border-line rounded-xl text-ink text-sm font-medium focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 transition-colors"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Phân quyền Vai trò hệ thống */}
          <div className="bg-surface-card border border-line rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-line pb-3.5">
              <h2 className="font-display text-sm font-bold text-ink flex items-center gap-2">
                <Shield className="w-4 h-4 text-brand-600" aria-hidden="true" />
                <span>Phân quyền truy cập hệ thống</span>
              </h2>
              <span className="text-xs text-ink-secondary bg-surface-subtle px-2.5 py-0.5 rounded-full font-semibold">
                Vai trò
              </span>
            </div>

            {/* Cảnh báo tự thay đổi vai trò cá nhân */}
            {isSelf && (
              <div className="p-3.5 rounded-xl bg-status-warning-bg text-status-warning-text text-xs font-medium flex items-center gap-2.5">
                <AlertTriangle className="w-5 h-5 shrink-0 text-status-warning-strong" aria-hidden="true" />
                <span>
                  <strong>Lưu ý bảo mật:</strong> Bạn không thể tự hạ quyền Quản trị viên của chính tài khoản đang đăng nhập!
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
              {/* Option 1: Quản trị viên */}
              <label
                className={`flex items-start gap-3 p-4 rounded-xl border transition-colors ${
                  isSelf
                    ? 'opacity-70 cursor-not-allowed bg-surface-subtle border-line text-ink-muted'
                    : Number(maVaiTro) === 1
                    ? 'bg-brand-50 border-brand-600 text-ink cursor-pointer'
                    : 'bg-surface-card border-line text-ink-secondary hover:border-line-strong hover:bg-surface-subtle/50 cursor-pointer'
                }`}
              >
                <input
                  type="radio"
                  name="MaVaiTro"
                  disabled={isSelf}
                  checked={Number(maVaiTro) === 1}
                  onChange={() => handleSelectRole(1)}
                  className="mt-1 accent-brand-700"
                />
                <div>
                  <div className="flex items-center gap-1.5">
                    <Shield className="w-4 h-4 text-brand-600 shrink-0" aria-hidden="true" />
                    <span className="text-sm font-bold text-ink">Quản trị viên (Admin)</span>
                  </div>
                  <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                    Toàn quyền quản trị Dashboard, sản phẩm, duyệt tồn kho, hoàn tiền và phân quyền.
                  </p>
                </div>
              </label>

              {/* Option 3: Nhân viên Kho */}
              <label
                className={`flex items-start gap-3 p-4 rounded-xl border transition-colors ${
                  isSelf
                    ? 'opacity-50 cursor-not-allowed bg-surface-subtle border-line text-ink-subtle'
                    : Number(maVaiTro) === 3
                    ? 'bg-status-warning-bg border-status-warning text-ink cursor-pointer'
                    : 'bg-surface-card border-line text-ink-secondary hover:border-line-strong hover:bg-surface-subtle/50 cursor-pointer'
                }`}
              >
                <input
                  type="radio"
                  name="MaVaiTro"
                  disabled={isSelf}
                  checked={Number(maVaiTro) === 3}
                  onChange={() => handleSelectRole(3)}
                  className="mt-1 accent-brand-700"
                />
                <div>
                  <div className="flex items-center gap-1.5">
                    <Warehouse className="w-4 h-4 text-status-warning-strong shrink-0" aria-hidden="true" />
                    <span className="text-sm font-bold text-ink">Nhân viên Kho</span>
                  </div>
                  <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                    Truy cập cổng Kho vận: đóng gói, nhập kho và quản lý tồn kho.
                  </p>
                </div>
              </label>

              {/* Option 2: Khách hàng */}
              <label
                className={`flex items-start gap-3 p-4 rounded-xl border transition-colors ${
                  isSelf
                    ? 'opacity-50 cursor-not-allowed bg-surface-subtle border-line text-ink-subtle'
                    : Number(maVaiTro) === 2
                    ? 'bg-status-info-bg border-status-info text-ink cursor-pointer'
                    : 'bg-surface-card border-line text-ink-secondary hover:border-line-strong hover:bg-surface-subtle/50 cursor-pointer'
                }`}
              >
                <input
                  type="radio"
                  name="MaVaiTro"
                  disabled={isSelf}
                  checked={Number(maVaiTro) === 2}
                  onChange={() => handleSelectRole(2)}
                  className="mt-1 accent-brand-700"
                />
                <div>
                  <div className="flex items-center gap-1.5">
                    <UserCheck className="w-4 h-4 text-status-info-strong shrink-0" aria-hidden="true" />
                    <span className="text-sm font-bold text-ink">Khách hàng (User)</span>
                  </div>
                  <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                    Tài khoản khách hàng thông thường, mua hàng, lưu giỏ hàng và theo dõi đơn đã đặt.
                  </p>
                </div>
              </label>

              {/* Option 4: Nhà cung cấp */}
              <label
                className={`flex items-start gap-3 p-4 rounded-xl border transition-colors ${
                  isSelf
                    ? 'opacity-50 cursor-not-allowed bg-surface-subtle border-line text-ink-subtle'
                    : Number(maVaiTro) === 4
                    ? 'bg-status-success-bg border-status-success text-ink cursor-pointer'
                    : 'bg-surface-card border-line text-ink-secondary hover:border-line-strong hover:bg-surface-subtle/50 cursor-pointer'
                }`}
              >
                <input
                  type="radio"
                  name="MaVaiTro"
                  disabled={isSelf}
                  checked={Number(maVaiTro) === 4}
                  onChange={() => handleSelectRole(4)}
                  className="mt-1 accent-brand-700"
                />
                <div>
                  <div className="flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-status-success-strong shrink-0" aria-hidden="true" />
                    <span className="text-sm font-bold text-ink">Nhà cung cấp</span>
                  </div>
                  <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                    Truy cập cổng Nhà cung cấp B2B: xác nhận đơn nhập, báo giá và gửi chứng từ giao kho.
                  </p>
                </div>
              </label>

              {/* Option 5: Nhân viên giao hàng (Shipper) */}
              <label
                className={`flex items-start gap-3 p-4 rounded-xl border transition-colors ${
                  isSelf
                    ? 'opacity-50 cursor-not-allowed bg-surface-subtle border-line text-ink-subtle'
                    : Number(maVaiTro) === 5
                    ? 'bg-accent-50 border-accent-600 text-ink cursor-pointer'
                    : 'bg-surface-card border-line text-ink-secondary hover:border-line-strong hover:bg-surface-subtle/50 cursor-pointer'
                }`}
              >
                <input
                  type="radio"
                  name="MaVaiTro"
                  disabled={isSelf}
                  checked={Number(maVaiTro) === 5}
                  onChange={() => handleSelectRole(5)}
                  className="mt-1 accent-brand-700"
                />
                <div>
                  <div className="flex items-center gap-1.5">
                    <Truck className="w-4 h-4 text-accent-600 shrink-0" aria-hidden="true" />
                    <span className="text-sm font-bold text-ink">Nhân viên giao hàng (Shipper)</span>
                  </div>
                  <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                    Truy cập cổng Giao hàng: nhận đơn từ Kho, thu hộ COD và xác nhận giao hàng thành công.
                  </p>
                </div>
              </label>
            </div>

            {/* Dropdown bắt buộc chọn Công ty Nhà cung cấp khi vai trò là Nhà cung cấp (MaVaiTro === 4) */}
            {!isSelf && Number(maVaiTro) === 4 && (
              <div className="p-4 rounded-xl bg-status-success-bg/75 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label
                    htmlFor="user-supplier-select"
                    className="text-xs font-bold text-status-success-text flex items-center gap-1.5"
                  >
                    <Building2 className="w-4 h-4 text-status-success-strong" aria-hidden="true" />
                    <span>Công ty Nhà cung cấp</span>
                    <span className="text-status-danger">*</span>
                  </label>
                  <span className="text-xs font-semibold text-status-success-text bg-surface-card px-2 py-0.5 rounded-md">
                    Bắt buộc với tài khoản NCC
                  </span>
                </div>

                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-status-success-strong">
                    <Building2 className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <select
                    id="user-supplier-select"
                    value={maNhaCungCap}
                    onChange={(e) => {
                      setMaNhaCungCap(e.target.value);
                      if (errors.maNhaCungCap) {
                        setErrors((prev) => ({ ...prev, maNhaCungCap: null }));
                      }
                    }}
                    disabled={loadingSuppliers || isSubmitting}
                    required
                    className={`w-full pl-10 pr-4 py-2.5 bg-surface-card border ${
                      errors.maNhaCungCap
                        ? 'border-status-danger focus:ring-status-danger/20'
                        : 'border-status-success-border focus:border-status-success-strong focus:ring-status-success/20'
                    } rounded-xl text-ink text-sm font-medium focus:outline-none focus:ring-2 transition-colors disabled:bg-surface-subtle cursor-pointer`}
                  >
                    <option value="">
                      {loadingSuppliers
                        ? 'Đang tải danh sách Công ty Nhà cung cấp...'
                        : '-- Chọn Công ty Nhà cung cấp --'}
                    </option>
                    {suppliers.map((s) => (
                      <option key={s.MaNhaCungCap} value={s.MaNhaCungCap}>
                        {s.TenNhaCungCap}
                        {Number(s.TrangThai) === 0 ? ' (Ngừng hợp tác)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {errors.maNhaCungCap ? (
                  <p className="text-xs text-status-danger-text font-medium flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{errors.maNhaCungCap}</span>
                  </p>
                ) : (
                  <p className="text-xs text-ink-secondary">
                    Tài khoản này sẽ được gắn với đối tác được chọn để nhận thông báo và xử lý đơn đặt hàng (PO) trên cổng Nhà cung cấp.
                  </p>
                )}

                {!loadingSuppliers && suppliers.length === 0 && (
                  <p className="text-xs text-status-warning-text font-medium flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-status-warning-strong" aria-hidden="true" />
                    <span>Chưa có Nhà cung cấp nào trong hệ thống. Vui lòng tạo Nhà cung cấp trước khi gán vai trò này.</span>
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </form>
    </div>
  );
};

export default UserEditPage;
