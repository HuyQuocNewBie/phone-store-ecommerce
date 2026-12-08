import { useState, useEffect, useCallback, useMemo } from 'react';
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

  const closeModal = () => {
    if (submitting) return;
    setModalOpen(false);
    setEditingSupplier(null);
    setForm(EMPTY_FORM);
    setFormErrors({});
  };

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
    <div className="flex-1 p-6 space-y-6 overflow-auto">
      {/* ── Top Action Bar ── */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-slate-500">
          Quản lý đối tác phân phối và gán thương hiệu để đồng bộ tự động với bộ lọc tạo đơn đặt hàng nhập (PO).
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={fetchData}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-slate-800 hover:border-slate-300 hover:bg-slate-50 text-xs font-medium transition-all shadow-sm cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Làm mới
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-violet-600 text-white font-semibold text-xs shadow-lg shadow-sky-500/20 hover:brightness-110 active:scale-95 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Thêm nhà cung cấp
          </button>
        </div>
      </div>

      {/* ── Filter Bar ── */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-6 flex items-center gap-3 bg-white border border-slate-200 rounded-2xl px-3.5 py-2.5 shadow-sm">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            placeholder="Tìm theo tên NCC, MST, người liên hệ, SĐT, email hoặc hãng phân phối..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="flex-1 bg-transparent border-none text-slate-700 text-sm focus:outline-none placeholder-slate-400"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="text-xs text-slate-400 hover:text-slate-600 px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
            >
              Xóa
            </button>
          )}
        </div>

        <div className="md:col-span-3">
          <select
            value={brandFilter}
            onChange={(e) => setBrandFilter(e.target.value)}
            className="w-full h-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-2xl text-sm text-slate-700 font-medium focus:outline-none focus:border-sky-500 shadow-sm"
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
            className="w-full h-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-2xl text-sm text-slate-700 font-medium focus:outline-none focus:border-sky-500 shadow-sm"
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="active">Đang hợp tác</option>
            <option value="inactive">Ngừng hợp tác</option>
          </select>
        </div>
      </div>

      {/* ── Table Section ── */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
        {error ? (
          <div className="p-8 text-center space-y-3">
            <AlertCircle className="w-10 h-10 text-rose-400 mx-auto" />
            <p className="text-slate-700 font-medium">{error}</p>
            <button
              type="button"
              onClick={fetchData}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold"
            >
              Thử lại
            </button>
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <table className="w-full text-left text-slate-700">
              <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-200">
                <tr>
                  <th className="px-5 py-4 w-14 text-center">STT</th>
                  <th className="px-5 py-4">Nhà cung cấp</th>
                  <th className="px-5 py-4">Liên hệ & Địa chỉ</th>
                  <th className="px-5 py-4">Thương hiệu phân phối</th>
                  <th className="px-5 py-4 w-36 text-center">Trạng thái</th>
                  <th className="px-5 py-4 text-center w-28">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {loading ? (
                  Array.from({ length: 4 }).map((_, i) => (
                    <tr key={i} className="animate-pulse">
                      <td className="px-5 py-4 text-center">
                        <div className="h-4 bg-slate-100 rounded w-6 mx-auto" />
                      </td>
                      <td className="px-5 py-4">
                        <div className="h-4 bg-slate-100 rounded w-44 mb-2" />
                        <div className="h-3 bg-slate-100 rounded w-28" />
                      </td>
                      <td className="px-5 py-4">
                        <div className="h-3 bg-slate-100 rounded w-36 mb-2" />
                        <div className="h-3 bg-slate-100 rounded w-48" />
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex gap-1.5">
                          <div className="h-6 bg-slate-100 rounded-full w-20" />
                          <div className="h-6 bg-slate-100 rounded-full w-20" />
                        </div>
                      </td>
                      <td className="px-5 py-4 text-center">
                        <div className="h-6 bg-slate-100 rounded-full w-24 mx-auto" />
                      </td>
                      <td className="px-5 py-4 text-center">
                        <div className="h-8 bg-slate-100 rounded w-16 mx-auto" />
                      </td>
                    </tr>
                  ))
                ) : filteredSuppliers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-slate-400">
                      <Truck className="w-10 h-10 mx-auto mb-2 opacity-40" />
                      {searchTerm || statusFilter !== 'all' || brandFilter !== 'all'
                        ? 'Không tìm thấy nhà cung cấp phù hợp với bộ lọc'
                        : 'Chưa có nhà cung cấp nào'}
                    </td>
                  </tr>
                ) : (
                  paginatedSuppliers.map((s, index) => {
                    const brands = Array.isArray(s.NhaSanXuatPhanPhoi) ? s.NhaSanXuatPhanPhoi : [];
                    const isActive = Number(s.TrangThai) === 1;

                    return (
                      <tr key={s.MaNhaCungCap} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-5 py-4 text-center font-medium text-slate-400 align-top">
                          {(currentPage - 1) * ITEMS_PER_PAGE + index + 1}
                        </td>

                        <td className="px-5 py-4 align-top">
                          <div className="flex items-start gap-2.5">
                            <div className="w-8 h-8 rounded-xl bg-sky-50 border border-sky-100 text-sky-600 flex items-center justify-center shrink-0 mt-0.5">
                              <Truck className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-slate-800 leading-snug">
                                {s.TenNhaCungCap}
                              </p>
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-slate-500">
                                {s.MaSoThue && (
                                  <span className="inline-flex items-center gap-1 font-mono">
                                    <FileText className="w-3 h-3 text-slate-400" />
                                    MST: {s.MaSoThue}
                                  </span>
                                )}
                                {s.NguoiLienHe && (
                                  <span className="inline-flex items-center gap-1">
                                    <User className="w-3 h-3 text-slate-400" />
                                    {s.NguoiLienHe}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="px-5 py-4 align-top">
                          <div className="space-y-1 text-xs text-slate-600">
                            <p className="flex items-center gap-1.5 font-mono font-medium">
                              <Phone className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                              {s.SoDienThoai}
                            </p>
                            <p className="flex items-center gap-1.5">
                              <Mail className="w-3.5 h-3.5 text-violet-500 shrink-0" />
                              <span className="truncate max-w-[220px]" title={s.Email}>
                                {s.Email}
                              </span>
                            </p>
                            <p className="flex items-start gap-1.5 text-slate-500">
                              <MapPin className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                              <span className="line-clamp-2 max-w-[260px]" title={s.DiaChi}>
                                {s.DiaChi}
                              </span>
                            </p>
                          </div>
                        </td>

                        <td className="px-5 py-4 align-top">
                          {brands.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5 max-w-[280px]">
                              {brands.map((b) => (
                                <span
                                  key={b.MaNhaSanXuat}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-sky-50 text-sky-700 border border-sky-200/80"
                                >
                                  <Building2 className="w-3 h-3 text-sky-500 shrink-0" />
                                  {b.TenNhaSanXuat}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200/80">
                              <Tag className="w-3 h-3" />
                              Chưa gán hãng
                            </span>
                          )}
                        </td>

                        <td className="px-5 py-4 text-center align-top">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                              isActive
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}
                          >
                            {isActive ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                            ) : (
                              <XCircle className="w-3.5 h-3.5 text-slate-400" />
                            )}
                            {isActive ? 'Đang hợp tác' : 'Ngừng hợp tác'}
                          </span>
                          {Number(s.SoTaiKhoanNCC) > 0 && (
                            <p className="text-[11px] text-slate-400 mt-1.5">
                              {s.SoTaiKhoanNCC} tài khoản NCC
                            </p>
                          )}
                        </td>

                        <td className="px-5 py-4 text-center align-top">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(s)}
                              className="p-2 min-w-[38px] min-h-[38px] flex items-center justify-center text-slate-400 hover:text-sky-600 hover:bg-sky-50 rounded-lg border border-slate-200 hover:border-sky-200 transition-colors cursor-pointer"
                              title="Chỉnh sửa nhà cung cấp"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSupplier(s)}
                              className="p-2 min-w-[38px] min-h-[38px] flex items-center justify-center text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-lg border border-slate-200 hover:border-rose-200 transition-colors cursor-pointer"
                              title="Xóa nhà cung cấp"
                            >
                              <Trash2 className="w-4 h-4" />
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
            className="border-t border-slate-200"
          />
        )}
      </div>

      {/* ── Modal Thêm / Sửa Nhà cung cấp ── */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          onClick={closeModal}
        >
          <div
            className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50/70">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-sky-100 text-sky-600 flex items-center justify-center">
                  <Truck className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    {editingSupplier
                      ? `Chỉnh sửa Nhà cung cấp #${editingSupplier.MaNhaCungCap}`
                      : 'Thêm Nhà cung cấp mới'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Cập nhật thông tin đối tác và chọn các thương hiệu được phép phân phối
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeModal}
                disabled={submitting}
                className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
              {/* Tên nhà cung cấp */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Tên nhà cung cấp <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="VD: Công ty CP Thế Giới Số (Digiworld)"
                  value={form.TenNhaCungCap}
                  onChange={(e) => {
                    setForm((prev) => ({ ...prev, TenNhaCungCap: e.target.value }));
                    if (formErrors.TenNhaCungCap) {
                      setFormErrors((prev) => ({ ...prev, TenNhaCungCap: null }));
                    }
                  }}
                  className={`w-full px-3.5 py-2.5 bg-white border ${
                    formErrors.TenNhaCungCap
                      ? 'border-rose-400 focus:ring-rose-500/20'
                      : 'border-slate-200 focus:border-sky-500 focus:ring-sky-500/20'
                  } rounded-xl text-slate-800 text-sm font-medium focus:outline-none focus:ring-2 transition-all`}
                />
                {formErrors.TenNhaCungCap && (
                  <p className="mt-1 text-xs text-rose-500 font-medium">{formErrors.TenNhaCungCap}</p>
                )}
              </div>

              {/* MST & Người liên hệ */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Mã số thuế
                  </label>
                  <input
                    type="text"
                    placeholder="VD: 0302861742"
                    value={form.MaSoThue}
                    onChange={(e) => setForm((prev) => ({ ...prev, MaSoThue: e.target.value }))}
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 rounded-xl text-slate-800 text-sm font-mono focus:outline-none transition-all"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Người liên hệ
                  </label>
                  <input
                    type="text"
                    placeholder="VD: Nguyễn Minh Tuấn"
                    value={form.NguoiLienHe}
                    onChange={(e) => setForm((prev) => ({ ...prev, NguoiLienHe: e.target.value }))}
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-200 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 rounded-xl text-slate-800 text-sm focus:outline-none transition-all"
                  />
                </div>
              </div>

              {/* SĐT & Email */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Số điện thoại <span className="text-rose-500">*</span>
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
                    className={`w-full px-3.5 py-2.5 bg-white border ${
                      formErrors.SoDienThoai
                        ? 'border-rose-400 focus:ring-rose-500/20'
                        : 'border-slate-200 focus:border-sky-500 focus:ring-sky-500/20'
                    } rounded-xl text-slate-800 text-sm font-mono focus:outline-none focus:ring-2 transition-all`}
                  />
                  {formErrors.SoDienThoai && (
                    <p className="mt-1 text-xs text-rose-500 font-medium">{formErrors.SoDienThoai}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Email liên hệ <span className="text-rose-500">*</span>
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
                    className={`w-full px-3.5 py-2.5 bg-white border ${
                      formErrors.Email
                        ? 'border-rose-400 focus:ring-rose-500/20'
                        : 'border-slate-200 focus:border-sky-500 focus:ring-sky-500/20'
                    } rounded-xl text-slate-800 text-sm focus:outline-none focus:ring-2 transition-all`}
                  />
                  {formErrors.Email && (
                    <p className="mt-1 text-xs text-rose-500 font-medium">{formErrors.Email}</p>
                  )}
                </div>
              </div>

              {/* Địa chỉ */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Địa chỉ <span className="text-rose-500">*</span>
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
                  className={`w-full px-3.5 py-2.5 bg-white border ${
                    formErrors.DiaChi
                      ? 'border-rose-400 focus:ring-rose-500/20'
                      : 'border-slate-200 focus:border-sky-500 focus:ring-sky-500/20'
                  } rounded-xl text-slate-800 text-sm focus:outline-none focus:ring-2 transition-all resize-none`}
                />
                {formErrors.DiaChi && (
                  <p className="mt-1 text-xs text-rose-500 font-medium">{formErrors.DiaChi}</p>
                )}
              </div>

              {/* Trạng thái hợp tác */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Trạng thái hợp tác
                </label>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, TrangThai: 1 }))}
                    className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                      Number(form.TrangThai) === 1
                        ? 'bg-emerald-50 border-emerald-400 text-emerald-700 ring-2 ring-emerald-500/15'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Đang hợp tác
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, TrangThai: 0 }))}
                    className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                      Number(form.TrangThai) === 0
                        ? 'bg-slate-100 border-slate-400 text-slate-800 ring-2 ring-slate-400/20'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <XCircle className="w-4 h-4" />
                    Ngừng hợp tác
                  </button>
                </div>
              </div>

              {/* ── Khu vực checkbox: Thương hiệu / Nhà sản xuất phân phối ── */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                      <Building2 className="w-4 h-4 text-sky-600" />
                      Thương hiệu / Nhà sản xuất phân phối
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Đã chọn{' '}
                      <strong className="text-sky-600">{form.manufacturerIds.length}</strong> /{' '}
                      {manufacturers.length} hãng — Tự động đồng bộ vào bộ lọc tạo đơn đặt hàng PO.
                    </p>
                  </div>
                  {manufacturers.length > 0 && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleSelectAllManufacturers}
                        className="text-[11px] font-semibold text-sky-600 hover:text-sky-700 px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 transition-colors cursor-pointer"
                      >
                        Chọn tất cả
                      </button>
                      {form.manufacturerIds.length > 0 && (
                        <button
                          type="button"
                          onClick={handleClearAllManufacturers}
                          className="text-[11px] font-semibold text-slate-500 hover:text-slate-700 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 transition-colors cursor-pointer"
                        >
                          Bỏ chọn
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {manufacturers.length === 0 ? (
                  <p className="text-xs text-slate-400 italic py-2">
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
                          className={`flex items-center gap-3 p-3 rounded-xl border transition-all cursor-pointer select-none ${
                            checked
                              ? 'bg-sky-50 border-sky-400 text-sky-900 shadow-xs'
                              : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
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
                                ? 'bg-sky-600 border-sky-600 text-white'
                                : 'bg-white border-slate-300'
                            }`}
                          >
                            {checked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold truncate">{mfg.TenNhaSanXuat}</p>
                            {mfg.Email && (
                              <p className="text-[11px] text-slate-500 truncate">{mfg.Email}</p>
                            )}
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Modal Footer Actions */}
              <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={submitting}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-violet-600 hover:brightness-110 text-white text-xs font-semibold shadow-lg shadow-sky-500/20 transition-all disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      Đang lưu...
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      {editingSupplier ? 'Lưu thay đổi' : 'Thêm nhà cung cấp'}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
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
