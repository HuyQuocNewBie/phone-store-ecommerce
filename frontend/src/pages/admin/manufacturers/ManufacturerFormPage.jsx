import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  Check,
  RefreshCw,
  AlertCircle,
  Building2,
  Truck,
  Phone,
  Mail,
  MapPin,
  X
} from 'lucide-react';
import api from '../../../services/api';

const PHONE_REGEX = /^0\d{9}$/;
const EMAIL_REGEX = /^\S+@\S+\.\S+$/;

/**
 * ManufacturerFormPage
 * Trang riêng biệt Thêm mới / Chỉnh sửa Nhà sản xuất
 */
const ManufacturerFormPage = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const isEditMode = Boolean(id);

  // States
  const [loading, setLoading] = useState(isEditMode);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  // Form Fields
  const [tenNhaSanXuat, setTenNhaSanXuat] = useState('');
  const [diaChi, setDiaChi] = useState('');
  const [soDienThoai, setSoDienThoai] = useState('');
  const [email, setEmail] = useState('');
  const [supplierIds, setSupplierIds] = useState([]);

  // Available Suppliers (nhacungcap)
  const [suppliers, setSuppliers] = useState([]);
  const [loadingSuppliers, setLoadingSuppliers] = useState(true);

  // Validation Errors
  const [errors, setErrors] = useState({});

  // Fetch danh sách Nhà cung cấp để gán nhanh
  useEffect(() => {
    const fetchSuppliers = async () => {
      try {
        setLoadingSuppliers(true);
        const res = await api.get('/admin/suppliers');
        setSuppliers(Array.isArray(res.data?.data) ? res.data.data : []);
      } catch (err) {
        console.error('Lỗi khi tải danh sách nhà cung cấp:', err);
      } finally {
        setLoadingSuppliers(false);
      }
    };

    fetchSuppliers();
  }, []);

  // Fetch Manufacturer detail if editing
  useEffect(() => {
    const fetchDetail = async () => {
      if (!isEditMode) return;

      try {
        setLoading(true);
        setSubmitError(null);
        const res = await api.get(`/admin/manufacturers/${id}`);
        const m = res.data?.data;

        if (m) {
          setTenNhaSanXuat(m.TenNhaSanXuat || '');
          setDiaChi(m.DiaChi || '');
          setSoDienThoai(m.SoDienThoai || '');
          setEmail(m.Email || '');
          setSupplierIds(
            Array.isArray(m.supplierIds) ? m.supplierIds.map(Number) : []
          );
        } else {
          setSubmitError('Không tìm thấy thông tin nhà sản xuất.');
        }
      } catch (err) {
        console.error('Lỗi khi tải chi tiết nhà sản xuất:', err);
        setSubmitError(err.response?.data?.message || 'Không thể tải thông tin nhà sản xuất.');
      } finally {
        setLoading(false);
      }
    };

    fetchDetail();
  }, [id, isEditMode]);

  const toggleSupplier = (supId) => {
    const numId = Number(supId);
    setSupplierIds((prev) =>
      prev.includes(numId) ? prev.filter((item) => item !== numId) : [...prev, numId]
    );
  };

  const handleSelectActiveSuppliers = () => {
    setSupplierIds(
      suppliers
        .filter((s) => Number(s.TrangThai) === 1)
        .map((s) => Number(s.MaNhaCungCap))
    );
  };

  const handleClearSuppliers = () => {
    setSupplierIds([]);
  };

  // Validation
  const validateForm = () => {
    const newErrors = {};

    const trimmedTen = tenNhaSanXuat.trim();
    if (!trimmedTen) {
      newErrors.tenNhaSanXuat = 'Tên nhà sản xuất không được để trống';
    }

    const trimmedDiaChi = diaChi.trim();
    if (!trimmedDiaChi) {
      newErrors.diaChi = 'Địa chỉ nhà sản xuất không được để trống';
    }

    const trimmedPhone = soDienThoai.trim();
    if (!trimmedPhone) {
      newErrors.soDienThoai = 'Số điện thoại không được để trống';
    } else if (!PHONE_REGEX.test(trimmedPhone)) {
      newErrors.soDienThoai = 'Số điện thoại không hợp lệ (gồm 10 chữ số, bắt đầu bằng 0)';
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      newErrors.email = 'Email không được để trống';
    } else if (!EMAIL_REGEX.test(trimmedEmail)) {
      newErrors.email = 'Email không đúng định dạng hợp lệ (VD: contact@brand.com)';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Submit Handler
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) {
      toast.error('Vui lòng kiểm tra lại các trường thông tin', { id: 'mfg-form-err' });
      return;
    }

    const payload = {
      TenNhaSanXuat: tenNhaSanXuat.trim(),
      DiaChi: diaChi.trim(),
      SoDienThoai: soDienThoai.trim(),
      Email: email.trim(),
      supplierIds: supplierIds.map(Number),
    };

    try {
      setIsSubmitting(true);
      setSubmitError(null);

      if (isEditMode) {
        const res = await api.put(`/admin/manufacturers/${id}`, payload);
        toast.success(res.data?.message || 'Cập nhật nhà sản xuất thành công!', { id: `mfg-save-ok-${id}` });
      } else {
        const res = await api.post('/admin/manufacturers', payload);
        toast.success(res.data?.message || 'Thêm nhà sản xuất mới thành công!', { id: 'mfg-save-ok-new' });
      }

      navigate('/admin/manufacturers');
    } catch (err) {
      console.error('Lỗi khi lưu nhà sản xuất:', err);
      const msg = err.response?.data?.message || 'Có lỗi xảy ra khi lưu thông tin nhà sản xuất.';
      setSubmitError(msg);
      toast.error(msg, { id: 'mfg-save-err' });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto flex flex-col items-center justify-center py-24 text-ink-muted space-y-4">
        <RefreshCw className="w-8 h-8 animate-spin text-brand-600" aria-hidden="true" />
        <p className="text-sm font-medium">Đang tải thông tin nhà sản xuất...</p>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto w-full space-y-6">
      {/* ── Top Header Navigation ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-surface-card border border-line p-5 rounded-2xl">
        <div className="flex items-center gap-3.5 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/admin/manufacturers')}
            className="px-3 py-2 rounded-xl bg-surface-card hover:bg-surface-subtle text-ink-secondary hover:text-ink border border-line transition-colors flex items-center gap-2 text-xs font-semibold shrink-0 cursor-pointer"
            title="Quay lại danh sách"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Quay lại danh sách</span>
          </button>

          <div className="min-w-0">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-ink tracking-tight flex items-center gap-2">
              <Building2 className="w-5 h-5 text-brand-600 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {isEditMode ? `Chỉnh sửa nhà sản xuất #${id}` : 'Thêm nhà sản xuất mới'}
              </span>
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              {isEditMode
                ? 'Cập nhật tên thương hiệu, địa chỉ trụ sở và thông tin liên hệ'
                : 'Tạo hồ sơ nhà sản xuất/thương hiệu đối tác cung cấp sản phẩm'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/admin/manufacturers')}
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
                <span>{isEditMode ? 'Cập nhật' : 'Thêm nhà sản xuất'}</span>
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

      {/* ── Main Form ── */}
      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="bg-surface-card border border-line rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-line pb-3.5">
            <h2 className="font-display text-sm font-bold text-ink flex items-center gap-2">
              <Building2 className="w-4 h-4 text-brand-600" aria-hidden="true" />
              <span>Thông tin chi tiết nhà sản xuất</span>
            </h2>
            <span className="text-xs text-brand-700 bg-brand-50 px-2.5 py-0.5 rounded-full font-semibold">
              Bắt buộc
            </span>
          </div>

          <div className="space-y-4">
            {/* Tên nhà sản xuất */}
            <div>
              <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                Tên nhà sản xuất / Thương hiệu <span className="text-status-danger">*</span>
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-brand-600">
                  <Building2 className="w-4 h-4" aria-hidden="true" />
                </div>
                <input
                  type="text"
                  placeholder="Apple, Samsung, Xiaomi, Sony..."
                  value={tenNhaSanXuat}
                  onChange={(e) => {
                    setTenNhaSanXuat(e.target.value);
                    if (errors.tenNhaSanXuat) setErrors((prev) => ({ ...prev, tenNhaSanXuat: null }));
                  }}
                  className={`w-full pl-10 pr-3.5 py-2.5 bg-surface-card border ${
                    errors.tenNhaSanXuat
                      ? 'border-status-danger focus:ring-status-danger/20'
                      : 'border-line focus:border-brand-600 focus:ring-brand-600/15'
                  } rounded-xl text-ink text-sm font-semibold placeholder-ink-subtle focus:outline-none focus:ring-2 transition-colors`}
                />
              </div>
              {errors.tenNhaSanXuat && (
                <p className="mt-1.5 text-xs text-status-danger-text font-medium flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{errors.tenNhaSanXuat}</span>
                </p>
              )}
            </div>

            {/* Số điện thoại & Email */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Số điện thoại */}
              <div>
                <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                  Số điện thoại liên hệ <span className="text-status-danger">*</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-ink-subtle">
                    <Phone className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <input
                    type="text"
                    placeholder="0912345678"
                    value={soDienThoai}
                    onChange={(e) => {
                      setSoDienThoai(e.target.value);
                      if (errors.soDienThoai) setErrors((prev) => ({ ...prev, soDienThoai: null }));
                    }}
                    className={`w-full pl-10 pr-3.5 py-2.5 bg-surface-card border ${
                      errors.soDienThoai
                        ? 'border-status-danger focus:ring-status-danger/20'
                        : 'border-line focus:border-brand-600 focus:ring-brand-600/15'
                    } rounded-xl text-ink text-sm font-mono tabular-nums focus:outline-none focus:ring-2 transition-colors`}
                  />
                </div>
                {errors.soDienThoai ? (
                  <p className="mt-1.5 text-xs text-status-danger-text font-medium flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{errors.soDienThoai}</span>
                  </p>
                ) : (
                  <p className="text-xs text-ink-subtle mt-1">Đủ 10 chữ số, bắt đầu bằng 0</p>
                )}
              </div>

              {/* Email */}
              <div>
                <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                  Email liên hệ <span className="text-status-danger">*</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-ink-subtle">
                    <Mail className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <input
                    type="email"
                    placeholder="contact@apple.com"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (errors.email) setErrors((prev) => ({ ...prev, email: null }));
                    }}
                    className={`w-full pl-10 pr-3.5 py-2.5 bg-surface-card border ${
                      errors.email
                        ? 'border-status-danger focus:ring-status-danger/20'
                        : 'border-line focus:border-brand-600 focus:ring-brand-600/15'
                    } rounded-xl text-ink text-sm focus:outline-none focus:ring-2 transition-colors`}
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

            {/* Địa chỉ */}
            <div>
              <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                Địa chỉ trụ sở / Văn phòng <span className="text-status-danger">*</span>
              </label>
              <div className="relative">
                <div className="absolute top-3 left-0 pl-3.5 flex items-start pointer-events-none text-ink-subtle">
                  <MapPin className="w-4 h-4" aria-hidden="true" />
                </div>
                <textarea
                  rows={3}
                  placeholder="One Apple Park Way, Cupertino, CA 95014, USA"
                  value={diaChi}
                  onChange={(e) => {
                    setDiaChi(e.target.value);
                    if (errors.diaChi) setErrors((prev) => ({ ...prev, diaChi: null }));
                  }}
                  className={`w-full pl-10 pr-3.5 py-2.5 bg-surface-card border ${
                    errors.diaChi
                      ? 'border-status-danger focus:ring-status-danger/20'
                      : 'border-line focus:border-brand-600 focus:ring-brand-600/15'
                  } rounded-xl text-ink text-sm focus:outline-none focus:ring-2 transition-colors resize-none`}
                />
              </div>
              {errors.diaChi && (
                <p className="mt-1.5 text-xs text-status-danger-text font-medium flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{errors.diaChi}</span>
                </p>
              )}
            </div>
          </div>
        </div>

        {/* ── Nhà cung cấp phân phối hãng này ── */}
        <div className="bg-surface-card border border-line rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
            <div>
              <h2 className="font-display text-sm font-bold text-ink flex items-center gap-2">
                <Truck className="w-4 h-4 text-brand-600" aria-hidden="true" />
                <span>Nhà cung cấp phân phối hãng này</span>
              </h2>
              <p className="text-xs text-ink-muted mt-1">
                Chọn nhanh các Nhà cung cấp được phép phân phối thương hiệu này để tự động đồng bộ với bộ lọc tạo đơn đặt hàng nhập (PO).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-brand-700 bg-brand-50 px-2.5 py-1 rounded-lg tabular-nums">
                Đã chọn: {supplierIds.length} / {suppliers.length}
              </span>
              {suppliers.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={handleSelectActiveSuppliers}
                    className="text-xs font-semibold text-brand-700 hover:text-brand-800 px-2.5 py-1 rounded-lg bg-brand-50 hover:bg-brand-100 transition-colors cursor-pointer"
                  >
                    Chọn tất cả đang hợp tác
                  </button>
                  {supplierIds.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearSuppliers}
                      className="text-xs font-semibold text-ink-secondary hover:text-ink px-2.5 py-1 rounded-lg bg-surface-subtle hover:bg-surface-hover transition-colors cursor-pointer"
                    >
                      Bỏ chọn
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          {loadingSuppliers ? (
            <div className="flex items-center gap-2 py-4 text-xs text-ink-muted">
              <RefreshCw className="w-4 h-4 animate-spin text-brand-600" aria-hidden="true" />
              <span>Đang tải danh sách nhà cung cấp...</span>
            </div>
          ) : suppliers.length === 0 ? (
            <p className="text-xs text-ink-subtle italic py-2">
              Chưa có nhà cung cấp nào trong hệ thống. Bạn có thể thêm tại mục Quản lý Nhà cung cấp.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {suppliers.map((sup) => {
                const supId = Number(sup.MaNhaCungCap);
                const checked = supplierIds.includes(supId);
                const isActive = Number(sup.TrangThai) === 1;

                return (
                  <label
                    key={supId}
                    className={`flex items-start gap-3 p-3.5 rounded-xl border transition-colors cursor-pointer select-none ${
                      checked
                        ? 'bg-brand-50 border-brand-600'
                        : 'bg-surface-card border-line hover:border-line-strong'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSupplier(supId)}
                      className="sr-only"
                    />
                    <div
                      className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                        checked
                          ? 'bg-brand-700 border-brand-700 text-white'
                          : 'bg-surface-card border-line-strong'
                      }`}
                    >
                      {checked && <Check className="w-3.5 h-3.5 stroke-[3]" aria-hidden="true" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-ink truncate">
                          {sup.TenNhaCungCap}
                        </p>
                        <span
                          className={`shrink-0 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            isActive
                              ? 'bg-status-success-bg text-status-success-text'
                              : 'bg-surface-subtle text-ink-muted'
                          }`}
                        >
                          {isActive ? 'Đang hợp tác' : 'Ngừng hợp tác'}
                        </span>
                      </div>
                      <p className="text-xs text-ink-muted mt-0.5 truncate tabular-nums">
                        {sup.SoDienThoai} {sup.Email ? `• ${sup.Email}` : ''}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      </form>
    </div>
  );
};

export default ManufacturerFormPage;
