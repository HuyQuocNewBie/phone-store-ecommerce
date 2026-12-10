import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  Sparkles,
  Package,
  Layers,
  Cpu,
  Plus,
  Trash2,
  Upload,
  Link2,
  Image as ImageIcon,
  X,
  Send,
  Loader2,
  AlertCircle,
  ShieldCheck,
} from 'lucide-react';
import api from '../../services/api';
import { formatVND } from '../../utils/formatters';

const STORAGE_QUICK_OPTIONS = ['64GB', '128GB', '256GB', '512GB', '1TB'];

const formatImageUrl = (url) => {
  if (!url) return '';
  const trimmed = String(url).trim();
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:')
  ) {
    return trimmed;
  }
  const cleanPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  const base =
    import.meta.env.VITE_BACKEND_URL ||
    (import.meta.env.VITE_API_BASE_URL
      ? import.meta.env.VITE_API_BASE_URL.replace(/\/api\/v1\/?$/, '')
      : 'http://localhost:5000');
  return `${base}${cleanPath}`;
};

const createEmptyVariantRow = () => ({
  localId: `prop_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
  MauSac: '',
  imageMode: 'file', // 'file' | 'url'
  imageFile: null,
  imagePreview: '',
  AnhSanPham: '',
});

const SupplierProposalCreatePage = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const initialBrands = Array.isArray(location.state?.brands)
    ? location.state.brands
    : [];
  const initialSupplier = location.state?.supplierInfo || null;

  const [supplierInfo, setSupplierInfo] = useState(initialSupplier);
  const [brands, setBrands] = useState(initialBrands);
  const [loadingBrands, setLoadingBrands] = useState(initialBrands.length === 0);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const [form, setForm] = useState({
    TenSanPham: '',
    NhomSanPham: '',
    MaNhaSanXuat: initialBrands[0]?.MaNhaSanXuat
      ? String(initialBrands[0].MaNhaSanXuat)
      : '',
    DungLuong: '',
    GiaBaoGiaSi: '',
    ThongSoTomTat: '',
    GhiChuNCC: '',
  });

  const [variantRows, setVariantRows] = useState(() => [createEmptyVariantRow()]);

  const loadAuthorizedBrands = useCallback(async () => {
    setLoadingBrands((prev) => (brands.length === 0 ? true : prev));
    try {
      const res = await api.get('/supplier/proposals');
      const fetchedBrands = Array.isArray(res.data?.brands)
        ? res.data.brands
        : [];
      setBrands(fetchedBrands);
      if (res.data?.supplier) setSupplierInfo(res.data.supplier);
      setForm((prev) => {
        if (prev.MaNhaSanXuat || fetchedBrands.length === 0) return prev;
        return {
          ...prev,
          MaNhaSanXuat: String(fetchedBrands[0].MaNhaSanXuat),
        };
      });
    } catch (err) {
      toast.error(
        err.response?.data?.message ||
          'Không thể tải danh sách hãng phân phối của Nhà cung cấp'
      );
    } finally {
      setLoadingBrands(false);
    }
  }, [brands.length]);

  useEffect(() => {
    loadAuthorizedBrands();
  }, [loadAuthorizedBrands]);

  const revokeVariantPreviews = (rows) => {
    rows.forEach((r) => {
      if (r.imagePreview && r.imagePreview.startsWith('blob:')) {
        URL.revokeObjectURL(r.imagePreview);
      }
    });
  };

  useEffect(() => {
    return () => {
      revokeVariantPreviews(variantRows);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGoBack = () => {
    if (submitting) return;
    navigate('/supplier/catalog?tab=proposals');
  };

  const handleFieldChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (formError) setFormError('');
  };

  const handleAddVariantRow = () => {
    setVariantRows((prev) => [...prev, createEmptyVariantRow()]);
  };

  const handleRemoveVariantRow = (localId) => {
    setVariantRows((prev) => {
      if (prev.length <= 1) return prev;
      const target = prev.find((r) => r.localId === localId);
      if (target?.imagePreview?.startsWith('blob:')) {
        URL.revokeObjectURL(target.imagePreview);
      }
      return prev.filter((r) => r.localId !== localId);
    });
  };

  const handleVariantChange = (localId, field, value) => {
    setVariantRows((prev) =>
      prev.map((row) =>
        row.localId === localId ? { ...row, [field]: value } : row
      )
    );
    if (formError) setFormError('');
  };

  const handleVariantImageModeSwitch = (localId, mode) => {
    setVariantRows((prev) =>
      prev.map((row) => {
        if (row.localId !== localId) return row;
        if (mode === 'url') {
          if (row.imagePreview?.startsWith('blob:')) {
            URL.revokeObjectURL(row.imagePreview);
          }
          return {
            ...row,
            imageMode: 'url',
            imageFile: null,
            imagePreview: row.AnhSanPham || '',
          };
        }
        return {
          ...row,
          imageMode: 'file',
          AnhSanPham: '',
          imagePreview: row.imageFile ? URL.createObjectURL(row.imageFile) : '',
        };
      })
    );
  };

  const handleVariantFileSelect = (localId, e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowedTypes = [
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/webp',
      'image/gif',
    ];
    if (!allowedTypes.includes(file.type)) {
      toast.error('Chỉ hỗ trợ ảnh JPG, PNG, WEBP hoặc GIF');
      e.target.value = '';
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast.error('Kích thước ảnh vượt quá giới hạn tối đa 10MB');
      e.target.value = '';
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    setVariantRows((prev) =>
      prev.map((row) => {
        if (row.localId !== localId) return row;
        if (row.imagePreview?.startsWith('blob:')) {
          URL.revokeObjectURL(row.imagePreview);
        }
        return {
          ...row,
          imageMode: 'file',
          imageFile: file,
          imagePreview: previewUrl,
          AnhSanPham: '',
        };
      })
    );
  };

  const handleVariantUrlInput = (localId, url) => {
    setVariantRows((prev) =>
      prev.map((row) =>
        row.localId === localId
          ? {
              ...row,
              imageMode: 'url',
              imageFile: null,
              AnhSanPham: url,
              imagePreview: url.trim(),
            }
          : row
      )
    );
  };

  const handleClearVariantImage = (localId) => {
    setVariantRows((prev) =>
      prev.map((row) => {
        if (row.localId !== localId) return row;
        if (row.imagePreview?.startsWith('blob:')) {
          URL.revokeObjectURL(row.imagePreview);
        }
        return {
          ...row,
          imageFile: null,
          AnhSanPham: '',
          imagePreview: '',
        };
      })
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    const tenSanPham = form.TenSanPham.trim();
    const nhomSanPham = form.NhomSanPham.trim();
    const maNhaSanXuat = Number(form.MaNhaSanXuat);
    const sharedDungLuong = form.DungLuong.trim();
    const rawSharedPrice = String(form.GiaBaoGiaSi ?? '').trim();
    const parsedSharedPrice = Number(rawSharedPrice);
    const thongSoTomTat = form.ThongSoTomTat.trim();
    const ghiChuNCC = form.GhiChuNCC.trim();

    if (!tenSanPham) {
      setFormError('Vui lòng nhập Tên sản phẩm mới chào bán.');
      return;
    }
    if (!Number.isInteger(maNhaSanXuat) || maNhaSanXuat <= 0) {
      setFormError('Vui lòng chọn Hãng phân phối.');
      return;
    }
    if (!sharedDungLuong) {
      setFormError(
        'Vui lòng nhập Dung lượng của phiên bản (VD: 128GB, 256GB, 512GB).'
      );
      return;
    }
    if (
      !rawSharedPrice ||
      !Number.isFinite(parsedSharedPrice) ||
      parsedSharedPrice <= 0 ||
      parsedSharedPrice > 9999999999999
    ) {
      setFormError('Vui lòng nhập Đơn giá sỉ chào bán (VNĐ) hợp lệ lớn hơn 0.');
      return;
    }

    const normalizedSharedPrice = Math.round(parsedSharedPrice * 100) / 100;
    const preparedVariants = [];
    const seenColors = new Set();

    for (let idx = 0; idx < variantRows.length; idx += 1) {
      const row = variantRows[idx];
      const rowNum = idx + 1;
      const mauSac = String(row.MauSac || '').trim();

      if (!mauSac) {
        setFormError(`Dòng #${rowNum}: Vui lòng nhập Tên màu.`);
        return;
      }

      const colorKey = mauSac.toLowerCase();
      if (seenColors.has(colorKey)) {
        setFormError(
          `Dòng #${rowNum}: Màu sắc "${mauSac}" bị trùng lặp với dòng khác.`
        );
        return;
      }
      seenColors.add(colorKey);

      const imageUrl = row.imageFile ? '' : String(row.AnhSanPham || '').trim();
      if (imageUrl && imageUrl.length > 500) {
        setFormError(
          `Dòng #${rowNum} (${mauSac}): Link ảnh không được vượt quá 500 ký tự.`
        );
        return;
      }

      preparedVariants.push({
        MauSac: mauSac,
        AnhSanPham: imageUrl || null,
        imageFile: row.imageFile || null,
      });
    }

    if (preparedVariants.length === 0) {
      setFormError('Vui lòng thêm ít nhất 1 dòng màu sắc cho phiên bản.');
      return;
    }

    setSubmitting(true);
    try {
      const hasFiles = preparedVariants.some((v) => Boolean(v.imageFile));
      let res;

      if (hasFiles) {
        const formData = new FormData();
        formData.append('MaNhaSanXuat', String(maNhaSanXuat));
        formData.append('TenSanPham', tenSanPham);
        if (nhomSanPham) formData.append('NhomSanPham', nhomSanPham);
        formData.append('DungLuong', sharedDungLuong);
        formData.append('GiaBaoGiaSi', String(normalizedSharedPrice));
        if (thongSoTomTat) formData.append('ThongSoTomTat', thongSoTomTat);
        if (ghiChuNCC) formData.append('GhiChuNCC', ghiChuNCC);

        const cleanVariantsJson = preparedVariants.map(
          ({ imageFile: _ignored, ...rest }) => rest
        );
        formData.append('variants', JSON.stringify(cleanVariantsJson));

        preparedVariants.forEach((v, idx) => {
          if (v.imageFile) {
            formData.append(`variantImage_${idx}`, v.imageFile);
          }
        });

        res = await api.post('/supplier/proposals', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
          timeout: 30000,
        });
      } else {
        res = await api.post('/supplier/proposals', {
          MaNhaSanXuat: maNhaSanXuat,
          TenSanPham: tenSanPham,
          NhomSanPham: nhomSanPham || null,
          DungLuong: sharedDungLuong,
          GiaBaoGiaSi: normalizedSharedPrice,
          ThongSoTomTat: thongSoTomTat || null,
          GhiChuNCC: ghiChuNCC || null,
          variants: preparedVariants.map(({ imageFile: _ignored, ...rest }) => rest),
        });
      }

      toast.success(
        res.data?.message ||
          `Đã gửi ${preparedVariants.length} đề xuất sản phẩm mới chờ SmartZone duyệt!`
      );

      navigate('/supplier/catalog?tab=proposals');
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        'Không thể gửi đề xuất sản phẩm mới. Vui lòng thử lại.';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const numericSharedPrice = Number(form.GiaBaoGiaSi);
  const hasValidSharedPrice =
    String(form.GiaBaoGiaSi ?? '').trim() !== '' &&
    Number.isFinite(numericSharedPrice) &&
    numericSharedPrice > 0;

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-5">
      {/* ── Thanh điều hướng quay lại & Hãng phân phối ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleGoBack}
          disabled={submitting}
          className="inline-flex items-center gap-2 self-start px-3.5 min-h-[40px] rounded-xl bg-surface-card border border-line hover:border-brand-300 hover:text-brand-700 text-ink-secondary text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Quay lại danh sách chào bán
        </button>

        {brands.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-ink-muted">
              <ShieldCheck className="w-3.5 h-3.5 text-brand-700" aria-hidden="true" />
              Hãng phân phối:
            </span>
            {brands.map((brand) => (
              <span
                key={brand.MaNhaSanXuat}
                className="px-2.5 py-0.5 rounded-full bg-brand-50 border border-brand-200 text-xs font-semibold text-brand-700"
              >
                {brand.TenNhaSanXuat}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* ── Header Tiêu đề (Flat B2B Surface, no gradient) ── */}
      <div className="bg-surface-card border border-line rounded-2xl p-5 flex items-start gap-3.5">
        <div className="w-11 h-11 rounded-xl bg-brand-50 border border-brand-200 text-brand-700 flex items-center justify-center shrink-0">
          <Sparkles className="w-5 h-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h2 className="font-display text-lg sm:text-xl font-bold text-ink tracking-tight">
            Chào bán sản phẩm / phiên bản mới cho SmartZone
          </h2>
          <p className="text-xs sm:text-sm text-ink-muted mt-1 leading-relaxed">
            {supplierInfo?.TenNhaCungCap
              ? `Đơn vị gửi đề xuất: ${supplierInfo.TenNhaCungCap}. `
              : ''}
            Khai báo thông tin phiên bản sản phẩm, đơn giá sỉ chào bán chung và
            các màu sắc kèm hình ảnh để Quản trị viên SmartZone kiểm duyệt.
          </p>
        </div>
      </div>

      {/* ── Nội dung Form ── */}
      {loadingBrands ? (
        <div className="bg-surface-card rounded-2xl border border-line py-16 flex flex-col items-center justify-center gap-3 text-ink-muted">
          <Loader2 className="w-7 h-7 animate-spin text-brand-700" aria-hidden="true" />
          <p className="text-sm font-medium">
            Đang tải thông tin hãng phân phối...
          </p>
        </div>
      ) : brands.length === 0 ? (
        <div className="bg-surface-card rounded-2xl border border-line py-16 px-4 text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-xl bg-status-warning-bg text-status-warning flex items-center justify-center">
            <AlertCircle className="w-6 h-6" aria-hidden="true" />
          </div>
          <h3 className="font-display text-base font-bold text-ink">
            Chưa có hãng phân phối được gán
          </h3>
          <p className="text-sm text-ink-muted max-w-lg mx-auto">
            Tài khoản Nhà cung cấp của bạn hiện chưa được gán thương hiệu phân
            phối trên hệ thống SmartZone. Vui lòng liên hệ Quản trị viên để được
            cấp quyền trước khi chào bán sản phẩm mới.
          </p>
          <button
            type="button"
            onClick={handleGoBack}
            className="inline-flex items-center gap-2 px-4 min-h-[40px] rounded-xl bg-ink hover:bg-ink-secondary text-white text-sm font-bold cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Quay lại
          </button>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="bg-surface-card rounded-2xl border border-line p-5 sm:p-6 space-y-7"
        >
          {formError && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-status-danger-bg border border-status-danger-border text-status-danger-text text-xs sm:text-sm font-medium">
              <AlertCircle className="w-4 h-4 text-status-danger shrink-0 mt-0.5" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}

          {/* Thông tin chung của phiên bản */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 pb-2.5 border-b border-line-subtle">
              <Package className="w-4 h-4 text-brand-700" aria-hidden="true" />
              <h3 className="font-display text-sm font-bold text-ink">
                Thông tin chung của phiên bản
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Tên sản phẩm */}
              <div>
                <label className="block text-xs font-bold text-ink-secondary mb-1.5">
                  Tên sản phẩm <span className="text-status-danger">*</span>
                </label>
                <input
                  type="text"
                  maxLength={255}
                  required
                  value={form.TenSanPham}
                  onChange={(e) =>
                    handleFieldChange('TenSanPham', e.target.value)
                  }
                  placeholder="Nhập tên sản phẩm"
                  className="w-full px-3.5 py-2.5 text-sm bg-surface-card border border-line rounded-xl text-ink placeholder-ink-subtle focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 transition-colors"
                />
              </div>

              {/* Nhóm dòng máy */}
              <div>
                <label className="block text-xs font-bold text-ink-secondary mb-1.5">
                  Nhóm dòng máy
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={form.NhomSanPham}
                  onChange={(e) =>
                    handleFieldChange('NhomSanPham', e.target.value)
                  }
                  placeholder="Nhập nhóm dòng máy để gom các phiên bản dung lượng"
                  className="w-full px-3.5 py-2.5 text-sm bg-surface-card border border-line rounded-xl text-ink placeholder-ink-subtle focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 transition-colors"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {/* Hãng phân phối (chỉ hiện các hãng của NCC) */}
              <div>
                <label className="block text-xs font-bold text-ink-secondary mb-1.5">
                  Hãng phân phối <span className="text-status-danger">*</span>
                </label>
                <select
                  required
                  value={form.MaNhaSanXuat}
                  onChange={(e) =>
                    handleFieldChange('MaNhaSanXuat', e.target.value)
                  }
                  className="w-full px-3.5 py-2.5 text-sm font-semibold bg-surface-card border border-line rounded-xl text-ink focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 transition-colors cursor-pointer"
                >
                  <option value="">-- Chọn hãng được phép phân phối --</option>
                  {brands.map((brand) => (
                    <option
                      key={brand.MaNhaSanXuat}
                      value={String(brand.MaNhaSanXuat)}
                    >
                      {brand.TenNhaSanXuat}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-ink-subtle mt-1">
                  Chỉ hiển thị các thương hiệu đơn vị của bạn được cấp quyền
                  phân phối.
                </p>
              </div>

              {/* Dung lượng */}
              <div>
                <label className="block text-xs font-bold text-ink-secondary mb-1.5">
                  Dung lượng <span className="text-status-danger">*</span>
                </label>
                <input
                  type="text"
                  maxLength={50}
                  required
                  value={form.DungLuong}
                  onChange={(e) =>
                    handleFieldChange('DungLuong', e.target.value)
                  }
                  placeholder="Nhập dung lượng lưu trữ"
                  className="w-full px-3.5 py-2.5 text-sm bg-surface-card border border-line rounded-xl text-ink placeholder-ink-subtle focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 transition-colors"
                />
                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                  {STORAGE_QUICK_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => handleFieldChange('DungLuong', opt)}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer ${
                        form.DungLuong === opt
                          ? 'bg-brand-700 text-white border-brand-700'
                          : 'bg-surface-subtle text-ink-secondary border-line hover:bg-brand-50 hover:text-brand-700 hover:border-brand-200'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              {/* Đơn giá sỉ chào bán (VNĐ) dùng chung cho tất cả màu */}
              <div>
                <label className="block text-xs font-bold text-ink-secondary mb-1.5">
                  Đơn giá sỉ chào bán (VNĐ){' '}
                  <span className="text-status-danger">*</span>
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="1"
                    step="any"
                    required
                    value={form.GiaBaoGiaSi}
                    onChange={(e) =>
                      handleFieldChange('GiaBaoGiaSi', e.target.value)
                    }
                    placeholder="Nhập đơn giá sỉ (VNĐ)"
                    className="w-full pr-8 pl-3.5 py-2.5 text-right text-sm font-bold tabular-nums bg-surface-card border border-line rounded-xl text-ink placeholder-ink-subtle focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 transition-colors"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-ink-subtle pointer-events-none">
                    ₫
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 mt-1 min-h-[16px]">
                  <span className="text-[11px] text-ink-subtle">
                    Áp dụng chung cho {variantRows.length} màu bên dưới
                  </span>
                  {hasValidSharedPrice && (
                    <span className="text-[11px] font-bold text-status-success-text shrink-0 tabular-nums">
                      {formatVND(numericSharedPrice)}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Danh sách phiên bản màu sắc & ảnh (Flat divided list, no nested cards) */}
          <div className="space-y-3.5 pt-2 border-t border-line-subtle">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Layers className="w-4 h-4 text-brand-700" aria-hidden="true" />
                <h3 className="font-display text-sm font-bold text-ink">
                  Phiên bản màu sắc &amp; hình ảnh ({variantRows.length})
                </h3>
                {hasValidSharedPrice && (
                  <span className="px-2.5 py-0.5 rounded-full bg-status-success-bg border border-status-success-border text-[11px] font-bold text-status-success-text tabular-nums">
                    Giá sỉ chung: {formatVND(numericSharedPrice)}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={handleAddVariantRow}
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-50 hover:bg-brand-100 text-brand-700 border border-brand-200 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Thêm dòng màu sắc
              </button>
            </div>

            <div className="border border-line rounded-xl divide-y divide-line-subtle overflow-hidden">
              {variantRows.map((row, idx) => (
                <div
                  key={row.localId}
                  className="p-4 bg-surface-subtle/35 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-xs font-bold text-ink">
                      <span className="w-5 h-5 rounded-full bg-brand-700 text-white text-[11px] flex items-center justify-center tabular-nums">
                        {idx + 1}
                      </span>
                      Màu sắc #{idx + 1}
                    </span>

                    {variantRows.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveVariantRow(row.localId)}
                        disabled={submitting}
                        title="Xóa dòng màu sắc này"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface-card border border-status-danger-border text-status-danger-text hover:bg-status-danger-bg text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Xóa
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                    {/* Tên màu */}
                    <div className="md:col-span-4">
                      <label className="block text-[11px] font-bold text-ink-secondary mb-1.5">
                        Tên màu <span className="text-status-danger">*</span>
                      </label>
                      <input
                        type="text"
                        maxLength={100}
                        required
                        value={row.MauSac}
                        onChange={(e) =>
                          handleVariantChange(
                            row.localId,
                            'MauSac',
                            e.target.value
                          )
                        }
                        placeholder="Nhập tên màu sắc"
                        className="w-full px-3 py-2 text-sm bg-surface-card border border-line rounded-xl text-ink placeholder-ink-subtle focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
                      />
                    </div>

                    {/* Ảnh màu sắc (Upload / Dán link ảnh) */}
                    <div className="md:col-span-8">
                      <span className="block text-[11px] font-bold text-ink-secondary mb-1.5">
                        Ảnh màu sắc
                      </span>
                      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                        {/* Preview */}
                        <div className="w-16 h-16 rounded-xl border border-line bg-surface-card overflow-hidden shrink-0 flex items-center justify-center relative">
                          {row.imagePreview ? (
                            <>
                              <img
                                src={formatImageUrl(row.imagePreview)}
                                alt={row.MauSac || `Ảnh màu #${idx + 1}`}
                                className="w-full h-full object-contain p-1"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  handleClearVariantImage(row.localId)
                                }
                                title="Xóa ảnh"
                                aria-label="Xóa ảnh màu sắc"
                                className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-ink/80 hover:bg-status-danger text-white flex items-center justify-center cursor-pointer"
                              >
                                <X className="w-3 h-3" aria-hidden="true" />
                              </button>
                            </>
                          ) : (
                            <ImageIcon className="w-6 h-6 text-ink-subtle" aria-hidden="true" />
                          )}
                        </div>

                        <div className="flex-1 min-w-0 space-y-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                handleVariantImageModeSwitch(
                                  row.localId,
                                  'file'
                                )
                              }
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                                row.imageMode === 'file'
                                  ? 'bg-brand-700 text-white'
                                  : 'bg-surface-card text-ink-secondary border border-line hover:bg-surface-subtle'
                              }`}
                            >
                              <Upload className="w-3 h-3" aria-hidden="true" />
                              Tải ảnh lên
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleVariantImageModeSwitch(row.localId, 'url')
                              }
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                                row.imageMode === 'url'
                                  ? 'bg-brand-700 text-white'
                                  : 'bg-surface-card text-ink-secondary border border-line hover:bg-surface-subtle'
                              }`}
                            >
                              <Link2 className="w-3 h-3" aria-hidden="true" />
                              Dán link ảnh
                            </button>
                          </div>

                          {row.imageMode === 'file' ? (
                            <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-dashed border-line-strong bg-surface-card hover:border-brand-500 hover:bg-brand-50/30 transition-colors cursor-pointer">
                              <span className="text-xs text-ink-muted truncate">
                                {row.imageFile
                                  ? `Đã chọn: ${row.imageFile.name}`
                                  : 'Chọn ảnh từ máy tính (JPG, PNG, WEBP, tối đa 10MB)'}
                              </span>
                              <span className="px-2.5 py-1 rounded-lg bg-surface-subtle text-ink-secondary text-[11px] font-bold shrink-0">
                                Chọn tệp
                              </span>
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp,image/gif"
                                onChange={(e) =>
                                  handleVariantFileSelect(row.localId, e)
                                }
                                className="hidden"
                              />
                            </label>
                          ) : (
                            <input
                              type="url"
                              maxLength={500}
                              value={row.AnhSanPham}
                              onChange={(e) =>
                                handleVariantUrlInput(
                                  row.localId,
                                  e.target.value
                                )
                              }
                              placeholder="Dán đường dẫn ảnh (https://...)"
                              className="w-full px-3 py-2 text-xs bg-surface-card border border-line rounded-xl text-ink placeholder-ink-subtle focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15"
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Thông số kỹ thuật tóm tắt & Ghi chú NCC */}
          <div className="space-y-4 pt-2 border-t border-line-subtle">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-brand-700" aria-hidden="true" />
              <h3 className="font-display text-sm font-bold text-ink">
                Thông số kỹ thuật tóm tắt &amp; Ghi chú chào hàng
              </h3>
            </div>

            <div>
              <label className="block text-xs font-bold text-ink-secondary mb-1.5">
                Thông số kỹ thuật tóm tắt
              </label>
              <textarea
                rows={3}
                maxLength={5000}
                value={form.ThongSoTomTat}
                onChange={(e) =>
                  handleFieldChange('ThongSoTomTat', e.target.value)
                }
                placeholder="Nhập thông số kỹ thuật tóm tắt (màn hình, chip, RAM, camera, pin...)"
                className="w-full px-3.5 py-2.5 text-sm bg-surface-card border border-line rounded-xl text-ink placeholder-ink-subtle focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 transition-colors resize-y"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-ink-secondary mb-1.5">
                Ghi chú của Nhà cung cấp
              </label>
              <input
                type="text"
                maxLength={255}
                value={form.GhiChuNCC}
                onChange={(e) => handleFieldChange('GhiChuNCC', e.target.value)}
                placeholder="Nhập ghi chú về xuất xứ, bảo hành, điều kiện giao hàng..."
                className="w-full px-3.5 py-2.5 text-sm bg-surface-card border border-line rounded-xl text-ink placeholder-ink-subtle focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 transition-colors"
              />
              <p className="text-[11px] text-ink-subtle mt-1 text-right tabular-nums">
                {form.GhiChuNCC.length}/255
              </p>
            </div>
          </div>

          {/* Action Footer */}
          <div className="pt-4 border-t border-line flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-ink-muted">
              Sẽ gửi{' '}
              <strong className="text-ink tabular-nums">{variantRows.length}</strong>{' '}
              phiên bản màu sắc
              {hasValidSharedPrice ? (
                <>
                  {' '}
                  với đơn giá sỉ chung{' '}
                  <strong className="text-status-success-text tabular-nums">
                    {formatVND(numericSharedPrice)}
                  </strong>
                </>
              ) : null}{' '}
              tới Admin SmartZone để xét duyệt.
            </p>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleGoBack}
                disabled={submitting}
                className="px-4 min-h-[42px] rounded-xl border border-line bg-surface-card hover:bg-surface-subtle text-ink-secondary text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                Hủy bỏ
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-5 min-h-[42px] rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-sm font-bold transition-colors cursor-pointer disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    Đang gửi đề xuất...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" aria-hidden="true" />
                    Gửi đề xuất chào bán ({variantRows.length})
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
};

export default SupplierProposalCreatePage;
