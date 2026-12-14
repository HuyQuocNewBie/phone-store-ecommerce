import { useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import {
  Tag, Plus, RefreshCw, Search, AlertCircle,
  Trash2, Edit3, X, FolderTree, Check, Sparkles
} from 'lucide-react';
import api from '../../../services/api';
import Pagination from '../../../components/common/Pagination';
import ConfirmDeleteModal from '../../../components/admin/ConfirmDeleteModal';

const CategoryListPage = () => {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 4;

  // Slide-over Drawer State
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [drawerError, setDrawerError] = useState(null);

  // Form Field
  const [tenLoaiSanPham, setTenLoaiSanPham] = useState('');

  // Delete Modal State
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Fetch Categories
  const fetchCategories = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/admin/categories');
      setCategories(res.data?.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể tải danh sách loại sản phẩm');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  // Khóa cuộn nền khi drawer đang mở & lắng nghe phím Escape
  useEffect(() => {
    if (!isDrawerOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !drawerLoading) {
        handleCloseDrawer();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDrawerOpen, drawerLoading]);

  // Open Add Drawer
  const handleOpenAddDrawer = () => {
    setEditingCategory(null);
    setTenLoaiSanPham('');
    setDrawerError(null);
    setIsDrawerOpen(true);
  };

  // Open Edit Drawer
  const handleOpenEditDrawer = (cat) => {
    setEditingCategory(cat);
    setTenLoaiSanPham(cat.TenLoaiSanPham || '');
    setDrawerError(null);
    setIsDrawerOpen(true);
  };

  // Close Drawer
  const handleCloseDrawer = () => {
    if (drawerLoading) return;
    setIsDrawerOpen(false);
  };

  // Submit Drawer Form (Add / Edit)
  const handleSubmitCategory = async (e) => {
    e.preventDefault();
    setDrawerError(null);

    const trimmedName = tenLoaiSanPham.trim();
    if (!trimmedName) {
      setDrawerError('Tên loại sản phẩm không được để trống');
      return;
    }

    setDrawerLoading(true);
    try {
      if (editingCategory) {
        const res = await api.put(`/admin/categories/${editingCategory.MaLoaiSanPham}`, {
          TenLoaiSanPham: trimmedName,
        });
        toast.success(res.data?.message || 'Cập nhật loại sản phẩm thành công', { id: `cat-edit-${editingCategory.MaLoaiSanPham}` });
      } else {
        const res = await api.post('/admin/categories', {
          TenLoaiSanPham: trimmedName,
        });
        toast.success(res.data?.message || 'Thêm loại sản phẩm thành công', { id: 'cat-add' });
      }

      setIsDrawerOpen(false);
      fetchCategories();
    } catch (err) {
      const msg = err.response?.data?.message || 'Lỗi khi lưu loại sản phẩm';
      setDrawerError(msg);
      toast.error(msg, { id: 'cat-save-err' });
    } finally {
      setDrawerLoading(false);
    }
  };

  // Delete Category
  const handleDeleteCategory = (cat) => {
    setDeleteTarget(cat);
  };

  const handleConfirmDeleteCategory = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await api.delete(`/admin/categories/${deleteTarget.MaLoaiSanPham}`);
      toast.success(res.data?.message || 'Xóa loại sản phẩm thành công', { id: `cat-delete-${deleteTarget.MaLoaiSanPham}` });
      setDeleteTarget(null);
      fetchCategories();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể xóa loại sản phẩm này', { id: `cat-delete-err-${deleteTarget.MaLoaiSanPham}` });
    } finally {
      setDeleting(false);
    }
  };

  // Filter list
  const filteredCategories = useMemo(() => {
    return categories.filter((c) =>
      (c.TenLoaiSanPham || '').toLowerCase().includes(searchTerm.toLowerCase().trim())
    );
  }, [categories, searchTerm]);

  // Reset về trang 1 khi đổi từ khóa tìm kiếm
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm]);

  const totalPages = Math.ceil(filteredCategories.length / ITEMS_PER_PAGE) || 1;
  const paginatedCategories = useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredCategories.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredCategories, currentPage]);

  return (
    <div className="max-w-7xl mx-auto w-full space-y-6 relative">
      {/* ── Top Header & Action Bar ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-ink tracking-tight flex items-center gap-2.5">
            <Tag className="w-6 h-6 text-brand-600 shrink-0" aria-hidden="true" />
            <span>Quản lý Danh mục sản phẩm</span>
          </h2>
          <p className="text-sm text-ink-muted mt-1">
            Tổ chức phân loại danh mục sản phẩm hiển thị trên cửa hàng và bộ lọc quản trị.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={fetchCategories}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-surface-card border border-line text-ink-secondary hover:text-ink hover:border-line-strong hover:bg-surface-subtle text-xs font-semibold transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-brand-600' : ''}`} aria-hidden="true" />
            <span>Làm mới</span>
          </button>
          <button
            type="button"
            onClick={handleOpenAddDrawer}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-700 hover:bg-brand-800 text-white font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Thêm danh mục</span>
          </button>
        </div>
      </div>

      {/* ── Unified Search & Table Section ── */}
      <div className="bg-surface-card border border-line rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-line">
          <div className="relative max-w-md">
            <Search
              className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              placeholder="Tìm kiếm theo Tên loại sản phẩm..."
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
              onClick={fetchCategories}
              className="px-4 py-2 bg-surface-subtle hover:bg-surface-hover text-ink-secondary rounded-xl text-xs font-semibold cursor-pointer transition-colors"
            >
              Thử lại
            </button>
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <table className="w-full text-left text-ink-secondary">
              <thead className="bg-surface-subtle/75 text-xs font-semibold text-ink-muted border-b border-line">
                <tr>
                  <th className="px-6 py-3.5 w-16 text-center">STT</th>
                  <th className="px-6 py-3.5">Tên loại sản phẩm</th>
                  <th className="px-6 py-3.5 text-center w-28">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line text-sm">
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i} className="animate-pulse">
                      <td className="px-6 py-4 text-center"><div className="h-4 bg-surface-subtle rounded w-6 mx-auto" /></td>
                      <td className="px-6 py-4"><div className="h-4 bg-surface-subtle rounded w-48" /></td>
                      <td className="px-6 py-4 text-center"><div className="h-4 bg-surface-subtle rounded w-12 mx-auto" /></td>
                    </tr>
                  ))
                ) : filteredCategories.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-6 py-14 text-center text-ink-muted">
                      <FolderTree className="w-10 h-10 mx-auto mb-2 text-ink-subtle opacity-60" aria-hidden="true" />
                      <p className="font-medium">
                        {searchTerm ? 'Không tìm thấy loại sản phẩm phù hợp' : 'Chưa có loại sản phẩm nào'}
                      </p>
                    </td>
                  </tr>
                ) : (
                  paginatedCategories.map((c, index) => (
                    <tr key={c.MaLoaiSanPham} className="hover:bg-surface-subtle/50 transition-colors">
                      <td className="px-6 py-4 text-center font-medium text-ink-subtle tabular-nums text-xs">
                        {(currentPage - 1) * ITEMS_PER_PAGE + index + 1}
                      </td>
                      <td className="px-6 py-4 font-semibold text-ink">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-brand-50 text-brand-600 flex items-center justify-center shrink-0">
                            <Tag className="w-4 h-4" aria-hidden="true" />
                          </div>
                          <span>{c.TenLoaiSanPham}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenEditDrawer(c)}
                            className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center text-ink-muted hover:text-brand-700 hover:bg-brand-50 rounded-lg transition-colors cursor-pointer"
                            title="Sửa tên loại sản phẩm"
                            aria-label={`Sửa ${c.TenLoaiSanPham}`}
                          >
                            <Edit3 className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCategory(c)}
                            className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center text-ink-muted hover:text-status-danger hover:bg-status-danger-bg rounded-lg transition-colors cursor-pointer"
                            title="Xóa loại sản phẩm"
                            aria-label={`Xóa ${c.TenLoaiSanPham}`}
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

        {filteredCategories.length > 0 && (
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={filteredCategories.length}
            itemsPerPage={ITEMS_PER_PAGE}
            onPageChange={setCurrentPage}
            className="border-t border-line"
          />
        )}
      </div>

      {/* ── Slide-over Drawer (Portal vào document.body để phủ kín toàn bộ viewport) ── */}
      {createPortal(
        <>
          {/* Backdrop */}
          <div
            onClick={handleCloseDrawer}
            aria-hidden="true"
            className={`fixed inset-0 z-50 bg-ink/55 transition-opacity duration-200 ease-out ${
              isDrawerOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
            }`}
          />

          {/* Right Drawer Panel */}
          <div
            role="dialog"
            aria-modal="true"
            className={`fixed inset-y-0 right-0 z-50 w-full max-w-md bg-surface-card shadow-modal flex flex-col transform transition-transform duration-200 ease-out ${
              isDrawerOpen ? 'translate-x-0' : 'translate-x-full pointer-events-none'
            }`}
          >
        {/* Drawer Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-line bg-surface-subtle/75">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center shrink-0">
              <Tag className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-ink">
                {editingCategory ? `Chỉnh sửa danh mục #${editingCategory.MaLoaiSanPham}` : 'Thêm danh mục mới'}
              </h2>
              <p className="text-xs text-ink-muted">
                {editingCategory ? 'Cập nhật thông tin tên phân loại sản phẩm' : 'Nhập tên loại sản phẩm muốn tạo trong cửa hàng'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCloseDrawer}
            className="text-ink-subtle hover:text-ink p-2 rounded-xl hover:bg-surface-hover transition-colors cursor-pointer"
            title="Đóng panel (Esc)"
            aria-label="Đóng hộp thoại"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Drawer Form Body */}
        <form onSubmit={handleSubmitCategory} className="flex-1 p-6 space-y-5 overflow-y-auto">
          {drawerError && (
            <div className="p-3.5 bg-status-danger-bg border border-status-danger-border rounded-xl text-status-danger-text text-xs font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-status-danger" aria-hidden="true" />
              <span>{drawerError}</span>
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-ink-secondary mb-1.5">
                Tên loại sản phẩm / Danh mục <span className="text-status-danger">*</span>
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-brand-600">
                  <Tag className="w-4 h-4" aria-hidden="true" />
                </div>
                <input
                  type="text"
                  autoFocus
                  placeholder="Điện thoại, Tablet, Phụ kiện, Âm thanh..."
                  value={tenLoaiSanPham}
                  onChange={(e) => {
                    setTenLoaiSanPham(e.target.value);
                    if (drawerError) setDrawerError(null);
                  }}
                  className="w-full pl-10 pr-3.5 py-2.5 bg-surface-card border border-line focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 rounded-xl text-ink text-sm font-semibold placeholder-ink-subtle focus:outline-none transition-colors"
                />
              </div>
            </div>

            <div className="p-4 rounded-xl bg-surface-subtle/75 text-ink-muted text-xs space-y-2">
              <div className="flex items-center gap-2 font-semibold text-ink-secondary">
                <Sparkles className="w-4 h-4 text-brand-600" aria-hidden="true" />
                <span>Gợi ý đặt tên</span>
              </div>
              <ul className="list-disc list-inside text-ink-muted space-y-1 pl-1">
                <li>Đặt tên rõ ràng, dễ hiểu cho người mua (vd: Smartwatch, Tai nghe).</li>
                <li>Không chứa ký tự đặc biệt không hợp lệ.</li>
              </ul>
            </div>
          </div>

          {/* Hidden Submit Button to allow Enter key submission */}
          <button type="submit" className="hidden" />
        </form>

        {/* Drawer Footer Actions */}
        <div className="px-6 py-4 border-t border-line bg-surface-subtle/75 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={handleCloseDrawer}
            disabled={drawerLoading}
            className="px-4 py-2 rounded-xl border border-line bg-surface-card text-ink-secondary hover:bg-surface-hover text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
          >
            Hủy bỏ
          </button>

          <button
            type="button"
            onClick={handleSubmitCategory}
            disabled={drawerLoading}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-brand-700 hover:bg-brand-800 text-white text-xs font-semibold rounded-xl transition-colors disabled:opacity-50 cursor-pointer"
          >
            {drawerLoading ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                <span>Đang lưu...</span>
              </>
            ) : (
              <>
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>{editingCategory ? 'Cập nhật danh mục' : 'Tạo danh mục'}</span>
              </>
            )}
          </button>
        </div>
      </div>
        </>,
        document.body
      )}

      <ConfirmDeleteModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDeleteCategory}
        title="Xác nhận xóa danh mục"
        itemLabel="danh mục"
        itemName={deleteTarget?.TenLoaiSanPham || ''}
        loading={deleting}
      />
    </div>
  );
};

export default CategoryListPage;
