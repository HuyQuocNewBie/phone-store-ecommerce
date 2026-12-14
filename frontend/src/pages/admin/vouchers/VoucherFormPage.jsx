import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  Check,
  RefreshCw,
  AlertCircle,
  TicketPercent,
  DollarSign,
  Calendar,
  Tag,
  AlertTriangle,
  X,
  Layers,
  Clock,
  Hash,
  Truck,
  Percent,
  ShieldCheck,
  Sparkles
} from 'lucide-react';
import api from '../../../services/api';

// ── Helper format VNĐ ──
const formatVND = (value) => {
  if (value === null || value === undefined || isNaN(value) || value === '') return '0 ₫';
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value);
};

// ── Helper format Date sang datetime-local input string (YYYY-MM-DDTHH:mm) ──
const toDatetimeLocalInput = (dateStr) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}`;
};

// ── Helper format Date hiển thị tiếng Việt dạng ngày/tháng/năm giờ:phút ──
const formatDateDisplay = (dateStr) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${day}/${month}/${year} lúc ${hours}:${minutes}`;
};

/**
 * VoucherFormPage
 * Trang riêng biệt Thêm mới / Chỉnh sửa Mã giảm giá (Voucher) - Light Theme
 * Hỗ trợ: NhomVoucher ('GiamGiaDon' | 'FreeShip'), LoaiGiam ('tien' | 'phantram' | 'freeship'), GiamToiDa
 */
const VoucherFormPage = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const isEditMode = Boolean(id);

  // Loading & Submitting State
  const [loading, setLoading] = useState(isEditMode);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  // Form Fields State
  const [code, setCode] = useState('');
  const [nhomVoucher, setNhomVoucher] = useState('GiamGiaDon'); // 'GiamGiaDon' | 'FreeShip'
  const [loaiGiam, setLoaiGiam] = useState('tien'); // 'tien' | 'phantram' | 'freeship'
  const [giaTriGiam, setGiaTriGiam] = useState('');
  const [giamToiDa, setGiamToiDa] = useState('');
  const [giaTriToiThieu, setGiaTriToiThieu] = useState('');
  const [soLuong, setSoLuong] = useState('');
  const [ngayHetHan, setNgayHetHan] = useState('');
  const [trangThai, setTrangThai] = useState(1);

  // Form Validation & Dirty State
  const [errors, setErrors] = useState({});
  const [isDirty, setIsDirty] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  const initialLoadDone = useRef(false);

  const markDirty = () => {
    if (initialLoadDone.current) {
      setIsDirty(true);
    }
  };

  // Khóa cuộn nền & đóng modal xác nhận rời trang khi bấm Escape
  useEffect(() => {
    if (!showExitConfirm) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setShowExitConfirm(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showExitConfirm]);

  // Unsaved Changes Guard: beforeunload event
  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (isDirty && !isSubmitting) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty, isSubmitting]);

  // Fetch Voucher Detail if in Edit Mode
  useEffect(() => {
    const fetchVoucherDetail = async () => {
      if (!isEditMode) {
        const nextWeek = new Date();
        nextWeek.setDate(nextWeek.getDate() + 7);
        setNgayHetHan(toDatetimeLocalInput(nextWeek));

        setTimeout(() => {
          initialLoadDone.current = true;
        }, 100);
        return;
      }

      try {
        setLoading(true);
        setSubmitError(null);
        const res = await api.get(`/admin/vouchers/${id}`);

        if (res.data?.success && res.data.data) {
          const v = res.data.data;
          const resolvedLoaiGiam = (v.LoaiGiam || 'tien').toLowerCase();
          const resolvedNhom =
            v.NhomVoucher || (resolvedLoaiGiam === 'freeship' ? 'FreeShip' : 'GiamGiaDon');

          setCode(v.Code || '');
          setNhomVoucher(resolvedNhom);
          setLoaiGiam(resolvedLoaiGiam);
          setGiaTriGiam(
            v.GiaTriGiam !== undefined && v.GiaTriGiam !== null ? String(v.GiaTriGiam) : ''
          );
          setGiamToiDa(
            v.GiamToiDa !== undefined && v.GiamToiDa !== null ? String(v.GiamToiDa) : ''
          );
          setGiaTriToiThieu(
            v.GiaTriToiThieu !== undefined && v.GiaTriToiThieu !== null
              ? String(v.GiaTriToiThieu)
              : '0'
          );
          setSoLuong(v.SoLuong !== undefined && v.SoLuong !== null ? String(v.SoLuong) : '');
          setNgayHetHan(toDatetimeLocalInput(v.NgayHetHan));
          setTrangThai(v.TrangThai !== undefined ? v.TrangThai : 1);
        } else {
          setSubmitError('Không tìm thấy thông tin mã giảm giá.');
        }
      } catch (err) {
        console.error('Lỗi khi tải chi tiết voucher:', err);
        setSubmitError(err.response?.data?.message || 'Không thể tải thông tin mã giảm giá.');
      } finally {
        setLoading(false);
        setTimeout(() => {
          initialLoadDone.current = true;
        }, 100);
      }
    };

    fetchVoucherDetail();
  }, [id, isEditMode]);

  // Chuyển Nhóm Voucher đồng bộ với Loại Giảm
  const handleSelectNhomVoucher = (newGroup) => {
    setNhomVoucher(newGroup);
    if (newGroup === 'GiamGiaDon' && loaiGiam === 'freeship') {
      setLoaiGiam('tien');
      setGiamToiDa('');
    } else if (newGroup === 'FreeShip' && loaiGiam === 'tien' && !giaTriGiam) {
      setLoaiGiam('freeship');
    }
    setErrors((prev) => ({
      ...prev,
      loaiGiam: null,
      giaTriGiam: null,
      giamToiDa: null,
      giaTriToiThieu: null,
    }));
    markDirty();
  };

  // Chuyển Loại Giảm đồng bộ với Nhóm Voucher
  const handleSelectLoaiGiam = (newType) => {
    setLoaiGiam(newType);
    if (newType === 'freeship' && nhomVoucher !== 'FreeShip') {
      setNhomVoucher('FreeShip');
    }
    if (newType === 'tien') {
      setGiamToiDa('');
    }
    setErrors((prev) => ({
      ...prev,
      loaiGiam: null,
      giaTriGiam: null,
      giamToiDa: null,
      giaTriToiThieu: null,
    }));
    markDirty();
  };

  // Validate form
  const validateForm = () => {
    const newErrors = {};

    // 1. Validate Code
    const trimmedCode = code.trim().toUpperCase();
    if (!trimmedCode) {
      newErrors.code = 'Mã giảm giá không được để trống';
    } else if (trimmedCode.length < 3) {
      newErrors.code = 'Mã code phải có ít nhất 3 ký tự';
    } else if (!/^[A-Z0-9_-]+$/.test(trimmedCode)) {
      newErrors.code = 'Mã code chỉ được chứa chữ cái, chữ số, dấu gạch nối (-) hoặc (_)';
    }

    // 2. Validate NhomVoucher & LoaiGiam
    if (nhomVoucher === 'GiamGiaDon' && loaiGiam === 'freeship') {
      newErrors.loaiGiam = 'Voucher nhóm Giảm giá đơn hàng chỉ hỗ trợ Tiền mặt hoặc Phần trăm';
    }

    // 3. Validate GiaTriGiam theo LoaiGiam
    const hasGiaTriGiam = String(giaTriGiam).trim() !== '';
    const numGiaTriGiam = hasGiaTriGiam ? Number(giaTriGiam) : 0;

    if (loaiGiam === 'freeship') {
      if (hasGiaTriGiam && (isNaN(numGiaTriGiam) || numGiaTriGiam < 0)) {
        newErrors.giaTriGiam = 'Giá trị giảm phí ship phải là số lớn hơn hoặc bằng 0';
      }
    } else if (loaiGiam === 'phantram') {
      if (!hasGiaTriGiam || isNaN(numGiaTriGiam) || numGiaTriGiam <= 0) {
        newErrors.giaTriGiam = 'Vui lòng nhập phần trăm giảm lớn hơn 0%';
      } else if (numGiaTriGiam > 100) {
        newErrors.giaTriGiam = 'Phần trăm giảm không được vượt quá 100%';
      }
    } else {
      // tien
      if (!hasGiaTriGiam || isNaN(numGiaTriGiam) || numGiaTriGiam <= 0) {
        newErrors.giaTriGiam = 'Giá trị giảm phải lớn hơn 0 ₫';
      }
    }

    // 4. Validate GiamToiDa (optional, only applies when loaiGiam !== 'tien')
    if (loaiGiam !== 'tien') {
      const hasGiamToiDa = String(giamToiDa).trim() !== '';
      if (hasGiamToiDa) {
        const numGiamToiDa = Number(giamToiDa);
        if (isNaN(numGiamToiDa) || numGiamToiDa <= 0) {
          newErrors.giamToiDa = 'Mức giảm tối đa phải lớn hơn 0 ₫ hoặc để trống';
        }
      }
    }

    // 5. Validate GiaTriToiThieu (cho phép >= 0)
    const hasMinOrder = String(giaTriToiThieu).trim() !== '';
    const numGiaTriToiThieu = hasMinOrder ? Number(giaTriToiThieu) : 0;
    if (hasMinOrder && (isNaN(numGiaTriToiThieu) || numGiaTriToiThieu < 0)) {
      newErrors.giaTriToiThieu = 'Đơn tối thiểu phải lớn hơn hoặc bằng 0 ₫';
    } else if (
      nhomVoucher === 'GiamGiaDon' &&
      loaiGiam === 'tien' &&
      numGiaTriToiThieu > 0 &&
      numGiaTriGiam > numGiaTriToiThieu
    ) {
      newErrors.giaTriToiThieu = 'Đơn tối thiểu phải lớn hơn hoặc bằng giá trị giảm';
    }

    // 6. Validate SoLuong
    const numSoLuong = Number(soLuong);
    if (!soLuong || isNaN(numSoLuong)) {
      newErrors.soLuong = 'Vui lòng nhập số lượng phát hành';
    } else if (!Number.isInteger(numSoLuong) || (isEditMode ? numSoLuong < 0 : numSoLuong <= 0)) {
      newErrors.soLuong = isEditMode
        ? 'Số lượng phải là số nguyên (>= 0)'
        : 'Số lượng phải là số nguyên dương (> 0)';
    }

    // 7. Validate NgayHetHan
    if (!ngayHetHan) {
      newErrors.ngayHetHan = 'Vui lòng chọn ngày giờ hết hạn';
    } else {
      const expDate = new Date(ngayHetHan);
      if (isNaN(expDate.getTime())) {
        newErrors.ngayHetHan = 'Thời gian hết hạn không hợp lệ';
      } else if (!isEditMode && expDate <= new Date()) {
        newErrors.ngayHetHan = 'Ngày hết hạn phải lớn hơn thời điểm hiện tại';
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Submit Handler
  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!validateForm()) {
      toast.error('Vui lòng kiểm tra lại các trường thông tin lỗi!', { id: 'validate-err' });
      return;
    }

    const parsedGiamToiDa =
      loaiGiam === 'tien' || String(giamToiDa).trim() === '' ? null : Number(giamToiDa);
    const parsedGiaTriGiam =
      loaiGiam === 'freeship' && String(giaTriGiam).trim() === ''
        ? (parsedGiamToiDa !== null ? parsedGiamToiDa : 0)
        : Number(giaTriGiam);
    const parsedGiaTriToiThieu =
      String(giaTriToiThieu).trim() === '' ? 0 : Number(giaTriToiThieu);

    const payload = {
      Code: code.trim().toUpperCase(),
      NhomVoucher: nhomVoucher,
      LoaiGiam: loaiGiam,
      GiaTriGiam: parsedGiaTriGiam,
      GiamToiDa: parsedGiamToiDa,
      GiaTriToiThieu: parsedGiaTriToiThieu,
      SoLuong: Number(soLuong),
      NgayHetHan: ngayHetHan,
      TrangThai: Number(trangThai)
    };

    try {
      setIsSubmitting(true);
      setSubmitError(null);

      if (isEditMode) {
        const res = await api.put(`/admin/vouchers/${id}`, payload);
        toast.success(res.data?.message || 'Cập nhật mã giảm giá thành công!', {
          id: `voucher-update-${id}`
        });
      } else {
        const res = await api.post('/admin/vouchers', payload);
        toast.success(res.data?.message || 'Thêm mã giảm giá thành công!', {
          id: 'voucher-create'
        });
      }

      setIsDirty(false);
      navigate('/admin/vouchers');
    } catch (err) {
      console.error('Lỗi khi lưu voucher:', err);
      const msg = err.response?.data?.message || 'Có lỗi xảy ra khi lưu mã giảm giá.';
      setSubmitError(msg);
      toast.error(msg, { id: 'voucher-save-error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Nút Quay lại có cảnh báo dữ liệu bẩn
  const handleBackClick = () => {
    if (isDirty) {
      setShowExitConfirm(true);
    } else {
      navigate('/admin/vouchers');
    }
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto flex flex-col items-center justify-center py-24 text-ink-muted space-y-4">
        <RefreshCw className="w-8 h-8 animate-spin text-brand-600" aria-hidden="true" />
        <p className="text-sm font-medium text-ink-secondary">Đang tải thông tin mã giảm giá...</p>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto w-full space-y-6">
      {/* ── Top Header Navigation Bar ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-surface-card border border-line p-5 rounded-2xl">
        <div className="flex items-center gap-3.5 min-w-0">
          <button
            type="button"
            onClick={handleBackClick}
            className="px-3 py-2 rounded-xl bg-surface-card hover:bg-surface-subtle text-ink-secondary hover:text-ink border border-line transition-colors flex items-center gap-2 text-xs font-semibold shrink-0 cursor-pointer"
            title="Quay lại danh sách"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Quay lại danh sách</span>
          </button>

          <div className="min-w-0">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-ink tracking-tight flex items-center gap-2">
              <TicketPercent className="w-5 h-5 text-brand-600 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {isEditMode ? `Chỉnh sửa Voucher #${id}` : 'Thêm Mã Giảm Giá Mới'}
              </span>
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              {isEditMode
                ? 'Cập nhật nhóm voucher, loại giảm, mức giảm tối đa và thời hạn áp dụng'
                : 'Tạo mã Giảm giá đơn hàng hoặc Miễn phí vận chuyển cho khách áp dụng đồng thời'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleBackClick}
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
                <span>{isEditMode ? 'Cập nhật voucher' : 'Tạo voucher mới'}</span>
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
        {/* ── CARD 1: Thông tin mã & Nhóm Voucher ── */}
        <div className="bg-surface-card border border-line rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-line pb-3.5">
            <h2 className="font-display text-sm font-bold text-ink flex items-center gap-2">
              <Tag className="w-4 h-4 text-brand-600" aria-hidden="true" />
              <span>Thông tin mã &amp; Phân nhóm Voucher</span>
            </h2>
            <span className="text-xs text-brand-700 bg-brand-50 px-2.5 py-0.5 rounded-full font-semibold">
              Cơ bản
            </span>
          </div>

          {/* Nhóm Voucher: Giảm giá đơn hàng / Miễn phí vận chuyển */}
          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-2">
              Nhóm Voucher <span className="text-status-danger">*</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                id="group-giamgiadon"
                onClick={() => handleSelectNhomVoucher('GiamGiaDon')}
                className={`flex items-center gap-3.5 p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                  nhomVoucher === 'GiamGiaDon'
                    ? 'bg-brand-50 border-brand-600'
                    : 'bg-surface-card border-line hover:border-line-strong hover:bg-surface-subtle/50'
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    nhomVoucher === 'GiamGiaDon'
                      ? 'bg-brand-700 text-white'
                      : 'bg-surface-subtle text-ink-muted'
                  }`}
                >
                  <Tag className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-ink">
                    Giảm giá đơn hàng
                  </span>
                  <span className="block text-xs text-ink-muted mt-0.5">
                    Trừ trực tiếp vào tiền sản phẩm (mã tiền mặt hoặc %)
                  </span>
                </div>
                <div
                  className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                    nhomVoucher === 'GiamGiaDon'
                      ? 'border-brand-700 bg-brand-700 text-white'
                      : 'border-line-strong'
                  }`}
                >
                  {nhomVoucher === 'GiamGiaDon' && <Check className="w-3 h-3" aria-hidden="true" />}
                </div>
              </button>

              <button
                type="button"
                id="group-freeship"
                onClick={() => handleSelectNhomVoucher('FreeShip')}
                className={`flex items-center gap-3.5 p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                  nhomVoucher === 'FreeShip'
                    ? 'bg-status-success-bg border-status-success'
                    : 'bg-surface-card border-line hover:border-line-strong hover:bg-surface-subtle/50'
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    nhomVoucher === 'FreeShip'
                      ? 'bg-status-success-strong text-white'
                      : 'bg-surface-subtle text-ink-muted'
                  }`}
                >
                  <Truck className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-ink">
                    Miễn phí vận chuyển
                  </span>
                  <span className="block text-xs text-ink-muted mt-0.5">
                    Giảm phí giao hàng, có thể dùng kèm mã giảm giá đơn
                  </span>
                </div>
                <div
                  className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                    nhomVoucher === 'FreeShip'
                      ? 'border-status-success-strong bg-status-success-strong text-white'
                      : 'border-line-strong'
                  }`}
                >
                  {nhomVoucher === 'FreeShip' && <Check className="w-3 h-3" aria-hidden="true" />}
                </div>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Mã Code */}
            <div>
              <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                Mã Code Voucher <span className="text-status-danger">*</span>
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-brand-600">
                  <Hash className="w-4 h-4" aria-hidden="true" />
                </div>
                <input
                  type="text"
                  placeholder={nhomVoucher === 'FreeShip' ? 'FREESHIP30K, SHIP0D...' : 'SUMMER50, SZ500K...'}
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value.toUpperCase().replace(/\s/g, ''));
                    if (errors.code) setErrors((prev) => ({ ...prev, code: null }));
                    markDirty();
                  }}
                  className={`w-full pl-10 pr-3.5 py-2.5 bg-surface-card border ${
                    errors.code
                      ? 'border-status-danger focus:ring-status-danger/20'
                      : 'border-line focus:border-brand-600 focus:ring-brand-600/15'
                  } rounded-xl text-brand-700 font-mono text-sm font-bold tracking-wider placeholder-ink-subtle focus:outline-none focus:ring-2 transition-colors`}
                />
              </div>
              {errors.code ? (
                <p className="mt-1.5 text-xs text-status-danger-text font-medium flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{errors.code}</span>
                </p>
              ) : (
                <p className="text-xs text-ink-subtle mt-1">Viết hoa tự động, không chứa khoảng trắng</p>
              )}
            </div>

            {/* Số lượng */}
            <div>
              <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                Số lượng phát hành <span className="text-status-danger">*</span>
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-ink-subtle">
                  <Layers className="w-4 h-4" aria-hidden="true" />
                </div>
                <input
                  type="number"
                  min={isEditMode ? '0' : '1'}
                  placeholder="100"
                  value={soLuong}
                  onChange={(e) => {
                    setSoLuong(e.target.value);
                    if (errors.soLuong) setErrors((prev) => ({ ...prev, soLuong: null }));
                    markDirty();
                  }}
                  className={`w-full pl-10 pr-3.5 py-2.5 bg-surface-card border ${
                    errors.soLuong
                      ? 'border-status-danger focus:ring-status-danger/20'
                      : 'border-line focus:border-brand-600 focus:ring-brand-600/15'
                  } rounded-xl text-ink text-sm font-semibold tabular-nums placeholder-ink-subtle focus:outline-none focus:ring-2 transition-colors`}
                />
              </div>
              {errors.soLuong && (
                <p className="mt-1.5 text-xs text-status-danger-text font-medium flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{errors.soLuong}</span>
                </p>
              )}
            </div>
          </div>

          {/* Trạng thái Bật/Tắt */}
          <div className="pt-1">
            <label className="block text-xs font-semibold text-ink-secondary mb-2">
              Trạng thái áp dụng
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-md">
              <label
                onClick={() => {
                  setTrangThai(1);
                  markDirty();
                }}
                className={`flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                  Number(trangThai) === 1
                    ? 'bg-status-success-bg border-status-success text-ink'
                    : 'bg-surface-card border-line text-ink-secondary hover:border-line-strong hover:bg-surface-subtle/50'
                }`}
              >
                <input
                  type="radio"
                  name="TrangThai"
                  checked={Number(trangThai) === 1}
                  onChange={() => {}}
                  className="hidden"
                />
                <div
                  className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                    Number(trangThai) === 1
                      ? 'border-status-success-strong bg-status-success-strong text-white'
                      : 'border-line-strong'
                  }`}
                >
                  {Number(trangThai) === 1 && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                </div>
                <div>
                  <span className="block text-xs font-bold text-ink">Bật (Kích hoạt ngay)</span>
                  <span className="block text-xs text-ink-muted">Khách hàng có thể sử dụng ngay</span>
                </div>
              </label>

              <label
                onClick={() => {
                  setTrangThai(0);
                  markDirty();
                }}
                className={`flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                  Number(trangThai) === 0
                    ? 'bg-status-warning-bg border-status-warning text-ink'
                    : 'bg-surface-card border-line text-ink-secondary hover:border-line-strong hover:bg-surface-subtle/50'
                }`}
              >
                <input
                  type="radio"
                  name="TrangThai"
                  checked={Number(trangThai) === 0}
                  onChange={() => {}}
                  className="hidden"
                />
                <div
                  className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                    Number(trangThai) === 0
                      ? 'border-status-warning-strong bg-status-warning-strong text-white'
                      : 'border-line-strong'
                  }`}
                >
                  {Number(trangThai) === 0 && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                </div>
                <div>
                  <span className="block text-xs font-bold text-ink">Tắt (Tạm ẩn)</span>
                  <span className="block text-xs text-ink-muted">Chưa sẵn sàng cho khách áp dụng</span>
                </div>
              </label>
            </div>
          </div>
        </div>

        {/* ── CARD 2: Loại giảm, Giá trị giảm & Mức giảm tối đa ── */}
        <div className="bg-surface-card border border-line rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-line pb-3.5">
            <h2 className="font-display text-sm font-bold text-ink flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-status-success-strong" aria-hidden="true" />
              <span>Loại giảm giá &amp; Điều kiện áp dụng</span>
            </h2>
            <span className="text-xs text-status-success-text bg-status-success-bg px-2.5 py-0.5 rounded-full font-semibold">
              Giá trị &amp; Trần giảm
            </span>
          </div>

          {/* Chọn Loại giảm: Tiền mặt / Phần trăm / Freeship */}
          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-2">
              Loại giảm giá <span className="text-status-danger">*</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                {
                  id: 'tien',
                  label: 'Tiền mặt',
                  desc: 'Giảm cố định theo VNĐ',
                  icon: DollarSign,
                  activeClass: 'bg-brand-50 border-brand-600 text-ink',
                  iconActiveClass: 'bg-brand-700 text-white'
                },
                {
                  id: 'phantram',
                  label: 'Phần trăm (%)',
                  desc: 'Giảm theo % giá trị',
                  icon: Percent,
                  activeClass: 'bg-status-info-bg border-status-info text-ink',
                  iconActiveClass: 'bg-status-info-strong text-white'
                },
                {
                  id: 'freeship',
                  label: 'Freeship',
                  desc: 'Miễn/giảm phí vận chuyển',
                  icon: Truck,
                  activeClass: 'bg-status-success-bg border-status-success text-ink',
                  iconActiveClass: 'bg-status-success-strong text-white'
                }
              ].map((opt) => {
                const Icon = opt.icon;
                const isSelected = loaiGiam === opt.id;
                const isDisabled = opt.id === 'freeship' && nhomVoucher === 'GiamGiaDon';

                return (
                  <button
                    key={opt.id}
                    type="button"
                    id={`discount-type-${opt.id}`}
                    onClick={() => handleSelectLoaiGiam(opt.id)}
                    className={`flex items-center gap-3 p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      isSelected
                        ? opt.activeClass
                        : isDisabled
                        ? 'bg-surface-subtle/60 border-line text-ink-subtle hover:border-status-success-border hover:text-ink-secondary'
                        : 'bg-surface-card border-line text-ink-secondary hover:border-line-strong hover:bg-surface-subtle/50'
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                        isSelected ? opt.iconActiveClass : 'bg-surface-subtle text-ink-muted'
                      }`}
                    >
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <span className="block text-xs font-bold text-ink">{opt.label}</span>
                      <span className="block text-xs text-ink-muted leading-tight mt-0.5">
                        {isDisabled ? 'Tự chuyển sang nhóm Freeship' : opt.desc}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
            {errors.loaiGiam && (
              <p className="mt-1.5 text-xs text-status-danger-text font-medium flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{errors.loaiGiam}</span>
              </p>
            )}
          </div>

          <div
            className={`grid grid-cols-1 ${
              loaiGiam === 'tien' ? 'md:grid-cols-2' : 'md:grid-cols-3'
            } gap-4`}
          >
            {/* Giá trị giảm */}
            <div>
              <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                {loaiGiam === 'phantram'
                  ? 'Phần trăm giảm (%)'
                  : loaiGiam === 'freeship'
                  ? 'Mức giảm phí ship (VNĐ)'
                  : 'Giá trị giảm (VNĐ)'}{' '}
                {loaiGiam !== 'freeship' && <span className="text-status-danger">*</span>}
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-status-success-strong">
                  {loaiGiam === 'phantram' ? (
                    <Percent className="w-4 h-4 text-brand-600" aria-hidden="true" />
                  ) : loaiGiam === 'freeship' ? (
                    <Truck className="w-4 h-4 text-status-success-strong" aria-hidden="true" />
                  ) : (
                    <DollarSign className="w-4 h-4 text-status-success-strong" aria-hidden="true" />
                  )}
                </div>
                <input
                  type="number"
                  min={loaiGiam === 'freeship' ? '0' : '1'}
                  max={loaiGiam === 'phantram' ? '100' : undefined}
                  step={loaiGiam === 'phantram' ? '1' : '1000'}
                  placeholder={
                    loaiGiam === 'phantram' ? '10' : loaiGiam === 'freeship' ? '0 (Freeship 100%)' : '50000'
                  }
                  value={giaTriGiam}
                  onChange={(e) => {
                    setGiaTriGiam(e.target.value);
                    if (errors.giaTriGiam) setErrors((prev) => ({ ...prev, giaTriGiam: null }));
                    markDirty();
                  }}
                  className={`w-full pl-10 pr-3.5 py-2.5 bg-surface-card border ${
                    errors.giaTriGiam
                      ? 'border-status-danger focus:ring-status-danger/20'
                      : 'border-line focus:border-brand-600 focus:ring-brand-600/15'
                  } rounded-xl text-status-success-strong text-sm font-bold tabular-nums placeholder-ink-subtle focus:outline-none focus:ring-2 transition-colors`}
                />
              </div>
              {errors.giaTriGiam ? (
                <p className="mt-1.5 text-xs text-status-danger-text font-medium flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{errors.giaTriGiam}</span>
                </p>
              ) : loaiGiam === 'freeship' ? (
                <p className="text-xs text-ink-muted mt-1 tabular-nums">
                  {Number(giaTriGiam) > 0
                    ? `Giảm tối đa ${formatVND(Number(giaTriGiam))} phí ship`
                    : 'Để trống hoặc 0 = miễn phí 100% ship'}
                </p>
              ) : (
                giaTriGiam &&
                !isNaN(Number(giaTriGiam)) &&
                Number(giaTriGiam) > 0 && (
                  <p className="text-xs text-status-success-text font-medium mt-1 tabular-nums">
                    Định dạng:{' '}
                    <span className="font-bold">
                      {loaiGiam === 'phantram'
                        ? `${Number(giaTriGiam)}%`
                        : formatVND(Number(giaTriGiam))}
                    </span>
                  </p>
                )
              )}
            </div>

            {/* Mức giảm tối đa (GiamToiDa) — Ẩn khi chọn loại giảm Tiền mặt */}
            {loaiGiam !== 'tien' && (
              <div>
                <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                  Mức giảm tối đa (GiamToiDa)
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-status-warning-strong">
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <input
                    id="giam-toi-da-input"
                    type="number"
                    min="1"
                    step="1000"
                    placeholder={nhomVoucher === 'FreeShip' ? '30000' : '500000'}
                    value={giamToiDa}
                    onChange={(e) => {
                      setGiamToiDa(e.target.value);
                      if (errors.giamToiDa) setErrors((prev) => ({ ...prev, giamToiDa: null }));
                      markDirty();
                    }}
                    className={`w-full pl-10 pr-3.5 py-2.5 bg-surface-card border ${
                      errors.giamToiDa
                        ? 'border-status-danger focus:ring-status-danger/20'
                        : 'border-line focus:border-brand-600 focus:ring-brand-600/15'
                    } rounded-xl text-status-warning-text text-sm font-bold tabular-nums placeholder-ink-subtle focus:outline-none focus:ring-2 transition-colors`}
                  />
                </div>
                {errors.giamToiDa ? (
                  <p className="mt-1.5 text-xs text-status-danger-text font-medium flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{errors.giamToiDa}</span>
                  </p>
                ) : giamToiDa && !isNaN(Number(giamToiDa)) && Number(giamToiDa) > 0 ? (
                  <p className="text-xs text-status-warning-text font-medium mt-1 tabular-nums">
                    Trần giảm: <span className="font-bold">{formatVND(Number(giamToiDa))}</span>
                  </p>
                ) : (
                  <p className="text-xs text-ink-subtle mt-1">
                    Để trống nếu không giới hạn mức giảm tối đa
                  </p>
                )}
              </div>
            )}

            {/* Đơn tối thiểu VND */}
            <div>
              <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                Đơn hàng tối thiểu (VNĐ)
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-ink-subtle">
                  <DollarSign className="w-4 h-4" aria-hidden="true" />
                </div>
                <input
                  type="number"
                  min="0"
                  step="1000"
                  placeholder="0 (Mọi đơn hàng)"
                  value={giaTriToiThieu}
                  onChange={(e) => {
                    setGiaTriToiThieu(e.target.value);
                    if (errors.giaTriToiThieu) {
                      setErrors((prev) => ({ ...prev, giaTriToiThieu: null }));
                    }
                    markDirty();
                  }}
                  className={`w-full pl-10 pr-3.5 py-2.5 bg-surface-card border ${
                    errors.giaTriToiThieu
                      ? 'border-status-danger focus:ring-status-danger/20'
                      : 'border-line focus:border-brand-600 focus:ring-brand-600/15'
                  } rounded-xl text-ink text-sm font-semibold tabular-nums placeholder-ink-subtle focus:outline-none focus:ring-2 transition-colors`}
                />
              </div>
              {errors.giaTriToiThieu ? (
                <p className="mt-1.5 text-xs text-status-danger-text font-medium flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{errors.giaTriToiThieu}</span>
                </p>
              ) : giaTriToiThieu && !isNaN(Number(giaTriToiThieu)) && Number(giaTriToiThieu) > 0 ? (
                <p className="text-xs text-ink-muted font-medium mt-1 tabular-nums">
                  Định dạng: <span className="font-bold text-ink">{formatVND(Number(giaTriToiThieu))}</span>
                </p>
              ) : (
                <p className="text-xs text-ink-subtle mt-1">Nhập 0 hoặc để trống cho mọi đơn hàng</p>
              )}
            </div>
          </div>
        </div>

        {/* ── CARD 3: Thời gian áp dụng ── */}
        <div className="bg-surface-card border border-line rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-line pb-3.5">
            <h2 className="font-display text-sm font-bold text-ink flex items-center gap-2">
              <Calendar className="w-4 h-4 text-brand-600" aria-hidden="true" />
              <span>Thời gian áp dụng</span>
            </h2>
            <span className="text-xs text-ink-secondary bg-surface-subtle px-2.5 py-0.5 rounded-full font-semibold">
              Thời hạn
            </span>
          </div>

          <div className="max-w-md">
            <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
              Ngày giờ hết hạn <span className="text-status-danger">*</span>
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-brand-600">
                <Clock className="w-4 h-4" aria-hidden="true" />
              </div>
              <input
                type="datetime-local"
                value={ngayHetHan}
                onChange={(e) => {
                  setNgayHetHan(e.target.value);
                  if (errors.ngayHetHan) setErrors((prev) => ({ ...prev, ngayHetHan: null }));
                  markDirty();
                }}
                className={`w-full pl-10 pr-3.5 py-2.5 bg-surface-card border ${
                  errors.ngayHetHan
                    ? 'border-status-danger focus:ring-status-danger/20'
                    : 'border-line focus:border-brand-600 focus:ring-brand-600/15'
                } rounded-xl text-ink text-sm font-medium tabular-nums focus:outline-none focus:ring-2 transition-colors`}
              />
            </div>
            {errors.ngayHetHan ? (
              <p className="mt-1.5 text-xs text-status-danger-text font-medium flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{errors.ngayHetHan}</span>
              </p>
            ) : (
              ngayHetHan && (
                <p className="text-xs text-brand-700 font-medium mt-1.5 flex items-center gap-1 tabular-nums">
                  <Sparkles className="w-3.5 h-3.5 text-brand-600 shrink-0" aria-hidden="true" />
                  <span>
                    Mã sẽ hết hiệu lực vào: <span className="font-bold">{formatDateDisplay(ngayHetHan)}</span>
                  </span>
                </p>
              )
            )}
          </div>
        </div>
      </form>

      {/* ── Confirmation Modal: Unsaved Changes Guard ── */}
      {showExitConfirm &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/55 animate-backdrop-in"
            role="dialog"
            aria-modal="true"
            onClick={() => setShowExitConfirm(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-md bg-surface-card rounded-2xl p-6 shadow-modal space-y-4 animate-modal-in"
            >
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-status-warning-bg flex items-center justify-center text-status-warning-strong shrink-0">
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-ink">Xác nhận rời khỏi trang</h3>
                <p className="text-xs text-ink-muted">Dữ liệu vừa nhập chưa được lưu</p>
              </div>
            </div>

            <div className="bg-surface-subtle/75 rounded-xl p-3.5 text-sm text-ink-secondary">
              Bạn có chắc chắn muốn rời khỏi trang không? Mọi thay đổi chưa lưu sẽ bị mất hoàn toàn.
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowExitConfirm(false)}
                className="px-4 py-2 rounded-xl border border-line bg-surface-card text-ink-secondary hover:bg-surface-subtle text-xs font-semibold transition-colors cursor-pointer"
              >
                Tiếp tục chỉnh sửa
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowExitConfirm(false);
                  setIsDirty(false);
                  navigate('/admin/vouchers');
                }}
                className="px-4 py-2 rounded-xl bg-status-danger hover:bg-status-danger-strong text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                Rời khỏi trang
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default VoucherFormPage;
