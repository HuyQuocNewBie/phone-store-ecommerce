import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  TicketPercent, Plus, RefreshCw, Search, AlertCircle, Trash2, Edit3,
  CheckCircle2, PauseCircle, Clock, Truck, Tag
} from 'lucide-react';
import api from '../../../services/api';
import Pagination from '../../../components/common/Pagination';
import ConfirmDeleteModal from '../../../components/admin/ConfirmDeleteModal';

// ── Helper format VNĐ ──
const formatVND = (value) => {
  if (value === null || value === undefined || isNaN(value)) return '0 ₫';
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value);
};

// ── Helper format Date cho hiển thị (dd/mm/yyyy HH:mm) ──
const formatDateDisplay = (dateStr) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${day}/${month}/${year} ${hours}:${minutes}`;
};

const VoucherListPage = () => {
  const navigate = useNavigate();
  const [vouchers, setVouchers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [groupFilter, setGroupFilter] = useState('ALL'); // 'ALL' | 'GiamGiaDon' | 'FreeShip'
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 6;
  const [togglingId, setTogglingId] = useState(null);

  // 1. Fetch Vouchers
  const fetchVouchers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/admin/vouchers');
      setVouchers(res.data?.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể tải danh sách voucher');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchVouchers();
  }, [fetchVouchers]);

  // Thống kê số lượng chỉ số voucher
  const stats = useMemo(() => {
    let activeCount = 0;
    let inactiveCount = 0;
    let expiredCount = 0;
    let freeShipCount = 0;
    const now = new Date();

    vouchers.forEach((v) => {
      const isFreeShip = v.NhomVoucher === 'FreeShip' || v.LoaiGiam === 'freeship';
      if (isFreeShip) freeShipCount++;

      const isExpired = new Date(v.NgayHetHan) <= now;
      if (isExpired) {
        expiredCount++;
      } else if (v.TrangThai === 1) {
        activeCount++;
      } else {
        inactiveCount++;
      }
    });

    return {
      total: vouchers.length,
      activeCount,
      inactiveCount,
      expiredCount,
      freeShipCount
    };
  }, [vouchers]);

  // 2. Toggle Status (Công tắc gạt Bật/Tắt)
  const handleToggleStatus = async (voucherId, currentStatus) => {
    setTogglingId(voucherId);
    try {
      const res = await api.patch(`/admin/vouchers/${voucherId}/toggle-status`);
      const newStatus =
        res.data?.data?.TrangThai !== undefined
          ? res.data.data.TrangThai
          : currentStatus === 1
          ? 0
          : 1;

      const msg = res.data?.message || `Đã ${newStatus === 1 ? 'Bật' : 'Tắt'} voucher #${voucherId}`;
      toast.success(msg, { id: `voucher-toggle-${voucherId}` });

      setVouchers((prev) =>
        prev.map((v) => (v.MaVoucher === voucherId ? { ...v, TrangThai: newStatus } : v))
      );
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể đổi trạng thái voucher', {
        id: `voucher-toggle-${voucherId}`
      });
    } finally {
      setTogglingId(null);
    }
  };

  // 3. Delete Voucher
  const handleDeleteVoucher = (voucherId, voucherCode) => {
    setDeleteTarget({ id: voucherId, code: voucherCode });
  };

  const handleConfirmDeleteVoucher = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await api.delete(`/admin/vouchers/${deleteTarget.id}`);
      toast.success(res.data?.message || 'Xóa mã giảm giá thành công', {
        id: `voucher-delete-${deleteTarget.id}`
      });
      setDeleteTarget(null);
      fetchVouchers();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Không thể xóa mã giảm giá này', {
        id: `voucher-delete-err-${deleteTarget.id}`
      });
    } finally {
      setDeleting(false);
    }
  };

  // Filter Vouchers
  const filteredVouchers = useMemo(() => {
    return vouchers.filter((v) => {
      const matchesSearch = (v.Code || '')
        .toLowerCase()
        .includes(searchTerm.toLowerCase().trim());
      if (!matchesSearch) return false;

      const isFreeShip = v.NhomVoucher === 'FreeShip' || v.LoaiGiam === 'freeship';
      if (groupFilter === 'FreeShip') return isFreeShip;
      if (groupFilter === 'GiamGiaDon') return !isFreeShip;
      return true;
    });
  }, [vouchers, searchTerm, groupFilter]);

  // Reset về trang 1 khi đổi bộ lọc
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, groupFilter]);

  const totalPages = Math.ceil(filteredVouchers.length / ITEMS_PER_PAGE) || 1;
  const paginatedVouchers = useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredVouchers.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredVouchers, currentPage]);

  // Format ô Mức giảm theo LoaiGiam & GiamToiDa
  const renderDiscountCell = (v) => {
    const loai = (v.LoaiGiam || 'tien').toLowerCase();
    const isFreeShip = v.NhomVoucher === 'FreeShip' || loai === 'freeship';

    let primaryLabel = '';
    if (loai === 'phantram') {
      primaryLabel = `-${Number(v.GiaTriGiam)}%`;
    } else if (loai === 'freeship') {
      primaryLabel = Number(v.GiaTriGiam) > 0 ? `-${formatVND(v.GiaTriGiam)}` : 'Freeship 100%';
    } else {
      primaryLabel = `-${formatVND(v.GiaTriGiam)}`;
    }

    return (
      <div className="flex flex-col items-end tabular-nums">
        <span className={`font-bold ${isFreeShip ? 'text-status-info-strong' : 'text-status-success-strong'}`}>
          {primaryLabel}
        </span>
        {v.GiamToiDa !== null && v.GiamToiDa !== undefined && Number(v.GiamToiDa) > 0 && (
          <span className="text-xs text-status-warning-text font-medium">
            Tối đa {formatVND(v.GiamToiDa)}
          </span>
        )}
      </div>
    );
  };

  return (
    <div className="max-w-7xl mx-auto w-full space-y-6">
      {/* ── Top Header & Action Bar ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-ink tracking-tight flex items-center gap-2.5">
            <TicketPercent className="w-6 h-6 text-brand-600 shrink-0" aria-hidden="true" />
            <span>Quản lý Mã Giảm Giá</span>
          </h2>
          <p className="text-sm text-ink-muted mt-1">
            Thiết lập mã Giảm giá đơn hàng &amp; Miễn phí vận chuyển, mức giảm tối đa và thời hạn hiệu lực.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={fetchVouchers}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-surface-card border border-line text-ink-secondary hover:text-ink hover:border-line-strong hover:bg-surface-subtle text-xs font-semibold transition-colors cursor-pointer"
            title="Tải lại danh sách"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-brand-600' : ''}`} aria-hidden="true" />
            <span>Làm mới</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/admin/vouchers/new')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-700 hover:bg-brand-800 text-white font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Thêm voucher</span>
          </button>
        </div>
      </div>

      {/* ── 4 Card Thống Kê Voucher ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: Tổng voucher */}
        <div className="bg-surface-card border border-line rounded-2xl p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-ink-muted">Tổng voucher</p>
            <p className="font-display text-2xl font-bold text-ink tabular-nums mt-1">{stats.total}</p>
            <span className="text-xs text-ink-subtle tabular-nums mt-0.5 block">
              {stats.total - stats.freeShipCount} giảm đơn · {stats.freeShipCount} freeship
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-brand-50 flex items-center justify-center text-brand-600 shrink-0">
            <TicketPercent className="w-5 h-5" aria-hidden="true" />
          </div>
        </div>

        {/* Card 2: Đang hoạt động */}
        <div className="bg-surface-card border border-line rounded-2xl p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-ink-muted">Đang hoạt động</p>
            <p className="font-display text-2xl font-bold text-status-success-strong tabular-nums mt-1">{stats.activeCount}</p>
            <span className="text-xs text-ink-subtle mt-0.5 block">Khách có thể áp dụng</span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-status-success-bg flex items-center justify-center text-status-success-strong shrink-0">
            <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
          </div>
        </div>

        {/* Card 3: Tạm tắt / Ẩn */}
        <div className="bg-surface-card border border-line rounded-2xl p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-ink-muted">Tạm ẩn</p>
            <p className="font-display text-2xl font-bold text-status-warning-strong tabular-nums mt-1">{stats.inactiveCount}</p>
            <span className="text-xs text-ink-subtle mt-0.5 block">Đang tạm ngưng áp dụng</span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-status-warning-bg flex items-center justify-center text-status-warning-strong shrink-0">
            <PauseCircle className="w-5 h-5" aria-hidden="true" />
          </div>
        </div>

        {/* Card 4: Đã hết hạn */}
        <div className="bg-surface-card border border-line rounded-2xl p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-ink-muted">Đã hết hạn</p>
            <p className="font-display text-2xl font-bold text-status-danger tabular-nums mt-1">{stats.expiredCount}</p>
            <span className="text-xs text-ink-subtle mt-0.5 block">Quá thời hạn hiệu lực</span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-status-danger-bg flex items-center justify-center text-status-danger shrink-0">
            <Clock className="w-5 h-5" aria-hidden="true" />
          </div>
        </div>
      </div>

      {/* ── Unified Filter & Table Section ── */}
      <div className="bg-surface-card border border-line rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-line flex flex-col md:flex-row items-stretch md:items-center gap-3">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              placeholder="Tìm kiếm theo Mã giảm giá (ví dụ: SUMMER, FREESHIP)..."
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

          <div className="flex items-center gap-1 bg-surface-subtle p-1 rounded-xl shrink-0">
            {[
              { id: 'ALL', label: 'Tất cả' },
              { id: 'GiamGiaDon', label: 'Giảm giá đơn' },
              { id: 'FreeShip', label: 'Freeship' }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setGroupFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  groupFilter === tab.id
                    ? 'bg-brand-700 text-white'
                    : 'text-ink-secondary hover:bg-surface-hover hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {error ? (
          <div className="p-10 text-center space-y-3">
            <AlertCircle className="w-10 h-10 text-status-danger mx-auto" aria-hidden="true" />
            <p className="text-ink font-medium">{error}</p>
            <button
              type="button"
              onClick={fetchVouchers}
              className="px-4 py-2 bg-surface-subtle hover:bg-surface-hover text-ink-secondary rounded-xl text-xs font-semibold transition-colors cursor-pointer"
            >
              Thử lại
            </button>
          </div>
        ) : (
          <div className="w-full overflow-x-auto lg:overflow-x-visible">
            <table className="w-full text-left text-ink-secondary">
              <thead className="bg-surface-subtle/75 text-xs font-semibold text-ink-muted border-b border-line">
                <tr>
                  <th className="pl-5 pr-2 py-3.5 w-11 text-center whitespace-nowrap">STT</th>
                  <th className="px-2.5 py-3.5 whitespace-nowrap">Mã Voucher</th>
                  <th className="px-2.5 py-3.5 whitespace-nowrap">Nhóm &amp; Loại</th>
                  <th className="px-2.5 py-3.5 text-right whitespace-nowrap">Mức giảm</th>
                  <th className="px-2.5 py-3.5 text-right whitespace-nowrap">Đơn tối thiểu</th>
                  <th className="px-2.5 py-3.5 text-right w-14 whitespace-nowrap">SL</th>
                  <th className="px-2.5 py-3.5 text-center whitespace-nowrap">Ngày hết hạn</th>
                  <th className="px-2.5 py-3.5 text-center w-20 whitespace-nowrap">Trạng thái</th>
                  <th className="pl-2 pr-5 py-3.5 text-center w-24 whitespace-nowrap">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line text-sm">
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i} className="animate-pulse">
                      <td className="pl-5 pr-2 py-4 text-center"><div className="h-4 bg-surface-subtle rounded w-6 mx-auto" /></td>
                      <td className="px-2.5 py-4"><div className="h-4 bg-surface-subtle rounded w-24" /></td>
                      <td className="px-2.5 py-4"><div className="h-4 bg-surface-subtle rounded w-28" /></td>
                      <td className="px-2.5 py-4 text-right"><div className="h-4 bg-surface-subtle rounded w-20 ml-auto" /></td>
                      <td className="px-2.5 py-4 text-right"><div className="h-4 bg-surface-subtle rounded w-20 ml-auto" /></td>
                      <td className="px-2.5 py-4 text-right"><div className="h-4 bg-surface-subtle rounded w-8 ml-auto" /></td>
                      <td className="px-2.5 py-4 text-center"><div className="h-4 bg-surface-subtle rounded w-24 mx-auto" /></td>
                      <td className="px-2.5 py-4 text-center"><div className="h-6 bg-surface-subtle rounded-full w-11 mx-auto" /></td>
                      <td className="pl-2 pr-5 py-4 text-center"><div className="h-4 bg-surface-subtle rounded w-12 mx-auto" /></td>
                    </tr>
                  ))
                ) : filteredVouchers.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-6 py-14 text-center text-ink-muted">
                      <TicketPercent className="w-10 h-10 mx-auto mb-2 text-ink-subtle opacity-60" aria-hidden="true" />
                      <p className="font-medium">
                        {searchTerm || groupFilter !== 'ALL'
                          ? 'Không tìm thấy mã giảm giá phù hợp'
                          : 'Chưa có mã giảm giá nào trong hệ thống'}
                      </p>
                    </td>
                  </tr>
                ) : (
                  paginatedVouchers.map((v, index) => {
                    const isToggling = togglingId === v.MaVoucher;
                    const isExpired = new Date(v.NgayHetHan) <= new Date();
                    const isFreeShip = v.NhomVoucher === 'FreeShip' || v.LoaiGiam === 'freeship';
                    const loaiLabel =
                      v.LoaiGiam === 'phantram'
                        ? 'Phần trăm (%)'
                        : v.LoaiGiam === 'freeship'
                        ? 'Freeship'
                        : 'Tiền mặt';

                    return (
                      <tr key={v.MaVoucher} className="hover:bg-surface-subtle/50 transition-colors">
                        {/* STT */}
                        <td className="pl-5 pr-2 py-3.5 text-center font-medium text-ink-subtle tabular-nums text-xs">
                          {(currentPage - 1) * ITEMS_PER_PAGE + index + 1}
                        </td>

                        {/* Mã Code */}
                        <td className="px-2.5 py-3.5 whitespace-nowrap">
                          <span
                            className={`font-bold font-mono tracking-wider px-2 py-1 rounded-lg border inline-block text-xs ${
                              isFreeShip
                                ? 'text-status-success-text bg-status-success-bg border-status-success-border'
                                : 'text-brand-700 bg-brand-50 border-brand-200'
                            }`}
                          >
                            {v.Code}
                          </span>
                        </td>

                        {/* Nhóm & Loại */}
                        <td className="px-2.5 py-3.5">
                          <div className="flex flex-col gap-1">
                            <span
                              className={`inline-flex items-center gap-1 w-fit px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${
                                isFreeShip
                                  ? 'bg-status-success-bg text-status-success-text'
                                  : 'bg-brand-50 text-brand-700'
                              }`}
                            >
                              {isFreeShip ? (
                                <Truck className="w-3 h-3 shrink-0" aria-hidden="true" />
                              ) : (
                                <Tag className="w-3 h-3 shrink-0" aria-hidden="true" />
                              )}
                              <span>{isFreeShip ? 'Freeship' : 'Giảm giá đơn'}</span>
                            </span>
                            <span className="text-[11px] text-ink-muted pl-0.5 whitespace-nowrap">
                              {loaiLabel}
                            </span>
                          </div>
                        </td>

                        {/* Mức giảm */}
                        <td className="px-2.5 py-3.5 text-right whitespace-nowrap">
                          {renderDiscountCell(v)}
                        </td>

                        {/* Đơn tối thiểu */}
                        <td className="px-2.5 py-3.5 text-right font-medium text-ink tabular-nums whitespace-nowrap text-xs sm:text-sm">
                          {Number(v.GiaTriToiThieu) > 0 ? (
                            formatVND(v.GiaTriToiThieu)
                          ) : (
                            <span className="text-xs text-ink-subtle">0 ₫</span>
                          )}
                        </td>

                        {/* Số lượng */}
                        <td className="px-2.5 py-3.5 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                          {v.SoLuong}
                        </td>

                        {/* Ngày hết hạn */}
                        <td className="px-2.5 py-3.5 text-center text-xs font-medium tabular-nums whitespace-nowrap">
                          <span className={isExpired ? 'text-status-danger-text font-semibold' : 'text-ink-secondary'}>
                            {formatDateDisplay(v.NgayHetHan)}
                          </span>
                          {isExpired && (
                            <span className="block text-[11px] text-status-danger font-semibold mt-0.5">
                              Đã hết hạn
                            </span>
                          )}
                        </td>

                        {/* Công tắc gạt Toggle Switch (Bật/Tắt) */}
                        <td className="px-2.5 py-3.5 text-center">
                          <button
                            type="button"
                            disabled={isToggling}
                            onClick={() => handleToggleStatus(v.MaVoucher, v.TrangThai)}
                            aria-label={v.TrangThai === 1 ? 'Tắt voucher' : 'Bật voucher'}
                            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-brand-600/25 ${
                              v.TrangThai === 1 ? 'bg-brand-700' : 'bg-line-strong'
                            } ${isToggling ? 'opacity-50 cursor-not-allowed' : ''}`}
                            title={v.TrangThai === 1 ? 'Gạt để Tắt' : 'Gạt để Bật'}
                          >
                            <span
                              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-surface-card transition duration-200 ease-in-out ${
                                v.TrangThai === 1 ? 'translate-x-5' : 'translate-x-0'
                              }`}
                            />
                          </button>
                        </td>

                        {/* Thao tác */}
                        <td className="pl-2 pr-5 py-3.5 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => navigate(`/admin/vouchers/${v.MaVoucher}/edit`)}
                              className="p-2 min-w-[34px] min-h-[34px] flex items-center justify-center text-ink-muted hover:text-brand-700 hover:bg-brand-50 rounded-lg transition-colors cursor-pointer"
                              title="Sửa mã giảm giá"
                              aria-label={`Sửa mã ${v.Code}`}
                            >
                              <Edit3 className="w-4 h-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteVoucher(v.MaVoucher, v.Code)}
                              className="p-2 min-w-[34px] min-h-[34px] flex items-center justify-center text-ink-muted hover:text-status-danger hover:bg-status-danger-bg rounded-lg transition-colors cursor-pointer"
                              title="Xóa mã giảm giá"
                              aria-label={`Xóa mã ${v.Code}`}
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

        {filteredVouchers.length > 0 && (
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={filteredVouchers.length}
            itemsPerPage={ITEMS_PER_PAGE}
            onPageChange={setCurrentPage}
            className="border-t border-line"
          />
        )}
      </div>

      <ConfirmDeleteModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDeleteVoucher}
        title="Xác nhận xóa mã giảm giá"
        itemLabel="mã giảm giá"
        itemName={deleteTarget?.code || ''}
        loading={deleting}
      />
    </div>
  );
};

export default VoucherListPage;
