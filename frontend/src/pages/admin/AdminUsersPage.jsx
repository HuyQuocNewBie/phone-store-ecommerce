import { useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Users,
  RefreshCw,
  Search,
  AlertCircle,
  Trash2,
  Edit3,
  Shield,
  UserCheck,
  Warehouse,
  ChevronDown,
  Loader2,
  Plus,
  UserPlus,
  X,
  User,
  Mail,
  Lock,
  Phone,
  Building2,
  Eye,
  EyeOff,
  Check,
  AlertTriangle,
} from 'lucide-react';
import api from '../../services/api';
import Pagination from '../../components/common/Pagination';
import ConfirmDeleteModal from '../../components/admin/ConfirmDeleteModal';
import { useAuth } from '../../context/AuthContext';

const ROLE_OPTIONS = [
  { value: 1, label: 'Quản trị viên (Admin)' },
  { value: 2, label: 'Khách hàng' },
  { value: 3, label: 'Nhân viên Kho' },
  { value: 4, label: 'Nhà cung cấp' },
  { value: 5, label: 'Nhân viên giao hàng (Shipper)' },
];

const ROLE_SELECT_STYLE = {
  1: 'bg-brand-50 text-brand-800 border-brand-200 hover:bg-brand-100',
  2: 'bg-status-info-bg text-status-info-text border-status-info-border hover:bg-status-info-border/30',
  3: 'bg-status-warning-bg text-status-warning-text border-status-warning-border hover:bg-status-warning-border/30',
  4: 'bg-status-success-bg text-status-success-text border-status-success-border hover:bg-status-success-border/30',
  5: 'bg-accent-50 text-accent-700 border-accent-200 hover:bg-accent-100',
};

const ROLE_AVATAR_STYLE = {
  1: 'bg-brand-700',
  2: 'bg-status-info-strong',
  3: 'bg-status-warning-strong',
  4: 'bg-status-success-strong',
  5: 'bg-accent-600',
};

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const VN_PHONE_REGEX = /^(0|\+84)[0-9]{9,10}$/;

const EMPTY_CREATE_FORM = {
  HoTen: '',
  Email: '',
  MatKhau: '',
  SoDienThoai: '',
  MaVaiTro: '2',
  MaNhaCungCap: '',
};

const AdminUsersPage = () => {
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 3;
  const [updatingRoleId, setUpdatingRoleId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Modal Thêm người dùng mới
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createForm, setCreateForm] = useState(EMPTY_CREATE_FORM);
  const [createErrors, setCreateErrors] = useState({});
  const [createSubmitError, setCreateSubmitError] = useState(null);
  const [creating, setCreating] = useState(false);
  const [showCreatePassword, setShowCreatePassword] = useState(false);
  const [suppliers, setSuppliers] = useState([]);
  const [loadingSuppliers, setLoadingSuppliers] = useState(false);

  // Fetch danh sách Nhà cung cấp khi mở modal thêm người dùng
  const fetchSuppliers = useCallback(async () => {
    setLoadingSuppliers(true);
    try {
      const res = await api.get('/admin/suppliers');
      setSuppliers(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (err) {
      toast.error(
        err.response?.data?.message || 'Không thể tải danh sách nhà cung cấp',
        { id: 'admin-users-suppliers-err' }
      );
    } finally {
      setLoadingSuppliers(false);
    }
  }, []);

  const openCreateModal = () => {
    setCreateForm(EMPTY_CREATE_FORM);
    setCreateErrors({});
    setCreateSubmitError(null);
    setShowCreatePassword(false);
    setCreateModalOpen(true);
    if (suppliers.length === 0) {
      fetchSuppliers();
    }
  };

  const closeCreateModal = useCallback(() => {
    if (creating) return;
    setCreateModalOpen(false);
    setCreateForm(EMPTY_CREATE_FORM);
    setCreateErrors({});
    setCreateSubmitError(null);
    setShowCreatePassword(false);
  }, [creating]);

  useEffect(() => {
    if (!createModalOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !creating) {
        closeCreateModal();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [createModalOpen, creating, closeCreateModal]);

  const handleCreateFieldChange = (field, value) => {
    setCreateForm((prev) => {
      const next = { ...prev, [field]: value };
      if (field === 'MaVaiTro' && Number(value) !== 4) {
        next.MaNhaCungCap = '';
      }
      return next;
    });
    setCreateErrors((prev) => {
      const updated = { ...prev, [field]: null };
      if (field === 'MaVaiTro' && Number(value) !== 4) {
        updated.MaNhaCungCap = null;
      }
      return updated;
    });
    if (createSubmitError) setCreateSubmitError(null);
  };

  const validateCreateForm = () => {
    const errs = {};
    const trimmedName = createForm.HoTen.trim();
    const trimmedEmail = createForm.Email.trim();
    const trimmedPhone = createForm.SoDienThoai.trim();
    const roleId = Number(createForm.MaVaiTro);

    if (!trimmedName) {
      errs.HoTen = 'Họ tên không được để trống';
    } else if (trimmedName.length < 2) {
      errs.HoTen = 'Họ tên phải có ít nhất 2 ký tự';
    } else if (trimmedName.length > 50) {
      errs.HoTen = 'Họ tên không được vượt quá 50 ký tự';
    }

    if (!trimmedEmail) {
      errs.Email = 'Email không được để trống';
    } else if (!EMAIL_REGEX.test(trimmedEmail)) {
      errs.Email = 'Email không đúng định dạng (VD: user@smartzone.vn)';
    }

    if (!createForm.MatKhau) {
      errs.MatKhau = 'Mật khẩu không được để trống';
    } else if (createForm.MatKhau.length < 6) {
      errs.MatKhau = 'Mật khẩu phải có ít nhất 6 ký tự';
    }

    if (trimmedPhone && !VN_PHONE_REGEX.test(trimmedPhone)) {
      errs.SoDienThoai = 'Số điện thoại không hợp lệ (10–11 số, bắt đầu bằng 0 hoặc +84)';
    }

    if (roleId === 4) {
      const parsedSupplierId = Number(createForm.MaNhaCungCap);
      if (!createForm.MaNhaCungCap || !Number.isInteger(parsedSupplierId) || parsedSupplierId <= 0) {
        errs.MaNhaCungCap = 'Vui lòng chọn Nhà cung cấp liên kết';
      }
    }

    setCreateErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleCreateUserSubmit = async (e) => {
    e.preventDefault();
    if (!validateCreateForm()) {
      return;
    }

    const roleId = Number(createForm.MaVaiTro);
    const payload = {
      HoTen: createForm.HoTen.trim(),
      TaiKhoan: createForm.HoTen.trim(),
      Email: createForm.Email.trim().toLowerCase(),
      MatKhau: createForm.MatKhau,
      SoDienThoai: createForm.SoDienThoai.trim() || null,
      MaVaiTro: roleId,
      MaNhaCungCap: roleId === 4 ? Number(createForm.MaNhaCungCap) : null,
      TrangThai: 1,
    };

    setCreating(true);
    setCreateSubmitError(null);
    try {
      const res = await api.post('/admin/users', payload);
      toast.success(
        res.data?.message || `Đã tạo tài khoản "${payload.HoTen}" thành công`,
        { id: 'admin-user-create-success' }
      );
      setCreateModalOpen(false);
      setCreateForm(EMPTY_CREATE_FORM);
      setCreateErrors({});
      setShowCreatePassword(false);
      setCurrentPage(1);
      fetchUsers();
    } catch (err) {
      const msg = err.response?.data?.message || 'Không thể tạo tài khoản người dùng';
      setCreateSubmitError(msg);
      toast.error(msg, { id: 'admin-user-create-error' });
    } finally {
      setCreating(false);
    }
  };

  // Fetch Users
  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/admin/users');
      setUsers(res.data?.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể tải danh sách người dùng');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  // Thống kê số lượng theo vai trò (1: Admin, 2: Customer, 3: Nhân viên Kho)
  const stats = useMemo(() => {
    let adminCount = 0;
    let warehouseCount = 0;
    let supplierCount = 0;
    let shipperCount = 0;
    let customerCount = 0;

    users.forEach((u) => {
      const role = Number(u.MaVaiTro);
      if (role === 1) adminCount++;
      else if (role === 3) warehouseCount++;
      else if (role === 4) supplierCount++;
      else if (role === 5) shipperCount++;
      else customerCount++;
    });

    return {
      total: users.length,
      adminCount,
      warehouseCount,
      supplierCount,
      shipperCount,
      customerCount,
    };
  }, [users]);

  // Đổi vai trò nhanh trong bảng -> Gọi PUT /api/v1/admin/users/:id/role
  const handleRoleChange = async (targetUser, nextRoleValue) => {
    const newRoleId = Number(nextRoleValue);
    const currentRoleId = Number(targetUser.MaVaiTro);
    if (!newRoleId || newRoleId === currentRoleId) return;

    const isSelf =
      currentUser &&
      Number(currentUser.MaNguoiDung) === Number(targetUser.MaNguoiDung);

    if (isSelf && newRoleId !== 1) {
      toast.error('Không thể tự hạ quyền tài khoản Admin đang đăng nhập', {
        id: 'self-role-err',
      });
      return;
    }

    // Role 4 (Nhà cung cấp) cần chọn công ty NCC -> chuyển sang trang chỉnh sửa
    if (newRoleId === 4) {
      toast('Vui lòng chọn Công ty Nhà cung cấp cho tài khoản này', {
        id: 'supplier-role-redirect',
      });
      navigate(`/admin/users/${targetUser.MaNguoiDung}/edit`);
      return;
    }

    setUpdatingRoleId(targetUser.MaNguoiDung);
    try {
      const res = await api.put(`/admin/users/${targetUser.MaNguoiDung}/role`, {
        maVaiTro: newRoleId,
      });

      const updatedData = res.data?.data;
      const roleLabel =
        ROLE_OPTIONS.find((r) => r.value === newRoleId)?.label ||
        updatedData?.TenVaiTro ||
        '';

      setUsers((prev) =>
        prev.map((u) =>
          Number(u.MaNguoiDung) === Number(targetUser.MaNguoiDung)
            ? {
                ...u,
                MaVaiTro: newRoleId,
                TenVaiTro: updatedData?.TenVaiTro || roleLabel,
              }
            : u
        )
      );

      toast.success(
        res.data?.message ||
          `Đã cập nhật vai trò tài khoản "${targetUser.TaiKhoan}" thành ${roleLabel}`,
        { id: `user-role-${targetUser.MaNguoiDung}` }
      );
    } catch (err) {
      toast.error(
        err.response?.data?.message || 'Không thể cập nhật vai trò người dùng',
        { id: `user-role-err-${targetUser.MaNguoiDung}` }
      );
    } finally {
      setUpdatingRoleId(null);
    }
  };

  // Delete User
  const handleDeleteUser = async (u) => {
    if (
      currentUser &&
      Number(currentUser.MaNguoiDung) === Number(u.MaNguoiDung)
    ) {
      toast.error('Bạn không thể tự xóa tài khoản của chính mình', {
        id: 'self-delete-err',
      });
      return;
    }

    setDeleteTarget(u);
  };

  const handleConfirmDeleteUser = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await api.delete(`/admin/users/${deleteTarget.MaNguoiDung}`);
      toast.success(res.data?.message || 'Xóa tài khoản thành công', {
        id: `user-delete-${deleteTarget.MaNguoiDung}`,
      });
      setDeleteTarget(null);
      fetchUsers();
    } catch (err) {
      toast.error(
        err.response?.data?.message || 'Không thể xóa tài khoản này',
        { id: `user-delete-err-${deleteTarget.MaNguoiDung}` }
      );
    } finally {
      setDeleting(false);
    }
  };

  // Filter list
  const filteredUsers = useMemo(() => {
    const keyword = searchTerm.toLowerCase().trim();
    return users.filter((u) => {
      const matchSearch =
        !keyword ||
        (u.TaiKhoan || '').toLowerCase().includes(keyword) ||
        (u.Email || '').toLowerCase().includes(keyword) ||
        (u.SoDienThoai || '').includes(searchTerm.trim()) ||
        (u.TenNhaCungCap || '').toLowerCase().includes(keyword);

      const role = Number(u.MaVaiTro);
      const matchRole =
        roleFilter === 'ALL' ||
        (roleFilter === 'ADMIN' && role === 1) ||
        (roleFilter === 'WAREHOUSE' && role === 3) ||
        (roleFilter === 'SUPPLIER' && role === 4) ||
        (roleFilter === 'SHIPPER' && role === 5) ||
        (roleFilter === 'USER' && role === 2);

      return matchSearch && matchRole;
    });
  }, [users, searchTerm, roleFilter]);

  // Reset về trang 1 khi đổi vai trò lọc hoặc từ khóa tìm kiếm
  useEffect(() => {
    setCurrentPage(1);
  }, [roleFilter, searchTerm]);

  const totalPages = Math.ceil(filteredUsers.length / ITEMS_PER_PAGE) || 1;
  const paginatedUsers = useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredUsers.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredUsers, currentPage]);

  return (
    <div className="max-w-7xl mx-auto w-full space-y-6">
      {/* ── Top Header & Action Bar ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-ink tracking-tight flex items-center gap-2.5">
            <Users className="w-6 h-6 text-brand-600 shrink-0" aria-hidden="true" />
            <span>Quản lý Người dùng</span>
          </h2>
          <p className="text-sm text-ink-muted mt-1">
            Tra cứu danh sách thành viên, cập nhật thông tin và phân quyền Admin, Kho, Nhà cung cấp, Shipper và Khách hàng.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={fetchUsers}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-surface-card border border-line text-ink-secondary hover:text-ink hover:border-line-strong hover:bg-surface-subtle text-xs font-semibold transition-colors cursor-pointer"
            title="Tải lại danh sách"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-brand-600' : ''}`}
              aria-hidden="true"
            />
            <span>Làm mới</span>
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Thêm người dùng</span>
          </button>
        </div>
      </div>

      {/* ── 4 Card Thống Kê Người Dùng ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: Tổng người dùng */}
        <div className="bg-surface-card border border-line rounded-2xl p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-ink-muted">Tổng người dùng</p>
            <p className="font-display text-2xl font-bold text-ink tabular-nums mt-1">
              {stats.total}
            </p>
            <span className="text-xs text-ink-subtle mt-0.5 block">
              Tài khoản đã đăng ký
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-brand-50 flex items-center justify-center text-brand-600 shrink-0">
            <Users className="w-5 h-5" aria-hidden="true" />
          </div>
        </div>

        {/* Card 2: Quản trị viên */}
        <div className="bg-surface-card border border-line rounded-2xl p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-ink-muted">Quản trị viên (Admin)</p>
            <p className="font-display text-2xl font-bold text-brand-700 tabular-nums mt-1">
              {stats.adminCount}
            </p>
            <span className="text-xs text-ink-subtle mt-0.5 block">
              Toàn quyền phê duyệt
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-brand-50 flex items-center justify-center text-brand-700 shrink-0">
            <Shield className="w-5 h-5" aria-hidden="true" />
          </div>
        </div>

        {/* Card 3: Nhân viên Kho */}
        <div className="bg-surface-card border border-line rounded-2xl p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-ink-muted">Nhân viên Kho</p>
            <p className="font-display text-2xl font-bold text-status-warning-strong tabular-nums mt-1">
              {stats.warehouseCount}
            </p>
            <span className="text-xs text-ink-subtle mt-0.5 block">
              Quản lý xuất nhập &amp; kiểm định
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-status-warning-bg flex items-center justify-center text-status-warning-strong shrink-0">
            <Warehouse className="w-5 h-5" aria-hidden="true" />
          </div>
        </div>

        {/* Card 4: Khách hàng */}
        <div className="bg-surface-card border border-line rounded-2xl p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-ink-muted">Khách hàng (User)</p>
            <p className="font-display text-2xl font-bold text-status-success-strong tabular-nums mt-1">
              {stats.customerCount}
            </p>
            <span className="text-xs text-ink-subtle mt-0.5 block">
              Người mua hàng tiêu dùng
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-status-success-bg flex items-center justify-center text-status-success-strong shrink-0">
            <UserCheck className="w-5 h-5" aria-hidden="true" />
          </div>
        </div>
      </div>

      {/* ── Unified Filter + Table Container ── */}
      <div className="bg-surface-card border border-line rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-line flex flex-col sm:flex-row gap-3">
          <div className="flex-1 relative">
            <Search
              className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              placeholder="Tìm kiếm theo Tài khoản, Email hoặc Số điện thoại..."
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

          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="user-role-filter" className="text-xs text-ink-muted whitespace-nowrap font-semibold">
              Vai trò:
            </label>
            <select
              id="user-role-filter"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="bg-surface-subtle border border-line rounded-xl px-3 py-2 text-xs text-ink-secondary font-semibold focus:outline-none focus:bg-surface-card focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 cursor-pointer"
            >
              <option value="ALL">Tất cả vai trò ({users.length})</option>
              <option value="ADMIN">Quản trị viên ({stats.adminCount})</option>
              <option value="WAREHOUSE">
                Nhân viên Kho ({stats.warehouseCount})
              </option>
              <option value="SUPPLIER">
                Nhà cung cấp ({stats.supplierCount})
              </option>
              <option value="SHIPPER">
                Shipper ({stats.shipperCount})
              </option>
              <option value="USER">Khách hàng ({stats.customerCount})</option>
            </select>
          </div>
        </div>

        {error ? (
          <div className="p-10 text-center space-y-3">
            <AlertCircle className="w-10 h-10 text-status-danger mx-auto" aria-hidden="true" />
            <p className="text-ink font-medium">{error}</p>
            <button
              type="button"
              onClick={fetchUsers}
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
                  <th className="pl-5 pr-2.5 py-3.5 w-12 text-center whitespace-nowrap">STT</th>
                  <th className="px-3 py-3.5">Tài khoản</th>
                  <th className="px-3 py-3.5">Email</th>
                  <th className="px-3 py-3.5 whitespace-nowrap">Số điện thoại</th>
                  <th className="px-3 py-3.5 text-center w-56 whitespace-nowrap">Vai trò</th>
                  <th className="pl-2.5 pr-5 py-3.5 text-center w-24 whitespace-nowrap">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line text-sm">
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i} className="animate-pulse">
                      <td className="pl-5 pr-2.5 py-4 text-center">
                        <div className="h-4 bg-surface-subtle rounded w-6 mx-auto" />
                      </td>
                      <td className="px-3 py-4">
                        <div className="h-4 bg-surface-subtle rounded w-28" />
                      </td>
                      <td className="px-3 py-4">
                        <div className="h-4 bg-surface-subtle rounded w-40" />
                      </td>
                      <td className="px-3 py-4">
                        <div className="h-4 bg-surface-subtle rounded w-28" />
                      </td>
                      <td className="px-3 py-4 text-center">
                        <div className="h-8 bg-surface-subtle rounded-xl w-44 mx-auto" />
                      </td>
                      <td className="pl-2.5 pr-5 py-4 text-center">
                        <div className="h-4 bg-surface-subtle rounded w-16 mx-auto" />
                      </td>
                    </tr>
                  ))
                ) : filteredUsers.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-6 py-14 text-center text-ink-muted"
                    >
                      <Users className="w-10 h-10 mx-auto mb-2 text-ink-subtle opacity-60" aria-hidden="true" />
                      <p className="font-medium">
                        {searchTerm || roleFilter !== 'ALL'
                          ? 'Không tìm thấy người dùng phù hợp với bộ lọc'
                          : 'Chưa có người dùng nào trong hệ thống'}
                      </p>
                    </td>
                  </tr>
                ) : (
                  paginatedUsers.map((u, index) => {
                    const roleNum = Number(u.MaVaiTro) || 2;
                    const isSelf =
                      currentUser &&
                      Number(currentUser.MaNguoiDung) === Number(u.MaNguoiDung);
                    const isUpdatingRole =
                      Number(updatingRoleId) === Number(u.MaNguoiDung);
                    const selectStyle =
                      ROLE_SELECT_STYLE[roleNum] ||
                      'bg-surface-subtle text-ink-secondary border-line';
                    const avatarTone =
                      ROLE_AVATAR_STYLE[roleNum] || 'bg-brand-700';

                    return (
                      <tr
                        key={u.MaNguoiDung}
                        className="hover:bg-surface-subtle/50 transition-colors"
                      >
                        {/* STT */}
                        <td className="pl-5 pr-2.5 py-4 text-center font-medium text-ink-subtle tabular-nums text-xs">
                          {(currentPage - 1) * ITEMS_PER_PAGE + index + 1}
                        </td>

                        {/* Tài khoản */}
                        <td className="px-3 py-4 font-semibold text-ink">
                          <div className="flex items-center gap-3">
                            <div
                              className={`w-8 h-8 rounded-full ${avatarTone} flex items-center justify-center text-xs font-bold text-white shrink-0`}
                            >
                              {(u.TaiKhoan?.[0] || 'U').toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="truncate">{u.TaiKhoan}</span>
                                {isSelf && (
                                  <span className="text-[11px] bg-brand-50 text-brand-700 px-1.5 py-0.5 rounded font-semibold shrink-0">
                                    Bạn
                                  </span>
                                )}
                              </div>
                              {roleNum === 4 && u.TenNhaCungCap && (
                                <p
                                  className="text-xs font-normal text-ink-muted flex items-center gap-1 mt-0.5 truncate max-w-[220px]"
                                  title={u.TenNhaCungCap}
                                >
                                  <Building2 className="w-3 h-3 text-status-success-strong shrink-0" aria-hidden="true" />
                                  <span className="truncate">{u.TenNhaCungCap}</span>
                                </p>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Email */}
                        <td className="px-3 py-4 text-ink-secondary font-medium text-xs">
                          <span className="truncate block max-w-[220px]" title={u.Email}>
                            {u.Email}
                          </span>
                        </td>

                        {/* Số điện thoại */}
                        <td className="px-3 py-4 text-ink-secondary font-mono tabular-nums text-xs whitespace-nowrap">
                          {u.SoDienThoai || (
                            <span className="text-ink-subtle italic font-sans">
                              Chưa có
                            </span>
                          )}
                        </td>

                        {/* Vai trò — Dropdown đổi vai trò nhanh (PUT /api/v1/admin/users/:id/role) */}
                        <td className="px-3 py-4 text-center">
                          <div className="relative inline-block w-52">
                            <select
                              aria-label={`Vai trò của ${u.TaiKhoan}`}
                              value={roleNum}
                              disabled={isSelf || isUpdatingRole}
                              onChange={(e) =>
                                handleRoleChange(u, e.target.value)
                              }
                              title={
                                isSelf
                                  ? 'Không thể tự thay đổi vai trò của tài khoản đang đăng nhập'
                                  : 'Chọn vai trò cho tài khoản'
                              }
                              className={`w-full appearance-none pl-3 pr-8 py-2 min-h-[38px] rounded-xl border text-xs font-semibold text-left transition-colors focus:outline-none focus:ring-2 focus:ring-brand-600/20 ${selectStyle} ${
                                isSelf || isUpdatingRole
                                  ? 'opacity-65 cursor-not-allowed'
                                  : 'cursor-pointer'
                              }`}
                            >
                              {ROLE_OPTIONS.map((opt) => (
                                <option
                                  key={opt.value}
                                  value={opt.value}
                                  className="bg-surface-card text-ink font-normal"
                                >
                                  {opt.label}
                                </option>
                              ))}
                            </select>

                            {isUpdatingRole ? (
                              <div className="absolute inset-0 flex items-center justify-center bg-surface-card/75 rounded-xl">
                                <Loader2 className="w-4 h-4 text-brand-600 animate-spin" aria-hidden="true" />
                              </div>
                            ) : (
                              <ChevronDown
                                className="w-3.5 h-3.5 text-ink-muted absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                                aria-hidden="true"
                              />
                            )}
                          </div>
                        </td>

                        {/* Thao tác */}
                        <td className="pl-2.5 pr-5 py-4 text-center whitespace-nowrap">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                navigate(`/admin/users/${u.MaNguoiDung}/edit`)
                              }
                              className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center text-ink-muted hover:text-brand-700 hover:bg-brand-50 rounded-lg transition-colors cursor-pointer"
                              title="Sửa thông tin / phân quyền"
                              aria-label={`Chỉnh sửa ${u.TaiKhoan}`}
                            >
                              <Edit3 className="w-4 h-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteUser(u)}
                              disabled={isSelf}
                              className={`p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg transition-colors ${
                                isSelf
                                  ? 'text-line-strong cursor-not-allowed'
                                  : 'text-ink-muted hover:text-status-danger hover:bg-status-danger-bg cursor-pointer'
                              }`}
                              title={
                                isSelf
                                  ? 'Không thể xóa tài khoản của chính mình'
                                  : 'Xóa tài khoản'
                              }
                              aria-label={`Xóa ${u.TaiKhoan}`}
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

        {filteredUsers.length > 0 && (
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={filteredUsers.length}
            itemsPerPage={ITEMS_PER_PAGE}
            onPageChange={setCurrentPage}
            className="border-t border-line"
          />
        )}
      </div>

      {/* ── Modal Thêm người dùng mới ── */}
      {createModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/55 animate-backdrop-in"
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-user-modal-title"
            onClick={closeCreateModal}
          >
            <div
              className="w-full max-w-lg bg-surface-card rounded-2xl shadow-modal overflow-hidden flex flex-col max-h-[90vh] animate-modal-in"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-line bg-surface-subtle/75 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center shrink-0">
                    <UserPlus className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h3
                      id="create-user-modal-title"
                      className="font-display text-base font-bold text-ink truncate"
                    >
                      Thêm người dùng mới
                    </h3>
                    <p className="text-xs text-ink-muted">
                      Khởi tạo tài khoản quản trị, nhân viên nội bộ, đối tác NCC hoặc khách hàng
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeCreateModal}
                  disabled={creating}
                  className="p-2 text-ink-subtle hover:text-ink hover:bg-surface-hover rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                  aria-label="Đóng hộp thoại"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              {/* Modal Form Body */}
              <form
                id="create-user-form"
                onSubmit={handleCreateUserSubmit}
                noValidate
                className="flex-1 overflow-y-auto p-6 space-y-4"
              >
                {createSubmitError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 p-3.5 rounded-xl bg-status-danger-bg border border-status-danger-border text-status-danger-text text-xs font-medium"
                  >
                    <AlertCircle className="w-4 h-4 text-status-danger shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{createSubmitError}</span>
                  </div>
                )}

                {/* Họ tên */}
                <div>
                  <label
                    htmlFor="create-user-hoten"
                    className="block text-xs font-semibold text-ink-secondary mb-1.5"
                  >
                    Họ tên <span className="text-status-danger">*</span>
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-ink-subtle">
                      <User className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <input
                      id="create-user-hoten"
                      type="text"
                      maxLength={50}
                      autoFocus
                      placeholder="Nguyễn Minh Khôi"
                      value={createForm.HoTen}
                      onChange={(e) => handleCreateFieldChange('HoTen', e.target.value)}
                      disabled={creating}
                      className={`w-full pl-10 pr-3.5 py-2.5 bg-surface-card border ${
                        createErrors.HoTen
                          ? 'border-status-danger focus:ring-status-danger/20'
                          : 'border-line focus:border-brand-600 focus:ring-brand-600/15'
                      } rounded-xl text-ink text-sm font-medium placeholder:text-ink-subtle focus:outline-none focus:ring-2 transition-colors disabled:bg-surface-subtle`}
                    />
                  </div>
                  {createErrors.HoTen && (
                    <p className="mt-1.5 text-xs text-status-danger-text font-medium flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{createErrors.HoTen}</span>
                    </p>
                  )}
                </div>

                {/* Email & Số điện thoại */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="create-user-email"
                      className="block text-xs font-semibold text-ink-secondary mb-1.5"
                    >
                      Email đăng nhập <span className="text-status-danger">*</span>
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-ink-subtle">
                        <Mail className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <input
                        id="create-user-email"
                        type="email"
                        placeholder="user@smartzone.vn"
                        value={createForm.Email}
                        onChange={(e) => handleCreateFieldChange('Email', e.target.value)}
                        disabled={creating}
                        className={`w-full pl-10 pr-3.5 py-2.5 bg-surface-card border ${
                          createErrors.Email
                            ? 'border-status-danger focus:ring-status-danger/20'
                            : 'border-line focus:border-brand-600 focus:ring-brand-600/15'
                        } rounded-xl text-ink text-sm font-medium placeholder:text-ink-subtle focus:outline-none focus:ring-2 transition-colors disabled:bg-surface-subtle`}
                      />
                    </div>
                    {createErrors.Email && (
                      <p className="mt-1.5 text-xs text-status-danger-text font-medium flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{createErrors.Email}</span>
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="create-user-phone"
                      className="block text-xs font-semibold text-ink-secondary mb-1.5"
                    >
                      Số điện thoại
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-ink-subtle">
                        <Phone className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <input
                        id="create-user-phone"
                        type="tel"
                        placeholder="0912345678"
                        value={createForm.SoDienThoai}
                        onChange={(e) => handleCreateFieldChange('SoDienThoai', e.target.value)}
                        disabled={creating}
                        className={`w-full pl-10 pr-3.5 py-2.5 bg-surface-card border ${
                          createErrors.SoDienThoai
                            ? 'border-status-danger focus:ring-status-danger/20'
                            : 'border-line focus:border-brand-600 focus:ring-brand-600/15'
                        } rounded-xl text-ink text-sm font-mono tabular-nums font-medium placeholder:font-sans placeholder:text-ink-subtle focus:outline-none focus:ring-2 transition-colors disabled:bg-surface-subtle`}
                      />
                    </div>
                    {createErrors.SoDienThoai && (
                      <p className="mt-1.5 text-xs text-status-danger-text font-medium flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{createErrors.SoDienThoai}</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Mật khẩu */}
                <div>
                  <label
                    htmlFor="create-user-password"
                    className="block text-xs font-semibold text-ink-secondary mb-1.5"
                  >
                    Mật khẩu <span className="text-status-danger">*</span>
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-ink-subtle">
                      <Lock className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <input
                      id="create-user-password"
                      type={showCreatePassword ? 'text' : 'password'}
                      placeholder="Nhập mật khẩu tối thiểu 6 ký tự..."
                      value={createForm.MatKhau}
                      onChange={(e) => handleCreateFieldChange('MatKhau', e.target.value)}
                      disabled={creating}
                      className={`w-full pl-10 pr-11 py-2.5 bg-surface-card border ${
                        createErrors.MatKhau
                          ? 'border-status-danger focus:ring-status-danger/20'
                          : 'border-line focus:border-brand-600 focus:ring-brand-600/15'
                      } rounded-xl text-ink text-sm font-medium placeholder:text-ink-subtle focus:outline-none focus:ring-2 transition-colors disabled:bg-surface-subtle`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowCreatePassword((prev) => !prev)}
                      disabled={creating}
                      className="absolute inset-y-0 right-0 px-3 flex items-center text-ink-subtle hover:text-ink transition-colors cursor-pointer"
                      aria-label={showCreatePassword ? 'Ẩn mật khẩu' : 'Hiển thị mật khẩu'}
                    >
                      {showCreatePassword ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {createErrors.MatKhau ? (
                    <p className="mt-1.5 text-xs text-status-danger-text font-medium flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{createErrors.MatKhau}</span>
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-ink-subtle">
                      Mật khẩu sẽ được mã hóa an toàn. Người dùng đăng nhập bằng Email và mật khẩu này.
                    </p>
                  )}
                </div>

                {/* Vai trò */}
                <div>
                  <label
                    htmlFor="create-user-role"
                    className="block text-xs font-semibold text-ink-secondary mb-1.5"
                  >
                    Vai trò hệ thống <span className="text-status-danger">*</span>
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-ink-subtle">
                      <Shield className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <select
                      id="create-user-role"
                      value={createForm.MaVaiTro}
                      onChange={(e) => handleCreateFieldChange('MaVaiTro', e.target.value)}
                      disabled={creating}
                      className="w-full appearance-none pl-10 pr-9 py-2.5 bg-surface-card border border-line focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 rounded-xl text-ink text-sm font-medium focus:outline-none transition-colors cursor-pointer disabled:bg-surface-subtle"
                    >
                      {ROLE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      className="w-4 h-4 text-ink-muted absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                  </div>
                </div>

                {/* Nhà cung cấp liên kết — Chỉ hiển thị khi chọn vai trò Nhà cung cấp (MaVaiTro === 4) */}
                {Number(createForm.MaVaiTro) === 4 && (
                  <div className="p-4 rounded-xl bg-status-success-bg/75 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <label
                        htmlFor="create-user-supplier"
                        className="text-xs font-bold text-status-success-text flex items-center gap-1.5"
                      >
                        <Building2 className="w-4 h-4 text-status-success-strong" aria-hidden="true" />
                        <span>Nhà cung cấp liên kết</span>
                        <span className="text-status-danger">*</span>
                      </label>
                      <span className="text-xs font-semibold text-status-success-text bg-surface-card px-2 py-0.5 rounded-md">
                        Bắt buộc với NCC
                      </span>
                    </div>

                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-status-success-strong">
                        <Building2 className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <select
                        id="create-user-supplier"
                        value={createForm.MaNhaCungCap}
                        onChange={(e) => handleCreateFieldChange('MaNhaCungCap', e.target.value)}
                        disabled={loadingSuppliers || creating}
                        className={`w-full appearance-none pl-10 pr-9 py-2.5 bg-surface-card border ${
                          createErrors.MaNhaCungCap
                            ? 'border-status-danger focus:ring-status-danger/20'
                            : 'border-status-success-border focus:border-status-success-strong focus:ring-status-success/20'
                        } rounded-xl text-ink text-sm font-medium focus:outline-none focus:ring-2 transition-colors disabled:bg-surface-subtle cursor-pointer`}
                      >
                        <option value="">
                          {loadingSuppliers
                            ? 'Đang tải danh sách Nhà cung cấp...'
                            : '-- Chọn Nhà cung cấp liên kết --'}
                        </option>
                        {suppliers.map((s) => (
                          <option key={s.MaNhaCungCap} value={s.MaNhaCungCap}>
                            {s.TenNhaCungCap}
                            {Number(s.TrangThai) === 0 ? ' (Ngừng hợp tác)' : ''}
                          </option>
                        ))}
                      </select>
                      <ChevronDown
                        className="w-4 h-4 text-status-success-strong absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                    </div>

                    {createErrors.MaNhaCungCap ? (
                      <p className="text-xs text-status-danger-text font-medium flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{createErrors.MaNhaCungCap}</span>
                      </p>
                    ) : (
                      <p className="text-xs text-ink-secondary">
                        Tài khoản sẽ được liên kết trực tiếp với đối tác này trên cổng Nhà cung cấp B2B.
                      </p>
                    )}

                    {!loadingSuppliers && suppliers.length === 0 && (
                      <p className="text-xs text-status-warning-text font-medium flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-status-warning-strong" aria-hidden="true" />
                        <span>Chưa có Nhà cung cấp nào. Hãy thêm Nhà cung cấp trước khi tạo tài khoản này.</span>
                      </p>
                    )}
                  </div>
                )}
              </form>

              {/* Modal Footer */}
              <div className="px-6 py-4 bg-canvas border-t border-line-subtle flex items-center justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={closeCreateModal}
                  disabled={creating}
                  className="px-4 py-2 rounded-xl border border-line bg-surface-card text-ink-secondary hover:bg-surface-subtle text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  form="create-user-form"
                  disabled={creating}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
                >
                  {creating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>Đang tạo...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" aria-hidden="true" />
                      <span>Tạo tài khoản</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      <ConfirmDeleteModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDeleteUser}
        title="Xác nhận xóa tài khoản"
        itemLabel="tài khoản"
        itemName={deleteTarget?.TaiKhoan || ''}
        loading={deleting}
      />
    </div>
  );
};

export default AdminUsersPage;
