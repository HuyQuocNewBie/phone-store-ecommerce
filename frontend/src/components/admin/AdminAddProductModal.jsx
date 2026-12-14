import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import { X, Upload, Plus, Loader2 } from 'lucide-react';
import api from '../../services/api';

/**
 * AdminAddProductModal Component
 * Modal thêm sản phẩm mới dành cho Admin — đồng bộ SmartZone Design System.
 * Đảm bảo key upload file là 'Anh', khớp 100% với Multer middleware Backend: upload.single('Anh')
 */
const AdminAddProductModal = ({ isOpen, onClose, onSuccess }) => {
  const fileInputRef = useRef(null);

  const [formData, setFormData] = useState({
    TenSanPham: '',
    Gia: '',
    TonKho: '0',
    MoTa: '',
    MaLoaiSanPham: '',
    MaNhaSanXuat: ''
  });

  const [dungLuongList, setDungLuongList] = useState([]);
  const [mauSacList, setMauSacList] = useState([]);

  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!isOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !loading) {
        onClose?.();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, loading, onClose]);

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  // Dung lượng Tag handlers
  const handleAddDungLuong = () => {
    setDungLuongList((prev) => [...prev, '']);
  };

  const handleUpdateDungLuong = (idx, val) => {
    setDungLuongList((prev) => {
      const next = [...prev];
      next[idx] = val;
      return next;
    });
  };

  const handleRemoveDungLuong = (idx) => {
    setDungLuongList((prev) => prev.filter((_, i) => i !== idx));
  };

  // Màu sắc Tag handlers
  const handleAddMauSac = () => {
    setMauSacList((prev) => [...prev, '']);
  };

  const handleUpdateMauSac = (idx, val) => {
    setMauSacList((prev) => {
      const next = [...prev];
      next[idx] = val;
      return next;
    });
  };

  const handleRemoveMauSac = (idx) => {
    setMauSacList((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith('image/')) {
        toast.error('Vui lòng chọn một file hình ảnh hợp lệ!');
        return;
      }
      if (file.size > 10 * 1024 * 1024) {
        toast.error('Kích thước ảnh tối đa là 10MB!');
        return;
      }
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
      setErrorMsg('');
    }
  };

  const handleRemoveImage = () => {
    setImageFile(null);
    setImagePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!formData.TenSanPham.trim()) {
      setErrorMsg('Vui lòng nhập tên sản phẩm.');
      return;
    }

    if (!formData.Gia || Number(formData.Gia) <= 0) {
      setErrorMsg('Vui lòng nhập giá sản phẩm hợp lệ (> 0).');
      return;
    }

    if (!imageFile) {
      setErrorMsg('Vui lòng chọn hình ảnh sản phẩm.');
      return;
    }

    try {
      setLoading(true);

      const dungLuongJoined = dungLuongList
        .map((s) => s.trim())
        .filter(Boolean)
        .join(', ');

      const mauSacJoined = mauSacList
        .map((s) => s.trim())
        .filter(Boolean)
        .join(', ');

      // Đóng gói FormData
      const data = new FormData();
      data.append('TenSanPham', formData.TenSanPham.trim());
      data.append('Gia', formData.Gia);
      data.append('TonKho', formData.TonKho || '0');
      data.append('MoTa', formData.MoTa.trim());
      if (dungLuongJoined) data.append('DungLuong', dungLuongJoined);
      if (mauSacJoined) data.append('MauSac', mauSacJoined);
      if (formData.MaLoaiSanPham) data.append('MaLoaiSanPham', formData.MaLoaiSanPham);
      if (formData.MaNhaSanXuat) data.append('MaNhaSanXuat', formData.MaNhaSanXuat);

      // ĐẢM BẢO KEY LÀ 'Anh' TRÙNG KHỚP 100% VỚI BACKEND upload.single('Anh')
      data.append('Anh', imageFile);

      const res = await api.post('/admin/products', data, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });

      if (res.data?.success) {
        toast.success(`Thêm sản phẩm "${formData.TenSanPham}" thành công!`);
        if (onSuccess) onSuccess(res.data.data);
        onClose();
      } else {
        throw new Error(res.data?.message || 'Có lỗi xảy ra khi thêm sản phẩm.');
      }
    } catch (err) {
      console.error('Lỗi khi thêm sản phẩm:', err);
      const message =
        err.response?.data?.message ||
        err.message ||
        'Không thể thêm sản phẩm. Vui lòng kiểm tra lại!';
      setErrorMsg(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/50 overflow-y-auto animate-backdrop-in"
      role="dialog"
      aria-modal="true"
      onClick={() => !loading && onClose?.()}
    >
      <div
        className="relative w-full max-w-2xl bg-surface-card rounded-2xl shadow-modal overflow-hidden max-h-[90vh] flex flex-col animate-modal-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-line shrink-0">
          <div>
            <h3 className="font-display text-lg font-bold text-ink">Thêm sản phẩm mới</h3>
            <p className="text-xs text-ink-muted mt-0.5">Điền thông tin cơ bản và tải lên ảnh sản phẩm</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Đóng"
            className="p-2 text-ink-subtle hover:text-ink rounded-lg hover:bg-surface-subtle transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Error Alert */}
        {errorMsg && (
          <div className="mx-6 mt-4 p-3 rounded-xl bg-status-danger-bg border border-status-danger-border text-status-danger-text text-sm shrink-0">
            {errorMsg}
          </div>
        )}

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto custom-scrollbar">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                Tên sản phẩm <span className="text-status-danger">*</span>
              </label>
              <input
                type="text"
                name="TenSanPham"
                value={formData.TenSanPham}
                onChange={handleChange}
                placeholder="iPhone 15 Pro Max"
                required
                className="w-full px-3.5 py-2.5 bg-surface-card border border-line rounded-xl text-sm text-ink placeholder-ink-subtle focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                Giá niêm yết (VNĐ) <span className="text-status-danger">*</span>
              </label>
              <input
                type="number"
                name="Gia"
                value={formData.Gia}
                onChange={handleChange}
                placeholder="29990000"
                min="1000"
                required
                className="w-full px-3.5 py-2.5 bg-surface-card border border-line rounded-xl text-sm text-ink tabular-nums placeholder-ink-subtle focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 transition-colors"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
              Số lượng tồn kho
            </label>
            <input
              type="number"
              name="TonKho"
              value={formData.TonKho}
              onChange={handleChange}
              min="0"
              className="w-full px-3.5 py-2.5 bg-surface-card border border-line rounded-xl text-sm text-ink tabular-nums placeholder-ink-subtle focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 transition-colors"
            />
          </div>

          {/* Dynamic Multi-Input for Dung Lượng & Màu Sắc */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Dung lượng Tag/Chip Input */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-ink-secondary">
                  Dung lượng
                </label>
                <span className="text-[11px] text-ink-subtle font-medium tabular-nums">
                  {dungLuongList.filter(Boolean).length} lựa chọn
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 p-2 bg-surface-subtle rounded-xl min-h-[46px]">
                {dungLuongList.map((item, idx) => (
                  <div
                    key={idx}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-surface-card border border-line rounded-lg text-xs font-semibold text-ink transition-colors focus-within:ring-2 focus-within:ring-brand-600/15 focus-within:border-brand-600"
                  >
                    <input
                      type="text"
                      value={item}
                      autoFocus={item === ''}
                      onChange={(e) => handleUpdateDungLuong(idx, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddDungLuong();
                        } else if (e.key === 'Backspace' && !item) {
                          e.preventDefault();
                          handleRemoveDungLuong(idx);
                        }
                      }}
                      placeholder="128GB"
                      className="w-16 bg-transparent border-none outline-none text-ink font-semibold text-xs focus:ring-0 p-0 placeholder-ink-subtle"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveDungLuong(idx)}
                      className="text-ink-subtle hover:text-status-danger hover:bg-status-danger-bg p-0.5 rounded transition-colors cursor-pointer"
                      title="Xóa"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={handleAddDungLuong}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-brand-50 hover:bg-brand-100 text-brand-700 border border-brand-200 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Thêm dung lượng</span>
                </button>
              </div>
            </div>

            {/* Màu sắc Tag/Chip Input */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-ink-secondary">
                  Màu sắc
                </label>
                <span className="text-[11px] text-ink-subtle font-medium tabular-nums">
                  {mauSacList.filter(Boolean).length} lựa chọn
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 p-2 bg-surface-subtle rounded-xl min-h-[46px]">
                {mauSacList.map((item, idx) => (
                  <div
                    key={idx}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-surface-card border border-line rounded-lg text-xs font-semibold text-ink transition-colors focus-within:ring-2 focus-within:ring-brand-600/15 focus-within:border-brand-600"
                  >
                    <input
                      type="text"
                      value={item}
                      autoFocus={item === ''}
                      onChange={(e) => handleUpdateMauSac(idx, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddMauSac();
                        } else if (e.key === 'Backspace' && !item) {
                          e.preventDefault();
                          handleRemoveMauSac(idx);
                        }
                      }}
                      placeholder="Titan Tự Nhiên"
                      className="w-20 bg-transparent border-none outline-none text-ink font-semibold text-xs focus:ring-0 p-0 placeholder-ink-subtle"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveMauSac(idx)}
                      className="text-ink-subtle hover:text-status-danger hover:bg-status-danger-bg p-0.5 rounded transition-colors cursor-pointer"
                      title="Xóa"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={handleAddMauSac}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-brand-50 hover:bg-brand-100 text-brand-700 border border-brand-200 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Thêm màu sắc</span>
                </button>
              </div>
            </div>
          </div>

          {/* Upload hình ảnh (Key: 'Anh') */}
          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
              Hình ảnh sản phẩm <span className="text-status-danger">*</span>
            </label>

            {!imagePreview ? (
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-line-strong hover:border-brand-500 rounded-xl p-6 text-center cursor-pointer transition-colors bg-surface-subtle/60 hover:bg-brand-50/40"
              >
                <Upload className="w-7 h-7 text-ink-subtle mx-auto mb-2" aria-hidden="true" />
                <p className="text-xs text-ink-secondary font-medium">Bấm để chọn ảnh sản phẩm từ máy</p>
                <p className="text-[11px] text-ink-subtle mt-1">Hỗ trợ PNG, JPG, WEBP tối đa 10MB</p>
              </div>
            ) : (
              <div className="relative inline-block border border-line rounded-xl p-2 bg-surface-subtle">
                <img
                  src={imagePreview}
                  alt="Preview"
                  className="w-32 h-32 object-cover rounded-lg"
                />
                <button
                  type="button"
                  onClick={handleRemoveImage}
                  aria-label="Xóa ảnh đã chọn"
                  className="absolute -top-2 -right-2 p-1 bg-status-danger hover:bg-status-danger-strong text-white rounded-full shadow-xs transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-secondary mb-1.5">Mô tả sản phẩm</label>
            <textarea
              name="MoTa"
              rows={3}
              value={formData.MoTa}
              onChange={handleChange}
              placeholder="Nhập thông tin mô tả chi tiết về sản phẩm..."
              className="w-full px-3.5 py-2.5 bg-surface-card border border-line rounded-xl text-sm text-ink placeholder-ink-subtle focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 transition-colors resize-y"
            />
          </div>

          {/* Action buttons */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-line-subtle">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2.5 rounded-xl border border-line text-ink-secondary hover:bg-surface-subtle text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-brand-700 hover:bg-brand-800 text-white text-xs font-semibold rounded-xl transition-colors disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Đang tải lên...</span>
                </>
              ) : (
                <span>Lưu sản phẩm</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

export default AdminAddProductModal;
