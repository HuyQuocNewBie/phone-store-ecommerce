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
  Copy,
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

const createEmptyVariantRow = (defaultStorage = '', defaultPrice = '') => ({
  localId: `prop_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
  MauSac: '',
  DungLuong: defaultStorage,
  GiaBaoGiaSi: defaultPrice,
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
    const lastRow = variantRows[variantRows.length - 1];
    const defaultPrice = lastRow?.GiaBaoGiaSi || '';
    const defaultStorage = lastRow?.DungLuong || form.DungLuong || '';
    setVariantRows((prev) => [
      ...prev,
      createEmptyVariantRow(defaultStorage, defaultPrice),
    ]);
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

  const handleApplyPriceToAllRows = (priceVal) => {
    if (!String(priceVal || '').trim()) return;
    setVariantRows((prev) =>
      prev.map((row) => ({ ...row, GiaBaoGiaSi: priceVal }))
    );
    toast.success('Đã áp dụng mức giá sỉ này cho tất cả dòng màu sắc');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    const tenSanPham = form.TenSanPham.trim();
    const nhomSanPham = form.NhomSanPham.trim();
    const maNhaSanXuat = Number(form.MaNhaSanXuat);
    const sharedDungLuong = form.DungLuong.trim();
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

    const preparedVariants = [];
    const seenPairs = new Set();

    for (let idx = 0; idx < variantRows.length; idx += 1) {
      const row = variantRows[idx];
      const rowNum = idx + 1;
      const mauSac = String(row.MauSac || '').trim();
      const dungLuong = String(row.DungLuong || '').trim() || sharedDungLuong;
      const rawPrice = String(row.GiaBaoGiaSi ?? '').trim();
      const parsedPrice = Number(rawPrice);

      if (!dungLuong) {
        setFormError(
          `Dòng #${rowNum}: Vui lòng nhập Dung lượng (ở mục thông tin chung hoặc trực tiếp trên dòng phiên bản).`
        );
        return;
      }

      if (!mauSac) {
        setFormError(`Dòng #${rowNum}: Vui lòng nhập tên Màu sắc.`);
        return;
      }

      const pairKey = `${dungLuong.toLowerCase()}::${mauSac.toLowerCase()}`;
      if (seenPairs.has(pairKey)) {
        setFormError(
          `Dòng #${rowNum}: Phiên bản "${dungLuong} - ${mauSac}" bị trùng lặp với dòng khác.`
        );
        return;
      }
      seenPairs.add(pairKey);

      if (!rawPrice || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
        setFormError(
          `Dòng #${rowNum} (${mauSac}): Vui lòng nhập Giá sỉ chào bán lớn hơn 0 ₫.`
        );
        return;
      }

      const imageUrl = row.imageFile ? '' : String(row.AnhSanPham || '').trim();
      if (imageUrl && imageUrl.length > 500) {
        setFormError(
          `Dòng #${rowNum} (${mauSac}): Link ảnh không được vượt quá 500 ký tự.`
        );
        return;
      }

      preparedVariants.push({
        MauSac: mauSac,
        DungLuong: dungLuong,
        GiaBaoGiaSi: parsedPrice,
        AnhSanPham: imageUrl || null,
        imageFile: row.imageFile || null,
      });
    }

    if (preparedVariants.length === 0) {
      setFormError('Vui lòng thêm ít nhất 1 dòng màu sắc / phiên bản.');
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
        if (sharedDungLuong) formData.append('DungLuong', sharedDungLuong);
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
          DungLuong: sharedDungLuong || preparedVariants[0].DungLuong,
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

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-6">
      {/* ── Thanh điều hướng quay lại & tiêu đề trang ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleGoBack}
          disabled={submitting}
          className="inline-flex items-center gap-2 self-start px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:border-emerald-300 hover:text-emerald-700 text-slate-700 text-sm font-semibold shadow-2xs transition-all cursor-pointer disabled:opacity-50"
        >
          <ArrowLeft className="w-4 h-4" />
          Quay lại danh sách chào bán
        </button>

        {brands.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              Hãng phân phối:
            </span>
            {brands.map((brand) => (
              <span
                key={brand.MaNhaSanXuat}
                className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-700"
              >
                {brand.TenNhaSanXuat}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* ── Banner tiêu đề ── */}
      <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 rounded-2xl p-5 sm:p-6 text-white shadow-lg shadow-emerald-600/15">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-white/15 backdrop-blur-xs flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-extrabold tracking-tight">
              Chào bán sản phẩm / phiên bản mới cho SmartZone
            </h2>
            <p className="text-xs sm:text-sm text-emerald-50/95 mt-1 leading-relaxed">
              {supplierInfo?.TenNhaCungCap
                ? `Đơn vị gửi đề xuất: ${supplierInfo.TenNhaCungCap}. `
                : ''}
              Khai báo thông tin dòng máy, cấu hình, nhiều phiên bản màu sắc kèm
              hình ảnh và giá sỉ chào bán để Quản trị viên SmartZone kiểm duyệt.
            </p>
          </div>
        </div>
      </div>

      {/* ── Nội dung Form ── */}
      {loadingBrands ? (
        <div className="bg-white rounded-2xl border border-slate-200 py-16 flex flex-col items-center justify-center gap-3 text-slate-500">
          <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
          <p className="text-sm font-medium">
            Đang tải thông tin hãng phân phối...
          </p>
        </div>
      ) : brands.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 py-16 px-4 text-center space-y-3">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <AlertCircle className="w-7 h-7" />
          </div>
          <h3 className="text-base font-bold text-slate-800">
            Chưa có hãng phân phối được gán
          </h3>
          <p className="text-sm text-slate-500 max-w-lg mx-auto">
            Tài khoản Nhà cung cấp của bạn hiện chưa được gán thương hiệu phân
            phối trên hệ thống SmartZone. Vui lòng liên hệ Quản trị viên để được
            cấp quyền trước khi chào bán sản phẩm mới.
          </p>
          <button
            type="button"
            onClick={handleGoBack}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Quay lại
          </button>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-5 sm:p-6 space-y-7"
        >
          {formError && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs sm:text-sm font-medium">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          {/* Section 1: Thông tin sản phẩm chung */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
              <Package className="w-4 h-4 text-emerald-600" />
              <h3 className="text-sm font-extrabold text-slate-800">
                1. Thông tin sản phẩm chung
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Tên sản phẩm */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Tên sản phẩm <span className="text-rose-500">*</span>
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
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 transition-all"
                />
              </div>

              {/* Nhóm dòng máy */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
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
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 transition-all"
                />
              </div>

              {/* Hãng phân phối (chỉ hiện các hãng của NCC) */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Hãng phân phối <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={form.MaNhaSanXuat}
                  onChange={(e) =>
                    handleFieldChange('MaNhaSanXuat', e.target.value)
                  }
                  className="w-full px-3.5 py-2.5 text-sm font-semibold bg-white border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 transition-all cursor-pointer"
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
                <p className="text-[11px] text-slate-400 mt-1">
                  Chỉ hiển thị các thương hiệu đơn vị của bạn được cấp quyền
                  phân phối.
                </p>
              </div>

              {/* Dung lượng mặc định */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Dung lượng <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  maxLength={50}
                  value={form.DungLuong}
                  onChange={(e) =>
                    handleFieldChange('DungLuong', e.target.value)
                  }
                  placeholder="Nhập dung lượng lưu trữ"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 transition-all"
                />
                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                  {STORAGE_QUICK_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        handleFieldChange('DungLuong', opt);
                        setVariantRows((prev) =>
                          prev.map((row) =>
                            !row.DungLuong.trim()
                              ? { ...row, DungLuong: opt }
                              : row
                          )
                        );
                      }}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer ${
                        form.DungLuong === opt
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Section 2: Danh sách phiên bản màu sắc, ảnh & giá sỉ */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-emerald-600" />
                <h3 className="text-sm font-extrabold text-slate-800">
                  2. Phiên bản màu sắc, hình ảnh &amp; giá sỉ chào bán (
                  {variantRows.length})
                </h3>
              </div>

              <button
                type="button"
                onClick={handleAddVariantRow}
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                Thêm dòng màu sắc
              </button>
            </div>

            <div className="space-y-3">
              {variantRows.map((row, idx) => {
                const numericPrice = Number(row.GiaBaoGiaSi);
                const hasValidPrice =
                  String(row.GiaBaoGiaSi ?? '').trim() !== '' &&
                  Number.isFinite(numericPrice) &&
                  numericPrice > 0;

                return (
                  <div
                    key={row.localId}
                    className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-700">
                        <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[11px] flex items-center justify-center">
                          {idx + 1}
                        </span>
                        Phiên bản màu sắc #{idx + 1}
                      </span>

                      <div className="flex items-center gap-2">
                        {variantRows.length > 1 && hasValidPrice && (
                          <button
                            type="button"
                            onClick={() =>
                              handleApplyPriceToAllRows(row.GiaBaoGiaSi)
                            }
                            title="Áp dụng mức giá sỉ này cho tất cả các dòng màu"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-emerald-300 hover:text-emerald-700 text-[11px] font-semibold text-slate-600 transition-colors cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                            Áp giá cho tất cả màu
                          </button>
                        )}

                        {variantRows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveVariantRow(row.localId)}
                            disabled={submitting}
                            title="Xóa dòng màu sắc này"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Xóa
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                      {/* Màu sắc */}
                      <div className="md:col-span-4">
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Màu sắc <span className="text-rose-500">*</span>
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
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                        />
                      </div>

                      {/* Dung lượng dòng này */}
                      <div className="md:col-span-3">
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Dung lượng dòng này
                        </label>
                        <input
                          type="text"
                          maxLength={50}
                          value={row.DungLuong}
                          onChange={(e) =>
                            handleVariantChange(
                              row.localId,
                              'DungLuong',
                              e.target.value
                            )
                          }
                          placeholder={
                            form.DungLuong
                              ? `Mặc định: ${form.DungLuong}`
                              : 'Nhập dung lượng'
                          }
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                        />
                      </div>

                      {/* Giá sỉ chào bán */}
                      <div className="md:col-span-5">
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Giá sỉ chào bán (VNĐ){' '}
                          <span className="text-rose-500">*</span>
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            min="1"
                            step="any"
                            required
                            value={row.GiaBaoGiaSi}
                            onChange={(e) =>
                              handleVariantChange(
                                row.localId,
                                'GiaBaoGiaSi',
                                e.target.value
                              )
                            }
                            placeholder="Nhập đơn giá sỉ (VNĐ)"
                            className="w-full pr-8 pl-3 py-2 text-right text-sm font-bold bg-white border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                          />
                          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 pointer-events-none">
                            ₫
                          </span>
                        </div>
                        <p className="text-[11px] mt-1 text-right font-semibold text-emerald-700 min-h-[16px]">
                          {hasValidPrice ? formatVND(numericPrice) : ''}
                        </p>
                      </div>
                    </div>

                    {/* Upload / Dán link ảnh cho từng màu */}
                    <div className="pt-2 border-t border-slate-200/70">
                      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                        {/* Preview */}
                        <div className="w-16 h-16 rounded-xl border border-slate-200 bg-white overflow-hidden shrink-0 flex items-center justify-center relative">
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
                                className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-slate-900/70 hover:bg-rose-600 text-white flex items-center justify-center cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </>
                          ) : (
                            <ImageIcon className="w-6 h-6 text-slate-300" />
                          )}
                        </div>

                        <div className="flex-1 min-w-0 space-y-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] font-bold text-slate-600 mr-1">
                              Ảnh phiên bản màu:
                            </span>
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
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              <Upload className="w-3 h-3" />
                              Tải ảnh lên
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleVariantImageModeSwitch(row.localId, 'url')
                              }
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                                row.imageMode === 'url'
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              <Link2 className="w-3 h-3" />
                              Dán link ảnh
                            </button>
                          </div>

                          {row.imageMode === 'file' ? (
                            <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-dashed border-slate-300 bg-white hover:border-emerald-400 hover:bg-emerald-50/30 transition-colors cursor-pointer">
                              <span className="text-xs text-slate-600 truncate">
                                {row.imageFile
                                  ? `Đã chọn: ${row.imageFile.name}`
                                  : 'Chọn ảnh từ máy tính (JPG, PNG, WEBP, tối đa 10MB)'}
                              </span>
                              <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold shrink-0">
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
                              className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Section 3: Thông số kỹ thuật tóm tắt & Ghi chú NCC */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
              <Cpu className="w-4 h-4 text-emerald-600" />
              <h3 className="text-sm font-extrabold text-slate-800">
                3. Thông số kỹ thuật tóm tắt &amp; Ghi chú chào hàng
              </h3>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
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
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 transition-all resize-y"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Ghi chú của Nhà cung cấp
              </label>
              <input
                type="text"
                maxLength={255}
                value={form.GhiChuNCC}
                onChange={(e) => handleFieldChange('GhiChuNCC', e.target.value)}
                placeholder="Nhập ghi chú về xuất xứ, bảo hành, điều kiện giao hàng..."
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 transition-all"
              />
              <p className="text-[11px] text-slate-400 mt-1 text-right">
                {form.GhiChuNCC.length}/255
              </p>
            </div>
          </div>

          {/* Action Footer */}
          <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500">
              Sẽ gửi{' '}
              <strong className="text-slate-800">{variantRows.length}</strong>{' '}
              phiên bản chào bán tới Admin SmartZone để xét duyệt.
            </p>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleGoBack}
                disabled={submitting}
                className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                Hủy bỏ
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-sm font-extrabold shadow-md shadow-emerald-600/20 transition-all cursor-pointer disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Đang gửi đề xuất...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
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
