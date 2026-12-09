import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  MapPin,
  Plus,
  Edit2,
  Trash2,
  CheckCircle2,
  Home,
  Building2,
  Phone,
} from 'lucide-react';
import toast from 'react-hot-toast';
import addressService from '../../services/addressService';
import AddressModal from '../../components/user/AddressModal';
import DeleteConfirmModal from '../../components/user/DeleteConfirmModal';

/**
 * AddressPage — Trang Sổ Địa Chỉ người dùng, tích hợp trong AccountLayout (/user/addresses).
 * Giữ nguyên toàn bộ API quản lý địa chỉ (getAddresses, createAddress, updateAddress, deleteAddress)
 * và Modal chọn 3 cấp hành chính (Tỉnh/Thành -> Quận/Huyện -> Phường/Xã).
 */
const AddressPage = () => {
  const { user } = useAuth();

  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Trạng thái Drawer
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState(null);

  // Trạng thái Modal xác nhận xóa
  const [deletingAddress, setDeletingAddress] = useState(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  // Tải danh sách địa chỉ từ backend
  const fetchAddressList = useCallback(async () => {
    try {
      setLoading(true);
      const res = await addressService.getAddresses();
      if (res && res.success) {
        setAddresses(res.data || []);
      } else {
        setAddresses([]);
      }
    } catch (error) {
      console.error('Lỗi khi tải danh sách địa chỉ:', error);
      toast.error('Không thể tải sổ địa chỉ. Vui lòng thử lại sau!');
      setAddresses([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAddressList();
  }, [fetchAddressList]);

  // Mở Drawer thêm mới
  const handleOpenAddDrawer = () => {
    setEditingAddress(null);
    setIsDrawerOpen(true);
  };

  // Mở Drawer chỉnh sửa
  const handleOpenEditDrawer = (addr) => {
    setEditingAddress(addr);
    setIsDrawerOpen(true);
  };

  // Đóng Drawer
  const handleCloseDrawer = () => {
    if (!isSubmitting) {
      setIsDrawerOpen(false);
      setEditingAddress(null);
    }
  };

  // Xử lý submit thêm mới / cập nhật địa chỉ từ Drawer
  const handleDrawerSubmit = async (payload, editId) => {
    try {
      setIsSubmitting(true);
      if (editId) {
        const res = await addressService.updateAddress(editId, payload);
        if (res && res.success) {
          toast.success('Cập nhật địa chỉ thành công!');
        } else {
          toast.success('Đã cập nhật địa chỉ');
        }
      } else {
        const res = await addressService.createAddress(payload);
        if (res && res.success) {
          toast.success('Thêm mới địa chỉ thành công!');
        } else {
          toast.success('Đã thêm mới địa chỉ');
        }
      }
      setIsDrawerOpen(false);
      setEditingAddress(null);
      await fetchAddressList();
    } catch (error) {
      console.error('Lỗi khi lưu địa chỉ:', error);
      const msg = error.response?.data?.message || 'Có lỗi xảy ra khi lưu địa chỉ';
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Nhấn nút [Xóa] trên Card -> Mở modal xác nhận
  const handleDeleteClick = (addr) => {
    if (addr.LaMacDinh === 1 || addr.LaMacDinh === true) {
      toast.error('Không thể xóa địa chỉ mặc định!');
      return;
    }
    setDeletingAddress(addr);
    setIsDeleteModalOpen(true);
  };

  // Xác nhận xóa địa chỉ
  const handleConfirmDelete = async () => {
    if (!deletingAddress) return;
    try {
      const res = await addressService.deleteAddress(deletingAddress.MaDiaChi);
      if (res && res.success) {
        toast.success('Đã xóa địa chỉ thành công!');
      } else {
        toast.success('Xóa địa chỉ thành công');
      }
      setIsDeleteModalOpen(false);
      setDeletingAddress(null);
      await fetchAddressList();
    } catch (error) {
      console.error('Lỗi khi xóa địa chỉ:', error);
      const msg = error.response?.data?.message || 'Không thể xóa địa chỉ này';
      toast.error(msg);
    }
  };

  // Helper render icon cho loại địa chỉ
  const renderAddressTypeIcon = (typeName = '') => {
    const lower = typeName.toLowerCase();
    if (lower.includes('nhà') || lower.includes('home') || lower.includes('chung cư')) {
      return <Home className="w-4 h-4 text-brand-700" aria-hidden="true" />;
    }
    if (lower.includes('cơ quan') || lower.includes('văn phòng') || lower.includes('công ty')) {
      return <Building2 className="w-4 h-4 text-brand-700" aria-hidden="true" />;
    }
    return <MapPin className="w-4 h-4 text-brand-700" aria-hidden="true" />;
  };

  return (
    <div className="space-y-5">
      {/* ── 1. HEADER TRANG: Tiêu đề + Bộ đếm + Nút Thêm địa chỉ mới ── */}
      <div className="bg-surface-card rounded-2xl border border-line p-5 sm:p-6 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center flex-wrap gap-2.5">
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-ink tracking-tight">
              Sổ địa chỉ
            </h1>
            {!loading && (
              <span className="inline-flex items-center text-xs font-semibold px-2.5 py-0.5 rounded-full bg-canvas text-ink-secondary border border-line tabular-nums">
                {addresses.length} địa chỉ
              </span>
            )}
          </div>
          <p className="text-sm text-ink-secondary mt-1">
            Quản lý địa chỉ nhận hàng để đặt mua và thanh toán nhanh hơn.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenAddDrawer}
          className="inline-flex items-center justify-center gap-2 h-11 px-5 bg-brand-700 hover:bg-brand-800 active:scale-[0.99] text-white text-sm font-semibold rounded-xl shadow-sm transition-all duration-300 ease-smooth cursor-pointer shrink-0 w-full sm:w-auto whitespace-nowrap"
        >
          <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Thêm địa chỉ mới</span>
        </button>
      </div>

      {/* ── 2. DANH SÁCH CARD ĐỊA CHỈ ── */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="bg-surface-card rounded-2xl border border-line p-5 sm:p-6 animate-pulse space-y-3"
            >
              <div className="flex items-center justify-between gap-4">
                <div className="h-5 w-32 bg-canvas rounded-lg" />
                <div className="h-8 w-24 bg-canvas rounded-xl" />
              </div>
              <div className="h-4 w-56 bg-canvas rounded-md" />
              <div className="h-4 w-3/4 bg-canvas rounded-md" />
            </div>
          ))}
        </div>
      ) : addresses.length === 0 ? (
        <div className="bg-surface-card rounded-2xl border border-line p-10 sm:p-14 text-center shadow-card">
          <div className="w-14 h-14 rounded-2xl bg-brand-50 text-brand-700 border border-brand-200 flex items-center justify-center mx-auto mb-4">
            <MapPin className="w-7 h-7" aria-hidden="true" />
          </div>
          <h2 className="font-display text-lg font-bold text-ink">Chưa có địa chỉ nào</h2>
          <p className="text-sm text-ink-secondary mt-1.5 mb-6 max-w-md mx-auto leading-relaxed">
            Thêm địa chỉ giao nhận đầu tiên để chọn nơi nhận nhanh chóng trong bước thanh toán tại SmartZone.
          </p>
          <button
            type="button"
            onClick={handleOpenAddDrawer}
            className="inline-flex items-center justify-center gap-2 h-11 px-6 bg-brand-700 hover:bg-brand-800 text-white text-sm font-semibold rounded-xl transition-all duration-300 ease-smooth cursor-pointer shadow-sm"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Thêm địa chỉ mới</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3.5">
          {addresses.map((item) => {
            const isDefault = item.LaMacDinh === 1 || item.LaMacDinh === true;
            const recipientName =
              item.TenNguoiNhan || user?.HoTen || user?.TaiKhoan || 'Người nhận';
            const recipientPhone =
              item.SoDienThoai || user?.SoDienThoai || 'Chưa cập nhật SĐT';
            const addressParts = [item.DiaChiNha, item.PhuongXa, item.QuanHuyen, item.TinhThanh].filter(Boolean);
            const fullAddress = addressParts.join(', ') || 'Chưa cập nhật địa chỉ chi tiết';

            return (
              <article
                key={item.MaDiaChi}
                className={`rounded-2xl border p-5 sm:p-6 transition-all duration-300 ease-smooth ${
                  isDefault
                    ? 'bg-surface-card border-brand-400 shadow-card'
                    : 'bg-surface-card border-line hover:border-line-strong shadow-xs'
                }`}
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  {/* Nội dung địa chỉ */}
                  <div className="space-y-3 flex-1 min-w-0">
                    {/* Hàng 1: Loại địa chỉ + Huy hiệu Mặc định */}
                    <div className="flex items-center flex-wrap gap-2">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-brand-50 text-brand-700 text-xs font-bold border border-brand-100">
                        {renderAddressTypeIcon(item.TenGoiNho)}
                        <span>{item.TenGoiNho || 'Nhà riêng'}</span>
                      </span>

                      {isDefault && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-status-success-bg text-status-success-text border border-status-success-border">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>Mặc định</span>
                        </span>
                      )}
                    </div>

                    {/* Hàng 2: Họ tên | Số điện thoại */}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                      <span className="font-display font-bold text-ink text-base leading-snug">
                        {recipientName}
                      </span>
                      <span
                        className="hidden sm:inline-block h-4 w-px bg-line-strong"
                        aria-hidden="true"
                      />
                      <span className="inline-flex items-center gap-1.5 text-ink-secondary font-medium tabular-nums">
                        <Phone className="w-3.5 h-3.5 text-ink-muted shrink-0" aria-hidden="true" />
                        <span>{recipientPhone}</span>
                      </span>
                    </div>

                    {/* Hàng 3: Địa chỉ chi tiết */}
                    <div className="flex items-start gap-2 text-sm text-ink-secondary leading-relaxed">
                      <MapPin
                        className="w-4 h-4 text-ink-muted shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <p className="break-words">{fullAddress}</p>
                    </div>
                  </div>

                  {/* Cụm nút thao tác */}
                  <div className="flex flex-wrap items-center justify-end gap-2 shrink-0 pt-3.5 md:pt-0 border-t md:border-t-0 border-line-subtle w-full md:w-auto">
                    <button
                      type="button"
                      onClick={() => handleOpenEditDrawer(item)}
                      className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl border border-line bg-surface-card text-ink-secondary hover:text-brand-700 hover:border-brand-300 hover:bg-brand-50/50 text-xs font-semibold transition-all duration-300 ease-smooth cursor-pointer whitespace-nowrap"
                      title="Chỉnh sửa địa chỉ này"
                    >
                      <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Sửa</span>
                    </button>

                    {!isDefault && (
                      <button
                        type="button"
                        onClick={() => handleDeleteClick(item)}
                        className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl border border-status-danger-border bg-surface-card text-status-danger-text hover:bg-status-danger-bg text-xs font-semibold transition-all duration-300 ease-smooth cursor-pointer whitespace-nowrap"
                        title="Xóa địa chỉ này"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Xóa</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* ── MODAL THÊM / SỬA ĐỊA CHỈ (3 CẤP HÀNH CHÍNH) ── */}
      <AddressModal
        isOpen={isDrawerOpen}
        onClose={handleCloseDrawer}
        onSubmit={handleDrawerSubmit}
        initialData={editingAddress}
        isSubmitting={isSubmitting}
      />

      {/* ── MODAL XÁC NHẬN XÓA ĐỊA CHỈ ── */}
      <DeleteConfirmModal
        isOpen={isDeleteModalOpen}
        onClose={() => {
          setIsDeleteModalOpen(false);
          setDeletingAddress(null);
        }}
        onConfirm={handleConfirmDelete}
        title="Xác nhận xóa địa chỉ"
        message={
          deletingAddress
            ? `Bạn có chắc chắn muốn xóa địa chỉ "${deletingAddress.TenGoiNho || 'này'}" (${[deletingAddress.DiaChiNha, deletingAddress.PhuongXa, deletingAddress.QuanHuyen, deletingAddress.TinhThanh].filter(Boolean).join(', ')}) không?`
            : 'Bạn có chắc chắn muốn xóa địa chỉ này không?'
        }
      />
    </div>
  );
};

export default AddressPage;
