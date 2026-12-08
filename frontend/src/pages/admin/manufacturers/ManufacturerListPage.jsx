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
    <div className="flex-1 p-6 space-y-6 overflow-auto">

      {/* ── Action Bar (Top Right) ── */}
      <div className="flex justify-end items-center gap-3">
        <button
          onClick={fetchManufacturers}
          className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-slate-800 hover:border-slate-300 hover:bg-slate-50 text-xs font-medium transition-all shadow-sm"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Làm mới
        </button>
        <button
          onClick={() => navigate('/admin/manufacturers/new')}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 to-violet-600 text-white font-semibold text-xs shadow-lg shadow-sky-500/20 hover:brightness-110 active:scale-95 transition-all"
        >
          <Plus className="w-4 h-4" />
          Thêm nhà sản xuất
        </button>
      </div>

      {/* Search Bar */}
      <div className="flex items-center gap-3 bg-white border border-slate-200 rounded-2xl p-3 shadow-sm">
        <Search className="w-5 h-5 text-slate-400 ml-1 shrink-0" />
        <input
          type="text"
          placeholder="Tìm kiếm theo Tên, Email, SĐT hoặc Địa chỉ nhà sản xuất..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="flex-1 bg-transparent border-none text-slate-700 text-sm focus:outline-none placeholder-slate-400"
        />
        {searchTerm && (
          <button
            onClick={() => setSearchTerm('')}
            className="text-xs text-slate-400 hover:text-slate-600 px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
          >
            Xóa
          </button>
        )}
      </div>

      {/* Table Section */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
        {error ? (
          <div className="p-8 text-center space-y-3">
            <AlertCircle className="w-10 h-10 text-rose-400 mx-auto" />
            <p className="text-slate-700 font-medium">{error}</p>
            <button
              onClick={fetchManufacturers}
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
                  <th className="px-6 py-4 w-16 text-center">STT</th>
                  <th className="px-6 py-4">Tên nhà sản xuất</th>
                  <th className="px-6 py-4">Địa chỉ</th>
                  <th className="px-6 py-4">Số điện thoại</th>
                  <th className="px-6 py-4">Email</th>
                  <th className="px-6 py-4">Nhà cung cấp phân phối</th>
                  <th className="px-6 py-4 text-center w-28">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i} className="animate-pulse">
                      <td className="px-6 py-4 text-center"><div className="h-4 bg-slate-100 rounded w-6 mx-auto" /></td>
                      <td className="px-6 py-4"><div className="h-4 bg-slate-100 rounded w-32" /></td>
                      <td className="px-6 py-4"><div className="h-4 bg-slate-100 rounded w-40" /></td>
                      <td className="px-6 py-4"><div className="h-4 bg-slate-100 rounded w-24" /></td>
                      <td className="px-6 py-4"><div className="h-4 bg-slate-100 rounded w-32" /></td>
                      <td className="px-6 py-4"><div className="h-4 bg-slate-100 rounded w-28" /></td>
                      <td className="px-6 py-4 text-center"><div className="h-4 bg-slate-100 rounded w-12 mx-auto" /></td>
                    </tr>
                  ))
                ) : filteredManufacturers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-12 text-center text-slate-400">
                      <Building2 className="w-10 h-10 mx-auto mb-2 opacity-40" />
                      {searchTerm ? 'Không tìm thấy nhà sản xuất phù hợp' : 'Chưa có nhà sản xuất nào'}
                    </td>
                  </tr>
                ) : (
                  paginatedManufacturers.map((m, index) => (
                    <tr key={m.MaNhaSanXuat} className="hover:bg-slate-50 transition-colors">
                      <td className="px-6 py-4 text-center font-medium text-slate-400">
                        {(currentPage - 1) * ITEMS_PER_PAGE + index + 1}
                      </td>
                      <td className="px-6 py-4 font-bold text-slate-800">
                        <span className="flex items-center gap-2">
                          <Building2 className="w-4 h-4 text-sky-500 shrink-0" />
                          <span>{m.TenNhaSanXuat}</span>
                        </span>
                      </td>
                      <td className="px-6 py-4 text-slate-600 text-xs font-medium">
                        <span className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          {m.DiaChi}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-slate-600 text-xs font-mono font-medium">
                        <span className="flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          {m.SoDienThoai}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-slate-600 text-xs font-medium">
                        <span className="flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          {m.Email}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        {Array.isArray(m.NhaCungCapPhanPhoi) && m.NhaCungCapPhanPhoi.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5 max-w-[260px]">
                            {m.NhaCungCapPhanPhoi.map((sup) => (
                              <span
                                key={sup.MaNhaCungCap}
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                                  Number(sup.TrangThai) === 1
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-slate-100 text-slate-500 border-slate-200'
                                }`}
                              >
                                <Truck className="w-3 h-3 shrink-0" />
                                <span className="truncate max-w-[160px]">{sup.TenNhaCungCap}</span>
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-700 border border-amber-200">
                            Chưa gán NCC
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => navigate(`/admin/manufacturers/${m.MaNhaSanXuat}/edit`)}
                            className="p-2 min-w-[38px] min-h-[38px] flex items-center justify-center text-slate-400 hover:text-sky-600 hover:bg-sky-50 rounded-lg border border-slate-200 hover:border-sky-200 transition-colors cursor-pointer"
                            title="Sửa nhà sản xuất"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteManufacturer(m)}
                            className="p-2 min-w-[38px] min-h-[38px] flex items-center justify-center text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-lg border border-slate-200 hover:border-rose-200 transition-colors cursor-pointer"
                            title="Xóa nhà sản xuất"
                          >
                            <Trash2 className="w-4 h-4" />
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
            className="border-t border-slate-200"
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
