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
      <div className="p-6 max-w-5xl mx-auto flex flex-col items-center justify-center py-24 text-slate-400 space-y-4">
        <RefreshCw className="w-10 h-10 animate-spin text-sky-600" />
        <p className="text-sm font-medium text-slate-600">Đang tải thông tin người dùng #{id}...</p>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">

      {/* ── Header Navigation Bar (Tông sáng) ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-slate-200 p-6 rounded-2xl shadow-sm">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => navigate('/admin/users')}
            className="p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-600 hover:text-slate-900 border border-slate-200 transition-all flex items-center gap-2 text-sm font-semibold shadow-2xs"
            title="Quay lại danh sách"
          >
            <ArrowLeft className="w-5 h-5" />
            <span className="hidden sm:inline">Quay lại danh sách</span>
          </button>

          <div>
            <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2.5">
              <Users className="w-7 h-7 text-sky-600" />
              Chỉnh sửa người dùng #{id}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Cập nhật thông tin cá nhân, liên hệ và phân quyền tài khoản
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/admin/users')}
            disabled={isSubmitting}
            className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-sm font-semibold transition-colors disabled:opacity-50"
          >
            Hủy bỏ
          </button>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-sky-500 to-violet-600 hover:from-sky-400 hover:to-violet-500 text-white text-sm font-semibold rounded-xl shadow-lg shadow-sky-500/20 transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Đang lưu...</span>
              </>
            ) : (
              <>
                <Check className="w-4 h-4" />
                <span>Lưu thay đổi</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* ── Submit Error Banner ── */}
      {submitError && (
        <div className="flex items-center gap-3 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 shadow-sm">
          <AlertCircle className="w-5 h-5 text-rose-500 shrink-0" />
          <p className="text-sm font-medium">{submitError}</p>
          <button
            type="button"
            onClick={() => setSubmitError(null)}
            className="ml-auto text-slate-400 hover:text-slate-600"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ── Main Layout: Grid 2 cột (Tông sáng) ── */}
      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* ── CỘT BÊN TRÁI: Avatar & Thông tin cố định (1 Cột) ── */}
        <div className="lg:col-span-1 space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col items-center text-center">
            {/* Avatar Circle */}
            <div className="relative mb-4">
              <div className="w-24 h-24 rounded-full bg-gradient-to-br from-sky-500 via-indigo-500 to-violet-600 p-1 shadow-md">
                <div className="w-full h-full rounded-full bg-white flex items-center justify-center text-3xl font-extrabold text-sky-600">
                  {(taiKhoan?.[0] || 'U').toUpperCase()}
                </div>
              </div>
              <span className="absolute bottom-0 right-0 p-1.5 bg-white border border-slate-200 rounded-full text-sky-600 shadow-sm">
                <User className="w-4 h-4" />
              </span>
            </div>

            {/* Thông tin cố định */}
            <h2 className="text-lg font-bold text-slate-800">{userData?.TaiKhoan || taiKhoan}</h2>
            <p className="text-xs text-slate-400 mt-0.5 mb-3 font-mono">ID: #{id}</p>

            {/* Role Badge */}
            <div className="mb-4">
              {Number(maVaiTro) === 1 ? (
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-purple-50 text-purple-700 border border-purple-200 shadow-2xs">
                  <Shield className="w-4 h-4" />
                  Quản trị viên (Admin)
                </span>
              ) : Number(maVaiTro) === 3 ? (
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200 shadow-2xs">
                  <Warehouse className="w-4 h-4" />
                  Nhân viên Kho
                </span>
              ) : Number(maVaiTro) === 4 ? (
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs">
                  <Building2 className="w-4 h-4" />
                  Nhà cung cấp
                </span>
              ) : Number(maVaiTro) === 5 ? (
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-orange-50 text-orange-700 border border-orange-200 shadow-2xs">
                  <Truck className="w-4 h-4" />
                  Nhân viên giao hàng (Shipper)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-sky-50 text-sky-700 border border-sky-200 shadow-2xs">
                  <UserCheck className="w-4 h-4" />
                  Khách hàng (User)
                </span>
              )}
            </div>

            {Number(maVaiTro) === 4 && (
              <div className="w-full mb-3 p-2.5 rounded-xl bg-emerald-50/80 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center justify-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                <span className="truncate">
                  {suppliers.find((s) => Number(s.MaNhaCungCap) === Number(maNhaCungCap))?.TenNhaCungCap ||
                    userData?.TenNhaCungCap ||
                    'Chưa chọn Công ty NCC'}
                </span>
              </div>
            )}

            {isSelf && (
              <div className="w-full p-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-800 text-xs font-medium flex items-center justify-center gap-2">
                <Shield className="w-4 h-4 shrink-0 text-sky-600" />
                <span>Đây là tài khoản đang đăng nhập của bạn</span>
              </div>
            )}

            {/* Thông tin cố định khác */}
            <div className="w-full mt-6 pt-6 border-t border-slate-100 space-y-3 text-left">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-slate-400" />
                  Mật khẩu:
                </span>
                <span className="text-slate-400 italic font-medium">Được mã hóa an toàn</span>
              </div>

              {userData?.GioiTinh && (
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">Giới tính:</span>
                  <span className="text-slate-700 font-semibold">{userData.GioiTinh}</span>
                </div>
              )}

              {userData?.NgaySinh && (
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">Ngày sinh:</span>
                  <span className="text-slate-700 font-semibold">
                    {new Date(userData.NgaySinh).toLocaleDateString('vi-VN')}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ── CỘT BÊN PHẢI: Form Chỉnh sửa thông tin & Vai trò (2 Cột) ── */}
        <div className="lg:col-span-2 space-y-6">

          {/* Card 1: Thông tin cá nhân & Liên hệ */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
              <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
                <User className="w-4 h-4 text-sky-600" />
                Thông tin cá nhân & Liên hệ
              </h2>
              <span className="text-xs text-sky-700 bg-sky-50 px-2.5 py-1 rounded-lg font-semibold border border-sky-200">
                Bắt buộc
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {/* Họ và tên / Tài khoản */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Tài khoản / Tên hiển thị <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <User className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    value={taiKhoan}
                    onChange={(e) => {
                      setTaiKhoan(e.target.value);
                      if (errors.taiKhoan) setErrors((prev) => ({ ...prev, taiKhoan: null }));
                    }}
                    placeholder="Nhập tên tài khoản..."
                    className={`w-full pl-10 pr-3.5 py-2.5 bg-white border ${
                      errors.taiKhoan
                        ? 'border-rose-400 focus:ring-rose-500/20'
                        : 'border-slate-200 focus:border-sky-500 focus:ring-sky-500/20'
                    } rounded-xl text-slate-800 text-sm font-medium focus:outline-none focus:ring-2 transition-all shadow-xs`}
                  />
                </div>
                {errors.taiKhoan && (
                  <p className="mt-1.5 text-xs text-rose-500 font-medium flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    {errors.taiKhoan}
                  </p>
                )}
              </div>

              {/* Email */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Địa chỉ Email <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (errors.email) setErrors((prev) => ({ ...prev, email: null }));
                    }}
                    placeholder="user@example.com"
                    className={`w-full pl-10 pr-3.5 py-2.5 bg-white border ${
                      errors.email
                        ? 'border-rose-400 focus:ring-rose-500/20'
                        : 'border-slate-200 focus:border-sky-500 focus:ring-sky-500/20'
                    } rounded-xl text-slate-800 text-sm font-medium focus:outline-none focus:ring-2 transition-all shadow-xs`}
                  />
                </div>
                {errors.email && (
                  <p className="mt-1.5 text-xs text-rose-500 font-medium flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    {errors.email}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2">
              {/* Số điện thoại chuẩn Việt Nam */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Số điện thoại (Định dạng VN)
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Phone className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    value={soDienThoai}
                    onChange={(e) => {
                      setSoDienThoai(e.target.value);
                      if (errors.soDienThoai) setErrors((prev) => ({ ...prev, soDienThoai: null }));
                    }}
                    placeholder="0987654321 hoặc +84987654321"
                    className={`w-full pl-10 pr-3.5 py-2.5 bg-white border ${
                      errors.soDienThoai
                        ? 'border-rose-400 focus:ring-rose-500/20'
                        : 'border-slate-200 focus:border-sky-500 focus:ring-sky-500/20'
                    } rounded-xl text-slate-800 text-sm font-medium focus:outline-none focus:ring-2 transition-all shadow-xs`}
                  />
                </div>
                {errors.soDienThoai ? (
                  <p className="mt-1.5 text-xs text-rose-500 font-medium flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    {errors.soDienThoai}
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-400 mt-1">Chấp nhận đầu số 03, 05, 07, 08, 09 hoặc +84</p>
                )}
              </div>

              {/* Địa chỉ */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Địa chỉ liên hệ
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <MapPin className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    value={diaChi}
                    onChange={(e) => setDiaChi(e.target.value)}
                    placeholder="123 Nguyễn Trãi, Thanh Xuân, Hà Nội"
                    className="w-full pl-10 pr-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-800 text-sm font-medium focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 transition-all shadow-xs"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Phân quyền Vai trò hệ thống */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
              <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
                <Shield className="w-4 h-4 text-purple-600" />
                Phân quyền truy cập hệ thống
              </h2>
              <span className="text-xs text-purple-700 bg-purple-50 px-2.5 py-1 rounded-lg font-semibold border border-purple-200">
                Vai trò
              </span>
            </div>

            {/* Cảnh báo tự thay đổi vai trò cá nhân */}
            {isSelf && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium flex items-center gap-2.5">
                <AlertTriangle className="w-5 h-5 shrink-0 text-amber-500" />
                <span>
                  <strong>Lưu ý bảo mật:</strong> Bạn không thể tự hạ quyền Quản trị viên của chính tài khoản đang đăng nhập!
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {/* Option 1: Quản trị viên */}
              <label
                className={`flex items-start gap-3.5 p-4 rounded-xl border transition-all ${
                  isSelf
                    ? 'opacity-70 cursor-not-allowed bg-slate-50 border-slate-200 text-slate-500'
                    : Number(maVaiTro) === 1
                    ? 'bg-purple-50/80 border-purple-300 text-purple-900 cursor-pointer shadow-xs ring-1 ring-purple-300'
                    : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50/50 cursor-pointer'
                }`}
              >
                <input
                  type="radio"
                  name="MaVaiTro"
                  disabled={isSelf}
                  checked={Number(maVaiTro) === 1}
                  onChange={() => handleSelectRole(1)}
                  className="mt-1 text-purple-600 focus:ring-purple-500"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <Shield className="w-4 h-4 text-purple-600" />
                    <span className="text-sm font-bold text-slate-800">Quản trị viên (Admin)</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    Toàn quyền quản trị Dashboard, sản phẩm, duyệt tồn kho, hoàn tiền và phân quyền.
                  </p>
                </div>
              </label>

              {/* Option 3: Nhân viên Kho */}
              <label
                className={`flex items-start gap-3.5 p-4 rounded-xl border transition-all ${
                  isSelf
                    ? 'opacity-50 cursor-not-allowed bg-slate-50 border-slate-200 text-slate-400'
                    : Number(maVaiTro) === 3
                    ? 'bg-amber-50/80 border-amber-300 text-amber-900 cursor-pointer shadow-xs ring-1 ring-amber-300'
                    : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50/50 cursor-pointer'
                }`}
              >
                <input
                  type="radio"
                  name="MaVaiTro"
                  disabled={isSelf}
                  checked={Number(maVaiTro) === 3}
                  onChange={() => handleSelectRole(3)}
                  className="mt-1 text-amber-600 focus:ring-amber-500"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <Warehouse className="w-4 h-4 text-amber-600" />
                    <span className="text-sm font-bold text-slate-800">Nhân viên Kho</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    Truy cập cổng Kho vận: đóng gói, nhập kho, báo lệch kho và kiểm định hàng đổi trả.
                  </p>
                </div>
              </label>

              {/* Option 2: Khách hàng */}
              <label
                className={`flex items-start gap-3.5 p-4 rounded-xl border transition-all ${
                  isSelf
                    ? 'opacity-50 cursor-not-allowed bg-slate-50 border-slate-200 text-slate-400'
                    : Number(maVaiTro) === 2
                    ? 'bg-sky-50/80 border-sky-300 text-sky-900 cursor-pointer shadow-xs ring-1 ring-sky-300'
                    : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50/50 cursor-pointer'
                }`}
              >
                <input
                  type="radio"
                  name="MaVaiTro"
                  disabled={isSelf}
                  checked={Number(maVaiTro) === 2}
                  onChange={() => handleSelectRole(2)}
                  className="mt-1 text-sky-600 focus:ring-sky-500"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-sky-600" />
                    <span className="text-sm font-bold text-slate-800">Khách hàng (User)</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    Tài khoản khách hàng thông thường, mua hàng, lưu giỏ hàng và theo dõi đơn đã đặt.
                  </p>
                </div>
              </label>

              {/* Option 4: Nhà cung cấp */}
              <label
                className={`flex items-start gap-3.5 p-4 rounded-xl border transition-all ${
                  isSelf
                    ? 'opacity-50 cursor-not-allowed bg-slate-50 border-slate-200 text-slate-400'
                    : Number(maVaiTro) === 4
                    ? 'bg-emerald-50/80 border-emerald-300 text-emerald-900 cursor-pointer shadow-xs ring-1 ring-emerald-300'
                    : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50/50 cursor-pointer'
                }`}
              >
                <input
                  type="radio"
                  name="MaVaiTro"
                  disabled={isSelf}
                  checked={Number(maVaiTro) === 4}
                  onChange={() => handleSelectRole(4)}
                  className="mt-1 text-emerald-600 focus:ring-emerald-500"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-emerald-600" />
                    <span className="text-sm font-bold text-slate-800">Nhà cung cấp</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    Truy cập cổng Nhà cung cấp B2B: xác nhận đơn nhập, báo giá và gửi chứng từ giao kho.
                  </p>
                </div>
              </label>

              {/* Option 5: Nhân viên giao hàng (Shipper) */}
              <label
                className={`flex items-start gap-3.5 p-4 rounded-xl border transition-all ${
                  isSelf
                    ? 'opacity-50 cursor-not-allowed bg-slate-50 border-slate-200 text-slate-400'
                    : Number(maVaiTro) === 5
                    ? 'bg-orange-50/80 border-orange-300 text-orange-900 cursor-pointer shadow-xs ring-1 ring-orange-300'
                    : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50/50 cursor-pointer'
                }`}
              >
                <input
                  type="radio"
                  name="MaVaiTro"
                  disabled={isSelf}
                  checked={Number(maVaiTro) === 5}
                  onChange={() => handleSelectRole(5)}
                  className="mt-1 text-orange-600 focus:ring-orange-500"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <Truck className="w-4 h-4 text-orange-600" />
                    <span className="text-sm font-bold text-slate-800">Nhân viên giao hàng (Shipper)</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    Truy cập cổng Giao hàng: nhận đơn từ Kho, thu hộ COD và xác nhận giao hàng thành công.
                  </p>
                </div>
              </label>
            </div>

            {/* Dropdown bắt buộc chọn Công ty Nhà cung cấp khi vai trò là Nhà cung cấp (MaVaiTro === 4) */}
            {!isSelf && Number(maVaiTro) === 4 && (
              <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label
                    htmlFor="user-supplier-select"
                    className="text-xs font-bold text-emerald-900 uppercase tracking-wider flex items-center gap-2"
                  >
                    <Building2 className="w-4 h-4 text-emerald-600" />
                    Công ty Nhà cung cấp <span className="text-rose-500">*</span>
                  </label>
                  <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-md">
                    Bắt buộc với tài khoản NCC
                  </span>
                </div>

                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-emerald-600">
                    <Building2 className="w-4 h-4" />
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
                    className={`w-full pl-10 pr-4 py-2.5 bg-white border ${
                      errors.maNhaCungCap
                        ? 'border-rose-400 focus:ring-rose-500/20'
                        : 'border-emerald-300 focus:border-emerald-500 focus:ring-emerald-500/20'
                    } rounded-xl text-slate-800 text-sm font-medium focus:outline-none focus:ring-2 transition-all shadow-xs disabled:bg-slate-50`}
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
                  <p className="text-xs text-rose-600 font-medium flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    {errors.maNhaCungCap}
                  </p>
                ) : (
                  <p className="text-xs text-emerald-800/80">
                    Tài khoản này sẽ được gắn với đối tác được chọn để nhận thông báo và xử lý đơn đặt hàng (PO) trên cổng Nhà cung cấp.
                  </p>
                )}

                {!loadingSuppliers && suppliers.length === 0 && (
                  <p className="text-xs text-amber-700 font-medium flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                    Chưa có Nhà cung cấp nào trong hệ thống. Vui lòng tạo Nhà cung cấp trước khi gán vai trò này.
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
