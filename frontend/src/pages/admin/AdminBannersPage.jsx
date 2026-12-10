import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import {
  Image as ImageIcon,
  Plus,
  RefreshCw,
  Search,
  AlertCircle,
  Trash2,
  Edit3,
  X,
  UploadCloud,
  Link2,
  ArrowUpDown,
  CheckCircle2,
  EyeOff,
  Loader2,
  ExternalLink,
  AlertTriangle,
  LayoutTemplate,
  PanelRight,
  RotateCcw,
} from 'lucide-react';
import api from '../../services/api';
import Pagination from '../../components/common/Pagination';

const ITEMS_PER_PAGE = 6;
const MAX_FILE_SIZE_MB = 5;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;
const ALLOWED_IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'gif'];
const ALLOWED_IMAGE_MIMES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
];
const TITLE_MIN_LENGTH = 3;
const TITLE_MAX_LENGTH = 150;

const BANNER_TYPE_META = {
  Chinh: {
    value: 'Chinh',
    label: 'Banner chính',
    optionLabel: 'Banner chính (Slider lớn bên trái)',
    subtext: 'Slider lớn bên trái',
    hint: 'Khuyến nghị ảnh ngang tỷ lệ 16:5 (VD: 1600×500px) cho Slider lớn bên trái Trang chủ.',
    badgeClass: 'bg-brand-50 text-brand-700 border-brand-200',
  },
  Phu: {
    value: 'Phu',
    label: 'Banner phụ',
    optionLabel: 'Banner phụ (Khung dọc bên phải)',
    subtext: 'Khung dọc bên phải',
    hint: 'Khuyến nghị ảnh chữ nhật tỷ lệ ~16:7 (VD: 800×350px). Trang chủ hiển thị 2 banner phụ đang bật có thứ tự nhỏ nhất xếp dọc bên phải.',
    badgeClass: 'bg-status-warning-bg text-status-warning-text border-status-warning-border',
  },
};

const normalizeBannerType = (value) => {
  return String(value || '').trim().toLowerCase() === 'phu' ? 'Phu' : 'Chinh';
};

const parseStrictBannerType = (value) => {
  const normalized = String(value || '').trim().toLowerCase();
  if (normalized === 'chinh') return 'Chinh';
  if (normalized === 'phu') return 'Phu';
  return '';
};

const validateBannerTitle = (value) => {
  const title = String(value ?? '').trim();
  if (!title) return 'Tiêu đề banner không được để trống';
  if (title.length < TITLE_MIN_LENGTH) {
    return `Tiêu đề banner phải có ít nhất ${TITLE_MIN_LENGTH} ký tự`;
  }
  if (title.length > TITLE_MAX_LENGTH) {
    return `Tiêu đề banner không được vượt quá ${TITLE_MAX_LENGTH} ký tự`;
  }
  return null;
};

const validateBannerLink = (value) => {
  const raw = String(value ?? '').trim();
  if (!raw) return null;

  if (!/^(\/|https?:\/\/)/i.test(raw) || raw.startsWith('//')) {
    return 'Đường dẫn liên kết phải bắt đầu bằng "/", "http://" hoặc "https://"';
  }
  if (/\s/.test(raw)) {
    return 'Đường dẫn liên kết không được chứa khoảng trắng';
  }
  const isInternal = /^\/(?!\/)\S*$/.test(raw);
  const isExternal = /^https?:\/\/[^\s/$.?#][^\s]*$/i.test(raw);
  if (!isInternal && !isExternal) {
    return 'Đường dẫn liên kết không hợp lệ (VD: /products hoặc https://example.com)';
  }
  return null;
};

const validateBannerOrder = (value, isBadInput = false) => {
  if (isBadInput) {
    return 'Thứ tự hiển thị phải là số nguyên >= 0';
  }
  const raw = String(value ?? '').trim();
  if (!raw) {
    return 'Thứ tự hiển thị không được để trống';
  }
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw))) {
    return 'Thứ tự hiển thị phải là số nguyên >= 0';
  }
  return null;
};

const validateBannerImageFile = (file) => {
  if (!file) return 'Vui lòng chọn tệp hình ảnh';

  const fileName = String(file.name || '');
  const dotIndex = fileName.lastIndexOf('.');
  const ext = dotIndex >= 0 ? fileName.slice(dotIndex + 1).toLowerCase() : '';
  const mime = String(file.type || '').toLowerCase();

  const isValidExt = ALLOWED_IMAGE_EXTENSIONS.includes(ext);
  const isValidMime = !mime || ALLOWED_IMAGE_MIMES.includes(mime);

  if (!isValidExt || !isValidMime) {
    return 'Định dạng file không hợp lệ. Chỉ chấp nhận ảnh JPG, JPEG, PNG, WEBP hoặc GIF.';
  }

  if (file.size <= 0) {
    return 'Tệp hình ảnh rỗng hoặc bị hỏng.';
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
    return `Dung lượng ảnh (${sizeMb}MB) vượt quá giới hạn tối đa ${MAX_FILE_SIZE_MB}MB.`;
  }

  return null;
};

const validateBannerImageUrl = (value) => {
  const url = String(value ?? '').trim();
  if (!url) {
    return 'Vui lòng nhập URL hình ảnh hợp lệ';
  }
  if (/\s/.test(url)) {
    return 'URL hình ảnh không được chứa khoảng trắng';
  }
  if (url.startsWith('/')) {
    if (url.startsWith('//') || !/^\/(?!\/)\S+$/.test(url)) {
      return 'Đường dẫn ảnh nội bộ không hợp lệ (VD: /images/banner.jpg)';
    }
    return null;
  }
  if (/^https?:\/\//i.test(url)) {
    try {
      const parsed = new URL(url);
      if (
        !parsed.hostname ||
        ((!parsed.hostname.includes('.') ||
          parsed.hostname.startsWith('.') ||
          parsed.hostname.endsWith('.')) &&
          parsed.hostname !== 'localhost')
      ) {
        return 'URL hình ảnh không hợp lệ (VD: https://example.com/banner.jpg)';
      }
      return null;
    } catch {
      return 'URL hình ảnh không hợp lệ (VD: https://example.com/banner.jpg)';
    }
  }
  return 'URL ảnh phải bắt đầu bằng "http://", "https://" hoặc "/"';
};

const INITIAL_FORM = {
  TieuDe: '',
  MoTaNgan: '',
  LienKetDich: '',
  LoaiBanner: '',
  ThuTuHienThi: '1',
  TrangThai: 1,
};

/**
 * Trang Quản lý Banner quảng cáo (Admin)
 * Hỗ trợ: Danh sách, phân loại Banner chính/phụ, lọc, tìm kiếm, bật/tắt nhanh, thêm/sửa bằng modal createPortal, xóa banner.
 */
const AdminBannersPage = () => {
  const [banners, setBanners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL'); // ALL | Chinh | Phu
  const [statusFilter, setStatusFilter] = useState('ALL'); // ALL | ACTIVE | INACTIVE
  const [currentPage, setCurrentPage] = useState(1);

  // Toggle / Delete states
  const [togglingId, setTogglingId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Add / Edit Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBanner, setEditingBanner] = useState(null);
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [hasEditedOrder, setHasEditedOrder] = useState(false);
  const [imageInputMode, setImageInputMode] = useState('file'); // 'file' | 'url'
  const [imageFile, setImageFile] = useState(null);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [imagePreviewUrl, setImagePreviewUrl] = useState('');
  const [imageLoadError, setImageLoadError] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [formErrors, setFormErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const fileInputRef = useRef(null);
  const orderInputRef = useRef(null);
  const objectUrlRef = useRef('');

  const revokeObjectUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = '';
    }
  }, []);

  useEffect(() => {
    return () => revokeObjectUrl();
  }, [revokeObjectUrl]);

  // Fetch danh sách banner từ Admin API
  const fetchBanners = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/admin/banners');
      setBanners(res.data?.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể tải danh sách banner');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBanners();
  }, [fetchBanners]);

  // Lock body scroll & Escape listener khi modal đang mở
  useEffect(() => {
    const hasModal = isModalOpen || Boolean(deleteTarget);
    if (hasModal) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (deleteTarget && !deleting) {
          setDeleteTarget(null);
        } else if (isModalOpen && !submitting) {
          handleCloseModal();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isModalOpen, deleteTarget, submitting, deleting]);

  // Thống kê nhanh
  const stats = useMemo(() => {
    const total = banners.length;
    const activeBanners = banners.filter((b) => Number(b.TrangThai) === 1);
    const active = activeBanners.length;
    const inactive = total - active;
    const mainCount = banners.filter((b) => normalizeBannerType(b.LoaiBanner) === 'Chinh').length;
    const sideCount = total - mainCount;
    const activeMainCount = activeBanners.filter(
      (b) => normalizeBannerType(b.LoaiBanner) === 'Chinh'
    ).length;
    const activeSideCount = active - activeMainCount;
    return {
      total,
      active,
      inactive,
      mainCount,
      sideCount,
      activeMainCount,
      activeSideCount,
    };
  }, [banners]);

  const getNextOrderForType = useCallback(
    (bannerType) => {
      const sameType = banners.filter(
        (b) => normalizeBannerType(b.LoaiBanner) === normalizeBannerType(bannerType)
      );
      return sameType.length > 0
        ? Math.max(...sameType.map((b) => Number(b.ThuTuHienThi) || 0)) + 1
        : 1;
    },
    [banners]
  );

  // Lọc & tìm kiếm
  const filteredBanners = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return banners.filter((b) => {
      const bannerType = normalizeBannerType(b.LoaiBanner);
      const matchesType = typeFilter === 'ALL' || bannerType === typeFilter;
      if (!matchesType) return false;

      const matchesStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'ACTIVE' && Number(b.TrangThai) === 1) ||
        (statusFilter === 'INACTIVE' && Number(b.TrangThai) !== 1);

      if (!matchesStatus) return false;
      if (!q) return true;

      return (
        (b.TieuDe || '').toLowerCase().includes(q) ||
        (b.MoTaNgan || '').toLowerCase().includes(q) ||
        (b.LienKetDich || '').toLowerCase().includes(q)
      );
    });
  }, [banners, searchTerm, typeFilter, statusFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, typeFilter, statusFilter]);

  const totalPages = Math.ceil(filteredBanners.length / ITEMS_PER_PAGE) || 1;
  const paginatedBanners = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredBanners.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredBanners, currentPage]);

  const clearFieldError = useCallback((field) => {
    setFormErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }, []);

  // Đóng Modal Thêm/Sửa
  const handleCloseModal = () => {
    if (submitting) return;
    revokeObjectUrl();
    setIsModalOpen(false);
    setEditingBanner(null);
    setFormData(INITIAL_FORM);
    setHasEditedOrder(false);
    setImageInputMode('file');
    setImageFile(null);
    setImageUrlInput('');
    setImagePreviewUrl('');
    setImageLoadError(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setFormErrors({});
    setIsDragging(false);
  };

  // Mở Modal Thêm mới
  const handleOpenCreateModal = () => {
    revokeObjectUrl();
    const initialType =
      typeFilter === 'Phu' ? 'Phu' : typeFilter === 'Chinh' ? 'Chinh' : '';
    const nextOrder = initialType ? getNextOrderForType(initialType) : 1;
    setEditingBanner(null);
    setFormData({
      ...INITIAL_FORM,
      LoaiBanner: initialType,
      ThuTuHienThi: String(nextOrder),
    });
    setHasEditedOrder(false);
    setImageInputMode('file');
    setImageFile(null);
    setImageUrlInput('');
    setImagePreviewUrl('');
    setImageLoadError(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setFormErrors({});
    setIsModalOpen(true);
  };

  // Mở Modal Chỉnh sửa
  const handleOpenEditModal = (banner) => {
    revokeObjectUrl();
    setEditingBanner(banner);
    setFormData({
      TieuDe: banner.TieuDe || '',
      MoTaNgan: banner.MoTaNgan || '',
      LienKetDich: banner.LienKetDich || '',
      LoaiBanner: parseStrictBannerType(banner.LoaiBanner),
      ThuTuHienThi: String(banner.ThuTuHienThi ?? 1),
      TrangThai: Number(banner.TrangThai) === 1 ? 1 : 0,
    });
    setHasEditedOrder(true);
    setImageInputMode('file');
    setImageFile(null);
    setImageUrlInput('');
    setImagePreviewUrl(banner.HinhAnh || '');
    setImageLoadError(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setFormErrors({});
    setIsModalOpen(true);
  };

  // Chuyển chế độ Tải file / Nhập URL ảnh
  const handleSwitchImageMode = (mode) => {
    if (mode === imageInputMode) return;
    setImageInputMode(mode);
    setImageLoadError(false);
    clearFieldError('HinhAnh');

    if (mode === 'file') {
      if (imageFile && objectUrlRef.current) {
        setImagePreviewUrl(objectUrlRef.current);
      } else {
        setImagePreviewUrl(editingBanner?.HinhAnh || '');
      }
    } else {
      const trimmedUrl = imageUrlInput.trim();
      if (trimmedUrl) {
        const isPreviewable = /^(\/(?!\/)\S+|https?:\/\/\S+)$/i.test(trimmedUrl);
        setImagePreviewUrl(isPreviewable ? trimmedUrl : '');
      } else {
        setImagePreviewUrl(editingBanner?.HinhAnh || '');
      }
    }
  };

  // Xử lý chọn file ảnh từ máy (kiểm tra định dạng + dung lượng ngay lập tức)
  const handleSelectImageFile = (file) => {
    if (!file) return;

    const fileError = validateBannerImageFile(file);
    if (fileError) {
      revokeObjectUrl();
      setImageFile(null);
      setImagePreviewUrl(editingBanner?.HinhAnh || '');
      setImageLoadError(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      setFormErrors((prev) => ({
        ...prev,
        HinhAnh: fileError,
      }));
      return;
    }

    revokeObjectUrl();
    const previewUrl = URL.createObjectURL(file);
    objectUrlRef.current = previewUrl;
    setImageInputMode('file');
    setImageFile(file);
    setImagePreviewUrl(previewUrl);
    setImageLoadError(false);
    clearFieldError('HinhAnh');
  };

  const handleImageUrlChange = (rawUrl) => {
    setImageUrlInput(rawUrl);
    setImageLoadError(false);
    clearFieldError('HinhAnh');

    const trimmed = rawUrl.trim();
    if (!trimmed) {
      setImagePreviewUrl(editingBanner?.HinhAnh || '');
      return;
    }
    const isPreviewable = /^(\/(?!\/)\S+|https?:\/\/\S+)$/i.test(trimmed);
    setImagePreviewUrl(isPreviewable ? trimmed : '');
  };

  const handleClearSelectedFile = () => {
    revokeObjectUrl();
    setImageFile(null);
    setImagePreviewUrl(editingBanner?.HinhAnh || '');
    setImageLoadError(false);
    clearFieldError('HinhAnh');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Validate Form
  const validateForm = () => {
    const nextErrors = {};

    if (!['Chinh', 'Phu'].includes(formData.LoaiBanner)) {
      nextErrors.LoaiBanner = 'Vui lòng chọn loại banner (Banner chính hoặc Banner phụ)';
    }

    if (imageInputMode === 'file') {
      if (!imageFile && !editingBanner?.HinhAnh) {
        nextErrors.HinhAnh = 'Vui lòng chọn tệp hình ảnh banner (hoặc chuyển sang nhập URL ảnh)';
      }
    } else {
      const trimmedUrl = imageUrlInput.trim();
      if (!editingBanner?.HinhAnh || trimmedUrl !== '') {
        const urlErr = trimmedUrl
          ? validateBannerImageUrl(trimmedUrl)
          : 'Vui lòng nhập URL ảnh hợp lệ hoặc tải ảnh từ máy';
        if (urlErr) {
          nextErrors.HinhAnh = urlErr;
        }
      }
    }

    const titleErr = validateBannerTitle(formData.TieuDe);
    if (titleErr) {
      nextErrors.TieuDe = titleErr;
    }

    const linkErr = validateBannerLink(formData.LienKetDich);
    if (linkErr) {
      nextErrors.LienKetDich = linkErr;
    }

    const orderErr = validateBannerOrder(
      formData.ThuTuHienThi,
      Boolean(orderInputRef.current?.validity?.badInput)
    );
    if (orderErr) {
      nextErrors.ThuTuHienThi = orderErr;
    }

    setFormErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      const fieldIdMap = {
        LoaiBanner: 'banner-type-select',
        HinhAnh: imageInputMode === 'url' ? 'banner-image-url-input' : 'banner-image-dropzone',
        TieuDe: 'banner-title-input',
        LienKetDich: 'banner-link-input',
        ThuTuHienThi: 'banner-order-input',
      };
      const firstErrorKey = ['LoaiBanner', 'HinhAnh', 'TieuDe', 'LienKetDich', 'ThuTuHienThi'].find(
        (key) => nextErrors[key]
      );
      if (firstErrorKey) {
        requestAnimationFrame(() => {
          const el = document.getElementById(fieldIdMap[firstErrorKey]);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            if (typeof el.focus === 'function' && firstErrorKey !== 'HinhAnh') {
              el.focus();
            }
          }
        });
      }
    }

    return Object.keys(nextErrors).length === 0;
  };

  // Submit Thêm / Sửa Banner
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) {
      toast.error('Vui lòng kiểm tra lại các trường thông tin bị lỗi', {
        id: 'banner-validate-err',
      });
      return;
    }

    const payload = new FormData();
    payload.append('TieuDe', formData.TieuDe.trim());
    payload.append('MoTaNgan', formData.MoTaNgan.trim());
    payload.append('LienKetDich', formData.LienKetDich.trim());
    payload.append('LoaiBanner', normalizeBannerType(formData.LoaiBanner));
    payload.append('ThuTuHienThi', String(Number(formData.ThuTuHienThi)));
    payload.append('TrangThai', String(formData.TrangThai));
    if (imageInputMode === 'file' && imageFile) {
      payload.append('HinhAnh', imageFile);
    } else if (imageInputMode === 'url' && imageUrlInput.trim()) {
      payload.append('HinhAnh', imageUrlInput.trim());
    }

    setSubmitting(true);
    try {
      if (editingBanner) {
        const res = await api.put(
          `/admin/banners/${editingBanner.MaBanner}`,
          payload,
          {
            headers: { 'Content-Type': 'multipart/form-data' },
            timeout: 30000,
          }
        );
        toast.success(res.data?.message || 'Cập nhật banner thành công', {
          id: `banner-save-${editingBanner.MaBanner}`,
        });
      } else {
        const res = await api.post('/admin/banners', payload, {
          headers: { 'Content-Type': 'multipart/form-data' },
          timeout: 30000,
        });
        toast.success(res.data?.message || 'Thêm banner mới thành công', {
          id: 'banner-save-new',
        });
      }

      revokeObjectUrl();
      setIsModalOpen(false);
      setEditingBanner(null);
      setFormData(INITIAL_FORM);
      setHasEditedOrder(false);
      setImageInputMode('file');
      setImageFile(null);
      setImageUrlInput('');
      setImagePreviewUrl('');
      setImageLoadError(false);
      setFormErrors({});
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      await fetchBanners();
    } catch (err) {
      const msg = err.response?.data?.message || 'Không thể lưu banner. Vui lòng thử lại.';
      toast.error(msg, { id: 'banner-save-err' });
    } finally {
      setSubmitting(false);
    }
  };

  // Toggle nhanh trạng thái Bật/Tắt
  const handleToggleStatus = async (banner) => {
    setTogglingId(banner.MaBanner);
    try {
      const res = await api.patch(`/admin/banners/${banner.MaBanner}/toggle`);
      const updated = res.data?.data;
      const newStatus =
        updated?.TrangThai !== undefined
          ? Number(updated.TrangThai)
          : Number(banner.TrangThai) === 1
            ? 0
            : 1;

      setBanners((prev) =>
        prev.map((item) =>
          item.MaBanner === banner.MaBanner
            ? { ...item, ...(updated || {}), TrangThai: newStatus }
            : item
        )
      );

      toast.success(
        res.data?.message ||
          (newStatus === 1 ? 'Đã bật hiển thị banner' : 'Đã ẩn banner'),
        { id: `banner-toggle-${banner.MaBanner}` }
      );
    } catch (err) {
      toast.error(
        err.response?.data?.message || 'Không thể cập nhật trạng thái banner',
        { id: `banner-toggle-err-${banner.MaBanner}` }
      );
    } finally {
      setTogglingId(null);
    }
  };

  // Xóa banner
  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await api.delete(`/admin/banners/${deleteTarget.MaBanner}`);
      toast.success(res.data?.message || 'Xóa banner thành công', {
        id: `banner-delete-${deleteTarget.MaBanner}`,
      });
      setBanners((prev) =>
        prev.filter((item) => item.MaBanner !== deleteTarget.MaBanner)
      );
      setDeleteTarget(null);
    } catch (err) {
      toast.error(
        err.response?.data?.message || 'Không thể xóa banner này',
        { id: `banner-delete-err-${deleteTarget.MaBanner}` }
      );
    } finally {
      setDeleting(false);
    }
  };

  const hasNewImagePreview =
    (imageInputMode === 'file' && Boolean(imageFile)) ||
    (imageInputMode === 'url' && Boolean(imageUrlInput.trim()));

  return (
    <div className="max-w-7xl mx-auto w-full space-y-6">
      {/* ── Top Header & Action Bar ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-ink tracking-tight flex items-center gap-2.5">
            <ImageIcon className="w-6 h-6 text-brand-600 shrink-0" aria-hidden="true" />
            <span>Quản lý Banner Quảng cáo</span>
          </h2>
          <p className="text-sm text-ink-muted mt-1">
            Quản lý hình ảnh slider chính bên trái, 2 banner phụ bên phải, liên kết điều hướng và thứ tự hiển thị.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={fetchBanners}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-surface-card border border-line text-ink-secondary hover:text-ink hover:border-line-strong hover:bg-surface-subtle text-xs font-semibold transition-colors cursor-pointer"
            title="Tải lại danh sách"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-brand-600' : ''}`} aria-hidden="true" />
            <span>Làm mới</span>
          </button>

          <button
            type="button"
            onClick={handleOpenCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-700 hover:bg-brand-800 text-white font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Thêm banner mới</span>
          </button>
        </div>
      </div>

      {/* ── Stats Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-surface-card border border-line rounded-2xl p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-ink-muted">Tổng số Banner</p>
            <p className="font-display text-2xl font-bold text-ink tabular-nums mt-1">{stats.total}</p>
            <span className="text-xs text-ink-subtle tabular-nums mt-0.5 block">
              {stats.mainCount} banner chính · {stats.sideCount} banner phụ
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-brand-50 flex items-center justify-center text-brand-600 shrink-0">
            <ImageIcon className="w-5 h-5" aria-hidden="true" />
          </div>
        </div>

        <div className="bg-surface-card border border-line rounded-2xl p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-ink-muted">Đang hiển thị</p>
            <p className="font-display text-2xl font-bold text-status-success-strong tabular-nums mt-1">{stats.active}</p>
            <span className="text-xs text-status-success-text font-medium tabular-nums mt-0.5 block">
              {stats.activeMainCount} chính · {stats.activeSideCount} phụ đang bật
            </span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-status-success-bg flex items-center justify-center text-status-success-strong shrink-0">
            <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
          </div>
        </div>

        <div className="bg-surface-card border border-line rounded-2xl p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-ink-muted">Đang tạm ẩn</p>
            <p className="font-display text-2xl font-bold text-status-warning-strong tabular-nums mt-1">{stats.inactive}</p>
            <span className="text-xs text-ink-subtle mt-0.5 block">Không hiển thị với khách hàng</span>
          </div>
          <div className="w-11 h-11 rounded-xl bg-status-warning-bg flex items-center justify-center text-status-warning-strong shrink-0">
            <EyeOff className="w-5 h-5" aria-hidden="true" />
          </div>
        </div>
      </div>

      {/* ── Unified Filter & Banner Table ── */}
      <div className="bg-surface-card border border-line rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-line flex flex-col xl:flex-row items-stretch xl:items-center gap-3">
          <div className="flex-1 min-w-0 relative">
            <Search
              className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              placeholder="Tìm kiếm theo tiêu đề, mô tả hoặc liên kết đích..."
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

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {/* Bộ lọc theo loại banner */}
            <div className="flex items-center gap-1 bg-surface-subtle rounded-xl p-1">
              {[
                { id: 'ALL', label: 'Tất cả loại', count: stats.total },
                { id: 'Chinh', label: 'Banner chính', count: stats.mainCount },
                { id: 'Phu', label: 'Banner phụ', count: stats.sideCount },
              ].map((tab) => {
                const isSelected = typeFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setTypeFilter(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-brand-700 text-white'
                        : 'text-ink-secondary hover:bg-surface-hover hover:text-ink'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[11px] font-bold tabular-nums ${
                        isSelected
                          ? 'bg-white/20 text-white'
                          : 'bg-surface-card text-ink-muted'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Bộ lọc theo trạng thái bật/ẩn */}
            <div className="flex items-center gap-1 bg-surface-subtle rounded-xl p-1">
              {[
                { id: 'ALL', label: 'Tất cả' },
                { id: 'ACTIVE', label: 'Đang bật' },
                { id: 'INACTIVE', label: 'Đang ẩn' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    statusFilter === tab.id
                      ? 'bg-surface-card text-brand-700'
                      : 'text-ink-secondary hover:text-ink'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {error ? (
          <div className="p-10 text-center space-y-3">
            <AlertCircle className="w-10 h-10 text-status-danger mx-auto" aria-hidden="true" />
            <p className="text-ink font-medium">{error}</p>
            <button
              type="button"
              onClick={fetchBanners}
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
                  <th className="px-3 py-3.5 w-40 xl:w-48 whitespace-nowrap">Ảnh Banner</th>
                  <th className="px-3 py-3.5">Tiêu đề</th>
                  <th className="px-3 py-3.5 whitespace-nowrap">Loại banner</th>
                  <th className="px-3 py-3.5 whitespace-nowrap">Liên kết đích</th>
                  <th className="px-3 py-3.5 w-20 text-right whitespace-nowrap">Thứ tự</th>
                  <th className="px-3 py-3.5 w-24 text-center whitespace-nowrap">Hiển thị</th>
                  <th className="pl-2.5 pr-5 py-3.5 w-24 text-center whitespace-nowrap">Thao tác</th>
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
                        <div className="w-36 xl:w-44 aspect-[16/5] bg-surface-subtle rounded-xl" />
                      </td>
                      <td className="px-3 py-4 space-y-2">
                        <div className="h-4 bg-surface-subtle rounded w-36" />
                        <div className="h-3 bg-surface-subtle rounded w-28" />
                      </td>
                      <td className="px-3 py-4">
                        <div className="h-6 bg-surface-subtle rounded-full w-24" />
                      </td>
                      <td className="px-3 py-4">
                        <div className="h-6 bg-surface-subtle rounded-lg w-24" />
                      </td>
                      <td className="px-3 py-4 text-right">
                        <div className="h-6 bg-surface-subtle rounded-lg w-10 ml-auto" />
                      </td>
                      <td className="px-3 py-4 text-center">
                        <div className="h-6 bg-surface-subtle rounded-full w-11 mx-auto" />
                      </td>
                      <td className="pl-2.5 pr-5 py-4 text-center">
                        <div className="h-8 bg-surface-subtle rounded-lg w-16 mx-auto" />
                      </td>
                    </tr>
                  ))
                ) : filteredBanners.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-16 text-center text-ink-muted">
                      <ImageIcon className="w-10 h-10 mx-auto mb-3 text-ink-subtle opacity-60" aria-hidden="true" />
                      <p className="text-ink font-semibold">
                        {searchTerm || statusFilter !== 'ALL' || typeFilter !== 'ALL'
                          ? 'Không tìm thấy banner phù hợp bộ lọc'
                          : 'Chưa có banner nào trong hệ thống'}
                      </p>
                      {searchTerm || statusFilter !== 'ALL' || typeFilter !== 'ALL' ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchTerm('');
                            setTypeFilter('ALL');
                            setStatusFilter('ALL');
                          }}
                          className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-surface-subtle text-ink-secondary hover:bg-surface-hover text-xs font-semibold transition-colors cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Đặt lại bộ lọc</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleOpenCreateModal}
                          className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-50 text-brand-700 hover:bg-brand-100 text-xs font-semibold transition-colors cursor-pointer"
                        >
                          <Plus className="w-4 h-4" aria-hidden="true" />
                          <span>Thêm banner đầu tiên</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  paginatedBanners.map((banner, index) => {
                    const isActive = Number(banner.TrangThai) === 1;
                    const isToggling = togglingId === banner.MaBanner;
                    const bannerType = normalizeBannerType(banner.LoaiBanner);
                    const typeMeta = BANNER_TYPE_META[bannerType];
                    const isSideBanner = bannerType === 'Phu';

                    return (
                      <tr key={banner.MaBanner} className="hover:bg-surface-subtle/50 transition-colors">
                        {/* STT */}
                        <td className="pl-5 pr-2.5 py-4 text-center font-medium text-ink-subtle tabular-nums text-xs">
                          {(currentPage - 1) * ITEMS_PER_PAGE + index + 1}
                        </td>

                        {/* Ảnh preview */}
                        <td className="px-3 py-3.5">
                          <div
                            className={`w-36 xl:w-44 ${
                              isSideBanner ? 'aspect-[16/7]' : 'aspect-[16/5]'
                            } rounded-xl overflow-hidden border border-line bg-surface-subtle relative`}
                          >
                            {banner.HinhAnh ? (
                              <img
                                src={banner.HinhAnh}
                                alt={banner.TieuDe}
                                className="w-full h-full object-cover"
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none';
                                  if (e.currentTarget.nextSibling) {
                                    e.currentTarget.nextSibling.style.display = 'flex';
                                  }
                                }}
                              />
                            ) : null}
                            <div
                              className="w-full h-full items-center justify-center text-ink-subtle bg-surface-subtle"
                              style={{ display: banner.HinhAnh ? 'none' : 'flex' }}
                            >
                              <ImageIcon className="w-5 h-5" aria-hidden="true" />
                            </div>
                          </div>
                        </td>

                        {/* Tiêu đề & Mô tả ngắn */}
                        <td className="px-3 py-4 min-w-0">
                          <div className="font-semibold text-ink line-clamp-1" title={banner.TieuDe}>
                            {banner.TieuDe}
                          </div>
                          {banner.MoTaNgan ? (
                            <p className="text-xs text-ink-muted mt-0.5 line-clamp-2 max-w-[220px] xl:max-w-xs" title={banner.MoTaNgan}>
                              {banner.MoTaNgan}
                            </p>
                          ) : (
                            <span className="text-xs italic text-ink-subtle mt-0.5 block">
                              Không có mô tả ngắn
                            </span>
                          )}
                        </td>

                        {/* Badge phân biệt Banner chính / Banner phụ */}
                        <td className="px-3 py-4">
                          <div className="flex flex-col items-start gap-1">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-xs font-semibold whitespace-nowrap ${typeMeta.badgeClass}`}
                            >
                              {isSideBanner ? (
                                <PanelRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              ) : (
                                <LayoutTemplate className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              )}
                              <span>{typeMeta.label}</span>
                            </span>
                            <span className="text-[11px] text-ink-subtle pl-0.5 whitespace-nowrap">
                              {typeMeta.subtext}
                            </span>
                          </div>
                        </td>

                        {/* Liên kết đích */}
                        <td className="px-3 py-4">
                          {banner.LienKetDich ? (
                            <span
                              title={banner.LienKetDich}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-subtle text-ink-secondary font-mono text-xs max-w-[140px] xl:max-w-[180px] truncate"
                            >
                              <Link2 className="w-3.5 h-3.5 text-brand-600 shrink-0" aria-hidden="true" />
                              <span className="truncate">{banner.LienKetDich}</span>
                            </span>
                          ) : (
                            <span className="text-xs text-ink-subtle italic whitespace-nowrap">Không gắn liên kết</span>
                          )}
                        </td>

                        {/* Thứ tự hiển thị */}
                        <td className="px-3 py-4 text-right">
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-brand-50 text-brand-700 font-bold tabular-nums text-xs whitespace-nowrap">
                            <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                            <span>{banner.ThuTuHienThi}</span>
                          </span>
                        </td>

                        {/* Công tắc gạt Bật/Tắt nhanh */}
                        <td className="px-3 py-4 text-center">
                          <div className="flex flex-col items-center gap-1">
                            <button
                              type="button"
                              disabled={isToggling}
                              onClick={() => handleToggleStatus(banner)}
                              aria-label={isActive ? 'Ẩn banner' : 'Bật hiển thị banner'}
                              title={isActive ? 'Đang bật — bấm để ẩn' : 'Đang ẩn — bấm để bật'}
                              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-brand-600/25 ${
                                isActive ? 'bg-brand-700' : 'bg-line-strong'
                              } ${isToggling ? 'opacity-50 cursor-not-allowed' : ''}`}
                            >
                              <span
                                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-surface-card transition duration-200 ease-in-out ${
                                  isActive ? 'translate-x-5' : 'translate-x-0'
                                }`}
                              />
                            </button>
                            <span
                              className={`text-[11px] font-semibold whitespace-nowrap ${
                                isActive ? 'text-status-success-text' : 'text-ink-subtle'
                              }`}
                            >
                              {isActive ? 'Đang bật' : 'Đang ẩn'}
                            </span>
                          </div>
                        </td>

                        {/* Thao tác */}
                        <td className="pl-2.5 pr-5 py-4 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenEditModal(banner)}
                              className="p-2 min-w-[34px] min-h-[34px] flex items-center justify-center text-ink-muted hover:text-brand-700 hover:bg-brand-50 rounded-lg transition-colors cursor-pointer"
                              title="Chỉnh sửa banner"
                              aria-label={`Chỉnh sửa ${banner.TieuDe}`}
                            >
                              <Edit3 className="w-4 h-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(banner)}
                              className="p-2 min-w-[34px] min-h-[34px] flex items-center justify-center text-ink-muted hover:text-status-danger hover:bg-status-danger-bg rounded-lg transition-colors cursor-pointer"
                              title="Xóa banner"
                              aria-label={`Xóa ${banner.TieuDe}`}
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

        {filteredBanners.length > 0 && (
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={filteredBanners.length}
            itemsPerPage={ITEMS_PER_PAGE}
            onPageChange={setCurrentPage}
            className="border-t border-line"
          />
        )}
      </div>

      {/* ── MODAL THÊM / SỬA BANNER (createPortal phủ kín màn hình) ── */}
      {isModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-50 bg-ink/55 flex items-center justify-center p-4 overflow-y-auto"
            onClick={(e) => {
              if (e.target === e.currentTarget) handleCloseModal();
            }}
          >
            <div className="bg-surface-card rounded-2xl max-w-2xl w-full shadow-modal overflow-hidden my-auto">
              {/* Modal Header */}
              <div className="px-6 py-4 bg-surface-subtle/75 border-b border-line flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center shrink-0">
                    <ImageIcon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-bold text-ink">
                      {editingBanner ? 'Chỉnh sửa Banner' : 'Thêm Banner Mới'}
                    </h2>
                    <p className="text-xs text-ink-muted">
                      {formData.LoaiBanner
                        ? BANNER_TYPE_META[normalizeBannerType(formData.LoaiBanner)].hint
                        : 'Chọn Banner chính (Slider lớn) hoặc Banner phụ (Khung dọc bên phải).'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCloseModal}
                  disabled={submitting}
                  className="p-1.5 rounded-lg text-ink-subtle hover:text-ink hover:bg-surface-hover transition-colors cursor-pointer"
                  aria-label="Đóng modal"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              {/* Modal Body / Form */}
              <form
                noValidate
                onSubmit={handleSubmit}
                className="p-6 space-y-5 max-h-[82vh] overflow-y-auto"
              >
                {/* Loại hiển thị (Banner chính / Banner phụ) */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="banner-type-select"
                    className="block text-xs font-semibold text-ink-secondary"
                  >
                    Loại banner <span className="text-status-danger">*</span>
                  </label>
                  <select
                    id="banner-type-select"
                    value={formData.LoaiBanner}
                    onChange={(e) => {
                      const nextType = parseStrictBannerType(e.target.value);
                      setFormData((prev) => ({
                        ...prev,
                        LoaiBanner: nextType,
                        ThuTuHienThi:
                          !editingBanner && !hasEditedOrder && nextType
                            ? String(getNextOrderForType(nextType))
                            : prev.ThuTuHienThi,
                      }));
                      clearFieldError('LoaiBanner');
                    }}
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-semibold text-ink bg-surface-card focus:outline-none focus:ring-2 transition-colors cursor-pointer ${
                      formErrors.LoaiBanner
                        ? 'border-status-danger focus:border-status-danger focus:ring-status-danger/20'
                        : 'border-line focus:border-brand-600 focus:ring-brand-600/15'
                    }`}
                  >
                    <option value="">-- Chọn loại banner --</option>
                    <option value="Chinh">{BANNER_TYPE_META.Chinh.optionLabel}</option>
                    <option value="Phu">{BANNER_TYPE_META.Phu.optionLabel}</option>
                  </select>
                  {formErrors.LoaiBanner ? (
                    <p
                      role="alert"
                      className="text-xs text-status-danger-text font-medium flex items-center gap-1.5"
                    >
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{formErrors.LoaiBanner}</span>
                    </p>
                  ) : (
                    <p className="text-xs text-ink-muted">
                      {formData.LoaiBanner === 'Phu'
                        ? 'Banner phụ sẽ nằm ở 2 khung dọc bên phải slider chính trên Trang chủ.'
                        : formData.LoaiBanner === 'Chinh'
                          ? 'Banner chính chạy trong khung Slider lớn bên trái trên Trang chủ.'
                          : 'Bắt buộc chọn Banner chính hoặc Banner phụ trước khi lưu.'}
                    </p>
                  )}
                </div>

                {/* Upload / URL & Preview ảnh */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-semibold text-ink-secondary">
                      Hình ảnh Banner {!editingBanner && <span className="text-status-danger">*</span>}
                    </label>
                    <div className="flex items-center gap-2">
                      {imageInputMode === 'file' && imageFile && (
                        <button
                          type="button"
                          onClick={handleClearSelectedFile}
                          className="text-xs font-semibold text-status-danger-text hover:underline cursor-pointer"
                        >
                          Bỏ ảnh mới chọn
                        </button>
                      )}
                      {imageInputMode === 'url' && imageUrlInput.trim() && (
                        <button
                          type="button"
                          onClick={() => handleImageUrlChange('')}
                          className="text-xs font-semibold text-status-danger-text hover:underline cursor-pointer"
                        >
                          Xóa URL mới
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Mode switcher: Chọn file từ máy | Nhập URL ảnh */}
                  <div className="grid grid-cols-2 gap-1.5 bg-surface-subtle p-1 rounded-xl">
                    <button
                      type="button"
                      onClick={() => handleSwitchImageMode('file')}
                      className={`flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        imageInputMode === 'file'
                          ? 'bg-surface-card text-brand-700'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      <UploadCloud className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Tải ảnh từ máy</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSwitchImageMode('url')}
                      className={`flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        imageInputMode === 'url'
                          ? 'bg-surface-card text-brand-700'
                          : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Nhập URL ảnh</span>
                    </button>
                  </div>

                  {/* URL Input khi chọn mode nhập URL */}
                  {imageInputMode === 'url' && (
                    <div className="relative">
                      <Link2 className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                      <input
                        id="banner-image-url-input"
                        type="text"
                        value={imageUrlInput}
                        onChange={(e) => handleImageUrlChange(e.target.value)}
                        placeholder={
                          editingBanner
                            ? 'Nhập URL ảnh mới (để trống để giữ ảnh hiện tại)'
                            : 'VD: https://example.com/banner.jpg hoặc /images/banner.jpg'
                        }
                        className={`w-full pl-10 pr-3.5 py-2.5 rounded-xl border text-sm text-ink font-mono focus:outline-none focus:ring-2 transition-colors ${
                          formErrors.HinhAnh
                            ? 'border-status-danger focus:border-status-danger focus:ring-status-danger/20'
                            : 'border-line focus:border-brand-600 focus:ring-brand-600/15'
                        }`}
                      />
                    </div>
                  )}

                  {/* Preview / Dropzone Box */}
                  <div
                    id="banner-image-dropzone"
                    onDragOver={(e) => {
                      if (imageInputMode !== 'file') return;
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => {
                      if (imageInputMode !== 'file') return;
                      setIsDragging(false);
                    }}
                    onDrop={(e) => {
                      if (imageInputMode !== 'file') return;
                      e.preventDefault();
                      setIsDragging(false);
                      const droppedFile = e.dataTransfer.files?.[0];
                      if (droppedFile) handleSelectImageFile(droppedFile);
                    }}
                    onClick={() => {
                      if (imageInputMode === 'file') {
                        fileInputRef.current?.click();
                      }
                    }}
                    className={`relative w-full ${
                      formData.LoaiBanner === 'Phu' ? 'aspect-[16/7]' : 'aspect-[16/5]'
                    } rounded-xl border-2 border-dashed overflow-hidden transition-colors group ${
                      imageInputMode === 'file' ? 'cursor-pointer' : 'cursor-default'
                    } ${
                      isDragging
                        ? 'border-brand-600 bg-brand-50'
                        : formErrors.HinhAnh
                          ? 'border-status-danger bg-status-danger-bg/40'
                          : imageInputMode === 'file'
                            ? 'border-line-strong bg-surface-subtle/60 hover:border-brand-600 hover:bg-brand-50/30'
                            : 'border-line bg-surface-subtle/60'
                    }`}
                  >
                    {imagePreviewUrl ? (
                      <>
                        {!imageLoadError ? (
                          <img
                            src={imagePreviewUrl}
                            alt="Xem trước banner"
                            className="w-full h-full object-cover"
                            onLoad={() => setImageLoadError(false)}
                            onError={() => setImageLoadError(true)}
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center text-status-warning-text bg-status-warning-bg/70 px-4 text-center gap-1.5">
                            <AlertTriangle className="w-6 h-6 text-status-warning-strong" aria-hidden="true" />
                            <p className="text-xs font-semibold">
                              Không thể tải ảnh xem trước từ đường dẫn này
                            </p>
                          </div>
                        )}

                        {/* Badge phân biệt Ảnh hiện tại / Ảnh mới xem trước */}
                        {(hasNewImagePreview || editingBanner?.HinhAnh) && (
                          <span
                            className={`absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                              hasNewImagePreview
                                ? 'bg-status-success-strong text-white'
                                : 'bg-ink/80 text-white'
                            }`}
                          >
                            {hasNewImagePreview ? 'Ảnh mới (xem trước)' : 'Ảnh hiện tại'}
                          </span>
                        )}

                        {imageInputMode === 'file' && (
                          <div className="absolute inset-0 bg-ink/50 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center text-white gap-1.5">
                            <UploadCloud className="w-7 h-7" aria-hidden="true" />
                            <span className="text-xs font-semibold">
                              Bấm hoặc kéo thả ảnh khác để thay thế
                            </span>
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-ink-muted px-4 text-center">
                        <div className="w-11 h-11 rounded-xl bg-surface-card border border-line flex items-center justify-center text-brand-600 mb-2">
                          {imageInputMode === 'file' ? (
                            <UploadCloud className="w-6 h-6" aria-hidden="true" />
                          ) : (
                            <ImageIcon className="w-6 h-6" aria-hidden="true" />
                          )}
                        </div>
                        <p className="text-sm font-semibold text-ink">
                          {imageInputMode === 'file'
                            ? 'Bấm để chọn hoặc kéo thả ảnh banner vào đây'
                            : 'Khung xem trước ảnh banner từ URL'}
                        </p>
                        <p className="text-xs text-ink-subtle mt-0.5">
                          {imageInputMode === 'file'
                            ? `Hỗ trợ JPG, JPEG, PNG, WEBP, GIF — Tối đa ${MAX_FILE_SIZE_MB}MB (${
                                formData.LoaiBanner === 'Phu'
                                  ? 'Tỷ lệ khuyến nghị ~16:7'
                                  : 'Tỷ lệ khuyến nghị 16:5'
                              })`
                            : 'Nhập URL hợp lệ (https://... hoặc /...) ở ô phía trên để xem trước'}
                        </p>
                      </div>
                    )}

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,.gif,image/jpeg,image/png,image/webp,image/gif"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleSelectImageFile(file);
                        e.target.value = '';
                      }}
                    />
                  </div>

                  {imageInputMode === 'file' && imageFile && !formErrors.HinhAnh && (
                    <p className="text-xs text-status-success-text font-medium flex items-center gap-1.5 tabular-nums">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-status-success-strong" aria-hidden="true" />
                      <span>Đã chọn: {imageFile.name} ({(imageFile.size / (1024 * 1024)).toFixed(2)} MB)</span>
                    </p>
                  )}

                  {imageInputMode === 'url' && imageUrlInput.trim() && imageLoadError && !formErrors.HinhAnh && (
                    <p className="text-xs text-status-warning-text font-medium flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-status-warning-strong" aria-hidden="true" />
                      <span>URL chưa tải được ảnh xem trước — vui lòng kiểm tra lại đường dẫn nếu cần.</span>
                    </p>
                  )}

                  {formErrors.HinhAnh && (
                    <p
                      role="alert"
                      className="text-xs text-status-danger-text font-medium flex items-center gap-1.5"
                    >
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{formErrors.HinhAnh}</span>
                    </p>
                  )}
                </div>

                {/* Tiêu đề */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="banner-title-input"
                    className="block text-xs font-semibold text-ink-secondary"
                  >
                    Tiêu đề Banner <span className="text-status-danger">*</span>
                  </label>
                  <input
                    id="banner-title-input"
                    type="text"
                    value={formData.TieuDe}
                    onChange={(e) => {
                      setFormData((prev) => ({ ...prev, TieuDe: e.target.value }));
                      clearFieldError('TieuDe');
                    }}
                    placeholder="VD: Siêu Sale iPhone 16 Pro Max — Giảm đến 5 triệu"
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-sm text-ink bg-surface-card focus:outline-none focus:ring-2 transition-colors ${
                      formErrors.TieuDe
                        ? 'border-status-danger focus:border-status-danger focus:ring-status-danger/20'
                        : 'border-line focus:border-brand-600 focus:ring-brand-600/15'
                    }`}
                  />
                  {formErrors.TieuDe ? (
                    <p
                      role="alert"
                      className="text-xs text-status-danger-text font-medium flex items-center gap-1.5"
                    >
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{formErrors.TieuDe}</span>
                    </p>
                  ) : (
                    <p className="text-xs text-ink-subtle tabular-nums">
                      Tối thiểu {TITLE_MIN_LENGTH} ký tự, tối đa {TITLE_MAX_LENGTH} ký tự (
                      {formData.TieuDe.trim().length}/{TITLE_MAX_LENGTH})
                    </p>
                  )}
                </div>

                {/* Mô tả ngắn */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="banner-desc-input"
                    className="block text-xs font-semibold text-ink-secondary"
                  >
                    Mô tả ngắn
                  </label>
                  <textarea
                    id="banner-desc-input"
                    rows={2}
                    value={formData.MoTaNgan}
                    onChange={(e) => setFormData((prev) => ({ ...prev, MoTaNgan: e.target.value }))}
                    placeholder="VD: Trợ giá thu cũ đổi mới đến 2.500.000đ, trả góp 0% lãi suất..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-line bg-surface-card text-sm text-ink focus:outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/15 transition-colors resize-none"
                  />
                </div>

                {/* Liên kết đích & Thứ tự hiển thị */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2 space-y-1.5">
                    <label
                      htmlFor="banner-link-input"
                      className="block text-xs font-semibold text-ink-secondary"
                    >
                      Đường dẫn liên kết
                    </label>
                    <div className="relative">
                      <ExternalLink className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                      <input
                        id="banner-link-input"
                        type="text"
                        value={formData.LienKetDich}
                        onChange={(e) => {
                          setFormData((prev) => ({ ...prev, LienKetDich: e.target.value }));
                          clearFieldError('LienKetDich');
                        }}
                        placeholder="VD: /vouchers, /products hoặc https://..."
                        className={`w-full pl-10 pr-3.5 py-2.5 rounded-xl border text-sm text-ink bg-surface-card font-mono focus:outline-none focus:ring-2 transition-colors ${
                          formErrors.LienKetDich
                            ? 'border-status-danger focus:border-status-danger focus:ring-status-danger/20'
                            : 'border-line focus:border-brand-600 focus:ring-brand-600/15'
                        }`}
                      />
                    </div>
                    {formErrors.LienKetDich ? (
                      <p
                        role="alert"
                        className="text-xs text-status-danger-text font-medium flex items-center gap-1.5"
                      >
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{formErrors.LienKetDich}</span>
                      </p>
                    ) : (
                      <p className="text-xs text-ink-subtle">
                        Tùy chọn — bắt đầu bằng <code className="font-mono">/</code>,{' '}
                        <code className="font-mono">http://</code> hoặc{' '}
                        <code className="font-mono">https://</code>
                      </p>
                    )}
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {['/products', '/vouchers', '/products?search=iPhone'].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            setFormData((prev) => ({ ...prev, LienKetDich: preset }));
                            clearFieldError('LienKetDich');
                          }}
                          className="px-2 py-0.5 rounded-md bg-surface-subtle hover:bg-brand-50 text-xs font-mono text-ink-secondary hover:text-brand-700 transition-colors cursor-pointer"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="banner-order-input"
                      className="block text-xs font-semibold text-ink-secondary"
                    >
                      Thứ tự hiển thị
                    </label>
                    <input
                      id="banner-order-input"
                      ref={orderInputRef}
                      type="number"
                      min={0}
                      step={1}
                      value={formData.ThuTuHienThi}
                      onChange={(e) => {
                        setHasEditedOrder(true);
                        setFormData((prev) => ({ ...prev, ThuTuHienThi: e.target.value }));
                        clearFieldError('ThuTuHienThi');
                      }}
                      className={`w-full px-3.5 py-2.5 rounded-xl border text-sm text-ink bg-surface-card font-semibold tabular-nums focus:outline-none focus:ring-2 transition-colors ${
                        formErrors.ThuTuHienThi
                          ? 'border-status-danger focus:border-status-danger focus:ring-status-danger/20'
                          : 'border-line focus:border-brand-600 focus:ring-brand-600/15'
                      }`}
                    />
                    {formErrors.ThuTuHienThi ? (
                      <p
                        role="alert"
                        className="text-xs text-status-danger-text font-medium flex items-center gap-1.5"
                      >
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{formErrors.ThuTuHienThi}</span>
                      </p>
                    ) : (
                      <p className="text-xs text-ink-subtle">Số nguyên &gt;= 0</p>
                    )}
                  </div>
                </div>

                {/* Trạng thái hiển thị (flat tonal row) */}
                <div className="flex items-center justify-between gap-4 p-3.5 rounded-xl bg-surface-subtle/75">
                  <div>
                    <p className="text-xs font-bold text-ink">
                      Trạng thái hiển thị ngay trên Trang chủ
                    </p>
                    <p className="text-xs text-ink-muted mt-0.5">
                      {formData.LoaiBanner === 'Phu'
                        ? 'Bật để banner xuất hiện ở khung dọc bên phải Trang chủ ngay sau khi lưu'
                        : formData.LoaiBanner === 'Chinh'
                          ? 'Bật để banner xuất hiện trong Slider chính Trang chủ ngay sau khi lưu'
                          : 'Bật để banner hiển thị ngay trên Trang chủ sau khi lưu'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setFormData((prev) => ({
                        ...prev,
                        TrangThai: prev.TrangThai === 1 ? 0 : 1,
                      }))
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
                      formData.TrangThai === 1 ? 'bg-brand-700' : 'bg-line-strong'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-surface-card transition duration-200 ease-in-out ${
                        formData.TrangThai === 1 ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* Modal Footer */}
                <div className="pt-3 border-t border-line flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={handleCloseModal}
                    disabled={submitting}
                    className="px-4 py-2 rounded-xl border border-line bg-surface-card text-ink-secondary hover:bg-surface-subtle text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-700 hover:bg-brand-800 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>Đang lưu banner...</span>
                      </>
                    ) : (
                      <span>{editingBanner ? 'Lưu thay đổi' : 'Tạo Banner'}</span>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      {/* ── MODAL XÁC NHẬN XÓA BANNER (createPortal) ── */}
      {deleteTarget &&
        createPortal(
          <div
            className="fixed inset-0 z-50 bg-ink/55 flex items-center justify-center p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget && !deleting) setDeleteTarget(null);
            }}
          >
            <div className="bg-surface-card rounded-2xl max-w-md w-full shadow-modal overflow-hidden">
              <div className="p-6 space-y-4">
                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-status-danger-bg text-status-danger flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-bold text-ink">Xác nhận xóa Banner</h3>
                    <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                      Bạn có chắc chắn muốn xóa banner{' '}
                      <strong className="text-ink">&ldquo;{deleteTarget.TieuDe}&rdquo;</strong>? Hành động này không thể hoàn tác.
                    </p>
                  </div>
                </div>

                {deleteTarget.HinhAnh && (
                  <div className="w-full aspect-[16/5] rounded-xl overflow-hidden border border-line bg-surface-subtle">
                    <img
                      src={deleteTarget.HinhAnh}
                      alt={deleteTarget.TieuDe}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
              </div>

              <div className="px-6 py-4 bg-surface-subtle/75 border-t border-line flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  disabled={deleting}
                  className="px-4 py-2 rounded-xl border border-line bg-surface-card text-ink-secondary hover:bg-surface-hover text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  disabled={deleting}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-status-danger hover:bg-status-danger-strong text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
                >
                  {deleting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      <span>Đang xóa...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                      <span>Xóa banner</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export default AdminBannersPage;
