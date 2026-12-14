import { useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import {
  Truck,
  Plus,
  RefreshCw,
  Search,
  AlertCircle,
  Trash2,
  Edit3,
  Phone,
  Mail,
  MapPin,
  Building2,
  User,
  FileText,
  Check,
  X,
  CheckCircle2,
  XCircle,
  Tag,
} from 'lucide-react';
import api from '../../services/api';
import Pagination from '../../components/common/Pagination';
import ConfirmDeleteModal from '../../components/admin/ConfirmDeleteModal';

const SUPPLIER_PHONE_REGEX = /^0\d{9,10}$/;
const EMAIL_REGEX = /^\S+@\S+\.\S+$/;

const EMPTY_FORM = {
  TenNhaCungCap: '',
  MaSoThue: '',
  NguoiLienHe: '',
  SoDienThoai: '',
  Email: '',
  DiaChi: '',
  TrangThai: 1,
  manufacturerIds: [],
};

const AdminSuppliersPage = () => {
  const [suppliers, setSuppliers] = useState([]);
  const [manufacturers, setManufacturers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters & Pagination
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'active' | 'inactive'
  const [brandFilter, setBrandFilter] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 8;

  // Modal Add / Edit State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  // Modal Delete State
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [supRes, mfgRes] = await Promise.all([
        api.get('/admin/suppliers'),
        api.get('/admin/manufacturers'),
      ]);
      setSuppliers(Array.isArray(supRes.data?.data) ? supRes.data.data : []);
      setManufacturers(Array.isArray(mfgRes.data?.data) ? mfgRes.data.data : []);
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể tải danh sách nhà cung cấp');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Open Create Modal
  const openCreateModal = () => {
    setEditingSupplier(null);
    setForm(EMPTY_FORM);
    setFormErrors({});
    setModalOpen(true);
  };

  // Open Edit Modal
  const openEditModal = (supplier) => {
    const linkedIds = Array.isArray(supplier.manufacturerIds)
      ? supplier.manufacturerIds.map(Number)
      : Array.isArray(supplier.brandIds)
        ? supplier.brandIds.map(Number)
        : [];

    setEditingSupplier(supplier);
    setForm({
      TenNhaCungCap: supplier.TenNhaCungCap || '',
      MaSoThue: supplier.MaSoThue || '',
      NguoiLienHe: supplier.NguoiLienHe || '',
      SoDienThoai: supplier.SoDienThoai || '',
      Email: supplier.Email || '',
      DiaChi: supplier.DiaChi || '',
      TrangThai: Number(supplier.TrangThai) === 1 ? 1 : 0,
      manufacturerIds: linkedIds,
    });
    setFormErrors({});
    setModalOpen(true);
  };

  const closeModal = useCallback(() => {
    if (submitting) return;
    setModalOpen(false);
    setEditingSupplier(null);
    setForm(EMPTY_FORM);
    setFormErrors({});
  }, [submitting]);

  useEffect(() => {
    if (!modalOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) {
        closeModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [modalOpen, submitting, closeModal]);

  // Toggle manufacturer checkbox
  const toggleManufacturer = (mfgId) => {
    const id = Number(mfgId);
    setForm((prev) => {
      const exists = prev.manufacturerIds.includes(id);
      return {
        ...prev,
        manufacturerIds: exists
          ? prev.manufacturerIds.filter((item) => item !== id)
          : [...prev.manufacturerIds, id],
      };
    });
  };

  const handleSelectAllManufacturers = () => {
    setForm((prev) => ({
      ...prev,
      manufacturerIds: manufacturers.map((m) => Number(m.MaNhaSanXuat)),
    }));
  };

  const handleClearAllManufacturers = () => {
    setForm((prev) => ({
      ...prev,
      manufacturerIds: [],
    }));
  };

  // Validate form
  const validateForm = () => {
    const errs = {};
    if (!form.TenNhaCungCap.trim()) {
      errs.TenNhaCungCap = 'Tên nhà cung cấp không được để trống';
    }
    const phone = form.SoDienThoai.trim();
    if (!phone) {
      errs.SoDienThoai = 'Số điện thoại không được để trống';
    } else if (!SUPPLIER_PHONE_REGEX.test(phone)) {
      errs.SoDienThoai = 'Số điện thoại không hợp lệ (gồm 10–11 chữ số, bắt đầu bằng 0)';
    }
    const email = form.Email.trim();
    if (!email) {
      errs.Email = 'Email không được để trống';
    } else if (!EMAIL_REGEX.test(email)) {
      errs.Email = 'Email không đúng định dạng';
    }
    if (!form.DiaChi.trim()) {
      errs.DiaChi = 'Địa chỉ không được để trống';
    }

    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  };

  // Submit Create / Update
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) {
      toast.error('Vui lòng kiểm tra lại các trường thông tin');
      return;
    }

    const payload = {
      TenNhaCungCap: form.TenNhaCungCap.trim(),
      MaSoThue: form.MaSoThue.trim() || null,
      NguoiLienHe: form.NguoiLienHe.trim() || null,
      SoDienThoai: form.SoDienThoai.trim(),
      Email: form.Email.trim(),
      DiaChi: form.DiaChi.trim(),
      TrangThai: Number(form.TrangThai) === 1 ? 1 : 0,
      manufacturerIds: form.manufacturerIds.map(Number),
    };

    try {
      setSubmitting(true);
      if (editingSupplier) {
        const res = await api.put(`/admin/suppliers/${editingSupplier.MaNhaCungCap}`, payload);
        toast.success(res.data?.message || 'Cập nhật nhà cung cấp thành công');
      } else {
        const res = await api.post('/admin/suppliers', payload);
        toast.success(res.data?.message || 'Thêm nhà cung cấp thành công');
      }
      setModalOpen(false);
      setEditingSupplier(null);
      await fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể lưu thông tin nhà cung cấp');
    } finally {
      setSubmitting(false);
    }
  };

  // Delete Supplier
  const handleDeleteSupplier = (supplier) => {
    setDeleteTarget(supplier);
  };

  const handleConfirmDeleteSupplier = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await api.delete(`/admin/suppliers/${deleteTarget.MaNhaCungCap}`);
      toast.success(res.data?.message || 'Xóa nhà cung cấp thành công');
      setDeleteTarget(null);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể xóa nhà cung cấp này');
    } finally {
      setDeleting(false);
    }
  };

  // Filter suppliers
  const filteredSuppliers = useMemo(() => {
    const term = searchTerm.toLowerCase().trim();
    const selectedBrandId = brandFilter !== 'all' ? Number(brandFilter) : null;

    return suppliers.filter((s) => {
      if (statusFilter === 'active' && Number(s.TrangThai) !== 1) return false;
      if (statusFilter === 'inactive' && Number(s.TrangThai) !== 0) return false;

      const brandIds = Array.isArray(s.manufacturerIds)
        ? s.manufacturerIds.map(Number)
        : Array.isArray(s.brandIds)
          ? s.brandIds.map(Number)
          : [];

      if (selectedBrandId && !brandIds.includes(selectedBrandId)) {
        return false;
      }

      if (!term) return true;

      const brandNames = (s.NhaSanXuatPhanPhoi || [])
        .map((b) => b.TenNhaSanXuat || '')
        .join(' ')
        .toLowerCase();

      return (
        (s.TenNhaCungCap || '').toLowerCase().includes(term) ||
        (s.MaSoThue || '').toLowerCase().includes(term) ||
        (s.NguoiLienHe || '').toLowerCase().includes(term) ||
        (s.SoDienThoai || '').toLowerCase().includes(term) ||
        (s.Email || '').toLowerCase().includes(term) ||
        (s.DiaChi || '').toLowerCase().includes(term) ||
        brandNames.includes(term)
      );
    });
  }, [suppliers, searchTerm, statusFilter, brandFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, statusFilter, brandFilter]);

  const totalPages = Math.ceil(filteredSuppliers.length / ITEMS_PER_PAGE) || 1;
  const paginatedSuppliers = useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredSuppliers.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredSuppliers, currentPage]);

  return (
    <div className="max-w-7xl mx-auto w-full space-y-6">
      {/* ── Top Header & Action Bar ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-ink tracking-tight flex items-center gap-2.5">
            <Truck className="w-6 h-6 text-brand-600 shrink-0" aria-hidden="true" />
            <span>Quản lý Nhà cung cấp</span>
          </h2>
          <p className="text-sm text-ink-muted mt-1">
            Quản lý đối tác phân phối và gán thương hiệu để đồng bộ tự động với bộ lọc tạo đơn đặt hàng nhập.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={fetchData}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-surface-card border border-line text-ink-secondary hover:text-ink hover:border-line-strong hover:bg-surface-subtle text-xs font-semibold transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-brand-600' : ''}`} aria-hidden="true" />
            <span>Làm mới</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-700 hover:bg-brand-800 text-white font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Thêm nhà cung cấp</span>
          </button>
        </div>
      </div>

      {/* ── Filter Bar & Table Section ── */}
      <div className="bg-surface-card border border-line rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-line grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6 relative">
            <Search
              className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              placeholder="Tìm theo tên NCC, MST, người liên hệ, SĐT, email hoặc hãng phân phối..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-14 py-2 bg-surface-subtle border border-line rounded-xl text-ink text-sm placeholder-ink-subtle focus:outline-none focus:bg-surface-card focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 transition-colors"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-medium text-ink-muted hover:text-ink px-2 py-1 bg-surface-card hover:bg-surface-hover rounded-lg transition-colors cursor-pointer"
              >
                Xóa
              </button>
            )}
          </div>

          <div className="md:col-span-3">
            <select
              value={brandFilter}
              onChange={(e) => setBrandFilter(e.target.value)}
              className="w-full h-full px-3.5 py-2 bg-surface-subtle border border-line rounded-xl text-sm text-ink-secondary font-medium focus:outline-none focus:bg-surface-card focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 transition-colors cursor-pointer"
            >
              <option value="all">Tất cả thương hiệu phân phối</option>
              {manufacturers.map((m) => (
                <option key={m.MaNhaSanXuat} value={m.MaNhaSanXuat}>
                  {m.TenNhaSanXuat}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full h-full px-3.5 py-2 bg-surface-subtle border border-line rounded-xl text-sm text-ink-secondary font-medium focus:outline-none focus:bg-surface-card focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 transition-colors cursor-pointer"
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="active">Đang hợp tác</option>
              <option value="inactive">Ngừng hợp tác</option>
            </select>
          </div>
        </div>

        {error ? (
          <div className="p-10 text-center space-y-3">
            <AlertCircle className="w-10 h-10 text-status-danger mx-auto" aria-hidden="true" />
            <p className="text-ink font-medium">{error}</p>
            <button
              type="button"
              onClick={fetchData}
              className="px-4 py-2 bg-surface-subtle hover:bg-surface-hover text-ink-secondary rounded-xl text-xs font-semibold cursor-pointer transition-colors"
            >
              Thử lại
            </button>
          </div>
        ) : (
          <div className="w-full overflow-x-auto lg:overflow-x-visible">
            <table className="w-full text-left text-ink-secondary">
              <thead className="bg-surface-subtle/75 text-xs font-semibold text-ink-muted border-b border-line">
                <tr>
                  <th className="pl-5 pr-2.5 py-3.5 w-12 text-center whitespace-nowrap">STT</th>
                  <th className="px-3 py-3.5">Nhà cung cấp</th>
                  <th className="px-3 py-3.5">Liên hệ &amp; Địa chỉ</th>
                  <th className="px-3 py-3.5">Thương hiệu phân phối</th>
                  <th className="px-3 py-3.5 w-36 text-center whitespace-nowrap">Trạng thái</th>
                  <th className="pl-2.5 pr-5 py-3.5 text-center w-24 whitespace-nowrap">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line text-sm">
                {loading ? (
                  Array.from({ length: 4 }).map((_, i) => (
                    <tr key={i} className="animate-pulse">
                      <td className="pl-5 pr-2.5 py-4 text-center">
                        <div className="h-4 bg-surface-subtle rounded w-6 mx-auto" />
                      </td>
                      <td className="px-3 py-4">
                        <div className="h-4 bg-surface-subtle rounded w-44 mb-2" />
                        <div className="h-3 bg-surface-subtle rounded w-28" />
                      </td>
                      <td className="px-3 py-4">
                        <div className="h-3 bg-surface-subtle rounded w-36 mb-2" />
                        <div className="h-3 bg-surface-subtle rounded w-48" />
                      </td>
                      <td className="px-3 py-4">
                        <div className="flex gap-1.5">
                          <div className="h-6 bg-surface-subtle rounded-full w-20" />
                          <div className="h-6 bg-surface-subtle rounded-full w-20" />
                        </div>
                      </td>
                      <td className="px-3 py-4 text-center">
                        <div className="h-6 bg-surface-subtle rounded-full w-24 mx-auto" />
                      </td>
                      <td className="pl-2.5 pr-5 py-4 text-center">
                        <div className="h-8 bg-surface-subtle rounded w-16 mx-auto" />
                      </td>
                    </tr>
                  ))
                ) : filteredSuppliers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-14 text-center text-ink-muted">
                      <Truck className="w-10 h-10 mx-auto mb-2 text-ink-subtle opacity-60" aria-hidden="true" />
                      <p className="font-medium">
                        {searchTerm || statusFilter !== 'all' || brandFilter !== 'all'
                          ? 'Không tìm thấy nhà cung cấp phù hợp với bộ lọc'
                          : 'Chưa có nhà cung cấp nào'}
                      </p>
                    </td>
                  </tr>
                ) : (
                  paginatedSuppliers.map((s, index) => {
                    const brands = Array.isArray(s.NhaSanXuatPhanPhoi) ? s.NhaSanXuatPhanPhoi : [];
                    const isActive = Number(s.TrangThai) === 1;

                    return (
                      <tr key={s.MaNhaCungCap} className="hover:bg-surface-subtle/50 transition-colors">
                        <td className="pl-5 pr-2.5 py-4 text-center font-medium text-ink-subtle tabular-nums align-top text-xs">
                          {(currentPage - 1) * ITEMS_PER_PAGE + index + 1}
                        </td>

                        <td className="px-3 py-4 align-top">
                          <div className="flex items-start gap-2.5">
                            <div className="w-8 h-8 rounded-lg bg-brand-50 text-brand-600 flex items-center justify-center shrink-0 mt-0.5">
                              <Truck className="w-4 h-4" aria-hidden="true" />
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-ink leading-snug">
                                {s.TenNhaCungCap}
                              </p>
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-ink-muted">
                                {s.MaSoThue && (
                                  <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                                    <FileText className="w-3 h-3 text-ink-subtle" aria-hidden="true" />
                                    MST: {s.MaSoThue}
                                  </span>
                                )}
                                {s.NguoiLienHe && (
                                  <span className="inline-flex items-center gap-1">
                                    <User className="w-3 h-3 text-ink-subtle" aria-hidden="true" />
                                    {s.NguoiLienHe}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="px-3 py-4 align-top">
                          <div className="space-y-1 text-xs text-ink-secondary">
                            <p className="flex items-center gap-1.5 font-mono font-medium tabular-nums">
                              <Phone className="w-3.5 h-3.5 text-status-success-strong shrink-0" aria-hidden="true" />
                              <span>{s.SoDienThoai}</span>
                            </p>
                            <p className="flex items-center gap-1.5">
                              <Mail className="w-3.5 h-3.5 text-brand-600 shrink-0" aria-hidden="true" />
                              <span className="truncate max-w-[200px]" title={s.Email}>
                                {s.Email}
                              </span>
                            </p>
                            <p className="flex items-start gap-1.5 text-ink-muted">
                              <MapPin className="w-3.5 h-3.5 text-accent-600 shrink-0 mt-0.5" aria-hidden="true" />
                              <span className="line-clamp-2 max-w-[240px]" title={s.DiaChi}>
                                {s.DiaChi}
                              </span>
                            </p>
                          </div>
                        </td>

                        <td className="px-3 py-4 align-top">
                          {brands.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5 max-w-[260px]">
                              {brands.map((b) => (
                                <span
                                  key={b.MaNhaSanXuat}
                                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-brand-50 text-brand-700"
                                >
                                  <Building2 className="w-3 h-3 text-brand-600 shrink-0" aria-hidden="true" />
                                  <span>{b.TenNhaSanXuat}</span>
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-status-warning-bg text-status-warning-text">
                              <Tag className="w-3 h-3" aria-hidden="true" />
                              <span>Chưa gán hãng</span>
                            </span>
                          )}
                        </td>

                        <td className="px-3 py-4 text-center align-top whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                              isActive
                                ? 'bg-status-success-bg text-status-success-text border-status-success-border'
                                : 'bg-surface-subtle text-ink-muted border-line'
                            }`}
                          >
                            {isActive ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-status-success-strong" aria-hidden="true" />
                            ) : (
                              <XCircle className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
                            )}
                            <span>{isActive ? 'Đang hợp tác' : 'Ngừng hợp tác'}</span>
                          </span>
                          {Number(s.SoTaiKhoanNCC) > 0 && (
                            <p className="text-xs text-ink-subtle tabular-nums mt-1.5">
                              {s.SoTaiKhoanNCC} tài khoản NCC
                            </p>
                          )}
                        </td>

                        <td className="pl-2.5 pr-5 py-4 text-center align-top whitespace-nowrap">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(s)}
                              className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center text-ink-muted hover:text-brand-700 hover:bg-brand-50 rounded-lg transition-colors cursor-pointer"
                              title="Chỉnh sửa nhà cung cấp"
                              aria-label={`Chỉnh sửa ${s.TenNhaCungCap}`}
                            >
                              <Edit3 className="w-4 h-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSupplier(s)}
                              className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center text-ink-muted hover:text-status-danger hover:bg-status-danger-bg rounded-lg transition-colors cursor-pointer"
                              title="Xóa nhà cung cấp"
                              aria-label={`Xóa ${s.TenNhaCungCap}`}
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {filteredSuppliers.length > 0 && (
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={filteredSuppliers.length}
            itemsPerPage={ITEMS_PER_PAGE}
            onPageChange={setCurrentPage}
            className="border-t border-line"
          />
        )}
      </div>

      {/* ── Modal Thêm / Sửa Nhà cung cấp ── */}
      {modalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-ink/55 p-4 animate-backdrop-in"
            role="dialog"
            aria-modal="true"
            onClick={closeModal}
          >
            <div
              className="w-full max-w-2xl bg-surface-card rounded-2xl shadow-modal overflow-hidden flex flex-col max-h-[90vh] animate-modal-in"
              onClick={(e) => e.stopPropagation()}
            >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-line bg-surface-subtle/75 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center shrink-0">
                  <Truck className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="font-display text-base font-bold text-ink">
                    {editingSupplier
                      ? `Chỉnh sửa Nhà cung cấp #${editingSupplier.MaNhaCungCap}`
                      : 'Thêm Nhà cung cấp mới'}
                  </h2>
                  <p className="text-xs text-ink-muted">
                    Cập nhật thông tin đối tác và chọn các thương hiệu được phép phân phối
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeModal}
                disabled={submitting}
                className="p-2 text-ink-subtle hover:text-ink hover:bg-surface-hover rounded-xl transition-colors cursor-pointer"
                aria-label="Đóng hộp thoại"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
              {/* Tên nhà cung cấp */}
              <div>
                <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                  Tên nhà cung cấp <span className="text-status-danger">*</span>
                </label>
                <input
                  type="text"
                  placeholder="Công ty CP Thế Giới Số (Digiworld)"
                  value={form.TenNhaCungCap}
                  onChange={(e) => {
                    setForm((prev) => ({ ...prev, TenNhaCungCap: e.target.value }));
                    if (formErrors.TenNhaCungCap) {
                      setFormErrors((prev) => ({ ...prev, TenNhaCungCap: null }));
                    }
                  }}
                  className={`w-full px-3.5 py-2.5 bg-surface-card border ${
                    formErrors.TenNhaCungCap
                      ? 'border-status-danger focus:ring-status-danger/20'
                      : 'border-line focus:border-brand-600 focus:ring-brand-600/15'
                  } rounded-xl text-ink text-sm font-medium focus:outline-none focus:ring-2 transition-colors`}
                />
                {formErrors.TenNhaCungCap && (
                  <p className="mt-1 text-xs text-status-danger-text font-medium">{formErrors.TenNhaCungCap}</p>
                )}
              </div>

              {/* MST & Người liên hệ */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                    Mã số thuế
                  </label>
                  <input
                    type="text"
                    placeholder="0302861742"
                    value={form.MaSoThue}
                    onChange={(e) => setForm((prev) => ({ ...prev, MaSoThue: e.target.value }))}
                    className="w-full px-3.5 py-2.5 bg-surface-card border border-line focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 rounded-xl text-ink text-sm font-mono tabular-nums focus:outline-none transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                    Người liên hệ
                  </label>
                  <input
                    type="text"
                    placeholder="Nguyễn Minh Tuấn"
                    value={form.NguoiLienHe}
                    onChange={(e) => setForm((prev) => ({ ...prev, NguoiLienHe: e.target.value }))}
                    className="w-full px-3.5 py-2.5 bg-surface-card border border-line focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 rounded-xl text-ink text-sm focus:outline-none transition-colors"
                  />
                </div>
              </div>

              {/* SĐT & Email */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                    Số điện thoại <span className="text-status-danger">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="02839290059 hoặc 0912345678"
                    value={form.SoDienThoai}
                    onChange={(e) => {
                      setForm((prev) => ({ ...prev, SoDienThoai: e.target.value }));
                      if (formErrors.SoDienThoai) {
                        setFormErrors((prev) => ({ ...prev, SoDienThoai: null }));
                      }
                    }}
                    className={`w-full px-3.5 py-2.5 bg-surface-card border ${
                      formErrors.SoDienThoai
                        ? 'border-status-danger focus:ring-status-danger/20'
                        : 'border-line focus:border-brand-600 focus:ring-brand-600/15'
                    } rounded-xl text-ink text-sm font-mono tabular-nums focus:outline-none focus:ring-2 transition-colors`}
                  />
                  {formErrors.SoDienThoai && (
                    <p className="mt-1 text-xs text-status-danger-text font-medium">{formErrors.SoDienThoai}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                    Email liên hệ <span className="text-status-danger">*</span>
                  </label>
                  <input
                    type="email"
                    placeholder="kinhdoanh@supplier.com.vn"
                    value={form.Email}
                    onChange={(e) => {
                      setForm((prev) => ({ ...prev, Email: e.target.value }));
                      if (formErrors.Email) {
                        setFormErrors((prev) => ({ ...prev, Email: null }));
                      }
                    }}
                    className={`w-full px-3.5 py-2.5 bg-surface-card border ${
                      formErrors.Email
                        ? 'border-status-danger focus:ring-status-danger/20'
                        : 'border-line focus:border-brand-600 focus:ring-brand-600/15'
                    } rounded-xl text-ink text-sm focus:outline-none focus:ring-2 transition-colors`}
                  />
                  {formErrors.Email && (
                    <p className="mt-1 text-xs text-status-danger-text font-medium">{formErrors.Email}</p>
                  )}
                </div>
              </div>

              {/* Địa chỉ */}
              <div>
                <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                  Địa chỉ <span className="text-status-danger">*</span>
                </label>
                <textarea
                  rows={2}
                  placeholder="Nhập địa chỉ trụ sở / kho phân phối..."
                  value={form.DiaChi}
                  onChange={(e) => {
                    setForm((prev) => ({ ...prev, DiaChi: e.target.value }));
                    if (formErrors.DiaChi) {
                      setFormErrors((prev) => ({ ...prev, DiaChi: null }));
                    }
                  }}
                  className={`w-full px-3.5 py-2.5 bg-surface-card border ${
                    formErrors.DiaChi
                      ? 'border-status-danger focus:ring-status-danger/20'
                      : 'border-line focus:border-brand-600 focus:ring-brand-600/15'
                  } rounded-xl text-ink text-sm focus:outline-none focus:ring-2 transition-colors resize-none`}
                />
                {formErrors.DiaChi && (
                  <p className="mt-1 text-xs text-status-danger-text font-medium">{formErrors.DiaChi}</p>
                )}
              </div>

              {/* Trạng thái hợp tác */}
              <div>
                <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                  Trạng thái hợp tác
                </label>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, TrangThai: 1 }))}
                    className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                      Number(form.TrangThai) === 1
                        ? 'bg-status-success-bg border-status-success-border text-status-success-text'
                        : 'bg-surface-card border-line text-ink-secondary hover:bg-surface-subtle'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    <span>Đang hợp tác</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, TrangThai: 0 }))}
                    className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                      Number(form.TrangThai) === 0
                        ? 'bg-surface-subtle border-line-strong text-ink'
                        : 'bg-surface-card border-line text-ink-secondary hover:bg-surface-subtle'
                    }`}
                  >
                    <XCircle className="w-4 h-4" aria-hidden="true" />
                    <span>Ngừng hợp tác</span>
                  </button>
                </div>
              </div>

              {/* ── Khu vực checkbox: Thương hiệu / Nhà sản xuất phân phối (flat tonal panel) ── */}
              <div className="rounded-xl bg-surface-subtle/75 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-ink flex items-center gap-1.5">
                      <Building2 className="w-4 h-4 text-brand-600" aria-hidden="true" />
                      <span>Thương hiệu / Nhà sản xuất phân phối</span>
                    </h3>
                    <p className="text-xs text-ink-muted mt-0.5 tabular-nums">
                      Đã chọn{' '}
                      <strong className="text-brand-700">{form.manufacturerIds.length}</strong> /{' '}
                      {manufacturers.length} hãng — Tự động đồng bộ vào bộ lọc tạo đơn đặt hàng PO.
                    </p>
                  </div>
                  {manufacturers.length > 0 && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleSelectAllManufacturers}
                        className="text-xs font-semibold text-brand-700 hover:text-brand-800 px-2.5 py-1 rounded-lg bg-brand-50 hover:bg-brand-100 transition-colors cursor-pointer"
                      >
                        Chọn tất cả
                      </button>
                      {form.manufacturerIds.length > 0 && (
                        <button
                          type="button"
                          onClick={handleClearAllManufacturers}
                          className="text-xs font-semibold text-ink-secondary hover:text-ink px-2.5 py-1 rounded-lg bg-surface-card border border-line hover:bg-surface-hover transition-colors cursor-pointer"
                        >
                          Bỏ chọn
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {manufacturers.length === 0 ? (
                  <p className="text-xs text-ink-subtle italic py-2">
                    Chưa có Nhà sản xuất nào trong hệ thống. Hãy thêm Nhà sản xuất trước.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-52 overflow-y-auto pr-1">
                    {manufacturers.map((mfg) => {
                      const mfgId = Number(mfg.MaNhaSanXuat);
                      const checked = form.manufacturerIds.includes(mfgId);
                      return (
                        <label
                          key={mfgId}
                          className={`flex items-center gap-3 p-3 rounded-xl border transition-colors cursor-pointer select-none ${
                            checked
                              ? 'bg-brand-50 border-brand-600 text-brand-800'
                              : 'bg-surface-card border-line text-ink-secondary hover:border-line-strong'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleManufacturer(mfgId)}
                            className="sr-only"
                          />
                          <div
                            className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                              checked
                                ? 'bg-brand-700 border-brand-700 text-white'
                                : 'bg-surface-card border-line-strong'
                            }`}
                          >
                            {checked && <Check className="w-3.5 h-3.5 stroke-[3]" aria-hidden="true" />}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-ink truncate">{mfg.TenNhaSanXuat}</p>
                            {mfg.Email && (
                              <p className="text-xs text-ink-muted truncate">{mfg.Email}</p>
                            )}
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Modal Footer Actions */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-line">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl border border-line bg-surface-card text-ink-secondary hover:bg-surface-subtle text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>Đang lưu...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" aria-hidden="true" />
                      <span>{editingSupplier ? 'Lưu thay đổi' : 'Thêm nhà cung cấp'}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      <ConfirmDeleteModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDeleteSupplier}
        title="Xác nhận xóa nhà cung cấp"
        itemLabel="nhà cung cấp"
        itemName={deleteTarget?.TenNhaCungCap || ''}
        loading={deleting}
      />
    </div>
  );
};

export default AdminSuppliersPage;
