import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Building2, Truck, Plus, RefreshCw, Search, AlertCircle,
  Trash2, Edit3, Phone, Mail, MapPin
} from 'lucide-react';
import api from '../../../services/api';
import Pagination from '../../../components/common/Pagination';
import ConfirmDeleteModal from '../../../components/admin/ConfirmDeleteModal';

const ManufacturerListPage = () => {
  const navigate = useNavigate();
  const [manufacturers, setManufacturers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const ITEMS_PER_PAGE = 4;

  // Fetch Manufacturers
  const fetchManufacturers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/admin/manufacturers');
      setManufacturers(res.data?.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể tải danh sách nhà sản xuất');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchManufacturers();
  }, [fetchManufacturers]);

  // Delete Manufacturer
  const handleDeleteManufacturer = (m) => {
    setDeleteTarget(m);
  };

  const handleConfirmDeleteManufacturer = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await api.delete(`/admin/manufacturers/${deleteTarget.MaNhaSanXuat}`);
      toast.success(res.data?.message || 'Xóa nhà sản xuất thành công', { id: `mfg-delete-${deleteTarget.MaNhaSanXuat}` });
      setDeleteTarget(null);
      fetchManufacturers();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể xóa nhà sản xuất này', { id: `mfg-delete-err-${deleteTarget.MaNhaSanXuat}` });
    } finally {
      setDeleting(false);
    }
  };

  // Filter list
  const filteredManufacturers = useMemo(() => {
    const term = searchTerm.toLowerCase().trim();
    return manufacturers.filter((m) => {
      const supplierNames = (m.NhaCungCapPhanPhoi || [])
        .map((s) => s.TenNhaCungCap || '')
        .join(' ')
        .toLowerCase();
      return (
        (m.TenNhaSanXuat || '').toLowerCase().includes(term) ||
        (m.Email || '').toLowerCase().includes(term) ||
        (m.SoDienThoai || '').includes(term) ||
        (m.DiaChi || '').toLowerCase().includes(term) ||
        supplierNames.includes(term)
      );
    });
  }, [manufacturers, searchTerm]);

  // Reset về trang 1 khi đổi từ khóa tìm kiếm
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm]);

  const totalPages = Math.ceil(filteredManufacturers.length / ITEMS_PER_PAGE) || 1;
  const paginatedManufacturers = useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredManufacturers.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredManufacturers, currentPage]);

  return (
    <div className="max-w-7xl mx-auto w-full space-y-6">
      {/* ── Top Header & Action Bar ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-ink tracking-tight flex items-center gap-2.5">
            <Building2 className="w-6 h-6 text-brand-600 shrink-0" aria-hidden="true" />
            <span>Quản lý Nhà sản xuất</span>
          </h2>
          <p className="text-sm text-ink-muted mt-1">
            Quản lý danh mục thương hiệu, thông tin liên hệ và liên kết nhà cung cấp phân phối chính hãng.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={fetchManufacturers}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-surface-card border border-line text-ink-secondary hover:text-ink hover:border-line-strong hover:bg-surface-subtle text-xs font-semibold transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-brand-600' : ''}`} aria-hidden="true" />
            <span>Làm mới</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/admin/manufacturers/new')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-700 hover:bg-brand-800 text-white font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Thêm nhà sản xuất</span>
          </button>
        </div>
      </div>

      {/* ── Unified Search & Table Section ── */}
      <div className="bg-surface-card border border-line rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-line">
          <div className="relative max-w-lg">
            <Search
              className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              placeholder="Tìm kiếm theo Tên, Email, SĐT, Địa chỉ hoặc NCC phân phối..."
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
        </div>

        {error ? (
          <div className="p-10 text-center space-y-3">
            <AlertCircle className="w-10 h-10 text-status-danger mx-auto" aria-hidden="true" />
            <p className="text-ink font-medium">{error}</p>
            <button
              type="button"
              onClick={fetchManufacturers}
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
                  <th className="px-3 py-3.5 whitespace-nowrap">Tên nhà sản xuất</th>
                  <th className="px-3 py-3.5">Địa chỉ</th>
                  <th className="px-3 py-3.5 whitespace-nowrap">Số điện thoại</th>
                  <th className="px-3 py-3.5">Email</th>
                  <th className="px-3 py-3.5">NCC phân phối</th>
                  <th className="pl-2.5 pr-5 py-3.5 text-center w-24 whitespace-nowrap">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line text-sm">
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i} className="animate-pulse">
                      <td className="pl-5 pr-2.5 py-4 text-center"><div className="h-4 bg-surface-subtle rounded w-6 mx-auto" /></td>
                      <td className="px-3 py-4"><div className="h-4 bg-surface-subtle rounded w-32" /></td>
                      <td className="px-3 py-4"><div className="h-4 bg-surface-subtle rounded w-40" /></td>
                      <td className="px-3 py-4"><div className="h-4 bg-surface-subtle rounded w-24" /></td>
                      <td className="px-3 py-4"><div className="h-4 bg-surface-subtle rounded w-32" /></td>
                      <td className="px-3 py-4"><div className="h-4 bg-surface-subtle rounded w-28" /></td>
                      <td className="pl-2.5 pr-5 py-4 text-center"><div className="h-4 bg-surface-subtle rounded w-12 mx-auto" /></td>
                    </tr>
                  ))
                ) : filteredManufacturers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-14 text-center text-ink-muted">
                      <Building2 className="w-10 h-10 mx-auto mb-2 text-ink-subtle opacity-60" aria-hidden="true" />
                      <p className="font-medium">
                        {searchTerm ? 'Không tìm thấy nhà sản xuất phù hợp' : 'Chưa có nhà sản xuất nào'}
                      </p>
                    </td>
                  </tr>
                ) : (
                  paginatedManufacturers.map((m, index) => (
                    <tr key={m.MaNhaSanXuat} className="hover:bg-surface-subtle/50 transition-colors">
                      <td className="pl-5 pr-2.5 py-4 text-center font-medium text-ink-subtle tabular-nums text-xs">
                        {(currentPage - 1) * ITEMS_PER_PAGE + index + 1}
                      </td>
                      <td className="px-3 py-4 font-semibold text-ink whitespace-nowrap">
                        <span className="flex items-center gap-2.5">
                          <span className="w-8 h-8 rounded-lg bg-brand-50 text-brand-600 flex items-center justify-center shrink-0">
                            <Building2 className="w-4 h-4" aria-hidden="true" />
                          </span>
                          <span>{m.TenNhaSanXuat}</span>
                        </span>
                      </td>
                      <td className="px-3 py-4 text-ink-secondary text-xs font-medium">
                        <span className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-ink-subtle shrink-0" aria-hidden="true" />
                          <span className="line-clamp-2 max-w-[200px]">{m.DiaChi}</span>
                        </span>
                      </td>
                      <td className="px-3 py-4 text-ink-secondary text-xs font-mono tabular-nums font-medium whitespace-nowrap">
                        <span className="flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-ink-subtle shrink-0" aria-hidden="true" />
                          <span>{m.SoDienThoai}</span>
                        </span>
                      </td>
                      <td className="px-3 py-4 text-ink-secondary text-xs font-medium">
                        <span className="flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5 text-ink-subtle shrink-0" aria-hidden="true" />
                          <span className="truncate max-w-[160px]" title={m.Email}>{m.Email}</span>
                        </span>
                      </td>
                      <td className="px-3 py-4">
                        {Array.isArray(m.NhaCungCapPhanPhoi) && m.NhaCungCapPhanPhoi.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5 max-w-[230px]">
                            {m.NhaCungCapPhanPhoi.map((sup) => (
                              <span
                                key={sup.MaNhaCungCap}
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                  Number(sup.TrangThai) === 1
                                    ? 'bg-status-success-bg text-status-success-text'
                                    : 'bg-surface-subtle text-ink-muted'
                                }`}
                              >
                                <Truck className="w-3 h-3 shrink-0" aria-hidden="true" />
                                <span className="truncate max-w-[140px]">{sup.TenNhaCungCap}</span>
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-status-warning-bg text-status-warning-text whitespace-nowrap">
                            Chưa gán NCC
                          </span>
                        )}
                      </td>
                      <td className="pl-2.5 pr-5 py-4 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => navigate(`/admin/manufacturers/${m.MaNhaSanXuat}/edit`)}
                            className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center text-ink-muted hover:text-brand-700 hover:bg-brand-50 rounded-lg transition-colors cursor-pointer"
                            title="Sửa nhà sản xuất"
                            aria-label={`Sửa ${m.TenNhaSanXuat}`}
                          >
                            <Edit3 className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteManufacturer(m)}
                            className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center text-ink-muted hover:text-status-danger hover:bg-status-danger-bg rounded-lg transition-colors cursor-pointer"
                            title="Xóa nhà sản xuất"
                            aria-label={`Xóa ${m.TenNhaSanXuat}`}
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {filteredManufacturers.length > 0 && (
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={filteredManufacturers.length}
            itemsPerPage={ITEMS_PER_PAGE}
            onPageChange={setCurrentPage}
            className="border-t border-line"
          />
        )}
      </div>

      <ConfirmDeleteModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDeleteManufacturer}
        title="Xác nhận xóa nhà sản xuất"
        itemLabel="nhà sản xuất"
        itemName={deleteTarget?.TenNhaSanXuat || ''}
        loading={deleting}
      />
    </div>
  );
};

export default ManufacturerListPage;
